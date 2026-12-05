-- Invitaciones: cada socio crea su cuenta con un link personal, sin depender del mail.
-- El link lleva un código; acá se guarda solo su huella. La base rechaza cualquier cuenta
-- nueva que no traiga el código de ese socio sin usar. Con esto la confirmación por mail
-- de Supabase queda apagada: la reemplaza el código.
--
-- Para invitar o reinvitar a alguien, generar un código al azar y cargar su huella:
--   insert into invitaciones (socio_id, huella) values ('fabri', encode(sha256(convert_to('<código>', 'utf8')), 'hex'))
--   on conflict (socio_id) do update set huella = excluded.huella, usada_el = null;
-- El link es  <dirección del panel>/#/invitacion/<código>
create table if not exists invitaciones (
  socio_id text primary key references socios(id),
  huella text not null,
  usada_el timestamptz
);
-- Sin políticas: nadie la lee ni la toca desde el panel.
alter table invitaciones enable row level security;

create or replace function validar_invitacion() returns trigger language plpgsql security definer set search_path = public as $$
declare
  socio text;
  codigo text := new.raw_user_meta_data ->> 'invitacion';
begin
  select id into socio from socios where lower(email) = lower(new.email);
  if socio is null or codigo is null then
    raise exception 'Hace falta una invitación para crear una cuenta.';
  end if;
  update invitaciones set usada_el = now()
    where socio_id = socio and usada_el is null and huella = encode(sha256(convert_to(codigo, 'utf8')), 'hex');
  if not found then
    raise exception 'La invitación no corresponde o ya se usó.';
  end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'invitacion';
  return new;
end $$;

drop trigger if exists validar_invitacion on auth.users;
create trigger validar_invitacion before insert on auth.users for each row execute function validar_invitacion();
