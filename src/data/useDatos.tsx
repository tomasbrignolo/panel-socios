import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as R from '../domain/reglas'
import type { Adjunto, ArchivoSubido, Datos, Decision, EstadoSugerencia, Noche, Pago, Propuesta, Reunion, Socio, Sugerencia, Tabla, Tarea } from '../domain/types'
import { ejecutarHerramienta } from '../asistente/herramientas'
import { MAX_ARCHIVO } from '../asistente/archivos'
import { crearRepo, type Fila, type Repo } from './repo'

interface Acciones {
  crearTarea(p: Omit<R.NuevaTarea, 'creadorId'>): void
  aceptar(t: Tarea, fecha: string): void
  hecha(t: Tarea): void
  reabrir(t: Tarea): void
  reprogramar(t: Tarea, fecha: string): void
  resolver(t: Tarea, r: Omit<R.Resolucion, 'por' | 'reunionId'>): void
  guardarNoche(n: Noche): void
  cancelarNoche(n: Noche): void
  abrirReunion(): void
  guardarReunion(r: Reunion): void
  cerrarReunion(r: Reunion): void
  marcarTema(d: Decision, tratado: boolean): void
  decidir(p: { texto: string; responsableId?: string | null; tipo?: Decision['tipo'] }): void
  confirmarPropuesta(p: Propuesta): void
  descartarPropuesta(p: Propuesta): void
  sugerir(texto: string): void
  responderSugerencia(s: Sugerencia, estado: EstadoSugerencia, respuesta: string): void
  /** Carga un ingreso o egreso, con su comprobante si lo hay. Devuelve si quedó cargado. */
  crearMovimiento(m: R.NuevoMovimiento, archivo: File | null): Promise<boolean>
  cerrarMovimiento(p: Pago): void
  /** Saca la marca de "sin verificar" de un movimiento que entró solo. */
  verificarMovimiento(p: Pago): void
  adjuntarComprobante(p: Pago, archivo: File): Promise<void>
  /** Dirección temporal para ver un comprobante. */
  comprobante(p: { comprobante?: string | null }): Promise<string>
  /** Ejecuta una acción pedida por el asistente con las reglas de siempre. Devuelve qué quedó hecho. */
  herramienta(nombre: string, entrada: unknown, archivos?: ArchivoSubido[]): Promise<string>
  /** Guarda un archivo de la charla en la carpeta privada. Todavía no queda adjunto a nada. */
  subirArchivo(archivo: File): Promise<ArchivoSubido>
  quitarAdjunto(a: Adjunto): void
  /** Los datos tal como están ahora, aunque la pantalla todavía no se haya redibujado. */
  leerDatos(): Datos
  /** Guarda el consejo del día para el equipo. Si otro socio ya lo guardó, queda el suyo. */
  guardarConsejo(texto: string): Promise<void>
  asistente(): ReturnType<Repo['asistente']>
  llaveConector(): ReturnType<Repo['llaveConector']>
  nuevaLlaveConector(): Promise<string>
  bajaLlaveConector(): Promise<void>
  entrarComo(id: string): Promise<void>
  ingresar(mail: string, clave: string): Promise<void>
  salir(): Promise<void>
  elegirClave(clave: string): Promise<void>
  recuperar(mail: string): Promise<void>
  registrar(mail: string, clave: string, codigo: string): Promise<void>
  avisar(texto: string): void
  /** Vuelve el tablero de quien está adentro a como viene de fábrica. */
  tableroDeFabrica(): void
  guardarAviso(s: { endpoint: string; p256dh: string; auth: string }): Promise<void>
}

interface Contexto {
  datos: Datos
  yo: Socio | null
  hoy: string
  modo: Repo['modo']
  aviso: string | null
  cargando: boolean
  error: string | null
  /** Entró desde un mail de invitación o recuperación y todavía no eligió su clave. */
  eligeClave: boolean
  acciones: Acciones
}

