-- Etapa 12 · Estado del sistema: cuándo corrió por última vez cada cosa y cómo le fue.
-- Se pega en Supabase → SQL Editor → Run, después de oyente.sql y asistente.sql. Se puede correr más de una vez.
create table if not exists salud (
  id text primary key,
  cuando text not null,
  ok boolean not null,
  detalle text not null default '',
  partes jsonb not null default '[]'
);
alter table salud enable row level security;
drop policy if exists salud_leer on salud;
create policy salud_leer on salud for select to authenticated using (yo() is not null);
drop policy if exists salud_oyente on salud;
create policy salud_oyente on salud for all to authenticated using (es_oyente()) with check (es_oyente());
do $$
begin
  alter publication supabase_realtime add table salud;
exception when duplicate_object then null;
end $$;

-- De dónde salió cada mejora: de un socio, del Claude de un socio o de la revisión diaria.
alter table sugerencias add column if not exists origen text not null default 'socio';
-- La revisión diaria lee lo anotado (para no repetir) y deja sus sugerencias a nombre del administrador.
drop policy if exists sugerencias_oyente_ver on sugerencias;
create policy sugerencias_oyente_ver on sugerencias for select to authenticated using (es_oyente());
drop policy if exists sugerencias_oyente_crear on sugerencias;
create policy sugerencias_oyente_crear on sugerencias for insert to authenticated with check (es_oyente() and origen = 'revision' and estado = 'nueva');
-- Para avisar si quedó plata sin verificar o repetida. Solo lectura.
drop policy if exists pagos_oyente_ver on pagos;
create policy pagos_oyente_ver on pagos for select to authenticated using (es_oyente());
-- Lo que se viene hablando en los grupos, para que las sugerencias tengan que ver con el trabajo real. Solo lectura.
drop policy if exists contexto_oyente_ver on contexto;
create policy contexto_oyente_ver on contexto for select to authenticated using (es_oyente() and id like 'wa\_%');
