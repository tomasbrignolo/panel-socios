import { describe, expect, it } from 'vitest'
import { datosIniciales, SOCIOS } from '../data/seed'
import type { Datos, FotoFinanzas } from '../domain/types'
import { textoDeHtml } from './archivos'
import { estadoDelPanel } from './estado'
import { PIDEN_CONFIRMAR, ejecutarHerramienta } from './herramientas'
// @ts-expect-error el oyente es JavaScript suelto, sin tipos
import { avisosDeNumeros } from '../../oyente/avisar.mjs'
// @ts-expect-error el oyente es JavaScript suelto, sin tipos
import { aPropuestas } from '../../oyente/fechas.mjs'
// @ts-expect-error el oyente es JavaScript suelto, sin tipos
import { completar } from '../../oyente/instagram-line.mjs'
import { confirmarPropuesta } from '../domain/reglas'
import type { Propuesta } from '../domain/types'

const HOY = '2026-12-21' // lunes
const AHORA = `${HOY}T10:00:00`
const socio = (id: string) => SOCIOS.find((s) => s.id === id)!
const vieja: FotoFinanzas = {
  id: 'foto-2026-11-18',
  dia: '2026-11-18',
  fuente: 'foto de ejemplo',
  socioId: 'tincho',
  creadoEl: '2026-11-18T10:00:00',
  datos: { ventas: [{ mes: '2026-10', neto: 400 }], gastos: [{ nombre: 'Sueldos', monto: 60 }], queda: 10, liquidez: 20, deuda: [{ rubro: 'Obra', total: 500, items: [{ nombre: 'Ejemplo', monto: 500 }] }], futuras: [{ nombre: 'Cuotas', monto: 90 }] },
}
const base = (): Datos => ({ ...datosIniciales(HOY), finanzas: [vieja], fudo: [] })
const cierre = { dia: HOY, fuente: 'cierre de ejemplo', deuda: [{ rubro: 'Obra', items: [{ nombre: 'Chico', monto: 100 }, { nombre: 'Grande', monto: 300 }] }, { rubro: 'Proveedores', items: [{ nombre: 'Hielo', monto: 50 }] }], ventas: null, gastos: null, queda: null, liquidez: null, futuras: null }
const cargar = (quien: string, entrada: unknown = cierre, d = base()) => ejecutarHerramienta('cargar_foto_plata', entrada, { datos: d, yo: socio(quien), hoy: HOY, ahora: AHORA })

describe('cargar la foto de Finanzas desde la charla', () => {
  it('la carga quien lleva las finanzas: suma los rubros y mantiene lo que el archivo no trae', () => {
    const r = cargar('tincho')
    const f = r.cambios.finanzas![0]
    expect(f).toMatchObject({ id: `foto-${HOY}`, dia: HOY, socioId: 'tincho', fuente: 'cierre de ejemplo' })
    expect(f.datos.deuda).toEqual([
      { rubro: 'Obra', total: 400, items: [{ nombre: 'Grande', monto: 300 }, { nombre: 'Chico', monto: 100 }] },
      { rubro: 'Proveedores', total: 50, items: [{ nombre: 'Hielo', monto: 50 }] },
    ])
    expect(f.datos).toMatchObject({ ventas: vieja.datos.ventas, gastos: vieja.datos.gastos, queda: 10, liquidez: 20, futuras: vieja.datos.futuras })
    expect(r.texto).toContain('deuda total $450')
    expect(r.texto).toContain('$50 menos que')
  })
  it('si el cierre trae ventas y caja, reemplazan a las viejas', () => {
    const f = cargar('tincho', { ...cierre, ventas: [{ mes: '2026-11', neto: 700 }, { mes: '2026-10', neto: 400 }], liquidez: 5 }).cambios.finanzas![0]
    expect(f.datos.ventas.map((v) => v.mes)).toEqual(['2026-10', '2026-11'])
    expect(f.datos.liquidez).toBe(5)
  })
  it('a otro socio el panel se lo rechaza; a quien administra, no', () => {
    expect(() => cargar('fabri')).toThrow('quien lleva las finanzas')
    expect(cargar('tomas').cambios.finanzas).toHaveLength(1)
  })
  it('no entra con renglones rotos, sin deuda ni con fecha futura', () => {
    expect(() => cargar('tincho', { ...cierre, deuda: [{ rubro: 'Obra', items: [{ nombre: 'Sin monto', monto: 0 }] }] })).toThrow('sin nombre o sin monto')
    expect(() => cargar('tincho', { ...cierre, deuda: [] })).toThrow('Faltan los renglones')
    expect(() => cargar('tincho', { ...cierre, dia: '2026-12-22' })).toThrow('futura')
  })
  it('antes de cargar pide el sí mostrando el total nuevo y el anterior', () => {
    expect(PIDEN_CONFIRMAR.cargar_foto_plata(cierre, base())).toBe('¿Cargar en Finanzas los números al lun 21/12? Deuda total $450 (la foto del mié 18/11 decía $500). Lo van a ver los cinco.')
  })
  it('Yamandú ve la foto vigente y la barra de los meses que le faltan', () => {
    const d = { ...base(), fudo: [{ id: 'f1', dia: '2026-11-07', ventas: 3, abiertas: 0, personas: 3, total: 1000, cobrado: 1000, medios: [], productos: [], leidoEl: '2026-11-08T10:00:00' }] } as unknown as Datos
    const e = estadoDelPanel(d, HOY)
    expect(e).toContain('NÚMEROS GENERALES DE FINANZAS')
    expect(e).toContain('Es del 2026-11-18')
    expect(e).toContain('Deuda · Obra $500: Ejemplo 500')
    expect(e).toContain('2026-11 1.000 en 1 noches')
  })
})

