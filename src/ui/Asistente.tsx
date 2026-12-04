import { useEffect, useRef, useState } from 'react'
import { PIDEN_CONFIRMAR } from '../asistente/herramientas'
import { estadoDelPanel } from '../asistente/estado'
import { pedir, type Bloque, type Mensaje } from '../asistente/cliente'
import { useDatos } from '../data/useDatos'

interface Burbuja {
  de: 'yo' | 'asistente' | 'hecho' | 'error'
  texto: string
}

const IDEAS = ['¿Qué tengo esta semana?', '¿Qué falta para la próxima fecha?', '¿Cómo funciona la reunión?']
const MAX_VUELTAS = 8

/** Chat al costado: responde con lo que hay en el panel y carga cosas con las reglas de siempre. */
export function Asistente() {
  const { yo, hoy, acciones } = useDatos()
  const [abierto, setAbierto] = useState(false)
  const [disponible, setDisponible] = useState(false)
  const [burbujas, setBurbujas] = useState<Burbuja[]>([])
  const [texto, setTexto] = useState('')
  const [pensando, setPensando] = useState(false)
  const [pregunta, setPregunta] = useState<{ texto: string; responder: (si: boolean) => void } | null>(null)
  const historial = useRef<Mensaje[]>([])
  const fondo = useRef<HTMLDivElement>(null)
  const campo = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    acciones.asistente().then((d) => setDisponible(!!d))
    // Solo cambia cuando entra otro socio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yo?.id])

  useEffect(() => {
    fondo.current?.scrollTo({ top: fondo.current.scrollHeight, behavior: 'smooth' })
  }, [burbujas, pensando, pregunta])

  useEffect(() => {
    if (!abierto) return
    campo.current?.focus()
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setAbierto(false)
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [abierto])

  if (!yo || !disponible) return null

  const decir = (b: Burbuja) => setBurbujas((x) => [...x, b])
  const confirmar = (t: string) => new Promise<boolean>((resolver) => setPregunta({ texto: t, responder: resolver }))

  async function enviar(mensaje: string) {
    const limpio = mensaje.trim()
    if (!limpio || pensando) return
    setTexto('')
    decir({ de: 'yo', texto: limpio })
    setPensando(true)
    const hist: Mensaje[] = [...historial.current, { role: 'user', content: limpio }]
    try {
      for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
        const destino = await acciones.asistente()
        if (!destino) throw new Error('Se cerró la sesión. Volvé a entrar al panel.')
        const r = await pedir(destino, hist, estadoDelPanel(acciones.leerDatos(), hoy), hoy)
        if (r.contenido.length) hist.push({ role: 'assistant', content: r.contenido })
        for (const b of r.contenido) if (b.type === 'text' && String(b.text).trim()) decir({ de: 'asistente', texto: String(b.text).trim() })

        const usos = r.contenido.filter((b): b is Extract<Bloque, { type: 'tool_use' }> => b.type === 'tool_use')
        if (r.fin !== 'tool_use' || !usos.length) {
          if (r.fin === 'max_tokens') decir({ de: 'error', texto: 'La respuesta quedó cortada. Pedímelo en partes.' })
          break
        }
        const resultados: Bloque[] = []
        for (const u of usos) {
          try {
            const duda = PIDEN_CONFIRMAR[u.name]?.(u.input)
            if (duda && !(await confirmar(duda))) {
              resultados.push({ type: 'tool_result', tool_use_id: u.id, content: 'Quien habla dijo que no. No se hizo.', is_error: true })
              continue
            }
            const hecho = await acciones.herramienta(u.name, u.input)
            decir({ de: 'hecho', texto: hecho.replace(/ \(id [^)]+\)/g, '') })
            resultados.push({ type: 'tool_result', tool_use_id: u.id, content: hecho })
          } catch (e) {
            const motivo = e instanceof Error ? e.message : 'No se pudo hacer.'
            resultados.push({ type: 'tool_result', tool_use_id: u.id, content: motivo, is_error: true })
          } finally {
            setPregunta(null)
          }
        }
        hist.push({ role: 'user', content: resultados })
      }
      historial.current = hist
    } catch (e) {
      decir({ de: 'error', texto: e instanceof Error ? e.message : 'El asistente no pudo responder.' })
      // Si quedó una acción a medias, la conversación se retoma desde el último punto sano.
    } finally {
      setPensando(false)
      setPregunta(null)
    }
  }

  function nueva() {
    historial.current = []
    setBurbujas([])
    campo.current?.focus()
  }

  return (
    <>
      {!abierto && (
        <button className="asistente-boton" onClick={() => setAbierto(true)} aria-label="Abrir el asistente">
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden><path fill="currentColor" d="M12 3c5 0 9 3.4 9 7.7s-4 7.6-9 7.6c-.9 0-1.8-.1-2.6-.3L5 20.6l.9-3.7C4.1 15.5 3 13.2 3 10.7 3 6.4 7 3 12 3Z" /></svg>
        </button>
      )}
      {abierto && (
        <aside className="asistente" aria-label="Asistente">
          <header>
            <b>Asistente</b>
            {burbujas.length > 0 && <button className="enlace" onClick={nueva} disabled={pensando}>Empezar de nuevo</button>}
            <button className="asistente-cerrar" onClick={() => setAbierto(false)} aria-label="Cerrar el asistente">×</button>
          </header>
          <div className="asistente-charla" ref={fondo} aria-live="polite">
            {burbujas.length === 0 && (
              <div className="asistente-inicio">
                <p>Preguntame por tareas, fechas o cómo se usa el panel. También puedo cargar cosas por vos.</p>
                {IDEAS.map((i) => <button key={i} className="boton" onClick={() => enviar(i)}>{i}</button>)}
              </div>
            )}
            {burbujas.map((b, i) => <p key={i} className={`burbuja de-${b.de}`}>{b.texto}</p>)}
            {pregunta && (
              <div className="burbuja pregunta">
                <p>{pregunta.texto}</p>
                <div className="renglon">
                  <button className="boton peligro" onClick={() => pregunta.responder(true)}>Sí, cancelarla</button>
                  <button className="boton" onClick={() => pregunta.responder(false)}>No</button>
                </div>
              </div>
            )}
            {pensando && !pregunta && <p className="burbuja de-asistente pensando" aria-label="Escribiendo"><i /><i /><i /></p>}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              enviar(texto)
            }}
          >
            <textarea
              ref={campo}
              rows={1}
              placeholder="Escribile al asistente"
              aria-label="Mensaje para el asistente"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  enviar(texto)
                }
              }}
            />
            <button className="boton primario" disabled={pensando || !texto.trim()}>Enviar</button>
          </form>
        </aside>
      )}
    </>
  )
}
