-- Etapa 11 · Llaves para que cada socio conecte su Claude al panel (supabase/functions/conector).
-- Se pega en Supabase → SQL Editor → Run, después de schema.sql. Se puede correr más de una vez.
-- De cada llave se guarda solo la huella: la llave se le muestra al socio una única vez, al generarla.
create table if not exists llaves_conector (
  huella text primary key,
  socio_id text not null references socios(id),
  creada_el timestamptz not null default now(),
  ultima_vez timestamptz,
  revocada_el timestamptz
);
alter table llaves_conector enable row level security;
-- Cada socio ve solo si tiene llave y cuándo se usó. Nadie la lee ni la escribe a mano: solo las funciones de abajo.
drop policy if exists llaves_conector_mia on llaves_conector;
create policy llaves_conector_mia on llaves_conector for select to authenticated using (socio_id = yo());

-- Genera la llave de quien llama y da de baja la anterior. Devuelve la llave: es la única vez que se ve.
create or replace function nueva_llave_conector() returns text
language plpgsql security definer set search_path = public as $$
declare
  socio text := yo();
  llave text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if socio is null then raise exception 'Solo para socios.'; end if;
  update llaves_conector set revocada_el = now() where socio_id = socio and revocada_el is null;
  insert into llaves_conector (huella, socio_id) values (encode(sha256(llave::bytea), 'hex'), socio);
  return llave;
end $$;

-- Da de baja la llave de quien llama: su Claude deja de poder leer el panel.
create or replace function baja_llave_conector() returns void
language sql security definer set search_path = public as $$
  update llaves_conector set revocada_el = now() where socio_id = yo() and revocada_el is null;
$$;

revoke all on function nueva_llave_conector(), baja_llave_conector() from public, anon;
grant execute on function nueva_llave_conector(), baja_llave_conector() to authenticated;
