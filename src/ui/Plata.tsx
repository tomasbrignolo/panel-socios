import { useRef, useState, type ReactNode } from 'react'
import { useDatos } from '../data/useDatos'
import { barraPorMes, nochesPorMes, deudaPlata, estadoDe, fechaCorta, nombreMes, historialPlata, PERIODOS, resumenPlata, sumarDias, tableroFinanzas, textoParaTablero, tipoDe } from '../domain/reglas'
import type { Periodo, Renglon } from '../domain/reglas'
import type { Pago } from '../domain/types'
import { Adjuntos, abrirArchivo } from './Adjuntos'
import { Seccion, Vacio } from './comunes'

const pesos = (n: number) => `$${n.toLocaleString('es-AR')}`
const ARCHIVOS = 'image/*,application/pdf'

/** Todo lo que entra y sale, hecho y pendiente, con su remito o factura a mano. */
export function Plata() {
  const { datos, hoy } = useDatos()
  const [ver, setVer] = useState<'todo' | 'egreso' | 'ingreso'>('todo')
  const [periodo, setPeriodo] = useState<Periodo>('mes')
  const [tope, setTope] = useState(40)
  const r = resumenPlata(datos.pagos, hoy)
  const h = historialPlata(datos.pagos, hoy, periodo)
  const hechos = h.lista.filter((p) => ver === 'todo' || tipoDe(p) === ver)

  return (
    <>
      <header className="portada">
        <p className="sobre">Finanzas</p>
        <h1>Finanzas.</h1>
        <p className="bajada">Los números generales del bar y lo que se habla de plata en los grupos de WhatsApp. Acá no hay que cargar ni confirmar nada.</p>
      </header>

      <PanelGeneral />

      <Seccion titulo="Historial de movimientos">
        <p className="nota">Pagos, cobros, remitos y facturas que pasaron por los grupos. Entran solos. Si alguno está mal, decíselo a Yamandú y lo corrige.</p>
        <div className="plata-filtro" role="group" aria-label="Período">
          {(Object.keys(PERIODOS) as Periodo[]).map((v) => (
            <button key={v} aria-pressed={periodo === v} onClick={() => { setPeriodo(v); setTope(40) }}>{PERIODOS[v]}</button>
          ))}
        </div>
        <div className="plata-filtro" role="group" aria-label="Qué mostrar">
          {(['todo', 'egreso', 'ingreso'] as const).map((v) => (
            <button key={v} aria-pressed={ver === v} onClick={() => setVer(v)}>{v === 'todo' ? 'Todo' : v === 'egreso' ? 'Egresos' : 'Ingresos'}</button>
          ))}
        </div>
        <div className="plata-resumen">
          <p><span>Movimientos</span><b>{h.lista.length}</b></p>
          <p><span>Entró</span><b>{pesos(h.entro)}</b></p>
          <p><span>Salió</span><b>{pesos(h.salio)}</b></p>
        </div>
        {hechos.length ? <ul className="lista">{hechos.slice(0, tope).map((p) => <Fila key={p.id} p={p} />)}</ul> : <Vacio>No hay movimientos en este período.</Vacio>}
        {hechos.length > tope && <button className="boton" onClick={() => setTope(tope + 80)}>Ver más ({hechos.length - tope})</button>}
      </Seccion>

      <Plegable titulo="Pendientes, deuda y resumen" detalle={`${r.pendientes.length} pendientes`}>
        <div className="plata-resumen">
          <p><span>Falta pagar</span><b>{pesos(r.aPagar)}</b></p>
          <p><span>Falta cobrar</span><b>{pesos(r.aCobrar)}</b></p>
          <p><span>Entró este mes</span><b>{pesos(r.entroEsteMes)}</b></p>
          <p><span>Salió este mes</span><b>{pesos(r.salioEsteMes)}</b></p>
        </div>
        <Tablero />
        <Deuda />
        <Seccion titulo={`Pendientes${r.pendientes.length ? ` (${r.pendientes.length})` : ''}`}>
          {r.atrasados > 0 && <p className="nota aviso">{r.atrasados === 1 ? 'Hay 1 atrasado.' : `Hay ${r.atrasados} atrasados.`}</p>}
          {r.pendientes.length ? <ul className="lista">{r.pendientes.map((p) => <Fila key={p.id} p={p} />)}</ul> : <Vacio>Nada pendiente de pagar ni de cobrar.</Vacio>}
        </Seccion>
        <Seccion titulo="Corregir a mano">
          <p className="nota">Solo si algo no pasó por los grupos. Lo normal es que llegue solo desde WhatsApp.</p>
          <Nuevo />
        </Seccion>
      </Plegable>
    </>
  )
}

/** Un bloque que arranca cerrado: se abre tocando el título. */
function Plegable({ titulo, detalle, children }: { titulo: string; detalle?: string; children: ReactNode }) {
  return (
    <details className="plegable">
      <summary><b>{titulo}</b>{detalle && <small>{detalle}</small>}</summary>
      <div className="plegable-cuerpo">{children}</div>
    </details>
  )
}

