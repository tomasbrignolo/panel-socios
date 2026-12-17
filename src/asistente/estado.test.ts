import { describe, expect, it } from 'vitest'
import { datosIniciales } from '../data/seed'
import type { Propuesta } from '../domain/types'
import { estadoDelPanel, TOPE_ESTADO } from './estado'

const HOY = '2026-12-17'
const propuesta = (i: number, tipo: Propuesta['tipo']): Propuesta => ({
  id: `p_${i}`, tipo, resumen: `Propuesta ${i} ${'x'.repeat(200)}`, cita: '', dijo: 'fabri', dichoEl: `2026-12-${10 + (i % 7)}T10:00:00`,
  confianza: 'alta', duda: '', datos: {}, estado: 'pendiente', resueltaPor: null, resueltaEl: null, creadaEl: HOY,
})

describe('estado que lee el asistente', () => {
  it('nunca pasa el tope del servidor y avisa cuántas propuestas quedaron afuera', () => {
    const d = datosIniciales(HOY)
    d.propuestas = [...Array.from({ length: 500 }, (_, i) => propuesta(i, 'pago')), propuesta(999, 'tarea_cumplida')]
    d.memoria = Array.from({ length: 300 }, (_, i) => ({ id: `m${i}`, socioId: 'tomas', texto: 'y'.repeat(400), creadaEl: HOY }))
    const e = estadoDelPanel(d, HOY)
    expect(e.length).toBeLessThanOrEqual(TOPE_ESTADO)
    expect(e).toContain('501 en total')
    expect(e).toMatch(/y \d+ más que no entran/)
    expect(e).toContain('[p_999]')
  })
  it('con pocas propuestas las muestra todas', () => {
    const d = datosIniciales(HOY)
    d.propuestas = [propuesta(1, 'pago'), propuesta(2, 'aviso')]
    expect(estadoDelPanel(d, HOY)).toContain('[p_2]')
    expect(estadoDelPanel(d, HOY)).not.toContain('no entran acá')
  })
})
