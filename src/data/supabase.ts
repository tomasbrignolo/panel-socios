import { createClient } from '@supabase/supabase-js'
import { generarNoches, tareasDeRutinas } from '../domain/reglas'
import type { Datos, Socio, Tabla } from '../domain/types'
import type { Fila, Repo } from './repo'

const TABLAS: Tabla[] = ['tareas', 'noches', 'plantilla', 'reuniones', 'decisiones']
/** Tablas de etapas posteriores: si todavía no se cargaron en la base, el panel funciona igual sin ellas. */
const OPCIONALES: Tabla[] = ['propuestas', 'pagos', 'sugerencias', 'memoria', 'consejos', 'rutinas', 'preferencias', 'listas', 'adjuntos', 'finanzas', 'fudo', 'passline', 'salud']

const aSnake = (k: string) => k.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase())
const aCamel = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())
const convertir = (o: Record<string, unknown>, f: (k: string) => string) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [f(k), v]))

/** Base en la nube: usuarios con clave, permisos en la base y cambios en tiempo real. */
export function repoNube(url: string, clave: string): Repo {
  // Los mails de invitación y de recuperación vuelven a esta página con datos en la dirección.
  // Se miran antes de crear el cliente, que los consume y los borra.
  const llegada = window.location.hash + window.location.search
  let pideClave = /type=(invite|recovery|signup)/.test(llegada)
  const enlaceVencido = /error_description=|error_code=/.test(llegada)
  const sb = createClient(url, clave)
  sb.auth.onAuthStateChange((evento) => {
    if (evento === 'PASSWORD_RECOVERY') pideClave = true
  })
  if (pideClave || enlaceVencido) window.history.replaceState(null, '', window.location.pathname + '#/')

  async function leer<T>(tabla: string): Promise<T[]> {
    const { data, error } = await sb.from(tabla).select('*')
    if (error) throw new Error(`No se pudo leer ${tabla}: ${error.message}`)
    return (data ?? []).map((f) => convertir(f, aCamel)) as T[]
  }

  async function guardar(tabla: Tabla, filas: Fila[]) {
    if (!filas.length) return
    // En la plantilla el id lo calcula la base a partir de la clave.
    const listas = filas.map((f) => {
      const c = convertir(f, aSnake) as Record<string, unknown>
      if (tabla === 'plantilla') delete c.id
      return c
    })
    const { error } = await sb.from(tabla).upsert(listas, tabla === 'plantilla' ? { onConflict: 'clave' } : undefined)
    // Los mensajes de las reglas de la base ya vienen en español.
    if (error) throw new Error(error.message)
  }

  return {
    modo: 'nube',
    async cargar(hoy) {
      const [socios, tareas, noches, plantilla, reuniones, decisiones, propuestas, pagos, sugerencias, memoria, consejos, rutinas, preferencias, listas, adjuntos, finanzas, fudo, passline, salud] = await Promise.all([
        leer<Socio & { email?: string }>('socios'),
        ...TABLAS.map((t) => leer<never>(t)),
        ...OPCIONALES.map((t) => leer<never>(t).catch(() => [])),
      ])
      const ORDEN = ['tomas', 'fabri', 'tincho', 'berni', 'agustin']
      socios.sort((x, y) => ORDEN.indexOf(x.id) - ORDEN.indexOf(y.id))
      const d = { socios, tareas, noches, plantilla, reuniones, decisiones, propuestas, pagos, sugerencias, memoria, consejos, rutinas, preferencias, listas, adjuntos, finanzas, fudo, passline, salud } as unknown as Datos
      const nuevas = generarNoches(hoy, 8, d.noches)
      if (nuevas.length) {
        await guardar('noches', nuevas as unknown as Fila[])
        d.noches = [...d.noches, ...nuevas]
      }
      const rutinarias = tareasDeRutinas(d, hoy, new Date().toISOString().slice(0, 19))
      if (rutinarias.length) {
        // Si otro socio ya la generó, queda la suya: puede estar hecha.
        const filas = rutinarias.map((t) => convertir(t as unknown as Record<string, unknown>, aSnake))
        const { error } = await sb.from('tareas').upsert(filas, { onConflict: 'id', ignoreDuplicates: true })
        if (!error) d.tareas = [...d.tareas, ...rutinarias]
      }
      return d
    },
    guardar,
    suscribir(alCambiar) {
      const canal = sb.channel('panel').on('postgres_changes', { event: '*', schema: 'public' }, alCambiar).subscribe()
      return () => void sb.removeChannel(canal)
    },
    async sesion() {
      const { data } = await sb.auth.getUser()
      const mail = data.user?.email?.toLowerCase()
      if (!mail) return null
      const socios = await leer<Socio & { email: string }>('socios')
      return socios.find((s) => s.email?.toLowerCase() === mail) ?? null
    },
    async ingresar(mail, pass) {
      const { error } = await sb.auth.signInWithPassword({ email: mail.trim(), password: pass })
      if (error) throw new Error('El mail o la clave no coinciden.')
    },
    async entrarComo() {
      throw new Error('En el panel publicado se entra con mail y clave.')
    },
    async salir() {
      await sb.auth.signOut()
    },
    debeElegirClave: () => pideClave,
    async elegirClave(nueva) {
      const { error } = await sb.auth.updateUser({ password: nueva })
      if (error) throw new Error('No se pudo guardar la clave. Probá con otra más larga.')
      pideClave = false
    },
    async registrar(mail, pass, codigo) {
      // La base solo acepta la cuenta si el código es el de ese socio y no se usó.
      const { data, error } = await sb.auth.signUp({ email: mail.trim(), password: pass, options: { data: { invitacion: codigo } } })
      if (error || !data.session) {
        throw new Error('No pudimos crear tu cuenta. Revisá que el mail sea el que le pasaste a Tomás y que este link sea el tuyo. Si ya la habías creado, entrá con tu mail y tu clave.')
      }
    },
    async recuperar(mail) {
      const { error } = await sb.auth.resetPasswordForEmail(mail.trim(), { redirectTo: window.location.origin + window.location.pathname })
      if (error) throw new Error('No se pudo mandar el mail. Esperá unos minutos y probá de nuevo.')
    },
    async borrar(tabla, ids) {
      if (!ids.length) return
      const { error } = await sb.from(tabla).delete().in('id', ids)
      if (error) throw new Error(error.message)
    },
    async subirComprobante(archivo, id) {
      const limpio = archivo.name.normalize('NFD').replace(/[^\w.-]+/g, '_').slice(-60)
      const ruta = `${new Date().toISOString().slice(0, 7)}/${id}-${limpio}`
      const { error } = await sb.storage.from('comprobantes').upload(ruta, archivo, { contentType: archivo.type || undefined })
      if (error) throw new Error('No se pudo subir el archivo. Probá de nuevo.')
      return ruta
    },
    async guardarAviso(socioId, s) {
      const { error } = await sb.from('avisos_push').upsert({ endpoint: s.endpoint, socio_id: socioId, p256dh: s.p256dh, auth: s.auth })
      if (error) throw new Error('No se pudieron activar los avisos. Probá de nuevo.')
    },
    async abrirComprobante(ruta) {
      const { data, error } = await sb.storage.from('comprobantes').createSignedUrl(ruta, 300)
      if (error || !data) throw new Error('No se pudo abrir el archivo.')
      return data.signedUrl
    },
    async llaveConector() {
      const { data } = await sb.from('llaves_conector').select('creada_el, ultima_vez').is('revocada_el', null).maybeSingle()
      return data ? { creadaEl: data.creada_el as string, ultimaVez: data.ultima_vez as string | null } : null
    },
    async nuevaLlaveConector() {
      const { data, error } = await sb.rpc('nueva_llave_conector')
      if (error || typeof data !== 'string') throw new Error('No se pudo generar la conexión. Probá de nuevo.')
      return `${url}/functions/v1/conector/${data}`
    },
    async bajaLlaveConector() {
      const { error } = await sb.rpc('baja_llave_conector')
      if (error) throw new Error('No se pudo desconectar. Probá de nuevo.')
    },
    async asistente() {
      const { data } = await sb.auth.getSession()
      const ficha = data.session?.access_token
      if (!ficha) return null
      return { url: `${url}/functions/v1/asistente`, cabeceras: { Authorization: `Bearer ${ficha}`, apikey: clave } }
    },
    avisoInicial: () => (enlaceVencido ? 'Ese enlace ya venció o se usó. Pedí uno nuevo con "Olvidé mi clave".' : null),
  }
}