const Ctx = createContext<Contexto | null>(null)
const VACIO: Datos = { socios: [], tareas: [], noches: [], plantilla: [], reuniones: [], decisiones: [], propuestas: [], pagos: [], sugerencias: [], memoria: [], consejos: [], rutinas: [], preferencias: [], listas: [], adjuntos: [], finanzas: [], fudo: [], passline: [], salud: [] }

function mezclar<T extends { id: string }>(lista: T[], filas: T[]): T[] {
  const porId = new Map(filas.map((f) => [f.id, f]))
  const resto = lista.map((x) => porId.get(x.id) ?? x)
  const ids = new Set(lista.map((x) => x.id))
  return [...resto, ...filas.filter((f) => !ids.has(f.id))]
}

export function ProveedorDatos({ children }: { children: ReactNode }) {
  const [repo, setRepo] = useState<Repo | null>(null)
  const [datos, verDatos] = useState<Datos>(VACIO)
  const ultimos = useRef<Datos>(VACIO)
  const setDatos = useCallback((d: Datos) => {
    ultimos.current = d
    verDatos(d)
  }, [])
  const [yo, setYo] = useState<Socio | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [eligeClave, setEligeClave] = useState(false)
  const reloj = useRef<number>()
  const hoy = R.hoyArgentina()

  const avisar = useCallback((texto: string) => {
    setAviso(texto)
    window.clearTimeout(reloj.current)
    reloj.current = window.setTimeout(() => setAviso(null), 4500)
  }, [])

  const recargar = useCallback(
    async (r: Repo) => {
      try {
        const socio = await r.sesion()
        setYo(socio)
        if (socio || r.modo === 'local') setDatos(await r.cargar(hoy))
        setError(null)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No se pudieron cargar los datos.')
      } finally {
        setCargando(false)
      }
    },
    [hoy, setDatos],
  )

  useEffect(() => {
    let dejar = () => {}
    crearRepo().then((r) => {
      setRepo(r)
      setEligeClave(r.debeElegirClave())
      const inicial = r.avisoInicial()
      if (inicial) avisar(inicial)
      recargar(r)
      dejar = r.suscribir(() => recargar(r))
    })
    return () => dejar()
  }, [recargar, avisar])

  // Lo que el asistente escuchó entra solo al panel, también lo dudoso (queda marcado). La plata nunca espera: entra al historial o se descarta sola.
  const aplicadas = useRef(new Set<string>())
  useEffect(() => {
    if (!repo || !yo) return
    const nuevas = R.propuestasAutomaticas(datos).filter((p) => !aplicadas.current.has(p.id))
    if (!nuevas.length) return
    let actual = datos
    const cambios: Partial<Record<Tabla, Map<string, Fila>>> = {}
    for (const p of nuevas) {
      aplicadas.current.add(p.id)
      // Se vuelve a mirar con lo que ya entró en esta tanda, para no cargar dos veces el mismo pago.
      const ahora = new Date().toISOString().slice(0, 19)
      const sobra = R.sobraSola(p, actual)
      if (!sobra && !R.entraSola(p, actual)) continue
      try {
        const c = sobra ? R.descartarPropuesta(p, yo.id, ahora) : R.confirmarPropuesta(R.conAvisoDeParecido(p, actual), actual, yo, hoy, ahora)
        const n = { ...actual }
        for (const [tabla, lista] of Object.entries(c) as [Tabla, Fila[] | undefined][]) {
          if (!lista?.length) continue
          ;(n as Record<Tabla, unknown>)[tabla] = mezclar(n[tabla] as unknown as Fila[], lista)
          const m = (cambios[tabla] ??= new Map())
          for (const f of lista) m.set(f.id, f)
        }
        actual = n
      } catch {
        // Lo que no se puede aplicar solo queda para confirmar a mano.
      }
    }
    const tablas = Object.entries(cambios) as [Tabla, Map<string, Fila>][]
    if (!tablas.length) return
    setDatos(actual)
    Promise.all(tablas.map(([t, m]) => repo.guardar(t, [...m.values()]))).catch(() => recargar(repo))
  }, [datos, repo, yo, hoy, setDatos, recargar])

  const acciones = useMemo<Acciones>(() => {
    const ahora = () => new Date().toISOString().slice(0, 19)

    /** Guarda en pantalla al instante y después en la base. Si la base lo rechaza, vuelve atrás. */
    const guardarYEsperar = async (cambios: Partial<Record<Tabla, Fila[]>>) => {
      const n = { ...ultimos.current }
      for (const [tabla, filas] of Object.entries(cambios) as [Tabla, Fila[]][]) {
        ;(n as Record<Tabla, unknown>)[tabla] = mezclar(n[tabla] as unknown as Fila[], filas)
      }
      setDatos(n)
      if (!repo) return
      try {
        await Promise.all((Object.entries(cambios) as [Tabla, Fila[]][]).map(([t, f]) => repo.guardar(t, f)))
      } catch (e) {
        recargar(repo)
        throw e
      }
    }
    const guardar = (cambios: Partial<Record<Tabla, Fila[]>>) => {
      guardarYEsperar(cambios).catch((e) => avisar(e instanceof Error ? e.message : 'No se pudo guardar.'))
    }

    /** Corre una acción; si una regla la frena, muestra el motivo. */
    const intentar = (f: () => void) => {
      try {
        if (!yo) throw new R.ErrorRegla('Primero entrá al panel.')
        f()
      } catch (e) {
        avisar(e instanceof R.ErrorRegla ? e.message : 'Algo salió mal. Probá de nuevo.')
        if (!(e instanceof R.ErrorRegla)) console.error(e)
      }
    }
    const filas = (x: unknown[]) => x as Fila[]
    const abierta = () => R.reunionAbierta(datos)

    return {
      avisar,
      crearTarea: (p) => intentar(() => guardar({ tareas: filas([R.crearTarea({ ...p, creadorId: yo!.id }, ahora())]) })),
      aceptar: (t, fecha) => intentar(() => guardar({ tareas: filas([R.aceptarTarea(t, yo!.id, fecha, ahora())]) })),
      hecha: (t) => intentar(() => guardar({ tareas: filas([R.marcarHecha(t, yo!.id, ahora())]) })),
      reabrir: (t) => intentar(() => guardar({ tareas: filas([R.reabrirTarea(t, yo!.id, ahora())]) })),
      reprogramar: (t, fecha) => intentar(() => guardar({ tareas: filas([R.reprogramarAntes(t, yo!.id, fecha, hoy, ahora())]) })),
      resolver: (t, r) =>
        intentar(() => {
          const reunion = abierta()
          const resuelta = R.resolverVencida(t, { ...r, por: yo!.id, reunionId: reunion?.id ?? '' }, hoy, ahora(), reunion ?? undefined)
          guardar({ tareas: filas([resuelta]) })
        }),
      guardarNoche: (n) =>
        intentar(() => {
          const c = R.cambiosAlGuardarNoche(n, datos, yo!.id, hoy, ahora())
          guardar({ noches: filas(c.noches), tareas: filas(c.tareas), ...(c.adjuntos.length && { adjuntos: filas(c.adjuntos) }) })
        }),
      cancelarNoche: (n) =>
        intentar(() => {
          const r = R.cancelarNoche(n, datos.tareas, ahora(), yo!.id)
          guardar({ noches: filas([r.noche]), tareas: filas(r.tareas) })
        }),
      abrirReunion: () => intentar(() => guardar({ reuniones: filas([R.abrirReunion(datos, hoy)]) })),
      guardarReunion: (r) =>
        intentar(() => {
          if (datos.reuniones.find((x) => x.id === r.id)?.cerrada) throw new R.ErrorRegla('Esta reunión ya está cerrada.')
          guardar({ reuniones: filas([r]) })
        }),
      cerrarReunion: (r) =>
        intentar(() => {
          const c = R.cerrarReunion(r, yo!, datos, hoy, ahora())
          // Primero se sueltan los temas que pasan a la próxima: con el acta ya cerrada la base no deja tocarlos.
          ;(async () => {
            if (c.decisiones.length) await guardarYEsperar({ decisiones: filas(c.decisiones) })
            await guardarYEsperar({ reuniones: filas([c.reunion]) })
            const n = c.decisiones.length + (c.reunion.pasaron?.tareas.length ?? 0)
            avisar(n === 0 ? 'Acta cerrada. Quedó guardada.' : `Acta cerrada. ${n === 1 ? 'Pasa 1 pendiente' : `Pasan ${n} pendientes`} a la próxima reunión.`)
          })().catch((e) => avisar(e instanceof Error ? e.message : 'No se pudo cerrar el acta.'))
        }),
      marcarTema: (d, tratado) =>
        intentar(() => {
          const r = abierta()
          if (!r) throw new R.ErrorRegla('No hay una reunión abierta.')
          guardar({ decisiones: filas([R.marcarTema(d, r, tratado)]) })
        }),
      decidir: (p) =>
        intentar(() => guardar({ decisiones: filas([R.crearDecision({ ...p, reunion: abierta(), creadaPor: yo!.id }, hoy)]) })),
      confirmarPropuesta: (p) =>
        intentar(() => {
          const c = R.confirmarPropuesta(p, datos, yo!, hoy, ahora())
          guardar({
            propuestas: filas(c.propuestas),
            ...(c.plantilla && { plantilla: filas(c.plantilla) }),
            ...(c.tareas && { tareas: filas(c.tareas) }),
            ...(c.noches && { noches: filas(c.noches) }),
            ...(c.decisiones && { decisiones: filas(c.decisiones) }),
            ...(c.pagos && { pagos: filas(c.pagos) }),
          })
          avisar('Confirmado. Ya está en el panel.')
        }),
      descartarPropuesta: (p) => intentar(() => guardar({ propuestas: filas(R.descartarPropuesta(p, yo!.id, ahora()).propuestas) })),
      sugerir: (texto) =>
        intentar(() => {
          guardar({ sugerencias: filas([R.crearSugerencia(texto, yo!.id, ahora())]) })
          avisar('Anotada. Tomás la va a ver.')
        }),
      responderSugerencia: (s, estado, respuesta) =>
        intentar(() => guardar({ sugerencias: filas([R.responderSugerencia(s, yo!, estado, respuesta, ahora())]) })),
      crearMovimiento: async (m, archivo) => {
        try {
          if (!yo) throw new R.ErrorRegla('Primero entrá al panel.')
          if (archivo && archivo.size > MAX_ARCHIVO) throw new R.ErrorRegla('El archivo pesa más de 10 MB. Sacale una foto más liviana o comprimí el PDF.')
          const mov = R.crearMovimiento(m, yo.id, hoy)
          if (archivo && repo) {
            mov.comprobante = await repo.subirComprobante(archivo, mov.id)
            mov.comprobanteNombre = archivo.name
          }
          await guardarYEsperar({ pagos: filas([mov]) })
          avisar(m.estado === 'pendiente' ? 'Anotado como pendiente.' : 'Cargado.')
          return true
        } catch (e) {
          avisar(e instanceof Error ? e.message : 'No se pudo cargar.')
          return false
        }
      },
      cerrarMovimiento: (p) => intentar(() => guardar({ pagos: filas([R.cerrarMovimiento(p, hoy)]) })),
      verificarMovimiento: (p) => intentar(() => guardar({ propuestas: filas(R.verificarMovimiento(p, ultimos.current)) })),
      adjuntarComprobante: async (p, archivo) => {
        try {
          if (!repo) return
          if (archivo.size > MAX_ARCHIVO) throw new R.ErrorRegla('El archivo pesa más de 10 MB.')
          const ruta = await repo.subirComprobante(archivo, p.id)
          await guardarYEsperar({ pagos: filas([{ ...p, comprobante: ruta, comprobanteNombre: archivo.name }]) })
          avisar('Comprobante guardado.')
        } catch (e) {
          avisar(e instanceof Error ? e.message : 'No se pudo subir el comprobante.')
        }
      },
      guardarAviso: async (s) => {
        if (repo && yo) await repo.guardarAviso(yo.id, s)
      },
      comprobante: async (p) => {
        if (!repo || !p.comprobante) throw new Error('Ese movimiento no tiene comprobante.')
        return repo.abrirComprobante(p.comprobante)
      },
      subirArchivo: async (archivo) => {
        if (!repo || !yo) throw new R.ErrorRegla('Primero entrá al panel.')
        const id = R.nuevoId('f')
        return { id, ruta: await repo.subirComprobante(archivo, id), nombre: archivo.name, tipo: archivo.type }
      },
      quitarAdjunto: (a) => intentar(() => guardar({ adjuntos: filas([R.quitarAdjunto(a, yo!.id)]) })),
      herramienta: async (nombre, entrada, archivos = []) => {
        if (!yo) throw new R.ErrorRegla('Primero entrá al panel.')
        const r = ejecutarHerramienta(nombre, entrada, { datos: ultimos.current, yo, hoy, ahora: ahora(), archivos })
        await guardarYEsperar(r.cambios as Partial<Record<Tabla, Fila[]>>)
        if (r.quitar?.pagos?.length && repo) {
          await repo.borrar('pagos', r.quitar.pagos)
          recargar(repo)
        }
        return r.texto
      },
      tableroDeFabrica: () => intentar(() => guardar({ preferencias: filas([{ id: yo!.id, inicio: [], secciones: [], escuchado: [] }]) })),
      leerDatos: () => ultimos.current,
      guardarConsejo: async (texto) => {
        if (!yo || ultimos.current.consejos.some((c) => c.dia === hoy)) return
        try {
          await guardarYEsperar({ consejos: filas([{ id: `consejo-${hoy}`, dia: hoy, texto, socioId: yo.id, creadoEl: ahora() }]) })
        } catch {
          // Otro socio llegó primero: recargar ya trajo el suyo.
        }
      },
      asistente: async () => (repo ? repo.asistente() : null),
      llaveConector: async () => (repo ? repo.llaveConector() : null),
      nuevaLlaveConector: async () => {
        if (!repo) throw new Error('El panel todavía está cargando.')
        return repo.nuevaLlaveConector()
      },
      bajaLlaveConector: async () => {
        await repo?.bajaLlaveConector()
      },
      entrarComo: async (id) => {
        if (!repo) return
        await repo.entrarComo(id)
        await recargar(repo)
      },
      ingresar: async (mail, clave) => {
        if (!repo) return
        await repo.ingresar(mail, clave)
        setCargando(true)
        await recargar(repo)
      },
      elegirClave: async (clave) => {
        if (!repo) return
        await repo.elegirClave(clave)
        setEligeClave(false)
        setCargando(true)
        await recargar(repo)
        avisar('Clave guardada. Ya podés usar el panel.')
      },
      registrar: async (mail, clave, codigo) => {
        if (!repo) return
        await repo.registrar(mail, clave, codigo)
        window.location.hash = '#/'
        setCargando(true)
        await recargar(repo)
        avisar('Listo, ya sos parte del panel.')
      },
      recuperar: async (mail) => {
        if (!repo) return
        await repo.recuperar(mail)
      },
      salir: async () => {
        if (!repo) return
        await repo.salir()
        setYo(null)
      },
    }
  }, [repo, datos, yo, hoy, avisar, recargar, setDatos])

  const valor: Contexto = { datos, yo, hoy, modo: repo?.modo ?? 'local', aviso, cargando, error, eligeClave, acciones }
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

export function useDatos(): Contexto {
  const c = useContext(Ctx)
  if (!c) throw new Error('useDatos se usa dentro de ProveedorDatos')
  return c
}
