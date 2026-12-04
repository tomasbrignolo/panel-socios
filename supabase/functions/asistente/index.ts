// Asistente del panel. Guarda la clave de Claude del lado del servidor y solo
// atiende a socios con sesión iniciada. Las acciones no se ejecutan acá: vuelven
// al panel, que las aplica con las reglas y los permisos de quien habla.
import Anthropic from 'npm:@anthropic-ai/sdk'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { armarPedido } from './nucleo.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const MAX_MENSAJES = 60
const MAX_ESTADO = 60_000

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return responder({ error: 'Método no permitido.' }, 405)

  const autorizacion = req.headers.get('Authorization') ?? ''
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: autorizacion } },
  })
  const { data: usuario } = await sb.auth.getUser(autorizacion.replace(/^Bearer\s+/i, ''))
  const mail = usuario.user?.email?.toLowerCase()
  if (!mail) return responder({ error: 'Iniciá sesión en el panel para usar el asistente.' }, 401)

  // Se lee con los permisos de quien llama: si no es socio, la base no devuelve nada.
  const { data: socios } = await sb.from('socios').select('id, nombre, email')
  const socio = (socios ?? []).find((s) => s.email?.toLowerCase() === mail)
  if (!socio) return responder({ error: 'El asistente es solo para los socios.' }, 403)

  let cuerpo: { mensajes?: unknown; estado?: unknown; hoy?: unknown }
  try {
    cuerpo = await req.json()
  } catch {
    return responder({ error: 'Pedido mal formado.' }, 400)
  }
  const { mensajes, estado, hoy } = cuerpo
  if (!Array.isArray(mensajes) || !mensajes.length || mensajes.length > MAX_MENSAJES) {
    return responder({ error: 'La conversación quedó muy larga. Empezá una nueva.' }, 400)
  }
  if (typeof estado !== 'string' || estado.length > MAX_ESTADO || typeof hoy !== 'string') {
    return responder({ error: 'Pedido mal formado.' }, 400)
  }

  // Lo fijo va siempre; los apuntes de WhatsApp (id "wa_AAAA-MM-DD_...") vencen a los 45 días.
  const { data: filas } = await sb.from('contexto').select('id,texto').order('id')
  const limite = new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10)
  const contexto = (filas ?? [])
    .filter((f) => !f.id.startsWith('wa_') || f.id.slice(3, 13) >= limite)
    .map((f) => f.texto)
    .join('\n\n')

  const clave = Deno.env.get('ANTHROPIC_API_KEY')
  if (!clave) return responder({ error: 'Falta configurar la clave del asistente.' }, 500)
  const claude = new Anthropic({ apiKey: clave })

  try {
    const r = await claude.beta.messages.create(
      // deno-lint-ignore no-explicit-any
      armarPedido({ socio: { id: socio.id, nombre: socio.nombre }, hoy, contexto, estado, mensajes }) as any,
    )
    if (r.stop_reason === 'refusal') {
      return responder({ error: 'No puedo ayudar con ese pedido. Probá decirlo de otra forma.' }, 200)
    }
    return responder({ contenido: r.content, fin: r.stop_reason, uso: r.usage })
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return responder({ error: 'El asistente está saturado. Probá en un minuto.' }, 429)
    if (e instanceof Anthropic.AuthenticationError) return responder({ error: 'La clave del asistente no es válida.' }, 500)
    if (e instanceof Anthropic.APIError) {
      console.error('Claude', e.status, e.message)
      return responder({ error: 'El asistente no pudo responder. Probá de nuevo.' }, 502)
    }
    console.error(e)
    return responder({ error: 'El asistente no pudo responder. Probá de nuevo.' }, 500)
  }
})
