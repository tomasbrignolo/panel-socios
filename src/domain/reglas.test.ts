import { describe, expect, it } from 'vitest'
import { ejecutarHerramienta } from '../asistente/herramientas'
import {
  ErrorRegla,
  actaDe,
  actasPorMes,
  marcarTema,
  temasDeReunion,
  textoLista,
  crearSugerencia,
  responderSugerencia,
  abrirReunion,
  aceptarTarea,
  cancelarNoche,
  cerrarReunion,
  confirmarPropuesta,
  descartarPropuesta,
  deudaPlata,
  cambiarResponsablePaso,
  lineDeTexto,
  propuestasAutomaticas,
  tableroFinanzas,
  textoParaTablero,
  crearDecision,
  crearTarea,
  datosFaltantes,
  esVencida,
  fichaCompleta,
  generarChecklist,
  generarNoches,
  lunesDe,
  marcarHecha,
  moverNoche,
  nocheVacia,
  porFecha,
  repasoReunion,
  reprogramarAntes,
  resolverVencida,
  resumenSemana,
  situacionNoche,
  sumarDias,
} from './reglas'
import type { Datos, Decision, Noche, Pago, PasoPlantilla, Propuesta, Reunion, Socio, Tarea } from './types'

const AHORA = '2026-11-20T10:00:00'
const HOY = '2026-11-20' // viernes

const socios: Socio[] = [
  { id: 'tomas', nombre: 'Tomás', area: 'comunicacion', esAdmin: true },
  { id: 'fabri', nombre: 'Fabri', area: 'operacion', esAdmin: false },
]

const plantilla: PasoPlantilla[] = [
  { clave: 'line', titulo: 'Line cerrado', responsableId: 'fabri', area: 'agenda', dias: -14, formatos: [] },
  { clave: 'piezas', titulo: 'Piezas publicadas', responsableId: 'tomas', area: 'comunicacion', dias: -7, formatos: [] },
  { clave: 'ticket', titulo: 'Evento en ticketera', responsableId: 'fabri', area: 'operacion', dias: -10, formatos: ['superclub'] },
  { clave: 'numeros', titulo: 'Números cargados', responsableId: 'fabri', area: 'finanzas', dias: 2, formatos: [] },
]

function propia(fecha: string | null = '2026-11-25'): Tarea {
  return crearTarea(
    { titulo: 'Publicar agenda', responsableId: 'tomas', creadorId: 'tomas', area: 'comunicacion', fechaCompromiso: fecha },
    AHORA,
  )
}

function nocheCompleta(dia = '2026-12-12'): Noche {
  return {
    ...nocheVacia(dia),
    formato: 'superclub',
    line: [{ nombre: 'Artista', instagram: '@artista' }],
    horarios: '23:59 a 6',
    ingreso: 'ticket',
    precios: 'Lote 1',
    pressKit: 'https://ejemplo.com/kit',
  }
}

function datos(parcial: Partial<Datos> = {}): Datos {
  return { socios, tareas: [], noches: [], plantilla, reuniones: [], decisiones: [], propuestas: [], pagos: [], sugerencias: [], memoria: [], consejos: [], rutinas: [], preferencias: [], listas: [], adjuntos: [], finanzas: [], fudo: [], passline: [], salud: [], ...parcial }
}

describe('fechas', () => {
  it('suma días cruzando de mes y de año', () => {
    expect(sumarDias('2026-11-28', 5)).toBe('2026-12-03')
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01')
    expect(sumarDias('2026-12-12', -14)).toBe('2026-11-28')
  })
  it('encuentra el lunes de la semana, también desde un domingo', () => {
    expect(lunesDe('2026-11-20')).toBe('2026-11-16')
    expect(lunesDe('2026-11-22')).toBe('2026-11-16')
    expect(lunesDe('2026-11-16')).toBe('2026-11-16')
  })
})

describe('regla 1: el que recibe la tarea pone la fecha', () => {
  it('una tarea propia con fecha nace en curso', () => {
    const t = propia()
    expect(t.estado).toBe('en_curso')
    expect(t.fechaCompromiso).toBe('2026-11-25')
  })
  it('una tarea para otro nace como propuesta y sin fecha, aunque se le pase una', () => {
    const t = crearTarea(
      { titulo: 'Cerrar line', responsableId: 'fabri', creadorId: 'tomas', area: 'agenda', fechaCompromiso: '2026-11-22' },
      AHORA,
    )
    expect(t.estado).toBe('propuesta')
    expect(t.fechaCompromiso).toBeNull()
  })
  it('solo el responsable la acepta, y con fecha', () => {
    const t = crearTarea({ titulo: 'Cerrar line', responsableId: 'fabri', creadorId: 'tomas', area: 'agenda' }, AHORA)
    expect(() => aceptarTarea(t, 'tomas', '2026-11-22', AHORA)).toThrow(ErrorRegla)
    expect(() => aceptarTarea(t, 'fabri', '', AHORA)).toThrow(ErrorRegla)
    const aceptada = aceptarTarea(t, 'fabri', '2026-11-22', AHORA)
    expect(aceptada.estado).toBe('en_curso')
    expect(aceptada.fechaCompromiso).toBe('2026-11-22')
  })
  it('no acepta un título vacío', () => {
    expect(() => crearTarea({ titulo: '   ', responsableId: 'tomas', creadorId: 'tomas', area: 'general' }, AHORA)).toThrow(ErrorRegla)
  })
})

describe('marcar como hecha', () => {
  it('solo quien tiene la tarea la marca', () => {
    const t = propia()
    expect(() => marcarHecha(t, 'fabri', AHORA)).toThrow(ErrorRegla)
    const hecha = marcarHecha(t, 'tomas', AHORA)
    expect(hecha.estado).toBe('hecha')
    expect(hecha.hechaEl).toBe(HOY)
  })
  it('una propuesta sin fecha no se puede marcar', () => {
    const t = crearTarea({ titulo: 'Algo', responsableId: 'fabri', creadorId: 'tomas', area: 'general' }, AHORA)
    expect(() => marcarHecha(t, 'fabri', AHORA)).toThrow(ErrorRegla)
  })
})

