-- Etapa 8 · Tickets y validados de cada evento de Passline. Solo cantidades y montos, sin datos de personas.
-- Se pega en Supabase → SQL Editor → Run, después de oyente.sql. Se puede correr más de una vez.
create table if not exists passline (
  id text primary key,
  dia date not null,
  nombre text not null default '',
  emitidos integer not null default 0,
  aforo integer not null default 0,
  venta numeric not null default 0,
  validados integer not null default 0,
  estado text not null default '',
  leido_el text not null
);
alter table passline enable row level security;
drop policy if exists passline_leer on passline;
create policy passline_leer on passline for select to authenticated using (yo() is not null);
drop policy if exists passline_oyente on passline;
create policy passline_oyente on passline for all to authenticated using (es_oyente()) with check (es_oyente());
do $$
begin
  alter publication supabase_realtime add table passline;
exception when duplicate_object then null;
end $$;
