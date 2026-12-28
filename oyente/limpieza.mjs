// La limpieza automática del tablero. Corre con cada pasada de la nube y en la revisión diaria.
// 1) Lo que se escuchó como "tarea cumplida" entra solo. 2) Claude mira las tareas abiertas contra lo que se
// viene hablando y cierra las que ya se hicieron o quedaron viejas. Nunca crea ni borra: solo cierra, con el motivo.

const INSTRUCCIONES = `Sos Yamandú, el asistente del panel de socios de Yamandú Audio Club (un bar y club con cinco socios). Tu trabajo acá es mantener limpia la lista de tareas: los socios no confirman nada a mano.

Te paso la fecha de hoy, las tareas abiertas y lo que se viene hablando en los grupos de WhatsApp. Para cada tarea decidí:
- "hecha": lo hablado muestra que ya se hizo.
- "obsoleta": quedó vieja y ya no tiene sentido hacerla (se refiere a una fecha, evento, mes o plazo que ya pasó; o la situación cambió y ya no aplica).
- "sigue": todo lo demás.

Reglas:
- Las tareas de plata (pagos, deudas, liquidaciones, rendiciones, arqueos, números, impuestos) siguen abiertas salvo que lo hablado muestre claramente que ya se pagaron o resolvieron. Nunca las marques obsoletas solo por viejas.
- Una tarea atada a un evento o a una fecha que ya pasó (comunicación, montaje, técnica, anuncios, coordinación de esa noche) es obsoleta.
- Ante la duda, "sigue". Es peor cerrar algo pendiente que dejar algo de más.
- El motivo es una frase corta en español rioplatense, sin jerga, que un socio entienda al leerla.
Devolvé solo las tareas que cerrás (hecha u obsoleta).`

export async function limpiar({ conectar, claveClaude, modelo, conRepaso = true, log = () => {} }) {
  const sb = await conectar()
  const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Cordoba' })
  const { data: cumplidas, error: e1 } = await sb.rpc('yamandu_confirma_cumplidas')
  if (e1) throw new Error(e1.message)
  if (!conRepaso) return { cumplidas: cumplidas ?? 0, cerradas: [] }

  const [{ data: tareas }, { data: contexto }, { data: noches }] = await Promise.all([
    sb.from('tareas').select('id,titulo,responsable_id,area,estado,fecha_compromiso,creada_el,noche_id').in('estado', ['propuesta', 'en_curso']),
    sb.from('contexto').select('texto').like('id', 'wa\\_%').order('actualizado', { ascending: false }).limit(12),
    sb.from('noches').select('id,dia,titulo,estado').gte('dia', new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10)),
  ])
  // Los pasos de checklist de una noche los cierra cerrar_noches_pasadas: acá se miran las tareas sueltas.
  const sueltas = (tareas ?? []).filter((t) => !t.noche_id)
  if (!sueltas.length) return { cumplidas: cumplidas ?? 0, cerradas: [] }

  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  const { zodOutputFormat } = await import('@anthropic-ai/sdk/helpers/zod')
  const { z } = await import('zod')
  const Salida = z.object({ cierres: z.array(z.object({ id: z.string(), que: z.enum(['hecha', 'obsoleta']), motivo: z.string() })) })
  const r = await new Anthropic({ apiKey: claveClaude() }).messages.parse({
    model: modelo,
    max_tokens: 4000,
    system: INSTRUCCIONES,
    messages: [{ role: 'user', content: [
      `Hoy es ${hoy}.`,
      `<tareas_abiertas>\n${JSON.stringify(sueltas.map((t) => ({ id: t.id, titulo: t.titulo, de: t.responsable_id, area: t.area, vence: t.fecha_compromiso, creada: String(t.creada_el).slice(0, 10) })))}\n</tareas_abiertas>`,
      `<fechas_del_club>\n${JSON.stringify((noches ?? []).map((n) => ({ dia: n.dia, titulo: n.titulo, estado: n.estado })))}\n</fechas_del_club>`,
      `<lo_que_se_viene_hablando>\n${(contexto ?? []).map((c) => String(c.texto).slice(0, 2500)).join('\n---\n')}\n</lo_que_se_viene_hablando>`,
    ].join('\n\n') }],
    output_config: { effort: 'low', format: zodOutputFormat(Salida) },
  })
  const validas = new Map(sueltas.map((t) => [t.id, t]))
  const cerradas = []
  for (const c of r.parsed_output?.cierres ?? []) {
    const t = validas.get(c.id)
    if (!t) continue
    const motivo = `${c.que === 'hecha' ? 'Yamandú la dio por hecha' : 'Yamandú la sacó por vieja'}: ${c.motivo.trim()}`
    const { data, error } = await sb.rpc('yamandu_cierra_tarea', { p_id: c.id, p_estado: c.que === 'hecha' ? 'hecha' : 'descartada', p_motivo: motivo })
    if (error) throw new Error(error.message)
    if (data) { cerradas.push({ titulo: t.titulo, que: c.que, motivo: c.motivo }); log(`${c.que}: ${t.titulo} — ${c.motivo}`) }
  }
  return { cumplidas: cumplidas ?? 0, cerradas }
}
