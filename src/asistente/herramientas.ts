import * as R from '../domain/reglas'
import { BLOQUES, FORMATOS, INGRESOS, SECCIONES, TIPOS_PROPUESTA, type Adjunto, type ArchivoSubido, type Datos, type FotoFinanzas, type Decision, type DestinoAdjunto, type Formato, type Ingreso, type Noche, type Pago, type PasoPlantilla, type Preferencia, type Propuesta, type Recuerdo, type Rutina, type Socio, type Sugerencia, type Tarea } from '../domain/types'

export interface Entorno {
  datos: Datos
  yo: Socio
  hoy: string
  ahora: string
  /** Lo que el socio mandó en esta charla y se puede adjuntar. */
  archivos?: ArchivoSubido[]
}

export interface Resultado {
  cambios: { finanzas?: FotoFinanzas[]; plantilla?: PasoPlantilla[]; tareas?: Tarea[]; noches?: Noche[]; decisiones?: Decision[]; pagos?: Pago[]; propuestas?: Propuesta[]; sugerencias?: Sugerencia[]; memoria?: Recuerdo[]; rutinas?: Rutina[]; preferencias?: Preferencia[]; adjuntos?: Adjunto[] }
  /** Filas que hay que sacar del panel. */
  quitar?: { pagos?: string[] }
  /** Lo que se le cuenta al asistente (y al socio) que quedó hecho. */
  texto: string
}

/** Acciones que piden un sí de quien habla antes de ejecutarse. */
export const PIDEN_CONFIRMAR: Record<string, (e: Record<string, unknown>, d: Datos) => string | null> = {
  corregir_movimiento: (e, d) => {
    if (e.accion !== 'quitar') return null
    const p = d.pagos.find((x) => x.id === e.movimiento_id)
    return p ? `¿Quitar de Finanzas el movimiento de ${p.aQuien} por ${plata(p.monto)} del ${R.fechaCorta(p.dia)}? No se puede deshacer.` : null
  },
  corregir_plata: (e, d) => {
    try {
      return `¿Corregir en Finanzas? ${R.prepararCorreccionFoto(correccionFoto(e), d).que}. Lo van a ver los cinco.`
    } catch {
      return null // el motivo le vuelve al asistente al ejecutarla
    }
  },
  cargar_foto_plata: (e, d) => {
    const rubros = (Array.isArray(e.deuda) ? e.deuda : []) as { items?: { monto?: unknown }[] }[]
    const total = rubros.reduce((n, r) => n + (Array.isArray(r?.items) ? r.items : []).reduce((m, i) => m + (Number(i?.monto) || 0), 0), 0)
    const antes = R.fotoVigente(d)
    return `¿Cargar en Finanzas los números al ${R.fechaCorta(String(e.dia))}? Deuda total ${plata(total)}${antes ? ` (la foto del ${R.fechaCorta(antes.dia)} decía ${plata(R.totalDeuda(antes.datos))})` : ''}. Lo van a ver los cinco.`
  },
  cancelar_fecha: (e) => `¿Cancelar la fecha del ${R.fechaCorta(String(e.dia))}? Sus pasos pendientes se descartan.`,
  cambiar_tarea: (e, d) => (e.accion === 'descartar' ? `¿Descartar la tarea "${d.tareas.find((t) => t.id === e.tarea_id)?.titulo ?? ''}"?` : null),
  cambiar_paso: (e, d) =>
    e.accion === 'quitar' ? `¿Quitar "${d.plantilla.find((p) => p.clave === e.paso_clave)?.titulo ?? ''}" de la preparación de todas las fechas? Sus tareas pendientes se descartan; las vencidas quedan para la reunión.` : null,
}

