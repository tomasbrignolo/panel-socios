import { useState, type ReactNode } from 'react'
import { useDatos } from '../data/useDatos'
import { adjuntosDe, esVencida, fechaCorta, nombreNoche, sumarDias } from '../domain/reglas'
import { Adjuntos, abrirArchivo } from './Adjuntos'
import { TIPOS_PROPUESTA, type Propuesta, type Socio, type Tarea } from '../domain/types'

export function ir(ruta: string) {
  window.location.hash = ruta
}

export function Inicial({ socio, chico }: { socio: Socio | undefined; chico?: boolean }) {
  return (
    <span className={`inicial ${chico ? 'chico' : ''}`} data-socio={socio?.id} title={socio?.nombre}>
      {socio?.nombre.slice(0, 1) ?? '?'}
    </span>
  )
}

export function Seccion({ titulo, extra, children }: { titulo: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section className="seccion">
      <header className="seccion-cab">
        <h2>{titulo}</h2>
        {extra}
      </header>
      {children}
    </section>
  )
}

export function Vacio({ children }: { children: ReactNode }) {
  return <p className="vacio">{children}</p>
}

/** Una fila de tarea con las acciones que le corresponden a quien la mira. */
export function FilaTarea({ t, enReunion, mostrarDueno }: { t: Tarea; enReunion?: boolean; mostrarDueno?: boolean }) {
  const { datos, yo, hoy, acciones } = useDatos()
  const [abierta, setAbierta] = useState(false)
  const [fecha, setFecha] = useState(sumarDias(hoy, 3))
  const [pasarA, setPasarA] = useState('')
  const dueno = datos.socios.find((s) => s.id === t.responsableId)
  const creador = datos.socios.find((s) => s.id === t.creadorId)
  const noche = t.nocheId ? datos.noches.find((n) => n.id === t.nocheId) : undefined
  const mia = yo?.id === t.responsableId
  const vencida = esVencida(t, hoy)
  const estado = vencida ? 'vencida' : t.estado
  const archivos = adjuntosDe(datos, 'tarea', t.id).length

  return (
    <li className={`tarea ${estado}`}>
      <div className="tarea-linea">
        {t.estado === 'en_curso' || t.estado === 'hecha' ? (
          <button
            className="check"
            aria-label={t.estado === 'hecha' ? 'Reabrir' : 'Marcar como hecha'}
            aria-pressed={t.estado === 'hecha'}
            disabled={!mia}
            title={mia ? undefined : `La marca ${dueno?.nombre}`}
            onClick={() => (t.estado === 'hecha' ? acciones.reabrir(t) : acciones.hecha(t))}
          />
        ) : (
          <span className="check fantasma" aria-hidden />
        )}
        <button className="tarea-cuerpo" onClick={() => setAbierta(!abierta)} aria-expanded={abierta}>
          <span className="tarea-titulo">{t.titulo}</span>
          <span className="tarea-meta">
            {mostrarDueno && <b>{dueno?.nombre}</b>}
            {t.estado === 'propuesta' && <em className="chip propuesta">Sin fecha · {t.origen === 'yamandu' ? 'la sugirió Yamandú' : `la pidió ${creador?.nombre ?? 'Yamandú'}`}</em>}
            {t.estado === 'en_curso' && <span className={vencida ? 'chip vencida' : ''}>{vencida ? `Venció ${fechaCorta(t.fechaCompromiso)}` : fechaCorta(t.fechaCompromiso)}</span>}
            {t.estado === 'hecha' && <span>Hecha {fechaCorta(t.hechaEl)}</span>}
            {t.estado === 'descartada' && <span>Descartada</span>}
            {archivos > 0 && <span>{archivos === 1 ? '1 archivo' : `${archivos} archivos`}</span>}
            {noche && <span className="de-noche">{nombreNoche(noche)} · {fechaCorta(noche.dia)}</span>}
          </span>
        </button>
      </div>

      {abierta && (
        <div className="tarea-detalle">
          {t.estado === 'propuesta' && mia && (
            <div className="renglon">
              <label>
                Me comprometo para el
                <input type="date" value={fecha} min={hoy} onChange={(e) => setFecha(e.target.value)} />
              </label>
              <button className="boton primario" onClick={() => acciones.aceptar(t, fecha)}>Aceptar</button>
            </div>
          )}
          {t.estado === 'propuesta' && !mia && <p className="nota">{dueno?.nombre} todavía no le puso fecha.</p>}

          {t.estado === 'en_curso' && !vencida && mia && (
            <div className="renglon">
              <label>
                Pasar la fecha al
                <input type="date" value={fecha} min={hoy} onChange={(e) => setFecha(e.target.value)} />
              </label>
              <button className="boton" onClick={() => acciones.reprogramar(t, fecha)}>Cambiar fecha</button>
            </div>
          )}

          {vencida && !enReunion && (
            <p className="nota aviso">
              Está vencida. Se resuelve en la reunión semanal: ahí se reprograma, se pasa a otro socio o se descarta.
            </p>
          )}

          {vencida && enReunion && (
            <div className="resolver">
              <div className="renglon">
                <label>
                  Nueva fecha
                  <input type="date" value={fecha} min={hoy} onChange={(e) => setFecha(e.target.value)} />
                </label>
                <button className="boton primario" onClick={() => acciones.resolver(t, { tipo: 'reprogramar', fecha })}>Reprogramar</button>
              </div>
              <div className="renglon">
                <label>
                  Pasarla a
                  <select value={pasarA} onChange={(e) => setPasarA(e.target.value)}>
                    <option value="">Elegir socio</option>
                    {datos.socios.filter((s) => s.id !== t.responsableId).map((s) => (
                      <option key={s.id} value={s.id}>{s.nombre}</option>
                    ))}
                  </select>
                </label>
                <button className="boton" onClick={() => acciones.resolver(t, { tipo: 'reasignar', responsableId: pasarA, fecha })}>Pasar</button>
              </div>
              <button className="boton peligro" onClick={() => acciones.resolver(t, { tipo: 'descartar' })}>Descartar la tarea</button>
            </div>
          )}

          <Adjuntos destino="tarea" id={t.id} />
          <ol className="historial">
            {t.historial.map((m, i) => (
              <li key={i}>
                <time>{fechaCorta(m.cuando.slice(0, 10))}</time>
                <span>{datos.socios.find((s) => s.id === m.por)?.nombre ?? (m.por === 'yamandu' ? 'Yamandú' : '—')}: {m.que}</span>
              </li>
            ))}
          </ol>
          {noche && <button className="enlace" onClick={() => ir(`/fecha/${noche.id}`)}>Ver la ficha de la fecha</button>}
        </div>
      )}
    </li>
  )
}

