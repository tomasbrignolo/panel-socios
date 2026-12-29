import * as R from '../domain/reglas'
import { BLOQUES, ESTADOS_SUGERENCIA, FORMATOS, INGRESOS, type Datos, type DestinoAdjunto } from '../domain/types'

/** El servidor rechaza un estado de más de 60.000 letras: se deja margen. */
export const TOPE_ESTADO = 55_000
const TOPE_MEMORIA = 18_000
const TOPE_ESCUCHADO = 25_000

/** Las primeras líneas que entran en el espacio dado. */
function queEntran(lineas: string[], espacio: number): string[] {
  let usado = 0
  return lineas.filter((l) => (usado += l.length + 1) <= espacio)
}

/** Foto compacta del panel para que el asistente pueda responder y ubicar ids. */
export function estadoDelPanel(d: Datos, hoy: string): string {
  const nombre = (id: string | null) => d.socios.find((s) => s.id === id)?.nombre ?? id ?? '—'
  const desde = R.sumarDias(hoy, -21)
  const noche = (id: string | null) => d.noches.find((n) => n.id === id)
  const lineas: string[] = []
  const archivos = (destino: DestinoAdjunto, id: string) => {
    const n = R.adjuntosDe(d, destino, id).map((a) => a.nombre)
    return n.length ? ` · archivos: ${n.join(', ')}` : ''
  }

  const abiertas = d.tareas.filter(R.estaAbierta).sort(R.porFecha)
  lineas.push('TAREAS ABIERTAS (una vencida que ya se hizo la puede marcar como hecha su responsable, sin esperar a la reunión; cambiarle la fecha, pasarla o descartarla sí es en reunión)')
  for (const t of abiertas) {
    const fecha = t.estado === 'propuesta' ? 'sin fecha (propuesta)' : R.esVencida(t, hoy) ? `VENCIDA el ${t.fechaCompromiso}` : `para ${t.fechaCompromiso}`
    const n = noche(t.nocheId)
    lineas.push(`- [${t.id}] ${nombre(t.responsableId)}: ${t.titulo} · ${fecha}${n ? ` · noche ${n.dia}` : ''}${t.creadorId !== t.responsableId ? ` · la pidió ${nombre(t.creadorId)}` : ''}${archivos('tarea', t.id)}`)
  }
  if (!abiertas.length) lineas.push('(ninguna)')

  const cerradas = d.tareas.filter((t) => t.estado === 'hecha' && (t.hechaEl ?? '') >= desde)
  if (cerradas.length) {
    lineas.push('', 'TAREAS HECHAS EN LAS ÚLTIMAS TRES SEMANAS')
    for (const t of cerradas) lineas.push(`- [${t.id}] ${nombre(t.responsableId)}: ${t.titulo} · hecha ${t.hechaEl}${archivos('tarea', t.id)}`)
  }

  lineas.push('', 'PASOS DE PREPARACIÓN DE CADA FECHA (quién se ocupa de qué; de acá salen las tareas de cada noche)')
  for (const p of d.plantilla.filter((x) => x.activo !== false).sort((a, b) => a.dias - b.dias)) {
    lineas.push(`- [${p.clave}] ${p.titulo} · a cargo de ${nombre(p.responsableId)} · ${p.dias < 0 ? `${-p.dias} días antes` : `${p.dias} días después`}${p.formatos.length ? ` · solo en ${p.formatos.map((f) => FORMATOS[f]).join(', ')}` : ''}`)
  }

  const rutinas = d.rutinas.filter((r) => r.activa)
  if (rutinas.length) {
    lineas.push('', 'RUTINAS (cada una genera su tarea sola)')
    for (const r of rutinas) lineas.push(`- [${r.id}] ${nombre(r.responsableId)}: ${r.titulo} · ${R.cadaCuanto(r)}`)
  }

  const conFicha = d.socios.filter((s) => s.ficha)
  if (conFicha.length) {
    lineas.push('', 'ROLES DE CADA SOCIO (pestaña Socios). Es la regla para repartir: cada tarea va a quien tiene ese rol')
    for (const s of conFicha) {
      const f = s.ficha!
      lineas.push(`- ${s.nombre} [${s.id}] · ${f.rol}. ${f.seOcupa.map((x) => `${x.titulo}: ${x.detalle}`).join(' ')}${f.cruces.length ? ` Cruces: ${f.cruces.join(' ')}` : ''}`)
    }
  }

  lineas.push('', `CÓMO VE CADA SOCIO SU PANEL (bloques de Inicio y secciones del menú, en orden). Bloques posibles: ${Object.entries(BLOQUES).map(([k, v]) => `${k} = "${v}"`).join('; ')}`)
  for (const s of d.socios) {
    const t = R.tableroDe(d, s.id)
    lineas.push(`- ${s.nombre}: ${t.propio ? `Inicio: ${t.inicio.join(', ')} · menú: ${t.secciones.join(', ')} · de lo escuchado ve: ${t.escuchado.join(', ') || 'todo'}` : `de fábrica (Inicio: ${t.inicio.join(', ')} · menú: ${t.secciones.join(', ')} · de lo escuchado ve todo)`}`)
  }

  lineas.push('', 'FECHAS (noches). "En lista" son los anotados de la app de listas, que se lee tres veces por día; "ingresaron", los que se marcaron en la puerta')
  const noches = d.noches.filter((n) => n.dia >= desde && n.dia <= R.sumarDias(hoy, 60)).sort((a, b) => (a.dia < b.dia ? -1 : 1))
  for (const n of noches) {
    if (!R.tieneProgramar(n) && n.estado !== 'cancelada') {
      lineas.push(`- ${n.dia}: sin programa${archivos('noche', n.id)}`)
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
    const lista = R.textoLista(d, n.dia, hoy)
    if (lista) datos.push(lista)
    const falta = n.dia >= hoy && n.estado !== 'cancelada' ? R.faltantes(n, d.tareas, hoy) : []
    lineas.push(`- ${n.dia}: ${datos.join(' · ')}${archivos('noche', n.id)}${falta.length ? ` · FALTA: ${falta.join('; ')}` : ''}`)
  }

  const barra = [...d.fudo].sort((x, y) => (x.dia < y.dia ? 1 : -1)).slice(0, 20)
  if (barra.length) {
    lineas.push('', 'BARRA (lo vendido en el bar, leído de Fudo; lo de madrugada cuenta para la noche anterior). "Sin cerrar" son mesas o cuentas todavía abiertas')
    for (const f of barra) {
      const medios = f.medios.map((m) => `${m.nombre} $${m.total.toLocaleString('es-AR')}`).join(', ')
      const mas = f.productos.slice(0, 5).map((x) => `${x.nombre} (${x.cantidad})`).join(', ')
      lineas.push(`- ${f.dia}: vendido $${f.total.toLocaleString('es-AR')} en ${f.ventas} ventas, cobrado $${f.cobrado.toLocaleString('es-AR')}${f.abiertas ? `, ${f.abiertas} sin cerrar` : ''}${medios ? ` · por ${medios}` : ''}${mas ? ` · lo más vendido: ${mas}` : ''}`)
    }
  }

  const entradas = [...d.passline].sort((x, y) => (x.dia < y.dia ? 1 : -1)).slice(0, 25)
  if (entradas.length) {
    lineas.push('', 'PASSLINE (tickets por evento; no se actualiza solo, es la última lectura). "Emitidos" incluye cortesías; "validados" son los QR leídos en la puerta; "venta" es lo vendido por la web')
    for (const e of entradas) lineas.push(`- ${e.dia}: ${e.nombre} · ${e.emitidos} emitidos de ${e.aforo} · ${e.validados} validados · venta $${e.venta.toLocaleString('es-AR')} · leído ${e.leidoEl.slice(0, 10)}`)
  }

  const reunion = R.reunionAbierta(d)
  const ultima = R.ultimaCerrada(d)
  lineas.push('', `REUNIÓN: ${reunion ? `hay una abierta del ${reunion.dia}` : 'no hay ninguna abierta'}${ultima ? ` · la última cerrada fue el ${ultima.dia}` : ''}`)

  const decisiones = d.decisiones.filter((x) => x.dia >= R.sumarDias(hoy, -45)).sort((a, b) => (a.dia < b.dia ? 1 : -1))
  if (decisiones.length) {
    lineas.push('', 'DECISIONES Y AVISOS RECIENTES')
    for (const x of decisiones) lineas.push(`- [${x.id}] ${x.dia} (${x.tipo}): ${x.texto}${x.responsableId ? ` · a cargo de ${nombre(x.responsableId)}` : ''}${archivos('decision', x.id)}`)
  }

  // Puede haber cientos: van primero las que cierran tareas o cambian responsables, después las más nuevas.
  const urgente = (tipo: string) => (tipo === 'responsable' ? 0 : tipo === 'tarea_cumplida' ? 1 : 2)
  const pendientes = [...R.propuestasPendientes(d)].sort((a, b) => urgente(a.tipo) - urgente(b.tipo) || (a.dichoEl < b.dichoEl ? 1 : -1))
  const escuchado = pendientes.map((p) => `- [${p.id}] ${p.tipo}: ${p.resumen} · lo dijo ${nombre(p.dijo)} el ${p.dichoEl.slice(0, 10)}${p.duda ? ` · duda: ${p.duda}` : ''}`)

  const dudosos = d.pagos.filter((g) => R.sinVerificar(g, d))
  if (dudosos.length) {
    lineas.push('', `MOVIMIENTOS SIN VERIFICAR (${dudosos.length}; entraron solos desde WhatsApp con una duda):`)
    for (const g of dudosos.slice(0, 40)) lineas.push(`- [${g.id}] ${g.dia} ${g.tipo === 'ingreso' ? 'entró de' : 'salió a'} ${g.aQuien} $${g.monto.toLocaleString('es-AR')} · duda: ${d.propuestas.find((x) => x.id === g.propuestaId)?.duda || 'sin detalle'}`)
  }
  const corregido = R.fotoVigente(d)?.datos.correcciones ?? []
  if (corregido.length) {
    lineas.push('', 'CORRECCIONES A LOS NÚMEROS GENERALES DE FINANZAS (las últimas):')
    for (const c of corregido.slice(-8)) lineas.push(`- ${c.cuando.slice(0, 10)} · ${nombre(c.por)}: ${c.que}`)
  }

  if (d.pagos.length) {
    const pend = d.pagos.filter((g) => g.estado === 'pendiente').sort((x, y) => ((x.vence ?? '') < (y.vence ?? '') ? -1 : 1))
    if (pend.length) {
      lineas.push('', 'PLATA PENDIENTE (todavía no se pagó o no se cobró)')
      for (const g of pend) {
        lineas.push(`- [${g.id}] ${g.tipo === 'ingreso' ? 'A cobrar de' : 'A pagar a'} ${g.aQuien}: $${g.monto.toLocaleString('es-AR')} · ${g.vence ? `para el ${g.vence}${g.vence < hoy ? ' (atrasado)' : ''}` : 'sin fecha'}${g.nota ? ` · ${g.nota}` : ''}${g.comprobante ? '' : ' · sin comprobante'}${archivos('pago', g.id)}`)
      }
    }
    const hechos = d.pagos.filter((g) => g.estado !== 'pendiente').sort((x, y) => (x.dia < y.dia ? 1 : -1)).slice(0, 40)
    if (hechos.length) {
      lineas.push('', 'INGRESOS Y EGRESOS CARGADOS (los últimos)')
      for (const g of hechos) {
        lineas.push(`- [${g.id}] ${g.dia}: ${g.tipo === 'ingreso' ? 'entró' : 'salió'} $${g.monto.toLocaleString('es-AR')} ${g.tipo === 'ingreso' ? 'de' : 'a'} ${g.aQuien}${g.medio ? ` · ${g.medio}` : ''}${g.pagoSocioId ? ` · pagó ${nombre(g.pagoSocioId)}` : ''}${g.nota ? ` · ${g.nota}` : ''}${g.comprobante ? '' : ' · sin comprobante'}${archivos('pago', g.id)}`)
      }
    }
  }

  const foto = R.fotoVigente(d)
  lineas.push('', `NÚMEROS GENERALES DE FINANZAS (la foto vigente). Los carga solo quien lleva las finanzas, con cargar_foto_plata, cuando sube su archivo de cierre. ${foto ? `Es del ${foto.dia} (${foto.fuente}); hoy es ${hoy}.` : 'Todavía no hay ninguna cargada.'}`)
  if (foto) {
    const f = foto.datos
    const n = (x: number) => Math.round(x).toLocaleString('es-AR')
    lineas.push(`- Deuda total: $${n(R.totalDeuda(f))}`)
    for (const r of f.deuda) lineas.push(`- Deuda · ${r.rubro} $${n(r.total)}: ${r.items.map((i) => `${i.nombre} ${n(i.monto)}`).join('; ')}`)
    if (f.ventas.length) lineas.push(`- Venta neta por mes (llega hasta ${f.ventas[f.ventas.length - 1].mes}): ${f.ventas.map((v) => `${v.mes} ${n(v.neto)}`).join('; ')}`)
    lineas.push(`- Se va por mes: ${f.gastos.map((g) => `${g.nombre} ${n(g.monto)}`).join('; ') || 'sin cargar'} · queda por mes ${n(f.queda)} · en las cuentas ${n(f.liquidez)}`)
    if (f.futuras.length) lineas.push(`- Compromisos que vienen: ${f.futuras.map((g) => `${g.nombre} ${n(g.monto)}`).join('; ')}`)
    const barra = R.barraPorMes(d.fudo, f.ventas[f.ventas.length - 1]?.mes ?? '')
    if (barra.length) lineas.push(`- Barra según Fudo en los meses que la foto no trae (solo barra, sin entradas ni sponsors): ${barra.map((m) => `${m.mes} ${n(m.total)} en ${m.noches} noches`).join('; ')}`)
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
    const nuevas = [...d.memoria].sort((a, b) => (a.creadaEl < b.creadaEl ? 1 : -1)).slice(0, 150)
    const recuerdos = queEntran(nuevas.map((m) => `- ${m.creadaEl.slice(0, 10)} · ${nombre(m.socioId)}: ${m.texto}`), TOPE_MEMORIA)
    lineas.push('', 'MEMORIA COMPARTIDA (lo que los socios te fueron contando)', ...recuerdos.reverse())
  }
  if (escuchado.length) {
    const libre = TOPE_ESTADO - lineas.join('\n').length - 300
    const entran = queEntran(escuchado, Math.min(libre, TOPE_ESCUCHADO))
    const resto = escuchado.length - entran.length
    lineas.push('', `ESCUCHADO EN WHATSAPP, LA WEB E INSTAGRAM, PENDIENTE DE CONFIRMAR (${escuchado.length} en total)`, ...entran)
    if (resto) lineas.push(`(y ${resto} más que no entran acá: se ven en Inicio y en Finanzas, y van apareciendo a medida que se resuelven estas)`)
  }
  return lineas.join('\n').slice(0, TOPE_ESTADO)
}
