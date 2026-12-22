import { describe, expect, it } from 'vitest'
import { revisar } from './revision.mjs'

const ahora = '2026-12-22T12:30:00.000Z'
const bien = (id, extra = {}) => ({ id, cuando: '2026-12-22T01:20:00.000Z', ok: true, detalle: '', partes: [], ...extra })
const todo = ['whatsapp', 'fudo', 'listas', 'publicado', 'avisos'].map((id) => bien(id))

describe('revisión diaria', () => {
  it('con todo al día no encuentra nada', () => {
    expect(revisar({ salud: todo, web: { panel: true, asistente: true, conector: true }, pruebas: 'ok', ahora, hoy: '2026-12-22' })).toEqual({ problemas: [], avisos: [] })
  })

  it('avisa lo que no corre, lo que falló y el grupo que no se pudo escuchar', () => {
    const salud = [
      bien('whatsapp', { ok: false, partes: [{ nombre: 'YMDN Com.', ok: false, detalle: 'no está en el WhatsApp de la Mac' }, { nombre: 'Otro', ok: true, detalle: 'nada nuevo' }] }),
      bien('fudo', { cuando: '2026-12-19T01:20:00.000Z' }),
      bien('listas', { ok: false, detalle: 'clave vencida' }),
      bien('publicado'),
    ]
    const { problemas } = revisar({ salud, web: { panel: false }, pruebas: 'fallo', ahora, hoy: '2026-12-22' })
    expect(problemas.join('\n')).toMatch(/grupo "YMDN Com\."/)
    expect(problemas.join('\n')).toMatch(/Fudo no corre hace 3 días/)
    expect(problemas.join('\n')).toMatch(/listas falló.*clave vencida/)
    expect(problemas.join('\n')).toMatch(/envío de avisos al celular todavía no dejó registro/)
    expect(problemas.join('\n')).toMatch(/página del panel no responde/)
    expect(problemas.join('\n')).toMatch(/pruebas automáticas/)
  })

  it('mira los datos: plata trabada, sin verificar, repetidos y noches sin barra', () => {
    const p = (id, extra) => ({ id, tipo: 'pago', estado: 'confirmada', confianza: 'alta', creada_el: '2026-12-18T10:00:00', ...extra })
    const g = (id, extra) => ({ id, dia: '2026-12-20', monto: 15000, tipo: 'egreso', a_quien: 'Ferretería', propuesta_id: null, ...extra })
    const r = revisar({
      salud: todo, ahora, hoy: '2026-12-22',
      propuestas: [p('a', { estado: 'pendiente' }), p('b', { confianza: 'a_confirmar' }), p('c', { tipo: 'aviso', estado: 'pendiente' })],
      pagos: [g('1', { propuesta_id: 'b' }), g('2', { a_quien: 'ferreteria' }), g('3', { monto: 1 })],
      noches: [{ dia: '2026-12-19', titulo: 'Club', estado: 'abierta' }, { dia: '2026-12-20', titulo: 'Otra', estado: 'abierta' }, { dia: '2026-12-21', titulo: '', estado: 'abierta' }],
      fudo: [{ dia: '2026-12-20', total: 500 }],
    })
    expect(r.problemas).toEqual(['Hay 1 movimiento de plata que no entró al historial hace más de un día.'])
    expect(r.avisos).toEqual([
      'Hay 1 cosa escuchada que espera a un socio hace más de tres días.',
      'Hay 1 movimiento sin verificar en Finanzas.',
      'Hay 1 movimiento que parece cargado dos veces en Finanzas (mismo día, monto y nombre).',
      'La noche del 19/12 no tiene lectura de la barra en Fudo.',
    ])
  })
})
