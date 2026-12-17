import { describe, expect, it } from 'vitest'
import { aContexto, aFilas, armarTramo, desdeDonde, leerMarca } from './oyente.mjs'

describe('marcador de lectura', () => {
  const marca = { pk: 900, id: 'ABC', fecha: 1000, jid: 'x@g.us' }
  it('sigue por número si el último mensaje leído sigue en su lugar', () => {
    expect(desdeDonde(marca, 'ABC')).toEqual({ pk: 900, seg: null })
  })
  it('sigue por fecha si WhatsApp renumeró: el número no existe o es de otro mensaje', () => {
    expect(desdeDonde(marca, undefined)).toEqual({ pk: 0, seg: 1000 })
    expect(desdeDonde(marca, 'OTRO')).toEqual({ pk: 0, seg: 1000 })
  })
  it('un grupo nuevo no tiene marcador', () => {
    expect(leerMarca(undefined, '2026-12-16T01:00:20.403Z')).toBeNull()
    expect(desdeDonde(null, undefined)).toEqual({ pk: 0, seg: null })
  })
  it('un marcador viejo, que era solo un número, vale por la fecha de la última corrida', () => {
    const m = leerMarca(673258, '2001-01-01T00:10:00.000Z')
    expect(desdeDonde(m, 'ABC')).toEqual({ pk: 0, seg: 600 })
  })
})

describe('identificador de las propuestas', () => {
  it('no cambia aunque WhatsApp renumere el mensaje', () => {
    const fila = (pk) => {
      const tramo = armarTramo([{ pk, id: 'AB-12_C', fecha: 0, mio: 1, tipo: 0, texto: 'ya pagué la luz' }])
      const p = { tipo: 'aviso', mensaje: 1, resumen: 'x', cita: 'ya pagué la luz', confianza: 'alta', duda: '' }
      return [aFilas([p], tramo, '2026-12-17T12:00:00')[0].id, aContexto(['algo'], tramo, 'g').id]
    }
    expect(fila(1)).toEqual(fila(999))
    expect(fila(1)[0]).toBe('p_AB12C_1')
  })
})