const plata = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`
const DIA = /^\d{4}-\d{2}-\d{2}$/
const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']
const sinTildes = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const cadena = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

function dia(v: unknown, que: string): string {
  const d = cadena(v)
  if (!DIA.test(d) || Number.isNaN(Date.parse(d))) throw new R.ErrorRegla(`${que} tiene que venir como AAAA-MM-DD.`)
  return d
}

/**
 * Traduce un pedido del asistente a cambios del panel. Usa las mismas reglas que
 * los botones: si una regla lo frena, el motivo vuelve al asistente como error.
 */
export function ejecutarHerramienta(nombre: string, entrada: unknown, { datos, yo, hoy, ahora, archivos = [] }: Entorno): Resultado {
  const e = (entrada && typeof entrada === 'object' ? entrada : {}) as Record<string, unknown>
  const socio = (id: unknown) => datos.socios.find((s) => s.id === id)
  const tarea = (id: unknown) => {
    const t = datos.tareas.find((x) => x.id === id)
    if (!t) throw new R.ErrorRegla('No existe una tarea con ese id.')
    return t
  }

  const archivo = (id: unknown) => {
    const a = archivos.find((x) => x.id === id)
    if (!a) throw new R.ErrorRegla('Ese archivo no está en esta charla. Hay que mandarlo de nuevo.')
    return a
  }

  switch (nombre) {
    case 'crear_tarea': {
      const para = socio(e.responsable_id)
      if (!para) throw new R.ErrorRegla('No existe ese socio.')
      const fecha = e.fecha ? dia(e.fecha, 'La fecha') : null
      if (fecha && fecha < hoy) throw new R.ErrorRegla('La fecha de compromiso no puede ser anterior a hoy.')
      const t = R.crearTarea({ titulo: cadena(e.titulo), responsableId: para.id, creadorId: yo.id, area: para.area, fechaCompromiso: fecha }, ahora)
      const texto =
        t.estado === 'en_curso'
          ? `Tarea creada para ${R.fechaCorta(t.fechaCompromiso)}: "${t.titulo}" (id ${t.id}).`
          : para.id === yo.id
            ? `Tarea anotada sin fecha: "${t.titulo}" (id ${t.id}). Falta que le ponga fecha.`
            : `Quedó como propuesta para ${para.nombre}: "${t.titulo}" (id ${t.id}). La fecha la pone ${para.nombre}.`
      return { cambios: { tareas: [t] }, texto }
    }
    case 'marcar_tarea_hecha': {
      const t = tarea(e.tarea_id)
      return { cambios: { tareas: [R.marcarHecha(t, yo.id, ahora)] }, texto: `Marcada como hecha: "${t.titulo}".` }
    }
    case 'poner_fecha_tarea': {
      const t = tarea(e.tarea_id)
      const fecha = dia(e.fecha, 'La fecha')
      if (fecha < hoy) throw new R.ErrorRegla('La fecha de compromiso no puede ser anterior a hoy.')
      const nueva = t.estado === 'propuesta' ? R.aceptarTarea(t, yo.id, fecha, ahora) : R.reprogramarAntes(t, yo.id, fecha, hoy, ahora)
      return { cambios: { tareas: [nueva] }, texto: `"${t.titulo}" quedó para ${R.fechaCorta(fecha)}.` }
    }
    case 'cargar_dato_fecha': {
      const d = dia(e.dia, 'El día')
      const campo = cadena(e.campo)
      const valor = cadena(e.valor)
      const noche = datos.noches.find((n) => n.dia === d) ?? R.nocheVacia(d)
      if (noche.estado === 'cancelada') throw new R.ErrorRegla('Esa fecha está cancelada.')
      let nueva: Noche
      if (campo === 'line') {
        nueva = { ...noche, line: valor.split(/\s*[,·]\s*|\s+y\s+/).filter(Boolean).map((nombre) => ({ nombre, instagram: '' })) }
      } else if (campo === 'formato') {
        if (valor && !(valor in FORMATOS)) throw new R.ErrorRegla(`Formato desconocido. Opciones: ${Object.keys(FORMATOS).join(', ')}.`)
        nueva = { ...noche, formato: (valor || null) as Formato | null }
      } else if (campo === 'ingreso') {
        if (valor && !(valor in INGRESOS)) throw new R.ErrorRegla(`Ingreso desconocido. Opciones: ${Object.keys(INGRESOS).join(', ')}.`)
        nueva = { ...noche, ingreso: (valor || null) as Ingreso | null }
      } else if (campo === 'notas') {
        nueva = { ...noche, notas: valor && noche.notas ? `${noche.notas}\n${valor}` : valor }
      } else if (campo === 'titulo' || campo === 'horarios' || campo === 'precios') {
        nueva = { ...noche, [campo]: valor }
      } else {
        throw new R.ErrorRegla('Ese dato de la fecha no se puede cargar desde el chat.')
      }
      const c = R.cambiosAlGuardarNoche(nueva, datos, yo.id, hoy, ahora)
      const pasos = c.tareas.length ? ` Se generaron ${c.tareas.length} pasos de preparación.` : ''
      return { cambios: c, texto: `Ficha del ${R.fechaCorta(d)} actualizada (${campo}).${pasos}` }
    }
    case 'cancelar_fecha': {
      const d = dia(e.dia, 'El día')
      const noche = datos.noches.find((n) => n.dia === d)
      if (!noche || !R.tieneProgramar(noche)) throw new R.ErrorRegla('Ese día no tiene una fecha cargada.')
      const c = R.cancelarNoche(noche, datos.tareas, ahora, yo.id)
      return { cambios: { noches: [c.noche], tareas: c.tareas }, texto: `Fecha del ${R.fechaCorta(d)} cancelada.` }
    }
    case 'anotar_decision': {
      const responsable = socio(e.responsable_id)?.id ?? null
      const tipo = e.tipo === 'aviso' ? 'aviso' : 'decision'
      const reunion = R.reunionAbierta(datos)
      const dec = R.crearDecision({ texto: cadena(e.texto), reunion, responsableId: responsable, creadaPor: yo.id, tipo }, hoy)
      return {
        cambios: { decisiones: [dec] },
        texto: `${reunion ? 'Anotado en el acta de la reunión abierta.' : 'Anotado. Va a aparecer en el repaso de la próxima reunión.'} (id ${dec.id})`,
      }
    }
    case 'resolver_propuesta': {
      const p = datos.propuestas.find((x) => x.id === e.propuesta_id)
      if (!p) throw new R.ErrorRegla('No existe una propuesta con ese id.')
      if (e.accion === 'descartar') return { cambios: R.descartarPropuesta(p, yo.id, ahora), texto: `Descartada: "${p.resumen}".` }
      return { cambios: R.confirmarPropuesta(p, datos, yo, hoy, ahora), texto: `Confirmada y cargada en el panel: "${p.resumen}".` }
    }
    case 'cambiar_responsable_paso': {
      const { aplicado, ...cambios } = R.cambiarResponsablePaso(cadena(e.paso_clave), cadena(e.nuevo_responsable_id), cadena(e.motivo), datos, yo, hoy, ahora)
      const paso = datos.plantilla.find((x) => x.clave === e.paso_clave)!
      const nuevo = socio(e.nuevo_responsable_id)!
      const pasadas = cambios.tareas?.length ? ` Se le pasaron ${cambios.tareas.length} tareas abiertas de ese paso.` : ''
      return {
        cambios,
        texto: aplicado
          ? `Listo: "${paso.titulo}" ahora está a cargo de ${nuevo.nombre} en todas las fechas.${pasadas}`
          : `Quedó pendiente: "${paso.titulo}" pasa a ${nuevo.nombre} cuando ${nuevo.nombre} lo acepte. Lo va a ver al entrar al panel. Hasta entonces sigue como estaba.`,
      }
    }
    case 'cambiar_tarea': {
      const t = tarea(e.tarea_id)
      const valor = cadena(e.valor)
      if (e.accion === 'renombrar') return { cambios: { tareas: [R.renombrarTarea(t, yo.id, valor, hoy, ahora)] }, texto: `"${t.titulo}" ahora se llama "${valor}".` }
      if (e.accion === 'pasar') {
        const nuevo = socio(valor)
        return { cambios: { tareas: [R.pasarTarea(t, yo.id, nuevo, hoy, ahora)] }, texto: `"${t.titulo}" pasó a ${nuevo?.nombre}, sin fecha. La fecha la pone ${nuevo?.nombre}.` }
      }
      if (e.accion === 'descartar') return { cambios: { tareas: [R.descartarTarea(t, yo.id, hoy, ahora)] }, texto: `Descartada: "${t.titulo}".` }
      throw new R.ErrorRegla('No entendí qué cambiarle a la tarea.')
    }
    case 'agregar_paso': {
      const formatos = (Array.isArray(e.formatos) ? e.formatos : []) as Formato[]
      if (formatos.some((f) => !Object.hasOwn(FORMATOS, f))) throw new R.ErrorRegla(`Formato desconocido. Opciones: ${Object.keys(FORMATOS).join(', ')}.`)
      const { paso, ...cambios } = R.agregarPaso({ titulo: cadena(e.titulo), dias: Number(e.dias), formatos }, datos, yo, hoy, ahora)
      return { cambios, texto: `Paso nuevo en la preparación de las fechas, a cargo de ${yo.nombre}: "${paso.titulo}" (id ${paso.clave}). Se sumó a ${cambios.tareas.length} fechas ya cargadas.` }
    }
    case 'cambiar_paso': {
      const valor = cadena(e.valor)
      const cambio = e.accion === 'renombrar' ? { titulo: valor } : e.accion === 'plazo' ? { dias: valor ? Number(valor) : NaN } : e.accion === 'quitar' ? { quitar: true } : null
      if (!cambio) throw new R.ErrorRegla('No entendí qué cambiarle al paso.')
      const { paso, ...cambios } = R.cambiarPaso(cadena(e.paso_clave), cambio, datos, yo, hoy, ahora)
      const que = e.accion === 'quitar' ? 'ya no está en la preparación de las fechas' : e.accion === 'plazo' ? `ahora va ${paso.dias < 0 ? `${-paso.dias} días antes` : paso.dias === 0 ? 'el mismo día' : `${paso.dias} días después`}` : 'quedó con ese nombre'
      return { cambios, texto: `"${paso.titulo}" ${que}. Tareas actualizadas: ${cambios.tareas.length}.` }
    }
    case 'crear_rutina': {
      const frecuencia = e.frecuencia === 'mensual' ? 'mensual' : 'semanal'
      const cuando = sinTildes(cadena(e.dia))
      const r = R.crearRutina({ titulo: cadena(e.titulo), frecuencia, dia: frecuencia === 'semanal' ? DIAS_SEMANA.indexOf(cuando) : Number(cuando) }, yo, ahora)
      const tareas = R.tareasDeRutinas({ ...datos, rutinas: [r] }, hoy, ahora)
      return { cambios: { rutinas: [r], tareas }, texto: `Rutina creada: "${r.titulo}", ${R.cadaCuanto(r)} (id ${r.id}). La tarea aparece sola en Tareas una semana antes.` }
    }
    case 'quitar_rutina': {
      const cambios = R.quitarRutina(cadena(e.rutina_id), datos, yo, hoy, ahora)
      return { cambios, texto: `Rutina quitada: "${cambios.rutinas[0].titulo}".` }
    }
    case 'configurar_tablero': {
      const lista = (v: unknown, opciones: object, que: string) => {
        const l = Array.isArray(v) ? v : []
        const mal = l.find((x) => typeof x !== 'string' || !Object.hasOwn(opciones, x))
        if (mal !== undefined) throw new R.ErrorRegla(`No existe "${mal}" en ${que}. Opciones: ${Object.keys(opciones).join(', ')}.`)
        return l
      }
      const p = { id: yo.id, inicio: lista(e.inicio, BLOQUES, 'Inicio'), secciones: lista(e.secciones, SECCIONES, 'el menú'), escuchado: lista(e.escuchado, TIPOS_PROPUESTA, 'lo escuchado') } as Preferencia
      const t = R.tableroDe({ ...datos, preferencias: [p] }, yo.id)
      const ve = t.escuchado.length ? t.escuchado.map((x) => TIPOS_PROPUESTA[x]).join(', ') : 'todo'
      return { cambios: { preferencias: [p] }, texto: `Tablero de ${yo.nombre} guardado. Inicio: ${t.inicio.map((b) => BLOQUES[b]).join(', ')}. Menú: ${t.secciones.map((x) => SECCIONES[x]).join(', ')}. De lo escuchado ve: ${ve}.` }
    }
    case 'cargar_movimiento': {
      const estado = e.estado === 'pendiente' ? 'pendiente' : 'hecho'
      const tipo = e.tipo === 'ingreso' ? 'ingreso' : 'egreso'
      const fecha = e.fecha ? dia(e.fecha, 'La fecha') : hoy
      const comprobante = e.archivo_id ? archivo(e.archivo_id) : null
      const p = R.crearMovimiento(
        { tipo, estado, aQuien: cadena(e.a_quien), monto: Number(e.monto), dia: fecha, vence: estado === 'pendiente' ? fecha : null, medio: cadena(e.medio), nota: cadena(e.nota), comprobante: comprobante?.ruta, comprobanteNombre: comprobante?.nombre },
        yo.id,
        hoy,
      )
      const que = tipo === 'ingreso' ? (estado === 'pendiente' ? 'A cobrar de' : 'Ingreso de') : estado === 'pendiente' ? 'A pagar a' : 'Egreso a'
      return { cambios: { pagos: [p] }, texto: `Cargado en Finanzas: ${que} ${p.aQuien} por $${p.monto.toLocaleString('es-AR')}${estado === 'pendiente' ? `, para el ${R.fechaCorta(fecha)}` : ''} (id ${p.id}). ${comprobante ? `Con su comprobante: ${comprobante.nombre}.` : 'Sin comprobante.'}` }
    }
    case 'corregir_movimiento': {
      const p = datos.pagos.find((x) => x.id === e.movimiento_id)
      if (!p) throw new R.ErrorRegla('No existe un movimiento con ese id.')
      if (e.accion === 'quitar') {
        return { cambios: { propuestas: R.quitarMovimiento(p, yo, datos, ahora) }, quitar: { pagos: [p.id] }, texto: `Quitado de Finanzas: ${p.aQuien} por ${plata(p.monto)}.` }
      }
      if (e.accion === 'dar_por_bueno') {
        const propuestas = R.verificarMovimiento(p, datos)
        return { cambios: { propuestas }, texto: propuestas.length ? `Listo: ${p.aQuien} por ${plata(p.monto)} quedó verificado.` : 'Ese movimiento ya estaba verificado.' }
      }
      const c = R.corregirMovimiento(
        p,
        { monto: e.monto == null ? null : Number(e.monto), aQuien: e.a_quien as string | null, dia: e.fecha ? dia(e.fecha, 'La fecha') : null, medio: e.medio as string | null, tipo: e.tipo as 'egreso' | 'ingreso' | null, estado: e.estado as 'hecho' | 'pendiente' | null, motivo: e.motivo as string | null },
        yo,
        datos,
        hoy,
      )
      return { cambios: { pagos: [c.pago], propuestas: c.propuestas }, texto: `Corregido en Finanzas (${c.pago.aQuien}): ${c.que}. Quedó anotado que lo corrigió ${yo.nombre}.` }
    }
    case 'corregir_plata': {
      const c = R.corregirFoto(correccionFoto(e), datos, yo, ahora)
      return { cambios: { finanzas: [c.foto] }, texto: `Corregido en los números generales de Finanzas: ${c.que}. Quedó anotado que lo corrigió ${yo.nombre}.` }
    }
    case 'cargar_foto_plata': {
      const antes = R.fotoVigente(datos)
      const f = R.cargarFoto(
        { dia: dia(e.dia, 'El día'), fuente: cadena(e.fuente), deuda: (Array.isArray(e.deuda) ? e.deuda : []) as R.NuevaFoto['deuda'], ventas: e.ventas as R.NuevaFoto['ventas'], gastos: e.gastos as R.NuevaFoto['gastos'], queda: e.queda as number | null, liquidez: e.liquidez as number | null, futuras: e.futuras as R.NuevaFoto['futuras'] },
        datos,
        yo,
        hoy,
        ahora,
      )
      const total = R.totalDeuda(f.datos)
      const diferencia = antes ? total - R.totalDeuda(antes.datos) : 0
      const contra = !antes ? '' : `; ${diferencia === 0 ? 'igual que' : diferencia < 0 ? `${plata(-diferencia)} menos que` : `${plata(diferencia)} más que`} la foto del ${R.fechaCorta(antes.dia)}`
      return {
        cambios: { finanzas: [f] },
        texto: `Números de Finanzas cargados al ${R.fechaCorta(f.dia)}: deuda total ${plata(total)} (${f.datos.deuda.map((r) => `${r.rubro} ${plata(r.total)}`).join(', ')})${contra}. Ya lo ven los cinco en Finanzas.`,
      }
    }
    case 'adjuntar_archivo': {
      const a = archivo(e.archivo_id)
      const destino = e.destino === 'fecha' ? 'noche' : cadena(e.destino)
      if (!['noche', 'tarea', 'decision', 'pago'].includes(destino)) throw new R.ErrorRegla('Se puede adjuntar a una fecha, una tarea, una decisión o un pago.')
      const id = destino === 'noche' ? (datos.noches.find((n) => n.dia === dia(e.destino_id, 'El día'))?.id ?? '') : cadena(e.destino_id)
      const cambios = R.adjuntar(a, destino as DestinoAdjunto, id, datos, yo.id, ahora)
      const donde = {
        noche: () => `la fecha del ${R.fechaCorta(cadena(e.destino_id))}`,
        tarea: () => `la tarea "${datos.tareas.find((t) => t.id === id)!.titulo}"`,
        decision: () => `la decisión "${datos.decisiones.find((x) => x.id === id)!.texto}"`,
        pago: () => `el movimiento de ${datos.pagos.find((x) => x.id === id)!.aQuien}`,
      }[destino as DestinoAdjunto]()
      return { cambios, texto: `${a.nombre} quedó adjunto a ${donde}.` }
    }
    case 'anotar_sugerencia': {
      const s = R.crearSugerencia(cadena(e.texto), yo.id, ahora)
      return { cambios: { sugerencias: [s] }, texto: 'Anotada en Desarrollo. Tomás la va a ver ahí.' }
    }
    case 'recordar': {
      const texto = cadena(e.texto)
      if (!texto) throw new R.ErrorRegla('No hay nada para recordar.')
      return { cambios: { memoria: [{ id: R.nuevoId('m'), texto, socioId: yo.id, creadaEl: ahora }] }, texto: 'Guardado en la memoria compartida.' }
    }
    default:
      throw new R.ErrorRegla('El panel no conoce esa acción.')
  }
}

function correccionFoto(e: Record<string, unknown>): R.CorreccionFoto {
  return {
    seccion: e.seccion as R.CorreccionFoto['seccion'],
    rubro: (e.rubro as string | null) ?? null,
    nombre: (e.nombre as string | null) ?? null,
    monto: e.monto == null ? null : Number(e.monto),
    nombreNuevo: (e.nombre_nuevo as string | null) ?? null,
  }
}
