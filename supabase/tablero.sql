-- Etapa 4 · Cada socio arma su panel charlando con Yamandú.
-- Se pega en Supabase → SQL Editor → Run, después de asistente.sql. Se puede correr más de una vez.

-- Pasos de preparación: cualquier socio suma, toma o corrige los que quedan a su cargo.
-- Quitar un paso lo apaga; no se borra nada.
alter table plantilla add column if not exists activo boolean not null default true;
drop policy if exists plantilla_sumar on plantilla;
create policy plantilla_sumar on plantilla for insert to authenticated with check (responsable_id = yo() or soy_admin());
drop policy if exists plantilla_cambiar on plantilla;
create policy plantilla_cambiar on plantilla for update to authenticated using (yo() is not null) with check (responsable_id = yo() or soy_admin());

-- Lo que cada socio hace siempre. La tarea de cada vez la genera el panel.
create table if not exists rutinas (
  id text primary key,
  titulo text not null,
  responsable_id text not null references socios(id),
  frecuencia text not null check (frecuencia in ('semanal', 'mensual')),
  dia integer not null check (dia between 0 and 28),
  activa boolean not null default true,
  creada_el text not null
);
alter table rutinas enable row level security;
drop policy if exists rutinas_leer on rutinas;
create policy rutinas_leer on rutinas for select to authenticated using (yo() is not null);
drop policy if exists rutinas_propias on rutinas;
create policy rutinas_propias on rutinas for all to authenticated using (responsable_id = yo()) with check (responsable_id = yo());

-- Cómo ve el panel cada socio. El id es el del socio y cada uno cambia solo el suyo.
create table if not exists preferencias (
  id text primary key references socios(id),
  inicio jsonb not null default '[]',
  secciones jsonb not null default '[]',
  escuchado jsonb not null default '[]'
);
alter table preferencias enable row level security;
drop policy if exists preferencias_leer on preferencias;
create policy preferencias_leer on preferencias for select to authenticated using (yo() is not null);
drop policy if exists preferencias_propias on preferencias;
create policy preferencias_propias on preferencias for all to authenticated using (id = yo()) with check (id = yo());

do $$
declare t text;
begin
  foreach t in array array['rutinas', 'preferencias'] loop
    begin
      execute format('alter publication supabase_realtime add table %I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
