import { generarChecklist, generarNoches, nocheVacia, crearTarea, sumarDias } from '../domain/reglas'
import type { Datos, Noche, PasoPlantilla, Propuesta, Socio, Tarea } from '../domain/types'
import { FICHAS_DE_EJEMPLO } from './fichas'

export const SOCIOS: Socio[] = ([
  { id: 'tomas', nombre: 'Tomás', area: 'comunicacion', esAdmin: true },
  { id: 'fabri', nombre: 'Fabri', area: 'operacion', esAdmin: false },
  { id: 'tincho', nombre: 'Tincho', area: 'finanzas', esAdmin: false },
  { id: 'berni', nombre: 'Berni', area: 'mantenimiento', esAdmin: false },
  { id: 'agustin', nombre: 'Agustín', area: 'agenda', esAdmin: false },
] as Socio[]).map((s) => ({ ...s, ficha: FICHAS_DE_EJEMPLO[s.id] ?? null }))

/** Plantilla inicial del checklist por fecha. Los responsables y plazos se ajustan en reunión. */
export const PLANTILLA: PasoPlantilla[] = [
  { clave: 'line', titulo: 'Line cerrado', responsableId: 'agustin', area: 'agenda', dias: -14, formatos: [] },
  { clave: 'presskit', titulo: 'Press kit y fotos recibidos', responsableId: 'agustin', area: 'agenda', dias: -12, formatos: [] },
  { clave: 'horarios', titulo: 'Horarios definidos', responsableId: 'fabri', area: 'operacion', dias: -10, formatos: [] },
  { clave: 'ingreso', titulo: 'Sistema de ingreso y precios definidos', responsableId: 'fabri', area: 'operacion', dias: -10, formatos: [] },
  { clave: 'ticketera', titulo: 'Evento creado en ticketera o lista', responsableId: 'fabri', area: 'operacion', dias: -9, formatos: [] },
  { clave: 'piezas', titulo: 'Piezas publicadas', responsableId: 'tomas', area: 'comunicacion', dias: -7, formatos: [] },
  { clave: 'pauta', titulo: 'Pauta fondeada', responsableId: 'tincho', area: 'finanzas', dias: -7, formatos: [] },
  { clave: 'cobertura', titulo: 'Cobertura de foto y video contratada', responsableId: 'tomas', area: 'comunicacion', dias: -5, formatos: [] },
  { clave: 'tecnica', titulo: 'Técnica confirmada', responsableId: 'berni', area: 'mantenimiento', dias: -3, formatos: [] },
  { clave: 'personal', titulo: 'Personal asignado', responsableId: 'fabri', area: 'operacion', dias: -3, formatos: [] },
  { clave: 'numeros', titulo: 'Números de la noche cargados', responsableId: 'tincho', area: 'finanzas', dias: 2, formatos: [] },
]

/**
 * Datos de ejemplo para probar el panel sin base en la nube. Solo información
 * pública de la agenda y tareas genéricas: nada sensible del negocio.
 */
