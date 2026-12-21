-- Etapa 13 · Cualquier socio puede corregir los números generales de Plata hablando con Yamandú.
-- Antes solo podía tocar una foto quien la había cargado o el administrador.
-- Cada corrección queda anotada dentro de la foto (quién, cuándo y qué decía antes).
-- Se pega en Supabase → SQL Editor → Run, después de numeros.sql. Se puede correr más de una vez.
drop policy if exists finanzas_cargar on finanzas;
create policy finanzas_cargar on finanzas for all to authenticated using (yo() is not null) with check (yo() is not null);