describe('regla 2: lo vencido se resuelve en reunión', () => {
  const vencida = () => propia('2026-11-18')

  it('una tarea sin fecha no cuenta como vencida', () => {
    const t = crearTarea({ titulo: 'Algo', responsableId: 'tomas', creadorId: 'tomas', area: 'general' }, AHORA)
    expect(t.fechaCompromiso).toBeNull()
    expect(esVencida(t, HOY)).toBe(false)
  })
  it('vence al día siguiente del compromiso, no el mismo día', () => {
    expect(esVencida(propia(HOY), HOY)).toBe(false)
    expect(esVencida(propia('2026-11-19'), HOY)).toBe(true)
  })
  it('el responsable no puede correr la fecha de una vencida por su cuenta', () => {
    expect(() => reprogramarAntes(vencida(), 'tomas', '2026-11-30', HOY, AHORA)).toThrow(/reunión/)
  })
  it('sí puede correr la fecha antes de que venza', () => {
    expect(reprogramarAntes(propia(), 'tomas', '2026-11-30', HOY, AHORA).fechaCompromiso).toBe('2026-11-30')
  })
  it('sin reunión no se resuelve, ni siquiera siendo administrador', () => {
    expect(() => resolverVencida(vencida(), { tipo: 'descartar', reunionId: '', por: 'tomas' }, HOY, AHORA)).toThrow(/reunión/)
  })
  it('en reunión se reprograma, se reasigna con fecha o se descarta', () => {
    const r = { reunionId: 'r1', por: 'tomas' }
    expect(resolverVencida(vencida(), { ...r, tipo: 'reprogramar', fecha: '2026-11-27' }, HOY, AHORA).fechaCompromiso).toBe('2026-11-27')
    const pasada = resolverVencida(vencida(), { ...r, tipo: 'reasignar', responsableId: 'fabri', fecha: '2026-11-27' }, HOY, AHORA)
    expect(pasada.responsableId).toBe('fabri')
    expect(resolverVencida(vencida(), { ...r, tipo: 'descartar' }, HOY, AHORA).estado).toBe('descartada')
  })
  it('no acepta reprogramar para una fecha que ya pasó', () => {
    expect(() =>
      resolverVencida(vencida(), { tipo: 'reprogramar', reunionId: 'r1', por: 'tomas', fecha: '2026-11-19' }, HOY, AHORA),
    ).toThrow(ErrorRegla)
  })
  it('deja anotado en el historial en qué reunión se resolvió', () => {
    const t = resolverVencida(vencida(), { tipo: 'descartar', reunionId: 'r1', por: 'fabri' }, HOY, AHORA)
    expect(t.historial.at(-1)).toMatchObject({ reunionId: 'r1', por: 'fabri' })
  })
  it('no se resuelve contra una reunión ya cerrada', () => {
    const cerrada: Reunion = { id: 'r1', dia: HOY, asistentes: ['tomas'], cerrada: true, cerradaEl: AHORA, notas: '' }
    expect(() => resolverVencida(vencida(), { tipo: 'descartar', reunionId: 'r1', por: 'tomas' }, HOY, AHORA, cerrada)).toThrow(/cerrada/)
  })
})

describe('checklist de una fecha', () => {
  it('genera los pasos que aplican al formato, en curso y con plazo relativo', () => {
    const n = nocheCompleta('2026-12-12')
    const pasos = generarChecklist(n, plantilla, [], AHORA)
    expect(pasos.map((p) => p.paso)).toEqual(['line', 'piezas', 'ticket', 'numeros'])
    expect(pasos.every((p) => p.estado === 'en_curso' && p.nocheId === n.id)).toBe(true)
    expect(pasos.find((p) => p.paso === 'line')!.fechaCompromiso).toBe('2026-11-28')
    expect(pasos.find((p) => p.paso === 'numeros')!.fechaCompromiso).toBe('2026-12-14')
  })
  it('si la fecha se carga con poca anticipación, los pasos previos vencen hoy y no nacen vencidos', () => {
    const n = nocheCompleta('2026-11-27') // a 7 días: el line "vencía" el 13/11
    const pasos = generarChecklist(n, plantilla, [], AHORA)
    expect(pasos.find((p) => p.paso === 'line')!.fechaCompromiso).toBe(HOY)
    expect(pasos.some((p) => esVencida(p, HOY))).toBe(false)
  })
  it('no incluye pasos de otro formato', () => {
    const n = { ...nocheCompleta(), formato: 'el_muro' as const }
    expect(generarChecklist(n, plantilla, [], AHORA).map((p) => p.paso)).not.toContain('ticket')
  })
  it('no duplica pasos que ya existen', () => {
    const n = nocheCompleta()
    const primera = generarChecklist(n, plantilla, [], AHORA)
    expect(generarChecklist(n, plantilla, primera, AHORA)).toHaveLength(0)
  })
})

describe('cambios en una fecha', () => {
  it('al cambiar de día recalcula los pasos pendientes y no toca los hechos', () => {
    const n = nocheCompleta('2026-12-12')
    const pasos = generarChecklist(n, plantilla, [], AHORA)
    const line = marcarHecha(pasos[0], 'fabri', AHORA)
    const tareas = [line, ...pasos.slice(1)]
    const { noche, tareas: cambiadas } = moverNoche(n, '2026-12-19', tareas, plantilla, AHORA, 'tomas')
    expect(noche.dia).toBe('2026-12-19')
    expect(cambiadas.map((t) => t.paso)).toEqual(['piezas', 'ticket', 'numeros'])
    expect(cambiadas.find((t) => t.paso === 'piezas')!.fechaCompromiso).toBe('2026-12-12')
  })
  it('al cancelar descarta los pasos pendientes y conserva los hechos', () => {
    const n = nocheCompleta()
    const pasos = generarChecklist(n, plantilla, [], AHORA)
    const tareas = [marcarHecha(pasos[0], 'fabri', AHORA), ...pasos.slice(1)]
    const { noche, tareas: cambiadas } = cancelarNoche(n, tareas, AHORA, 'tomas')
    expect(noche.estado).toBe('cancelada')
    expect(cambiadas).toHaveLength(3)
    expect(cambiadas.every((t) => t.estado === 'descartada')).toBe(true)
  })
})

