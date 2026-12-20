-- Etapa 5 · Panel general de finanzas: la foto de los números del bar.
-- Se pega en Supabase → SQL Editor → Run, después de tablero.sql. Se puede correr más de una vez.
-- Acá va solo la estructura. Los números se cargan aparte y no se guardan en el repositorio.

create table if not exists finanzas (
  id text primary key,
  dia text not null,
  fuente text not null default '',
  datos jsonb not null,
  socio_id text not null references socios(id),
  creado_el text not null
);
alter table finanzas enable row level security;
drop policy if exists finanzas_leer on finanzas;
create policy finanzas_leer on finanzas for select to authenticated using (yo() is not null);
drop policy if exists finanzas_cargar on finanzas;
create policy finanzas_cargar on finanzas for all to authenticated using (socio_id = yo() or soy_admin()) with check (socio_id = yo() or soy_admin());

do $$ begin
  alter publication supabase_realtime add table finanzas;
exception when duplicate_object then null; end $$;