/** Montos grandes en millones, para leerlos de un vistazo. */
const corto = (n: number) => (Math.abs(n) >= 1_000_000 ? `$${(n / 1_000_000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} M` : pesos(n))
const renglones = (l: { nombre: string; monto: number }[]): Renglon[] => l.map((x) => ({ nombre: x.nombre, total: x.monto, cantidad: 1 }))

/** Los números generales del bar: ventas, lo que se va por mes, lo que queda y la deuda por acreedor. */
function PanelGeneral() {
  const { datos } = useDatos()
  const foto = [...datos.finanzas].sort((a, b) => (a.dia < b.dia ? 1 : -1))[0]
  if (!foto)
    return (
      <Seccion titulo="Panel general">
        <Vacio>Todavía no hay números generales cargados.</Vacio>
      </Seccion>
    )
  const f = foto.datos
  const ultima = f.ventas[f.ventas.length - 1]
  const deuda = f.deuda.reduce((n, d) => n + d.total, 0)
  const gasto = f.gastos.reduce((n, g) => n + g.monto, 0)
  const barra = barraPorMes(datos.fudo, ultima?.mes ?? '')
  return (
    <Seccion titulo="Panel general">
      <p className="nota">Números al {fechaCorta(foto.dia)}{foto.fuente && `, ${foto.fuente}`}. No se actualizan solos: cambian cuando se carga una foto nueva.</p>
      {!!foto.datos.correcciones?.length && (() => {
        const c = foto.datos.correcciones!.at(-1)!
        return <p className="nota">Última corrección, {fechaCorta(c.cuando.slice(0, 10))}, {datos.socios.find((x) => x.id === c.por)?.nombre ?? c.por}: {c.que}.</p>
      })()}
      <div className="tablero-cifras">
        <p className="principal"><span>Deuda total</span><b className="rojo">{corto(deuda)}</b><small>{f.deuda.map((d) => `${d.rubro} ${corto(d.total)}`).join(' · ')}</small></p>
        {ultima && <p><span>Venta de {nombreMes(ultima.mes)}</span><b>{corto(ultima.neto)}</b><small>Venta neta del mes</small></p>}
        <p><span>Queda por mes</span><b>{corto(f.queda)}</b><small>Para bajar deuda</small></p>
        <p><span>En las cuentas</span><b>{corto(f.liquidez)}</b><small>Plata disponible</small></p>
      </div>
      <Meses cerrados={f.ventas} sinCerrar={barra} />
      <Barras titulo={`Lo que se va por mes · ${corto(gasto)}`} filas={renglones(f.gastos)} vacio="Sin gastos cargados." />
      {f.deuda.map((d) => (
        <Barras key={d.rubro} titulo={`Deuda · ${d.rubro} · ${corto(d.total)}`} filas={renglones(d.items)} vacio="Sin detalle por acreedor." />
      ))}
      {f.futuras.length > 0 && <Barras titulo="Compromisos que vienen (no están en la deuda)" filas={renglones(f.futuras)} vacio="" />}
    </Seccion>
  )
}

