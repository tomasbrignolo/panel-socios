import { describe, expect, it } from 'vitest'
import { atender, HERRAMIENTAS } from './nucleo'

const DATOS: Record<string, any[]> = {
  socios: [{ id: 'tincho', nombre: 'Tincho', area: 'finanzas' }, { id: 'fabri', nombre: 'Fabri', area: 'operaciones' }],
  noches: [
    { id: 'n_2026-12-18', dia: '2026-12-18', titulo: 'El Muro', estado: 'realizada', line: [{ nombre: 'Uno' }], horarios: '23 hs' },
    { id: 'n_2026-12-26', dia: '2026-12-26', titulo: 'Próxima', estado: 'idea', line: [] },
  ],
  fudo: [{ dia: '2026-12-18', ventas: 10, abiertas: 1, total: 1000.4, cobrado: 900, medios: [], productos: [], leido_el: '2026-12-21T17:00:00' }],
  passline: [{ dia: '2026-12-18', nombre: 'Muro', emitidos: 50, validados: 30, aforo: 200, venta: 5000 }],
  listas: [{ dia: '2026-12-18', nombre: 'General', anotados: 40, ingresaron: 20 }],
  tareas: [
    { titulo: 'Vencida', responsable_id: 'tincho', estado: 'en_curso', fecha_compromiso: '2026-12-01' },
    { titulo: 'Hecha', responsable_id: 'tincho', estado: 'hecha', fecha_compromiso: '2026-12-01' },
    { titulo: 'De Fabri', responsable_id: 'fabri', estado: 'propuesta', fecha_compromiso: null },
  ],
  finanzas: [
    { dia: '2026-11-18', fuente: 'vieja', datos: { deuda: [{ rubro: 'Obra', total: 1, items: [] }] } },
    { dia: '2026-12-21', fuente: 'nueva', datos: { deuda: [{ rubro: 'Obra', total: 60, items: [] }, { rubro: 'Corrientes', total: 40, items: [] }] } },
  ],
  pagos: [{ dia: '2026-12-20', a_quien: 'Alguien', monto: 100 }, { dia: '2026-10-01', a_quien: 'Viejo', monto: 5 }],
  decisiones: [{ dia: '2026-12-10', texto: 'Algo', responsable_id: 'fabri', tipo: 'decision' }],
}
const guardado: any[] = []
const contexto = { leer: async (t: string) => structuredClone(DATOS[t] ?? []), guardar: async (tabla: string, fila: any) => void guardado.push({ tabla, ...fila }), hoy: '2026-12-21', ahora: '2026-12-21T18:00:00', socio: { id: 'tincho', nombre: 'Tincho', area: 'finanzas' } }
const crudo = async (name: string, args = {}) => (await atender({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, contexto))!.result
const llamar = async (name: string, args = {}) => JSON.parse((await atender({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, contexto))!.result.content[0].text)

describe('conector del panel', () => {
  it('se presenta y lista las herramientas', async () => {
    const hola = await atender({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }, contexto)
    expect(hola!.result.serverInfo.name).toBe('yamandu-panel')
    const lista = await atender({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, contexto)
    expect(lista!.result.tools).toHaveLength(HERRAMIENTAS.length)
  })
  it('no contesta los avisos y rechaza lo que no entiende', async () => {
    expect(await atender({ jsonrpc: '2.0', method: 'notifications/initialized' }, contexto)).toBeNull()
    expect((await atender({ jsonrpc: '2.0', id: 3, method: 'otra/cosa' }, contexto))!.error.code).toBe(-32601)
    expect((await atender({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'borrar' } }, contexto))!.result.isError).toBe(true)
  })
  it('junta programa, barra, tickets y lista de cada noche', async () => {
    const [noche] = await llamar('fechas', { desde: '2026-12-18', hasta: '2026-12-18' })
    expect(noche).toMatchObject({ titulo: 'El Muro', line: ['Uno'], barra: { vendido: 1000, ventas: 10, sinCerrar: 1 } })
    expect(noche.tickets[0]).toMatchObject({ emitidos: 50, validados: 30 })
    expect(noche.listas[0].anotados).toBe(40)
  })
  it('trae solo las tareas abiertas y marca las vencidas', async () => {
    const abiertas = await llamar('tareas')
    expect(abiertas.map((t: any) => t.titulo)).toEqual(['Vencida', 'De Fabri'])
    expect(abiertas[0].vencida).toBe(true)
    expect(await llamar('tareas', { responsable: 'fabri' })).toHaveLength(1)
  })
  it('en plata vale la foto más nueva y los pagos del período', async () => {
    const p = await llamar('plata')
    expect(p.foto).toMatchObject({ alDia: '2026-12-21', deudaTotal: 100 })
    expect(p.pagos).toHaveLength(1)
  })
  it('el resumen cruza todo', async () => {
    const r = await llamar('resumen')
    expect(r.tareasAbiertas.tincho).toEqual({ abiertas: 1, vencidas: 1 })
    expect(r.ultimasNoches[0]).toMatchObject({ dia: '2026-12-18', barraVendido: 1000, tickets: 50, validados: 30, anotadosEnLista: 40 })
    expect(r.proximasFechas.map((f: any) => f.dia)).toEqual(['2026-12-26'])
    expect(r.deuda.total).toBe(100)
  })
  it('un aporte va a la memoria firmado y una idea queda nueva en Ideas', async () => {
    await crudo('aportar', { texto: 'Presentación para inversores lista, pide 50 mil dólares.' })
    await crudo('idea', { texto: 'Quiero un tablero de sponsors con vencimientos.' })
    expect(guardado[0]).toMatchObject({ tabla: 'memoria', socio_id: 'tincho' })
    expect(guardado[0].texto).toContain('Aporte de Tincho desde su Claude')
    expect(guardado[1]).toMatchObject({ tabla: 'sugerencias', socio_id: 'tincho', estado: 'nueva' })
  })
  it('no guarda textos vacíos ni larguísimos', async () => {
    const antes = guardado.length
    expect((await crudo('aportar', { texto: 'hola' })).isError).toBe(true)
    expect((await crudo('idea', { texto: 'x'.repeat(1001) })).isError).toBe(true)
    expect(guardado).toHaveLength(antes)
  })
})
