import { describe, expect, it } from 'vitest'
import { HERRAMIENTAS } from '../../supabase/functions/asistente/nucleo'
import { datosIniciales, SOCIOS } from '../data/seed'
import * as R from '../domain/reglas'
import { BLOQUES, SECCIONES, TIPOS_PROPUESTA, type Datos, type Tabla } from '../domain/types'
import { estadoDelPanel } from './estado'
import { PIDEN_CONFIRMAR, ejecutarHerramienta } from './herramientas'

const HOY = '2026-12-17' // jueves
const AHORA = `${HOY}T10:00:00`
const de = (id: string) => SOCIOS.find((s) => s.id === id)!
const vacio = (): Datos => ({ ...datosIniciales(HOY), tareas: [], propuestas: [], noches: [{ ...R.nocheVacia('2026-12-26'), formato: 'club' }, { ...R.nocheVacia('2026-12-19'), formato: 'el_muro' }] })

/** Ejecuta y guarda, como hace el panel. */
function pedir(d: Datos, quien: string, nombre: string, entrada: unknown) {
  const r = ejecutarHerramienta(nombre, entrada, { datos: d, yo: de(quien), hoy: HOY, ahora: AHORA })
  for (const [t, filas] of Object.entries(r.cambios) as [Tabla, { id: string }[]][]) {
    const ids = new Set(filas.map((f) => f.id))
    ;(d as unknown as Record<string, { id: string }[]>)[t] = [...(d[t] as { id: string }[]).filter((x) => !ids.has((x as { clave?: string }).clave ?? x.id)), ...filas]
  }
  return r
}

describe('pasos por chat', () => {
  it('agregar, cambiar plazo, renombrar y quitar', () => {
    const d = vacio()
    pedir(d, 'fabri', 'agregar_paso', { titulo: 'Hielo pedido', dias: -3, formatos: [] })
    const clave = d.plantilla.find((p) => p.titulo === 'Hielo pedido')!.clave
    expect(d.tareas.map((t) => t.fechaCompromiso).sort()).toEqual([HOY, '2026-12-23'])
    pedir(d, 'fabri', 'cambiar_paso', { paso_clave: clave, accion: 'plazo', valor: '-2' })
    expect(d.tareas.map((t) => t.fechaCompromiso).sort()).toEqual([HOY, '2026-12-24'])
    pedir(d, 'fabri', 'cambiar_paso', { paso_clave: clave, accion: 'renombrar', valor: 'Hielo y vasos' })
    expect(d.tareas.every((t) => t.titulo === 'Hielo y vasos')).toBe(true)
    expect(() => pedir(d, 'berni', 'cambiar_paso', { paso_clave: clave, accion: 'quitar', valor: '' })).toThrow(/Fabri/)
    pedir(d, 'fabri', 'cambiar_paso', { paso_clave: clave, accion: 'quitar', valor: '' })
    expect(d.tareas.every((t) => t.estado === 'descartada')).toBe(true)
    expect(estadoDelPanel(d, HOY)).not.toContain(`[${clave}]`)
    expect(R.generarChecklist({ ...R.nocheVacia('2027-01-09'), formato: 'club' }, d.plantilla, [], AHORA).some((t) => t.paso === clave)).toBe(false)
  })
  it('un paso de un solo formato no va a las otras fechas, y un plazo vacío se rechaza', () => {
    const d = vacio()
    pedir(d, 'fabri', 'agregar_paso', { titulo: 'Lista impresa', dias: -1, formatos: ['el_muro'] })
    expect(d.tareas).toHaveLength(1)
    const clave = d.tareas[0].paso
    expect(() => pedir(d, 'fabri', 'cambiar_paso', { paso_clave: clave, accion: 'plazo', valor: '' })).toThrow(/plazo/)
  })
  it('quitar un paso no toca lo vencido', () => {
    const d = vacio()
    pedir(d, 'fabri', 'agregar_paso', { titulo: 'Hielo', dias: -3, formatos: [] })
    d.tareas[0].fechaCompromiso = '2026-12-10'
    pedir(d, 'fabri', 'cambiar_paso', { paso_clave: d.tareas[0].paso, accion: 'quitar', valor: '' })
    expect(d.tareas.map((t) => t.estado).sort()).toEqual(['descartada', 'en_curso'])
  })
})

