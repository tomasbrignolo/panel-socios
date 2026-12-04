import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as R from '../domain/reglas'
import type { Datos, Decision, Noche, Propuesta, Reunion, Socio, Tabla, Tarea } from '../domain/types'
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
  decidir(p: { texto: string; responsableId?: string | null; tipo?: Decision['tipo'] }): void
  confirmarPropuesta(p: Propuesta): void
  descartarPropuesta(p: Propuesta): void
  entrarComo(id: string): Promise<void>
  ingresar(mail: string, clave: string): Promise<void>
  salir(): Promise<void>
  elegirClave(clave: string): Promise<void>
  recuperar(mail: string): Promise<void>
  avisar(texto: string): void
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
const VACIO: Datos = { socios: [], tareas: [], noches: [], plantilla: [], reuniones: [], decisiones: [], propuestas: [], pagos: [] }

function mezclar<T extends { id: string }>(lista: T[], filas: T[]): T[] {
  const porId = new Map(filas.map((f) => [f.id, f]))
  const resto = lista.map((x) => porId.get(x.id) ?? x)
  const ids = new Set(lista.map((x) => x.id))
  return [...resto, ...filas.filter((f) => !ids.has(f.id))]
}

export function ProveedorDatos({ children }: { children: ReactNode }) {
  const [repo, setRepo] = useState<Repo | null>(null)
  const [datos, setDatos] = useState<Datos>(VACIO)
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
    [hoy],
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

  const acciones = useMemo<Acciones>(() => {
    const ahora = () => new Date().toISOString().slice(0, 19)

    /** Guarda en pantalla al instante y después en la base. Si la base lo rechaza, vuelve atrás. */
    const guardar = (cambios: Partial<Record<Tabla, Fila[]>>) => {
      setDatos((d) => {
        const n = { ...d }
        for (const [tabla, filas] of Object.entries(cambios) as [Tabla, Fila[]][]) {
          ;(n as Record<Tabla, unknown>)[tabla] = mezclar(d[tabla] as unknown as Fila[], filas)
        }
        return n
      })
      if (!repo) return
      Promise.all((Object.entries(cambios) as [Tabla, Fila[]][]).map(([t, f]) => repo.guardar(t, f))).catch((e) => {
        avisar(e instanceof Error ? e.message : 'No se pudo guardar.')
        recargar(repo)
      })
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
          const original = datos.noches.find((x) => x.id === n.id)
          let noche = n
          let tareas: Tarea[] = []
          let extra: Noche[] = []
          if (original && original.dia !== n.dia) {
            const destino = datos.noches.find((x) => x.dia === n.dia) ?? R.nocheVacia(n.dia)
            if (R.tieneProgramar(destino)) throw new R.ErrorRegla('Ese día ya tiene otra fecha cargada.')
            const movida = R.moverNoche({ ...n, dia: original.dia }, n.dia, datos.tareas, datos.plantilla, ahora(), yo!.id)
            const recalculadas = new Map(movida.tareas.map((t) => [t.id, t]))
            noche = { ...n, id: destino.id }
            tareas = R.tareasDeNoche(original, datos.tareas).map((t) => ({ ...(recalculadas.get(t.id) ?? t), nocheId: destino.id }))
            extra = [R.nocheVacia(original.dia)]
          }
          const activa = noche.estado !== 'cancelada' && noche.estado !== 'realizada' && noche.dia >= hoy
          const resto = datos.tareas.filter((t) => !tareas.some((x) => x.id === t.id))
          const nuevos = activa && noche.formato ? R.generarChecklist(noche, datos.plantilla, [...resto, ...tareas], ahora()) : []
          guardar({ noches: filas([noche, ...extra]), tareas: filas([...tareas, ...nuevos]) })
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
          guardar({ reuniones: filas([R.cerrarReunion(r, yo!, datos, hoy, ahora())]) })
          avisar('Acta cerrada. Quedó guardada.')
        }),
      decidir: (p) =>
        intentar(() => guardar({ decisiones: filas([R.crearDecision({ ...p, reunion: abierta(), creadaPor: yo!.id }, hoy)]) })),
      confirmarPropuesta: (p) =>
        intentar(() => {
          const c = R.confirmarPropuesta(p, datos, yo!, hoy, ahora())
          guardar({
            propuestas: filas(c.propuestas),
            ...(c.tareas && { tareas: filas(c.tareas) }),
            ...(c.noches && { noches: filas(c.noches) }),
            ...(c.decisiones && { decisiones: filas(c.decisiones) }),
            ...(c.pagos && { pagos: filas(c.pagos) }),
          })
          avisar('Confirmado. Ya está en el panel.')
        }),
      descartarPropuesta: (p) => intentar(() => guardar({ propuestas: filas(R.descartarPropuesta(p, yo!.id, ahora()).propuestas) })),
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
  }, [repo, datos, yo, hoy, avisar, recargar])

  const valor: Contexto = { datos, yo, hoy, modo: repo?.modo ?? 'local', aviso, cargando, error, eligeClave, acciones }
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

export function useDatos(): Contexto {
  const c = useContext(Ctx)
  if (!c) throw new Error('useDatos se usa dentro de ProveedorDatos')
  return c
}
