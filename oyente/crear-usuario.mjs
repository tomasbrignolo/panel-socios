// Crea el usuario del oyente en el panel con una clave al azar que nadie ve:
// se genera acá, se guarda en el llavero de la Mac y se usa para registrarlo.
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const env = Object.fromEntries(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../.env.local'), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
)
const clave = randomBytes(24).toString('base64url')
const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } })
const { data, error } = await sb.auth.signUp({ email: 'oyente@yamanduaudioclub.com', password: clave })
if (error) { console.log('No se pudo crear:', error.message); process.exit(1) }
execFileSync('security', ['add-generic-password', '-U', '-s', 'yamandu-oyente', '-a', 'panel', '-w', clave])
console.log('Usuario creado y clave guardada en el llavero.', data.session ? 'Ya puede entrar.' : 'Falta confirmarlo en la base.')
