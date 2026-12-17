-- Etapa 6 · Fotos y archivos que se suman desde la charla con Yamandú.
-- Se pega en Supabase → SQL Editor → Run, después de asistente.sql. Se puede correr más de una vez.
-- Los archivos van a la carpeta privada "comprobantes", que ya existe; acá queda a qué pertenece cada uno.
create table if not exists adjuntos (
  id text primary key,
  destino text not null check (destino in ('noche', 'tarea', 'decision', 'pago')),
  destino_id text not null,
  ruta text not null,
  nombre text not null,
  tipo text not null default '',
  socio_id text not null references socios(id),
  creado_el text not null,
  quitado boolean not null default false
);
alter table adjuntos enable row level security;
drop policy if exists adjuntos_leer on adjuntos;
create policy adjuntos_leer on adjuntos for select to authenticated using (yo() is not null);
drop policy if exists adjuntos_sumar on adjuntos;
create policy adjuntos_sumar on adjuntos for insert to authenticated with check (yo() is not null);
-- Cualquier socio puede mover una fecha de día, y sus fotos la acompañan.
drop policy if exists adjuntos_cambiar on adjuntos;
create policy adjuntos_cambiar on adjuntos for update to authenticated using (yo() is not null) with check (yo() is not null);

-- Lo que las políticas no pueden comparar: quién lo sumó no cambia, y lo quita solo esa persona.
create or replace function regla_adjuntos() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    -- Al guardar un cambio el panel manda la fila entera: si ya existe, decide la regla de abajo.
    if new.socio_id is distinct from yo() and not exists (select 1 from adjuntos where id = new.id) then
      raise exception 'Cada socio suma archivos a su nombre.';
    end if;
    return new;
  end if;
  if new.socio_id <> old.socio_id or new.ruta <> old.ruta then
    raise exception 'Ese archivo no se puede cambiar por otro.';
  end if;
  if new.quitado <> old.quitado and old.socio_id is distinct from yo() then
    raise exception 'Lo quita quien lo sumó.';
  end if;
  return new;
end $$;
drop trigger if exists adjuntos_reglas on adjuntos;
create trigger adjuntos_reglas before insert or update on adjuntos for each row execute function regla_adjuntos();

do $$
begin
  alter publication supabase_realtime add table adjuntos;
exception when duplicate_object then null;
end $$;