describe('tareas por chat', () => {
  it('renombrar, pasar y descartar, solo las propias y no vencidas', () => {
    const d = vacio()
    pedir(d, 'berni', 'crear_tarea', { titulo: 'Arreglar luz', responsable_id: 'berni', fecha: '2026-12-20' })
    const id = d.tareas[0].id
    expect(() => pedir(d, 'fabri', 'cambiar_tarea', { tarea_id: id, accion: 'descartar', valor: '' })).toThrow(/quien la tiene/)
    pedir(d, 'berni', 'cambiar_tarea', { tarea_id: id, accion: 'renombrar', valor: 'Arreglar luces' })
    pedir(d, 'berni', 'cambiar_tarea', { tarea_id: id, accion: 'pasar', valor: 'fabri' })
    expect(d.tareas[0]).toMatchObject({ titulo: 'Arreglar luces', responsableId: 'fabri', estado: 'propuesta', fechaCompromiso: null })
    pedir(d, 'fabri', 'cambiar_tarea', { tarea_id: id, accion: 'descartar', valor: '' })
    expect(d.tareas[0].estado).toBe('descartada')
    const v = { ...d.tareas[0], estado: 'en_curso' as const, fechaCompromiso: '2026-12-01' }
    expect(() => R.pasarTarea(v, 'fabri', de('berni'), HOY, AHORA)).toThrow(/vencida/)
  })
  it('descartar y quitar piden confirmación; renombrar no', () => {
    const d = vacio()
    expect(PIDEN_CONFIRMAR.cambiar_tarea({ accion: 'descartar', tarea_id: 'x' }, d)).toMatch(/Descartar/)
    expect(PIDEN_CONFIRMAR.cambiar_tarea({ accion: 'renombrar', tarea_id: 'x' }, d)).toBeNull()
    expect(PIDEN_CONFIRMAR.cambiar_paso({ accion: 'quitar', paso_clave: 'line' }, d)).toMatch(/Line cerrado/)
  })
})

describe('rutinas', () => {
  it('genera una tarea por vez y no la repite', () => {
    const d = vacio()
    pedir(d, 'tincho', 'crear_rutina', { titulo: 'Arqueo', frecuencia: 'semanal', dia: 'Miércoles' })
    expect(d.tareas.map((t) => t.fechaCompromiso)).toEqual(['2026-12-23'])
    expect(R.tareasDeRutinas(d, HOY, AHORA)).toEqual([])
    // Vencida y sin hacer: no se apila otra.
    expect(R.tareasDeRutinas(d, '2026-12-28', AHORA)).toEqual([])
    d.tareas[0].estado = 'hecha'
    expect(R.tareasDeRutinas(d, '2026-12-23', AHORA).map((t) => t.fechaCompromiso)).toEqual(['2026-12-30'])
    expect(() => pedir(d, 'fabri', 'quitar_rutina', { rutina_id: d.rutinas[0].id })).toThrow(/quien la hace/)
    pedir(d, 'tincho', 'quitar_rutina', { rutina_id: d.rutinas[0].id })
    expect(R.tareasDeRutinas(d, '2026-12-28', AHORA)).toEqual([])
  })
  it('la mensual aparece una semana antes y valida el día', () => {
    const d = vacio()
    pedir(d, 'tincho', 'crear_rutina', { titulo: 'Alquiler', frecuencia: 'mensual', dia: '5' })
    expect(d.tareas).toEqual([])
    expect(R.tareasDeRutinas(d, '2026-12-30', AHORA)[0].fechaCompromiso).toBe('2027-01-05')
    expect(() => pedir(d, 'tincho', 'crear_rutina', { titulo: 'x', frecuencia: 'mensual', dia: '31' })).toThrow(/1 al 28/)
    expect(() => pedir(d, 'tincho', 'crear_rutina', { titulo: 'x', frecuencia: 'semanal', dia: 'finde' })).toThrow(/semana/)
  })
})

describe('tablero propio', () => {
  it('cambia solo el de quien lo pide y no deja esconder lo que le pidieron', () => {
    const d = vacio()
    pedir(d, 'tincho', 'configurar_tablero', { inicio: ['plata', 'mio'], secciones: ['inicio', 'plata', 'reunion'], escuchado: ['pago'] })
    expect(R.tableroDe(d, 'tincho')).toMatchObject({ inicio: ['pedidos', 'plata', 'mio'], secciones: ['inicio', 'tareas', 'plata', 'reunion', 'socios', 'ideas'], propio: true })
    expect(R.tableroDe(d, 'fabri')).toMatchObject({ inicio: R.INICIO_DE_FABRICA, propio: false })
    expect(() => pedir(d, 'tincho', 'configurar_tablero', { inicio: ['gráficos'], secciones: [], escuchado: [] })).toThrow(/No existe/)
    pedir(d, 'tincho', 'configurar_tablero', { inicio: [], secciones: [], escuchado: [] })
    expect(R.tableroDe(d, 'tincho').propio).toBe(false)
  })
})

it('lo que se le ofrece a Yamandú coincide con lo que el panel sabe hacer', () => {
  const t = HERRAMIENTAS.find((h) => h.name === 'configurar_tablero')!.input_schema.properties as Record<string, { items: { enum: string[] } }>
  expect(t.inicio.items.enum.sort()).toEqual(Object.keys(BLOQUES).sort())
  expect(t.secciones.items.enum.sort()).toEqual(Object.keys(SECCIONES).sort())
  expect(t.escuchado.items.enum.sort()).toEqual(Object.keys(TIPOS_PROPUESTA).sort())
  for (const h of HERRAMIENTAS) {
    try {
      ejecutarHerramienta(h.name, {}, { datos: vacio(), yo: de('tomas'), hoy: HOY, ahora: AHORA })
    } catch (e) {
      expect((e as Error).message).not.toMatch(/no conoce esa acción/)
    }
  }
})
