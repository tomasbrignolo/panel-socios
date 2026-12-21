import type { Datos, Socio, Tabla } from '../domain/types'

export interface LlaveConector { creadaEl: string; ultimaVez: string | null }

export type Fila = { id: string } & Record<string, unknown>

/** Dónde viven los datos. Hay dos: el navegador (para probar) y la base en la nube. */
export interface Repo {
  modo: 'local' | 'nube'
  cargar(hoy: string): Promise<Datos>
  guardar(tabla: Tabla, filas: Fila[]): Promise<void>
  /** Quita filas. Hoy solo se usa para un movimiento de Plata cargado por error. */
  borrar(tabla: Tabla, ids: string[]): Promise<void>
  /** Avisa cuando otro socio cambió algo. Devuelve cómo dejar de escuchar. */
  suscribir(alCambiar: () => void): () => void
  sesion(): Promise<Socio | null>
  ingresar(mail: string, clave: string): Promise<void>
  /** Solo en modo local: entrar como uno de los socios, sin clave. */
  entrarComo(socioId: string): Promise<void>
  salir(): Promise<void>
  /** Llegó desde un mail de invitación o de recuperación: tiene que elegir su clave antes de entrar. */
  debeElegirClave(): boolean
  elegirClave(clave: string): Promise<void>
  /** Crea la cuenta de un socio con el código de su link de invitación. */
  registrar(mail: string, clave: string, codigo: string): Promise<void>
  /** Manda al mail un enlace para elegir una clave nueva. */
  recuperar(mail: string): Promise<void>
  /** Mensaje para mostrar al abrir, por ejemplo si el enlace del mail venció. */
  avisoInicial(): string | null
  /** Guarda un remito, factura o comprobante. Devuelve dónde quedó. */
  subirComprobante(archivo: File, id: string): Promise<string>
  /** Una dirección temporal para abrir un comprobante guardado. */
  abrirComprobante(ruta: string): Promise<string>
  /** Guarda a dónde mandarle los avisos a este socio en este dispositivo. */
  guardarAviso(socioId: string, s: { endpoint: string; p256dh: string; auth: string }): Promise<void>
  /** Si este socio ya conectó su Claude al panel: desde cuándo y cuándo lo usó por última vez. */
  llaveConector(): Promise<LlaveConector | null>
  /** Genera la llave de este socio (la anterior deja de servir) y devuelve la dirección para pegar en Claude. Se ve una sola vez. */
  nuevaLlaveConector(): Promise<string>
  /** Corta el acceso del Claude de este socio. */
  bajaLlaveConector(): Promise<void>
  /** Dónde atiende el asistente y con qué credenciales. Vacío si no está disponible. */
  asistente(): Promise<{ url: string; cabeceras: Record<string, string> } | null>
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const clave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export async function crearRepo(): Promise<Repo> {
  if (url && clave) {
    const { repoNube } = await import('./supabase')
    return repoNube(url, clave)
  }
  const { repoLocal } = await import('./local')
  return repoLocal(window.localStorage)
}
