#!/usr/bin/env node
// La parte del oyente que no necesita la Mac: Fudo, app de listas, web, Instagram y avisos al celular.
// Corre sola en la nube (.github/workflows/oyente.yml). Los grupos de WhatsApp siguen leyéndose en la Mac.
// El registro de esa corrida es público, así que acá NO se imprime nada leído: solo si cada paso anduvo.
//
//   node oyente/nube.mjs todo    pasada completa (12, 18 y 22)
//   node oyente/nube.mjs fudo    repaso de la barra, solo si esta noche hay fecha en el panel
//   node oyente/nube.mjs numeros solo el recordatorio de cerrar los números (lunes y días de reunión, a las 10)
//   node oyente/nube.mjs todo --sin-avisos   para probar sin que le suene el celular a nadie

import { tmpdir } from 'node:os'
import { MODELO, conectarPanel, fechaLocal, horaLocal, secreto } from './oyente.mjs'

const modo = ['fudo', 'numeros'].includes(process.argv[2]) ? process.argv[2] : 'todo'
const callado = () => {}
// Red de seguridad: si un mensaje de error llegara a traer una clave, sale tapada.
const CLAVES = Object.values(JSON.parse(process.env.OYENTE_CLAVES ?? '{}')).map(String).filter((c) => c.length > 5)
const tapar = (texto) => CLAVES.reduce((t, c) => t.split(c).join('***'), String(texto)).slice(0, 160)
let sb
const conectar = async () => (sb ??= await conectarPanel())
let fallas = 0

async function paso(nombre, hacer) {
  try {
    await hacer()
    console.log(`${nombre}: listo.`)
  } catch (e) {
    fallas++
    console.log(`${nombre}: falló (${tapar(e.message)}).`)
  }
}

/** Qué avisos se mandaron hoy, guardado en el panel para no repetirlos entre corridas. */
const estadoAvisos = {
  async leer() {
    const { data, error } = await (await conectar()).from('estado_oyente').select('valor').eq('clave', 'avisos').maybeSingle()
    if (error) throw new Error(error.message)
    return data?.valor ?? {}
  },
  async guardar(valor) {
    const { error } = await (await conectar()).from('estado_oyente').upsert({ clave: 'avisos', valor })
    if (error) throw new Error(error.message)
  },
}

if (modo !== 'numeros') await paso('Fudo', async () => {
  const { relevarFudo } = await import('./fudo.mjs')
  await relevarFudo({ conectar, apiKey: secreto('fudo-key'), apiSecret: secreto('fudo-secret'), siAbre: modo === 'fudo', log: callado })
})

if (modo === 'todo') {
  const hoy = fechaLocal(new Date())
  await paso('Listas', async () => {
    const { relevarListas } = await import('./listas.mjs')
    await relevarListas({ conectar, clave: secreto('listas'), seco: false, log: callado })
  })
  await paso('Web e Instagram', async () => {
    const { relevarPublicado } = await import('./publicado.mjs')
    // Si una de las dos fuentes falla, relevarPublicado sigue con la otra y lo dice por el registro: eso sí se muestra.
    const soloFallas = (...x) => /no se pudo/i.test(x.join(' ')) && console.log(`   ${tapar(x.join(' '))}`)
    await relevarPublicado({ conectar, hoy, carpeta: tmpdir(), tokenInstagram: secreto('instagram'), claveClaude: () => secreto('anthropic'), modelo: MODELO, seco: false, mostrar: false, log: soloFallas })
  })
  // Para que el tablero no junte vencidas de noches que ya pasaron (supabase/orden.sql).
  await paso('Orden', async () => {
    const { error } = await (await conectar()).rpc('cerrar_noches_pasadas')
    if (error) throw new Error(error.message)
  })
  if (!process.argv.includes('--sin-avisos')) await paso('Avisos', async () => {
    const { avisar } = await import('./avisar.mjs')
    await avisar(await conectar(), hoy, { estado: estadoAvisos, clavePrivada: secreto('vapid'), log: callado, hora: horaLocal(new Date()) })
  })
}

if (modo === 'numeros') await paso('Recordatorio de números', async () => {
  const { avisar } = await import('./avisar.mjs')
  const ahora = new Date()
  await avisar(await conectar(), fechaLocal(ahora), { estado: estadoAvisos, clavePrivada: secreto('vapid'), log: callado, hora: horaLocal(ahora), soloNumeros: true })
})

process.exitCode = fallas ? 1 : 0
