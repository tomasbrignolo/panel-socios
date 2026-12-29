import { BLOQUES, CAMPOS_FECHA, SECCIONES, TIPOS_PROPUESTA } from './types'
import type { Salud, Adjunto, ArchivoSubido, Area, Bloque, Datos, Decision, EventoPassline, FotoDatos, FotoFinanzas, RenglonFoto, DestinoAdjunto, EstadoSugerencia, Formato, Ingreso, Noche, Pago, PasoPlantilla, Preferencia, Propuesta, Reunion, Rutina, SeccionPanel, Socio, Sugerencia, Tarea, Artista } from './types'

/** Error de una regla del panel. El mensaje se muestra tal cual en pantalla. */
export class ErrorRegla extends Error {}

// ---------- fechas (siempre AAAA-MM-DD, sin horas, para no depender de la zona horaria) ----------

export function sumarDias(dia: string, n: number): string {
  const [a, m, d] = dia.split('-').map(Number)
  const f = new Date(Date.UTC(a, m - 1, d + n))
  return f.toISOString().slice(0, 10)
}

export function diaSemana(dia: string): number {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay()
}

/** Lunes de la semana a la que pertenece el día. */
export function lunesDe(dia: string): string {
  const ds = diaSemana(dia)
  return sumarDias(dia, ds === 0 ? -6 : 1 - ds)
}

export function hoyArgentina(ahora = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Cordoba' }).format(ahora)
}

const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

export function fechaCorta(dia: string | null): string {
  if (!dia) return 'sin fecha'
  const [, m, d] = dia.split('-').map(Number)
  return `${DIAS[diaSemana(dia)]} ${d}/${m}`
}

export function fechaLarga(dia: string): string {
  const [a, m, d] = dia.split('-').map(Number)
  return `${DIAS[diaSemana(dia)]} ${d} ${MESES[m - 1]} ${a}`
}

let contador = 0
export function nuevoId(prefijo: string): string {
  contador += 1
  const azar = Math.random().toString(36).slice(2, 8)
  return `${prefijo}_${Date.now().toString(36)}${contador.toString(36)}${azar}`
}

// ---------- tareas ----------

export function esVencida(t: Tarea, hoy: string): boolean {
  return t.estado === 'en_curso' && !!t.fechaCompromiso && t.fechaCompromiso < hoy
}

export function estaAbierta(t: Tarea): boolean {
  return t.estado === 'propuesta' || t.estado === 'en_curso'
}

export interface NuevaTarea {
  titulo: string
  responsableId: string
  creadorId: string
  area: Area
  fechaCompromiso?: string | null
  nocheId?: string | null
  origen?: Tarea['origen']
}

/**
 * Regla 1: cualquiera le crea una tarea a otro, pero queda como propuesta
 * hasta que el responsable le pone la fecha.
 */
export function crearTarea(p: NuevaTarea, ahora: string): Tarea {
  const titulo = p.titulo.trim()
  if (!titulo) throw new ErrorRegla('La tarea necesita un título.')
  const propia = p.responsableId === p.creadorId
  const fecha = propia ? p.fechaCompromiso || null : null
  return {
    id: nuevoId('t'),
    titulo,
    responsableId: p.responsableId,
    creadorId: p.creadorId,
    area: p.area,
    fechaCompromiso: fecha,
    estado: propia && fecha ? 'en_curso' : 'propuesta',
    hechaEl: null,
    nocheId: p.nocheId ?? null,
    paso: null,
    origen: p.origen ?? 'manual',
    creadaEl: ahora,
    historial: [{ cuando: ahora, por: p.creadorId, que: 'Creó la tarea' }],
  }
}

/** El responsable acepta una propuesta poniéndole fecha. */
export function aceptarTarea(t: Tarea, quien: string, fecha: string, ahora: string): Tarea {
  if (t.estado !== 'propuesta') throw new ErrorRegla('Esta tarea ya tiene fecha.')
  if (quien !== t.responsableId) throw new ErrorRegla('La fecha la pone quien se hace cargo de la tarea.')
  if (!fecha) throw new ErrorRegla('Elegí una fecha para comprometerte.')
  return {
    ...t,
    estado: 'en_curso',
    fechaCompromiso: fecha,
    historial: [...t.historial, { cuando: ahora, por: quien, que: `Se comprometió para el ${fechaCorta(fecha)}` }],
  }
}

/** Cada socio marca como hechas solo las suyas. */
export function marcarHecha(t: Tarea, quien: string, ahora: string): Tarea {
  if (quien !== t.responsableId) throw new ErrorRegla('Solo quien tiene la tarea puede marcarla como hecha.')
  if (t.estado === 'propuesta') throw new ErrorRegla('Primero ponele fecha a la tarea.')
  if (t.estado !== 'en_curso') throw new ErrorRegla('Esta tarea ya está cerrada.')
  return {
    ...t,
    estado: 'hecha',
    hechaEl: ahora.slice(0, 10),
    historial: [...t.historial, { cuando: ahora, por: quien, que: 'La marcó como hecha' }],
  }
}

export function reabrirTarea(t: Tarea, quien: string, ahora: string): Tarea {
  if (quien !== t.responsableId) throw new ErrorRegla('Solo quien tiene la tarea puede reabrirla.')
  if (t.estado !== 'hecha') throw new ErrorRegla('Solo se reabre una tarea hecha.')
  return {
    ...t,
    estado: 'en_curso',
    hechaEl: null,
    historial: [...t.historial, { cuando: ahora, por: quien, que: 'La reabrió' }],
  }
}

/** Cambiar la fecha de una tarea que todavía no venció. Lo hace su responsable. */
export function reprogramarAntes(t: Tarea, quien: string, fecha: string, hoy: string, ahora: string): Tarea {
  if (quien !== t.responsableId) throw new ErrorRegla('La fecha la cambia quien tiene la tarea.')
  if (t.estado !== 'en_curso') throw new ErrorRegla('Esta tarea no está en curso.')
  if (esVencida(t, hoy)) throw new ErrorRegla('Está vencida: se resuelve en la reunión semanal.')
  if (!fecha) throw new ErrorRegla('Elegí una fecha.')
  return {
    ...t,
    fechaCompromiso: fecha,
    historial: [...t.historial, { cuando: ahora, por: quien, que: `Pasó la fecha al ${fechaCorta(fecha)}` }],
  }
}

export interface Resolucion {
  tipo: 'reprogramar' | 'reasignar' | 'descartar'
  reunionId: string
  por: string
  fecha?: string
  responsableId?: string
}

/**
 * Regla 2: una tarea vencida no se borra ni se reprograma por fuera de la
 * reunión. Vale para los cinco, incluido el administrador.
 */
export function resolverVencida(t: Tarea, r: Resolucion, hoy: string, ahora: string, reunion?: Reunion): Tarea {
  if (!r.reunionId) throw new ErrorRegla('Las tareas vencidas se resuelven dentro de la reunión semanal.')
  if (reunion?.cerrada) throw new ErrorRegla('Esa reunión ya está cerrada.')
  if (!esVencida(t, hoy)) throw new ErrorRegla('Esta tarea no está vencida.')
  const mov = (que: string) => [...t.historial, { cuando: ahora, por: r.por, que, reunionId: r.reunionId }]
  if (r.tipo === 'descartar') {
    return { ...t, estado: 'descartada', historial: mov('Se descartó en reunión') }
  }
  if (r.tipo === 'reprogramar') {
    if (!r.fecha || r.fecha < hoy) throw new ErrorRegla('La nueva fecha tiene que ser de hoy en adelante.')
    return { ...t, fechaCompromiso: r.fecha, historial: mov(`Se reprogramó en reunión para el ${fechaCorta(r.fecha)}`) }
  }
  if (!r.responsableId || r.responsableId === t.responsableId) {
    throw new ErrorRegla('Elegí a otro socio para pasarle la tarea.')
  }
  if (!r.fecha || r.fecha < hoy) throw new ErrorRegla('Al pasarla a otro socio, acuerden la nueva fecha.')
  return {
    ...t,
    responsableId: r.responsableId,
    fechaCompromiso: r.fecha,
    historial: mov(`Se pasó a otro socio en reunión, para el ${fechaCorta(r.fecha)}`),
  }
}

// ---------- noches ----------

export function nocheVacia(dia: string): Noche {
  return {
    id: `n_${dia}`,
    dia,
    titulo: '',
    formato: null,
    estado: 'idea',
    line: [],
    horarios: '',
    ingreso: null,
    precios: '',
    pressKit: '',
    sponsors: '',
    acuerdo: '',
    notas: '',
    asistencia: null,
    ventaBarra: null,
    ventaEntradas: null,
    costoArtista: null,
  }
}

/** Viernes y sábados de las próximas semanas que todavía no existen. */
export function generarNoches(desde: string, semanas: number, existentes: Noche[]): Noche[] {
  const hay = new Set(existentes.map((n) => n.dia))
  const nuevas: Noche[] = []
  for (let i = 0; i < semanas * 7; i++) {
    const dia = sumarDias(desde, i)
    const ds = diaSemana(dia)
    if ((ds === 5 || ds === 6) && !hay.has(dia)) nuevas.push(nocheVacia(dia))
  }
  return nuevas
}

function precioNoHaceFalta(n: Noche): boolean {
  return n.ingreso === 'libre'
}

/** Datos que le faltan a la ficha para estar completa. */
export function datosFaltantes(n: Noche): string[] {
  const f: string[] = []
  if (!n.formato) f.push('formato')
  if (n.line.filter((a) => a.nombre.trim()).length === 0) f.push('line')
  if (!n.horarios.trim()) f.push('horarios')
  if (!n.ingreso) f.push('sistema de ingreso')
  if (!n.precios.trim() && !precioNoHaceFalta(n)) f.push('precios')
  if (!n.pressKit.trim()) f.push('press kit')
  return f
}

export function fichaCompleta(n: Noche): boolean {
  return datosFaltantes(n).length === 0
}

export function tieneProgramar(n: Noche): boolean {
  return !!n.formato || n.line.some((a) => a.nombre.trim()) || !!n.titulo.trim()
}

export type SituacionNoche = 'lista' | 'faltan' | 'sin_programa' | 'realizada' | 'cancelada'

export function tareasDeNoche(n: Noche, tareas: Tarea[]): Tarea[] {
  return tareas.filter((t) => t.nocheId === n.id)
}

export function situacionNoche(n: Noche, tareas: Tarea[], hoy: string): SituacionNoche {
  if (n.estado === 'cancelada') return 'cancelada'
  if (n.estado === 'realizada' || n.dia < hoy) return 'realizada'
  if (!tieneProgramar(n)) return 'sin_programa'
  const vencidos = tareasDeNoche(n, tareas).some((t) => esVencida(t, hoy))
  return fichaCompleta(n) && !vencidos ? 'lista' : 'faltan'
}

/** Lista legible de lo que le falta a una noche: datos y pasos vencidos. */
export function faltantes(n: Noche, tareas: Tarea[], hoy: string): string[] {
  const vencidos = tareasDeNoche(n, tareas).filter((t) => esVencida(t, hoy))
  const f = datosFaltantes(n)
  if (vencidos.length) f.push(vencidos.length === 1 ? '1 paso vencido' : `${vencidos.length} pasos vencidos`)
  return f
}

