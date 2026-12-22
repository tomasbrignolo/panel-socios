#!/usr/bin/env node
// Carga en el panel los tickets y validados de cada evento de Passline.
// Passline no tiene conexión para programas y frena las lecturas automáticas, así que esto NO entra solo a Passline:
// recibe un archivo ya leído desde la sesión abierta en el navegador, una línea por evento:
//   llave|día|hora|nombre|emitidos|aforo|venta|validados|total|estado
//
//   node oyente/passline.mjs --archivo eventos.txt
//   node oyente/passline.mjs --hay-fecha        SI o NO: si esta noche hay fecha en el panel
// El archivo sale de correr oyente/passline-leer.js dentro de la página "Mis eventos" de Passline.

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** Las líneas del archivo como filas del panel. "Emitidos" incluye cortesías. */
export function filasDePassline(texto, ahora) {
  return texto
    .split('\n')
    .map((l) => l.split('|').map((x) => x.trim()))
    .filter((c) => c.length >= 10 && /^\d+$/.test(c[0]) && /^\d{4}-\d{2}-\d{2}$/.test(c[1]))
    .map((c) => ({
      id: `p_${c[0]}`,
      dia: c[1],
      nombre: c[3].slice(0, 160),
      emitidos: Number(c[4]) || 0,
      aforo: Number(c[5]) || 0,
      venta: Number(c[6]) || 0,
      validados: Number(c[7]) || 0,
      estado: c[9].slice(0, 40),
      leido_el: ahora,
    }))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const { conectarPanel } = await import('./oyente.mjs')
  // --hay-fecha: dice SI o NO según haya fecha armada esta noche en el panel, para decidir si vale la pena leer.
  if (args.includes('--hay-fecha')) {
    const { hayFecha, nocheDe } = await import('./fudo.mjs')
    const esta = nocheDe(new Date().toISOString())
    const { data, error } = await (await conectarPanel()).from('noches').select('dia,estado,titulo,formato,line').eq('dia', esta)
    if (error) throw new Error(error.message)
    console.log(hayFecha(data ?? [], esta) ? 'SI' : 'NO')
    process.exit(0)
  }
  const archivo = args[args.indexOf('--archivo') + 1]
  const filas = filasDePassline(readFileSync(archivo, 'utf8'), new Date().toISOString().slice(0, 19))
  const sb = await conectarPanel()
  const { error } = await sb.from('passline').upsert(filas)
  if (error) throw new Error(error.message)
  const { anotarSalud } = await import('./oyente.mjs')
  await anotarSalud(sb, 'passline', true, `${filas.length} eventos leídos`)
  console.log(`Passline: ${filas.length} eventos cargados.`)
}
