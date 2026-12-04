/** Un bloque de la respuesta de Claude, tal como viaja por la API. */
export type Bloque =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean }
  | { type: string; [k: string]: unknown }

export interface Mensaje {
  role: 'user' | 'assistant'
  content: string | Bloque[]
}

export interface Respuesta {
  contenido: Bloque[]
  fin: string | null
}

export async function pedir(
  destino: { url: string; cabeceras: Record<string, string> },
  mensajes: Mensaje[],
  estado: string,
  hoy: string,
): Promise<Respuesta> {
  let r: Response
  try {
    r = await fetch(destino.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...destino.cabeceras },
      body: JSON.stringify({ mensajes, estado, hoy }),
    })
  } catch {
    throw new Error('No hay conexión con el asistente. Revisá internet y probá de nuevo.')
  }
  const cuerpo = (await r.json().catch(() => null)) as { contenido?: Bloque[]; fin?: string | null; error?: string } | null
  if (cuerpo?.error) throw new Error(cuerpo.error)
  if (!r.ok || !cuerpo?.contenido) throw new Error('El asistente no pudo responder. Probá de nuevo.')
  // El razonamiento interno no se guarda ni se reenvía.
  return { contenido: cuerpo.contenido.filter((b) => b.type === 'text' || b.type === 'tool_use'), fin: cuerpo.fin ?? null }
}
