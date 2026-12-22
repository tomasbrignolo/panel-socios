#!/usr/bin/env node
// Completa el Instagram de los artistas de cada ficha con lo que Yamandú ya publicó:
// lee los textos de las publicaciones de la cuenta (solo lectura) y cruza cada @ con los nombres del line.
// No le pregunta nada a Claude ni adivina: un usuario entra solo si coincide con el nombre del artista
// o si en la publicación figura pegado a ese nombre. Lo que propone entra por el camino de siempre.
//
//   node oyente/instagram-line.mjs --seco     muestra qué encontraría
//   node oyente/instagram-line.mjs            lo propone al panel

import { fileURLToPath } from 'node:url'
import { conectarPanel, secreto } from './oyente.mjs'

const IG_CUENTA = process.env.OYENTE_IG_CUENTA ?? '17841450384923748'
const IG_API = 'https://graph.facebook.com/v23.0'
const DESDE = '2026-04-15'

const plano = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const pegado = (t) => plano(t).replace(/[^a-z0-9]/g, '')
const PROPIAS = ['yamanduaudioclub', 'yamandu', 'almas', 'alplus', 'passline']

/** Los @ de un texto, sin repetir y sin las cuentas de la casa. */
export function arrobas(texto) {
  const hallados = [...(texto ?? '').matchAll(/@([A-Za-z0-9_.]{3,30})/g)].map((m) => m[1].replace(/\.+$/, '').toLowerCase())
  return [...new Set(hallados)].filter((u) => !PROPIAS.some((p) => pegado(u).includes(p)))
}

/** Si un usuario es de ese artista: coincide con su nombre, o la publicación lo escribe pegado al nombre. */
export function esDe(usuario, nombre, texto = '') {
  const u = pegado(usuario)
  const palabras = plano(nombre).split(/[^a-z0-9]+/).filter((p) => p.length >= 3)
  if (!palabras.length || u.length < 4) return false
  const junto = pegado(nombre)
  if (u === junto || (junto.length >= 5 && u.includes(junto)) || (u.length >= 6 && junto.includes(u))) return true
  if (palabras.length >= 2 && palabras.every((p) => u.includes(p))) return true
  // "Fulano (@fulano.dj)" o "Fulano @fulano.dj": el nombre y, enseguida, el usuario.
  const t = plano(texto)
  const i = t.indexOf(plano(nombre))
  return i >= 0 && t.slice(i + nombre.length, i + nombre.length + 6).replace(/[\s(·|:\-–—]/g, '').startsWith(`@${usuario.toLowerCase()}`)
}

/** Para cada ficha, el line con los Instagram que se pudieron ubicar. Solo las que cambian. */
export function completar(fichas, publicaciones, dudas = []) {
  const todas = publicaciones.map((p) => ({ dia: p.dia, texto: p.texto, usuarios: arrobas(p.texto) }))
  const salida = []
  for (const f of fichas) {
    const line = f.line ?? []
    if (!line.length || line.every((a) => a.instagram) || line.some((a) => /,|·| y /.test(a.nombre))) continue
    let cambio = false
    const nuevo = line.map((a) => {
      if (a.instagram) return a
      // Se mira todo lo publicado: si el nombre coincide con dos cuentas distintas, no se elige ninguna.
      const usuarios = new Set(todas.flatMap((p) => p.usuarios.filter((u) => esDe(u, a.nombre, p.texto))))
      if (usuarios.size !== 1) {
        if (usuarios.size > 1) dudas.push(`${f.dia} ${a.nombre}: ${[...usuarios].map((u) => `@${u}`).join(' o ')}`)
        return a
      }
      cambio = true
      return { ...a, instagram: `@${[...usuarios][0]}` }
    })
    if (cambio) salida.push({ dia: f.dia, line: nuevo, antes: line })
  }
  return salida
}

async function leerPublicaciones(token) {
  const lista = []
  let url = `${IG_API}/${IG_CUENTA}/media?fields=id,caption,timestamp&limit=100`
  for (let i = 0; url && i < 30; i++) {
    const r = await fetch(url, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30000) })
    const j = await r.json()
    if (!r.ok) throw new Error(`Instagram respondió ${r.status}: ${j.error?.message ?? 'sin detalle'}`)
    for (const m of j.data ?? []) lista.push({ dia: String(m.timestamp).slice(0, 10), texto: m.caption ?? '' })
    if (!j.data?.length || lista.at(-1).dia < DESDE) break
    url = j.paging?.next ?? null
  }
  return lista.filter((p) => p.dia >= DESDE)
}

async function correr() {
  const seco = process.argv.includes('--seco')
  const publicaciones = await leerPublicaciones(secreto('instagram'))
  const sb = await conectarPanel()
  const { data: fichas, error } = await sb.from('noches').select('dia,line')
  if (error) throw new Error(`No se pudieron leer las fichas: ${error.message}`)
  const dudas = []
  const cambios = completar(fichas.map((f) => ({ ...f, dia: String(f.dia) })), publicaciones, dudas)
  const con = publicaciones.filter((p) => arrobas(p.texto).length).length
  console.log(`${publicaciones.length} publicaciones desde ${DESDE}, ${con} con alguna cuenta mencionada.`)
  let artistas = 0
  for (const c of cambios) {
    const nuevos = c.line.filter((a, i) => a.instagram && !c.antes[i].instagram)
    artistas += nuevos.length
    console.log(`   ${c.dia}: ${nuevos.map((a) => `${a.nombre} ${a.instagram}`).join(', ')}`)
  }
  const faltan = fichas.flatMap((f) => (f.line ?? []).filter((a) => !a.instagram)).length - artistas
  console.log(`${artistas} artistas ubicados en ${cambios.length} noches. Quedan ${faltan} sin Instagram.`)
  for (const d of dudas) console.log(`   dos cuentas posibles, no se cargó: ${d}`)
  if (seco || !cambios.length) return
  const ahora = new Date().toISOString().slice(0, 19)
  const filas = cambios.map((c) => ({
    id: `p_ig_${c.dia}_line`,
    tipo: 'dato_fecha',
    resumen: `Instagram de los artistas del ${c.dia}, tomado de las publicaciones de Yamandú.`,
    cita: c.line.filter((a) => a.instagram).map((a) => a.instagram).join(' ').slice(0, 200),
    dijo: 'Instagram',
    dicho_el: `${c.dia}T12:00:00`,
    confianza: 'alta',
    duda: '',
    datos: { nocheDia: c.dia, campo: 'line', valor: c.line.map((a) => (a.instagram ? `${a.nombre} (${a.instagram})` : a.nombre)).join(', ') },
    estado: 'pendiente',
    creada_el: ahora,
  }))
  const r = await sb.from('propuestas').upsert(filas, { onConflict: 'id', ignoreDuplicates: true })
  if (r.error) throw new Error(`No se pudieron guardar: ${r.error.message}`)
  console.log('Propuesto al panel: entra solo cuando un socio lo abre.')
}

if (fileURLToPath(import.meta.url) === process.argv[1]) correr().catch((e) => { console.error(e.message); process.exit(1) })
