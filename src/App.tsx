import { useEffect, useState } from 'react'
import { useDatos } from './data/useDatos'
import { borrarDatosLocales } from './data/local'
import { esVencida, reunionAbierta, tableroDe } from './domain/reglas'
import { Asistente } from './ui/Asistente'
import { Avisos } from './ui/Avisos'
import { FichaNoche } from './ui/FichaNoche'
import { Ideas } from './ui/Ideas'
import { Plata } from './ui/Plata'
import { Socios } from './ui/Socios'
import { Inicial, ir } from './ui/comunes'
import { Fechas, Inicio, Reunion, Tareas } from './ui/pantallas'

function useRuta(): string[] {
  const leer = () => window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
  const [ruta, setRuta] = useState(leer)
  useEffect(() => {
    const cambiar = () => {
      setRuta(leer())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', cambiar)
    return () => window.removeEventListener('hashchange', cambiar)
  }, [])
  return ruta
}

function Ingreso() {
  const { datos, modo, acciones } = useDatos()
  const [mail, setMail] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')
  const [enviado, setEnviado] = useState(false)
  return (
    <main className="ingreso">
      <img src="./logo.png" alt="Yamandú" width="240" />
      <h1>Panel de socios</h1>
      {modo === 'local' ? (
        <>
          <p className="bajada">Versión de prueba: los datos quedan en este navegador. Elegí con quién entrar.</p>
          <div className="elegir">
            {datos.socios.map((s) => (
              <button key={s.id} className="boton grande" onClick={() => acciones.entrarComo(s.id)}>
                <Inicial socio={s} chico />
                {s.nombre}
              </button>
            ))}
          </div>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setError('')
            acciones.ingresar(mail, clave).catch((x) => setError(x instanceof Error ? x.message : 'No se pudo entrar.'))
          }}
        >
          <label>Mail<input type="email" autoComplete="username" required value={mail} onChange={(e) => setMail(e.target.value)} /></label>
          <label>Clave<input type="password" autoComplete="current-password" required value={clave} onChange={(e) => setClave(e.target.value)} /></label>
          {error && <p className="nota aviso" role="alert">{error}</p>}
          <button className="boton primario grande">Entrar</button>
          {enviado ? (
            <p className="nota">Te mandamos un mail con un enlace para elegir tu clave. Puede tardar unos minutos.</p>
          ) : (
            <button
              type="button"
              className="enlace"
              onClick={() => {
                setError('')
                if (!mail.trim()) return setError('Escribí tu mail arriba y volvé a tocar acá.')
                acciones.recuperar(mail).then(() => setEnviado(true)).catch((x) => setError(x instanceof Error ? x.message : 'No se pudo mandar el mail.'))
              }}
            >
              Olvidé mi clave
            </button>
          )}
        </form>
      )}
    </main>
  )
}

/** Llegó con su link de invitación: elige su clave y queda adentro, sin pasar por el mail. */
function Registro({ codigo }: { codigo: string }) {
  const { acciones } = useDatos()
  const [mail, setMail] = useState('')
  const [clave, setClave] = useState('')
  const [otra, setOtra] = useState('')
  const [error, setError] = useState('')
  const [creando, setCreando] = useState(false)
  return (
    <main className="ingreso">
      <img src="./logo.png" alt="Yamandú" width="240" />
      <h1>Bienvenido al panel</h1>
      <p className="bajada">Este link es tu invitación. Poné tu mail y elegí una clave: con eso vas a entrar siempre. Adentro te espera Yamandú para armar tu parte.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (clave.length < 8) return setError('Usá al menos 8 caracteres en la clave.')
          if (clave !== otra) return setError('Las dos claves no coinciden.')
          setError('')
          setCreando(true)
          acciones.registrar(mail, clave, codigo).catch((x) => {
            setCreando(false)
            setError(x instanceof Error ? x.message : 'No pudimos crear tu cuenta.')
          })
        }}
      >
        <label>Tu mail<input type="email" autoComplete="username" required value={mail} onChange={(e) => setMail(e.target.value)} /></label>
        <label>Elegí tu clave<input type="password" autoComplete="new-password" required value={clave} onChange={(e) => setClave(e.target.value)} /></label>
        <label>Repetila<input type="password" autoComplete="new-password" required value={otra} onChange={(e) => setOtra(e.target.value)} /></label>
        {error && <p className="nota aviso" role="alert">{error}</p>}
        <button className="boton primario grande" disabled={creando}>{creando ? 'Creando tu cuenta…' : 'Crear mi cuenta y entrar'}</button>
        <a className="enlace" href="#/">Ya tengo cuenta</a>
      </form>
    </main>
  )
}

