#!/usr/bin/env node
// Trae de Fudo (el sistema de ventas del bar) lo vendido en cada noche y lo guarda en el panel.
// Solo lee: el usuario de Fudo que usa tiene un rol sin permisos para cambiar nada.
// Solo guarda sumas por noche. Nombres de clientes y detalle de cada mesa no salen de Fudo.
//
//   node oyente/fudo.mjs              últimas 3 noches
//   node oyente/fudo.mjs --dias 40    más atrás (para la primera carga)
//   node oyente/fudo.mjs --si-abre    solo si esta noche hay fecha en el panel
//   node oyente/fudo.mjs --seco       muestra lo que leería, sin guardar

import { fileURLToPath } from 'node:url'

const AUTH = 'https://auth.fu.do/api'
const API = 'https://api.fu.do/v1alpha1'
const HUSO = -3 // Argentina, sin horario de verano
const CORTE = 8 // lo vendido hasta las 8 de la mañana cuenta para la noche anterior

/** A qué noche pertenece un momento de Fudo (viene en hora universal). */
export function nocheDe(iso) {
  const t = Date.parse(iso) + (HUSO - CORTE) * 3600_000
  return new Date(t).toISOString().slice(0, 10)
}

/** Suma las ventas por noche. Cada venta trae los ids de sus pagos y de lo que se pidió; `metodos` y `productos` son id → nombre. */
export function resumirVentas(ventas, pagos, items, metodos, productos, ahora) {
  const noches = new Map()
  const de = (dia) => {
    if (!noches.has(dia)) noches.set(dia, { id: `f_${dia}`, dia, ventas: 0, abiertas: 0, personas: 0, total: 0, cobrado: 0, medios: new Map(), productos: new Map(), leido_el: ahora })
    return noches.get(dia)
  }
  const porId = (l) => new Map(l.map((x) => [String(x.id), x]))
  const [pagoDe, itemDe] = [porId(pagos), porId(items)]
  const refs = (v, que) => (v.relationships?.[que]?.data ?? []).map((r) => String(r.id))
  for (const v of ventas) {
    const a = v.attributes ?? {}
    if (a.saleState === 'CANCELED' || !a.createdAt) continue
    const n = de(nocheDe(a.createdAt))
    n.ventas += 1
    if (a.saleState !== 'CLOSED') n.abiertas += 1
    n.personas += Number(a.people) || 0
    n.total += Number(a.total) || 0
    for (const id of refs(v, 'payments')) {
      const p = pagoDe.get(id)
      if (!p || p.attributes?.canceled) continue
      const monto = Number(p.attributes?.amount) || 0
      n.cobrado += monto
      const medio = metodos.get(String(p.relationships?.paymentMethod?.data?.id ?? '')) ?? 'Otro'
      n.medios.set(medio, (n.medios.get(medio) ?? 0) + monto)
    }
    for (const id of refs(v, 'items')) {
      const i = itemDe.get(id)
      if (!i || i.attributes?.canceled) continue
      const nombre = productos.get(String(i.relationships?.product?.data?.id ?? '')) ?? 'Otro'
      const antes = n.productos.get(nombre) ?? { cantidad: 0, total: 0 }
      const cantidad = Number(i.attributes?.quantity) || 0
      n.productos.set(nombre, { cantidad: antes.cantidad + cantidad, total: antes.total + cantidad * (Number(i.attributes?.price) || 0) })
    }
  }
  const lista = (m, f) => [...m.entries()].map(f).sort((x, y) => y.total - x.total)
  return [...noches.values()]
    .sort((x, y) => (x.dia < y.dia ? -1 : 1))
    .map((n) => ({
      ...n,
      total: Math.round(n.total),
      cobrado: Math.round(n.cobrado),
      medios: lista(n.medios, ([nombre, total]) => ({ nombre, total: Math.round(total) })),
      productos: lista(n.productos, ([nombre, x]) => ({ nombre, cantidad: Math.round(x.cantidad), total: Math.round(x.total) })).slice(0, 12),
    }))
}

async function entrar(apiKey, apiSecret) {
  const r = await fetch(AUTH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ apiKey, apiSecret }),
    signal: AbortSignal.timeout(20_000),
  })
  if (!r.ok) throw new Error(`Fudo no aceptó las claves (${r.status})`)
  return (await r.json()).token
}

