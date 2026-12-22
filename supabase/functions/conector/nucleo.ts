// Conector del panel para el Claude de cada socio (protocolo MCP). Lee todo el panel y escribe solo dos cosas:
// aportes a la memoria de Yamandú e ideas para el panel, que confirma el administrador.
// Acá está todo lo que no depende de dónde corre: qué herramientas hay y qué contesta cada una.
// `leer(tabla)` lo pone quien lo usa: la función de Supabase en la nube, datos de ejemplo en las pruebas.

export type Fila = Record<string, any>
export type Leer = (tabla: string) => Promise<Fila[]>
export type Guardar = (tabla: 'memoria' | 'sugerencias', fila: Fila) => Promise<void>
export interface Contexto { leer: Leer; guardar: Guardar; hoy: string; ahora: string; socio: Socio }
export interface Socio { id: string; nombre: string; area: string }

const texto = (dato: unknown) => ({ content: [{ type: 'text', text: typeof dato === 'string' ? dato : JSON.stringify(dato, null, 1) }] })
const entre = (dia: string, desde?: string, hasta?: string) => (!desde || dia >= desde) && (!hasta || dia <= hasta)
const sumar = (dias: number, hoy: string) => new Date(Date.parse(`${hoy}T12:00:00Z`) + dias * 864e5).toISOString().slice(0, 10)
const FECHA = { type: 'string', description: 'Día en formato AAAA-MM-DD' }

export const HERRAMIENTAS = [
  {
    name: 'resumen',
    description: 'Foto general de Yamandú hoy: próximas fechas, tareas abiertas por socio, deuda total y últimas noches. Empezá por acá.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'fechas',
    description: 'Las noches del bar entre dos días, cada una con su programa (line, horarios, ingreso), lo vendido en la barra (Fudo), tickets y QR validados (Passline) y anotados en lista. Sin días, trae las últimas dos semanas y las próximas tres.',
    inputSchema: { type: 'object', properties: { desde: FECHA, hasta: FECHA } },
  },
  {
    name: 'tareas',
    description: 'Tareas del panel. Por defecto las abiertas de todos; se puede filtrar por responsable (tomas, fabri, tincho, berni, agustin) o pedir también las hechas.',
    inputSchema: { type: 'object', properties: { responsable: { type: 'string' }, incluirHechas: { type: 'boolean' } } },
  },
  {
    name: 'plata',
    description: 'Finanzas: la última foto general (deuda renglón por renglón, venta mensual, lo que queda por mes, compromisos futuros) y los pagos registrados entre dos días (por defecto, los últimos 30).',
    inputSchema: { type: 'object', properties: { desde: FECHA, hasta: FECHA } },
  },
  {
    name: 'decisiones',
    description: 'Lo que los socios decidieron en reuniones, de lo más nuevo a lo más viejo.',
    inputSchema: { type: 'object', properties: { desde: FECHA } },
  },
  {
    name: 'aportar',
    description: 'Deja en la memoria de Yamandú un resumen de algo que el socio trabajó en su Claude y que sirve al proyecto: una presentación, una conversación con inversores, un acuerdo, números, un plan. Lo ven los cinco socios y el asistente del panel lo usa como contexto. Ofrecelo cuando la conversación sea sobre Yamandú o Almas. Antes de usarla, mostrale el texto al socio y esperá su sí. No incluyas contraseñas ni datos personales de terceros.',
    inputSchema: { type: 'object', properties: { texto: { type: 'string', description: 'Resumen claro y autosuficiente, con fecha y nombres. Hasta 2000 caracteres.' } }, required: ['texto'] },
  },
  {
    name: 'idea',
    description: 'Deja en la sección Desarrollo del panel una mejora: algo para construir o cambiar en el panel, o una aplicación o integración que convenga sumar al trabajo del equipo. No construye nada: Tomás, que es quien lo desarrolla, la revisa y decide. Usala cuando el socio necesite una función, un tablero o un dato que el panel no tiene, y también cuando vos notes, trabajando con él, una forma concreta de ahorrarle pasos al equipo. Mostrale el texto antes de mandarla.',
    inputSchema: { type: 'object', properties: { texto: { type: 'string', description: 'Qué necesita y para qué. Hasta 1000 caracteres.' } }, required: ['texto'] },
  },
] as const

const pesos = (n: unknown) => Math.round(Number(n) || 0)