function aplica(p: PasoPlantilla, n: Noche): boolean {
  return p.activo !== false && (p.formatos.length === 0 || (!!n.formato && p.formatos.includes(n.formato)))
}

function plazoPaso(noche: string, dias: number, hoy: string): string {
  const ideal = sumarDias(noche, dias)
  return dias < 0 && ideal < hoy && noche >= hoy ? hoy : ideal
}

/**
 * Pasos de checklist de una noche. Nacen en curso, con el responsable y el
 * plazo de la plantilla (excepción acordada a la regla 1). No duplica los que
 * ya existen.
 */
export function generarChecklist(n: Noche, plantilla: PasoPlantilla[], existentes: Tarea[], ahora: string): Tarea[] {
  const ya = new Set(tareasDeNoche(n, existentes).map((t) => t.paso))
  const hoy = ahora.slice(0, 10)
  // Si la fecha se carga con poca anticipación, un paso previo no nace vencido: vence hoy.
  return plantilla
    .filter((p) => aplica(p, n) && !ya.has(p.clave))
    .map((p) => ({
      id: nuevoId('t'),
      titulo: p.titulo,
      responsableId: p.responsableId,
      creadorId: p.responsableId,
      area: p.area,
      fechaCompromiso: plazoPaso(n.dia, p.dias, hoy),
      estado: 'en_curso' as const,
      hechaEl: null,
      nocheId: n.id,
      paso: p.clave,
      origen: 'checklist' as const,
      creadaEl: ahora,
      historial: [{ cuando: ahora, por: p.responsableId, que: 'Paso del checklist de la fecha' }],
    }))
}

/** Si la noche cambia de día, los plazos de los pasos pendientes se recalculan. */
export function moverNoche(
  n: Noche,
  nuevoDia: string,
  tareas: Tarea[],
  plantilla: PasoPlantilla[],
  ahora: string,
  por: string,
): { noche: Noche; tareas: Tarea[] } {
  const dias = new Map(plantilla.map((p) => [p.clave, p.dias]))
  const cambiadas: Tarea[] = []
  for (const t of tareasDeNoche(n, tareas)) {
    if (t.estado !== 'en_curso' || !t.paso || !dias.has(t.paso)) continue
    cambiadas.push({
      ...t,
      fechaCompromiso: sumarDias(nuevoDia, dias.get(t.paso)!),
      historial: [...t.historial, { cuando: ahora, por, que: `La fecha pasó al ${fechaCorta(nuevoDia)}: plazo recalculado` }],
    })
  }
  return { noche: { ...n, dia: nuevoDia }, tareas: cambiadas }
}

/** Si la noche se cancela, sus pasos pendientes se descartan solos. */
export function cancelarNoche(n: Noche, tareas: Tarea[], ahora: string, por: string): { noche: Noche; tareas: Tarea[] } {
  const cambiadas = tareasDeNoche(n, tareas)
    .filter((t) => estaAbierta(t))
    .map((t) => ({
      ...t,
      estado: 'descartada' as const,
      historial: [...t.historial, { cuando: ahora, por, que: 'La fecha se canceló' }],
    }))
  return { noche: { ...n, estado: 'cancelada' }, tareas: cambiadas }
}

/**
 * Todo lo que cambia al guardar la ficha de una noche: si cambió de día se mueve
 * con sus pasos, y si ya tiene formato se generan los pasos que falten.
 */
export function cambiosAlGuardarNoche(n: Noche, datos: Datos, quien: string, hoy: string, ahora: string): { noches: Noche[]; tareas: Tarea[]; adjuntos: Adjunto[] } {
  const original = datos.noches.find((x) => x.id === n.id)
  let noche = n
  let tareas: Tarea[] = []
  let extra: Noche[] = []
  let adjuntos: Adjunto[] = []
  if (original && original.dia !== n.dia) {
    const destino = datos.noches.find((x) => x.dia === n.dia) ?? nocheVacia(n.dia)
    if (tieneProgramar(destino)) throw new ErrorRegla('Ese día ya tiene otra fecha cargada.')
    const movida = moverNoche({ ...n, dia: original.dia }, n.dia, datos.tareas, datos.plantilla, ahora, quien)
    const recalculadas = new Map(movida.tareas.map((t) => [t.id, t]))
    noche = { ...n, id: destino.id }
    tareas = tareasDeNoche(original, datos.tareas).map((t) => ({ ...(recalculadas.get(t.id) ?? t), nocheId: destino.id }))
    extra = [nocheVacia(original.dia)]
    adjuntos = datos.adjuntos.filter((a) => a.destino === 'noche' && a.destinoId === original.id).map((a) => ({ ...a, destinoId: destino.id }))
  }
  const activa = noche.estado !== 'cancelada' && noche.estado !== 'realizada' && noche.dia >= hoy
  const resto = datos.tareas.filter((t) => !tareas.some((x) => x.id === t.id))
  const nuevos = activa && noche.formato ? generarChecklist(noche, datos.plantilla, [...resto, ...tareas], ahora) : []
  return { noches: [noche, ...extra], tareas: [...tareas, ...nuevos], adjuntos }
}

// ---------- fotos y archivos ----------

export const adjuntosDe = (datos: Datos, destino: DestinoAdjunto, id: string): Adjunto[] =>
  datos.adjuntos.filter((a) => !a.quitado && a.destino === destino && a.destinoId === id).sort((a, b) => (a.creadoEl < b.creadoEl ? -1 : 1))

/** El primer archivo de un pago es su comprobante; los demás se suman al lado. */
export function adjuntar(archivo: ArchivoSubido, destino: DestinoAdjunto, destinoId: string, datos: Datos, quien: string, ahora: string): { pagos?: Pago[]; adjuntos?: Adjunto[] } {
  const existe = { noche: datos.noches, tarea: datos.tareas, decision: datos.decisiones, pago: datos.pagos }[destino].some((x) => x.id === destinoId)
  if (!existe) throw new ErrorRegla('No encuentro a qué adjuntarle el archivo.')
  const pago = destino === 'pago' ? datos.pagos.find((p) => p.id === destinoId) : undefined
  if (pago?.comprobante === archivo.ruta || adjuntosDe(datos, destino, destinoId).some((a) => a.ruta === archivo.ruta)) throw new ErrorRegla('Ese archivo ya estaba adjunto ahí.')
  if (pago && !pago.comprobante) return { pagos: [{ ...pago, comprobante: archivo.ruta, comprobanteNombre: archivo.nombre }] }
  return { adjuntos: [{ ...archivo, id: nuevoId('a'), destino, destinoId, socioId: quien, creadoEl: ahora, quitado: false }] }
}

export function quitarAdjunto(a: Adjunto, quien: string): Adjunto {
  if (a.socioId !== quien) throw new ErrorRegla('Lo quita quien lo sumó.')
  return { ...a, quitado: true }
}

export function nombreNoche(n: Noche): string {
  if (n.titulo.trim()) return n.titulo.trim()
  const line = n.line.map((a) => a.nombre.trim()).filter(Boolean)
  if (line.length) return line.join(' · ')
  return 'Sin programa'
}

// ---------- semana e inicio ----------

export interface ResumenSocio {
  socio: Socio
  /** Tareas con compromiso en la semana, o vencidas de antes que siguen abiertas. */
  total: number
  hechas: number
  vencidas: number
  propuestas: number
  pendientes: Tarea[]
}

export function resumenSemana(datos: Datos, hoy: string): ResumenSocio[] {
  const lunes = lunesDe(hoy)
  const domingo = sumarDias(lunes, 6)
  return datos.socios.map((socio) => {
    const mias = datos.tareas.filter((t) => t.responsableId === socio.id)
    const deLaSemana = mias.filter(
      (t) =>
        (t.estado === 'en_curso' && !!t.fechaCompromiso && t.fechaCompromiso <= domingo) ||
        (t.estado === 'hecha' && !!t.hechaEl && t.hechaEl >= lunes && t.hechaEl <= domingo),
    )
    return {
      socio,
      total: deLaSemana.length,
      hechas: deLaSemana.filter((t) => t.estado === 'hecha').length,
      vencidas: mias.filter((t) => esVencida(t, hoy)).length,
      propuestas: mias.filter((t) => t.estado === 'propuesta').length,
      pendientes: deLaSemana.filter((t) => t.estado === 'en_curso').sort(porFecha),
    }
  })
}

export function porFecha(a: Tarea, b: Tarea): number {
  const fa = a.fechaCompromiso ?? '9999-12-31'
  const fb = b.fechaCompromiso ?? '9999-12-31'
  return fa < fb ? -1 : fa > fb ? 1 : a.titulo.localeCompare(b.titulo)
}

export function proximasNoches(datos: Datos, hoy: string, dias: number): Noche[] {
  const hasta = sumarDias(hoy, dias)
  return datos.noches
    .filter((n) => n.dia >= hoy && n.dia <= hasta && n.estado !== 'cancelada')
    .sort((a, b) => (a.dia < b.dia ? -1 : 1))
}

// ---------- reunión ----------

export function reunionAbierta(datos: Datos): Reunion | null {
  return datos.reuniones.filter((r) => !r.cerrada).sort((a, b) => (a.dia < b.dia ? 1 : -1))[0] ?? null
}

export function ultimaCerrada(datos: Datos): Reunion | null {
  return datos.reuniones.filter((r) => r.cerrada).sort((a, b) => (a.dia < b.dia ? 1 : -1))[0] ?? null
}

export interface Repaso {
  desde: string
  porSocio: { socio: Socio; cumplidas: Tarea[]; vencidas: Tarea[]; propuestas: Tarea[] }[]
  noches: { noche: Noche; situacion: SituacionNoche; faltan: string[] }[]
  fueraDeReunion: Decision[]
}

/** Lo que la reunión tiene que mirar: qué se cumplió, qué no, y qué fechas vienen. */
export function repasoReunion(datos: Datos, hoy: string): Repaso {
  const anterior = ultimaCerrada(datos)
  const desde = anterior ? anterior.dia : sumarDias(hoy, -7)
  return {
    desde,
    porSocio: datos.socios.map((socio) => {
      const mias = datos.tareas.filter((t) => t.responsableId === socio.id)
      return {
        socio,
        cumplidas: mias.filter((t) => t.estado === 'hecha' && !!t.hechaEl && t.hechaEl >= desde),
        vencidas: mias.filter((t) => esVencida(t, hoy)).sort(porFecha),
        propuestas: mias.filter((t) => t.estado === 'propuesta'),
      }
    }),
    noches: proximasNoches(datos, hoy, 21).map((noche) => ({
      noche,
      situacion: situacionNoche(noche, datos.tareas, hoy),
      faltan: faltantes(noche, datos.tareas, hoy),
    })),
    // Solo decisiones (los avisos son información, no algo para definir) y solo lo
    // de la última semana: lo más viejo ya se resolvió o quedó atrás.
    fueraDeReunion: datos.decisiones
      .filter((d) => !d.reunionId && d.tipo !== 'aviso' && d.dia >= desde && d.dia >= sumarDias(hoy, -7))
      .sort((x, y) => (x.dia < y.dia ? 1 : -1)),
  }
}

