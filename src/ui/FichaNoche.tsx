import { useEffect, useState } from 'react'
import { useDatos } from '../data/useDatos'
import { facturadoNoche, ticketsDeNoche, datosFaltantes, fechaLarga, nocheVacia, nombreNoche, porFecha, situacionNoche, tareasDeNoche } from '../domain/reglas'
import { ESTADOS_NOCHE, FORMATOS, INGRESOS, type EstadoNoche, type Formato, type Ingreso, type Noche } from '../domain/types'
import { Adjuntos } from './Adjuntos'
import { FilaTarea, NuevaTarea, Seccion, Vacio, ir } from './comunes'

const numero = (v: string) => (v.trim() === '' ? null : Number(v.replace(/[^\d]/g, '')) || 0)
const pesos = (n: number | null) => (n == null ? '' : n.toLocaleString('es-AR'))

export function FichaNoche({ id }: { id: string }) {
  const { datos, hoy, acciones } = useDatos()
  const guardada = datos.noches.find((n) => n.id === id)
  const diaDelId = /^n_\d{4}-\d{2}-\d{2}$/.test(id) ? id.slice(2) : null
  const base = guardada ?? (diaDelId ? nocheVacia(diaDelId) : null)
  const [n, setN] = useState<Noche | null>(base)
  const [sucio, setSucio] = useState(false)

  // Si otro socio cambia la ficha mientras la miro y no toqué nada, muestro lo nuevo.
  useEffect(() => {
    if (!sucio) setN(base)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(guardada), id])

  if (!n) {
    return (
      <header className="portada chica">
        <h1>No encontramos esa fecha</h1>
        <button className="boton" onClick={() => ir('/fechas')}>Volver al calendario</button>
      </header>
    )
  }

  const cambiar = (parcial: Partial<Noche>) => {
    setN({ ...n, ...parcial })
    setSucio(true)
  }
  const guardar = () => {
    acciones.guardarNoche(n)
    setSucio(false)
    if (n.dia !== (guardada?.dia ?? n.dia)) ir(`/fecha/n_${n.dia}`)
  }
  const pasos = guardada ? tareasDeNoche(guardada, datos.tareas).sort(porFecha) : []
  const falta = datosFaltantes(n)
  const barra = datos.fudo.find((f) => f.dia === n.dia)
  const tickets = ticketsDeNoche(n.dia, datos.passline)
  const facturado = facturadoNoche(n, datos)
  const entradas = { emitidos: tickets.reduce((t, e) => t + e.emitidos, 0), validados: tickets.reduce((t, e) => t + e.validados, 0), venta: tickets.reduce((t, e) => t + e.venta, 0) }
  const delDia = datos.listas.filter((l) => l.dia === n.dia)
  const publico = { anotados: delDia.reduce((s, l) => s + l.anotados, 0), ingresaron: delDia.reduce((s, l) => s + l.ingresaron, 0), eventos: delDia.map((l) => l.nombre) }
  const sit = situacionNoche(n, datos.tareas, hoy)
  const pasada = n.dia < hoy || n.estado === 'realizada'
  const line = n.line.length ? n.line : [{ nombre: '', instagram: '' }]

  return (
    <>
      <header className="portada chica">
        <button className="enlace" onClick={() => ir('/fechas')}>← Calendario</button>
        <p className="sobre">{fechaLarga(n.dia)}</p>
        <h1>{nombreNoche(n)}</h1>
        <p className="bajada">
          {sit === 'sin_programa' && 'Esta noche todavía no tiene programa. Elegí el formato y cargá el line para que se arme su checklist.'}
          {sit === 'faltan' && `Para que la ficha esté completa falta: ${falta.join(', ') || 'resolver pasos vencidos'}.`}
          {sit === 'lista' && 'Ficha completa y pasos al día.'}
          {sit === 'realizada' && 'Esta noche ya pasó. Cargá los números abajo.'}
          {sit === 'cancelada' && 'Fecha cancelada.'}
        </p>
      </header>

      <Seccion titulo={pasada ? 'Público que hubo' : 'Público hasta ahora'}>
        <div className="plata-resumen">
          <p><span>En lista</span><b>{publico.anotados || '—'}</b></p>
          <p><span>Ingresaron por lista</span><b>{publico.ingresaron || '—'}</b></p>
          <p><span>Tickets emitidos</span><b>{entradas.emitidos || '—'}</b></p>
          <p><span>QR validados</span><b>{tickets.length ? entradas.validados : '—'}</b></p>
        </div>
        <p className="nota">
          {publico.eventos.length ? `Lista: ${publico.eventos.join(' · ')}.` : 'Esta fecha no tiene lista en la app de listas.'}
          {publico.anotados > 0 && !publico.ingresaron && pasada && ' En la puerta no se marcaron los ingresos.'}
        </p>
        <p className="nota">
          {tickets.length
            ? `Passline: ${tickets.map((e) => e.nombre).join(' · ')}. Venta por la web $${pesos(entradas.venta)}. Los tickets emitidos incluyen cortesías. Leído el ${new Date(`${tickets[0].leidoEl}Z`).toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' })}.`
            : 'Esta fecha no tiene evento en Passline, o todavía no se leyó.'}
        </p>
      </Seccion>

      {pasada && (facturado.barra !== null || facturado.web !== null || facturado.puerta !== null) && (
        <Seccion titulo="Lo que se facturó">
          <div className="tablero-cifras">
            <p className="principal"><span>{facturado.falta.length ? `Total sin ${facturado.falta.join(' ni ')}` : 'Total de la noche'}</span><b>${pesos(facturado.total)}</b><small>Barra + tickets por la web + puerta</small></p>
            <p><span>Barra</span><b>{facturado.barra === null ? '—' : `$${pesos(facturado.barra)}`}</b><small>{barra ? 'Fudo' : facturado.barra === null ? 'Sin lectura de Fudo' : 'Cargado a mano'}</small></p>
            <p><span>Tickets por la web</span><b>{facturado.web === null ? '—' : `$${pesos(facturado.web)}`}</b><small>{facturado.web === null ? 'Sin evento en Passline' : 'Passline'}</small></p>
            <p><span>Puerta</span><b>{facturado.puerta === null ? '—' : `$${pesos(facturado.puerta)}`}</b><small>{facturado.puerta === null ? 'Sin dato: todavía no hay sistema de puerta conectado' : 'Cargado a mano'}</small></p>
          </div>
          <p className="nota">Passline no se actualiza solo: muestra la última lectura. Si un número no coincide con lo que pasó, avisale a Yamandú.</p>
        </Seccion>
      )}

      {barra && (
        <Seccion titulo={pasada ? 'Barra: lo que se vendió' : 'Barra hasta ahora'}>
          <div className="plata-resumen">
            <p><span>Vendido</span><b>${pesos(barra.total)}</b></p>
            <p><span>Cobrado</span><b>${pesos(barra.cobrado)}</b></p>
            <p><span>Ventas</span><b>{barra.ventas}</b></p>
            <p><span>Sin cerrar</span><b>{barra.abiertas || '—'}</b></p>
          </div>
          {barra.medios.length > 0 && <p className="nota">Cobrado por {barra.medios.map((m) => `${m.nombre} $${pesos(m.total)}`).join(' · ')}.</p>}
          {barra.productos.length > 0 && <p className="nota">Lo más vendido: {barra.productos.slice(0, 6).map((x) => `${x.nombre} (${x.cantidad})`).join(' · ')}.</p>}
          <p className="nota">Leído de Fudo el {new Date(`${barra.leidoEl}Z`).toLocaleString('es-AR', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })} hs. Lo vendido de madrugada cuenta para esta noche.</p>
        </Seccion>
      )}

      <Seccion titulo="La noche">
        <div className="grilla">
          <label>
            Nombre de la noche
            <input value={n.titulo} placeholder="El Muro, SuperClub…" onChange={(e) => cambiar({ titulo: e.target.value })} />
          </label>
          <label>
            Formato
            <select value={n.formato ?? ''} onChange={(e) => cambiar({ formato: (e.target.value || null) as Formato | null })}>
              <option value="">A definir</option>
              {Object.entries(FORMATOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label>
            Día
            <input type="date" value={n.dia} onChange={(e) => e.target.value && cambiar({ dia: e.target.value })} />
          </label>
          <label>
            Estado
            <select value={n.estado} onChange={(e) => cambiar({ estado: e.target.value as EstadoNoche })}>
              {Object.entries(ESTADOS_NOCHE).filter(([k]) => k !== 'cancelada').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        </div>

        <fieldset className="line">
          <legend>Line</legend>
          {line.map((a, i) => (
            <div className="fila-artista" key={i}>
              <input
                aria-label={`Artista ${i + 1}`}
                placeholder="Artista"
                value={a.nombre}
                onChange={(e) => cambiar({ line: line.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)) })}
              />
              <input
                aria-label={`Instagram de artista ${i + 1}`}
                placeholder="@instagram"
                value={a.instagram}
                onChange={(e) => cambiar({ line: line.map((x, j) => (j === i ? { ...x, instagram: e.target.value } : x)) })}
              />
              <button type="button" className="boton chico" aria-label="Quitar artista" onClick={() => cambiar({ line: line.filter((_, j) => j !== i) })}>×</button>
            </div>
          ))}
          <button type="button" className="enlace" onClick={() => cambiar({ line: [...line, { nombre: '', instagram: '' }] })}>+ Sumar artista</button>
        </fieldset>

        <div className="grilla">
          <label>
            Horarios
            <input value={n.horarios} placeholder="23:59 a 4" onChange={(e) => cambiar({ horarios: e.target.value })} />
          </label>
          <label>
            Sistema de ingreso
            <select value={n.ingreso ?? ''} onChange={(e) => cambiar({ ingreso: (e.target.value || null) as Ingreso | null })}>
              <option value="">A definir</option>
              {Object.entries(INGRESOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label>
            Precios
            <input value={n.precios} placeholder="Lote 1 $15.000 · puerta $20.000" onChange={(e) => cambiar({ precios: e.target.value })} />
          </label>
          <label>
            Press kit (link)
            <input value={n.pressKit} placeholder="Link a la carpeta de fotos y logos" onChange={(e) => cambiar({ pressKit: e.target.value })} />
          </label>
          <label>
            Sponsors de la noche
            <input value={n.sponsors} onChange={(e) => cambiar({ sponsors: e.target.value })} />
          </label>
          <label>
            Acuerdo con el artista o la productora
            <input value={n.acuerdo} placeholder="Cachet, porcentaje, quién paga qué" onChange={(e) => cambiar({ acuerdo: e.target.value })} />
          </label>
        </div>
        <label>
          Notas
          <textarea rows={2} value={n.notas} onChange={(e) => cambiar({ notas: e.target.value })} />
        </label>
        <Adjuntos destino="noche" id={n.id} />

        {pasada && (
          <div className="grilla">
            <label>Asistencia<input inputMode="numeric" value={pesos(n.asistencia)} onChange={(e) => cambiar({ asistencia: numero(e.target.value) })} /></label>
            {!barra && <label>Venta de barra ($)<input inputMode="numeric" value={pesos(n.ventaBarra)} onChange={(e) => cambiar({ ventaBarra: numero(e.target.value) })} /></label>}
            <label>Venta en puerta ($)<input inputMode="numeric" value={pesos(n.ventaEntradas)} onChange={(e) => cambiar({ ventaEntradas: numero(e.target.value) })} /></label>
            <label>Costo del artista ($)<input inputMode="numeric" value={pesos(n.costoArtista)} onChange={(e) => cambiar({ costoArtista: numero(e.target.value) })} /></label>
          </div>
        )}

        <div className="barra-guardar" data-sucio={sucio}>
          <button className="boton primario grande" disabled={!sucio} onClick={guardar}>{sucio ? 'Guardar cambios' : 'Guardado'}</button>
          {guardada && guardada.estado !== 'cancelada' && !pasada && (
            <button
              className="boton peligro"
              onClick={() => window.confirm('¿Cancelar esta fecha? Sus pasos pendientes se descartan.') && acciones.cancelarNoche(guardada)}
            >
              Cancelar la fecha
            </button>
          )}
        </div>
      </Seccion>

      <Seccion titulo={`Checklist (${pasos.filter((t) => t.estado === 'hecha').length} de ${pasos.filter((t) => t.estado !== 'descartada').length})`}>
        {pasos.length === 0 ? (
          <Vacio>El checklist se arma solo cuando la fecha tiene formato y la guardás.</Vacio>
        ) : (
          <ul className="lista">{pasos.map((t) => <FilaTarea key={t.id} t={t} mostrarDueno />)}</ul>
        )}
        {guardada && <NuevaTarea nocheId={guardada.id} />}
      </Seccion>
    </>
  )
}