describe('estado de una fecha', () => {
  it('la ficha está completa con formato, line, horarios, ingreso, precios y press kit', () => {
    expect(fichaCompleta(nocheCompleta())).toBe(true)
    expect(datosFaltantes(nocheVacia('2026-12-05'))).toEqual(['formato', 'line', 'horarios', 'sistema de ingreso', 'precios', 'press kit'])
  })
  it('con ingreso libre no pide precios', () => {
    const n = { ...nocheCompleta(), ingreso: 'libre' as const, precios: '' }
    expect(fichaCompleta(n)).toBe(true)
  })
  it('un nombre de artista en blanco no cuenta como line', () => {
    const n = { ...nocheCompleta(), line: [{ nombre: '  ', instagram: '' }] }
    expect(datosFaltantes(n)).toContain('line')
  })
  it('distingue sin programa, faltan cosas y lista', () => {
    expect(situacionNoche(nocheVacia('2026-12-05'), [], HOY)).toBe('sin_programa')
    const conAlgo = { ...nocheVacia('2026-12-05'), formato: 'club' as const }
    expect(situacionNoche(conAlgo, [], HOY)).toBe('faltan')
    expect(situacionNoche(nocheCompleta(), [], HOY)).toBe('lista')
  })
  it('una ficha completa con un paso vencido no está lista', () => {
    const n = nocheCompleta('2026-11-28')
    const pasos = generarChecklist(n, plantilla, [], AHORA)
    expect(situacionNoche(n, pasos, '2026-11-22')).toBe('faltan')
  })
  it('una noche pasada o cancelada no reclama nada', () => {
    expect(situacionNoche(nocheVacia('2026-11-14'), [], HOY)).toBe('realizada')
    expect(situacionNoche({ ...nocheCompleta(), estado: 'cancelada' }, [], HOY)).toBe('cancelada')
  })
})

describe('calendario', () => {
  it('crea los viernes y sábados que faltan, sin duplicar', () => {
    const existentes = [nocheVacia('2026-11-21')]
    const nuevas = generarNoches(HOY, 2, existentes)
    expect(nuevas.map((n) => n.dia)).toEqual(['2026-11-20', '2026-11-27', '2026-11-28'])
    expect(generarNoches(HOY, 2, [...existentes, ...nuevas])).toHaveLength(0)
  })
})

