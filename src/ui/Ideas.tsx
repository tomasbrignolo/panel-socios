import { useState } from 'react'
import { useDatos } from '../data/useDatos'
import { cuandoCorrio, estadoSistema, fechaCorta, sugerenciasOrdenadas, type EstadoCosa } from '../domain/reglas'
import { Conector } from './Conector'
import { ESTADOS_SUGERENCIA, type EstadoSugerencia, type Sugerencia } from '../domain/types'
import { Inicial, Seccion, Vacio } from './comunes'

function FilaSugerencia({ s }: { s: Sugerencia }) {
  const { yo, datos, acciones } = useDatos()
  const autor = datos.socios.find((x) => x.id === s.socioId)
  const [estado, setEstado] = useState<EstadoSugerencia>(s.estado)
  const [respuesta, setRespuesta] = useState(s.respuesta)
  const mia = yo?.id === s.socioId
  const abierta = s.estado === 'nueva' || s.estado === 'en_curso'
  const cambio = estado !== s.estado || respuesta.trim() !== s.respuesta

  return (
    <li className={`idea ${s.estado}`}>
      <span className={`estado ${s.estado}`}>{ESTADOS_SUGERENCIA[s.estado]}</span>
      <p className="idea-texto">{s.texto}</p>
      <small>{autor && s.origen !== 'revision' && <Inicial socio={autor} chico />} {s.origen === 'revision' ? 'Yamandú, en la revisión diaria' : `${mia ? 'Vos' : autor?.nombre ?? 'Un socio'}${s.origen === 'conector' ? ', desde su Claude' : ''}`} · {fechaCorta(s.creadaEl.slice(0, 10))}</small>
      {s.respuesta && !yo?.esAdmin && <p className="idea-respuesta">Tomás: {s.respuesta}</p>}
      {yo?.esAdmin ? (
        <div className="renglon">
          <label>
            Estado
            <select value={estado} onChange={(e) => setEstado(e.target.value as EstadoSugerencia)}>
              {(Object.keys(ESTADOS_SUGERENCIA) as EstadoSugerencia[]).map((k) => <option key={k} value={k}>{ESTADOS_SUGERENCIA[k]}</option>)}
            </select>
          </label>
          <label className="crece">
            Comentario
            <input value={respuesta} onChange={(e) => setRespuesta(e.target.value)} placeholder="Opcional" />
          </label>
          <button className="boton primario" disabled={!cambio} onClick={() => acciones.responderSugerencia(s, estado, respuesta)}>Guardar</button>
        </div>
      ) : (
        mia && abierta && <button className="enlace" onClick={() => acciones.responderSugerencia(s, 'descartada', '')}>Retirarla</button>
      )}
    </li>
  )
}

const ROTULO: Record<EstadoCosa, [string, string]> = {
  bien: ['Funciona', 'lista'],
  a_pedido: ['A pedido', 'lista'],
  fallo: ['Falló', 'sin_programa'],
  atrasado: ['Atrasado', 'faltan'],
  sin_registro: ['Sin registro todavía', 'faltan'],
}

/** Cuándo corrió por última vez cada parte del sistema y cómo le fue. Lo mira sola una revisión diaria. */
function EstadoDelSistema() {
  const { datos } = useDatos()
  const ahora = new Date().toISOString()
  const cosas = estadoSistema(datos, ahora)
  const revision = cosas.find((c) => c.id === 'revision')!
  const mal = cosas.filter((c) => c.id !== 'revision' && (c.estado === 'fallo' || c.estado === 'atrasado')).length
  const nuevas = cosas.filter((c) => c.estado === 'sin_registro' && c.id !== 'revision').length
  const problemas = revision.partes.filter((p) => !p.ok)
  const avisos = revision.partes.filter((p) => p.ok)

  return (
    <Seccion titulo="Estado del sistema">
      <p className="nota">
        {mal ? `${mal === 1 ? 'Hay 1 cosa' : `Hay ${mal} cosas`} para mirar.` : nuevas ? 'Algunas cosas todavía no dejaron su primer registro: aparece solo en cuanto corran.' : 'Todo lo que tiene que correr solo está corriendo.'}{' '}
        {revision.cuando ? `Última revisión automática: ${cuandoCorrio(revision.cuando, ahora)}.` : 'La revisión automática corre todos los días a las 9:30; todavía no hizo la primera.'}
      </p>
      {problemas.length > 0 && (
        <div className="idea">
          <span className="estado sin_programa">La revisión encontró</span>
          <ul className="salud-partes">{problemas.map((p) => <li key={p.nombre}>{p.nombre}</li>)}</ul>
        </div>
      )}
      {avisos.length > 0 && (
        <div className="idea">
          <span className="estado faltan">Para mirar</span>
          <ul className="salud-partes">{avisos.map((p) => <li key={p.nombre}>{p.nombre}</li>)}</ul>
        </div>
      )}
      <ul className="lista">
        {cosas.map((c) => (
          <li key={c.id} className="idea">
            <span className={`estado ${ROTULO[c.estado][1]}`}>{ROTULO[c.estado][0]}</span>
            <b>{c.nombre}</b>
            <small>
              {c.cuando ? `Última corrida: ${cuandoCorrio(c.cuando, ahora)}` : 'Todavía no dejó registro de ninguna corrida'}
              {c.detalle && ` · ${c.detalle}`}
            </small>
            {c.id !== 'revision' && c.partes.length > 0 && (
              <ul className="salud-partes">
                {c.partes.map((p) => <li key={p.nombre} className={p.ok ? '' : 'mal'}>{p.ok ? '✓' : '✕'} {p.nombre}{p.detalle && ` — ${p.detalle}`}</li>)}
              </ul>
            )}
            <small>{c.ritmo}</small>
          </li>
        ))}
      </ul>
    </Seccion>
  )
}

/** Lo que cada socio necesita del panel. Las ven todos; Tomás marca qué se va sumando. */
export function Ideas() {
  const { datos, acciones } = useDatos()
  const [texto, setTexto] = useState('')
  const todas = sugerenciasOrdenadas(datos.sugerencias)

  return (
    <>
      <header className="portada chica">
        <h1>Desarrollo.</h1>
        <p className="bajada">Cómo viene funcionando el sistema y qué se le va sumando. Una revisión automática lo mira todos los días y deja sus sugerencias acá.</p>
      </header>

      <EstadoDelSistema />

      <Seccion titulo="Mejoras">
        <p className="nota">Anotá lo que te gustaría que el panel tenga, cambie o deje de tener. Se ven las de todos, también las que propone Yamandú; Tomás las va sumando.</p>
      </Seccion>

      <form
        className="nueva-tarea"
        onSubmit={(e) => {
          e.preventDefault()
          if (!texto.trim()) return acciones.avisar('Escribí qué te gustaría que tenga el panel.')
          acciones.sugerir(texto)
          setTexto('')
        }}
      >
        <textarea className="campo-grande" placeholder="¿Qué te falta en el panel?" aria-label="Mejora nueva" value={texto} onChange={(e) => setTexto(e.target.value)} />
        <div className="renglon">
          <button className="boton primario">Anotar</button>
        </div>
      </form>

      <Seccion titulo="De todos">
        {todas.length === 0 ? <Vacio>Todavía no hay ninguna anotada.</Vacio> : <ul className="lista">{todas.map((s) => <FilaSugerencia key={s.id + s.estado + s.respuesta} s={s} />)}</ul>}
      </Seccion>
      <Conector />
    </>
  )
}
