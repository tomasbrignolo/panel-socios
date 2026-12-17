import { useEffect, useRef, useState } from 'react'
import { PIDEN_CONFIRMAR } from '../asistente/herramientas'
import { estadoDelPanel } from '../asistente/estado'
import { pedir, type Bloque, type Mensaje } from '../asistente/cliente'
import { ACEPTA, aligerar, bloqueDe, contenidoConArchivos, motivoDeRechazo } from '../asistente/archivos'
import type { ArchivoSubido } from '../domain/types'
import { useDatos } from '../data/useDatos'
import { abrirArchivo } from './Adjuntos'
import { useDictado } from './useDictado'

interface Burbuja {
  de: 'yo' | 'asistente' | 'hecho' | 'error'
  texto: string
  archivos?: ArchivoSubido[]
}

/** Un archivo elegido que todavía no se mandó. Guarda lo ya subido por si hay que reintentar. */
interface Elegido {
  clave: string
  archivo: File
  vista: string | null
  subido?: ArchivoSubido
}

const IDEAS = ['¿Qué tengo esta semana?', '¿Qué falta para la próxima fecha?', '¿Cómo funciona la reunión?']
const MAX_VUELTAS = 8
const CARA = `${import.meta.env.BASE_URL}yamandu.png`
const claveCharla = (id: string) => `yamandu-charla-${id}`
const clavePresentado = (id: string) => `yamandu-presentado-${id}`
const claveApertura = (id: string) => `yamandu-apertura-${id}`
/** Recargar la página enseguida no cuenta como volver a entrar. */
const PAUSA_APERTURA = 10 * 60 * 1000

interface Guardado {
  dia: string
  burbujas: Burbuja[]
  historial: Mensaje[]
  /** Lo que se mandó hoy y todavía se puede adjuntar. */
  archivos?: ArchivoSubido[]
}

function leerCharla(id: string, hoy: string): Guardado | null {
  try {
    const g = JSON.parse(localStorage.getItem(claveCharla(id)) ?? 'null') as Guardado | null
    return g && g.dia === hoy ? g : null
  } catch {
    return null
  }
}