describe('semana y reunión', () => {
  it('ordena las tareas sin fecha al final', () => {
    const sinFecha = crearTarea({ titulo: 'A', responsableId: 'fabri', creadorId: 'tomas', area: 'general' }, AHORA)
    expect([sinFecha, propia()].sort(porFecha)[1]).toBe(sinFecha)
  })
  it('resume la semana por socio', () => {
    const hecha = marcarHecha(propia('2026-11-19'), 'tomas', AHORA)
    const vencida = propia('2026-11-18')
    const futura = propia('2026-12-10')
    const r = resumenSemana(datos({ tareas: [hecha, vencida, futura] }), HOY)
    const tomas = r.find((x) => x.socio.id === 'tomas')!
    expect(tomas.total).toBe(2)
    expect(tomas.hechas).toBe(1)
    expect(tomas.vencidas).toBe(1)
    expect(r.find((x) => x.socio.id === 'fabri')!.total).toBe(0)
  })
  it('el repaso junta cumplidas, vencidas, fechas próximas y decisiones sueltas', () => {
    const suelta = crearDecision({ texto: 'No abrimos el 06/12', reunion: null, creadaPor: 'fabri' }, HOY)
    const d = datos({
      tareas: [marcarHecha(propia('2026-11-19'), 'tomas', AHORA), propia('2026-11-18')],
      noches: [nocheVacia('2026-11-28'), nocheVacia('2027-03-06')],
      decisiones: [suelta],
    })
    const r = repasoReunion(d, HOY)
    expect(r.porSocio[0].cumplidas).toHaveLength(1)
    expect(r.porSocio[0].vencidas).toHaveLength(1)
    expect(r.noches.map((x) => x.noche.dia)).toEqual(['2026-11-28'])
    expect(r.noches[0].situacion).toBe('sin_programa')
    expect(r.fueraDeReunion).toHaveLength(1)
  })
  it('no abre dos reuniones a la vez', () => {
    const r = abrirReunion(datos(), HOY)
    expect(() => abrirReunion(datos({ reuniones: [r] }), HOY)).toThrow(ErrorRegla)
  })
  it('el acta la cierra el administrador y con asistentes', () => {
    const r: Reunion = { ...abrirReunion(datos(), HOY), asistentes: ['tomas', 'fabri'] }
    expect(() => cerrarReunion(r, socios[1], datos(), HOY, AHORA)).toThrow(/administrador/)
    expect(() => cerrarReunion({ ...r, asistentes: [] }, socios[0], datos(), HOY, AHORA)).toThrow(/quiénes/)
    const c = cerrarReunion(r, socios[0], datos(), HOY, AHORA)
    expect(c.reunion.cerrada).toBe(true)
    expect(c.reunion.pasaron).toEqual({ temas: [], tareas: [] })
    expect(c.decisiones).toEqual([])
  })
  it('lo que no se trató pasa a la reunión siguiente y no se pierde', () => {
    const r1: Reunion = { ...abrirReunion(datos(), HOY), id: 'r1', asistentes: ['tomas'] }
    const tema = (id: string, extra: Partial<Decision> = {}): Decision => ({ ...crearDecision({ texto: id, reunion: r1, creadaPor: 'tomas', tipo: 'aviso' }, HOY), id, ...extra })
    const viejo = tema('viejo', { dia: sumarDias(HOY, -10) })
    const vencida = propia('2026-11-18')
    let d = datos({ reuniones: [r1], decisiones: [tema('a'), tema('b'), viejo], tareas: [vencida] })
    // Lo fresco se ve; lo viejo que nadie pasó, no.
    expect(temasDeReunion(d, r1, HOY).pendientes.map((x) => x.id).sort()).toEqual(['a', 'b'])
    // Se trata uno: queda en la reunión y deja de estar pendiente.
    d = { ...d, decisiones: d.decisiones.map((x) => (x.id === 'a' ? marcarTema(x, r1, true) : x)) }
    expect(temasDeReunion(d, r1, HOY).tratados.map((x) => x.id)).toEqual(['a'])
    // Al cerrar, el que no se trató y la tarea vencida pasan, y el acta lo deja anotado.
    const c = cerrarReunion(r1, socios[0], d, HOY, AHORA)
    expect(c.reunion.pasaron).toEqual({ temas: ['b'], tareas: [vencida.id] })
    expect(c.decisiones).toEqual([expect.objectContaining({ id: 'b', reunionId: null, estadoTema: 'pasa' })])
    d = { ...d, reuniones: [c.reunion], decisiones: d.decisiones.map((x) => c.decisiones.find((y) => y.id === x.id) ?? x) }
    const acta = actaDe(d, c.reunion)
    expect(acta.tratados.map((x) => x.id)).toEqual(['a'])
    expect(acta.temasQuePasaron.map((x) => x.id)).toEqual(['b'])
    expect(acta.tareasQuePasaron.map((x) => x.id)).toEqual([vencida.id])
    // La reunión siguiente lo trae aunque hayan pasado semanas, y sigue pasando hasta que se trate.
    const despues = sumarDias(HOY, 30)
    const r2: Reunion = { ...abrirReunion(d, despues), id: 'r2', asistentes: ['tomas'] }
    d = { ...d, reuniones: [c.reunion, r2] }
    expect(temasDeReunion(d, r2, despues).pendientes.map((x) => x.id)).toEqual(['b'])
    expect(cerrarReunion(r2, socios[0], d, despues, AHORA).reunion.pasaron?.temas).toEqual(['b'])
    d = { ...d, decisiones: d.decisiones.map((x) => (x.id === 'b' ? marcarTema(x, r2, true) : x)) }
    expect(temasDeReunion(d, r2, despues).pendientes).toEqual([])
    expect(cerrarReunion(r2, socios[0], d, despues, AHORA).reunion.pasaron?.temas).toEqual([])
    // El acta vieja sigue mostrando lo que pasó en su momento.
    expect(actaDe(d, c.reunion).temasQuePasaron.map((x) => x.id)).toEqual(['b'])
  })
  it('las actas cerradas se ordenan por año y por mes, de la más nueva a la más vieja', () => {
    const acta = (id: string, dia: string, cerrada = true): Reunion => ({ id, dia, asistentes: ['tomas'], cerrada, cerradaEl: cerrada ? AHORA : null, notas: '' })
    const d = datos({ reuniones: [acta('a', '2026-12-28'), acta('b', '2026-12-29'), acta('c', '2026-11-18'), acta('d', '2027-01-05'), acta('abierta', '2027-01-12', false)] })
    expect(actasPorMes(d).map((a) => [a.anio, a.meses.map((m) => [m.mes, m.actas.map((r) => r.id)])])).toEqual([
      ['2027', [['2027-01', ['d']]]],
      ['2026', [['2026-12', ['b', 'a']], ['2026-11', ['c']]]],
    ])
  })
  it('una reunión cerrada no admite decisiones nuevas', () => {
    const cerrada: Reunion = { id: 'r1', dia: HOY, asistentes: ['tomas'], cerrada: true, cerradaEl: AHORA, notas: '' }
    expect(() => crearDecision({ texto: 'Algo', reunion: cerrada, creadaPor: 'tomas' }, HOY)).toThrow(/cerrada/)
    expect(() => crearDecision({ texto: ' ', reunion: null, creadaPor: 'tomas' }, HOY)).toThrow(ErrorRegla)
  })
})

