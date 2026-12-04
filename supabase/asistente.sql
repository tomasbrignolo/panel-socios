-- Etapa 3 · Asistente del panel e Ideas. Se pega en Supabase → SQL Editor → Run, después de oyente.sql.
-- Se puede correr más de una vez.

-- Lo que el asistente sabe del negocio. El texto se carga aparte: nunca va al repositorio.
create table if not exists contexto (
  id text primary key,
  texto text not null,
  actualizado timestamptz not null default now()
);
alter table contexto enable row level security;
drop policy if exists contexto_leer on contexto;
create policy contexto_leer on contexto for select to authenticated using (yo() is not null);
drop policy if exists contexto_admin on contexto;
create policy contexto_admin on contexto for all to authenticated using (soy_admin()) with check (soy_admin());

-- Lo que cada socio necesita del panel.
create table if not exists sugerencias (
  id text primary key,
  socio_id text not null references socios(id),
  texto text not null,
  estado text not null default 'nueva' check (estado in ('nueva','en_curso','hecha','descartada')),
  respuesta text not null default '',
  creada_el text not null,
  resuelta_el text
);
alter table sugerencias enable row level security;
drop policy if exists sugerencias_leer on sugerencias;
create policy sugerencias_leer on sugerencias for select to authenticated using (yo() is not null);
drop policy if exists sugerencias_crear on sugerencias;
create policy sugerencias_crear on sugerencias for insert to authenticated with check (socio_id = yo() and estado = 'nueva');
drop policy if exists sugerencias_cambiar on sugerencias;
create policy sugerencias_cambiar on sugerencias for update to authenticated using (yo() is not null) with check (yo() is not null);

create or replace function regla_sugerencias() returns trigger language plpgsql as $$
begin
  if soy_admin() then return new; end if;
  if old.socio_id = yo() and new.estado = 'descartada' and new.texto = old.texto and new.socio_id = old.socio_id then
    return new;
  end if;
  raise exception 'El estado de las sugerencias lo marca el administrador.';
end $$;
drop trigger if exists sugerencias_reglas on sugerencias;
create trigger sugerencias_reglas before update on sugerencias for each row execute function regla_sugerencias();

do $$ begin
  alter publication supabase_realtime add table sugerencias;
exception when duplicate_object then null; end $$;

-- Lo que el agente aprende hablando con cada socio. Lo comparten los cinco.
create table if not exists memoria (
  id text primary key,
  texto text not null,
  socio_id text not null references socios(id),
  creada_el text not null
);
alter table memoria enable row level security;
drop policy if exists memoria_leer on memoria;
create policy memoria_leer on memoria for select to authenticated using (yo() is not null);
drop policy if exists memoria_crear on memoria;
create policy memoria_crear on memoria for insert to authenticated with check (socio_id = yo());
drop policy if exists memoria_admin on memoria;
create policy memoria_admin on memoria for all to authenticated using (soy_admin()) with check (soy_admin());

-- El consejo que Yamandú le deja al equipo cada día. Uno por día; lo guarda el primero que entra.
create table if not exists consejos (
  id text primary key,
  dia text not null unique,
  texto text not null,
  socio_id text not null references socios(id),
  creado_el text not null
);
alter table consejos enable row level security;
drop policy if exists consejos_leer on consejos;
create policy consejos_leer on consejos for select to authenticated using (yo() is not null);
drop policy if exists consejos_crear on consejos;
create policy consejos_crear on consejos for insert to authenticated with check (socio_id = yo());
drop policy if exists consejos_admin on consejos;
create policy consejos_admin on consejos for all to authenticated using (soy_admin()) with check (soy_admin());

do $$ begin
  alter publication supabase_realtime add table consejos;
exception when duplicate_object then null; end $$;

-- El oyente de WhatsApp le deja apuntes a Yamandú: solo puede agregar filas "wa_...", no leer ni cambiar nada.
drop policy if exists contexto_oyente on contexto;
create policy contexto_oyente on contexto for insert to authenticated with check (es_oyente() and id like 'wa\_%');
