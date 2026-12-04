// Solo para desarrollo: atiende el asistente en esta computadora, sin Supabase ni sesión.
// Uso: ANTHROPIC_API_KEY=... npx tsx supabase/functions/asistente/local.mjs
import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import Anthropic from '@anthropic-ai/sdk'
import { armarPedido } from './nucleo.ts'

const claude = new Anthropic()
const archivo = new URL('../../contexto.local.md', import.meta.url)
const contexto = existsSync(archivo) ? readFileSync(archivo, 'utf8') : ''
const NOMBRES = { tomas: 'Tomás', fabri: 'Fabri', tincho: 'Tincho', berni: 'Berni', agustin: 'Agustín' }
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }

createServer(async (req, res) => {
  const enviar = (status, cuerpo) => res.writeHead(status, { ...CORS, 'Content-Type': 'application/json' }).end(JSON.stringify(cuerpo))
  if (req.method === 'OPTIONS') return res.writeHead(204, CORS).end()
  let crudo = ''
  for await (const parte of req) crudo += parte
  try {
    const { mensajes, estado, hoy } = JSON.parse(crudo)
    const id = req.headers['x-socio-prueba'] ?? 'tomas'
    const r = await claude.beta.messages.create(armarPedido({ socio: { id, nombre: NOMBRES[id] ?? id }, hoy, contexto, estado, mensajes }))
    console.log(new Date().toISOString().slice(11, 19), id, r.stop_reason, JSON.stringify(r.usage))
    enviar(200, { contenido: r.content, fin: r.stop_reason, uso: r.usage })
  } catch (e) {
    console.error(e?.status, e?.message)
    enviar(200, { error: `Fallo local: ${e?.message ?? e}` })
  }
}).listen(8787, '127.0.0.1', () => console.log('Asistente local en http://127.0.0.1:8787'))