describe('leer un tablero en HTML', () => {
  it('queda el texto por renglón, sin estilos ni etiquetas', () => {
    const t = textoDeHtml('<style>body{color:red}</style><h1>Deuda al 21</h1><table><tr><td>Hielo</td><td class=o>saldo</td><td class=n>$1.200</td></tr><tr><td>Luz &amp; gas</td><td></td><td>$300</td></tr></table>')
    expect(t).toBe('Deuda al 21\nHielo | saldo | $1.200 |\nLuz & gas | | $300 |')
  })
})

describe('recordatorio de cerrar los números', () => {
  const socios = SOCIOS.map((s) => ({ id: s.id, nombre: s.nombre, area: s.area }))
  it('sale los lunes desde las 10, solo a quien lleva las finanzas', () => {
    expect(avisosDeNumeros({ socios }, HOY, 9)).toEqual({})
    const a = avisosDeNumeros({ socios }, HOY, 10)
    expect(Object.keys(a)).toEqual(['tincho#numeros'])
    expect(a['tincho#numeros']).toMatchObject({ ruta: 'plata', etiqueta: `yamandu-numeros-${HOY}` })
    expect(a['tincho#numeros'].cuerpo).toContain('fin de semana')
  })
  it('sale la mañana de una reunión, cualquier día', () => {
    expect(avisosDeNumeros({ socios }, '2026-12-23', 10)).toEqual({})
    const a = avisosDeNumeros({ socios, reuniones: [{ dia: '2026-12-23', cerrada: false }] }, '2026-12-23', 10)
    expect(a['tincho#numeros'].cuerpo).toContain('Hoy hay reunión')
    expect(avisosDeNumeros({ socios, reuniones: [{ dia: '2026-12-23', cerrada: true }] }, '2026-12-23', 10)).toEqual({})
  })
  it('no molesta si la foto se cargó ayer u hoy', () => {
    expect(avisosDeNumeros({ socios, ultimaFoto: '2026-12-20' }, HOY, 10)).toEqual({})
    expect(Object.keys(avisosDeNumeros({ socios, ultimaFoto: '2026-12-19' }, HOY, 10))).toHaveLength(1)
  })
})

