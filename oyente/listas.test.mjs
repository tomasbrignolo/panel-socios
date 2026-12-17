import { expect, it } from 'vitest'
import { filasDeListas } from './listas.mjs'

it('pasa solo cantidades, aunque llegue algo más', () => {
  const [f] = filasDeListas([{ id: 'a', nombre: ' Muro ', fecha: '2026-12-18', anotados: 167, ingresaron: 0, mail: 'x@y.z' }], 'ahora')
  expect(f).toEqual({ id: 'a', dia: '2026-12-18', nombre: 'Muro', anotados: 167, ingresaron: 0, leido_el: 'ahora' })
})

it('saltea eventos sin fecha', () => {
  expect(filasDeListas([{ id: 'a', nombre: 'x', fecha: null }], 'ahora')).toEqual([])
})
