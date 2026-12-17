// Trae de la app de listas cuántos se anotaron y cuántos ingresaron en cada evento.
// La base de las listas devuelve solo cantidades: nombres, mails y teléfonos nunca salen de ahí.

const BASE = 'https://tjkmcaxtbhgfboyqdoeq.supabase.co'
// Es la llave pública que ya usa la página de las listas. La que abre el resumen está en el llavero.
const LLAVE_PUBLICA = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRqa21jYXh0YmhnZmJveXFkb2VxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgxMTkwMzEsImV4cCI6MjEwMzY5NTAzMX0.8u1fZmscRx9mLGhMgTDM26x26qqDBowVWLiDYzLqBwk'

/** Las cantidades de cada evento como filas del panel. */
export function filasDeListas(eventos, ahora) {
  return eventos
    .filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.fecha ?? ''))
    .map((e) => ({
      id: String(e.id),
      dia: e.fecha,
      nombre: String(e.nombre ?? '').trim().slice(0, 160),
      anotados: Number(e.anotados) || 0,
      ingresaron: Number(e.ingresaron) || 0,
      leido_el: ahora,
    }))
}

export async function relevarListas({ conectar, clave, seco, log }) {
  const r = await fetch(`${BASE}/rest/v1/rpc/resumen_para_panel`, {
    method: 'POST',
    headers: { apikey: LLAVE_PUBLICA, Authorization: `Bearer ${LLAVE_PUBLICA}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ clave }),
    signal: AbortSignal.timeout(20_000),
  })
  if (!r.ok) throw new Error(`la app de listas respondió ${r.status}`)
  const filas = filasDeListas(await r.json(), new Date().toISOString().slice(0, 19))
  if (seco) return log(`Listas: ${filas.length} eventos leídos. En seco, no se carga nada.`)
  if (!filas.length) return log('Listas: no hay eventos.')
  const sb = await conectar()
  const { error } = await sb.from('listas').upsert(filas)
  if (error) throw new Error(error.message)
  log(`Listas: ${filas.length} eventos actualizados.`)
}