export function abrirReunion(datos: Datos, hoy: string): Reunion {
  if (reunionAbierta(datos)) throw new ErrorRegla('Ya hay una reunión abierta.')
  return { id: nuevoId('r'), dia: hoy, asistentes: [], cerrada: false, cerradaEl: null, notas: '' }
}

/** Días que un tema hablado en los grupos se muestra solo, sin que nadie lo haya pasado de una reunión a otra. */
const DIAS_TEMA_FRESCO = 3

export interface TemasReunion {
  /** Para definir hoy: lo fresco de esta reunión y lo que viene sin tratar de las anteriores. */
  pendientes: Decision[]
  /** Lo que ya se habló en esta reunión. */
  tratados: Decision[]
}

/** Los temas a definir de una reunión abierta. Lo que no se trata no se pierde: pasa a la siguiente. */
export function temasDeReunion(datos: Datos, r: Reunion, hoy: string): TemasReunion {
  const temas = datos.decisiones.filter((d) => d.tipo === 'aviso')
  const orden = (x: Decision, y: Decision) => (x.dia < y.dia ? 1 : x.dia > y.dia ? -1 : 0)
  return {
    pendientes: temas
      .filter((d) => d.estadoTema === 'pasa' || (d.reunionId === r.id && d.estadoTema !== 'tratado' && d.dia >= sumarDias(hoy, -DIAS_TEMA_FRESCO)))
      .sort(orden),
    tratados: temas.filter((d) => d.reunionId === r.id && d.estadoTema === 'tratado').sort(orden),
  }
}

/** Marca un tema como tratado en la reunión abierta, o lo devuelve a pendiente. */
export function marcarTema(d: Decision, r: Reunion, tratado: boolean): Decision {
  if (d.tipo !== 'aviso') throw new ErrorRegla('Eso ya es una decisión tomada.')
  if (r.cerrada) throw new ErrorRegla('Esa reunión ya está cerrada.')
  return tratado ? { ...d, reunionId: r.id, estadoTema: 'tratado' } : { ...d, reunionId: null, estadoTema: 'pasa' }
}

/**
 * El acta la cierra el administrador. Lo que no se trató no se cierra ni se borra:
 * los temas sin tratar y las tareas vencidas sin resolver pasan a la reunión siguiente,
 * y el acta deja anotado cuáles fueron.
 */
export function cerrarReunion(r: Reunion, quien: Socio, datos: Datos, hoy: string, ahora: string): { reunion: Reunion; decisiones: Decision[] } {
  if (r.cerrada) throw new ErrorRegla('Esta reunión ya está cerrada.')
  if (!quien.esAdmin) throw new ErrorRegla('El acta la cierra el administrador.')
  if (r.asistentes.length === 0) throw new ErrorRegla('Marcá quiénes estuvieron en la reunión.')
  const pasan = temasDeReunion(datos, r, hoy).pendientes.map((d): Decision => ({ ...d, reunionId: null, estadoTema: 'pasa' }))
  const vencidas = datos.tareas.filter((t) => esVencida(t, hoy)).sort(porFecha)
  return {
    reunion: { ...r, cerrada: true, cerradaEl: ahora, pasaron: { temas: pasan.map((d) => d.id), tareas: vencidas.map((t) => t.id) } },
    decisiones: pasan,
  }
}

export interface Acta {
  reunion: Reunion
  decisiones: Decision[]
  tratados: Decision[]
  temasQuePasaron: Decision[]
  tareasQuePasaron: Tarea[]
}

/** Todo lo que dejó una reunión cerrada, para consultarlo después. */
export function actaDe(datos: Datos, r: Reunion): Acta {
  const suyas = datos.decisiones.filter((d) => d.reunionId === r.id)
  const porId = <T extends { id: string }>(lista: T[], ids: string[] = []) => ids.map((id) => lista.find((x) => x.id === id)).filter((x): x is T => !!x)
  return {
    reunion: r,
    decisiones: suyas.filter((d) => d.tipo !== 'aviso'),
    tratados: suyas.filter((d) => d.tipo === 'aviso' && d.estadoTema === 'tratado'),
    temasQuePasaron: porId(datos.decisiones, r.pasaron?.temas),
    tareasQuePasaron: porId(datos.tareas, r.pasaron?.tareas),
  }
}

/** Las actas cerradas por año y por mes, de la más nueva a la más vieja. */
export function actasPorMes(datos: Datos): { anio: string; meses: { mes: string; actas: Reunion[] }[] }[] {
  const cerradas = datos.reuniones.filter((r) => r.cerrada).sort((a, b) => (a.dia < b.dia ? 1 : a.dia > b.dia ? -1 : 0))
  const anios: { anio: string; meses: { mes: string; actas: Reunion[] }[] }[] = []
  for (const r of cerradas) {
    const anio = r.dia.slice(0, 4)
    const mes = r.dia.slice(0, 7)
    let a = anios.find((x) => x.anio === anio)
    if (!a) anios.push((a = { anio, meses: [] }))
    let m = a.meses.find((x) => x.mes === mes)
    if (!m) a.meses.push((m = { mes, actas: [] }))
    m.actas.push(r)
  }
  return anios
}

export function crearDecision(
  p: { texto: string; reunion: Reunion | null; responsableId?: string | null; creadaPor: string; tipo?: Decision['tipo'] },
  hoy: string,
): Decision {
  const texto = p.texto.trim()
  if (!texto) throw new ErrorRegla('Escribí qué se decidió.')
  if (p.reunion?.cerrada) throw new ErrorRegla('Esa reunión ya está cerrada. Anotalo en la próxima.')
  return {
    id: nuevoId('d'),
    reunionId: p.reunion?.id ?? null,
    texto,
    responsableId: p.responsableId ?? null,
    dia: hoy,
    creadaPor: p.creadaPor,
    tipo: p.tipo ?? 'decision',
  }
}

// ---------- propuestas del asistente oyente ----------

export interface Cambios {
  tareas?: Tarea[]
  noches?: Noche[]
  decisiones?: Decision[]
  pagos?: Pago[]
  plantilla?: PasoPlantilla[]
  propuestas: Propuesta[]
}

export function propuestasPendientes(datos: Datos): Propuesta[] {
  return datos.propuestas.filter((p) => p.estado === 'pendiente').sort((a, b) => (a.dichoEl < b.dichoEl ? 1 : -1))
}

/** "Fulano (@fulano), Mengano" → el line con el Instagram de cada uno, si viene. */
export function lineDeTexto(valor: string): Artista[] {
  return valor
    .split(/\s*[,·]\s*|\s+y\s+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => {
      const m = x.match(/^(.*?)\s*\(\s*@?([\w.]+)\s*\)$/)
      return m && m[1].trim() ? { nombre: m[1].trim(), instagram: `@${m[2]}` } : { nombre: x, instagram: '' }
    })
}

const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** Movimientos ya cargados con el mismo monto y sentido, con hasta tres días de diferencia. */
function pagosParecidos(p: Propuesta, datos: Datos): Pago[] {
  const d = p.datos
  const monto = Math.round(d.monto ?? 0)
  const tipo = d.movimiento === 'ingreso' ? 'ingreso' : 'egreso'
  const dia = Date.parse(d.fecha && /^\d{4}-\d{2}-\d{2}$/.test(d.fecha) ? d.fecha : p.dichoEl.slice(0, 10))
  return datos.pagos.filter((g) => g.monto === monto && g.tipo === tipo && Math.abs(Date.parse(g.dia) - dia) <= 3 * 86400000)
}

/** El mismo movimiento ya figura: mismo monto, sentido, fecha cercana y la misma persona o proveedor. */
function pagoYaCargado(p: Propuesta, datos: Datos): boolean {
  const quien = sinTildes(p.datos.aQuien ?? '')
  return pagosParecidos(p, datos).some((g) => sinTildes(g.aQuien) === quien)
}

const pagoCompleto = (p: Propuesta) => (p.datos.monto ?? 0) > 0 && !!p.datos.aQuien?.trim()

/**
 * Si una propuesta entra al panel sin que nadie la confirme. Entra casi todo, también lo dudoso:
 * queda marcado "sin verificar" y cualquier socio lo corrige hablando con Yamandú.
 * La plata nunca espera: entra o se descarta sola.
 */
export function entraSola(p: Propuesta, datos: Datos): boolean {
  if (p.estado !== 'pendiente') return false
  // Cambiar quién se ocupa de un paso lo acepta esa persona; dar por hecha una tarea, quien la tiene.
  if (p.tipo === 'responsable' || p.tipo === 'tarea_cumplida') return false
  if (p.tipo === 'pago') return (p.datos.unidad || 'yamandu') === 'yamandu' && pagoCompleto(p) && !pagoYaCargado(p, datos)
  return true
}

/** Plata que no va al historial: es de otra unidad, ya está cargada o le falta el monto o el nombre. Se descarta sola. */
export function sobraSola(p: Propuesta, datos: Datos): boolean {
  return p.estado === 'pendiente' && p.tipo === 'pago' && !entraSola(p, datos)
}

/** Si hay otro movimiento del mismo monto cerca pero con otro nombre, entra igual y queda marcado. */
export function conAvisoDeParecido(p: Propuesta, datos: Datos): Propuesta {
  if (p.tipo !== 'pago' || !pagosParecidos(p, datos).length) return p
  const aviso = 'Hay otro movimiento del mismo monto cerca de esa fecha: puede estar repetido.'
  return { ...p, confianza: 'a_confirmar', duda: p.duda ? `${p.duda} ${aviso}` : aviso }
}

/** Las que pueden entrar solas, de la más vieja a la más nueva. */
export function propuestasAutomaticas(datos: Datos): Propuesta[] {
  return datos.propuestas.filter((p) => entraSola(p, datos) || sobraSola(p, datos)).sort((a, b) => (a.dichoEl < b.dichoEl ? -1 : 1))
}

function cerrar(p: Propuesta, estado: Propuesta['estado'], quien: string, ahora: string): Propuesta {
  if (p.estado !== 'pendiente') throw new ErrorRegla('Esta propuesta ya fue resuelta.')
  return { ...p, estado, resueltaPor: quien, resueltaEl: ahora }
}

export function descartarPropuesta(p: Propuesta, quien: string, ahora: string): Cambios {
  return { propuestas: [cerrar(p, 'descartada', quien, ahora)] }
}

/**
 * Nada de lo que escucha el asistente entra al panel sin que un socio lo
 * confirme. Al confirmar se aplican las mismas reglas que si lo cargara a mano.
 */
