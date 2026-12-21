-- Etapa 9 · Lo que el oyente necesita recordar entre corridas cuando corre en la nube (qué avisos mandó hoy).
-- Se pega en Supabase → SQL Editor → Run, después de oyente.sql. Se puede correr más de una vez.
create table if not exists estado_oyente (
  clave text primary key,
  valor jsonb not null default '{}'
);
alter table estado_oyente enable row level security;
drop policy if exists estado_oyente_oyente on estado_oyente;
create policy estado_oyente_oyente on estado_oyente for all to authenticated using (es_oyente()) with check (es_oyente());
