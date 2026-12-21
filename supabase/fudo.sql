-- Etapa 7 · Lo vendido en el bar por noche, leído de Fudo. Solo sumas, sin datos de personas.
-- Se pega en Supabase → SQL Editor → Run, después de oyente.sql. Se puede correr más de una vez.
create table if not exists fudo (
  id text primary key,
  dia date not null,
  ventas integer not null default 0,
  abiertas integer not null default 0,
  personas integer not null default 0,
  total numeric not null default 0,
  cobrado numeric not null default 0,
  medios jsonb not null default '[]',
  productos jsonb not null default '[]',
  leido_el text not null
);
alter table fudo enable row level security;
drop policy if exists fudo_leer on fudo;
create policy fudo_leer on fudo for select to authenticated using (yo() is not null);
drop policy if exists fudo_oyente on fudo;
create policy fudo_oyente on fudo for all to authenticated using (es_oyente()) with check (es_oyente());
do $$
begin
  alter publication supabase_realtime add table fudo;
exception when duplicate_object then null;
end $$;
