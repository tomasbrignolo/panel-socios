import { useRef, useState } from 'react'
import { useDatos } from '../data/useDatos'
import { deudaPlata, estadoDe, fechaCorta, nombreMes, propuestasPendientes, resumenPlata, sumarDias, textoParaTablero, tipoDe } from '../domain/reglas'
import type { Pago } from '../domain/types'
import { FilaPropuesta, Seccion, Vacio } from './comunes'

const pesos = (n: number) => `$${n.toLocaleString('es-AR')}`
const ARCHIVOS = 'image/*,application/pdf'

/** Todo lo que entra y sale, hecho y pendiente, con su remito o factura a mano. */
export function Plata() {
  const { datos, hoy } = useDatos()
  const [ver, setVer] = useState<'todo' | 'egreso' | 'ingreso'>('todo')
  const r = resumenPlata(datos.pagos, hoy)
  const delGrupo = propuestasPendientes(datos).filter((p) => p.tipo === 'pago')
  const hechos = r.hechos.filter((p) => ver === 'todo' || tipoDe(p) === ver)

  return (
    <>
      <header className="portada">
        <p className="sobre">Ingresos y egresos</p>
        <h1>Plata.</h1>
        <p className="bajada">Lo que entró, lo que salió y lo que falta pagar o cobrar, con el remito o la factura de cada cosa.</p>
      </header>

      <div className="plata-resumen">
        <p><span>Falta pagar</span><b>{pesos(r.aPagar)}</b></p>
        <p><span>Falta cobrar</span><b>{pesos(r.aCobrar)}</b></p>
        <p><span>Entró este mes</span><b>{pesos(r.entroEsteMes)}</b></p>
        <p><span>Salió este mes</span><b>{pesos(r.salioEsteMes)}</b></p>
      </div>
      <p className="nota">Suma solo lo cargado acá. No reemplaza el tablero de finanzas ni el arqueo de caja.</p>

      {delGrupo.length > 0 && (
        <Seccion titulo={`De los grupos, para confirmar (${delGrupo.length})`}>
          <p className="nota">Salió de los grupos de WhatsApp y de los remitos y facturas que se mandan ahí. No suma hasta que alguien lo confirme.</p>
          <ul className="lista">{delGrupo.map((p) => <FilaPropuesta key={p.id} p={p} />)}</ul>
        </Seccion>
      )}

      <Deuda />

      <Seccion titulo="Cargar un movimiento">
        <Nuevo />
      </Seccion>

      <Seccion titulo={`Pendientes${r.pendientes.length ? ` (${r.pendientes.length})` : ''}`}>
        {r.atrasados > 0 && <p className="nota aviso">{r.atrasados === 1 ? 'Hay 1 atrasado.' : `Hay ${r.atrasados} atrasados.`}</p>}
        {r.pendientes.length ? <ul className="lista">{r.pendientes.map((p) => <Fila key={p.id} p={p} />)}</ul> : <Vacio>Nada pendiente de pagar ni de cobrar.</Vacio>}
      </Seccion>

      <Seccion
        titulo="Hechos"
        extra={
          <div className="plata-filtro" role="group" aria-label="Qué mostrar">
            {(['todo', 'egreso', 'ingreso'] as const).map((v) => (
              <button key={v} aria-pressed={ver === v} onClick={() => setVer(v)}>{v === 'todo' ? 'Todo' : v === 'egreso' ? 'Egresos' : 'Ingresos'}</button>
            ))}
          </div>
        }
      >
        {hechos.length ? <ul className="lista">{hechos.slice(0, 80).map((p) => <Fila key={p.id} p={p} />)}</ul> : <Vacio>Todavía no hay movimientos cargados.</Vacio>}
        {hechos.length > 80 && <p className="nota">Se muestran los últimos 80.</p>}
      </Seccion>
    </>
  )
}

