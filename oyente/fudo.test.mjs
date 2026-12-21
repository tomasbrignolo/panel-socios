import { expect, it as test } from 'vitest'
import { hayFecha, nocheDe, resumirVentas } from './fudo.mjs'

test('lo vendido de madrugada cuenta para la noche anterior', () => {
  expect(nocheDe('2026-12-20T02:30:00Z')).toBe('2026-12-19') // 23:30 del 19
  expect(nocheDe('2026-12-20T08:00:00Z')).toBe('2026-12-19') // 5:00 del 20
  expect(nocheDe('2026-12-20T15:00:00Z')).toBe('2026-12-20') // mediodía del 20
})

test('suma las ventas por noche, sin las canceladas', () => {
  const v = (id, estado, total, pagos = [], items = []) => ({ id, attributes: { saleState: estado, total, people: 2, createdAt: '2026-12-20T03:00:00Z' }, relationships: { payments: { data: pagos.map((x) => ({ id: x })) }, items: { data: items.map((x) => ({ id: x })) } } })
  const p = (id, medio, amount, canceled = null) => ({ id, attributes: { amount, canceled }, relationships: { paymentMethod: { data: { id: medio } } } })
  const i = (id, producto, quantity, price) => ({ id, attributes: { quantity, price }, relationships: { product: { data: { id: producto } } } })
  const [n] = resumirVentas(
    [v('1', 'CLOSED', 1000, ['p1', 'p2'], ['i1']), v('2', 'IN-COURSE', 500, [], ['i2', 'i3']), v('3', 'CANCELED', 9999, ['p3'], ['i4'])],
    [p('p1', 'a', 1000), p('p2', 'b', 300, true), p('p3', 'a', 9999)],
    [i('i1', 'x', 2, 400), i('i2', 'x', 1, 400), i('i3', 'y', 1, 100), i('i4', 'y', 5, 100)],
    new Map([['a', 'Efectivo']]),
    new Map([['x', 'Fernet'], ['y', 'Agua']]),
    'ahora',
  )
  expect(
    { dia: n.dia, ventas: n.ventas, abiertas: n.abiertas, personas: n.personas, total: n.total, cobrado: n.cobrado, medios: n.medios, productos: n.productos },
  ).toEqual(
    { dia: '2026-12-19', ventas: 2, abiertas: 1, personas: 4, total: 1500, cobrado: 1000, medios: [{ nombre: 'Efectivo', total: 1000 }], productos: [{ nombre: 'Fernet', cantidad: 3, total: 1200 }, { nombre: 'Agua', cantidad: 1, total: 100 }] },
  )
})

test('solo se repasa si esa noche hay fecha armada', () => {
  const n = [{ dia: '2026-12-19', estado: 'idea', titulo: 'Patio', line: [] }, { dia: '2026-12-25', estado: 'cancelada', titulo: 'No se abre', line: [] }, { dia: '2026-12-27', estado: 'idea', titulo: '', formato: null, line: [] }]
  expect(hayFecha(n, '2026-12-19')).toBe(true)
  expect(hayFecha(n, '2026-12-25')).toBe(false)
  expect(hayFecha(n, '2026-12-27')).toBe(false)
  expect(hayFecha(n, '2026-12-28')).toBe(false)
})