export function confirmarPropuesta(p: Propuesta, datos: Datos, yo: Socio, hoy: string, ahora: string): Cambios {
  const cerrada = cerrar(p, 'confirmada', yo.id, ahora)
  const d = p.datos
  const esSocio = (id: string | null | undefined): id is string => !!id && datos.socios.some((s) => s.id === id)
  const autor = esSocio(p.dijo) ? p.dijo : yo.id

  if (p.tipo === 'responsable') {
    const paso = datos.plantilla.find((x) => x.clave === d.pasoClave)
    const nuevo = datos.socios.find((s) => s.id === d.responsableId)
    if (!paso || !nuevo) throw new ErrorRegla('Ese paso ya no existe. Descartá esta propuesta.')
    if (nuevo.id !== yo.id) throw new ErrorRegla(`Esto lo tiene que aceptar ${nuevo.nombre}: pasa a estar a su cargo.`)
    return { propuestas: [cerrada], ...aplicarResponsablePaso(paso, nuevo, datos, yo.id, hoy, ahora) }
  }

  if (p.tipo === 'tarea_nueva') {
    if (!esSocio(d.responsableId)) throw new ErrorRegla('Falta saber de quién es la tarea. Cargala a mano y descartá esta propuesta.')
    const socio = datos.socios.find((s) => s.id === d.responsableId)!
    // Si no la pidió un socio, la tarea es de Yamandú: no se le adjudica a quien tenía el panel abierto.
    const deYamandu = !esSocio(p.dijo)
    const creada = crearTarea(
      { titulo: d.titulo || p.resumen, responsableId: socio.id, creadorId: autor, area: socio.area, fechaCompromiso: d.fecha, origen: deYamandu ? 'yamandu' : 'oyente' },
      ahora,
    )
    const tarea = deYamandu ? { ...creada, historial: creada.historial.map((m, i) => (i === 0 ? { ...m, por: 'yamandu' } : m)) } : creada
    return { propuestas: [cerrada], tareas: [tarea] }
  }

  if (p.tipo === 'tarea_cumplida') {
    const tarea = datos.tareas.find((t) => t.id === d.tareaId)
    if (!tarea) throw new ErrorRegla('No encontramos la tarea a la que se refiere. Marcala a mano y descartá esta propuesta.')
    if (tarea.estado === 'hecha') return { propuestas: [cerrada] }
    // Solo quien tiene la tarea puede darla por hecha, aunque lo proponga el asistente.
    // Vale también si está vencida: a la reunión van las que no se hicieron.
    return { propuestas: [cerrada], tareas: [marcarHecha(tarea, yo.id, ahora)] }
  }

  if (p.tipo === 'dato_fecha') {
    if (!d.nocheDia || !/^\d{4}-\d{2}-\d{2}$/.test(d.nocheDia)) throw new ErrorRegla('Falta saber de qué fecha habla. Cargalo a mano en la ficha.')
    if (!d.campo || !CAMPOS_FECHA.includes(d.campo)) throw new ErrorRegla('No sabemos qué dato de la fecha cambiar. Cargalo a mano en la ficha.')
    const valor = (d.valor ?? '').trim()
    if (!valor) throw new ErrorRegla('La propuesta no trae el dato. Cargalo a mano en la ficha.')
    const noche = datos.noches.find((n) => n.dia === d.nocheDia) ?? nocheVacia(d.nocheDia)
    let nueva: Noche
    if (d.campo === 'line') {
      nueva = { ...noche, line: lineDeTexto(valor) }
    } else if (d.campo === 'formato') {
      nueva = { ...noche, formato: valor as Formato }
    } else if (d.campo === 'ingreso') {
      nueva = { ...noche, ingreso: valor as Ingreso }
    } else if (d.campo === 'costoArtista' || d.campo === 'asistencia') {
      const numero = Math.round(Number(valor.replace(/[^\d]/g, '')))
      if (!(numero > 0)) throw new ErrorRegla('El dato tiene que ser un número.')
      nueva = { ...noche, [d.campo]: numero }
    } else if (d.campo === 'notas') {
      nueva = { ...noche, notas: noche.notas ? `${noche.notas}\n${valor}` : valor }
    } else {
      nueva = { ...noche, [d.campo]: valor }
    }
    return { propuestas: [cerrada], noches: [nueva] }
  }

  if (p.tipo === 'decision' || p.tipo === 'aviso') {
    const decision = crearDecision(
      { texto: d.texto || p.resumen, reunion: reunionAbierta(datos), responsableId: esSocio(d.responsableId) ? d.responsableId : null, creadaPor: autor, tipo: p.tipo },
      hoy,
    )
    return { propuestas: [cerrada], decisiones: [decision] }
  }

  // pago
  if (!d.monto || d.monto <= 0) throw new ErrorRegla('Falta el monto del pago. Cargalo a mano y descartá esta propuesta.')
  if (!d.aQuien?.trim()) throw new ErrorRegla('Falta saber a quién se le pagó o de dónde entró. Cargalo a mano y descartá esta propuesta.')
  const pendiente = d.estadoPago === 'pendiente'
  const fecha = d.fecha && /^\d{4}-\d{2}-\d{2}$/.test(d.fecha) ? d.fecha : p.dichoEl.slice(0, 10) || hoy
  const pago: Pago = {
    id: nuevoId('g'),
    dia: !pendiente && fecha > hoy ? hoy : fecha,
    aQuien: d.aQuien.trim(),
    monto: Math.round(d.monto),
    medio: d.medio ?? '',
    pagoSocioId: !pendiente && d.movimiento !== 'ingreso' && esSocio(p.dijo) ? p.dijo : null,
    unidad: d.unidad || 'yamandu',
    nota: p.resumen,
    propuestaId: p.id,
    creadoPor: yo.id,
    tipo: d.movimiento === 'ingreso' ? 'ingreso' : 'egreso',
    estado: pendiente ? 'pendiente' : 'hecho',
    vence: pendiente ? (d.vence && /^\d{4}-\d{2}-\d{2}$/.test(d.vence) ? d.vence : null) : null,
    comprobante: d.comprobante ?? null,
    comprobanteNombre: d.comprobanteNombre ?? null,
  }
  return { propuestas: [cerrada], pagos: [pago] }
}

// ---------- quién se ocupa de cada paso ----------

/** Cambia el responsable de un paso y le pasa sus tareas abiertas que todavía no vencieron. */
function aplicarResponsablePaso(paso: PasoPlantilla, nuevo: Socio, datos: Datos, quien: string, hoy: string, ahora: string) {
  const antes = datos.socios.find((s) => s.id === paso.responsableId)?.nombre ?? paso.responsableId
  const tareas = datos.tareas
    .filter((t) => t.paso === paso.clave && t.responsableId === paso.responsableId && estaAbierta(t) && !esVencida(t, hoy))
    .map((t) => ({
      ...t,
      responsableId: nuevo.id,
      area: nuevo.area,
      historial: [...t.historial, { cuando: ahora, por: quien, que: `Pasó de ${antes} a ${nuevo.nombre}: cambió quién se ocupa de este paso.` }],
    }))
  // La plantilla se identifica por su clave; el id es para que el panel la ubique.
  const fila = { ...paso, id: paso.clave, responsableId: nuevo.id, area: nuevo.area } as PasoPlantilla
  return { plantilla: [fila], tareas }
}

/**
 * Tomar un paso es inmediato. Pasárselo a otro queda pendiente hasta que
 * esa persona lo acepte: nadie se saca algo de encima sin que el otro se entere.
 */
export function cambiarResponsablePaso(clave: string, nuevoId: string, motivo: string, datos: Datos, yo: Socio, hoy: string, ahora: string): Cambios & { aplicado: boolean } {
  const paso = pasoActivo(clave, datos)
  const nuevo = datos.socios.find((s) => s.id === nuevoId)
  if (!nuevo) throw new ErrorRegla('No existe ese socio.')
  if (paso.responsableId === nuevo.id) throw new ErrorRegla(`"${paso.titulo}" ya está a cargo de ${nuevo.nombre}.`)
  if (nuevo.id === yo.id) return { propuestas: [], aplicado: true, ...aplicarResponsablePaso(paso, nuevo, datos, yo.id, hoy, ahora) }
  if (datos.propuestas.some((p) => p.estado === 'pendiente' && p.tipo === 'responsable' && p.datos.pasoClave === clave))
    throw new ErrorRegla('Ya hay un cambio de responsable pendiente para ese paso.')
  const antes = datos.socios.find((s) => s.id === paso.responsableId)?.nombre ?? paso.responsableId
  const propuesta: Propuesta = {
    id: nuevoId_('p'),
    tipo: 'responsable',
    resumen: `"${paso.titulo}" pasa de ${antes} a ${nuevo.nombre}`,
    cita: motivo.trim(),
    dijo: yo.id,
    dichoEl: ahora,
    confianza: 'alta',
    duda: '',
    datos: { pasoClave: clave, responsableId: nuevo.id },
    estado: 'pendiente',
    resueltaPor: null,
    resueltaEl: null,
    creadaEl: ahora,
  }
  return { propuestas: [propuesta], aplicado: false }
}
const nuevoId_ = nuevoId

function pasoActivo(clave: string, datos: Datos): PasoPlantilla {
  const paso = datos.plantilla.find((x) => x.clave === clave && x.activo !== false)
  if (!paso) throw new ErrorRegla('No existe ese paso en la preparación de las fechas.')
  return paso
}

function validarDias(dias: number) {
  if (!Number.isInteger(dias) || dias < -90 || dias > 30) throw new ErrorRegla('El plazo va de 90 días antes a 30 días después de la fecha.')
}

/** Un paso nuevo nace a cargo de quien lo pide; para pasárselo a otro, ese otro lo tiene que aceptar. */
export function agregarPaso(p: { titulo: string; dias: number; formatos: Formato[] }, datos: Datos, yo: Socio, hoy: string, ahora: string) {
  const titulo = p.titulo.trim()
  if (!titulo) throw new ErrorRegla('El paso necesita un título.')
  validarDias(p.dias)
  if (datos.plantilla.some((x) => x.activo !== false && x.titulo.toLowerCase() === titulo.toLowerCase())) throw new ErrorRegla('Ya existe un paso con ese nombre.')
  const clave = nuevoId('paso')
  const paso = { id: clave, clave, titulo, responsableId: yo.id, area: yo.area, dias: p.dias, formatos: p.formatos, activo: true } as PasoPlantilla
  const tareas = datos.noches
    .filter((n) => n.dia >= hoy && n.formato && n.estado !== 'cancelada' && n.estado !== 'realizada')
    .flatMap((n) => generarChecklist(n, [paso], datos.tareas, ahora))
  return { paso, plantilla: [paso], tareas }
}

