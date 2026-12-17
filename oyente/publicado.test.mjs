import { describe, expect, it } from 'vitest'
import { deInstagram, filasDePublicado, textoDeWeb } from './publicado.mjs'

const HOY = '2026-12-17'
const AHORA = '2026-12-17T15:00:00'
const publicado = [{ pk: 'ig1', dijo: 'Instagram', cuando: '2026-12-14T17:43:12', cuerpo: 'Este viernes 18/12 en El Muro: Nico Gambaro 23:30' }]
const panel = { tareas: [{ id: 't_n_2026-12-18_line' }, { id: 't_n_2026-12-18_piezas' }], noches: [], propuestas: [] }
const cumplida = { tipo: 'tarea_cumplida', publicacion: 1, resumen: 'r', cita: 'Este viernes 18/12', confianza: 'alta', duda: '', tareaId: 't_n_2026-12-18_line', nocheDia: null, campo: null, valor: null }
const dato = { ...cumplida, tipo: 'dato_fecha', tareaId: null, nocheDia: '2026-12-20', campo: 'titulo', valor: 'Te traigo un son' }
const filas = (ps, p = panel) => filasDePublicado(ps, publicado, p, HOY, AHORA)

describe('lo publicado', () => {
  it('la web queda en texto, con sus enlaces y sin scripts', () => {
    const t = textoDeWeb('<head><title>x</title></head><body><script>var a=1</script><a class="b" href="https://passline.com/x?a=1&amp;b=2"><p>SÁBADO 19</p></a></body>')
    expect(t).toBe('[enlace: https://passline.com/x?a=1&b=2] SÁBADO 19')
  })
  it('de Instagram toma lo reciente, en hora de acá', () => {
    const r = deInstagram([
      { id: '2', caption: 'nueva', media_product_type: 'FEED', timestamp: '2026-12-16T16:00:01-0800' },
      { id: '1', caption: 'vieja', timestamp: '2026-10-01T10:00:00+0000' },
    ], new Date('2026-12-17T15:00:00Z'))
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ pk: 'ig2', cuando: '2026-12-16T21:00:01' })
  })
  it('una publicación puede demostrar varias tareas, cada una con su id', () => {
    expect(filas([cumplida, { ...cumplida, tareaId: 't_n_2026-12-18_piezas' }]).map((f) => f.id)).toEqual(['p_pub_t_n_2026-12-18_line', 'p_pub_t_n_2026-12-18_piezas'])
  })
  it('no inventa tareas ni repite las que ya se propusieron', () => {
    expect(filas([{ ...cumplida, tareaId: 'otra' }])).toEqual([])
    expect(filas([cumplida], { ...panel, propuestas: [{ tipo: 'tarea_cumplida', datos: { tareaId: cumplida.tareaId } }] })).toEqual([])
  })
  it('una cita que no está en la publicación queda con dudas', () => {
    expect(filas([cumplida])[0].confianza).toBe('alta')
    expect(filas([{ ...cumplida, cita: 'algo que nadie escribió' }])[0].confianza).toBe('a_confirmar')
  })
  it('un dato de una noche pasada o un ingreso desconocido no entra', () => {
    expect(filas([dato])).toHaveLength(1)
    expect(filas([{ ...dato, nocheDia: '2026-12-12' }])).toEqual([])
    expect(filas([{ ...dato, campo: 'ingreso', valor: 'gratis' }])).toEqual([])
  })
})