describe('corregir hablando con Yamandú', () => {
  const corregir = (quien: string, nombre: string, entrada: unknown, d = base()) => ejecutarHerramienta(nombre, entrada, { datos: d, yo: socio(quien), hoy: HOY, ahora: AHORA })
  const renglon = { seccion: 'deuda', rubro: null, nombre: 'ejemplo', monto: 650, nombre_nuevo: null }
  it('cualquier socio corrige un renglón de la deuda; queda anotado y el resto no se toca', () => {
    const f = corregir('fabri', 'corregir_plata', renglon).cambios.finanzas![0]
    expect(f).toMatchObject({ id: vieja.id, dia: vieja.dia, socioId: 'tincho' })
    expect(f.datos.deuda).toEqual([{ rubro: 'Obra', total: 650, items: [{ nombre: 'Ejemplo', monto: 650 }] }])
    expect(f.datos.ventas).toEqual(vieja.datos.ventas)
    expect(f.datos.correcciones).toEqual([{ cuando: AHORA, por: 'fabri', que: 'Deuda · Obra: "Ejemplo" $500 → $650. Deuda total: $500 → $650' }])
    expect(PIDEN_CONFIRMAR.corregir_plata(renglon, base())).toBe('¿Corregir en Finanzas? Deuda · Obra: "Ejemplo" $500 → $650. Deuda total: $500 → $650. Lo van a ver los cinco.')
  })
  it('agrega y quita acreedores, y corrige la venta de un mes', () => {
    const mas = corregir('berni', 'corregir_plata', { ...renglon, rubro: 'Corrientes', nombre: 'Socio de ejemplo', monto: 300 }).cambios.finanzas![0]
    expect(mas.datos.deuda.map((r) => [r.rubro, r.total])).toEqual([['Obra', 500], ['Corrientes', 300]])
    expect(() => corregir('berni', 'corregir_plata', { ...renglon, nombre: 'No existe' })).toThrow('No encontré ese acreedor')
    const menos = corregir('berni', 'corregir_plata', { ...renglon, monto: null }).cambios.finanzas![0]
    expect(menos.datos.deuda).toEqual([])
    const venta = corregir('agustin', 'corregir_plata', { seccion: 'ventas', rubro: null, nombre: '2026-11', monto: 900, nombre_nuevo: null }).cambios.finanzas![0]
    expect(venta.datos.ventas).toEqual([{ mes: '2026-10', neto: 400 }, { mes: '2026-11', neto: 900 }])
  })
  it('un movimiento que entró con dudas se corrige, se da por bueno o se quita', () => {
    const d0 = base()
    const origen = { ...d0.propuestas[0], id: 'p_x', tipo: 'pago' as const, confianza: 'a_confirmar' as const, duda: 'No figura la fecha.', estado: 'confirmada' as const }
    const pago = { ...d0.pagos[0], id: 'g_x', monto: 1000, aQuien: 'Hielo', dia: '2026-12-18', nota: '', propuestaId: 'p_x', tipo: 'egreso' as const, estado: 'hecho' as const }
    const d = { ...d0, pagos: [pago], propuestas: [origen] }
    expect(estadoDelPanel(d, HOY)).toContain('MOVIMIENTOS SIN VERIFICAR (1')
    const nulos = { monto: null, a_quien: null, fecha: null, medio: null, tipo: null, estado: null, motivo: null }
    const c = corregir('fabri', 'corregir_movimiento', { movimiento_id: 'g_x', accion: 'corregir', ...nulos, monto: 1500 }, d)
    expect(c.cambios.pagos![0]).toMatchObject({ monto: 1500, nota: 'Corregido por Fabri el lun 21/12: monto $1.000 → $1.500' })
    expect(c.cambios.propuestas![0]).toMatchObject({ id: 'p_x', confianza: 'alta', duda: '' })
    expect(corregir('fabri', 'corregir_movimiento', { movimiento_id: 'g_x', accion: 'dar_por_bueno', ...nulos }, d).cambios.propuestas![0].confianza).toBe('alta')
    const q = corregir('fabri', 'corregir_movimiento', { movimiento_id: 'g_x', accion: 'quitar', ...nulos }, d)
    expect(q.quitar).toEqual({ pagos: ['g_x'] })
    expect(q.cambios.propuestas![0]).toMatchObject({ estado: 'descartada', resueltaPor: 'fabri' })
    expect(PIDEN_CONFIRMAR.corregir_movimiento({ movimiento_id: 'g_x', accion: 'quitar' }, d)).toContain('¿Quitar de Finanzas el movimiento de Hielo por $1.000')
    expect(() => corregir('fabri', 'corregir_movimiento', { movimiento_id: 'g_x', accion: 'corregir', ...nulos }, d)).toThrow('ya figura así')
  })
})

