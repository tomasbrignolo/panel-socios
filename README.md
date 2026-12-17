# Yamandú · Panel de socios

Panel interno de los cinco socios: tareas por socio, ficha por fecha con checklist y reunión semanal con acta.

## Probarlo en esta computadora

```bash
npm install
npm run dev
```

Sin configurar nada funciona en **modo de prueba**: los datos quedan en el navegador y se entra eligiendo un socio. Sirve para mirar y probar; no se comparte con nadie.

```bash
npm test        # pruebas de las reglas
npm run build   # arma la versión para publicar en dist/
```

## Publicarlo para los cinco

Estos pasos los hace Tomás una sola vez.

1. **Crear la base.** En supabase.com, crear una cuenta y un proyecto nuevo.
2. **Cargar la estructura.** Pegar `supabase/schema.sql` entero en *SQL Editor* y tocar *Run*. Después hacer lo mismo con `supabase/socios.local.sql`, que tiene los mails reales y no se sube a GitHub.
3. **Crear los usuarios.** En *Authentication → Users → Add user*, crear uno por socio con el mismo mail que se puso en el paso 2. Cada uno después cambia su clave.
   Para que cada socio arme su panel charlando con Yamandú, correr también `supabase/tablero.sql` (después de `asistente.sql`) y volver a publicar la función `asistente`.
4. **Subir el código a GitHub.** Crear un repositorio y subir esta carpeta.
5. **Conectar la web con la base.** Poner en `.env.production` la *Project URL* y la clave *anon public* que da Supabase en *Project Settings → API*.
6. **Activar la publicación.** En *Settings → Pages*, elegir *GitHub Actions*. Cada vez que se sube un cambio, se publica solo.

La clave `anon` de Supabase puede estar a la vista: los datos están protegidos por usuario en la base (`schema.sql`).

## Cómo está armado

- `src/domain/reglas.ts`: todas las reglas del panel, sin pantalla ni base. Si hay que cambiar cómo funciona algo, es acá. `reglas.test.ts` las prueba.
- `src/data/`: dónde se guardan los datos. `local.ts` (navegador) y `supabase.ts` (nube) cumplen la misma interfaz de `repo.ts`.
- `src/ui/`: pantallas. No deciden reglas: llaman a `reglas.ts`.
- `supabase/schema.sql`: tablas, permisos y las mismas reglas aplicadas en la base.

## Lo que no va en este repositorio

Contraseñas, datos bancarios, documentos, ni información sensible del negocio. Los datos de ejemplo de `src/data/seed.ts` son solo agenda pública y tareas genéricas.
