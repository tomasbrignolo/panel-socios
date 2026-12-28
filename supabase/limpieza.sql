-- Etapa 12 · Que el tablero se limpie solo.
-- Yamandú (el oyente) da por hechas las tareas que escuchó cumplidas y saca las que quedaron viejas,
-- sin esperar a que un socio lo confirme. Solo puede cerrar tareas abiertas: no crea, no borra, no cambia nada más.
-- Se pega en Supabase → SQL Editor → Run, después de orden.sql. Se puede correr más de una vez.

create or replace function regla_tareas() returns trigger language plpgsql as $$
declare
  vencida boolean;
  reunion text;
begin
  -- La limpieza automática de Yamandú (supabase/limpieza.sql) no pasa por las reglas de los socios.
  if es_oyente() then return new; end if;

  -- Cada socio marca como hechas solo las suyas.
  if new.estado = 'hecha' and old.estado <> 'hecha' and old.responsable_id <> yo() then
    raise exception 'Solo quien tiene la tarea puede marcarla como hecha.';
  end if;

  -- Regla 1: la fecha de una propuesta la pone quien se hace cargo.
  if old.estado = 'propuesta' and new.estado = 'en_curso' and old.responsable_id <> yo() then
    raise exception 'La fecha la pone quien se hace cargo de la tarea.';
  end if;

  -- Regla 2: una tarea vencida solo se resuelve dentro de una reunión abierta.
  vencida := old.estado = 'en_curso' and old.fecha_compromiso is not null and old.fecha_compromiso < hoy_ar();
  if vencida and (
       new.fecha_compromiso is distinct from old.fecha_compromiso
    or new.responsable_id <> old.responsable_id
    or new.estado = 'descartada'
  ) then
    reunion := new.historial -> -1 ->> 'reunionId';
    if reunion is null or not exists (select 1 from reuniones where id = reunion and not cerrada) then
      -- Excepción: una fecha que se cancela o cambia de día mueve sus propios pasos.
      if new.noche_id is null or new.paso is null then
        raise exception 'Las tareas vencidas se resuelven dentro de la reunión semanal.';
      end if;
    end if;
  end if;
  return new;
end $$;

-- Cierra una tarea abierta: 'hecha' o 'descartada', con el motivo en el historial.
create or replace function yamandu_cierra_tarea(p_id text, p_estado text, p_motivo text) returns boolean
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not es_oyente() then raise exception 'sin permiso'; end if;
  if p_estado not in ('hecha', 'descartada') then raise exception 'estado no válido'; end if;
  update tareas set estado = p_estado,
    hecha_el = case when p_estado = 'hecha' then (now() at time zone 'America/Argentina/Cordoba')::date else hecha_el end,
    historial = historial || jsonb_build_array(jsonb_build_object(
      'por', 'yamandu', 'que', left(p_motivo, 300),
      'cuando', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS')))
  where id = p_id and estado in ('propuesta', 'en_curso');
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke all on function yamandu_cierra_tarea(text, text, text) from public, anon;
grant execute on function yamandu_cierra_tarea(text, text, text) to authenticated;

-- Lo que se escuchó como "tarea cumplida" entra solo: la tarea queda hecha y la propuesta, resuelta.
create or replace function yamandu_confirma_cumplidas() returns integer
language plpgsql security definer set search_path = public as $$
declare p record; n integer := 0;
begin
  if not es_oyente() then raise exception 'sin permiso'; end if;
  for p in select id, resumen, duda, datos from propuestas where tipo = 'tarea_cumplida' and estado = 'pendiente' loop
    update tareas set estado = 'hecha', hecha_el = (now() at time zone 'America/Argentina/Cordoba')::date,
      historial = historial || jsonb_build_array(jsonb_build_object(
        'por', 'yamandu', 'que', left('Se escuchó cumplida: ' || p.resumen || case when p.duda <> '' then ' (' || p.duda || ')' else '' end, 400),
        'cuando', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS')))
    where id = p.datos->>'tareaId' and estado in ('propuesta', 'en_curso');
    update propuestas set estado = 'confirmada', resuelta_el = to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS') where id = p.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function yamandu_confirma_cumplidas() from public, anon;
grant execute on function yamandu_confirma_cumplidas() to authenticated;
