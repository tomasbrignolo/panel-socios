import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { pedir } from '../asistente/cliente'
import { estadoDelPanel } from '../asistente/estado'
import { useDatos } from '../data/useDatos'
import {
  actaDe,
  actasPorMes,
  temasDeReunion,
  escuchadoPara,
  esVencida,
  estaAbierta,
  faltantes,
  fechaCorta,
  fechaLarga,
  lunesDe,
  nombreNoche,
  porFecha,
  proximasNoches,
  repasoReunion,
  resumenSemana,
  reunionAbierta,
  situacionNoche,
  sumarDias,
  tableroDe,
  type SituacionNoche,
  textoLista,
} from '../domain/reglas'
import { AREAS, FORMATOS, type Bloque, type Noche } from '../domain/types'
import { Adjuntos } from './Adjuntos'
import { FilaTarea, ListaPropuestas, Inicial, NuevaTarea, Seccion, Vacio, ir } from './comunes'

const SITUACION: Record<SituacionNoche, string> = {
  lista: 'Lista',
  faltan: 'Faltan cosas',
  sin_programa: 'Sin programa',
  realizada: 'Realizada',
  cancelada: 'Cancelada',
}

export function FilaNoche({ n }: { n: Noche }) {
  const { datos, hoy } = useDatos()
  const sit = situacionNoche(n, datos.tareas, hoy)
  const falta = sit === 'faltan' ? faltantes(n, datos.tareas, hoy) : []
  const lista = textoLista(datos, n.dia, hoy)
  const dias = Math.round((Date.parse(n.dia) - Date.parse(hoy)) / 86400000)
  return (
    <li>
      <button className={`noche ${sit}`} onClick={() => ir(`/fecha/${n.id}`)}>
        <span className="noche-dia">
          <b>{fechaCorta(n.dia)}</b>
          <small>{dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : dias > 0 ? `en ${dias} días` : ''}</small>
        </span>
        <span className="noche-info">
          <span className={`estado ${sit}`}>{SITUACION[sit]}</span>
          <span className="noche-nombre">{nombreNoche(n)}</span>
          <small>
            {n.formato ? FORMATOS[n.formato] : 'Formato a definir'}
            {falta.length > 0 && ` · falta ${falta.join(', ')}`}
            {lista && ` · ${lista}`}
          </small>
        </span>
        <span className="flecha" aria-hidden>›</span>
      </button>
    </li>
  )
}

let pidiendoConsejo = false

