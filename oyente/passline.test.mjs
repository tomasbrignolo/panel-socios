import { expect, it } from 'vitest'
import { filasDePassline } from './passline.mjs'

it('arma las filas de Passline y descarta las líneas rotas', () => {
  const filas = filasDePassline('123|2026-12-12|23:00|Una noche|273|1270|1660000|186|273|Finalizado\nbasura\n9|sin fecha|x|y|1|1|1|1|1|z', 'ahora')
  expect(filas).toEqual([{ id: 'p_123', dia: '2026-12-12', nombre: 'Una noche', emitidos: 273, aforo: 1270, venta: 1660000, validados: 186, estado: 'Finalizado', leido_el: 'ahora' }])
})