describe('propuestas del asistente', () => {
  const base: Propuesta = {
    id: 'p1', tipo: 'tarea_nueva', resumen: 'Cerrar line', cita: 'yo cierro el line', dijo: 'fabri', dichoEl: '2026-11-20T10:00:00',
    confianza: 'alta', duda: '', datos: {}, estado: 'pendiente', resueltaPor: null, resueltaEl: null, creadaEl: AHORA,
  }
  const tomas = socios[0]
  const fabri = socios[1]

  it('una tarea que alguien se autoasigna en el grupo entra en curso, con su fecha', () => {
    const p = { ...base, datos: { titulo: 'Cerrar el line', responsableId: 'fabri', fecha: '2026-11-24' } }
    const c = confirmarPropuesta(p, datos({ propuestas: [p] }), tomas, HOY, AHORA)
    expect(c.tareas![0]).toMatchObject({ responsableId: 'fabri', creadorId: 'fabri', estado: 'en_curso', fechaCompromiso: '2026-11-24', origen: 'oyente' })
    expect(c.propuestas[0]).toMatchObject({ estado: 'confirmada', resueltaPor: 'tomas' })
  })
  it('una tarea que alguien le pide a otro respeta la regla 1: queda sin fecha', () => {
    const p = { ...base, datos: { titulo: 'Publicar agenda', responsableId: 'tomas', fecha: '2026-11-24' } }
    const t = confirmarPropuesta(p, datos(), fabri, HOY, AHORA).tareas![0]
    expect(t.estado).toBe('propuesta')
    expect(t.fechaCompromiso).toBeNull()
  })
  it('sin responsable conocido no crea nada', () => {
    expect(() => confirmarPropuesta({ ...base, datos: { titulo: 'Algo', responsableId: 'nadie' } }, datos(), tomas, HOY, AHORA)).toThrow(ErrorRegla)
  })
  it('una tarea cumplida solo la confirma quien la tiene', () => {
    const t = propia()
    const p: Propuesta = { ...base, tipo: 'tarea_cumplida', dijo: 'tomas', datos: { tareaId: t.id } }
    expect(() => confirmarPropuesta(p, datos({ tareas: [t] }), fabri, HOY, AHORA)).toThrow(/Solo quien tiene/)
    expect(confirmarPropuesta(p, datos({ tareas: [t] }), tomas, HOY, AHORA).tareas![0].estado).toBe('hecha')
  })
  it('una tarea vencida que ya se hizo la cierra su responsable al confirmar, y nadie más', () => {
    const t = propia('2026-11-18')
    const p: Propuesta = { ...base, tipo: 'tarea_cumplida', datos: { tareaId: t.id } }
    expect(() => confirmarPropuesta(p, datos({ tareas: [t] }), fabri, HOY, AHORA)).toThrow(/Solo quien tiene/)
    const c = confirmarPropuesta(p, datos({ tareas: [t] }), tomas, HOY, AHORA)
    expect(c.tareas![0]).toMatchObject({ id: t.id, estado: 'hecha' })
    expect(c.propuestas[0].estado).toBe('confirmada')
  })
  it('un dato de fecha se aplica a la ficha, y crea la noche si no existía', () => {
    const p: Propuesta = { ...base, tipo: 'dato_fecha', datos: { nocheDia: '2026-12-10', campo: 'horarios', valor: '21 a 1' } }
    const n = confirmarPropuesta(p, datos(), tomas, HOY, AHORA).noches![0]
    expect(n).toMatchObject({ id: 'n_2026-12-10', dia: '2026-12-10', horarios: '21 a 1' })
  })
  it('un line dictado se separa en artistas', () => {
    const p: Propuesta = { ...base, tipo: 'dato_fecha', datos: { nocheDia: '2026-12-11', campo: 'line', valor: 'Tomi Poncio y Nico Masset, Zuqui' } }
    expect(confirmarPropuesta(p, datos(), tomas, HOY, AHORA).noches![0].line.map((a) => a.nombre)).toEqual(['Tomi Poncio', 'Nico Masset', 'Zuqui'])
  })
  it('un dato de fecha incompleto o con un campo no permitido se rechaza', () => {
    const mal = (d: Propuesta['datos']) => () => confirmarPropuesta({ ...base, tipo: 'dato_fecha', datos: d }, datos(), tomas, HOY, AHORA)
    expect(mal({ campo: 'horarios', valor: '21' })).toThrow(ErrorRegla)
    expect(mal({ nocheDia: '2026-12-10', campo: 'estado' as never, valor: 'x' })).toThrow(ErrorRegla)
    expect(mal({ nocheDia: '2026-12-10', campo: 'horarios', valor: '  ' })).toThrow(ErrorRegla)
  })
  it('una decisión fuera de reunión queda suelta para la próxima', () => {
    const p: Propuesta = { ...base, tipo: 'decision', datos: { texto: 'No abrimos el 25/12' } }
    expect(confirmarPropuesta(p, datos(), tomas, HOY, AHORA).decisiones![0]).toMatchObject({ reunionId: null, texto: 'No abrimos el 25/12', creadaPor: 'fabri' })
  })
  it('un pago necesita monto y destinatario', () => {
    const p: Propuesta = { ...base, tipo: 'pago', datos: { aQuien: 'Proveedor', monto: 500000, medio: 'transferencia' } }
    expect(confirmarPropuesta(p, datos(), tomas, HOY, AHORA).pagos![0]).toMatchObject({ aQuien: 'Proveedor', monto: 500000, pagoSocioId: 'fabri', dia: '2026-11-20' })
    expect(() => confirmarPropuesta({ ...p, datos: { aQuien: 'Proveedor' } }, datos(), tomas, HOY, AHORA)).toThrow(/monto/)
    expect(() => confirmarPropuesta({ ...p, datos: { monto: 100 } }, datos(), tomas, HOY, AHORA)).toThrow(/a quién/)
  })
  it('una propuesta resuelta no se vuelve a aplicar', () => {
    const d = descartarPropuesta(base, 'tomas', AHORA).propuestas[0]
    expect(d.estado).toBe('descartada')
    expect(() => confirmarPropuesta(d, datos(), tomas, HOY, AHORA)).toThrow(/ya fue resuelta/)
  })
})

describe('sugerencias para el panel', () => {
  const tomas = socios[0]
  const fabri = socios[1]
  it('cualquiera anota y solo el administrador marca el estado', () => {
    const s = crearSugerencia('  Ver los pagos de la semana  ', 'fabri', AHORA)
    expect(s).toMatchObject({ socioId: 'fabri', texto: 'Ver los pagos de la semana', estado: 'nueva' })
    expect(() => responderSugerencia(s, fabri, 'hecha', '', AHORA)).toThrow(/administrador/)
    expect(responderSugerencia(s, tomas, 'hecha', 'Listo', AHORA)).toMatchObject({ estado: 'hecha', respuesta: 'Listo', resueltaEl: AHORA })
  })
  it('quien la escribió puede retirarla', () => {
    const s = crearSugerencia('Algo', 'fabri', AHORA)
    expect(responderSugerencia(s, fabri, 'descartada', '', AHORA).estado).toBe('descartada')
  })
  it('no acepta una sugerencia vacía', () => {
    expect(() => crearSugerencia('   ', 'fabri', AHORA)).toThrow(ErrorRegla)
  })
})

