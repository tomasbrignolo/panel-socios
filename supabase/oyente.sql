-- Etapa 2 · Asistente oyente. Se pega en Supabase → SQL Editor → Run, después de schema.sql.
-- Se puede correr más de una vez.

create table if not exists propuestas (
  id text primary key,
  tipo text not null check (tipo in ('tarea_nueva','tarea_cumplida','dato_fecha','decision','pago','aviso')),
  resumen text not null,
  cita text not null default '',
  dijo text not null default '',
  dicho_el text not null default '',
  confianza text not null default 'alta' check (confianza in ('alta','a_confirmar')),
  duda text not null default '',
  datos jsonb not null default '{}',
  estado text not null default 'pendiente' check (estado in ('pendiente','confirmada','descartada')),
  resuelta_por text references socios(id),
  resuelta_el text,
  creada_el text not null
);

create table if not exists pagos (
  id text primary key,
  dia date not null,
  a_quien text not null,
  monto bigint not null,
  medio text not null default '',
  pago_socio_id text references socios(id),
  unidad text not null default 'yamandu',
  nota text not null default '',
  propuesta_id text,
  creado_por text not null references socios(id)
);

-- El oyente entra con un usuario propio que no es socio: solo lee el estado del panel y deja propuestas.
create or replace function es_oyente() returns boolean language sql stable as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = 'oyente@yamanduaudioclub.com'
$$;

alter table propuestas enable row level security;
alter table pagos      enable row level security;

drop policy if exists propuestas_socios on propuestas;
create policy propuestas_socios on propuestas for all to authenticated using (yo() is not null) with check (yo() is not null);
drop policy if exists propuestas_oyente_ver on propuestas;
create policy propuestas_oyente_ver on propuestas for select to authenticated using (es_oyente());
drop policy if exists propuestas_oyente_crear on propuestas;
create policy propuestas_oyente_crear on propuestas for insert to authenticated with check (es_oyente() and estado = 'pendiente');

drop policy if exists pagos_socios on pagos;
create policy pagos_socios on pagos for all to authenticated using (yo() is not null) with check (yo() is not null);

drop policy if exists socios_oyente on socios;
create policy socios_oyente on socios for select to authenticated using (es_oyente());
drop policy if exists tareas_oyente on tareas;
create policy tareas_oyente on tareas for select to authenticated using (es_oyente());
drop policy if exists noches_oyente on noches;
create policy noches_oyente on noches for select to authenticated using (es_oyente());

do $$
declare t text;
begin
  foreach t in array array['propuestas','pagos'] loop
    begin
      execute format('alter publication supabase_realtime add table %I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

select 'oyente listo' as resultado;
