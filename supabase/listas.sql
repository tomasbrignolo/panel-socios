-- Etapa 5 · Anotados e ingresos de la app de listas. Solo cantidades, sin datos de personas.
-- Se pega en Supabase → SQL Editor → Run, después de oyente.sql. Se puede correr más de una vez.
create table if not exists listas (
  id text primary key,
  dia date not null,
  nombre text not null default '',
  anotados integer not null default 0,
  ingresaron integer not null default 0,
  leido_el text not null
);
alter table listas enable row level security;
drop policy if exists listas_leer on listas;
create policy listas_leer on listas for select to authenticated using (yo() is not null);
drop policy if exists listas_oyente on listas;
create policy listas_oyente on listas for all to authenticated using (es_oyente()) with check (es_oyente());
do $$
begin
  alter publication supabase_realtime add table listas;
exception when duplicate_object then null;
end $$;
