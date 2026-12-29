export type Area = 'comunicacion' | 'operacion' | 'finanzas' | 'mantenimiento' | 'agenda' | 'general'

export const AREAS: Record<Area, string> = {
  comunicacion: 'Comunicación',
  operacion: 'Operación',
  finanzas: 'Finanzas',
  mantenimiento: 'Mantenimiento',
  agenda: 'Agenda',
  general: 'General',
}

/** El rol de un socio: de qué se ocupa y dónde se cruza con los demás. Es la regla para repartir tareas. */
export interface FichaSocio {
  /** El rol en una línea. */
  rol: string
  resumen: string
  seOcupa: { titulo: string; detalle: string }[]
  cruces: string[]
}

export interface Socio {
  id: string
  nombre: string
  area: Area
  esAdmin: boolean
  ficha?: FichaSocio | null
}

export type EstadoTarea = 'propuesta' | 'en_curso' | 'hecha' | 'descartada'

export interface Movimiento {
  cuando: string
  por: string
  que: string
  reunionId?: string
}

export interface Tarea {
  id: string
  titulo: string
  responsableId: string
  creadorId: string
  area: Area
  /** AAAA-MM-DD. Vacío mientras es una propuesta sin aceptar. */
  fechaCompromiso: string | null
  estado: EstadoTarea
  hechaEl: string | null
  nocheId: string | null
  /** Clave del paso de plantilla que la generó, si viene de un checklist. */
  paso: string | null
  /** 'yamandu': la armó el agente sin que la pidiera un socio. */
  origen: 'manual' | 'checklist' | 'oyente' | 'rutina' | 'yamandu'
  creadaEl: string
  historial: Movimiento[]
}

export type Formato = 'el_muro' | 'club' | 'superclub' | 'mamita' | 'coproduccion' | 'privado' | 'otro'

export const FORMATOS: Record<Formato, string> = {
  el_muro: 'El Muro',
  club: 'Club',
  superclub: 'SuperClub',
  mamita: 'Mamita Querida',
  coproduccion: 'Coproducción',
  privado: 'Privado',
  otro: 'Otro',
}

export type Ingreso = 'lista' | 'ticket' | 'puerta' | 'libre'

export const INGRESOS: Record<Ingreso, string> = {
  lista: 'Lista',
  ticket: 'Ticket',
  puerta: 'Puerta',
  libre: 'Libre',
}

export type EstadoNoche = 'idea' | 'confirmada' | 'publicada' | 'realizada' | 'cancelada'

export const ESTADOS_NOCHE: Record<EstadoNoche, string> = {
  idea: 'Idea',
  confirmada: 'Confirmada',
  publicada: 'Publicada',
  realizada: 'Realizada',
  cancelada: 'Cancelada',
}

export interface Artista {
  nombre: string
  instagram: string
}

export interface Noche {
  id: string
  dia: string
  titulo: string
  formato: Formato | null
  estado: EstadoNoche
  line: Artista[]
  horarios: string
  ingreso: Ingreso | null
  precios: string
  pressKit: string
  sponsors: string
  acuerdo: string
  notas: string
  asistencia: number | null
  ventaBarra: number | null
  ventaEntradas: number | null
  costoArtista: number | null
}

export interface PasoPlantilla {
  clave: string
  titulo: string
  responsableId: string
  area: Area
  /** Días respecto de la noche. Negativo = antes, positivo = después. */
  dias: number
  /** Formatos a los que aplica. Vacío = todos. */
  formatos: Formato[]
  /** Falso cuando se quitó de la preparación. No se borra: las tareas viejas lo siguen nombrando. */
  activo?: boolean
}

export interface Reunion {
  id: string
  dia: string
  asistentes: string[]
  cerrada: boolean
  cerradaEl: string | null
  notas: string
  /** Lo que no se trató y siguió para la reunión siguiente. Se anota al cerrar el acta. */
  pasaron?: { temas: string[]; tareas: string[] }
}

export interface Decision {
  id: string
  /** Vacío = tomada fuera de reunión; aparece en el repaso de la siguiente. */
  reunionId: string | null
  texto: string
  responsableId: string | null
  dia: string
  creadaPor: string
  tipo: 'decision' | 'aviso'
  /** Solo para temas a definir: 'pasa' = no se trató y sigue para la próxima reunión; 'tratado' = ya se habló. */
  estadoTema?: 'pasa' | 'tratado' | null
}

export type TipoPropuesta = 'tarea_nueva' | 'tarea_cumplida' | 'dato_fecha' | 'decision' | 'pago' | 'aviso' | 'responsable'

