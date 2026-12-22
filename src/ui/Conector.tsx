import { useEffect, useState } from 'react'
import type { LlaveConector } from '../data/repo'
import { useDatos } from '../data/useDatos'
import { Seccion } from './comunes'

const cuando = (iso: string) => new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' })

/** Cada socio conecta su propio Claude al panel: lee los datos y deja aportes e ideas. */
export function Conector() {
  const { acciones } = useDatos()
  const [llave, setLlave] = useState<LlaveConector | null>(null)
  const [direccion, setDireccion] = useState('')
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    acciones.llaveConector().then(setLlave, () => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function hacer(paso: () => Promise<void>) {
    setOcupado(true)
    try {
      await paso()
    } catch (e) {
      acciones.avisar((e as Error).message)
    }
    setOcupado(false)
  }
  const generar = () =>
    hacer(async () => {
      if (llave && !window.confirm('Tu Claude va a dejar de leer el panel hasta que le pegues la dirección nueva. ¿Seguimos?')) return
      setDireccion(await acciones.nuevaLlaveConector())
      setLlave(await acciones.llaveConector())
    })
  const desconectar = () =>
    hacer(async () => {
      if (!window.confirm('Tu Claude va a dejar de leer el panel. ¿Lo desconectamos?')) return
      await acciones.bajaLlaveConector()
      setDireccion('')
      setLlave(null)
    })
  const copiar = () =>
    navigator.clipboard.writeText(direccion).then(
      () => acciones.avisar('Copiada.'),
      () => acciones.avisar('No se pudo copiar. Seleccionala y copiala a mano.'),
    )

  return (
    <Seccion titulo="Conectar mi Claude">
      <p className="nota">
        Tu Claude puede leer las fechas, las tareas, la plata y las decisiones del panel, y dejarle a Yamandú un resumen de lo que trabajes ahí. Lo que necesites que el panel tenga lo anota acá en Desarrollo, y también las aplicaciones o funciones que vea que le pueden servir al equipo. No puede cambiar tareas, fechas ni plata.
      </p>
      {direccion ? (
        <div className="conector">
          <b>Tu dirección. Se muestra solo esta vez.</b>
          <input readOnly value={direccion} aria-label="Dirección para pegar en Claude" onFocus={(e) => e.target.select()} />
          <div className="renglon">
            <button className="boton primario" onClick={copiar}>Copiar</button>
          </div>
          <p className="nota">En Claude: Configuración, Conectores, Agregar conector personalizado. De nombre poné Yamandú y pegá esta dirección.</p>
          <p className="nota aviso">Es tuya: quien la tenga lee lo mismo que vos. No la mandes por WhatsApp ni la compartas.</p>
        </div>
      ) : (
        <p className="nota">{llave ? `Conectado desde el ${cuando(llave.creadaEl)}. ${llave.ultimaVez ? `Tu Claude lo usó por última vez el ${cuando(llave.ultimaVez)}.` : 'Tu Claude todavía no lo usó.'}` : 'Todavía no lo conectaste.'}</p>
      )}
      <div className="renglon">
        {!direccion && <button className={llave ? 'boton' : 'boton primario'} disabled={ocupado} onClick={generar}>{llave ? 'Generar una dirección nueva' : 'Conectar mi Claude'}</button>}
        {llave && <button className="boton peligro" disabled={ocupado} onClick={desconectar}>Desconectar</button>}
      </div>
    </Seccion>
  )
}