describe('acciones del asistente', () => {
  const fabri = socios[1]
  const entorno = (parcial: Partial<Datos> = {}) => ({ datos: datos(parcial), yo: fabri, hoy: HOY, ahora: AHORA })
  it('una tarea para otro queda como propuesta sin fecha, aunque el asistente mande una', () => {
    const r = ejecutarHerramienta('crear_tarea', { titulo: 'Revisar el aire', responsable_id: 'tomas', fecha: '2099-01-01' }, entorno())
    expect(r.cambios.tareas![0]).toMatchObject({ responsableId: 'tomas', creadorId: 'fabri', estado: 'propuesta', fechaCompromiso: null })
  })
  it('no marca como hecha la tarea de otro', () => {
    const t = crearTarea({ titulo: 'x', responsableId: 'tomas', creadorId: 'tomas', area: 'comunicacion', fechaCompromiso: '2099-01-01' }, AHORA)
    expect(() => ejecutarHerramienta('marcar_tarea_hecha', { tarea_id: t.id }, entorno({ tareas: [t] }))).toThrow(/Solo quien tiene/)
  })
  it('una vencida que ya se hizo se puede cerrar por chat, pero no cambiarle la fecha', () => {
    const t = { ...crearTarea({ titulo: 'x', responsableId: 'fabri', creadorId: 'fabri', area: 'operacion', fechaCompromiso: '2020-01-01' }, AHORA) }
    expect(ejecutarHerramienta('marcar_tarea_hecha', { tarea_id: t.id }, entorno({ tareas: [t] })).cambios.tareas![0].estado).toBe('hecha')
    expect(() => ejecutarHerramienta('poner_fecha_tarea', { tarea_id: t.id, fecha: '2099-01-01' }, entorno({ tareas: [t] }))).toThrow(ErrorRegla)
  })
  it('rechaza formatos y acciones que no existen', () => {
    expect(() => ejecutarHerramienta('cargar_dato_fecha', { dia: '2099-01-02', campo: 'formato', valor: 'rave' }, entorno())).toThrow(/Formato desconocido/)
    expect(() => ejecutarHerramienta('borrar_todo', {}, entorno())).toThrow(ErrorRegla)
  })
  it('anota una sugerencia a nombre de quien habla', () => {
    const r = ejecutarHerramienta('anotar_sugerencia', { texto: 'Subir remitos' }, entorno())
    expect(r.cambios.sugerencias![0]).toMatchObject({ socioId: 'fabri', texto: 'Subir remitos' })
  })
})

describe('deuda para el tablero', () => {
  const p = (x: Partial<Pago>): Pago => ({ id: Math.random().toString(36), dia: '2026-12-01', aQuien: 'X', monto: 0, medio: '', pagoSocioId: null, unidad: 'ARS', nota: '', propuestaId: null, creadoPor: 'tomas', ...x })
  const pagos = [
    p({ aQuien: 'Visconti', monto: 1500000, estado: 'pendiente', vence: '2026-12-10' }),
    p({ aQuien: ' visconti ', monto: 500000, estado: 'pendiente', vence: '2026-11-30' }),
    p({ aQuien: 'Contador', monto: 3000000, estado: 'pendiente', vence: '2026-12-20' }),
    p({ aQuien: 'Cumpleaños', monto: 200000, estado: 'pendiente', tipo: 'ingreso', vence: '2026-12-08' }),
    p({ aQuien: 'La Previa', monto: 400000, medio: 'Efectivo', dia: '2026-12-02' }),
    p({ aQuien: 'Barra', monto: 900000, tipo: 'ingreso', dia: '2026-12-03' }),
    p({ aQuien: 'Total', monto: 100000, medio: 'Galicia', dia: '2026-11-20' }),
  ]

  it('junta los pendientes por acreedor y separa lo vencido', () => {
    const d = deudaPlata(pagos, '2026-12-04')
    expect(d.total).toBe(5000000)
    expect(d.vencido).toBe(500000)
    expect(d.acreedores.map((a) => a.nombre)).toEqual(['Contador', 'Visconti'])
    expect(d.acreedores[1]).toMatchObject({ total: 2000000, vencido: 500000, proximo: '2026-12-10', cantidad: 2 })
  })

  it('arma el mes por mes y de dónde salió este mes', () => {
    const d = deudaPlata(pagos, '2026-12-04')
    expect(d.meses).toEqual([
      { mes: '2026-12', entro: 900000, salio: 400000, saldo: 500000 },
      { mes: '2026-11', entro: 0, salio: 100000, saldo: -100000 },
    ])
    expect(d.fuentes).toEqual([{ medio: 'Efectivo', total: 400000 }])
  })

  it('arma el tablero de finanzas', () => {
    const t = tableroFinanzas(pagos, '2026-12-04')
    expect(t).toMatchObject({ entro: 900000, salio: 500000, saldo: 400000, deuda: 5000000, vencido: 500000, aCobrar: 200000, posicion: -4400000, tope: 900000, movimientos: 3, desde: '2026-11-20' })
    expect(t.meses.map((m) => m.mes)).toEqual(['2026-11', '2026-12'])
    expect(t.pagados[0]).toEqual({ nombre: 'La Previa', total: 400000, cantidad: 1 })
    expect(t.origenes).toEqual([{ nombre: 'Barra', total: 900000, cantidad: 1 }])
    expect(t.medios.map((m) => m.nombre)).toEqual(['Efectivo', 'Galicia'])
    expect(tableroFinanzas([], '2026-12-04')).toMatchObject({ saldo: 0, posicion: 0, meses: [], desde: null })
  })

  it('arma el texto para pegar en el tablero', () => {
    const texto = textoParaTablero(pagos, '2026-12-04')
    expect(texto).toContain('al 04/12/2026')
    expect(texto).toContain('DEUDA PENDIENTE: $5.000.000 (vencido: $500.000)')
    expect(texto).toContain('- Visconti: $2.000.000 · vencido $500.000 · próximo vencimiento 10/12/2026 · 2 pendientes')
    expect(texto).toContain('- diciembre 2026: entró $900.000 · salió $400.000 · saldo $500.000')
  })
})