export const TIPOS_PROPUESTA: Record<TipoPropuesta, string> = {
  tarea_nueva: 'Tarea nueva',
  tarea_cumplida: 'Tarea cumplida',
  dato_fecha: 'Dato de una fecha',
  decision: 'Decisión',
  pago: 'Pago',
  aviso: 'Aviso',
  responsable: 'Cambio de responsable',
}

/** Campos de una fecha que el asistente puede proponer cambiar. */
export const CAMPOS_FECHA = ['titulo', 'formato', 'horarios', 'ingreso', 'precios', 'line', 'notas', 'costoArtista', 'asistencia'] as const
export type CampoFecha = (typeof CAMPOS_FECHA)[number]

export interface DatosPropuesta {
  /** Para un cambio de responsable: el paso de la plantilla que cambia de manos. */
  pasoClave?: string | null
  titulo?: string | null
  responsableId?: string | null
  fecha?: string | null
  tareaId?: string | null
  nocheDia?: string | null
  campo?: CampoFecha | null
  valor?: string | null
  texto?: string | null
  aQuien?: string | null
  monto?: number | null
  medio?: string | null
  unidad?: string | null
  /** Para un movimiento de plata: si sale o entra, y si ya se hizo. */
  movimiento?: 'egreso' | 'ingreso' | null
  estadoPago?: 'hecho' | 'pendiente' | null
  vence?: string | null
  comprobante?: string | null
  comprobanteNombre?: string | null
}

/** Algo que el asistente entendió del grupo. No entra al panel hasta que un socio lo confirma. */
export interface Propuesta {
  id: string
  tipo: TipoPropuesta
  resumen: string
  cita: string
  /** Id del socio que lo dijo, o su nombre si no es socio. */
  dijo: string
  dichoEl: string
  confianza: 'alta' | 'a_confirmar'
  duda: string
  datos: DatosPropuesta
  estado: 'pendiente' | 'confirmada' | 'descartada'
  resueltaPor: string | null
  resueltaEl: string | null
  creadaEl: string
}

export interface Pago {
  id: string
  dia: string
  aQuien: string
  monto: number
  medio: string
  pagoSocioId: string | null
  unidad: string
  nota: string
  propuestaId: string | null
  creadoPor: string
  /** Plata que sale o que entra. Los pagos cargados antes de esta sección son egresos. */
  tipo?: 'egreso' | 'ingreso'
  /** "pendiente": todavía no se pagó o no se cobró. */
  estado?: 'hecho' | 'pendiente'
  /** Para los pendientes: cuándo hay que pagarlo o cuándo se espera cobrarlo. */
  vence?: string | null
  /** Dónde quedó guardado el remito, la factura o el comprobante. */
  comprobante?: string | null
  comprobanteNombre?: string | null
}

export type EstadoSugerencia = 'nueva' | 'en_curso' | 'hecha' | 'descartada'

export const ESTADOS_SUGERENCIA: Record<EstadoSugerencia, string> = {
  nueva: 'Anotada',
  en_curso: 'En camino',
  hecha: 'Ya está en el panel',
  descartada: 'No va por ahora',
}

/** Algo que un socio necesita del panel. Las ven todos; el administrador marca qué se va sumando. */
export interface Sugerencia {
  id: string
  socioId: string
  texto: string
  estado: EstadoSugerencia
  /** Comentario del administrador al resolverla. */
  respuesta: string
  creadaEl: string
  resueltaEl: string | null
  /** De dónde salió: de un socio, del Claude de un socio o de la revisión diaria. */
  origen?: 'socio' | 'conector' | 'revision'
}

/** La última corrida de una parte del sistema (oyente, Fudo, listas…): cuándo fue y cómo le fue. */
export interface Salud {
  id: string
  /** Momento exacto, en horario universal. */
  cuando: string
  ok: boolean
  detalle: string
  partes: { nombre: string; ok: boolean; detalle?: string }[]
}

/** Algo que el agente aprendió hablando con un socio. Lo comparten los cinco. */
export interface Recuerdo {
  id: string
  texto: string
  socioId: string
  creadaEl: string
}

/** Un acreedor o un renglón de gasto dentro de la foto de finanzas. */
export interface RenglonFoto { nombre: string; monto: number }