/** Lo que se debe por acreedor y el mes por mes: la base del tablero de finanzas. */
function Deuda() {
  const { datos, hoy, acciones } = useDatos()
  const d = deudaPlata(datos.pagos, hoy)

  async function copiar() {
    const texto = textoParaTablero(datos.pagos, hoy)
    let ok = false
    try {
      await navigator.clipboard.writeText(texto)
      ok = true
    } catch {
      // Sin permiso para el portapapeles: se copia a la vieja usanza.
      const t = document.createElement('textarea')
      t.value = texto
      t.style.position = 'fixed'
      t.style.opacity = '0'
      document.body.appendChild(t)
      t.select()
      ok = document.execCommand('copy')
      t.remove()
    }
    acciones.avisar(ok ? 'Copiado. Pegalo en el tablero de finanzas.' : 'No se pudo copiar. Probá de nuevo.')
  }

  return (
    <Seccion titulo="Deuda" extra={<button className="boton" onClick={copiar}>Copiar para el tablero</button>}>
      <p className="nota">Sale de los pendientes y movimientos cargados acá. El botón copia estos números para pegarlos en el tablero de finanzas.</p>
      {d.acreedores.length ? (
        <ul className="lista">
          {d.acreedores.map((a) => (
            <li key={a.nombre} className={`movimiento ${a.vencido ? 'atrasado' : ''}`}>
              <div className="movimiento-linea">
                <b>{a.nombre}</b>
                <strong>{pesos(a.total)}</strong>
              </div>
              <small>
                {a.vencido > 0 && `Vencido ${pesos(a.vencido)}`}
                {a.vencido > 0 && a.proximo && ' · '}
                {a.proximo && `Próximo vencimiento ${fechaCorta(a.proximo)}`}
                {a.cantidad > 1 && ` · ${a.cantidad} pendientes`}
              </small>
            </li>
          ))}
        </ul>
      ) : (
        <Vacio>No hay deuda cargada. Se arma con los pendientes de pago.</Vacio>
      )}
      {d.meses.length > 0 && (
        <div className="plata-meses">
          <table>
            <thead><tr><th>Mes</th><th>Entró</th><th>Salió</th><th>Saldo</th></tr></thead>
            <tbody>
              {d.meses.map((m) => (
                <tr key={m.mes}>
                  <th>{nombreMes(m.mes)}</th>
                  <td>{pesos(m.entro)}</td>
                  <td>{pesos(m.salio)}</td>
                  <td className={m.saldo < 0 ? 'rojo' : ''}>{m.saldo < 0 ? '−' : ''}{pesos(Math.abs(m.saldo))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {d.fuentes.length > 0 && <p className="nota">Este mes salió de: {d.fuentes.map((f) => `${f.medio} ${pesos(f.total)}`).join(' · ')}.</p>}
    </Seccion>
  )
}

function Fila({ p }: { p: Pago }) {
  const { datos, hoy, acciones } = useDatos()
  const archivo = useRef<HTMLInputElement>(null)
  const [subiendo, setSubiendo] = useState(false)
  const ingreso = tipoDe(p) === 'ingreso'
  const pendiente = estadoDe(p) === 'pendiente'
  const atrasado = pendiente && !!p.vence && p.vence < hoy
  const cargo = datos.socios.find((s) => s.id === p.creadoPor)

  async function abrir() {
    // La pestaña se abre ya, con el toque; la dirección llega después.
    const pestana = window.open('', '_blank')
    try {
      const u = await acciones.comprobante(p)
      if (pestana) pestana.location.href = u
      else window.location.href = u
    } catch (e) {
      pestana?.close()
      acciones.avisar(e instanceof Error ? e.message : 'No se pudo abrir el comprobante.')
    }
  }

  return (
    <li className={`movimiento ${ingreso ? 'ingreso' : 'egreso'} ${atrasado ? 'atrasado' : ''}`}>
      <div className="movimiento-linea">
        <div>
          <span className="propuesta-tipo">{ingreso ? (pendiente ? 'A cobrar' : 'Ingreso') : pendiente ? 'A pagar' : 'Egreso'}</span>
          <b>{p.aQuien}</b>
        </div>
        <strong>{ingreso ? '+' : '−'}{pesos(p.monto)}</strong>
      </div>
      <small>
        {pendiente ? (atrasado ? `Venció el ${fechaCorta(p.vence!)}` : `Para el ${fechaCorta(p.vence ?? p.dia)}`) : fechaCorta(p.dia)}
        {p.medio && ` · ${p.medio}`}
        {cargo && ` · lo cargó ${cargo.nombre}`}
      </small>
      {p.nota && <p className="nota">{p.nota}</p>}
      <div className="renglon">
        {pendiente && <button className="boton primario" onClick={() => acciones.cerrarMovimiento(p)}>{ingreso ? 'Ya se cobró' : 'Ya se pagó'}</button>}
        {p.comprobante ? (
          <button className="boton" onClick={abrir}>Ver comprobante</button>
        ) : (
          <>
            <button className="boton" disabled={subiendo} onClick={() => archivo.current?.click()}>{subiendo ? 'Subiendo…' : 'Adjuntar remito o factura'}</button>
            <input
              ref={archivo}
              type="file"
              accept={ARCHIVOS}
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (!f) return
                setSubiendo(true)
                await acciones.adjuntarComprobante(p, f)
                setSubiendo(false)
              }}
            />
          </>
        )}
      </div>
    </li>
  )
}

function Nuevo() {
  const { hoy, acciones } = useDatos()
  const [tipo, setTipo] = useState<'egreso' | 'ingreso'>('egreso')
  const [estado, setEstado] = useState<'hecho' | 'pendiente'>('hecho')
  const [aQuien, setAQuien] = useState('')
  const [monto, setMonto] = useState('')
  const [dia, setDia] = useState(hoy)
  const [vence, setVence] = useState(sumarDias(hoy, 7))
  const [medio, setMedio] = useState('')
  const [nota, setNota] = useState('')
  const [archivo, setArchivo] = useState<File | null>(null)
  const [guardando, setGuardando] = useState(false)
  const campoArchivo = useRef<HTMLInputElement>(null)
  const egreso = tipo === 'egreso'

  return (
    <form
      className="nueva-tarea"
      onSubmit={async (e) => {
        e.preventDefault()
        if (guardando) return
        setGuardando(true)
        const ok = await acciones.crearMovimiento(
          { tipo, estado, aQuien, monto: Number(monto.replace(/\./g, '').replace(',', '.')), dia, vence: estado === 'pendiente' ? vence : null, medio, nota },
          archivo,
        )
        setGuardando(false)
        if (!ok) return
        setAQuien('')
        setMonto('')
        setNota('')
        setArchivo(null)
        if (campoArchivo.current) campoArchivo.current.value = ''
      }}
    >
      <div className="plata-filtro" role="group" aria-label="Tipo de movimiento">
        <button type="button" aria-pressed={egreso} onClick={() => setTipo('egreso')}>Egreso</button>
        <button type="button" aria-pressed={!egreso} onClick={() => setTipo('ingreso')}>Ingreso</button>
        <span className="plata-separa" />
        <button type="button" aria-pressed={estado === 'hecho'} onClick={() => setEstado('hecho')}>{egreso ? 'Ya pagado' : 'Ya cobrado'}</button>
        <button type="button" aria-pressed={estado === 'pendiente'} onClick={() => setEstado('pendiente')}>Pendiente</button>
      </div>
      <input className="campo-grande" placeholder={egreso ? '¿A quién se le paga?' : '¿De dónde entra?'} value={aQuien} onChange={(e) => setAQuien(e.target.value)} aria-label={egreso ? 'A quién se le paga' : 'De dónde entra'} />
      <div className="renglon">
        <label>
          Monto
          <input inputMode="decimal" placeholder="0" value={monto} onChange={(e) => setMonto(e.target.value.replace(/[^\d.,]/g, ''))} />
        </label>
        {estado === 'hecho' ? (
          <label>
            Fecha
            <input type="date" value={dia} max={hoy} onChange={(e) => setDia(e.target.value)} />
          </label>
        ) : (
          <label>
            {egreso ? 'Hay que pagarlo el' : 'Se cobra el'}
            <input type="date" value={vence} onChange={(e) => setVence(e.target.value)} />
          </label>
        )}
        <label>
          Medio
          <input placeholder="Efectivo, transferencia…" value={medio} onChange={(e) => setMedio(e.target.value)} />
        </label>
      </div>
      <input placeholder="Concepto o detalle (opcional)" value={nota} onChange={(e) => setNota(e.target.value)} aria-label="Concepto o detalle" />
      <div className="renglon">
        <label>
          Remito, factura o comprobante
          <input ref={campoArchivo} type="file" accept={ARCHIVOS} onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} />
        </label>
        <button className="boton primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Cargar'}</button>
      </div>
      <p className="nota">No pegues claves ni datos bancarios en el detalle. El comprobante lo ven solo los cinco socios.</p>
    </form>
  )
}
