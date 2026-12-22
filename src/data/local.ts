import { generarNoches, tareasDeRutinas } from '../domain/reglas'
import type { Datos, Tabla } from '../domain/types'
import type { Fila, LlaveConector, Repo } from './repo'
import { SOCIOS, datosIniciales } from './seed'

const CLAVE = 'yamandu-panel-v2'
const CLAVE_YO = 'yamandu-panel-yo'
const TABLAS: Tabla[] = ['tareas', 'noches', 'plantilla', 'reuniones', 'decisiones', 'propuestas', 'pagos', 'sugerencias', 'memoria', 'consejos', 'rutinas', 'preferencias', 'listas', 'adjuntos', 'finanzas', 'fudo', 'passline', 'salud']
/** Tablas que se sumaron después: si faltan en datos guardados antes, arrancan vacías. */
const NUEVAS: Tabla[] = ['sugerencias', 'memoria', 'consejos', 'rutinas', 'preferencias', 'listas', 'adjuntos', 'finanzas', 'fudo', 'passline', 'salud']

type Guardado = Pick<Datos, Tabla>

function leer(almacen: Storage): Guardado | null {
  try {
    const crudo = almacen.getItem(CLAVE)
    if (!crudo) return null
    const d = JSON.parse(crudo)
    if (!d || typeof d !== 'object') return null
    for (const t of NUEVAS) if (d[t] === undefined) d[t] = []
    for (const t of TABLAS) if (!Array.isArray(d[t])) return null
    return d as Guardado
  } catch {
    return null
  }
}

/** Datos en el navegador de quien lo abre. Sirve para probar; no se comparte entre socios. */
export function repoLocal(almacen: Storage): Repo {
  let llavePrueba: LlaveConector | null = null
  const oyentes = new Set<() => void>()
  const escribir = (d: Guardado) => almacen.setItem(CLAVE, JSON.stringify(d))
  // En modo de prueba los comprobantes viven solo hasta recargar la página.
  const comprobantes = new Map<string, string>()

  return {
    modo: 'local',
    async cargar(hoy) {
      let d = leer(almacen)
      if (!d) {
        // Sin datos, o datos dañados: se arranca de cero en vez de mostrar una pantalla en blanco.
        const { socios: _s, ...inicial } = datosIniciales(hoy)
        d = inicial
        escribir(d)
      }
      const nuevas = generarNoches(hoy, 8, d.noches)
      if (nuevas.length) {
        d = { ...d, noches: [...d.noches, ...nuevas] }
        escribir(d)
      }
      const rutinarias = tareasDeRutinas({ socios: SOCIOS, ...d }, hoy, new Date().toISOString().slice(0, 19))
      if (rutinarias.length) {
        d = { ...d, tareas: [...d.tareas, ...rutinarias] }
        escribir(d)
      }
      return { socios: SOCIOS, ...d }
    },
    async guardar(tabla, filas) {
      const d = leer(almacen)
      if (!d) return
      const lista = d[tabla] as unknown as Fila[]
      for (const fila of filas) {
        const i = lista.findIndex((x) => x.id === fila.id)
        if (i >= 0) lista[i] = fila
        else lista.push(fila)
      }
      escribir(d)
      oyentes.forEach((f) => f())
    },
    async borrar(tabla, ids) {
      const d = leer(almacen)
      if (!d) return
      ;(d as unknown as Record<string, Fila[]>)[tabla] = (d[tabla] as unknown as Fila[]).filter((x) => !ids.includes(x.id))
      escribir(d)
      oyentes.forEach((f) => f())
    },
    suscribir(alCambiar) {
      const otraPestana = (e: StorageEvent) => e.key === CLAVE && alCambiar()
      window.addEventListener('storage', otraPestana)
      return () => window.removeEventListener('storage', otraPestana)
    },
    async sesion() {
      const id = almacen.getItem(CLAVE_YO)
      return SOCIOS.find((s) => s.id === id) ?? null
    },
    async ingresar() {
      throw new Error('En modo de prueba se entra eligiendo un socio.')
    },
    async entrarComo(socioId) {
      almacen.setItem(CLAVE_YO, socioId)
    },
    async salir() {
      almacen.removeItem(CLAVE_YO)
    },
    debeElegirClave: () => false,
    async elegirClave() {},
    async registrar() {},
    async recuperar() {},
    avisoInicial: () => null,
    async subirComprobante(archivo, id) {
      const ruta = `local/${id}`
      comprobantes.set(ruta, URL.createObjectURL(archivo))
      return ruta
    },
    async guardarAviso() {
      // En la versión de prueba no hay a quién avisarle.
    },
    async abrirComprobante(ruta) {
      const u = comprobantes.get(ruta)
      if (!u) throw new Error('En la versión de prueba los comprobantes no se guardan al recargar.')
      return u
    },
    // En la versión de prueba la conexión es de mentira: sirve para ver cómo queda la pantalla.
    async llaveConector() {
      return llavePrueba
    },
    async nuevaLlaveConector() {
      llavePrueba = { creadaEl: new Date().toISOString(), ultimaVez: null }
      return 'https://ejemplo.invalid/functions/v1/conector/llave-de-prueba-que-no-abre-nada'
    },
    async bajaLlaveConector() {
      llavePrueba = null
    },
    async asistente() {
      // Solo para probar en la computadora de quien desarrolla.
      const url = import.meta.env.VITE_ASISTENTE_URL as string | undefined
      const id = almacen.getItem(CLAVE_YO)
      return url && id ? { url, cabeceras: { 'X-Socio-Prueba': id } } : null
    },
  }
}

export function borrarDatosLocales(almacen: Storage) {
  almacen.removeItem(CLAVE)
}
