-- Etapa 12 · El recordatorio de cerrar los números (oyente/avisar.mjs) necesita saber de cuándo es la última foto de Plata.
-- El oyente no puede leer finanzas, y no hace falta: esta función le da solo la fecha, sin ningún monto.
-- Se pega en Supabase → SQL Editor → Run, después de finanzas.sql. Se puede correr más de una vez.
create or replace function dia_ultima_foto() returns text
language sql security definer set search_path = public stable as $$
  select max(dia) from finanzas where es_oyente() or yo() is not null;
$$;
revoke all on function dia_ultima_foto() from public, anon;
grant execute on function dia_ultima_foto() to authenticated;
