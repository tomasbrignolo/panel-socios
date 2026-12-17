import { expect, test } from 'vitest'
import { motivoDeFalla, unirTramos } from './useDictado'

test('suma lo dictado a lo que ya estaba escrito', () => {
  expect(unirTramos('Hola ', ['pasame los pagos', ' a Inicio'])).toBe('Hola pasame los pagos a Inicio')
})

test('no repite cuando Android manda el tramo entero cada vez', () => {
  expect(unirTramos('', ['agregá', 'agregá una', 'agregá una tarea'])).toBe('agregá una tarea')
})

test('un tramo que solo empieza con las mismas letras no pisa al anterior', () => {
  expect(unirTramos('', ['pago', 'pagos del viernes'])).toBe('pago pagos del viernes')
})

test('cortar a propósito no es una falla; lo desconocido manda al teclado', () => {
  expect(motivoDeFalla('aborted')).toBeNull()
  expect(motivoDeFalla('service-not-allowed')).toContain('teclado')
})