/** Renombrar, cambiar el plazo o quitar un paso: lo decide quien lo hace, o el administrador. */
export function cambiarPaso(clave: string, c: { titulo?: string; dias?: number; quitar?: boolean }, datos: Datos, yo: Socio, hoy: string, ahora: string) {
  const paso = pasoActivo(clave, datos)
  if (paso.responsableId !== yo.id && !yo.esAdmin) {
    const dueno = datos.socios.find((s) => s.id === paso.responsableId)?.nombre ?? 'otro socio'
    throw new ErrorRegla(`Ese paso lo hace ${dueno}: lo cambia ${dueno} o el administrador.`)
  }
  const titulo = c.titulo === undefined ? paso.titulo : c.titulo.trim()
  if (!titulo) throw new ErrorRegla('El paso necesita un título.')
  const dias = c.dias ?? paso.dias
  validarDias(dias)
  const nuevo = { ...paso, id: clave, titulo, dias, ...(c.quitar && { activo: false }) } as PasoPlantilla
  const que = c.quitar ? 'Se quitó este paso de la preparación' : c.dias !== undefined ? 'Cambió el plazo de este paso' : 'Cambió el nombre de este paso'
  // Lo vencido no se toca: se resuelve en la reunión.
  const tareas = datos.tareas.flatMap((t): Tarea[] => {
    const n = t.paso === clave && estaAbierta(t) && !esVencida(t, hoy) ? datos.noches.find((x) => x.id === t.nocheId) : undefined
    if (!n) return []
    const historial = [...t.historial, { cuando: ahora, por: yo.id, que }]
    if (c.quitar) return [{ ...t, estado: 'descartada', historial }]
    const fecha = c.dias !== undefined && t.estado === 'en_curso' ? plazoPaso(n.dia, dias, hoy) : t.fechaCompromiso
    // Un plazo nuevo nunca deja una tarea vencida de entrada.
    return [{ ...t, titulo, fechaCompromiso: fecha && fecha < hoy ? hoy : fecha, historial }]
  })
  return { paso: nuevo, plantilla: [nuevo], tareas }
}

// ---------- cambios a una tarea desde la charla ----------

function tareaMia(t: Tarea, quien: string, hoy: string) {
  if (!estaAbierta(t)) throw new ErrorRegla('Esa tarea ya está cerrada.')
  if (quien !== t.responsableId) throw new ErrorRegla('Esa tarea la cambia quien la tiene.')
  if (esVencida(t, hoy)) throw new ErrorRegla('Está vencida: si ya se hizo se puede marcar como hecha; si no, se resuelve en la reunión semanal.')
}

export function renombrarTarea(t: Tarea, quien: string, titulo: string, hoy: string, ahora: string): Tarea {
  tareaMia(t, quien, hoy)
  if (!titulo.trim()) throw new ErrorRegla('La tarea necesita un título.')
  return { ...t, titulo: titulo.trim(), historial: [...t.historial, { cuando: ahora, por: quien, que: `Le cambió el nombre. Antes: "${t.titulo}"` }] }
}

/** Pasa la tarea a otro socio. Vuelve a ser una propuesta: la fecha la pone quien la toma. */
export function pasarTarea(t: Tarea, quien: string, nuevo: Socio | undefined, hoy: string, ahora: string): Tarea {
  tareaMia(t, quien, hoy)
  if (!nuevo || nuevo.id === t.responsableId) throw new ErrorRegla('Elegí a otro socio para pasarle la tarea.')
  return {
    ...t,
    responsableId: nuevo.id,
    creadorId: quien,
    area: nuevo.area,
    estado: 'propuesta',
    fechaCompromiso: null,
    historial: [...t.historial, { cuando: ahora, por: quien, que: `Se la pasó a ${nuevo.nombre}` }],
  }
}

export function descartarTarea(t: Tarea, quien: string, hoy: string, ahora: string): Tarea {
  tareaMia(t, quien, hoy)
  return { ...t, estado: 'descartada', historial: [...t.historial, { cuando: ahora, por: quien, que: 'La descartó' }] }
}

// ---------- rutinas ----------

/** Con cuántos días de anticipación aparece la tarea de una rutina. */
const ANTICIPO_RUTINA = 7

export function crearRutina(p: { titulo: string; frecuencia: Rutina['frecuencia']; dia: number }, yo: Socio, ahora: string): Rutina {
  if (!p.titulo.trim()) throw new ErrorRegla('La rutina necesita un título.')
  const [min, max] = p.frecuencia === 'semanal' ? [0, 6] : [1, 28]
  if (!Number.isInteger(p.dia) || p.dia < min || p.dia > max)
    throw new ErrorRegla(p.frecuencia === 'semanal' ? 'Falta qué día de la semana se hace.' : 'Para una rutina mensual elegí un día del 1 al 28.')
  return { id: nuevoId('r'), titulo: p.titulo.trim(), responsableId: yo.id, frecuencia: p.frecuencia, dia: p.dia, activa: true, creadaEl: ahora }
}

const DIAS_LARGOS = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados']
export function cadaCuanto(r: Rutina): string {
  return r.frecuencia === 'semanal' ? `todos los ${DIAS_LARGOS[r.dia]}` : `el ${r.dia} de cada mes`
}

const deRutina = (r: Rutina, t: Tarea) => t.id.startsWith(`${r.id}_`)

/**
 * La próxima tarea de cada rutina. Hay una sola abierta por rutina: si la
 * anterior no se hizo, no se apilan. El id sale de la rutina y el día, así dos
 * socios que entran a la vez no la duplican.
 */
export function tareasDeRutinas(datos: Datos, hoy: string, ahora: string): Tarea[] {
  return datos.rutinas.filter((r) => r.activa).flatMap((r): Tarea[] => {
    const suyas = datos.tareas.filter((t) => deRutina(r, t))
    if (suyas.some(estaAbierta)) return []
    const hechas = new Set(suyas.map((t) => t.id))
    for (let i = 0; i <= ANTICIPO_RUTINA; i++) {
      const dia = sumarDias(hoy, i)
      const id = `${r.id}_${dia}`
      const toca = r.frecuencia === 'semanal' ? diaSemana(dia) === r.dia : Number(dia.slice(8)) === r.dia
      if (!toca || hechas.has(id)) continue
      return [{
        id,
        titulo: r.titulo,
        responsableId: r.responsableId,
        creadorId: r.responsableId,
        area: datos.socios.find((s) => s.id === r.responsableId)?.area ?? 'general',
        fechaCompromiso: dia,
        estado: 'en_curso',
        hechaEl: null,
        nocheId: null,
        paso: null,
        origen: 'rutina',
        creadaEl: ahora,
        historial: [{ cuando: ahora, por: r.responsableId, que: `Rutina: ${cadaCuanto(r)}` }],
      }]
    }
    return []
  })
}

export function quitarRutina(id: string, datos: Datos, yo: Socio, hoy: string, ahora: string): { rutinas: Rutina[]; tareas: Tarea[] } {
  const r = datos.rutinas.find((x) => x.id === id && x.activa)
  if (!r) throw new ErrorRegla('No existe esa rutina.')
  if (r.responsableId !== yo.id) throw new ErrorRegla('La rutina la quita quien la hace.')
  const tareas = datos.tareas
    .filter((t) => deRutina(r, t) && t.responsableId === yo.id && estaAbierta(t) && !esVencida(t, hoy))
    .map((t) => ({ ...t, estado: 'descartada' as const, historial: [...t.historial, { cuando: ahora, por: yo.id, que: 'Quitó la rutina' }] }))
  return { rutinas: [{ ...r, activa: false }], tareas }
}

// ---------- tablero de cada socio ----------

export const INICIO_DE_FABRICA: Bloque[] = ['aconseja', 'escuchado', 'pedidos', 'semana', 'fechas', 'mio']
export const SECCIONES_DE_FABRICA = Object.keys(SECCIONES) as SeccionPanel[]

const validos = <T extends string>(lista: unknown, opciones: object): T[] =>
  Array.isArray(lista) ? ([...new Set(lista)].filter((x) => typeof x === 'string' && Object.hasOwn(opciones, x)) as T[]) : []

/**
 * El tablero de un socio, listo para dibujar. Lo que le pidieron no se puede
 * esconder, y Inicio y Tareas están siempre.
 */
export function tableroDe(datos: Datos, socioId: string): Omit<Preferencia, 'id'> & { propio: boolean } {
  const p = datos.preferencias.find((x) => x.id === socioId)
  const inicio = validos<Bloque>(p?.inicio, BLOQUES)
  const secciones = validos<SeccionPanel>(p?.secciones, SECCIONES)
  const escuchado = validos<keyof typeof TIPOS_PROPUESTA>(p?.escuchado, TIPOS_PROPUESTA)
  if (secciones.length && !secciones.includes('inicio')) secciones.unshift('inicio')
  if (secciones.length && !secciones.includes('tareas')) secciones.splice(secciones.indexOf('inicio') + 1, 0, 'tareas')
  // Desarrollo y Socios son de todos: quedan a mano aunque el socio haya armado su propio menú.
  if (secciones.length && !secciones.includes('ideas')) secciones.push('ideas')
  if (secciones.length && !secciones.includes('socios')) secciones.splice(secciones.indexOf('ideas'), 0, 'socios')
  return {
    inicio: !inicio.length ? INICIO_DE_FABRICA : inicio.includes('pedidos') ? inicio : ['pedidos', ...inicio],
    secciones: secciones.length ? secciones : SECCIONES_DE_FABRICA,
    escuchado,
    propio: inicio.length + secciones.length + escuchado.length > 0,
  }
}

/** Lo escuchado que le interesa a este socio. Un cambio de responsable se muestra siempre. */
export function escuchadoPara(datos: Datos, socioId: string): Propuesta[] {
  const { escuchado } = tableroDe(datos, socioId)
  return propuestasPendientes(datos).filter((p) => !escuchado.length || p.tipo === 'responsable' || escuchado.includes(p.tipo))
}

// ---------- sugerencias para el panel ----------

export function crearSugerencia(texto: string, socioId: string, ahora: string): Sugerencia {
  const limpio = texto.trim()
  if (!limpio) throw new ErrorRegla('Escribí qué te gustaría que tenga el panel.')
  return { id: nuevoId('s'), socioId, texto: limpio, estado: 'nueva', respuesta: '', creadaEl: ahora, resueltaEl: null }
}

/** El administrador marca en qué quedó cada sugerencia. Quien la escribió solo puede retirarla. */
export function responderSugerencia(s: Sugerencia, quien: Socio, estado: EstadoSugerencia, respuesta: string, ahora: string): Sugerencia {
  const retira = quien.id === s.socioId && estado === 'descartada'
  if (!quien.esAdmin && !retira) throw new ErrorRegla('El estado de las sugerencias lo marca el administrador.')
  const abierta = estado === 'nueva' || estado === 'en_curso'
  return { ...s, estado, respuesta: respuesta.trim(), resueltaEl: abierta ? null : ahora }
}

export type EstadoCosa = 'bien' | 'fallo' | 'atrasado' | 'sin_registro' | 'a_pedido'
export interface CosaDelSistema {
  id: string
  nombre: string
  /** Cada cuánto corre, dicho en llano. */
  ritmo: string
  estado: EstadoCosa
  /** Cuándo corrió por última vez, o null si nunca dejó registro. */
  cuando: string | null
  detalle: string
  partes: Salud['partes']
}

