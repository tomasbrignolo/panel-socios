-- Panel de socios de Yamandú · base de datos
-- Se pega entero en Supabase → SQL Editor → Run. Se puede correr más de una vez.
-- Antes de correrlo, reemplazá los cinco mails de abajo por los reales.

create table if not exists socios (
  id text primary key,
  nombre text not null,
  area text not null,
  es_admin boolean not null default false,
  email text not null unique
);

insert into socios (id, nombre, area, es_admin, email) values
  ('tomas',   'Tomás',   'comunicacion',  true,  'tomas@ejemplo.com'),
  ('fabri',   'Fabri',   'operacion',     false, 'fabri@ejemplo.com'),
  ('tincho',  'Tincho',  'finanzas',      false, 'tincho@ejemplo.com'),
  ('berni',   'Berni',   'mantenimiento', false, 'berni@ejemplo.com'),
  ('agustin', 'Agustín', 'agenda',        false, 'agustin@ejemplo.com')
on conflict (id) do nothing;

create table if not exists tareas (
  id text primary key,
  titulo text not null,
  responsable_id text not null references socios(id),
  creador_id text not null references socios(id),
  area text not null,
  fecha_compromiso date,
  estado text not null check (estado in ('propuesta','en_curso','hecha','descartada')),
  hecha_el date,
  noche_id text,
  paso text,
  origen text not null default 'manual',
  creada_el text not null,
  historial jsonb not null default '[]'
);

create table if not exists noches (
  id text primary key,
  dia date not null unique,
  titulo text not null default '',
  formato text,
  estado text not null default 'idea',
  line jsonb not null default '[]',
  horarios text not null default '',
  ingreso text,
  precios text not null default '',
  press_kit text not null default '',
  sponsors text not null default '',
  acuerdo text not null default '',
  notas text not null default '',
  asistencia integer,
  venta_barra bigint,
  venta_entradas bigint,
  costo_artista bigint
);

create table if not exists plantilla (
  id text generated always as (clave) stored,
  clave text primary key,
  titulo text not null,
  responsable_id text not null references socios(id),
  area text not null,
  dias integer not null,
  formatos jsonb not null default '[]'
);

insert into plantilla (clave, titulo, responsable_id, area, dias) values
  ('line',      'Line cerrado',                              'agustin', 'agenda',        -14),
  ('presskit',  'Press kit y fotos recibidos',               'agustin', 'agenda',        -12),
  ('horarios',  'Horarios definidos',                        'fabri',   'operacion',     -10),
  ('ingreso',   'Sistema de ingreso y precios definidos',    'fabri',   'operacion',     -10),
  ('ticketera', 'Evento creado en ticketera o lista',        'fabri',   'operacion',      -9),
  ('piezas',    'Piezas publicadas',                         'tomas',   'comunicacion',   -7),
  ('pauta',     'Pauta fondeada',                            'tincho',  'finanzas',       -7),
  ('cobertura', 'Cobertura de foto y video contratada',      'tomas',   'comunicacion',   -5),
  ('tecnica',   'Técnica confirmada',                        'berni',   'mantenimiento',  -3),
  ('personal',  'Personal asignado',                         'fabri',   'operacion',      -3),
  ('numeros',   'Números de la noche cargados',              'tincho',  'finanzas',        2)
on conflict (clave) do nothing;

create table if not exists reuniones (
  id text primary key,
  dia date not null,
  asistentes jsonb not null default '[]',
  cerrada boolean not null default false,
  cerrada_el text,
  notas text not null default ''
);

create table if not exists decisiones (
  id text primary key,
  reunion_id text references reuniones(id),
  texto text not null,
  responsable_id text references socios(id),
  dia date not null,
  creada_por text not null references socios(id),
  tipo text not null default 'decision'
);

-- ---------- quién soy ----------

create or replace function yo() returns text language sql stable security definer set search_path = public as $$
  select id from socios where lower(email) = lower(auth.jwt() ->> 'email')
$$;

create or replace function soy_admin() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select es_admin from socios where id = yo()), false)
$$;

create or replace function hoy_ar() returns date language sql stable as $$
  select (now() at time zone 'America/Argentina/Cordoba')::date
$$;

-- ---------- permisos: solo los cinco socios leen y escriben ----------

alter table socios     enable row level security;
alter table tareas     enable row level security;
alter table noches     enable row level security;
alter table plantilla  enable row level security;
alter table reuniones  enable row level security;
alter table decisiones enable row level security;

drop policy if exists socios_leer on socios;
create policy socios_leer on socios for select to authenticated using (yo() is not null);

do $$
declare t text;
begin
  foreach t in array array['tareas','noches','reuniones','decisiones'] loop
    execute format('drop policy if exists %I on %I', t || '_todo', t);
    execute format('create policy %I on %I for all to authenticated using (yo() is not null) with check (yo() is not null)', t || '_todo', t);
  end loop;
end $$;

drop policy if exists plantilla_leer on plantilla;
create policy plantilla_leer on plantilla for select to authenticated using (yo() is not null);
drop policy if exists plantilla_admin on plantilla;
create policy plantilla_admin on plantilla for all to authenticated using (soy_admin()) with check (soy_admin());

-- ---------- reglas del panel, también en la base ----------

create or replace function regla_tareas() returns trigger language plpgsql as $$
declare
  vencida boolean;
  reunion text;
begin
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

drop trigger if exists tareas_reglas on tareas;
create trigger tareas_reglas before update on tareas for each row execute function regla_tareas();

create or replace function regla_reuniones() returns trigger language plpgsql as $$
begin
  if old.cerrada then
    raise exception 'Esta reunión ya está cerrada.';
  end if;
  if new.cerrada and not soy_admin() then
    raise exception 'El acta la cierra el administrador.';
  end if;
  return new;
end $$;

drop trigger if exists reuniones_reglas on reuniones;
create trigger reuniones_reglas before update on reuniones for each row execute function regla_reuniones();

create or replace function regla_decisiones() returns trigger language plpgsql as $$
begin
  if new.reunion_id is not null and exists (select 1 from reuniones where id = new.reunion_id and cerrada) then
    raise exception 'Esa reunión ya está cerrada. Anotalo en la próxima.';
  end if;
  return new;
end $$;

drop trigger if exists decisiones_reglas on decisiones;
create trigger decisiones_reglas before insert or update on decisiones for each row execute function regla_decisiones();

-- ---------- cambios en tiempo real ----------

do $$
declare t text;
begin
  foreach t in array array['tareas','noches','plantilla','reuniones','decisiones'] loop
    begin
      execute format('alter publication supabase_realtime add table %I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