function ElegirClave() {
  const { acciones } = useDatos()
  const [clave, setClave] = useState('')
  const [otra, setOtra] = useState('')
  const [error, setError] = useState('')
  return (
    <main className="ingreso">
      <img src="./logo.png" alt="Yamandú" width="240" />
      <h1>Elegí tu clave</h1>
      <p className="bajada">Es la que vas a usar para entrar al panel con tu mail. Solo la conocés vos.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (clave.length < 8) return setError('Usá al menos 8 caracteres.')
          if (clave !== otra) return setError('Las dos claves no coinciden.')
          setError('')
          acciones.elegirClave(clave).catch((x) => setError(x instanceof Error ? x.message : 'No se pudo guardar la clave.'))
        }}
      >
        <label>Clave nueva<input type="password" autoComplete="new-password" required value={clave} onChange={(e) => setClave(e.target.value)} /></label>
        <label>Repetila<input type="password" autoComplete="new-password" required value={otra} onChange={(e) => setOtra(e.target.value)} /></label>
        {error && <p className="nota aviso" role="alert">{error}</p>}
        <button className="boton primario grande">Guardar y entrar</button>
      </form>
    </main>
  )
}

export function App() {
  const { datos, yo, hoy, modo, aviso, cargando, error, eligeClave, acciones } = useDatos()
  const [seccion, parametro] = useRuta()

  if (cargando) return <main className="ingreso"><p className="bajada">Cargando el panel…</p></main>
  if (error) {
    return (
      <main className="ingreso">
        <h1>No pudimos cargar el panel</h1>
        <p className="bajada">{error}</p>
        <button className="boton primario" onClick={() => window.location.reload()}>Probar de nuevo</button>
      </main>
    )
  }
  if (eligeClave) return <ElegirClave />
  if (!yo && modo === 'nube' && seccion === 'invitacion' && parametro) return <Registro codigo={parametro} />
  if (!yo) return (
    <>
      <Ingreso />
      <div className="aviso-flotante" role="status" aria-live="polite">{aviso && <p>{aviso}</p>}</div>
    </>
  )

  const vencidas = datos.tareas.filter((t) => esVencida(t, hoy)).length
  const hayReunion = !!reunionAbierta(datos)
  const ideasNuevas = yo.esAdmin ? datos.sugerencias.filter((s) => s.estado === 'nueva').length : 0
  const plataAtrasada = datos.pagos.filter((p) => p.estado === 'pendiente' && !!p.vence && p.vence < hoy).length
  const pestanas = [
    { id: 'inicio', ruta: '', nombre: 'Inicio' },
    { id: 'tareas', ruta: 'tareas', nombre: 'Tareas', marca: vencidas || undefined },
    { id: 'fechas', ruta: 'fechas', nombre: 'Fechas' },
    { id: 'reunion', ruta: 'reunion', nombre: 'Reunión', marca: hayReunion ? '•' : undefined },
    { id: 'plata', ruta: 'plata', nombre: 'Finanzas', marca: plataAtrasada || undefined },
    { id: 'socios', ruta: 'socios', nombre: 'Socios' },
    { id: 'ideas', ruta: 'ideas', nombre: 'Desarrollo', marca: ideasNuevas || undefined },
  ]
  const menu = tableroDe(datos, yo.id).secciones.flatMap((id) => pestanas.filter((p) => p.id === id))
  const actual = seccion === 'fecha' ? 'fechas' : seccion ?? ''

  return (
    <div className="marco">
      <header className="tope">
        <button className="marca" onClick={() => ir('/')} aria-label="Ir al inicio">
          <img src="./logo.png" alt="Yamandú" height="22" />
          <span>Panel de socios</span>
        </button>
        <button className="yo" onClick={() => acciones.salir()} title="Salir">
          <Inicial socio={yo} chico />
          <span>Salir</span>
        </button>
      </header>

      <nav className="navegacion" aria-label="Secciones">
        {menu.map((p) => (
          <button key={p.ruta} aria-current={actual === p.ruta ? 'page' : undefined} onClick={() => ir(`/${p.ruta}`)}>
            {p.nombre}
            {p.marca && <i>{p.marca}</i>}
          </button>
        ))}
      </nav>

      <main className="contenido">
        {!seccion && <Inicio />}
        <Avisos />
        {seccion === 'tareas' && <Tareas socioId={parametro} />}
        {seccion === 'fechas' && <Fechas />}
        {seccion === 'fecha' && parametro && <FichaNoche key={parametro} id={parametro} />}
        {seccion === 'reunion' && <Reunion />}
        {seccion === 'plata' && <Plata />}
        {seccion === 'socios' && <Socios />}
        {seccion === 'ideas' && <Ideas />}
        {modo === 'local' && (
          <footer className="pie">
            Versión de prueba con datos de ejemplo guardados en este navegador.{' '}
            <button
              className="enlace"
              onClick={() => {
                if (!window.confirm('¿Borrar lo cargado en esta prueba y volver a los datos de ejemplo?')) return
                borrarDatosLocales(window.localStorage)
                window.location.reload()
              }}
            >
              Volver a empezar
            </button>
          </footer>
        )}
      </main>

      <Asistente />
      <div className="aviso-flotante" role="status" aria-live="polite">{aviso && <p>{aviso}</p>}</div>
    </div>
  )
}