/** Los números generales del bar a una fecha, como los lleva quien maneja las finanzas. En pesos. */
export interface FotoDatos {
  ventas: { mes: string; neto: number }[]
  /** Lo que se va por mes: fijos, sueldos y otros gastos. */
  gastos: RenglonFoto[]
  /** Lo que queda por mes para bajar deuda. */
  queda: number
  /** Plata en las cuentas. */
  liquidez: number
  deuda: { rubro: string; total: number; items: RenglonFoto[] }[]
  /** Compromisos que todavía no vencieron y no están en la deuda. */
  futuras: RenglonFoto[]
  /** Lo que los socios fueron corrigiendo a mano sobre esta foto. */
  correcciones?: { cuando: string; por: string; que: string }[]
}

/** Una foto de las finanzas. La que vale es la de fecha más nueva. */
export interface FotoFinanzas {
  id: string
  dia: string
  fuente: string
  datos: FotoDatos
  socioId: string
  creadoEl: string
}

/** El consejo que Yamandú le deja al equipo cada día en Inicio. Uno por día. */
export interface Consejo {
  id: string
  dia: string
  texto: string
  socioId: string
  creadoEl: string
}

/** Algo que un socio hace siempre. Genera una tarea por vez, con fecha. */
export interface Rutina {
  id: string
  titulo: string
  responsableId: string
  frecuencia: 'semanal' | 'mensual'
  /** Semanal: 0 domingo a 6 sábado. Mensual: día del mes, de 1 a 28. */
  dia: number
  activa: boolean
  creadaEl: string
}

export const BLOQUES = {
  aconseja: 'Yamandú aconseja',
  escuchado: 'El asistente escuchó',
  pedidos: 'Te pidieron esto',
  semana: 'La semana de los cinco',
  fechas: 'Próximas fechas',
  mio: 'Lo tuyo',
  plata: 'Pagos y cobros que vienen',
} as const
export type Bloque = keyof typeof BLOQUES

export const SECCIONES = { inicio: 'Inicio', tareas: 'Tareas', fechas: 'Fechas', reunion: 'Reunión', plata: 'Finanzas', socios: 'Socios', ideas: 'Desarrollo' } as const
export type SeccionPanel = keyof typeof SECCIONES

/** Cómo ve el panel cada socio. Una lista vacía quiere decir "como viene de fábrica". */
export interface Preferencia {
  /** El id del socio. */
  id: string
  inicio: Bloque[]
  secciones: SeccionPanel[]
  escuchado: TipoPropuesta[]
}

/** Tickets de un evento de Passline. "Emitidos" incluye cortesías. Solo cantidades. */
export interface EventoPassline {
  id: string
  dia: string
  nombre: string
  emitidos: number
  aforo: number
  venta: number
  validados: number
  estado: string
  leidoEl: string
}

/** Lo vendido en el bar en una noche, leído de Fudo. Solo sumas. */
export interface VentaNoche {
  id: string
  dia: string
  ventas: number
  abiertas: number
  personas: number
  total: number
  cobrado: number
  medios: { nombre: string; total: number }[]
  productos: { nombre: string; cantidad: number; total: number }[]
  leidoEl: string
}

/** Cuánta gente se anotó en un evento de la app de listas. Solo cantidades. */
export interface ListaEvento {
  id: string
  dia: string
  nombre: string
  anotados: number
  ingresaron: number
  leidoEl: string
}

/** Un archivo que ya está en la carpeta privada pero todavía no pertenece a nada. */
export interface ArchivoSubido {
  id: string
  ruta: string
  nombre: string
  tipo: string
}

export type DestinoAdjunto = 'noche' | 'tarea' | 'decision' | 'pago'

/** Una foto o un archivo sumado a una fecha, una tarea, una decisión o un pago. */
export interface Adjunto extends ArchivoSubido {
  destino: DestinoAdjunto
  destinoId: string
  socioId: string
  creadoEl: string
  quitado: boolean
}

export interface Datos {
  socios: Socio[]
  tareas: Tarea[]
  noches: Noche[]
  plantilla: PasoPlantilla[]
  reuniones: Reunion[]
  decisiones: Decision[]
  propuestas: Propuesta[]
  pagos: Pago[]
  sugerencias: Sugerencia[]
  memoria: Recuerdo[]
  consejos: Consejo[]
  rutinas: Rutina[]
  preferencias: Preferencia[]
  listas: ListaEvento[]
  adjuntos: Adjunto[]
  finanzas: FotoFinanzas[]
  fudo: VentaNoche[]
  passline: EventoPassline[]
  salud: Salud[]
}

export type Tabla = 'tareas' | 'noches' | 'plantilla' | 'reuniones' | 'decisiones' | 'propuestas' | 'pagos' | 'sugerencias' | 'memoria' | 'consejos' | 'rutinas' | 'preferencias' | 'listas' | 'adjuntos' | 'finanzas' | 'fudo' | 'passline' | 'salud'
