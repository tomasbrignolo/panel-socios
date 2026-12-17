// Avisos de Yamandú: muestra la notificación que llega y abre el panel al tocarla.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch { d = { cuerpo: e.data ? e.data.text() : '' } }
  e.waitUntil(
    self.registration.showNotification(d.titulo || 'Yamandú', {
      body: d.cuerpo || '',
      icon: 'logo-app-192.png',
      badge: 'logo-app-192.png',
      tag: d.etiqueta || 'yamandu',
      data: { ruta: d.ruta || '' },
    }),
  )
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const destino = self.registration.scope + (e.notification.data && e.notification.data.ruta ? '#/' + e.notification.data.ruta : '')
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((abiertas) => {
      const ya = abiertas.find((c) => c.url.startsWith(self.registration.scope))
      if (ya) return ya.focus().then((c) => c.navigate(destino))
      return self.clients.openWindow(destino)
    }),
  )
})