/** Cada mes con sus noches: cuántas fueron, qué evento hubo y cuánto dejó cada una. */
function Meses({ cerrados, sinCerrar }: { cerrados: { mes: string; neto: number }[]; sinCerrar: { mes: string; total: number; noches: number; hasta: string }[] }) {
  const { datos, hoy } = useDatos()
  const porMes = nochesPorMes(datos)
  const filas = [
    ...cerrados.map((v) => ({ mes: v.mes, monto: v.neto, cerrado: true })),
    ...sinCerrar.map((m) => ({ mes: m.mes, monto: m.total, cerrado: false })),
  ]
  if (!filas.length) return null
  return (
    <div className="tablero-bloque">
      <h3>Venta, mes por mes</h3>
      <ul className="meses">
        {filas.map((m) => {
          const noches = porMes.get(m.mes) ?? []
          return (
            <li key={m.mes}>
              <details>
                <summary>
                  <span>
                    <b>{nombreMes(m.mes)}</b>
                    <small>{noches.length ? `${noches.length} ${noches.length === 1 ? 'noche' : 'noches'}` : 'sin detalle por noche'} · {m.cerrado ? 'venta neta, cerrado por Tincho' : m.mes === hoy.slice(0, 7) ? 'en curso, solo barra' : 'solo barra, falta el cierre de Tincho'}</small>
                  </span>
                  <strong>{pesos(m.monto)}</strong>
                </summary>
                {noches.length > 0 && (
                  <ul>
                    {noches.map((n) => (
                      <li key={n.dia}>
                        <span><b>{fechaCorta(n.dia)}</b> {n.nombre || 'Sin nombre cargado'}{n.web > 0 && <small> · barra {pesos(n.barra)} + tickets {pesos(n.web)}</small>}</span>
                        <strong>{pesos(n.total)}</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </details>
            </li>
          )
        })}
      </ul>
      <p className="nota">Tocá un mes para ver sus noches. Lo de cada noche es la barra según Fudo más los tickets por la web; no incluye puerta ni sponsors, así que no suma igual que la venta neta. El cierre de cada mes lo hace Tincho: cuando lo carga, el mes pasa de "solo barra" a venta neta.</p>
    </div>
  )
}

const conSigno = (n: number) => `${n < 0 ? '−' : ''}${pesos(Math.abs(n))}`

/** Barras de mayor a menor: a quién se le pagó, de quién entró o de qué medio salió. */
function Barras({ titulo, filas, vacio }: { titulo: string; filas: Renglon[]; vacio: string }) {
  const [todo, setTodo] = useState(false)
  const tope = Math.max(1, ...filas.map((f) => f.total))
  const visibles = todo ? filas : filas.slice(0, 6)
  return (
    <div className="tablero-bloque">
      <h3>{titulo}</h3>
      {filas.length ? (
        <ul className="tablero-barras">
          {visibles.map((f) => (
            <li key={`${f.nombre}-${f.total}`}>
              <div><span>{f.nombre}{f.cantidad > 1 && <small> · {f.cantidad}</small>}</span><b>{pesos(f.total)}</b></div>
              <i style={{ width: `${Math.max(2, (f.total / tope) * 100)}%` }} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="nota">{vacio}</p>
      )}
      {filas.length > 6 && <button className="enlace" onClick={() => setTodo(!todo)}>{todo ? 'Ver menos' : `Ver los ${filas.length}`}</button>}
    </div>
  )
}

/** El tablero de finanzas: la foto entera de la plata, armada con lo cargado y confirmado en el panel. */
function Tablero() {
  const { datos, hoy } = useDatos()
  const t = tableroFinanzas(datos.pagos, hoy)
  return (
    <Seccion titulo="Resumen de lo cargado">
      <p className="nota">
        {t.desde ? `Se arma solo con los ${t.movimientos} movimientos del historial desde el ${fechaCorta(t.desde)} y los pendientes cargados.` : 'Se arma solo con lo cargado acá. Todavía no hay movimientos.'}
      </p>
      <div className="tablero-cifras">
        <p className="principal"><span>Saldo de lo cargado</span><b className={t.saldo < 0 ? 'rojo' : ''}>{conSigno(t.saldo)}</b><small>Entró {pesos(t.entro)} · salió {pesos(t.salio)}</small></p>
        <p><span>Deuda pendiente</span><b>{pesos(t.deuda)}</b><small>{t.vencido > 0 ? `Vencido ${pesos(t.vencido)}` : t.deuda ? 'Nada vencido' : 'Sin pendientes cargados'}</small></p>
        <p><span>Falta cobrar</span><b>{pesos(t.aCobrar)}</b><small>Pendientes de cobro</small></p>
        <p><span>Si se cobra y se paga todo</span><b className={t.posicion < 0 ? 'rojo' : ''}>{conSigno(t.posicion)}</b><small>Saldo + a cobrar − deuda</small></p>
      </div>

      <div className="tablero-bloque">
        <h3>Mes por mes</h3>
        {t.meses.length ? (
          <ul className="tablero-meses">
            {t.meses.map((m) => (
              <li key={m.mes}>
                <div><span>{nombreMes(m.mes)}</span><b className={m.saldo < 0 ? 'rojo' : ''}>{conSigno(m.saldo)}</b></div>
                <p><i className="entro" style={{ width: `${Math.max(1, (m.entro / t.tope) * 100)}%` }} /><small>Entró {pesos(m.entro)}</small></p>
                <p><i className="salio" style={{ width: `${Math.max(1, (m.salio / t.tope) * 100)}%` }} /><small>Salió {pesos(m.salio)}</small></p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="nota">Todavía no hay meses con movimientos.</p>
        )}
      </div>

      <div className="tablero-dos">
        <Barras titulo="A quién se le pagó" filas={t.pagados} vacio="Todavía no hay egresos cargados." />
        <Barras titulo="De dónde entró" filas={t.origenes} vacio="Todavía no hay ingresos cargados." />
      </div>
      <Barras titulo="De qué medio salió" filas={t.medios} vacio="Todavía no hay egresos cargados." />
    </Seccion>
  )
}

/** Lo que se debe por acreedor, y el botón para llevarse los números en texto. */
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
    acciones.avisar(ok ? 'Copiado.' : 'No se pudo copiar. Probá de nuevo.')
  }

  return (
    <Seccion titulo="Deuda" extra={<button className="boton" onClick={copiar}>Copiar para el tablero</button>}>
      <p className="nota">Lo que falta pagar, por acreedor. El botón copia todos los números en texto, para pasarlos por WhatsApp o pegarlos en otro lado.</p>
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
  const origen = p.propuestaId ? datos.propuestas.find((x) => x.id === p.propuestaId) : null
  const dudoso = origen?.confianza === 'a_confirmar'

  const abrir = () => abrirArchivo(() => acciones.comprobante(p), acciones.avisar)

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
      {dudoso && <p className="nota"><b>Sin verificar.</b> {origen?.duda} Si está mal, decíselo a Yamandú y lo corrige.</p>}
      <Adjuntos destino="pago" id={p.id} />
      <div className="renglon">
        {dudoso && <button className="boton" onClick={() => acciones.verificarMovimiento(p)}>Está bien</button>}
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
