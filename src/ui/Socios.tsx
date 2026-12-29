import { useDatos } from '../data/useDatos'
import { estaAbierta } from '../domain/reglas'
import { Inicial, ir } from './comunes'

/** Quién se ocupa de qué. Es la regla con la que se reparten las tareas. */
export function Socios() {
  const { datos, yo } = useDatos()
  // Primero la ficha de quien mira; el resto, en el orden de siempre.
  const socios = [...datos.socios].sort((a, b) => Number(b.id === yo?.id) - Number(a.id === yo?.id))

  return (
    <>
      <header className="portada chica">
        <h1>Socios.</h1>
        <p className="bajada">Quién se ocupa de qué. Es la regla para repartir el trabajo: cada tarea va a quien tiene ese rol, y Yamandú las asigna así.</p>
      </header>

      {socios.map((s) => {
        const f = s.ficha
        const abiertas = datos.tareas.filter((t) => t.responsableId === s.id && estaAbierta(t)).length
        return (
          <article key={s.id} className="ficha-socio" data-socio={s.id}>
            <header>
              <Inicial socio={s} />
              <div>
                <h2>{s.nombre}{s.id === yo?.id && <small> · vos</small>}</h2>
                {f && <p className="rol">{f.rol}</p>}
              </div>
            </header>
            <div className="ficha-acciones">
            <button className="enlace" onClick={() => ir(`/tareas/${s.id}`)}>
              {abiertas === 0 ? 'Sin tareas abiertas' : abiertas === 1 ? '1 tarea abierta' : `${abiertas} tareas abiertas`}
            </button>
            {!f ? (
              <p className="nota">Todavía no tiene su ficha cargada.</p>
            ) : (
              <details>
                <summary>De qué se ocupa</summary>
                <p className="resumen">{f.resumen}</p>
                <dl>
                  {f.seOcupa.map((x) => (
                    <div key={x.titulo}>
                      <dt>{x.titulo}</dt>
                      <dd>{x.detalle}</dd>
                    </div>
                  ))}
                </dl>
                {f.cruces.length > 0 && (
                  <>
                    <h3>Dónde se cruza con los demás</h3>
                    <ul>{f.cruces.map((c) => <li key={c}>{c}</li>)}</ul>
                  </>
                )}
              </details>
            )}
            </div>
          </article>
        )
      })}

      <p className="nota pie-fichas">Si un rol cambia, se acuerda en la reunión y se actualiza acá.</p>
    </>
  )
}