/** Lo que Yamandú le aconseja al equipo hoy. Lo pide el primero que entra cada día y queda para los cinco. */
function Aconseja() {
  const { datos, yo, hoy, cargando, acciones } = useDatos()
  const [esperando, setEsperando] = useState(false)
  const deHoy = datos.consejos.find((c) => c.dia === hoy)

  useEffect(() => {
    if (!yo || cargando || deHoy || pidiendoConsejo) return
    pidiendoConsejo = true
    setEsperando(true)
    ;(async () => {
      try {
        const destino = await acciones.asistente()
        if (!destino) return
        const r = await pedir(destino, [{ role: 'user', content: '[Consejo del día] Escribí lo que va a leer todo el equipo hoy en Inicio.' }], estadoDelPanel(acciones.leerDatos(), hoy), hoy)
        const texto = r.contenido.filter((b) => b.type === 'text').map((b) => String((b as { text?: unknown }).text ?? '').trim()).join('\n').trim()
        if (texto) await acciones.guardarConsejo(texto)
      } catch {
        // Sin consejo hoy: Inicio se ve igual que siempre.
      } finally {
        pidiendoConsejo = false
        setEsperando(false)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yo?.id, cargando, deHoy?.id, hoy])

  if (!deHoy && !esperando) return null
  return (
    <section className="aconseja" aria-label="Yamandú aconseja">
      <span className="asistente-cara" aria-hidden><img src={`${import.meta.env.BASE_URL}yamandu.png`} alt="" width="26" height="26" /></span>
      <div>
        <h2>Yamandú aconseja</h2>
        {deHoy ? deHoy.texto.split('\n').filter((l) => l.trim()).map((l, i) => <p key={i}>{l}</p>) : <p className="nota">Mirando cómo viene el día…</p>}
      </div>
    </section>
  )
}

/** Lo que hay que pagar o cobrar en las próximas dos semanas, y lo atrasado. */
function PlataQueViene() {
  const { datos, hoy } = useDatos()
  const hasta = sumarDias(hoy, 14)
  const vienen = datos.pagos
    .filter((p) => p.estado === 'pendiente' && (!p.vence || p.vence <= hasta))
    .sort((a, b) => ((a.vence ?? '9') < (b.vence ?? '9') ? -1 : 1))
  return (
    <Seccion titulo="Pagos y cobros que vienen" extra={<button className="enlace" onClick={() => ir('/plata')}>Ver Finanzas</button>}>
      {vienen.length === 0 ? (
        <Vacio>Nada para pagar ni cobrar en las próximas dos semanas.</Vacio>
      ) : (
        <ul className="lista">
          {vienen.map((p) => (
            <li key={p.id} className={`movimiento ${p.vence && p.vence < hoy ? 'atrasado' : ''}`}>
              <div className="movimiento-linea">
                <b>{p.tipo === 'ingreso' ? 'Cobrar a' : 'Pagar a'} {p.aQuien}</b>
                <strong>${p.monto.toLocaleString('es-AR')}</strong>
              </div>
              <small>{p.vence ? `${p.vence < hoy ? 'Venció' : 'Vence'} ${fechaCorta(p.vence)}` : 'Sin fecha'}{p.nota && ` · ${p.nota}`}</small>
            </li>
          ))}
        </ul>
      )}
    </Seccion>
  )
}

export function Inicio() {
  const { datos, yo, hoy, acciones } = useDatos()
  const semana = resumenSemana(datos, hoy)
  const lunes = lunesDe(hoy)
  const noches = proximasNoches(datos, hoy, 21)
  const sinPrograma = noches.filter((n) => situacionNoche(n, datos.tareas, hoy) === 'sin_programa').length
  const vencidas = datos.tareas.filter((t) => esVencida(t, hoy)).length
  const mias = datos.tareas.filter((t) => t.responsableId === yo?.id && estaAbierta(t)).sort(porFecha)
  const paraAceptar = mias.filter((t) => t.estado === 'propuesta')
  const tablero = tableroDe(datos, yo?.id ?? '')
  const escuchado = escuchadoPara(datos, yo?.id ?? '')

  const bloques: Record<Bloque, ReactNode> = {
    aconseja: (
      <Aconseja />
    ),
    escuchado: escuchado.length > 0 && (
        <Seccion titulo={`El asistente escuchó (${escuchado.length})`}>
          <p className="nota">Salió del grupo de WhatsApp. No entra al panel hasta que alguien lo confirme.</p>
          <ListaPropuestas lista={escuchado} />
        </Seccion>
      ),
    pedidos: paraAceptar.length > 0 && (
        <Seccion titulo="Te pidieron esto">
          <p className="nota">Ponele fecha a cada una para tomarla. Tocá la tarea para verla.</p>
          <ul className="lista">{paraAceptar.map((t) => <FilaTarea key={t.id} t={t} />)}</ul>
        </Seccion>
      ),
    semana: (
      <Seccion titulo="La semana de los cinco" extra={<button className="enlace" onClick={() => ir('/tareas')}>Ver tareas</button>}>
        <ul className="semana">
          {semana.map((r) => (
            <li key={r.socio.id}>
              <button className="socio" onClick={() => ir(`/tareas/${r.socio.id}`)}>
                <Inicial socio={r.socio} />
                <span className="socio-nombre">
                  <b>{r.socio.nombre}</b>
                  <small>{AREAS[r.socio.area]}</small>
                </span>
                <span className="barra" aria-hidden>
                  <i style={{ width: r.total ? `${(r.hechas / r.total) * 100}%` : '0%' }} />
                </span>
                <span className="socio-cuenta">
                  <b>{r.total ? `${r.hechas} de ${r.total}` : 'Sin tareas'}</b>
                  <small>
                    {r.vencidas > 0 && <em className="rojo">{r.vencidas === 1 ? '1 vencida' : `${r.vencidas} vencidas`}</em>}
                    {r.vencidas > 0 && r.propuestas > 0 && ' · '}
                    {r.propuestas > 0 && `${r.propuestas} sin fecha`}
                    {r.vencidas === 0 && r.propuestas === 0 && r.total > 0 && (r.hechas === r.total ? 'al día' : 'en curso')}
                  </small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Seccion>
    ),
    fechas: (
      <Seccion titulo="Próximas fechas" extra={<button className="enlace" onClick={() => ir('/fechas')}>Ver calendario</button>}>
        <ul className="lista">{noches.map((n) => <FilaNoche key={n.id} n={n} />)}</ul>
      </Seccion>
    ),
    mio: (
      <Seccion titulo="Lo tuyo">
        {mias.filter((t) => t.estado === 'en_curso').length === 0 ? (
          <Vacio>No tenés tareas en curso.</Vacio>
        ) : (
          <ul className="lista">{mias.filter((t) => t.estado === 'en_curso').map((t) => <FilaTarea key={t.id} t={t} />)}</ul>
        )}
        <NuevaTarea />
      </Seccion>
    ),
    plata: <PlataQueViene />,
  }

  return (
    <>
      <header className="portada">
        <p className="sobre">Semana del {fechaCorta(lunes)} al {fechaCorta(sumarDias(lunes, 6))}</p>
        <h1>Hola, {yo?.nombre}.</h1>
        <p className="bajada">
          {vencidas === 0 && sinPrograma === 0 && 'Todo al día: ninguna tarea vencida y las próximas fechas tienen programa.'}
          {vencidas > 0 && `${vencidas === 1 ? 'Hay 1 tarea vencida' : `Hay ${vencidas} tareas vencidas`} para resolver en la reunión.`}
          {sinPrograma > 0 && ` ${sinPrograma === 1 ? 'Hay 1 noche sin programa' : `Hay ${sinPrograma} noches sin programa`} en las próximas tres semanas.`}
        </p>
      </header>

      {tablero.inicio.map((b) => <Fragment key={b}>{bloques[b]}</Fragment>)}

      {tablero.propio && (
        <p className="nota">
          Este tablero lo armaste con Yamandú. <button className="enlace" onClick={acciones.tableroDeFabrica}>Volver al original</button>
        </p>
      )}
    </>
  )
}

export function Tareas({ socioId }: { socioId?: string }) {
  const { datos, yo, hoy } = useDatos()
  const [verCerradas, setVerCerradas] = useState(false)
  const elegido = socioId ?? yo?.id ?? ''
  const socio = datos.socios.find((s) => s.id === elegido)
  const suyas = datos.tareas.filter((t) => t.responsableId === elegido)
  const vencidas = suyas.filter((t) => esVencida(t, hoy)).sort(porFecha)
  const enCurso = suyas.filter((t) => t.estado === 'en_curso' && !esVencida(t, hoy)).sort(porFecha)
  const propuestas = suyas.filter((t) => t.estado === 'propuesta')
  const cerradas = suyas.filter((t) => !estaAbierta(t)).sort((a, b) => ((a.hechaEl ?? '') < (b.hechaEl ?? '') ? 1 : -1))

  return (
    <>
      <header className="portada chica">
        <h1>Tareas</h1>
        <div className="pestanas" role="tablist">
          {datos.socios.map((s) => (
            <button key={s.id} role="tab" aria-selected={s.id === elegido} onClick={() => ir(`/tareas/${s.id}`)}>
              <Inicial socio={s} chico />
              {s.id === yo?.id ? 'Yo' : s.nombre}
            </button>
          ))}
        </div>
      </header>

      {vencidas.length > 0 && (
        <Seccion titulo={`Vencidas (${vencidas.length})`}>
          <p className="nota aviso">Se resuelven en la reunión semanal.</p>
          <ul className="lista">{vencidas.map((t) => <FilaTarea key={t.id} t={t} />)}</ul>
        </Seccion>
      )}
      {propuestas.length > 0 && (
        <Seccion titulo={`Sin fecha (${propuestas.length})`}>
          <p className="nota">{elegido === yo?.id ? 'Te las pidieron. Ponele fecha para tomarlas.' : `Esperan que ${socio?.nombre} les ponga fecha.`}</p>
          <ul className="lista">{propuestas.map((t) => <FilaTarea key={t.id} t={t} />)}</ul>
        </Seccion>
      )}
      <Seccion titulo={`En curso (${enCurso.length})`}>
        {enCurso.length === 0 ? <Vacio>Nada en curso.</Vacio> : <ul className="lista">{enCurso.map((t) => <FilaTarea key={t.id} t={t} />)}</ul>}
        <NuevaTarea key={elegido} responsable={elegido} />
      </Seccion>
      {cerradas.length > 0 && (
        <Seccion
          titulo={`Cerradas (${cerradas.length})`}
          extra={<button className="enlace" onClick={() => setVerCerradas(!verCerradas)}>{verCerradas ? 'Ocultar' : 'Mostrar'}</button>}
        >
          {verCerradas && <ul className="lista">{cerradas.map((t) => <FilaTarea key={t.id} t={t} />)}</ul>}
        </Seccion>
      )}
    </>
  )
}

export function Fechas() {
  const { datos, hoy } = useDatos()
  const [dia, setDia] = useState('')
  const limite = sumarDias(hoy, 21)
  const noches = datos.noches.filter((n) => n.dia >= hoy && n.dia <= limite).sort((a, b) => (a.dia < b.dia ? -1 : 1))
  // Todo el calendario, por año y por mes: los años que vienen van hacia adelante; los que ya pasaron, hacia atrás.
  const esteAnio = hoy.slice(0, 4)
  const anios = [...new Set(datos.noches.map((n) => n.dia.slice(0, 4)))].sort((a, b) => (a < b ? 1 : -1))
  const delAnio = (anio: string) => {
    const haciaAtras = anio <= esteAnio
    const orden = (x: string, y: string) => (x === y ? 0 : (x < y) === haciaAtras ? 1 : -1)
    const meses = new Map<string, Noche[]>()
    for (const n of datos.noches.filter((x) => x.dia.startsWith(anio)).sort((x, y) => orden(x.dia, y.dia))) {
      meses.set(n.dia.slice(0, 7), [...(meses.get(n.dia.slice(0, 7)) ?? []), n])
    }
    return [...meses]
  }
  const cuantas = (n: number) => (n === 1 ? '1 fecha' : `${n} fechas`)
  const MES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

  return (
    <>
      <header className="portada chica">
        <h1>Fechas</h1>
        <p className="bajada">Las próximas tres semanas y, abajo, todo el calendario por año y por mes. Tocá una noche para abrir su ficha.</p>
      </header>
      {noches.length > 0 && (
        <Seccion titulo="Lo que viene">
          <ul className="lista">{noches.map((n) => <FilaNoche key={n.id} n={n} />)}</ul>
        </Seccion>
      )}
      <Seccion titulo="Otra fecha">
        <form
          className="renglon"
          onSubmit={(e) => {
            e.preventDefault()
            if (dia) ir(`/fecha/n_${dia}`)
          }}
        >
          <label>
            Cargar una noche que no es viernes ni sábado
            <input type="date" value={dia} min={hoy} onChange={(e) => setDia(e.target.value)} />
          </label>
          <button className="boton" disabled={!dia}>Abrir ficha</button>
        </form>
      </Seccion>
      {anios.map((anio) => {
        const meses = delAnio(anio)
        return (
          <details key={anio} className="plegable">
            <summary>
              <b>{anio}</b>
              <small>{cuantas(meses.reduce((n, [, lista]) => n + lista.length, 0))}</small>
            </summary>
            <div className="plegable-cuerpo">
              <ul className="meses">
                {meses.map(([mes, lista]) => (
                  <li key={mes}>
                    <details>
                      <summary>
                        <b>{MES[Number(mes.slice(5)) - 1]}</b>
                        <small>{cuantas(lista.length)}</small>
                      </summary>
                      <ul className="lista en-mes">{lista.map((n) => <FilaNoche key={n.id} n={n} />)}</ul>
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          </details>
        )
      })}
    </>
  )
}

export function Reunion() {
  const { datos, yo, hoy, acciones } = useDatos()
  const [texto, setTexto] = useState('')
  const [resp, setResp] = useState('')
  const abierta = reunionAbierta(datos)
  const repaso = repasoReunion(datos, hoy)
  const deLaReunion = abierta ? datos.decisiones.filter((d) => d.reunionId === abierta.id).sort((x, y) => (x.dia < y.dia ? 1 : -1)) : []
  const decisiones = deLaReunion.filter((d) => d.tipo !== 'aviso')
  // Los temas hablados en los grupos entran frescos; lo que no se trata pasa a la reunión siguiente.
  const temas = abierta ? temasDeReunion(datos, abierta, hoy) : { pendientes: [], tratados: [] }
  const totalVencidas = repaso.porSocio.reduce((n, s) => n + s.vencidas.length, 0)
  const nombre = (id: string | null) => datos.socios.find((s) => s.id === id)?.nombre

  if (!abierta) {
    return (
      <>
        <header className="portada chica">
          <h1>Reunión semanal</h1>
          <p className="bajada">
            Al abrirla, el panel arma solo el repaso: qué cumplió cada uno, qué quedó vencido y qué fechas vienen.
            {totalVencidas > 0 && ` Hay ${totalVencidas === 1 ? '1 tarea vencida' : `${totalVencidas} tareas vencidas`} esperando.`}
          </p>
          <button className="boton primario grande" onClick={acciones.abrirReunion}>Abrir la reunión de hoy</button>
        </header>
        {repaso.fueraDeReunion.length > 0 && (
          <Seccion titulo="Para definir en la reunión">
            <ul className="decisiones">{repaso.fueraDeReunion.map((d) => <li key={d.id}>{d.texto}<small>{nombre(d.creadaPor)} · {fechaCorta(d.dia)}</small><Adjuntos destino="decision" id={d.id} /></li>)}</ul>
          </Seccion>
        )}
        <Actas />
      </>
    )
  }

  return (
    <>
      <header className="portada chica">
        <p className="sobre">Reunión abierta</p>
        <h1>{fechaLarga(abierta.dia)}</h1>
        <div className="asistentes">
          {datos.socios.map((s) => {
            const esta = abierta.asistentes.includes(s.id)
            return (
              <button
                key={s.id}
                aria-pressed={esta}
                onClick={() =>
                  acciones.guardarReunion({ ...abierta, asistentes: esta ? abierta.asistentes.filter((x) => x !== s.id) : [...abierta.asistentes, s.id] })
                }
              >
                <Inicial socio={s} chico />
                {s.nombre}
              </button>
            )
          })}
        </div>
      </header>

      <Seccion titulo="1 · Qué pasó desde la última vez">
        <ul className="repaso">
          {repaso.porSocio.map((s) => (
            <li key={s.socio.id}>
              <Inicial socio={s.socio} />
              <div>
                <b>{s.socio.nombre}</b>
                <p>
                  {s.cumplidas.length === 0 ? 'No cerró tareas' : s.cumplidas.length === 1 ? 'Cerró 1 tarea' : `Cerró ${s.cumplidas.length} tareas`}
                  {s.vencidas.length > 0 && <em className="rojo"> · {s.vencidas.length === 1 ? '1 vencida' : `${s.vencidas.length} vencidas`}</em>}
                  {s.propuestas.length > 0 && ` · ${s.propuestas.length} sin fecha`}
                </p>
                {s.cumplidas.length > 0 && <small>{s.cumplidas.map((t) => t.titulo).join(' · ')}</small>}
              </div>
            </li>
          ))}
        </ul>
      </Seccion>

      <Seccion titulo={`2 · Vencidas para resolver (${totalVencidas})`}>
        {totalVencidas === 0 ? (
          <Vacio>Ninguna tarea vencida.</Vacio>
        ) : (
          <>
            <p className="nota">Para cada una: nueva fecha, otro socio o descartarla. Tocá la tarea.</p>
            <ul className="lista">{repaso.porSocio.flatMap((s) => s.vencidas).map((t) => <FilaTarea key={t.id} t={t} enReunion mostrarDueno />)}</ul>
          </>
        )}
      </Seccion>

      <Seccion titulo="3 · Fechas de las próximas tres semanas">
        <ul className="lista">{repaso.noches.map((x) => <FilaNoche key={x.noche.id} n={x.noche} />)}</ul>
      </Seccion>

      <Seccion titulo="4 · Decisiones">
        {repaso.fueraDeReunion.length > 0 && (
          <>
            <p className="nota">Se habló en los grupos esta semana y falta definirlo acá:</p>
            <ul className="decisiones">{repaso.fueraDeReunion.map((d) => <li key={d.id}>{d.texto}<small>{nombre(d.creadaPor)} · {fechaCorta(d.dia)}</small><Adjuntos destino="decision" id={d.id} /></li>)}</ul>
          </>
        )}
        {temas.pendientes.length > 0 && (
          <>
            <p className="nota">Para definir hoy. Lo que no se trate pasa solo a la próxima reunión:</p>
            <ul className="decisiones">
              {temas.pendientes.map((d) => (
                <li key={d.id}>
                  {d.texto}
                  <small>{fechaCorta(d.dia)}{d.estadoTema === 'pasa' && ' · viene de una reunión anterior'}</small>
                  <button className="enlace tema-accion" onClick={() => acciones.marcarTema(d, true)}>Ya se trató</button>
                </li>
              ))}
            </ul>
          </>
        )}
        {temas.tratados.length > 0 && (
          <>
            <p className="nota">Tratado en esta reunión:</p>
            <ul className="decisiones">
              {temas.tratados.map((d) => (
                <li key={d.id} className="tema-tratado">
                  {d.texto}
                  <button className="enlace tema-accion" onClick={() => acciones.marcarTema(d, false)}>Volver a pendiente</button>
                </li>
              ))}
            </ul>
          </>
        )}
        {decisiones.length > 0 && <p className="nota">Ya decidido:</p>}
        <ul className="decisiones">
          {decisiones.map((d) => (
            <li key={d.id}>{d.texto}{d.responsableId && <small>A cargo de {nombre(d.responsableId)}</small>}<Adjuntos destino="decision" id={d.id} /></li>
          ))}
        </ul>
        <form
          className="nueva-tarea"
          onSubmit={(e) => {
            e.preventDefault()
            if (!texto.trim()) return acciones.avisar('Escribí qué se decidió.')
            acciones.decidir({ texto, responsableId: resp || null })
            if (resp) acciones.crearTarea({ titulo: texto, responsableId: resp, area: datos.socios.find((s) => s.id === resp)?.area ?? 'general', fechaCompromiso: null })
            setTexto('')
            setResp('')
          }}
        >
          <textarea className="campo-grande" rows={2} placeholder="¿Qué se decidió?" value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Decisión" />
          <div className="renglon">
            <label>
              Queda a cargo de
              <select value={resp} onChange={(e) => setResp(e.target.value)}>
                <option value="">Nadie en particular</option>
                {datos.socios.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
              </select>
            </label>
            {resp && <span className="nota">Se le crea la tarea{resp === yo?.id ? ' sin fecha' : `; la fecha la pone ${nombre(resp)}`}.</span>}
            <button className="boton primario">Anotar</button>
          </div>
        </form>
      </Seccion>

      <Seccion titulo="5 · Cerrar">
        <textarea
          className="campo-grande"
          rows={8}
          placeholder="Resumen y notas de la reunión. Queda en el acta para consultarlo después."
          defaultValue={abierta.notas}
          onBlur={(e) => e.target.value !== abierta.notas && acciones.guardarReunion({ ...abierta, notas: e.target.value })}
          aria-label="Notas"
        />
        <button className="boton primario grande" onClick={() => acciones.cerrarReunion(abierta)}>Cerrar el acta</button>
        <p className="nota">
          {yo?.esAdmin ? 'Una vez cerrada no se modifica.' : 'El acta la cierra Tomás. Una vez cerrada no se modifica.'}
          {' '}Lo que quede sin tratar y las tareas vencidas sin resolver pasan a la próxima reunión.
        </p>
      </Seccion>
      <Actas />
    </>
  )
}

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

/** El historial: todas las actas cerradas, por año y por mes, para abrirlas y consultarlas. */
function Actas() {
  const { datos } = useDatos()
  const anios = actasPorMes(datos)
  const nombre = (id: string | null) => datos.socios.find((s) => s.id === id)?.nombre
  const cuantas = (n: number) => (n === 1 ? '1 reunión' : `${n} reuniones`)
  if (anios.length === 0) {
    return (
      <Seccion titulo="Reuniones anteriores">
        <Vacio>Todavía no hay actas. La primera reunión deja la primera.</Vacio>
      </Seccion>
    )
  }
  return (
    <Seccion titulo="Reuniones anteriores">
      {anios.map(({ anio, meses }, i) => (
        <details key={anio} className="plegable" open={i === 0}>
          <summary>
            <b>{anio}</b>
            <small>{cuantas(meses.reduce((n, m) => n + m.actas.length, 0))}</small>
          </summary>
          <div className="plegable-cuerpo">
            {meses.map(({ mes, actas }) => (
              <details key={mes} className="actas-mes" open={i === 0 && mes === meses[0].mes}>
                <summary>
                  <b>{MESES[Number(mes.slice(5)) - 1]}</b>
                  <small>{cuantas(actas.length)}</small>
                </summary>
                {actas.map((r) => {
                  const a = actaDe(datos, r)
                  const pasaron = a.temasQuePasaron.length + a.tareasQuePasaron.length
                  return (
                    <details key={r.id} className="acta">
                      <summary>
                        <b>{fechaLarga(r.dia)}</b>
                        <small>
                          {a.decisiones.length === 1 ? '1 decisión' : `${a.decisiones.length} decisiones`}
                          {pasaron > 0 && ` · ${pasaron === 1 ? '1 pendiente pasó' : `${pasaron} pendientes pasaron`} a la siguiente`}
                        </small>
                      </summary>
                      <div className="acta-cuerpo">
                        <p className="nota">Estuvieron: {r.asistentes.map(nombre).join(', ')}</p>
                        {r.notas && (
                          <>
                            <h4>Resumen</h4>
                            <p className="acta-notas">{r.notas}</p>
                          </>
                        )}
                        <h4>Decisiones</h4>
                        {a.decisiones.length === 0 ? (
                          <p className="nota">No se anotó ninguna decisión.</p>
                        ) : (
                          <ul className="decisiones">
                            {a.decisiones.map((d) => (
                              <li key={d.id}>{d.texto}{d.responsableId && <small>A cargo de {nombre(d.responsableId)}</small>}<Adjuntos destino="decision" id={d.id} /></li>
                            ))}
                          </ul>
                        )}
                        {a.tratados.length > 0 && (
                          <>
                            <h4>Se trató</h4>
                            <ul className="decisiones">{a.tratados.map((d) => <li key={d.id}>{d.texto}</li>)}</ul>
                          </>
                        )}
                        {pasaron > 0 && (
                          <>
                            <h4>No se trató y pasó a la reunión siguiente</h4>
                            <ul className="decisiones">
                              {a.temasQuePasaron.map((d) => <li key={d.id}>{d.texto}</li>)}
                              {a.tareasQuePasaron.map((t) => <li key={t.id}>{t.titulo}<small>Tarea vencida de {nombre(t.responsableId)}</small></li>)}
                            </ul>
                          </>
                        )}
                      </div>
                    </details>
                  )
                })}
              </details>
            ))}
          </div>
        </details>
      ))}
    </Seccion>
  )
}