export function datosIniciales(hoy: string): Datos {
  const ahora = `${hoy}T09:00:00`
  const todas: Noche[] = [
    {
      ...nocheVacia('2026-11-20'), titulo: 'El Muro · Cumple Fer Furlan', formato: 'el_muro', estado: 'publicada',
      line: [
        { nombre: 'Fer Furlan', instagram: '' }, { nombre: 'Aldana Aragon', instagram: '' },
        { nombre: 'Iru Halle', instagram: '' }, { nombre: 'Marito', instagram: '' },
      ],
      horarios: '21 hs', ingreso: 'lista',
    },
    {
      ...nocheVacia('2026-11-21'), titulo: 'Mamita Querida', formato: 'mamita', estado: 'publicada',
      line: [{ nombre: 'Loren Rattero', instagram: '' }], ingreso: 'lista',
    },
    {
      ...nocheVacia('2026-11-27'), titulo: 'El Muro', formato: 'el_muro', estado: 'confirmada',
      line: [{ nombre: 'Gaston Minetti', instagram: '' }], horarios: '23:59 a 4', ingreso: 'libre',
    },
    {
      ...nocheVacia('2026-12-12'), titulo: 'SuperClub', formato: 'superclub', estado: 'confirmada',
      line: [
        { nombre: 'Lolu Menayed', instagram: '@lolumenayed' }, { nombre: 'Agustín Toffolini', instagram: '' },
        { nombre: 'Zuqui', instagram: '' },
      ],
      horarios: '23:59 a 6', ingreso: 'ticket',
    },
  ]
  const programadas = todas.filter((n) => n.dia >= sumarDias(hoy, -3))

  const noches = [...programadas, ...generarNoches(hoy, 8, programadas)].sort((a, b) => (a.dia < b.dia ? -1 : 1))

  const tareas: Tarea[] = []
  for (const n of programadas) {
    for (const paso of generarChecklist(n, PLANTILLA, [], ahora)) {
      // En las fechas ya publicadas, lo previo a la noche se da por hecho.
      const previo = paso.paso !== 'numeros'
      tareas.push(n.estado === 'publicada' && previo ? { ...paso, estado: 'hecha', hechaEl: hoy } : paso)
    }
  }

  const propia = (quien: string, titulo: string, dias: number, area: Tarea['area']) =>
    crearTarea({ titulo, responsableId: quien, creadorId: quien, area, fechaCompromiso: sumarDias(hoy, dias) }, ahora)
  const paraOtro = (quien: string, titulo: string, area: Tarea['area']) =>
    crearTarea({ titulo, responsableId: quien, creadorId: 'tomas', area }, ahora)

  tareas.push(
    propia('tomas', 'Publicar la agenda de diciembre', 4, 'comunicacion'),
    propia('tomas', 'Proponer día y hora fijos para la reunión semanal', 2, 'general'),
    propia('berni', 'Hacer copias de las llaves del local', -2, 'mantenimiento'),
    propia('fabri', 'Definir quién opera las ticketeras', 5, 'operacion'),
    paraOtro('fabri', 'Definir el programa del sábado 28/11', 'agenda'),
    paraOtro('agustin', 'Confirmar la fecha de Lolu Menayed', 'agenda'),
    paraOtro('tincho', 'Pasar la lista de pagos de la semana', 'finanzas'),
    paraOtro('agustin', 'Armar el calendario de diciembre y enero', 'agenda'),
  )

  const propuestas: Propuesta[] = [
    {
      id: 'p_ejemplo_1', tipo: 'tarea_nueva', resumen: 'Agustín confirma el line del viernes 11/12',
      cita: 'Yo me encargo de cerrar el line del 11, el lunes les confirmo', dijo: 'agustin', dichoEl: `${hoy}T10:42:00`,
      confianza: 'alta', duda: '', datos: { titulo: 'Cerrar el line del viernes 11/12', responsableId: 'agustin', fecha: sumarDias(hoy, 3) },
      estado: 'pendiente', resueltaPor: null, resueltaEl: null, creadaEl: ahora,
    },
    {
      id: 'p_ejemplo_2', tipo: 'dato_fecha', resumen: 'El Muro del 27/11 arranca 23:59',
      cita: 'El 27 arrancamos 23:59 como siempre', dijo: 'fabri', dichoEl: `${hoy}T11:05:00`,
      confianza: 'alta', duda: '', datos: { nocheDia: '2026-11-27', campo: 'horarios', valor: '23:59 a 4' },
      estado: 'pendiente', resueltaPor: null, resueltaEl: null, creadaEl: ahora,
    },
    {
      id: 'p_ejemplo_3', tipo: 'decision', resumen: 'Posible cambio de horario de apertura',
      cita: 'Y si abrimos a las 23 y listo', dijo: 'berni', dichoEl: `${hoy}T11:20:00`,
      confianza: 'a_confirmar', duda: 'No queda claro si se decidió o fue una idea al pasar.', datos: { texto: 'Abrir a las 23' },
      estado: 'pendiente', resueltaPor: null, resueltaEl: null, creadaEl: ahora,
    },
  ]

  return { socios: SOCIOS, tareas, noches, plantilla: PLANTILLA, reuniones: [], decisiones: [], propuestas, pagos: [], sugerencias: [], memoria: [], consejos: [], rutinas: [], preferencias: [], listas: [], adjuntos: [], finanzas: [], fudo: [], passline: [], salud: saludDeEjemplo() }
}

/** Corridas de ejemplo, para ver el estado del sistema sin base. */
function saludDeEjemplo() {
  const hace = (horas: number) => new Date(Date.now() - horas * 3600e3).toISOString()
  return [
    { id: 'whatsapp', cuando: hace(3), ok: false, detalle: 'Escuchó 2 de 3 grupos', partes: [{ nombre: 'Grupo de socios', ok: true, detalle: '14 mensajes, 3 propuestas' }, { nombre: 'Grupo de comunicación', ok: true, detalle: 'nada nuevo' }, { nombre: 'Grupo de pagos', ok: false, detalle: 'no está en el WhatsApp de la Mac' }] },
    { id: 'fudo', cuando: hace(2), ok: true, detalle: 'Desde la nube', partes: [] },
    { id: 'listas', cuando: hace(60), ok: true, detalle: 'Desde la nube', partes: [] },
    { id: 'revision', cuando: hace(5), ok: false, detalle: 'Hay 1 cosa que no anda · 1 sugerencia nueva', partes: [{ nombre: 'La app de listas no corre hace 2 días.', ok: false }, { nombre: 'Hay 1 movimiento sin verificar en Finanzas.', ok: true }] },
  ]
}