/** Qué corre solo en el sistema y cada cuántas horas, como mucho, tiene que haber corrido. */
const COSAS: { id: string; nombre: string; ritmo: string; horas: number | null }[] = [
  { id: 'whatsapp', nombre: 'Oyente de WhatsApp', ritmo: 'Lee los grupos a las 12, 18 y 22, desde la Mac de Tomás', horas: 26 },
  { id: 'fudo', nombre: 'Fudo (barra)', ritmo: 'Tres veces por día, y cada dos horas las noches que hay fecha', horas: 26 },
  { id: 'listas', nombre: 'App de listas', ritmo: 'Tres veces por día', horas: 26 },
  { id: 'publicado', nombre: 'Web e Instagram', ritmo: 'Tres veces por día', horas: 26 },
  { id: 'avisos', nombre: 'Avisos al celular', ritmo: 'Tres veces por día', horas: 26 },
  { id: 'passline', nombre: 'Passline (tickets)', ritmo: 'Se actualiza a pedido', horas: null },
  { id: 'revision', nombre: 'Revisión diaria', ritmo: 'Todos los días a las 9:30', horas: 30 },
]

/** El estado de cada parte del sistema, según su última corrida registrada. */
export function estadoSistema(datos: Pick<Datos, 'salud' | 'passline'>, ahora: string): CosaDelSistema[] {
  const t = Date.parse(ahora)
  return COSAS.map((c) => {
    const s = datos.salud.find((x) => x.id === c.id)
    // Passline se lee a mano: si nunca dejó registro, vale la fecha de su última lectura.
    const leido = c.id === 'passline' && !s ? datos.passline.map((p) => p.leidoEl).sort().at(-1) : undefined
    const cuando = s?.cuando ?? (leido ? `${leido.slice(0, 19)}Z` : null)
    const viejo = cuando !== null && c.horas !== null && t - Date.parse(cuando) > c.horas * 3600e3
    const estado: EstadoCosa = !cuando ? 'sin_registro' : s && !s.ok ? (viejo ? 'atrasado' : 'fallo') : viejo ? 'atrasado' : c.horas === null ? 'a_pedido' : 'bien'
    return { id: c.id, nombre: c.nombre, ritmo: c.ritmo, estado, cuando, detalle: s?.detalle ?? '', partes: s?.partes ?? [] }
  })
}

/** "hoy 18:02", "ayer 22:20" o "sáb 19/12 22:20", en la hora de Córdoba. */
export function cuandoCorrio(cuando: string, ahora: string): string {
  const local = (iso: string) => new Date(iso).toLocaleString('sv-SE', { timeZone: 'America/Argentina/Cordoba' })
  const [dia, hora] = local(cuando).split(' ')
  const hoy = local(ahora).slice(0, 10)
  return `${dia === hoy ? 'hoy' : dia === sumarDias(hoy, -1) ? 'ayer' : fechaCorta(dia)} ${hora.slice(0, 5)}`
}

export function sugerenciasOrdenadas(lista: Sugerencia[]): Sugerencia[] {
  const peso: Record<EstadoSugerencia, number> = { en_curso: 0, nueva: 1, hecha: 2, descartada: 3 }
  return [...lista].sort((a, b) => peso[a.estado] - peso[b.estado] || (a.creadaEl < b.creadaEl ? 1 : -1))
}


// ---------- ingresos y egresos ----------

export interface NuevoMovimiento {
  tipo: 'egreso' | 'ingreso'
  aQuien: string
  monto: number
  dia: string
  estado: 'hecho' | 'pendiente'
  vence: string | null
  medio: string
  nota: string
  comprobante?: string | null
  comprobanteNombre?: string | null
}

export const tipoDe = (p: Pago) => p.tipo ?? 'egreso'
export const estadoDe = (p: Pago) => p.estado ?? 'hecho'

export function crearMovimiento(m: NuevoMovimiento, quien: string, hoy: string): Pago {
  if (!m.aQuien.trim()) throw new ErrorRegla(m.tipo === 'egreso' ? 'Falta a quién se le paga.' : 'Falta de dónde entra la plata.')
  if (!Number.isFinite(m.monto) || m.monto <= 0) throw new ErrorRegla('Falta el monto.')
  if (m.estado === 'hecho' && m.dia > hoy) throw new ErrorRegla('Si la fecha es futura, cargalo como pendiente.')
  if (m.estado === 'pendiente' && !m.vence) throw new ErrorRegla(m.tipo === 'egreso' ? 'Poné para cuándo hay que pagarlo.' : 'Poné para cuándo se espera cobrarlo.')
  return {
    id: nuevoId('g'),
    dia: m.estado === 'hecho' ? m.dia : hoy,
    aQuien: m.aQuien.trim(),
    monto: Math.round(m.monto),
    medio: m.medio.trim(),
    pagoSocioId: null,
    unidad: 'yamandu',
    nota: m.nota.trim(),
    propuestaId: null,
    creadoPor: quien,
    tipo: m.tipo,
    estado: m.estado,
    vence: m.estado === 'pendiente' ? m.vence : null,
    comprobante: m.comprobante ?? null,
    comprobanteNombre: m.comprobanteNombre ?? null,
  }
}

/** Un pendiente que ya se pagó o se cobró: pasa a hecho con fecha de hoy. */
export function cerrarMovimiento(p: Pago, hoy: string): Pago {
  if (estadoDe(p) !== 'pendiente') throw new ErrorRegla('Ese movimiento ya estaba cerrado.')
  return { ...p, estado: 'hecho', dia: hoy }
}

export const PERIODOS = { dia: 'Día', semana: 'Semana', mes: 'Mes', trimestre: 'Trimestre', anio: 'Año', todo: 'Todo' } as const
export type Periodo = keyof typeof PERIODOS
const DIAS_PERIODO: Record<Periodo, number | null> = { dia: 1, semana: 7, mes: 30, trimestre: 90, anio: 365, todo: null }

/** El historial de movimientos hechos de un período que termina hoy, del más nuevo al más viejo, con lo que entró y salió. */
export function historialPlata(pagos: Pago[], hoy: string, periodo: Periodo) {
  const dias = DIAS_PERIODO[periodo]
  const desde = dias === null ? '' : sumarDias(hoy, -dias)
  const lista = pagos.filter((p) => estadoDe(p) === 'hecho' && p.dia >= desde).sort((a, b) => (a.dia < b.dia ? 1 : -1))
  const suma = (t: 'ingreso' | 'egreso') => lista.filter((p) => tipoDe(p) === t).reduce((n, p) => n + p.monto, 0)
  return { lista, entro: suma('ingreso'), salio: suma('egreso') }
}

export function resumenPlata(pagos: Pago[], hoy: string) {
  const mes = hoy.slice(0, 7)
  const suma = (f: (p: Pago) => boolean) => pagos.filter(f).reduce((n, p) => n + p.monto, 0)
  const pendientes = pagos.filter((p) => estadoDe(p) === 'pendiente').sort((a, b) => ((a.vence ?? '') < (b.vence ?? '') ? -1 : 1))
  const hechos = pagos.filter((p) => estadoDe(p) === 'hecho').sort((a, b) => (a.dia < b.dia ? 1 : -1))
  return {
    pendientes,
    hechos,
    aPagar: suma((p) => estadoDe(p) === 'pendiente' && tipoDe(p) === 'egreso'),
    aCobrar: suma((p) => estadoDe(p) === 'pendiente' && tipoDe(p) === 'ingreso'),
    atrasados: pendientes.filter((p) => !!p.vence && p.vence < hoy).length,
    entroEsteMes: suma((p) => estadoDe(p) === 'hecho' && tipoDe(p) === 'ingreso' && p.dia.startsWith(mes)),
    salioEsteMes: suma((p) => estadoDe(p) === 'hecho' && tipoDe(p) === 'egreso' && p.dia.startsWith(mes)),
  }
}

const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
/** Los abonos del mes ("Yamandu Audio Club - OCTUBRE") no son de una noche puntual. */
const esAbonoDelMes = (nombre: string) => /^Yamandu Audio Club - [A-ZÁÉÍÓÚ]+$/.test(nombre.trim())
export const ticketsDeNoche = (dia: string, passline: EventoPassline[]) => passline.filter((e) => e.dia === dia && !esAbonoDelMes(e.nombre))

export interface Facturado {
  /** Lo vendido en la barra según Fudo; si no hay lectura, lo que se cargó a mano. */
  barra: number | null
  /** Tickets vendidos por la web, según Passline. */
  web: number | null
  /** Lo vendido en la puerta. Hasta que haya un sistema conectado, es lo que se cargue a mano. */
  puerta: number | null
  total: number
  /** Qué partes no tienen dato: el total no las incluye. */
  falta: string[]
}

/** Todo lo que entró en una noche, sumando las tres cajas: barra, tickets por la web y puerta. */
export function facturadoNoche(n: Noche, d: Pick<Datos, 'fudo' | 'passline'>): Facturado {
  const fudo = d.fudo.find((f) => f.dia === n.dia)
  const tickets = ticketsDeNoche(n.dia, d.passline)
  const barra = fudo ? Number(fudo.total) : n.ventaBarra
  const web = tickets.length ? tickets.reduce((t, e) => t + Number(e.venta), 0) : null
  const puerta = n.ventaEntradas
  const falta = [barra === null && 'barra', web === null && 'tickets por la web', puerta === null && 'puerta'].filter((x): x is string => !!x)
  return { barra, web, puerta, total: (barra ?? 0) + (web ?? 0) + (puerta ?? 0), falta }
}

export interface NuevaFoto {
  dia: string
  fuente: string
  deuda: { rubro: string; items: RenglonFoto[] }[]
  /** Lo que venga en null se mantiene como estaba en la foto anterior. */
  ventas?: { mes: string; neto: number }[] | null
  gastos?: RenglonFoto[] | null
  queda?: number | null
  liquidez?: number | null
  futuras?: RenglonFoto[] | null
}

export const fotoVigente = (d: Datos): FotoFinanzas | undefined => [...d.finanzas].sort((a, b) => (a.dia < b.dia ? 1 : -1))[0]
export const totalDeuda = (f: FotoDatos) => f.deuda.reduce((n, r) => n + r.total, 0)