/** Todas las páginas de una lista de Fudo. */
async function todo(token, ruta, filtros = {}) {
  const filas = []
  const incluidos = []
  for (let pagina = 1; pagina <= 200; pagina++) {
    const q = new URLSearchParams({ 'page[size]': '500', 'page[number]': String(pagina), ...filtros })
    let r
    for (let intento = 0; intento < 4; intento++) {
      r = await fetch(`${API}/${ruta}?${q}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, signal: AbortSignal.timeout(30_000) })
      if (r.status !== 429) break
      await new Promise((ok) => setTimeout(ok, (Number(r.headers.get('retry-after')) || 5) * 1000))
    }
    if (!r.ok) throw new Error(`Fudo respondió ${r.status} al leer ${ruta}`)
    const cuerpo = await r.json()
    const datos = cuerpo.data ?? []
    filas.push(...datos)
    incluidos.push(...(cuerpo.included ?? []))
    if (datos.length < 500) break
  }
  return { filas, incluidos }
}

/** Si esta noche (o la que está terminando) tiene fecha armada en el panel. */
export function hayFecha(noches, dia) {
  return noches.some((n) => n.dia === dia && n.estado !== 'cancelada' && (n.titulo || n.formato || (n.line ?? []).length))
}

export async function relevarFudo({ conectar, apiKey, apiSecret, dias = 3, siAbre = false, seco = false, log }) {
  const ahora = new Date()
  const esta = nocheDe(ahora.toISOString())
  let sb
  if (siAbre) {
    sb = await conectar()
    const { data, error } = await sb.from('noches').select('dia,estado,titulo,formato,line').eq('dia', esta)
    if (error) throw new Error(error.message)
    if (!hayFecha(data ?? [], esta)) return log(`Fudo: el ${esta} no hay fecha en el panel, no se repasa.`)
  }
  const token = await entrar(apiKey, apiSecret)
  // Desde las 8 de la mañana (hora de acá) de la primera noche que se pide.
  const desde = new Date(Date.parse(`${esta}T00:00:00Z`) - (dias - 1) * 86400_000 + (CORTE - HUSO) * 3600_000).toISOString().slice(0, 19) + 'Z'
  const [{ filas: ventas, incluidos }, { filas: metodos }, { filas: productos }] = await Promise.all([
    todo(token, 'sales', { 'filter[createdAt]': `gte.${desde}`, include: 'items,payments' }),
    todo(token, 'payment-methods'),
    todo(token, 'products'),
  ])
  const deTipo = (t) => incluidos.filter((x) => x.type === t)
  const nombres = (l) => new Map(l.map((x) => [String(x.id), String(x.attributes?.name ?? '').trim().slice(0, 80)]))
  const filas = resumirVentas(ventas, deTipo('Payment'), deTipo('Item'), nombres(metodos), nombres(productos), ahora.toISOString().slice(0, 19))
  if (seco) {
    for (const f of filas) log(`   ${f.dia}: ${f.ventas} ventas, ${f.abiertas} abiertas, ${f.medios.length} medios, ${f.productos.length} productos`)
    return log(`Fudo: ${filas.length} noches leídas. En seco, no se carga nada.`)
  }
  if (!filas.length) return log('Fudo: no hubo ventas en esos días.')
  sb ??= await conectar()
  const { error } = await sb.from('fudo').upsert(filas)
  if (error) throw new Error(error.message)
  log(`Fudo: ${filas.length} noches actualizadas.`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const log = (...x) => console.log(new Date().toLocaleString('sv-SE').slice(0, 19), ...x)
  const { conectarPanel, secreto } = await import('./oyente.mjs')
  relevarFudo({
    conectar: conectarPanel,
    apiKey: secreto('fudo-key'),
    apiSecret: secreto('fudo-secret'),
    dias: args.includes('--dias') ? Number(args[args.indexOf('--dias') + 1]) || 3 : 3,
    siAbre: args.includes('--si-abre'),
    seco: args.includes('--seco'),
    log,
  }).catch((e) => {
    log(`Fudo: no se pudo leer (${e.message}).`)
    process.exitCode = 1
  })
}
