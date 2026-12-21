// Conector del panel para el Claude de cada socio. Lee el panel; solo escribe aportes a la memoria e ideas.
// Cada socio entra con su llave personal (se genera en el panel, supabase/conector.sql): va en la
// dirección (…/conector/<llave>) o en la cabecera Authorization. En la base se guarda solo su huella.
// Esta función se publica con "Verify JWT" apagado: quien llama es Claude, no el panel.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { atender, type Fila } from './nucleo.ts'

const TABLAS = ['socios', 'noches', 'tareas', 'fudo', 'passline', 'listas', 'finanzas', 'pagos', 'decisiones']
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const responder = (cuerpo: unknown, status = 200) => new Response(cuerpo === null ? null : JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } })
const huella = async (llave: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(llave)))].map((b) => b.toString(16).padStart(2, '0')).join('')

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return responder({ error: 'Este conector solo atiende pedidos POST.' }, 405)

  const enDireccion = new URL(req.url).pathname.split('/').filter(Boolean).at(-1) ?? ''
  const enCabecera = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const llave = /^[0-9a-f]{64}$/.test(enDireccion) ? enDireccion : enCabecera
  if (!/^[0-9a-f]{64}$/.test(llave)) return responder({ error: 'Falta la llave del conector. Generala en el panel.' }, 401)

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: fila } = await sb.from('llaves_conector').select('socio_id, socios(id, nombre, area)').eq('huella', await huella(llave)).is('revocada_el', null).maybeSingle()
  const socio = fila?.socios as unknown as { id: string; nombre: string; area: string } | undefined
  if (!socio) return responder({ error: 'Esa llave no existe o fue dada de baja.' }, 401)
  await sb.from('llaves_conector').update({ ultima_vez: new Date().toISOString() }).eq('socio_id', socio.id).is('revocada_el', null)

  let mensaje: Fila | Fila[]
  try {
    mensaje = await req.json()
  } catch {
    return responder({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Pedido mal formado.' } }, 400)
  }
  const contexto = {
    socio,
    hoy: new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Cordoba' }),
    ahora: new Date().toISOString().slice(0, 19),
    guardar: async (tabla: 'memoria' | 'sugerencias', fila: Fila) => {
      const { error } = await sb.from(tabla).insert(fila)
      if (error) throw new Error(`No se pudo guardar: ${error.message}`)
    },
    leer: async (tabla: string) => {
      if (!TABLAS.includes(tabla)) throw new Error(`El conector no lee "${tabla}".`)
      const { data, error } = await sb.from(tabla).select('*')
      if (error) throw new Error(`No se pudo leer ${tabla}: ${error.message}`)
      return (tabla === 'socios' ? (data ?? []).map(({ id, nombre, area }) => ({ id, nombre, area })) : data ?? []) as Fila[]
    },
  }
  if (Array.isArray(mensaje)) {
    const respuestas = (await Promise.all(mensaje.map((m) => atender(m, contexto)))).filter(Boolean)
    return respuestas.length ? responder(respuestas) : responder(null, 202)
  }
  const respuesta = await atender(mensaje, contexto)
  return respuesta ? responder(respuesta) : responder(null, 202)
})