/** Los números generales del bar los carga quien lleva las finanzas (o quien administra el panel). */
export function cargarFoto(n: NuevaFoto, datos: Datos, yo: Socio, hoy: string, ahora: string): FotoFinanzas {
  if (yo.area !== 'finanzas' && !yo.esAdmin) throw new ErrorRegla('Los números generales de Finanzas los carga quien lleva las finanzas.')
  if (n.dia > hoy) throw new ErrorRegla('La fecha de los números no puede ser futura.')
  const renglones = (l: RenglonFoto[], que: string) =>
    l.map((x) => {
      const nombre = String(x?.nombre ?? '').trim()
      const monto = Math.round(Number(x?.monto))
      if (!nombre || !Number.isFinite(monto) || monto <= 0) throw new ErrorRegla(`En ${que} hay un renglón sin nombre o sin monto.`)
      return { nombre, monto }
    })
  const deuda = (n.deuda ?? []).map((r) => {
    const rubro = String(r?.rubro ?? '').trim()
    if (!rubro) throw new ErrorRegla('Hay un rubro de deuda sin nombre.')
    const items = renglones(r.items ?? [], `la deuda de ${rubro}`).sort((a, b) => b.monto - a.monto)
    return { rubro, total: items.reduce((t, i) => t + i.monto, 0), items }
  })
  if (!deuda.some((r) => r.items.length)) throw new ErrorRegla('Faltan los renglones de la deuda.')
  const antes = fotoVigente(datos)?.datos
  const ventas = n.ventas ? n.ventas.map((v) => ({ mes: String(v.mes), neto: Math.round(Number(v.neto)) })) : (antes?.ventas ?? [])
  if (ventas.some((v) => !/^\d{4}-\d{2}$/.test(v.mes) || !Number.isFinite(v.neto))) throw new ErrorRegla('Las ventas van por mes, como AAAA-MM, con su monto.')
  const numero = (v: number | null | undefined, previo: number | undefined) => (v === null || v === undefined ? (previo ?? 0) : Math.round(Number(v)))
  const datosFoto: FotoDatos = {
    ventas: [...ventas].sort((a, b) => (a.mes < b.mes ? -1 : 1)),
    gastos: n.gastos ? renglones(n.gastos, 'los gastos') : (antes?.gastos ?? []),
    queda: numero(n.queda, antes?.queda),
    liquidez: numero(n.liquidez, antes?.liquidez),
    deuda,
    futuras: n.futuras ? renglones(n.futuras, 'los compromisos que vienen') : (antes?.futuras ?? []),
  }
  if (!Number.isFinite(datosFoto.queda) || !Number.isFinite(datosFoto.liquidez)) throw new ErrorRegla('Hay un monto que no es un número.')
  return { id: `foto-${n.dia}`, dia: n.dia, fuente: n.fuente.trim() || `foto de ${yo.nombre}`, datos: datosFoto, socioId: yo.id, creadoEl: ahora }
}

/** La barra de cada mes según Fudo, para los meses que la foto de finanzas todavía no trae. Solo barra: sin entradas ni sponsors. */
export function barraPorMes(fudo: { dia: string; total: number }[], desdeMes: string): { mes: string; total: number; noches: number; hasta: string }[] {
  const meses = new Map<string, { mes: string; total: number; noches: number; hasta: string }>()
  for (const v of fudo) {
    const mes = v.dia.slice(0, 7)
    if (mes <= desdeMes || !(Number(v.total) > 0)) continue
    const m = meses.get(mes) ?? { mes, total: 0, noches: 0, hasta: v.dia }
    m.total += Number(v.total)
    m.noches++
    if (v.dia > m.hasta) m.hasta = v.dia
    meses.set(mes, m)
  }
  return [...meses.values()].sort((x, y) => (x.mes < y.mes ? -1 : 1))
}

export const nombreMes = (mes: string) => `${MESES_LARGOS[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`
const claveNombre = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

export interface Acreedor { nombre: string; total: number; vencido: number; proximo: string | null; cantidad: number }
export interface MesPlata { mes: string; entro: number; salio: number; saldo: number }

/** Lo que se debe, por acreedor; lo que entró y salió, mes por mes; y de dónde salió la plata este mes. */
export function deudaPlata(pagos: Pago[], hoy: string) {
  const porAcreedor = new Map<string, Acreedor>()
  const porMes = new Map<string, MesPlata>()
  const porMedio = new Map<string, { medio: string; total: number }>()
  for (const p of pagos) {
    const egreso = tipoDe(p) === 'egreso'
    if (estadoDe(p) === 'pendiente') {
      if (!egreso) continue
      const k = claveNombre(p.aQuien)
      const a = porAcreedor.get(k) ?? { nombre: p.aQuien.trim(), total: 0, vencido: 0, proximo: null, cantidad: 0 }
      a.total += p.monto
      a.cantidad += 1
      if (p.vence && p.vence < hoy) a.vencido += p.monto
      else if (p.vence && (!a.proximo || p.vence < a.proximo)) a.proximo = p.vence
      porAcreedor.set(k, a)
      continue
    }
    const mes = p.dia.slice(0, 7)
    const m = porMes.get(mes) ?? { mes, entro: 0, salio: 0, saldo: 0 }
    if (egreso) m.salio += p.monto
    else m.entro += p.monto
    m.saldo = m.entro - m.salio
    porMes.set(mes, m)
    if (egreso && mes === hoy.slice(0, 7)) {
      const k = claveNombre(p.medio) || 'sin medio'
      const f = porMedio.get(k) ?? { medio: p.medio.trim() || 'Sin medio cargado', total: 0 }
      f.total += p.monto
      porMedio.set(k, f)
    }
  }
  const acreedores = [...porAcreedor.values()].sort((a, b) => b.total - a.total)
  return {
    acreedores,
    total: acreedores.reduce((n, a) => n + a.total, 0),
    vencido: acreedores.reduce((n, a) => n + a.vencido, 0),
    meses: [...porMes.values()].sort((a, b) => (a.mes < b.mes ? 1 : -1)).slice(0, 6),
    fuentes: [...porMedio.values()].sort((a, b) => b.total - a.total),
  }
}

export interface Renglon { nombre: string; total: number; cantidad: number }

/** El tablero de finanzas: caja, deuda y a cobrar; el mes por mes; a quién se le pagó y de quién entró. */
export function tableroFinanzas(pagos: Pago[], hoy: string) {
  const d = deudaPlata(pagos, hoy)
  const r = resumenPlata(pagos, hoy)
  const agrupar = (lista: Pago[], clave: (p: Pago) => string, vacio: string): Renglon[] => {
    const m = new Map<string, Renglon>()
    for (const p of lista) {
      const k = claveNombre(clave(p)) || vacio
      const x = m.get(k) ?? { nombre: clave(p).trim() || vacio, total: 0, cantidad: 0 }
      x.total += p.monto
      x.cantidad += 1
      m.set(k, x)
    }
    return [...m.values()].sort((a, b) => b.total - a.total)
  }
  const egresos = r.hechos.filter((p) => tipoDe(p) === 'egreso')
  const ingresos = r.hechos.filter((p) => tipoDe(p) === 'ingreso')
  const entro = ingresos.reduce((n, p) => n + p.monto, 0)
  const salio = egresos.reduce((n, p) => n + p.monto, 0)
  const meses = [...d.meses].reverse()
  return {
    entro,
    salio,
    saldo: entro - salio,
    deuda: d.total,
    vencido: d.vencido,
    aCobrar: r.aCobrar,
    /** Lo que queda si se cobra todo lo que falta cobrar y se paga todo lo que se debe. */
    posicion: entro - salio + r.aCobrar - d.total,
    meses,
    tope: Math.max(1, ...meses.flatMap((m) => [m.entro, m.salio])),
    pagados: agrupar(egresos, (p) => p.aQuien, 'Sin nombre'),
    origenes: agrupar(ingresos, (p) => p.aQuien, 'Sin nombre'),
    medios: agrupar(egresos, (p) => p.medio, 'Sin medio cargado'),
    acreedores: d.acreedores,
    movimientos: r.hechos.length,
    desde: r.hechos.length ? r.hechos[r.hechos.length - 1].dia : null,
  }
}

