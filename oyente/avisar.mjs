// Recordatorios de Yamandú al celular. Corre al final de cada pasada del oyente:
// mira el panel, arma un aviso por socio con lo que tiene pendiente y lo manda a
// los dispositivos donde ese socio activó los avisos.
//
// Probar un envío:  node oyente/avisar.mjs --prueba tomas
// Ver qué mandaría: node oyente/avisar.mjs --seco
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const CLAVE_PUBLICA = 'BE-buwEWsNxDa-tWSmLRWfQ5HhrZZKaA_7z0zxY_fdLjN_71U0l1eDlcnpVW3UddObDVELLmoODrSe9v98nngRs'
const pesos = (n) => `$${Math.round(n).toLocaleString('es-AR')}`
const comillas = (t) => `"${t.length > 48 ? `${t.slice(0, 46)}…` : t}"`
const lista = (ts) => (ts.length === 1 ? comillas(ts[0].titulo) : `${comillas(ts[0].titulo)} y ${ts.length - 1} más`)

function sumarDias(dia, n) {
  const d = new Date(`${dia}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Un aviso por socio, solo si tiene algo que atender. No llama a nadie: es puro cálculo. */
export function armarAvisos({ socios, tareas, propuestas, pagos }, hoy) {
  const manana = sumarDias(hoy, 1)
  const avisos = {}
  for (const s of socios) {
    const mias = tareas.filter((t) => t.responsable_id === s.id)
    const enCurso = mias.filter((t) => t.estado === 'en_curso' && t.fecha_compromiso)
    const vencidas = enCurso.filter((t) => t.fecha_compromiso < hoy)
    const deHoy = enCurso.filter((t) => t.fecha_compromiso === hoy)
    const deManana = enCurso.filter((t) => t.fecha_compromiso === manana)
    const sinFecha = mias.filter((t) => t.estado === 'propuesta')
    const traspasos = propuestas.filter((p) => p.estado === 'pendiente' && p.tipo === 'responsable' && (p.datos?.responsableId ?? p.datos?.responsable_id) === s.id)
    const lineas = []
    let ruta = 'tareas'
    if (deHoy.length) lineas.push(`Vence hoy: ${lista(deHoy)}.`)
    if (vencidas.length) lineas.push(`${vencidas.length === 1 ? 'Vencida' : 'Vencidas'}: ${lista(vencidas)}. Se resuelve en la reunión.`)
    if (deManana.length) lineas.push(`Vence mañana: ${lista(deManana)}.`)
    if (sinFecha.length) lineas.push(sinFecha.length === 1 ? `Te pasaron ${comillas(sinFecha[0].titulo)}: ponele fecha.` : `Te pasaron ${sinFecha.length} tareas que esperan fecha.`)
    if (traspasos.length) lineas.push(`Esperan tu sí: ${traspasos[0].resumen}${traspasos.length > 1 ? ` y ${traspasos.length - 1} más` : ''}.`)
    if (s.area === 'finanzas') {
      const atrasados = pagos.filter((g) => g.estado === 'pendiente' && (g.tipo ?? 'egreso') === 'egreso' && g.vence && g.vence <= hoy)
      if (atrasados.length) {
        lineas.push(`Plata: ${atrasados.length === 1 ? 'hay 1 pago que vence hoy o ya venció' : `hay ${atrasados.length} pagos que vencen hoy o ya vencieron`}, por ${pesos(atrasados.reduce((n, g) => n + Number(g.monto), 0))}.`)
        if (lineas.length === 1) ruta = 'plata'
      }
    }
    if (lineas.length) avisos[s.id] = { titulo: `Yamandú · ${s.nombre}`, cuerpo: lineas.slice(0, 4).join('\n'), ruta, etiqueta: `yamandu-${hoy}` }
  }
  return avisos
}

/** Manda los avisos. Cada texto sale una sola vez por día: si nada cambió desde la pasada anterior, no repite. */
export async function avisar(sb, hoy, { archivoEstado, estado = null, clavePrivada, log = console.log, seco = false, prueba = null }) {
  const leer = async (tabla, columnas) => {
    const { data, error } = await sb.from(tabla).select(columnas)
    if (error) throw new Error(`No se pudo leer ${tabla}: ${error.message}`)
    return data ?? []
  }
  const [socios, tareas, propuestas, pagos, destinos] = await Promise.all([
    leer('socios', 'id,nombre,area'),
    leer('tareas', 'titulo,responsable_id,estado,fecha_compromiso'),
    leer('propuestas', 'tipo,estado,resumen,datos'),
    leer('pagos', 'tipo,estado,vence,monto'),
    leer('avisos_push', 'endpoint,socio_id,p256dh,auth'),
  ])
  const avisos = prueba
    ? { [prueba]: { titulo: 'Yamandú', cuerpo: 'Prueba de avisos: si ves esto, ya te puedo recordar las cosas acá.', ruta: '', etiqueta: 'yamandu-prueba' } }
    : armarAvisos({ socios, tareas, propuestas, pagos }, hoy)

  // Qué se mandó hoy, para no repetir el mismo aviso. En la Mac es un archivo; en la nube, `estado` lo guarda en el panel.
  const guardado = estado ? await estado.leer() : existsSync(archivoEstado) ? JSON.parse(readFileSync(archivoEstado, 'utf8')) : {}
  const enviados = guardado.dia === hoy ? guardado.enviados ?? {} : {}
  if (seco) {
    for (const [id, a] of Object.entries(avisos)) log(`[${id}] ${destinos.filter((d) => d.socio_id === id).length} dispositivos\n${a.cuerpo}`)
    return
  }
  // La versión 4 exporta las funciones sueltas, sin "default".
  const webpush = await import('web-push')
  webpush.setVapidDetails('mailto:oyente@yamanduaudioclub.com', CLAVE_PUBLICA, clavePrivada)
  let mandados = 0
  for (const [id, a] of Object.entries(avisos)) {
    if (!prueba && enviados[id] === a.cuerpo) continue
    const suyos = destinos.filter((d) => d.socio_id === id)
    let llego = false
    for (const d of suyos) {
      try {
        await webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, JSON.stringify(a), { TTL: 6 * 3600 })
        llego = true
        mandados++
      } catch (e) {
        // El dispositivo ya no acepta avisos (se desinstaló o se revocó el permiso): se olvida.
        if (e.statusCode === 404 || e.statusCode === 410) await sb.from('avisos_push').delete().eq('endpoint', d.endpoint)
        else log(`   Aviso a ${id} no entregado (${e.statusCode ?? e.message}).`)
      }
    }
    if (llego && !prueba) enviados[id] = a.cuerpo
  }
  if (!prueba) estado ? await estado.guardar({ dia: hoy, enviados }) : writeFileSync(archivoEstado, JSON.stringify({ dia: hoy, enviados }))
  log(`Avisos: ${mandados} enviados a ${Object.keys(avisos).length} socios con pendientes (${destinos.length} dispositivos registrados).`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { conectarPanel, secreto, CARPETA, fechaLocal } = await import('./oyente.mjs')
  const args = process.argv.slice(2)
  const sb = await conectarPanel()
  await avisar(sb, fechaLocal(new Date()), {
    archivoEstado: `${CARPETA}/avisos.json`,
    clavePrivada: args.includes('--seco') ? '' : secreto('vapid'),
    seco: args.includes('--seco'),
    prueba: args.includes('--prueba') ? args[args.indexOf('--prueba') + 1] : null,
  })
}