/** Algo que el asistente escuchó en el grupo. No entra al panel hasta que alguien lo confirma. */
/** Lo escuchado en los grupos: a la vista solo lo último; el resto se despliega. */
export function ListaPropuestas({ lista }: { lista: Propuesta[] }) {
  const [abierta, setAbierta] = useState(false)
  const resto = lista.length - 1
  return (
    <>
      <ul className="lista">{(abierta ? lista : lista.slice(0, 1)).map((p) => <FilaPropuesta key={p.id} p={p} />)}</ul>
      {resto > 0 && (
        <button className="boton desplegar" aria-expanded={abierta} onClick={() => setAbierta(!abierta)}>
          {abierta ? 'Mostrar solo la última' : resto === 1 ? 'Ver la otra' : `Ver las otras ${resto}`}
        </button>
      )}
    </>
  )
}

export function FilaPropuesta({ p }: { p: Propuesta }) {
  const { datos, yo, acciones } = useDatos()
  const quien = datos.socios.find((s) => s.id === p.dijo)
  const traspaso = p.tipo === 'responsable'
  const meToca = !traspaso || p.datos.responsableId === yo?.id
  const hora = p.dichoEl.slice(11, 16)
  const d = p.datos
  const detalle = [
    !traspaso && d.responsableId && `Para ${datos.socios.find((s) => s.id === d.responsableId)?.nombre ?? d.responsableId}`,
    d.fecha && `${p.tipo === 'pago' ? 'del' : 'para el'} ${fechaCorta(d.fecha)}`,
    d.nocheDia && `Fecha del ${fechaCorta(d.nocheDia)}`,
    d.campo && d.valor && `${d.campo}: ${d.valor}`,
    d.aQuien && `${d.movimiento === 'ingreso' ? 'De' : 'A'} ${d.aQuien}`,
    d.monto && `$${d.monto.toLocaleString('es-AR')}`,
    d.medio,
    d.estadoPago === 'pendiente' && (d.vence ? `vence el ${fechaCorta(d.vence)}` : 'sin fecha de pago'),
  ].filter(Boolean)
  const rotulo =
    p.tipo !== 'pago'
      ? TIPOS_PROPUESTA[p.tipo]
      : d.movimiento === 'ingreso'
        ? d.estadoPago === 'pendiente' ? 'A cobrar' : 'Ingreso'
        : d.estadoPago === 'pendiente' ? 'A pagar' : 'Egreso'
  const verAdjunto = () => abrirArchivo(() => acciones.comprobante(d), acciones.avisar)
  return (
    <li className={`propuesta ${p.confianza}`}>
      <span className="propuesta-tipo">{rotulo}{p.confianza === 'a_confirmar' && ' · con dudas'}</span>
      <b>{p.resumen}</b>
      {detalle.length > 0 && <small>{detalle.join(' · ')}</small>}
      {p.cita && (
        <blockquote>
          “{p.cita}”
          <cite>{quien?.nombre ?? p.dijo}{p.dichoEl && ` · ${fechaCorta(p.dichoEl.slice(0, 10))}${hora ? ` ${hora}` : ''}`}</cite>
        </blockquote>
      )}
      {p.duda && <p className="nota aviso">{p.duda}</p>}
      <div className="renglon">
        {meToca && <button className="boton primario" onClick={() => acciones.confirmarPropuesta(p)}>{traspaso ? 'Lo tomo' : 'Confirmar'}</button>}
        {(meToca || p.dijo === yo?.id) && <button className="boton" onClick={() => acciones.descartarPropuesta(p)}>{traspaso ? (meToca ? 'No es mío' : 'Retirar') : 'Descartar'}</button>}
        {!meToca && <small>Espera a que {datos.socios.find((x) => x.id === d.responsableId)?.nombre} lo acepte.</small>}
        {d.comprobante && <button className="boton" onClick={verAdjunto}>Ver adjunto</button>}
      </div>
    </li>
  )
}

