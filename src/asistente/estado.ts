import * as R from '../domain/reglas'
import { ESTADOS_SUGERENCIA, FORMATOS, INGRESOS, type Datos } from '../domain/types'

/** Foto compacta del panel para que el asistente pueda responder y ubicar ids. */
export function estadoDelPanel(d: Datos, hoy: string): string {
  const nombre = (id: string | null) => d.socios.find((s) => s.id === id)?.nombre ?? id ?? '—'
  const desde = R.sumarDias(hoy, -21)
  const noche = (id: string | null) => d.noches.find((n) => n.id === id)
  const lineas: string[] = []

  const abiertas = d.tareas.filter(R.estaAbierta).sort(R.porFecha)
  lineas.push('TAREAS ABIERTAS')
  for (const t of abiertas) {
    const fecha = t.estado === 'propuesta' ? 'sin fecha (propuesta)' : R.esVencida(t, hoy) ? `VENCIDA el ${t.fechaCompromiso}` : `para ${t.fechaCompromiso}`
    const n = noche(t.nocheId)
    lineas.push(`- [${t.id}] ${nombre(t.responsableId)}: ${t.titulo} · ${fecha}${n ? ` · noche ${n.dia}` : ''}${t.creadorId !== t.responsableId ? ` · la pidió ${nombre(t.creadorId)}` : ''}`)
  }
  if (!abiertas.length) lineas.push('(ninguna)')

  const cerradas = d.tareas.filter((t) => t.estado === 'hecha' && (t.hechaEl ?? '') >= desde)
  if (cerradas.length) {
    lineas.push('', 'TAREAS HECHAS EN LAS ÚLTIMAS TRES SEMANAS')
    for (const t of cerradas) lineas.push(`- ${nombre(t.responsableId)}: ${t.titulo} · hecha ${t.hechaEl}`)
  }

  lineas.push('', 'PASOS DE PREPARACIÓN DE CADA FECHA (quién se ocupa de qué; de acá salen las tareas de cada noche)')
  for (const p of [...d.plantilla].sort((a, b) => a.dias - b.dias)) {
    lineas.push(`- [${p.clave}] ${p.titulo} · a cargo de ${nombre(p.responsableId)} · ${p.dias < 0 ? `${-p.dias} días antes` : `${p.dias} días después`}`)
  }

  lineas.push('', 'FECHAS (noches)')
  const noches = d.noches.filter((n) => n.dia >= desde && n.dia <= R.sumarDias(hoy, 60)).sort((a, b) => (a.dia < b.dia ? -1 : 1))
  for (const n of noches) {
    if (!R.tieneProgramar(n) && n.estado !== 'cancelada') {
      lineas.push(`- ${n.dia}: sin programa`)
      continue
    }
    const datos = [
      R.nombreNoche(n),
      n.formato && `formato ${FORMATOS[n.formato]}`,
      `estado ${n.estado}`,
      n.line.length && `line ${n.line.map((a) => a.nombre).join(', ')}`,
      n.horarios && `horarios ${n.horarios}`,
      n.ingreso && `ingreso ${INGRESOS[n.ingreso]}`,
      n.precios && `precios ${n.precios}`,
      n.notas && `notas: ${n.notas.replace(/\n/g, ' / ')}`,
    ].filter(Boolean)
    const falta = n.dia >= hoy && n.estado !== 'cancelada' ? R.faltantes(n, d.tareas, hoy) : []
    lineas.push(`- ${n.dia}: ${datos.join(' · ')}${falta.length ? ` · FALTA: ${falta.join('; ')}` : ''}`)
  }

  const reunion = R.reunionAbierta(d)
  const ultima = R.ultimaCerrada(d)
  lineas.push('', `REUNIÓN: ${reunion ? `hay una abierta del ${reunion.dia}` : 'no hay ninguna abierta'}${ultima ? ` · la última cerrada fue el ${ultima.dia}` : ''}`)

  const decisiones = d.decisiones.filter((x) => x.dia >= R.sumarDias(hoy, -45)).sort((a, b) => (a.dia < b.dia ? 1 : -1))
  if (decisiones.length) {
    lineas.push('', 'DECISIONES Y AVISOS RECIENTES')
    for (const x of decisiones) lineas.push(`- ${x.dia} (${x.tipo}): ${x.texto}${x.responsableId ? ` · a cargo de ${nombre(x.responsableId)}` : ''}`)
  }

  const pendientes = R.propuestasPendientes(d)
  if (pendientes.length) {
    lineas.push('', 'ESCUCHADO EN WHATSAPP, PENDIENTE DE CONFIRMAR')
    for (const p of pendientes) lineas.push(`- [${p.id}] ${p.tipo}: ${p.resumen} · lo dijo ${nombre(p.dijo)} el ${p.dichoEl.slice(0, 10)}${p.duda ? ` · duda: ${p.duda}` : ''}`)
  }

  if (d.pagos.length) {
    const pend = d.pagos.filter((g) => g.estado === 'pendiente').sort((x, y) => ((x.vence ?? '') < (y.vence ?? '') ? -1 : 1))
    if (pend.length) {
      lineas.push('', 'PLATA PENDIENTE (todavía no se pagó o no se cobró)')
      for (const g of pend) {
        lineas.push(`- ${g.tipo === 'ingreso' ? 'A cobrar de' : 'A pagar a'} ${g.aQuien}: $${g.monto.toLocaleString('es-AR')} · ${g.vence ? `para el ${g.vence}${g.vence < hoy ? ' (atrasado)' : ''}` : 'sin fecha'}${g.nota ? ` · ${g.nota}` : ''}${g.comprobante ? '' : ' · sin comprobante'}`)
      }
    }
    const hechos = d.pagos.filter((g) => g.estado !== 'pendiente').sort((x, y) => (x.dia < y.dia ? 1 : -1)).slice(0, 40)
    if (hechos.length) {
      lineas.push('', 'INGRESOS Y EGRESOS CARGADOS (los últimos)')
      for (const g of hechos) {
        lineas.push(`- ${g.dia}: ${g.tipo === 'ingreso' ? 'entró' : 'salió'} $${g.monto.toLocaleString('es-AR')} ${g.tipo === 'ingreso' ? 'de' : 'a'} ${g.aQuien}${g.medio ? ` · ${g.medio}` : ''}${g.pagoSocioId ? ` · pagó ${nombre(g.pagoSocioId)}` : ''}${g.nota ? ` · ${g.nota}` : ''}${g.comprobante ? '' : ' · sin comprobante'}`)
      }
    }
  }

  const ideas = d.sugerencias.filter((s) => s.estado === 'nueva' || s.estado === 'en_curso')
  if (ideas.length) {
    lineas.push('', 'IDEAS PARA EL PANEL, ABIERTAS')
    for (const s of ideas) lineas.push(`- ${nombre(s.socioId)}: ${s.texto} · ${ESTADOS_SUGERENCIA[s.estado]}`)
  }
  if (d.consejos?.length) {
    lineas.push('', 'Lo que le aconsejaste al equipo en Inicio estos días (no lo repitas igual; dale seguimiento):')
    for (const c of [...d.consejos].sort((a, b) => (a.dia < b.dia ? -1 : 1)).slice(-4)) lineas.push(`- ${c.dia}: ${c.texto.replace(/\n+/g, ' / ')}`)
  }
  if (d.memoria.length) {
    lineas.push('', 'MEMORIA COMPARTIDA (lo que los socios te fueron contando)')
    for (const m of [...d.memoria].sort((a, b) => (a.creadaEl < b.creadaEl ? -1 : 1)).slice(-150)) {
      lineas.push(`- ${m.creadaEl.slice(0, 10)} · ${nombre(m.socioId)}: ${m.texto}`)
    }
  }
  return lineas.join('\n')
}
