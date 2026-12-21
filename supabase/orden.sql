-- Etapa 10 · Que el tablero no junte vencidas de noches que ya pasaron.
-- A los tres días, la noche queda como realizada y los pasos de su checklist que nadie tildó se cierran
-- con la fecha de esa noche. La llama el oyente en cada pasada de la nube; no puede tocar ninguna otra cosa.
-- Se pega en Supabase → SQL Editor → Run, después de oyente.sql. Se puede correr más de una vez.
create or replace function cerrar_noches_pasadas() returns integer
language plpgsql security definer set search_path = public as $$
declare
  corte date := (now() at time zone 'America/Argentina/Cordoba')::date - 3;
  cerradas integer;
begin
  if not (es_oyente() or yo() is not null) then raise exception 'sin permiso'; end if;
  update tareas t set estado = 'hecha', hecha_el = n.dia::date,
    historial = t.historial || jsonb_build_array(jsonb_build_object(
      'por', 'oyente', 'que', 'Se cerró sola: la noche ya pasó',
      'cuando', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS')))
  from noches n
  where t.noche_id = n.id and n.dia::date <= corte and n.estado <> 'cancelada' and t.estado in ('propuesta', 'en_curso');
  get diagnostics cerradas = row_count;
  update noches set estado = 'realizada' where dia::date <= corte and estado in ('confirmada', 'publicada');
  return cerradas;
end $$;
revoke all on function cerrar_noches_pasadas() from public, anon;
grant execute on function cerrar_noches_pasadas() to authenticated;
