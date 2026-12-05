// Solo para desarrollo: prueba que el agente ofrece el repaso y corrige un responsable.
// Uso: ANTHROPIC_API_KEY=... npx tsx supabase/functions/asistente/prueba-repaso.local.mjs
import Anthropic from '@anthropic-ai/sdk'
import { armarPedido } from './nucleo.ts'

const claude = new Anthropic()
const estado = `TAREAS ABIERTAS
- [t1] Tomás: Cobertura de foto y video contratada · para 2026-12-07 · noche 2026-12-12
- [t2] Tomás: Piezas publicadas · para 2026-12-05 · noche 2026-12-12

PASOS DE PREPARACIÓN DE CADA FECHA (quién se ocupa de qué; de acá salen las tareas de cada noche)
- [line] Line cerrado · a cargo de Agustín · 14 días antes
- [piezas] Piezas publicadas · a cargo de Tomás · 7 días antes
- [cobertura] Cobertura de foto y video contratada · a cargo de Tomás · 5 días antes
- [personal] Personal asignado · a cargo de Fabri · 3 días antes

FECHAS (noches)
- 2026-12-12: Club · formato Club · estado programada`
const base = { socio: { id: 'tomas', nombre: 'Tomás' }, hoy: '2026-12-04', contexto: '', estado }
const mensajes = [{ role: 'user', content: '[Apertura del día] Tomás acaba de entrar al panel y todavía no te escribió. Ya se conocen.' }]

const ver = (r) => {
  for (const b of r.content) {
    if (b.type === 'text') console.log('TEXTO:', b.text)
    if (b.type === 'tool_use') console.log('HERRAMIENTA:', b.name, JSON.stringify(b.input))
  }
  console.log('---', r.stop_reason, r.usage.input_tokens, r.usage.output_tokens)
}

let r = await claude.beta.messages.create(armarPedido({ ...base, mensajes }))
ver(r)
mensajes.push({ role: 'assistant', content: r.content }, { role: 'user', content: 'Dale, hagamos el repaso. Te adelanto: la cobertura de foto y video no la contrato yo, la contrata Fabri.' })
r = await claude.beta.messages.create(armarPedido({ ...base, mensajes }))
ver(r)