describe('repaso del historial: completar las fichas viejas', () => {
  const ficha = (x: object = {}) => ({ dia: '2026-12-12', titulo: '', formato: null, line: [], asistencia: null, costoArtista: null, ...x })
  const hallado = { dia: '2026-12-12', titulo: 'SuperClub', formato: 'superclub', line: [{ nombre: 'Artista Uno', instagram: 'https://www.instagram.com/uno.dj/' }, { nombre: 'Artista Dos', instagram: null }], costoArtista: 150000.4, detalleCosto: 'Uno $100.000, Dos $50.000', asistencia: 300, cita: 'ejemplo', seguro: true, duda: '' }
  it('propone solo lo que a la ficha le falta, y nada para noches que no están en la lista', () => {
    const filas = aPropuestas([hallado, { ...hallado, dia: '2026-01-01' }], [ficha()], AHORA)
    expect(filas.map((f: { datos: { campo: string; valor: string } }) => [f.datos.campo, f.datos.valor])).toEqual([
      ['titulo', 'SuperClub'], ['formato', 'superclub'], ['line', 'Artista Uno (@uno.dj), Artista Dos'], ['costoArtista', '150000'], ['asistencia', '300'],
    ])
    expect(filas[0]).toMatchObject({ id: 'p_hist_2026-12-12_titulo', tipo: 'dato_fecha', confianza: 'alta', estado: 'pendiente' })
    expect(aPropuestas([hallado], [ficha({ titulo: 'Ya cargado', formato: 'club', costoArtista: 5, asistencia: 9, line: [{ nombre: 'artista uno', instagram: '' }] })], AHORA).map((f: { datos: { valor: string } }) => f.datos.valor)).toEqual(['artista uno (@uno.dj)'])
    expect(aPropuestas([{ ...hallado, seguro: false, duda: '' }], [ficha()], AHORA)[0]).toMatchObject({ confianza: 'a_confirmar', duda: 'Armado con mensajes sueltos del historial: verificar.' })
  })
  it('el costo de artistas y el público entran a la ficha como números', () => {
    const d = base()
    const p = (campo: string, valor: string): Propuesta => ({ id: `p_${campo}`, tipo: 'dato_fecha', resumen: '', cita: '', dijo: 'Historial', dichoEl: '2026-12-12T12:00:00', confianza: 'alta', duda: '', datos: { nocheDia: '2026-12-12', campo: campo as never, valor }, estado: 'pendiente', resueltaPor: null, resueltaEl: null, creadaEl: AHORA })
    expect(confirmarPropuesta(p('costoArtista', '150000'), d, socio('tomas'), HOY, AHORA).noches![0]).toMatchObject({ dia: '2026-12-12', costoArtista: 150000 })
    expect(confirmarPropuesta(p('asistencia', '300'), d, socio('tomas'), HOY, AHORA).noches![0].asistencia).toBe(300)
    expect(() => confirmarPropuesta(p('costoArtista', 'no se sabe'), d, socio('tomas'), HOY, AHORA)).toThrow('número')
  })
})

describe('Instagram de los artistas, tomado de lo publicado', () => {
  const pubs = [{ dia: '2026-12-01', texto: 'Este sábado: Artista Uno (@artista.uno) y @otracosa. Tickets en @yamanduaudioclub' }, { dia: '2026-11-01', texto: 'Dos @dos.music y también @dos_dj' }]
  it('carga solo la cuenta que coincide con el nombre, y ninguna si hay dos posibles', () => {
    const dudas: string[] = []
    const r = completar([{ dia: '2026-12-05', line: [{ nombre: 'Artista Uno', instagram: '' }, { nombre: 'Dos', instagram: '' }, { nombre: 'Tres', instagram: '@tres' }] }], pubs, dudas)
    expect(r[0].line).toEqual([{ nombre: 'Artista Uno', instagram: '@artista.uno' }, { nombre: 'Dos', instagram: '' }, { nombre: 'Tres', instagram: '@tres' }])
    expect(dudas).toHaveLength(0) // "Dos" es muy corto para coincidir con nada
    expect(completar([{ dia: '2026-12-05', line: [{ nombre: 'Tres', instagram: '@tres' }] }], pubs)).toEqual([])
  })
})

