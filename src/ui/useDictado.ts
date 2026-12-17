import { useEffect, useRef, useState } from 'react'

interface Tramo { isFinal: boolean; 0: { transcript: string } }
interface Reconocedor {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((e: { results: ArrayLike<Tramo> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type Ventana = Window & { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor }

const DEL_TECLADO = 'Acá no puedo usar el micrófono. Tocá el campo de texto y dictame con el micrófono del teclado.'

/** Une lo escuchado. Chrome en Android repite cada tramo entero con lo nuevo al final: ese reemplaza al anterior. */
export function unirTramos(previo: string, tramos: string[]): string {
  const partes: string[] = []
  for (const t of tramos.map((x) => x.trim()).filter(Boolean)) {
    const ultimo = partes[partes.length - 1]
    if (ultimo && (t + ' ').toLowerCase().startsWith(ultimo.toLowerCase() + ' ')) partes[partes.length - 1] = t
    else partes.push(t)
  }
  return [previo.trim(), ...partes].filter(Boolean).join(' ')
}

export function motivoDeFalla(error: string): string | null {
  if (error === 'aborted') return null
  if (error === 'no-speech') return 'No escuché nada. Tocá el micrófono y probá de nuevo.'
  if (error === 'not-allowed') return 'El micrófono está bloqueado. Habilitalo para esta página en los permisos del navegador, o dictá con el micrófono del teclado.'
  if (error === 'audio-capture') return 'No encuentro un micrófono en este dispositivo.'
  if (error === 'network') return 'No pude transcribir. Revisá la conexión y probá de nuevo.'
  return DEL_TECLADO
}

/** Pasa la voz a texto con lo que trae el navegador. El socio revisa el texto antes de mandarlo. */
export function useDictado(alEscuchar: (texto: string) => void) {
  const [escuchando, setEscuchando] = useState(false)
  const [falla, setFalla] = useState<string | null>(null)
  const actual = useRef<Reconocedor | null>(null)

  /** Corta ya y descarta lo que falte llegar. */
  function cancelar() {
    const r = actual.current
    actual.current = null
    setEscuchando(false)
    setFalla(null)
    r?.abort()
  }

  function empezar(previo: string) {
    cancelar()
    const Clase = (window as Ventana).SpeechRecognition ?? (window as Ventana).webkitSpeechRecognition
    if (!Clase) return setFalla(DEL_TECLADO)
    const r = new Clase()
    r.lang = 'es-AR'
    r.continuous = true
    r.interimResults = true
    r.onresult = (e) => {
      if (actual.current === r) alEscuchar(unirTramos(previo, Array.from(e.results, (t) => t[0].transcript)))
    }
    r.onerror = (e) => {
      if (actual.current === r) setFalla(motivoDeFalla(e.error))
    }
    r.onend = () => {
      if (actual.current !== r) return
      actual.current = null
      setEscuchando(false)
    }
    actual.current = r
    try {
      r.start()
      setEscuchando(true)
    } catch {
      actual.current = null
      setFalla(DEL_TECLADO)
    }
  }

  useEffect(() => () => {
    const r = actual.current
    actual.current = null
    r?.abort()
  }, [])

  // `terminar` deja que entre la última palabra; `cancelar` no.
  return { escuchando, falla, empezar, terminar: () => actual.current?.stop(), cancelar }
}
