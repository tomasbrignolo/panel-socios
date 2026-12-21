# Asistente oyente

Lee el grupo de WhatsApp de los cinco socios desde esta Mac, en solo lectura, y deja en el panel **propuestas** (tareas, datos de fechas, decisiones, pagos, avisos) para que un socio las confirme. No escribe en WhatsApp y nada entra al panel sin confirmación.

## Cómo funciona

1. Lee los mensajes nuevos del grupo desde la base local de WhatsApp de escritorio.
2. Transcribe los audios acá mismo; no los sube a ningún lado.
3. Quita claves, datos bancarios, documentos y mails.
4. Le manda el tramo y el estado del panel a Claude (API de Anthropic) y recibe propuestas con formato fijo.
5. Las guarda en la tabla `propuestas`. En el panel aparecen como "El asistente escuchó".

El texto completo de los mensajes queda en esta Mac. Al panel sube solo cada propuesta con una cita corta.

## Instalación (una vez)

1. **Base:** pegar `supabase/oyente.sql` en Supabase → SQL Editor → Run.
2. **Usuario del oyente:** correr `node oyente/crear-usuario.mjs`. Crea `oyente@yamanduaudioclub.com` con una clave al azar que nadie ve y la guarda en el llavero de la Mac. Después hay que confirmarlo en Supabase → SQL Editor con `update auth.users set email_confirmed_at = now() where email = 'oyente@yamanduaudioclub.com';`. No es un socio: solo puede leer el estado del panel y dejar propuestas.
3. **Clave de la API de Claude:** se crea en platform.claude.com y se guarda en el llavero (el comando la pide sin mostrarla):

   ```bash
   security add-generic-password -s yamandu-oyente -a anthropic -w
   ```
4. **Transcripción de audios:**

   ```bash
   python3 -m venv oyente/.venv && oyente/.venv/bin/pip install mlx-whisper imageio-ffmpeg
   ```

   La primera transcripción descarga el modelo (unos 1,5 GB).
5. **Permiso de macOS:** la primera vez, macOS pregunta si se permite acceder a datos de otras apps. Hay que aceptar, o dar "Acceso total al disco" a la app desde la que corre (Terminal o Claude) en Ajustes del Sistema → Privacidad y seguridad.

## Uso

```bash
node oyente/oyente.mjs --seco                 # muestra qué leería, sin gastar ni cargar nada
node oyente/oyente.mjs --desde 2026-11-19     # primera corrida: desde qué día
node oyente/oyente.mjs                        # corridas siguientes: solo lo nuevo
```

Guarda por dónde va en `~/Library/Application Support/yamandu-oyente/estado.json`. Si una corrida falla, no avanza y vuelve a leer ese tramo la próxima vez.

Para que corra solo cada dos horas, ver `com.yamandu.oyente.plist` (no se instala solo).

## Web e Instagram

En cada corrida, después de los grupos, `publicado.mjs` lee la portada de yamanduaudioclub.com y las publicaciones de @yamandu.audioclub de los últimos 30 días, y las compara con las tareas abiertas. Deja propuestas de "tarea cumplida" y de datos de fechas, que un socio confirma. Lo que ya se confirmó o descartó no se vuelve a proponer, y si nada cambió en el día no se llama a Claude.

```bash
node oyente/oyente.mjs --publicado    # muestra qué propondría, sin cargar nada (usa Claude)
```

Instagram se lee con la API oficial de Meta. Hace falta una clave de acceso con permiso de lectura de la cuenta (`instagram_basic`, `pages_show_list`, `pages_read_engagement`), guardada en el llavero:

```bash
security add-generic-password -s yamandu-oyente -a instagram -w
```

Sin esa clave usa la copia `instagram.json` de la carpeta del oyente, si tiene menos de 3 días. Si no hay ninguna de las dos, sigue solo con la web y lo avisa en el registro.

## Anotados en las listas

En cada corrida trae de la app de listas cuántos se anotaron y cuántos ingresaron por evento, y lo guarda en la tabla `listas` del panel (`supabase/listas.sql`). La función `resumen_para_panel` de esa base devuelve solo cantidades y pide una clave, que está en el llavero (cuenta `listas`). En la base está solo su huella: si se cambia una, hay que cambiar la otra.

## Límites

- Lee solo los grupos de la lista `GRUPOS` de `oyente.mjs`. De "PAGOS / ADM ALMAS" se pide proponer solo lo que involucra a Yamandú.
- Si WhatsApp rearma su base y renumera los mensajes, sigue desde la fecha del último leído.
- Depende de que esta Mac esté prendida y WhatsApp de escritorio sincronizado.
- Procesa hasta 350 mensajes por corrida.
- Los audios transcriptos tienen errores: toda cifra que salga de un audio llega marcada "con dudas".
- Si WhatsApp cambia su base local en una actualización, el lector puede dejar de funcionar hasta ajustarlo.

## Fudo (ventas del bar)

`fudo.mjs` lee de Fudo lo vendido y guarda en la tabla `fudo` del panel (`supabase/fudo.sql`) solo sumas por noche: ventas, total, cobrado, medios de pago y lo más vendido. Lo vendido hasta las 8 de la mañana cuenta para la noche anterior. Reservas y arqueos de caja no están en la API de Fudo.

En Fudo hace falta la "API Pública General" activa (Administración > Integraciones) y un usuario de API con un rol que solo pueda ver ventas y gastos. Sus dos claves van al llavero:

```bash
security add-generic-password -U -s yamandu-oyente -a fudo-key -w
security add-generic-password -U -s yamandu-oyente -a fudo-secret -w
```

Corre en cada pasada del oyente. Además, `com.yamandu.fudo.plist` lo repasa cada dos horas (14, 16, 20, 0, 2, 4 y 6), y ahí solo lee si esa noche hay fecha armada en el panel.

```bash
node oyente/fudo.mjs --dias 40   # primera carga
node oyente/fudo.mjs --seco      # ver qué leería, sin guardar
```

## En la nube (lo que no necesita la Mac)

Fudo, la app de listas, la web, Instagram y los avisos al celular corren solos en GitHub (`.github/workflows/oyente.yml` → `oyente/nube.mjs`), esté o no prendida la Mac:

- Pasada completa a las 12:20, 18:20 y 22:20.
- Repaso de la barra a las 14, 16, 20, 0, 2, 4 y 6, solo si esa noche hay fecha en el panel.

La Mac queda solo para los grupos de WhatsApp (el plist `com.yamandu.oyente` corre `oyente.mjs --solo-whatsapp`; el de Fudo, `com.yamandu.fudo`, queda descargado), que se leen de la app instalada y no se pueden mudar. Passline sigue a pedido.

- **Claves:** viajan en un solo secreto del repositorio, `OYENTE_CLAVES`. Para cargarlo o renovarlo: `bash oyente/claves-para-la-nube.sh` (las copia del llavero al portapapeles sin mostrarlas) y pegar en GitHub → Settings → Secrets and variables → Actions.
- **El registro es público** (el repositorio lo es): `nube.mjs` solo dice si cada paso anduvo o falló, nunca lo que leyó.
- **Avisos sin repetir:** qué se avisó hoy se guarda en la tabla `estado_oyente` del panel (`supabase/estado_oyente.sql`).
- **Probar a mano:** en GitHub → Actions → "Oyente en la nube" → Run workflow. En la Mac: `node oyente/nube.mjs todo --sin-avisos`.
- GitHub puede atrasar unos minutos cada pasada, y pausa las tareas programadas si el repositorio pasa 60 días sin cambios (avisa por mail y se reactiva con un clic).
