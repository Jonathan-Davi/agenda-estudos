// Carregado pelo service worker gerado pelo Workbox (ver `importScripts` no vite.config.ts).
// Ao tocar numa notificação, abre o app (ou traz a janela já aberta para a frente).
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url ?? '/', self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => w.url.startsWith(self.location.origin))
      if (open) return open.focus()
      return self.clients.openWindow(url)
    }),
  )
})
