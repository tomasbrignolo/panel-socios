-- Etapa 11 · Historial de actas y temas que pasan de una reunión a la siguiente.
-- Cada acta guarda qué quedó sin tratar, y un tema sin tratar sigue pendiente hasta que se trate.
-- Se pega en Supabase → SQL Editor → Run. Se puede correr más de una vez.
alter table reuniones add column if not exists pasaron jsonb not null default '{}';
alter table decisiones add column if not exists estado_tema text check (estado_tema in ('pasa', 'tratado'));