describe('quién se ocupa de cada paso', () => {
  const socios: Socio[] = [
    { id: 'tomas', nombre: 'Tomás', area: 'comunicacion', esAdmin: true },
    { id: 'fabri', nombre: 'Fabri', area: 'operacion', esAdmin: false },
  ]
  const paso: PasoPlantilla = { clave: 'cobertura', titulo: 'Cobertura de foto y video contratada', responsableId: 'tomas', area: 'comunicacion', dias: -5, formatos: [] }
  const tarea = (x: Partial<Tarea>): Tarea => ({ id: 't1', titulo: 'Cobertura', responsableId: 'tomas', creadorId: 'tomas', area: 'comunicacion', fechaCompromiso: '2026-12-20', estado: 'en_curso', hechaEl: null, nocheId: null, paso: 'cobertura', origen: 'checklist', creadaEl: '2026-12-01T10:00:00', historial: [], ...x })
  const base = (tareas: Tarea[]): Datos => ({ socios, tareas, noches: [], plantilla: [paso], reuniones: [], decisiones: [], propuestas: [], pagos: [], sugerencias: [], memoria: [], consejos: [], rutinas: [], preferencias: [], listas: [], adjuntos: [], finanzas: [], fudo: [], passline: [], salud: [] })
  const ahora = '2026-12-04T12:00:00'

  it('pasárselo a otro queda pendiente hasta que lo acepte', () => {
    const datos = base([tarea({})])
    const c = cambiarResponsablePaso('cobertura', 'fabri', 'Lo contrata Fabri', datos, socios[0], '2026-12-04', ahora)
    expect(c.aplicado).toBe(false)
    expect(c.plantilla).toBeUndefined()
    expect(c.propuestas[0]).toMatchObject({ tipo: 'responsable', estado: 'pendiente', dijo: 'tomas', datos: { pasoClave: 'cobertura', responsableId: 'fabri' } })

    const conPropuesta = { ...datos, propuestas: c.propuestas }
    expect(() => confirmarPropuesta(c.propuestas[0], conPropuesta, socios[0], '2026-12-04', ahora)).toThrow(/Fabri/)
    expect(() => cambiarResponsablePaso('cobertura', 'fabri', '', conPropuesta, socios[0], '2026-12-04', ahora)).toThrow(/pendiente/)

    const r = confirmarPropuesta(c.propuestas[0], conPropuesta, socios[1], '2026-12-04', ahora)
    expect(r.plantilla![0]).toMatchObject({ clave: 'cobertura', responsableId: 'fabri', area: 'operacion' })
    expect(r.tareas![0]).toMatchObject({ id: 't1', responsableId: 'fabri' })
  })

  it('tomar un paso es inmediato y no arrastra las tareas vencidas', () => {
    const datos = base([tarea({}), tarea({ id: 't2', fechaCompromiso: '2026-12-01' }), tarea({ id: 't3', estado: 'hecha' })])
    const c = cambiarResponsablePaso('cobertura', 'fabri', '', datos, socios[1], '2026-12-04', ahora)
    expect(c.aplicado).toBe(true)
    expect(c.propuestas).toEqual([])
    expect(c.tareas!.map((t) => t.id)).toEqual(['t1'])
  })
})

describe('el agente carga plata', () => {
  it('carga un pendiente con vencimiento', () => {
    const yo: Socio = { id: 'tincho', nombre: 'Tincho', area: 'finanzas', esAdmin: false }
    const datos = { socios: [yo], tareas: [], noches: [], plantilla: [], reuniones: [], decisiones: [], propuestas: [], pagos: [], sugerencias: [], memoria: [], consejos: [], rutinas: [], preferencias: [], listas: [], adjuntos: [], finanzas: [], fudo: [], passline: [], salud: [] } as Datos
    const r = ejecutarHerramienta('cargar_movimiento', { tipo: 'egreso', estado: 'pendiente', a_quien: 'Visconti', monto: 1500000, fecha: '2026-12-10', medio: '', nota: 'Cuota' }, { datos, yo, hoy: '2026-12-04', ahora: '2026-12-04T12:00:00' })
    expect(r.cambios.pagos![0]).toMatchObject({ aQuien: 'Visconti', monto: 1500000, estado: 'pendiente', vence: '2026-12-10', tipo: 'egreso' })
  })
})

describe('anotados en las listas', () => {
  const l = (dia: string, anotados: number, ingresaron: number) => ({ id: `${dia}${anotados}`, dia, nombre: '', anotados, ingresaron, leidoEl: '' })
  const d = { listas: [l('2026-12-18', 167, 0), l('2026-12-11', 300, 81), l('2026-12-04', 87, 27), l('2026-12-04', 44, 0), l('2026-11-28', 41, 0)] } as unknown as Datos
  it('suma los eventos del día y no confunde "sin marcar" con "no fue nadie"', () => {
    expect(textoLista(d, '2026-12-18', '2026-12-17')).toBe('167 en lista')
    expect(textoLista(d, '2026-12-11', '2026-12-17')).toBe('300 en lista, 81 ingresaron')
    expect(textoLista(d, '2026-12-04', '2026-12-17')).toBe('131 en lista, 27 ingresaron')
    expect(textoLista(d, '2026-11-28', '2026-12-17')).toBe('41 en lista, ingresos sin marcar')
    expect(textoLista(d, '2026-12-19', '2026-12-17')).toBe('')
  })
})