/** Chat al costado: responde con lo que hay en el panel y carga cosas con las reglas de siempre. */
export function Asistente() {
  const { yo, hoy, acciones } = useDatos()
  const [abierto, setAbierto] = useState(false)
  const [disponible, setDisponible] = useState(false)
  const [burbujas, setBurbujas] = useState<Burbuja[]>([])
  const [texto, setTexto] = useState('')
  const [pensando, setPensando] = useState(false)
  const [nuevo, setNuevo] = useState(false)
  const [pregunta, setPregunta] = useState<{ texto: string; responder: (si: boolean) => void } | null>(null)
  const [elegidos, setElegidos] = useState<Elegido[]>([])
  const [rechazo, setRechazo] = useState<string | null>(null)
  const historial = useRef<Mensaje[]>([])
  const subidos = useRef<ArchivoSubido[]>([])
  const selector = useRef<HTMLInputElement>(null)
  const fondo = useRef<HTMLDivElement>(null)
  const campo = useRef<HTMLTextAreaElement>(null)
  const dictado = useDictado(setTexto)

  useEffect(() => {
    acciones.asistente().then((d) => setDisponible(!!d))
    // Solo cambia cuando entra otro socio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yo?.id])

  // Yamandú habla primero cada vez que alguien abre el panel. La charla del día se conserva.
  useEffect(() => {
    if (!yo || !disponible) return
    const guardada = leerCharla(yo.id, hoy)
    historial.current = guardada?.historial ?? []
    subidos.current = guardada?.archivos ?? []
    setElegidos([])
    setBurbujas(guardada?.burbujas ?? [])
    const reciente = Date.now() - Number(localStorage.getItem(claveApertura(yo.id)) ?? 0) < PAUSA_APERTURA
    if (guardada && reciente) return
    localStorage.setItem(claveApertura(yo.id), String(Date.now()))
    const primera = !localStorage.getItem(clavePresentado(yo.id))
    enviar(
      guardada
        ? `[Apertura] ${yo.nombre} volvió a abrir el panel y todavía no te escribió. Hoy ya hablaron: está más arriba en esta charla.`
        : `[Apertura del día] ${yo.nombre} acaba de entrar al panel y todavía no te escribió. ${primera ? 'Es la primera vez que hablan.' : 'Ya se conocen.'}`,
      true,
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yo?.id, disponible, hoy])

  useEffect(() => {
    if (abierto) setNuevo(false)
  }, [abierto, burbujas])

  useEffect(() => {
    fondo.current?.scrollTo({ top: fondo.current.scrollHeight, behavior: 'smooth' })
  }, [burbujas, pensando, pregunta])

  useEffect(() => {
    if (!abierto) return dictado.cancelar()
    campo.current?.focus()
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setAbierto(false)
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [abierto])

  if (!yo || !disponible) return null

  const decir = (b: Burbuja) => setBurbujas((x) => [...x, b])
  const confirmar = (t: string) => new Promise<boolean>((resolver) => setPregunta({ texto: t, responder: resolver }))

  function guardarCharla(hist: Mensaje[]) {
    setBurbujas((bs) => {
      try {
        localStorage.setItem(claveCharla(yo!.id), JSON.stringify({ dia: hoy, burbujas: bs, historial: aligerar(hist, 0), archivos: subidos.current } satisfies Guardado))
      } catch {
        // Sin lugar para guardar: la charla sigue, solo no se conserva.
      }
      return bs
    })
  }

  function elegir(lista: FileList | File[]) {
    let motivo: string | null = null
    const sumar: Elegido[] = []
    for (const archivo of Array.from(lista)) {
      const no = motivoDeRechazo(archivo, elegidos.length + sumar.length)
      if (no) motivo = no
      else sumar.push({ clave: `${Date.now()}-${sumar.length}`, archivo, vista: archivo.type.startsWith('image/') ? URL.createObjectURL(archivo) : null })
    }
    setRechazo(motivo)
    if (sumar.length) setElegidos((x) => [...x, ...sumar])
  }

  const soltar = (e: Elegido) => e.vista && URL.revokeObjectURL(e.vista)

  /** `apertura`: lo manda el panel, no el socio. No se muestra y, si falla, no molesta. */
  async function enviar(mensaje: string, apertura = false) {
    const limpio = mensaje.trim()
    const mandados = apertura ? [] : elegidos
    if ((!limpio && !mandados.length) || pensando) return
    setPensando(true)
    let contenido: Mensaje['content'] = limpio
    if (!apertura) {
      dictado.cancelar()
      setRechazo(null)
      if (mandados.length) {
        try {
          const listos = await Promise.all(
            mandados.map(async (m) => {
              m.subido ??= await acciones.subirArchivo(m.archivo)
              return { subido: m.subido, bloque: await bloqueDe(m.archivo) }
            }),
          )
          contenido = contenidoConArchivos(limpio, listos)
          subidos.current = [...subidos.current.filter((s) => !listos.some((l) => l.subido.id === s.id)), ...listos.map((l) => l.subido)]
        } catch (e) {
          // El texto y los archivos quedan en su lugar para volver a intentar.
          setRechazo(e instanceof Error ? e.message : 'No se pudo subir el archivo. Probá de nuevo.')
          setPensando(false)
          return
        }
      }
      setTexto('')
      setElegidos([])
      decir({ de: 'yo', texto: limpio, ...(mandados.length && { archivos: mandados.map((m) => m.subido!) }) })
    }
    const previos = aligerar([...historial.current, { role: 'user', content: contenido }])
    const hist: Mensaje[] = [...previos]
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
            if (apertura && u.name !== 'recordar') throw new Error('En la apertura no se carga nada.')
            const duda = PIDEN_CONFIRMAR[u.name]?.(u.input, acciones.leerDatos())
            if (duda && !(await confirmar(duda))) {
              resultados.push({ type: 'tool_result', tool_use_id: u.id, content: 'Quien habla dijo que no. No se hizo.', is_error: true })
              continue
            }
            const hecho = await acciones.herramienta(u.name, u.input, subidos.current)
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
      guardarCharla(hist)
      mandados.forEach(soltar)
      if (apertura) {
        localStorage.setItem(clavePresentado(yo!.id), '1')
        // No espera a que lo busquen: el chat se abre solo con lo que tiene para decir.
        setAbierto(true)
        setNuevo(true)
      }
    } catch (e) {
      if (apertura) return
      decir({ de: 'error', texto: e instanceof Error ? e.message : 'Yamandú no pudo responder.' })
      // No llegó a contestar nada: los archivos vuelven al campo, ya subidos, para reintentar.
      if (mandados.length && hist.length === previos.length) {
        setElegidos(mandados)
        setTexto(limpio)
      } else mandados.forEach(soltar)
      // Si quedó una acción a medias, la conversación se retoma desde el último punto sano.
    } finally {
      setPensando(false)
      setPregunta(null)
    }
  }

  function nueva() {
    historial.current = []
    subidos.current = []
    setBurbujas([])
    localStorage.removeItem(claveCharla(yo!.id))
    campo.current?.focus()
  }

  return (
    <>
      {!abierto && (
        <button className="asistente-boton" onClick={() => setAbierto(true)} aria-label="Hablar con Yamandú">
          <img src={CARA} alt="" width="40" height="40" />
          {nuevo && <span className="asistente-aviso" aria-label="Yamandú te dejó un mensaje" />}
        </button>
      )}
      {abierto && (
        <aside className="asistente" aria-label="Yamandú">
          <header>
            <span className="asistente-cara" aria-hidden><img src={CARA} alt="" width="26" height="26" /></span>
            <b>Yamandú</b>
            {burbujas.length > 0 && <button className="enlace" onClick={nueva} disabled={pensando}>Empezar de nuevo</button>}
            <button className="asistente-cerrar" onClick={() => setAbierto(false)} aria-label="Cerrar">×</button>
          </header>
          <div className="asistente-charla" ref={fondo} aria-live="polite">
            {burbujas.length === 0 && (
              <div className="asistente-inicio">
                <p>Preguntame por tareas, fechas o cómo se usa el panel. También puedo cargar cosas por vos. Si tenés un comprobante o una foto, mandámelo con el clip.</p>
                {IDEAS.map((i) => <button key={i} className="boton" onClick={() => enviar(i)}>{i}</button>)}
              </div>
            )}
            {burbujas.map((b, i) => (
              <p key={i} className={`burbuja de-${b.de}`}>
                {b.archivos?.map((a) => (
                  <button key={a.id} type="button" className="adjunto" onClick={() => abrirArchivo(() => acciones.comprobante({ comprobante: a.ruta }), acciones.avisar)}>{a.nombre}</button>
                ))}
                {b.texto}
              </p>
            ))}
            {pregunta && (
              <div className="burbuja pregunta">
                <p>{pregunta.texto}</p>
                <div className="renglon">
                  <button className="boton peligro" onClick={() => pregunta.responder(true)}>Sí, hacelo</button>
                  <button className="boton" onClick={() => pregunta.responder(false)}>No</button>
                </div>
              </div>
            )}
            {pensando && !pregunta && <p className="burbuja de-asistente pensando" aria-label="Escribiendo"><i /><i /><i /></p>}
          </div>
          <form
            className={dictado.escuchando ? 'escuchando' : undefined}
            onSubmit={(e) => {
              e.preventDefault()
              enviar(texto)
            }}
          >
            {dictado.falla && <p className="dictado-falla" role="alert">{dictado.falla}</p>}
            {rechazo && <p className="dictado-falla" role="alert">{rechazo}</p>}
            {elegidos.length > 0 && (
              <ul className="elegidos" aria-label="Archivos para mandar">
                {elegidos.map((x) => (
                  <li key={x.clave}>
                    {x.vista && <img src={x.vista} alt="" />}
                    <span>{x.archivo.name}</span>
                    <button
                      type="button"
                      className="adjunto-quitar"
                      disabled={pensando}
                      aria-label={`Quitar ${x.archivo.name}`}
                      onClick={() => {
                        soltar(x)
                        setElegidos((l) => l.filter((y) => y !== x))
                      }}
                    >×</button>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" className="dictar" aria-label="Adjuntar fotos o archivos" disabled={pensando} onClick={() => selector.current?.click()}>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
                <path d="m20 11-8.5 8.5a5 5 0 0 1-7-7L13 4a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.4a1.7 1.7 0 0 1-2.4-2.4L14.5 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <input
              ref={selector}
              type="file"
              multiple
              hidden
              accept={ACEPTA}
              onChange={(e) => {
                if (e.target.files) elegir(e.target.files)
                e.target.value = ''
              }}
            />
            <textarea
              ref={campo}
              rows={1}
              placeholder={dictado.escuchando ? 'Te escucho…' : 'Escribile'}
              aria-label="Mensaje para Yamandú"
              value={texto}
              onChange={(e) => {
                dictado.cancelar()
                setTexto(e.target.value)
              }}
              onPaste={(e) => {
                if (!e.clipboardData.files.length || pensando) return
                e.preventDefault()
                elegir(e.clipboardData.files)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  enviar(texto)
                }
              }}
            />
            <button
              type="button"
              className="dictar"
              aria-pressed={dictado.escuchando}
              aria-label={dictado.escuchando ? 'Dejar de escuchar' : 'Hablarle a Yamandú'}
              onClick={() => (dictado.escuchando ? dictado.terminar() : dictado.empezar(texto))}
            >
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
                {dictado.escuchando ? (
                  <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" />
                ) : (
                  <path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM6 11a6 6 0 0 0 12 0M12 17v4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                )}
              </svg>
            </button>
            <button className="boton primario" disabled={pensando || (!texto.trim() && !elegidos.length)}>Enviar</button>
          </form>
        </aside>
      )}
    </>
  )
}