export function NuevaTarea({ nocheId, responsable }: { nocheId?: string; responsable?: string }) {
  const { datos, yo, hoy, acciones } = useDatos()
  const [titulo, setTitulo] = useState('')
  const [para, setPara] = useState(responsable ?? yo?.id ?? '')
  const [fecha, setFecha] = useState(sumarDias(hoy, 3))
  const propia = para === yo?.id
  const socio = datos.socios.find((s) => s.id === para)

  return (
    <form
      className="nueva-tarea"
      onSubmit={(e) => {
        e.preventDefault()
        if (!titulo.trim()) return acciones.avisar('Escribí qué hay que hacer.')
        acciones.crearTarea({ titulo, responsableId: para, area: socio?.area ?? 'general', fechaCompromiso: propia ? fecha : null, nocheId })
        setTitulo('')
      }}
    >
      <input
        className="campo-grande"
        placeholder="¿Qué hay que hacer?"
        value={titulo}
        onChange={(e) => setTitulo(e.target.value)}
        aria-label="Tarea nueva"
      />
      <div className="renglon">
        <label>
          Para
          <select value={para} onChange={(e) => setPara(e.target.value)}>
            {datos.socios.map((s) => (
              <option key={s.id} value={s.id}>{s.id === yo?.id ? 'Mí' : s.nombre}</option>
            ))}
          </select>
        </label>
        {propia ? (
          <label>
            Para el
            <input type="date" value={fecha} min={hoy} onChange={(e) => setFecha(e.target.value)} />
          </label>
        ) : (
          <span className="nota">La fecha la pone {socio?.nombre}.</span>
        )}
        <button className="boton primario">Agregar</button>
      </div>
    </form>
  )
}