describe('lo publicado completa las fichas solo', () => {
  it('lee el line con el Instagram de cada artista', () => {
    expect(lineDeTexto('Lolu Menayed (@lolumenayed), BF y Zappa (zappa.dj)')).toEqual([
      { nombre: 'Lolu Menayed', instagram: '@lolumenayed' },
      { nombre: 'BF', instagram: '' },
      { nombre: 'Zappa', instagram: '@zappa.dj' },
    ])
  })

  it('lo que se escucha entra solo, también lo dudoso; la plata nunca espera y el historial se filtra por período', async () => {
    const p = (x: Partial<Propuesta>): Propuesta => ({ id: 'a', tipo: 'dato_fecha', resumen: '', cita: '', dijo: 'Web', dichoEl: '2026-12-19T10:00:00', confianza: 'alta', duda: '', datos: {}, estado: 'pendiente', resueltaPor: null, resueltaEl: null, creadaEl: '', ...x })
    const pago = (id: string, monto: number, extra: object = {}) => p({ id, tipo: 'pago', dijo: 'tincho', datos: { monto, aQuien: 'Proveedor', movimiento: 'egreso', fecha: '2026-12-18', ...extra } })
    const base = datos()
    const d = { ...base, pagos: [{ ...base.pagos[0], monto: 5000, tipo: 'egreso' as const, dia: '2026-12-17' }], propuestas: [
      p({ id: 'web' }), p({ id: 'duda', confianza: 'a_confirmar' }), p({ id: 'vieja', estado: 'confirmada' }),
      p({ id: 'cumplida', tipo: 'tarea_cumplida' }), p({ id: 'aviso', tipo: 'aviso', dijo: 'tincho' }),
      pago('pago', 9000), pago('repetido', 5000), pago('almas', 7000, { unidad: 'almas' }),
      { ...pago('pagoDudoso', 80000), confianza: 'a_confirmar' as const }, { ...pago('grandeDudoso', 2500000), confianza: 'a_confirmar' as const }, pago('grandeSeguro', 3000000),
    ] }
    const { entraSola, sobraSola, conAvisoDeParecido, historialPlata } = await import('./reglas')
    const otro = pago('otroNombre', 5000, { aQuien: 'Ferretería' })
    const e = { ...d, pagos: [{ ...d.pagos[0], aQuien: 'Proveedor' }], propuestas: [...d.propuestas, otro, pago('sinMonto', 0)] }
    expect(e.propuestas.filter((x) => entraSola(x, e)).map((x) => x.id).sort()).toEqual(['aviso', 'duda', 'grandeDudoso', 'grandeSeguro', 'otroNombre', 'pago', 'pagoDudoso', 'web'])
    // La plata nunca queda esperando: lo que no entra se descarta solo.
    expect(e.propuestas.filter((x) => sobraSola(x, e)).map((x) => x.id).sort()).toEqual(['almas', 'repetido', 'sinMonto'])
    expect(propuestasAutomaticas(e).filter((x) => x.tipo === 'pago')).toHaveLength(8)
    expect(conAvisoDeParecido(otro, e).confianza).toBe('a_confirmar')
    expect(conAvisoDeParecido(e.propuestas.find((x) => x.id === 'pago')!, e).confianza).toBe('alta')

    const g = (id: string, dia: string, monto: number, tipo: 'ingreso' | 'egreso', estado: 'hecho' | 'pendiente' = 'hecho') => ({ ...base.pagos[0], id, dia, monto, tipo, estado })
    const pagos = [g('hoy', '2026-12-21', 100, 'egreso'), g('semana', '2026-12-16', 200, 'ingreso'), g('mes', '2026-11-25', 400, 'egreso'), g('viejo', '2026-01-10', 800, 'egreso'), g('falta', '2026-12-20', 999, 'egreso', 'pendiente')]
    expect(historialPlata(pagos, '2026-12-21', 'dia').lista.map((x) => x.id)).toEqual(['hoy'])
    expect(historialPlata(pagos, '2026-12-21', 'semana')).toMatchObject({ entro: 200, salio: 100 })
    expect(historialPlata(pagos, '2026-12-21', 'mes').lista.map((x) => x.id)).toEqual(['hoy', 'semana', 'mes'])
    expect(historialPlata(pagos, '2026-12-21', 'todo').lista).toHaveLength(4)
})
})

describe('barra por mes según Fudo', () => {
  it('suma por mes solo lo posterior a la última venta de la foto', async () => {
    const { barraPorMes } = await import('./reglas')
    const fudo = [
      { dia: '2026-10-31', total: 100 },
      { dia: '2026-11-07', total: 200 },
      { dia: '2026-11-28', total: 300 },
      { dia: '2026-12-20', total: 50 },
      { dia: '2026-12-21', total: 0 },
    ]
    expect(barraPorMes(fudo, '2026-10')).toEqual([
      { mes: '2026-11', total: 500, noches: 2, hasta: '2026-11-28' },
      { mes: '2026-12', total: 50, noches: 1, hasta: '2026-12-20' },
    ])
  })
})

describe('lo que se facturó en una noche', () => {
  it('suma barra, tickets por la web y puerta, y dice qué falta', async () => {
    const { facturadoNoche, nocheVacia } = await import('./reglas')
    const n = nocheVacia('2026-12-12')
    const fudo = [{ dia: '2026-12-12', total: 8000 }] as never
    const passline = [
      { dia: '2026-12-12', nombre: 'Sab 12 Dic - Super Club', venta: 1500 },
      { dia: '2026-12-12', nombre: 'Yamandu Audio Club - DICIEMBRE', venta: 999 },
    ] as never
    expect(facturadoNoche(n, { fudo, passline })).toEqual({ barra: 8000, web: 1500, puerta: null, total: 9500, falta: ['puerta'] })
    expect(facturadoNoche({ ...n, ventaEntradas: 500 }, { fudo, passline })).toMatchObject({ puerta: 500, total: 10000, falta: [] })
    expect(facturadoNoche({ ...n, ventaBarra: 70 }, { fudo: [], passline: [] })).toEqual({ barra: 70, web: null, puerta: null, total: 70, falta: ['tickets por la web', 'puerta'] })
  })
})

describe('estado del sistema', () => {
  it('dice qué corrió bien, qué falló, qué está atrasado y qué nunca dejó registro', async () => {
    const { estadoSistema, cuandoCorrio } = await import('./reglas')
    const ahora = '2026-12-22T15:00:00.000Z'
    const s = (id: string, cuando: string, ok = true) => ({ id, cuando, ok, detalle: '', partes: [] })
    const r = estadoSistema({ salud: [s('whatsapp', '2026-12-22T01:00:00.000Z'), s('fudo', '2026-12-22T09:00:00.000Z', false), s('listas', '2026-12-19T01:00:00.000Z')], passline: [{ leidoEl: '2026-12-20T14:00:00' } as never] }, ahora)
    expect(Object.fromEntries(r.map((x) => [x.id, x.estado]))).toEqual({ whatsapp: 'bien', fudo: 'fallo', listas: 'atrasado', publicado: 'sin_registro', avisos: 'sin_registro', passline: 'a_pedido', revision: 'sin_registro' })
    expect(cuandoCorrio('2026-12-22T01:00:00.000Z', ahora)).toBe('ayer 22:00')
    expect(cuandoCorrio('2026-12-22T14:05:00.000Z', ahora)).toBe('hoy 11:05')
  })
})