/** Los números al día, en texto plano, para pegar en el tablero de finanzas. */
export function textoParaTablero(pagos: Pago[], hoy: string): string {
  const d = deudaPlata(pagos, hoy)
  const r = resumenPlata(pagos, hoy)
  const $ = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`
  const dia = (f: string) => f.split('-').reverse().join('/')
  const l: string[] = [
    `YAMANDÚ · datos del panel de socios al ${dia(hoy)}`,
    'Incluye solo lo cargado y confirmado en el panel.',
    '',
    `DEUDA PENDIENTE: ${$(d.total)} (vencido: ${$(d.vencido)})`,
    `A COBRAR: ${$(r.aCobrar)}`,
    '',
    'POR ACREEDOR',
  ]
  if (!d.acreedores.length) l.push('- Sin pendientes cargados')
  for (const a of d.acreedores)
    l.push(`- ${a.nombre}: ${$(a.total)}${a.vencido ? ` · vencido ${$(a.vencido)}` : ''}${a.proximo ? ` · próximo vencimiento ${dia(a.proximo)}` : ''}${a.cantidad > 1 ? ` · ${a.cantidad} pendientes` : ''}`)
  l.push('', 'MES POR MES')
  if (!d.meses.length) l.push('- Sin movimientos cargados')
  for (const m of d.meses) l.push(`- ${nombreMes(m.mes)}: entró ${$(m.entro)} · salió ${$(m.salio)} · saldo ${m.saldo < 0 ? '−' : ''}${$(Math.abs(m.saldo))}`)
  if (d.fuentes.length) {
    l.push('', `DE DÓNDE SALIÓ (${nombreMes(hoy.slice(0, 7))})`)
    for (const f of d.fuentes) l.push(`- ${f.medio}: ${$(f.total)}`)
  }
  const pend = r.pendientes.filter((p) => tipoDe(p) === 'egreso')
  if (pend.length) {
    l.push('', 'DETALLE DE PENDIENTES')
    for (const p of pend) l.push(`- ${p.aQuien}: ${$(p.monto)}${p.vence ? ` · vence ${dia(p.vence)}` : ''}${p.nota ? ` · ${p.nota}` : ''}`)
  }
  return l.join('\n')
}

/** Anotados de una noche, como texto. Si hubo más de un evento ese día, se suman. Vacío si no tuvo lista. */
export function textoLista(datos: Datos, dia: string, hoy: string): string {
  const del = datos.listas.filter((l) => l.dia === dia)
  const anotados = del.reduce((n, l) => n + l.anotados, 0)
  if (!anotados) return ''
  const ingresaron = del.reduce((n, l) => n + l.ingresaron, 0)
  if (ingresaron) return `${anotados} en lista, ${ingresaron} ingresaron`
  // Un cero en una noche que ya pasó es que en la puerta no se marcó, no que no fue nadie.
  return `${anotados} en lista${dia < hoy ? ', ingresos sin marcar' : ''}`
}

// ---------- corregir lo que quedó mal: cualquier socio, hablando con Yamandú ----------

/** Un movimiento que entró solo desde WhatsApp con una duda y nadie miró todavía. */
export function sinVerificar(p: Pago, datos: Pick<Datos, 'propuestas'>): boolean {
  return !!p.propuestaId && datos.propuestas.find((x) => x.id === p.propuestaId)?.confianza === 'a_confirmar'
}

/** Saca la marca de "sin verificar": alguien lo miró. */
export function verificarMovimiento(p: Pago, datos: Pick<Datos, 'propuestas'>): Propuesta[] {
  const origen = p.propuestaId ? datos.propuestas.find((x) => x.id === p.propuestaId) : null
  return origen && origen.confianza === 'a_confirmar' ? [{ ...origen, confianza: 'alta', duda: '' }] : []
}

export interface CorreccionMovimiento {
  monto?: number | null
  aQuien?: string | null
  dia?: string | null
  medio?: string | null
  tipo?: 'egreso' | 'ingreso' | null
  estado?: 'hecho' | 'pendiente' | null
  motivo?: string | null
}

/** Corrige un movimiento de Finanzas. Queda anotado quién lo cambió y qué decía antes. */
export function corregirMovimiento(p: Pago, c: CorreccionMovimiento, yo: Socio, datos: Pick<Datos, 'propuestas'>, hoy: string): { pago: Pago; propuestas: Propuesta[]; que: string } {
  const n: Pago = { ...p }
  const que: string[] = []
  const plata = (x: number) => `$${x.toLocaleString('es-AR')}`
  if (c.monto != null && Math.round(c.monto) !== p.monto) {
    if (!(c.monto > 0)) throw new ErrorRegla('El monto tiene que ser mayor que cero.')
    n.monto = Math.round(c.monto)
    que.push(`monto ${plata(p.monto)} → ${plata(n.monto)}`)
  }
  if (c.aQuien?.trim() && c.aQuien.trim() !== p.aQuien) {
    n.aQuien = c.aQuien.trim()
    que.push(`"${p.aQuien}" → "${n.aQuien}"`)
  }
  if (c.tipo && c.tipo !== tipoDe(p)) {
    n.tipo = c.tipo
    que.push(`pasó a ser ${c.tipo}`)
  }
  if (c.estado && c.estado !== estadoDe(p)) {
    n.estado = c.estado
    n.vence = c.estado === 'pendiente' ? (c.dia ?? p.vence ?? p.dia) : null
    que.push(c.estado === 'pendiente' ? 'pasó a pendiente' : 'pasó a hecho')
  }
  if (c.dia && /^\d{4}-\d{2}-\d{2}$/.test(c.dia)) {
    const pendiente = estadoDe(n) === 'pendiente'
    const antes = pendiente ? (p.vence ?? p.dia) : p.dia
    if (!pendiente && c.dia > hoy) throw new ErrorRegla('Un movimiento hecho no puede tener fecha futura.')
    if (c.dia !== antes) que.push(`fecha ${fechaCorta(antes)} → ${fechaCorta(c.dia)}`)
    if (pendiente) n.vence = c.dia
    else n.dia = c.dia
  }
  if (c.medio != null && c.medio.trim() !== p.medio) {
    n.medio = c.medio.trim()
    que.push(`medio: ${n.medio || 'sin dato'}`)
  }
  if (!que.length) throw new ErrorRegla('Eso ya figura así. Decime qué hay que cambiar.')
  const motivo = c.motivo?.trim() ? ` (${c.motivo.trim()})` : ''
  n.nota = `${p.nota ? `${p.nota} · ` : ''}Corregido por ${yo.nombre} el ${fechaCorta(hoy)}: ${que.join(', ')}${motivo}`.slice(0, 600)
  return { pago: n, propuestas: verificarMovimiento(p, datos), que: que.join(', ') }
}

/** Al quitar un movimiento que vino de WhatsApp, su origen queda descartado para que no vuelva a entrar. */
export function quitarMovimiento(p: Pago, yo: Socio, datos: Pick<Datos, 'propuestas'>, ahora: string): Propuesta[] {
  const origen = p.propuestaId ? datos.propuestas.find((x) => x.id === p.propuestaId) : null
  return origen ? [{ ...origen, estado: 'descartada', resueltaPor: yo.id, resueltaEl: ahora }] : []
}

export interface CorreccionFoto {
  seccion: 'deuda' | 'ventas' | 'gastos' | 'futuras' | 'queda' | 'liquidez'
  /** Solo para deuda: Obra, Corrientes, Proveedores… */
  rubro?: string | null
  /** El acreedor o el renglón; para ventas, el mes AAAA-MM. */
  nombre?: string | null
  /** El monto correcto. Null quita el renglón. */
  monto: number | null
  nombreNuevo?: string | null
}

function ubicar(nombres: string[], buscado: string): number {
  const b = buscado.trim().toLowerCase()
  const exacto = nombres.findIndex((x) => x.toLowerCase() === b)
  if (exacto >= 0) return exacto
  const parecidos = nombres.map((x, i) => (x.toLowerCase().includes(b) ? i : -1)).filter((i) => i >= 0)
  if (parecidos.length > 1) throw new ErrorRegla(`Hay más de un renglón que coincide: ${parecidos.map((i) => nombres[i]).join(' / ')}. Decime cuál.`)
  return parecidos[0] ?? -1
}

/** Qué cambia en los números generales con una corrección puntual, sin tocar el resto. */
export function prepararCorreccionFoto(c: CorreccionFoto, datos: Pick<Datos, 'finanzas'>): { datos: FotoDatos; que: string; foto: FotoFinanzas } {
  const foto = fotoVigente(datos as Datos)
  if (!foto) throw new ErrorRegla('Todavía no hay números generales cargados en Finanzas.')
  const d: FotoDatos = JSON.parse(JSON.stringify(foto.datos))
  const plata = (x: number) => `$${Math.round(x).toLocaleString('es-AR')}`
  const monto = c.monto == null ? null : Math.round(Number(c.monto))
  if (monto != null && !(monto >= 0)) throw new ErrorRegla('El monto no puede ser negativo.')
  let que = ''

  if (c.seccion === 'queda' || c.seccion === 'liquidez') {
    if (monto == null) throw new ErrorRegla('Falta el monto correcto.')
    const rotulo = c.seccion === 'queda' ? 'Lo que queda por mes' : 'Plata en las cuentas'
    que = `${rotulo}: ${plata(d[c.seccion] ?? 0)} → ${plata(monto)}`
    d[c.seccion] = monto
  } else if (c.seccion === 'ventas') {
    const mes = (c.nombre ?? '').trim()
    if (!/^\d{4}-\d{2}$/.test(mes)) throw new ErrorRegla('Para la venta decime el mes como AAAA-MM.')
    const i = d.ventas.findIndex((v) => v.mes === mes)
    if (monto == null) {
      if (i < 0) throw new ErrorRegla('Ese mes no está cargado.')
      que = `Venta neta de ${mes}: se quita (decía ${plata(d.ventas[i].neto)})`
      d.ventas.splice(i, 1)
    } else {
      que = i >= 0 ? `Venta neta de ${mes}: ${plata(d.ventas[i].neto)} → ${plata(monto)}` : `Venta neta de ${mes}: se agrega ${plata(monto)}`
      if (i >= 0) d.ventas[i].neto = monto
      else d.ventas.push({ mes, neto: monto })
      d.ventas.sort((x, y) => (x.mes < y.mes ? -1 : 1))
    }
  } else {
    const nombre = (c.nombre ?? '').trim()
    if (!nombre) throw new ErrorRegla('Falta decir qué renglón es.')
    let lista: RenglonFoto[]
    let donde: string
    if (c.seccion === 'deuda') {
      let r = c.rubro?.trim() ? d.deuda.find((x) => x.rubro.toLowerCase() === c.rubro!.trim().toLowerCase()) : undefined
      if (!r) {
        const con = d.deuda.filter((x) => ubicar(x.items.map((it) => it.nombre), nombre) >= 0)
        if (con.length > 1) throw new ErrorRegla(`Ese acreedor figura en más de un rubro (${con.map((x) => x.rubro).join(', ')}). Decime en cuál.`)
        r = con[0]
      }
      if (!r) {
        if (!c.rubro?.trim() || monto == null) throw new ErrorRegla('No encontré ese acreedor. Para agregarlo decime en qué rubro va (Obra, Corrientes o Proveedores) y el monto.')
        r = { rubro: c.rubro.trim(), total: 0, items: [] }
        d.deuda.push(r)
      }
      lista = r.items
      donde = `Deuda · ${r.rubro}`
    } else {
      lista = d[c.seccion]
      donde = c.seccion === 'gastos' ? 'Gastos del mes' : 'Compromisos futuros'
    }
    const i = ubicar(lista.map((x) => x.nombre), nombre)
    if (monto == null || monto === 0) {
      if (i < 0) throw new ErrorRegla('No encontré ese renglón para quitarlo.')
      que = `${donde}: se quita "${lista[i].nombre}" (${plata(lista[i].monto)})`
      lista.splice(i, 1)
    } else if (i >= 0) {
      const nuevoNombre = c.nombreNuevo?.trim() || lista[i].nombre
      que = `${donde}: "${lista[i].nombre}" ${plata(lista[i].monto)} → ${nuevoNombre !== lista[i].nombre ? `"${nuevoNombre}" ` : ''}${plata(monto)}`
      lista[i] = { nombre: nuevoNombre, monto }
    } else {
      que = `${donde}: se agrega "${c.nombreNuevo?.trim() || nombre}" por ${plata(monto)}`
      lista.push({ nombre: c.nombreNuevo?.trim() || nombre, monto })
    }
    if (c.seccion === 'deuda') {
      d.deuda = d.deuda
        .map((r) => ({ ...r, items: [...r.items].sort((x, y) => y.monto - x.monto), total: r.items.reduce((t, x) => t + x.monto, 0) }))
        .filter((r) => r.items.length)
    }
  }
  if (c.seccion === 'deuda') que += `. Deuda total: ${plata(totalDeuda(foto.datos))} → ${plata(totalDeuda(d))}`
  return { datos: d, que, foto }
}

/** Corrige un renglón de los números generales de Finanzas. Lo puede hacer cualquier socio; queda anotado quién y qué. */
export function corregirFoto(c: CorreccionFoto, datos: Pick<Datos, 'finanzas'>, yo: Socio, ahora: string): { foto: FotoFinanzas; que: string } {
  const p = prepararCorreccionFoto(c, datos)
  const correcciones = [...(p.foto.datos.correcciones ?? []), { cuando: ahora, por: yo.id, que: p.que }].slice(-30)
  return { foto: { ...p.foto, datos: { ...p.datos, correcciones } }, que: p.que }
}

// ---------- las noches de cada mes ----------

export interface NocheDelMes { dia: string; nombre: string; barra: number; web: number; total: number }

/** Las noches que abrió el bar en cada mes, con lo que dejó cada una: barra según Fudo más tickets por la web. */
export function nochesPorMes(d: Pick<Datos, 'fudo' | 'passline' | 'noches' | 'listas'>): Map<string, NocheDelMes[]> {
  const meses = new Map<string, NocheDelMes[]>()
  for (const v of d.fudo) {
    const barra = Math.round(Number(v.total))
    if (!(barra > 0)) continue
    const n = d.noches.find((x) => x.dia === v.dia)
    const tickets = ticketsDeNoche(v.dia, d.passline)
    const web = Math.round(tickets.reduce((t, e) => t + Number(e.venta), 0))
    const nombre =
      n?.titulo.trim() ||
      n?.line.map((a) => a.nombre).filter(Boolean).join(', ') ||
      tickets.map((e) => e.nombre.trim()).join(' · ') ||
      d.listas.filter((l) => l.dia === v.dia).map((l) => l.nombre.trim()).join(' · ') ||
      ''
    const lista = meses.get(v.dia.slice(0, 7)) ?? []
    lista.push({ dia: v.dia, nombre, barra, web, total: barra + web })
    meses.set(v.dia.slice(0, 7), lista)
  }
  for (const l of meses.values()) l.sort((x, y) => (x.dia < y.dia ? -1 : 1))
  return meses
}
