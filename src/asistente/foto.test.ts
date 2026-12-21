import { describe, expect, it } from 'vitest'
import { datosIniciales, SOCIOS } from '../data/seed'
import type { Datos, FotoFinanzas } from '../domain/types'
import { textoDeHtml } from './archivos'
import { estadoDelPanel } from './estado'
import { PIDEN_CONFIRMAR, ejecutarHerramienta } from './herramientas'
// @ts-expect-error el oyente es JavaScript suelto, sin tipos
import { avisosDeNumeros } from '../../oyente/avisar.mjs'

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

describe('cargar la foto de Plata desde la charla', () => {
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
    expect(PIDEN_CONFIRMAR.cargar_foto_plata(cierre, base())).toBe('¿Cargar en Plata los números al lun 21/12? Deuda total $450 (la foto del mié 18/11 decía $500). Lo van a ver los cinco.')
  })
  it('Yamandú ve la foto vigente y la barra de los meses que le faltan', () => {
    const d = { ...base(), fudo: [{ id: 'f1', dia: '2026-11-07', ventas: 3, abiertas: 0, personas: 3, total: 1000, cobrado: 1000, medios: [], productos: [], leidoEl: '2026-11-08T10:00:00' }] } as unknown as Datos
    const e = estadoDelPanel(d, HOY)
    expect(e).toContain('NÚMEROS GENERALES DE PLATA')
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