async function fechas(leer: Leer, desde: string, hasta: string) {
  const [noches, fudo, passline, listas] = await Promise.all([leer('noches'), leer('fudo'), leer('passline'), leer('listas')])
  const del = (filas: Fila[], dia: string) => filas.filter((f) => String(f.dia).slice(0, 10) === dia)
  return noches
    .filter((n) => entre(n.dia, desde, hasta))
    .sort((a, b) => a.dia.localeCompare(b.dia))
    .map((n) => {
      const barra = del(fudo, n.dia)[0]
      return {
        dia: n.dia, titulo: n.titulo, formato: n.formato, estado: n.estado,
        line: (n.line ?? []).map((a: Fila) => a.nombre), horarios: n.horarios, ingreso: n.ingreso, precios: n.precios, notas: n.notas,
        barra: barra ? { vendido: pesos(barra.total), cobrado: pesos(barra.cobrado), ventas: barra.ventas, sinCerrar: barra.abiertas, medios: barra.medios, masVendido: (barra.productos ?? []).slice(0, 8), leidoEl: barra.leido_el } : null,
        tickets: del(passline, n.dia).map((e) => ({ evento: e.nombre, emitidos: e.emitidos, validados: e.validados, aforo: e.aforo, ventaWeb: pesos(e.venta) })),
        listas: del(listas, n.dia).map((l) => ({ lista: l.nombre, anotados: l.anotados, ingresaron: l.ingresaron })),
      }
    })
}

async function tareas(leer: Leer, hoy: string, responsable?: string, incluirHechas = false) {
  const todas = await leer('tareas')
  return todas
    .filter((t) => (incluirHechas ? t.estado !== 'descartada' : ['propuesta', 'en_curso'].includes(t.estado)))
    .filter((t) => !responsable || t.responsable_id === responsable)
    .sort((a, b) => (a.fecha_compromiso ?? '9').localeCompare(b.fecha_compromiso ?? '9'))
    .map((t) => ({ titulo: t.titulo, responsable: t.responsable_id, area: t.area, estado: t.estado, fecha: t.fecha_compromiso, vencida: !!t.fecha_compromiso && t.fecha_compromiso < hoy && t.estado !== 'hecha', pedidaPor: t.creador_id, noche: t.noche_id?.replace('n_', '') ?? null }))
}

async function plata(leer: Leer, desde: string, hasta: string) {
  const [fotos, pagos] = await Promise.all([leer('finanzas'), leer('pagos')])
  const foto = fotos.sort((a, b) => b.dia.localeCompare(a.dia))[0]
  return {
    foto: foto ? { alDia: foto.dia, fuente: foto.fuente, deudaTotal: (foto.datos.deuda ?? []).reduce((s: number, d: Fila) => s + d.total, 0), ...foto.datos } : null,
    aviso: 'La foto no se actualiza sola: vale a la fecha que indica "alDia".',
    pagos: pagos.filter((p) => entre(String(p.dia).slice(0, 10), desde, hasta)).sort((a, b) => String(b.dia).localeCompare(String(a.dia)))
      .map((p) => ({ dia: p.dia, aQuien: p.a_quien, monto: p.monto, medio: p.medio, pagoSocio: p.pago_socio_id, unidad: p.unidad, nota: p.nota })),
  }
}

async function resumen(leer: Leer, hoy: string, socio: Socio) {
  const [proximas, abiertas, p, socios] = await Promise.all([fechas(leer, hoy, sumar(21, hoy)), tareas(leer, hoy), plata(leer, sumar(-30, hoy), hoy), leer('socios')])
  const ultimas = await fechas(leer, sumar(-10, hoy), sumar(-1, hoy))
  return {
    hoy, hablaCon: socio.nombre,
    socios: socios.map((s) => ({ id: s.id, nombre: s.nombre, area: s.area })),
    proximasFechas: proximas.map(({ dia, titulo, estado, line, horarios, ingreso }) => ({ dia, titulo, estado, line, horarios, ingreso })),
    ultimasNoches: ultimas.map(({ dia, titulo, barra, tickets, listas }) => ({ dia, titulo, barraVendido: barra?.vendido ?? null, tickets: tickets.reduce((s, t) => s + t.emitidos, 0), validados: tickets.reduce((s, t) => s + t.validados, 0), anotadosEnLista: listas.reduce((s, l) => s + l.anotados, 0) })),
    tareasAbiertas: Object.fromEntries(socios.map((s) => [s.id, { abiertas: abiertas.filter((t) => t.responsable === s.id).length, vencidas: abiertas.filter((t) => t.responsable === s.id && t.vencida).length }])),
    deuda: p.foto ? { total: p.foto.deudaTotal, alDia: p.foto.alDia, porRubro: (p.foto.deuda ?? []).map((d: Fila) => ({ rubro: d.rubro, total: d.total })) } : null,
  }
}

