-- La ficha de cada socio: su rol, de qué se ocupa y dónde se cruza con los demás.
-- La ven los cinco en la pestaña Socios y Yamandú la usa como regla para repartir tareas.
-- Forma: { "rol": "", "resumen": "", "seOcupa": [{ "titulo": "", "detalle": "" }], "cruces": [""] }
alter table socios add column if not exists ficha jsonb;
