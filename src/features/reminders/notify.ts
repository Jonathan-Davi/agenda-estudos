/** Os lembretes só funcionam se o navegador tiver notificações. */
export const notificationsSupported = () => typeof window !== 'undefined' && 'Notification' in window

/** Mostra uma notificação do sistema. Pelo service worker, para funcionar no celular e abrir o app ao tocar. */
export async function showNotification(title: string, body: string, options: { tag: string; url?: string }) {
  if (!notificationsSupported() || Notification.permission !== 'granted') return false
  const payload: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-64x64.png',
    tag: options.tag,
    data: { url: options.url ?? '/' },
  }
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) {
      await reg.showNotification(title, payload)
      return true
    }
  } catch {
    /* cai no plano B abaixo */
  }
  try {
    new Notification(title, payload)
    return true
  } catch {
    return false
  }
}
