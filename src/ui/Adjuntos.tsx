import { useDatos } from '../data/useDatos'
import { adjuntosDe } from '../domain/reglas'
import type { DestinoAdjunto } from '../domain/types'

/** Abre un archivo guardado en otra pestaña. La pestaña se abre con el toque; la dirección llega después. */
export async function abrirArchivo(direccion: () => Promise<string>, avisar: (t: string) => void) {
  const pestana = window.open('', '_blank')
  try {
    const u = await direccion()
    if (pestana) pestana.location.href = u
    else window.location.href = u
  } catch (e) {
    pestana?.close()
    avisar(e instanceof Error ? e.message : 'No se pudo abrir el archivo.')
  }
}

/** Las fotos y archivos que se sumaron desde la charla. No ocupa lugar si no hay ninguno. */
export function Adjuntos({ destino, id }: { destino: DestinoAdjunto; id: string }) {
  const { datos, yo, acciones } = useDatos()
  const lista = adjuntosDe(datos, destino, id)
  if (!lista.length) return null
  return (
    <ul className="adjuntos" aria-label="Archivos adjuntos">
      {lista.map((a) => (
        <li key={a.id}>
          <button type="button" className="adjunto" title={`Lo sumó ${datos.socios.find((s) => s.id === a.socioId)?.nombre ?? '—'}`} onClick={() => abrirArchivo(() => acciones.comprobante({ comprobante: a.ruta }), acciones.avisar)}>
            {a.nombre}
          </button>
          {a.socioId === yo?.id && (
            <button type="button" className="adjunto-quitar" aria-label={`Quitar ${a.nombre}`} onClick={() => window.confirm(`¿Quitar "${a.nombre}" de acá?`) && acciones.quitarAdjunto(a)}>×</button>
          )}
        </li>
      ))}
    </ul>
  )
}
