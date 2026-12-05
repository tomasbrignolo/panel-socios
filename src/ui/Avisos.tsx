import { useEffect, useState } from 'react'
import { useDatos } from '../data/useDatos'

const CLAVE_PUBLICA = 'BE-buwEWsNxDa-tWSmLRWfQ5HhrZZKaA_7z0zxY_fdLjN_71U0l1eDlcnpVW3UddObDVELLmoODrSe9v98nngRs'
const DESPUES = 'yamandu.avisos.despues'

function aBytes(base64: string) {
  const b = atob((base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(b, (c) => c.charCodeAt(0))
}

const enIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
const instalada = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
const soporta = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

/** Invita a recibir los avisos de Yamandú en el celular y guarda a dónde mandarlos. */
export function Avisos() {
  const { yo, modo, acciones } = useDatos()
  const [estado, setEstado] = useState<'oculto' | 'ofrecer' | 'instalar' | 'activando'>('oculto')

  async function suscribir() {
    const registro = await navigator.serviceWorker.register('./sw.js')
    await navigator.serviceWorker.ready
    const s = (await registro.pushManager.getSubscription()) ?? (await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aBytes(CLAVE_PUBLICA) }))
    const j = s.toJSON()
    if (!j.endpoint || !j.keys?.p256dh || !j.keys?.auth) throw new Error('El navegador no devolvió la suscripción.')
    await acciones.guardarAviso({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth })
  }

  useEffect(() => {
    if (!yo || modo !== 'nube') return
    if (!soporta()) {
      // En iPhone los avisos solo existen cuando el panel está agregado a la pantalla de inicio.
      if (enIphone() && !instalada() && !recienPospuesto()) setEstado('instalar')
      return
    }
    if (Notification.permission === 'granted') {
      suscribir().catch(() => {})
      return
    }
    if (Notification.permission === 'default' && !recienPospuesto()) setEstado('ofrecer')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yo?.id, modo])

  if (estado === 'oculto') return null
  const despues = () => {
    localStorage.setItem(DESPUES, String(Date.now()))
    setEstado('oculto')
  }

  return (
    <aside className="avisos">
      <b>{estado === 'instalar' ? 'Poné a Yamandú en tu pantalla de inicio' : 'Dejá que Yamandú te avise'}</b>
      <p className="nota">
        {estado === 'instalar'
          ? 'Para que te lleguen los recordatorios al iPhone: tocá Compartir, después "Agregar a inicio", y abrí el panel desde ese ícono.'
          : 'Te recuerda lo que vence, lo que te pasaron y lo que espera tu respuesta, aunque no abras el panel.'}
      </p>
      <div className="renglon">
        {estado !== 'instalar' && (
          <button
            className="boton primario"
            disabled={estado === 'activando'}
            onClick={async () => {
              setEstado('activando')
              try {
                if ((await Notification.requestPermission()) !== 'granted') return setEstado('oculto')
                await suscribir()
                acciones.avisar('Listo. Yamandú te va a avisar en este dispositivo.')
                setEstado('oculto')
              } catch (e) {
                acciones.avisar(e instanceof Error ? e.message : 'No se pudieron activar los avisos.')
                setEstado('ofrecer')
              }
            }}
          >
            {estado === 'activando' ? 'Activando…' : 'Activar avisos'}
          </button>
        )}
        <button className="boton" onClick={despues}>{estado === 'instalar' ? 'Entendido' : 'Ahora no'}</button>
      </div>
    </aside>
  )
}

function recienPospuesto() {
  return Date.now() - Number(localStorage.getItem(DESPUES) ?? 0) < 3 * 864e5
}