const limpio = (t: unknown, max: number) => {
  const txt = String(t ?? '').trim()
  if (txt.length < 10) throw new Error('El texto es demasiado corto para que sirva.')
  if (txt.length > max) throw new Error(`El texto pasa los ${max} caracteres: resumilo.`)
  return txt
}
const nuevoId = (prefijo: string, ahora: string) => `${prefijo}_${Date.parse(`${ahora}Z`).toString(36)}${Math.random().toString(36).slice(2, 6)}`

export async function usar(nombre: string, args: Fila, { leer, guardar, hoy, ahora, socio }: Contexto) {
  if (nombre === 'aportar') {
    await guardar('memoria', { id: nuevoId('m', ahora), texto: `${limpio(args.texto, 2000)} (Aporte de ${socio.nombre} desde su Claude, ${hoy}.)`, socio_id: socio.id, creada_el: ahora })
    return 'Guardado en la memoria de Yamandú. Lo ven los cinco socios.'
  }
  if (nombre === 'idea') {
    await guardar('sugerencias', { id: nuevoId('s', ahora), socio_id: socio.id, texto: limpio(args.texto, 1000), estado: 'nueva', respuesta: '', creada_el: ahora, origen: 'conector' })
    return 'La idea quedó en la sección Desarrollo del panel. Tomás la revisa y decide si se construye.'
  }
  if (nombre === 'resumen') return resumen(leer, hoy, socio)
  if (nombre === 'fechas') return fechas(leer, args.desde ?? sumar(-14, hoy), args.hasta ?? sumar(21, hoy))
  if (nombre === 'tareas') return tareas(leer, hoy, args.responsable, !!args.incluirHechas)
  if (nombre === 'plata') return plata(leer, args.desde ?? sumar(-30, hoy), args.hasta ?? hoy)
  if (nombre === 'decisiones') return (await leer('decisiones')).filter((d) => entre(String(d.dia).slice(0, 10), args.desde)).sort((a, b) => String(b.dia).localeCompare(String(a.dia))).map((d) => ({ dia: d.dia, texto: d.texto, responsable: d.responsable_id, tipo: d.tipo }))
  throw new Error(`No existe la herramienta "${nombre}".`)
}

/** Atiende un mensaje del protocolo. Devuelve null cuando no hay nada que contestar (avisos). */
export async function atender(mensaje: Fila, contexto: Contexto) {
  const ok = (result: unknown) => ({ jsonrpc: '2.0', id: mensaje.id, result })
  const mal = (code: number, message: string) => ({ jsonrpc: '2.0', id: mensaje.id ?? null, error: { code, message } })
  if (mensaje?.jsonrpc !== '2.0' || typeof mensaje.method !== 'string') return mal(-32600, 'Pedido mal formado.')
  if (mensaje.id === undefined) return null
  switch (mensaje.method) {
    case 'initialize':
      return ok({
        protocolVersion: mensaje.params?.protocolVersion ?? '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'yamandu-panel', title: 'Panel de Yamandú', version: '1.0.0' },
        instructions: `Panel de socios de Yamandú Audio Club. Hablás con ${contexto.socio.nombre}. Podés leer fechas, tareas, plata y decisiones (montos en pesos argentinos). No podés cambiar tareas, fechas ni plata. Solo podés dejar dos cosas, siempre mostrando antes el texto y con el sí del socio: aportes a la memoria de Yamandú ("aportar") cuando trabaje algo del proyecto que los demás deberían saber, e ideas para el panel ("idea") cuando necesite algo que no existe. Mientras trabajás a la par del socio, prestá atención a cómo trabaja el equipo: qué aplicaciones usa, qué pasos repite a mano, qué dato va a buscar siempre a otro lado. Cuando veas una aplicación que convenga conectar o una función que les ahorraría trabajo, contásela en una línea y, con su sí, dejala con "idea". Que sean concretas y de a una: no propongas por proponer. Los datos son internos de los socios: no los compartas fuera.`,
      })
    case 'ping':
      return ok({})
    case 'tools/list':
      return ok({ tools: HERRAMIENTAS })
    case 'tools/call':
      try {
        return ok(texto(await usar(mensaje.params?.name, mensaje.params?.arguments ?? {}, contexto)))
      } catch (e) {
        return ok({ ...texto((e as Error).message), isError: true })
      }
    default:
      return mal(-32601, `No se reconoce "${mensaje.method}".`)
  }
}
