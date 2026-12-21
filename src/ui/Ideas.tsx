import { useState } from 'react'
import { useDatos } from '../data/useDatos'
import { fechaCorta, sugerenciasOrdenadas } from '../domain/reglas'
import { Conector } from './Conector'
import { ESTADOS_SUGERENCIA, type EstadoSugerencia, type Sugerencia } from '../domain/types'
import { Inicial, Seccion, Vacio } from './comunes'

function FilaSugerencia({ s }: { s: Sugerencia }) {
  const { yo, acciones } = useDatos()
  const [estado, setEstado] = useState<EstadoSugerencia>(s.estado)
  const [respuesta, setRespuesta] = useState(s.respuesta)
  const mia = yo?.id === s.socioId
  const abierta = s.estado === 'nueva' || s.estado === 'en_curso'
  const cambio = estado !== s.estado || respuesta.trim() !== s.respuesta

  return (
    <li className={`idea ${s.estado}`}>
      <span className={`estado ${s.estado}`}>{ESTADOS_SUGERENCIA[s.estado]}</span>
      <p className="idea-texto">{s.texto}</p>
      <small>Anotada el {fechaCorta(s.creadaEl.slice(0, 10))}</small>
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

/** Lo que cada socio necesita del panel. Las ven todos; Tomás marca qué se va sumando. */
export function Ideas() {
  const { datos, yo, acciones } = useDatos()
  const [texto, setTexto] = useState('')
  const orden = [...datos.socios].sort((a, b) => Number(b.id === yo?.id) - Number(a.id === yo?.id))

  return (
    <>
      <header className="portada chica">
        <h1>Ideas</h1>
        <p className="bajada">Anotá lo que te gustaría que el panel tenga, cambie o deje de tener. Tomás lo va sumando.</p>
      </header>

      <form
        className="nueva-tarea"
        onSubmit={(e) => {
          e.preventDefault()
          if (!texto.trim()) return acciones.avisar('Escribí qué te gustaría que tenga el panel.')
          acciones.sugerir(texto)
          setTexto('')
        }}
      >
        <textarea className="campo-grande" placeholder="¿Qué te falta en el panel?" aria-label="Idea nueva" value={texto} onChange={(e) => setTexto(e.target.value)} />
        <div className="renglon">
          <button className="boton primario">Anotar</button>
        </div>
      </form>

      {orden.map((socio) => {
        const suyas = sugerenciasOrdenadas(datos.sugerencias.filter((s) => s.socioId === socio.id))
        const propio = socio.id === yo?.id
        if (!suyas.length && !propio) return null
        return (
          <Seccion key={socio.id} titulo={propio ? 'Las mías' : socio.nombre} extra={<Inicial socio={socio} chico />}>
            {suyas.length === 0 ? <Vacio>Todavía no anotaste ninguna.</Vacio> : <ul className="lista">{suyas.map((s) => <FilaSugerencia key={s.id + s.estado + s.respuesta} s={s} />)}</ul>}
          </Seccion>
        )
      })}
      <Conector />
    </>
  )
}
