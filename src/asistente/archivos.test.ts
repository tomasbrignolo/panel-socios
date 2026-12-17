import { describe, expect, it } from 'vitest'
import { datosIniciales, SOCIOS } from '../data/seed'
import * as R from '../domain/reglas'
import type { Datos, Noche } from '../domain/types'
import { MAX_ARCHIVO, aligerar, contenidoConArchivos, motivoDeRechazo } from './archivos'
import type { Bloque, Mensaje } from './cliente'
import { estadoDelPanel } from './estado'
import { ejecutarHerramienta } from './herramientas'

const HOY = '2026-12-17'
const AHORA = `${HOY}T10:00:00`
const yo = SOCIOS[0]
const foto = { id: 'f_1', ruta: '2026-12/f_1-foto.jpg', nombre: 'foto.jpg', tipo: 'image/jpeg' }
const factura = { id: 'f_2', ruta: '2026-12/f_2-factura.pdf', nombre: 'factura.pdf', tipo: 'application/pdf' }
const noche: Noche = { ...R.nocheVacia('2026-12-19'), formato: 'club', titulo: 'Prueba' }
const base = (): Datos => ({ ...datosIniciales(HOY), noches: [noche], tareas: [], pagos: [] })
const hacer = (d: Datos, nombre: string, entrada: unknown) => ejecutarHerramienta(nombre, entrada, { datos: d, yo, hoy: HOY, ahora: AHORA, archivos: [foto, factura] })
const pago = { tipo: 'egreso', estado: 'hecho', a_quien: 'Hielo', monto: 1000, fecha: HOY, medio: '', nota: '' }

describe('adjuntar desde la charla', () => {
  it('un pago nuevo queda con su comprobante y el segundo archivo va al lado', () => {
    const d = base()
    const p = hacer(d, 'cargar_movimiento', { ...pago, archivo_id: 'f_1' }).cambios.pagos![0]
    expect(p).toMatchObject({ comprobante: foto.ruta, comprobanteNombre: 'foto.jpg' })
    d.pagos = [p]
    expect(() => hacer(d, 'adjuntar_archivo', { archivo_id: 'f_1', destino: 'pago', destino_id: p.id })).toThrow('ya estaba')
    const r = hacer(d, 'adjuntar_archivo', { archivo_id: 'f_2', destino: 'pago', destino_id: p.id })
    expect(r.cambios.pagos).toBeUndefined()
    expect(r.cambios.adjuntos![0]).toMatchObject({ destino: 'pago', destinoId: p.id, ruta: factura.ruta, socioId: yo.id })
  })

  it('un pago sin comprobante lo recibe como principal', () => {
    const d = base()
    d.pagos = hacer(d, 'cargar_movimiento', { ...pago, archivo_id: null }).cambios.pagos!
    expect(hacer(d, 'adjuntar_archivo', { archivo_id: 'f_2', destino: 'pago', destino_id: d.pagos[0].id }).cambios.pagos![0].comprobante).toBe(factura.ruta)
  })

  it('a una fecha va por el día, y Yamandú lo ve en el estado', () => {
    const d = base()
    d.adjuntos = hacer(d, 'adjuntar_archivo', { archivo_id: 'f_1', destino: 'fecha', destino_id: '2026-12-19' }).cambios.adjuntos!
    expect(R.adjuntosDe(d, 'noche', noche.id)).toHaveLength(1)
    expect(estadoDelPanel(d, HOY)).toContain('archivos: foto.jpg')
  })

  it('frena archivos de otra charla y destinos que no existen', () => {
    expect(() => hacer(base(), 'adjuntar_archivo', { archivo_id: 'f_9', destino: 'fecha', destino_id: '2026-12-19' })).toThrow('mandarlo de nuevo')
    expect(() => hacer(base(), 'cargar_movimiento', { ...pago, archivo_id: 'f_9' })).toThrow('mandarlo de nuevo')
    expect(() => hacer(base(), 'adjuntar_archivo', { archivo_id: 'f_1', destino: 'tarea', destino_id: 't_nada' })).toThrow('No encuentro')
  })

  it('las fotos acompañan a la fecha si cambia de día, y las quita solo quien las sumó', () => {
    const d = base()
    d.adjuntos = R.adjuntar(foto, 'noche', noche.id, d, yo.id, AHORA).adjuntos!
    const c = R.cambiosAlGuardarNoche({ ...noche, dia: '2026-12-26' }, d, yo.id, HOY, AHORA)
    expect(c.adjuntos.map((a) => a.destinoId)).toEqual([c.noches[0].id])
    expect(() => R.quitarAdjunto(d.adjuntos[0], 'fabri')).toThrow('quien lo sumó')
    expect(R.adjuntosDe({ ...d, adjuntos: [R.quitarAdjunto(d.adjuntos[0], yo.id)] }, 'noche', noche.id)).toEqual([])
  })
})

describe('archivos en la charla', () => {
  const imagen: Bloque = { type: 'image', source: {} }
  const con = (id: string): Mensaje => ({ role: 'user', content: contenidoConArchivos('mirá', [{ subido: { ...foto, id }, bloque: imagen }]) })
  const enteros = (h: Mensaje[]) => h.map((m) => (m.content as Bloque[]).some((b) => b.type === 'image'))

  it('solo los últimos dos mensajes con archivos viajan enteros; al guardar, ninguno', () => {
    const h = [con('a'), con('b'), con('c')]
    expect(enteros(aligerar(h))).toEqual([false, true, true])
    expect(enteros(aligerar(h, 0))).toEqual([false, false, false])
    expect(JSON.stringify(aligerar(h, 0))).toContain('id a')
    expect(enteros(h)).toEqual([true, true, true])
  })

  it('rechaza lo vacío, lo pesado y lo que pasa del tope', () => {
    expect(motivoDeRechazo({ name: 'a', size: 1 }, 0)).toBeNull()
    expect(motivoDeRechazo({ name: 'a', size: 0 }, 0)).toContain('vacío')
    expect(motivoDeRechazo({ name: 'a', size: MAX_ARCHIVO + 1 }, 0)).toContain('10 MB')
    expect(motivoDeRechazo({ name: 'a', size: 1 }, 4)).toContain('hasta 4')
  })
})
