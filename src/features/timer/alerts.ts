import type { TimerPhase } from './timerMachine'

const MESSAGES: Record<TimerPhase, { title: string; body: string }> = {
  focus: { title: 'Foco concluído', body: 'Hora da pausa. A sessão foi salva.' },
  break: { title: 'Pausa acabou', body: 'Pronto para o próximo foco?' },
}

/** Dois bipes curtos com Web Audio (sem arquivo de som). Falha em silêncio se o navegador bloquear o áudio. */
function beep() {
  try {
    const ctx = new AudioContext()
    ;[0, 0.25].forEach((offset) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.frequency.value = 880
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + offset)
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + offset + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + offset + 0.18)
      osc.connect(gain).connect(ctx.destination)
      osc.start(ctx.currentTime + offset)
      osc.stop(ctx.currentTime + offset + 0.2)
    })
    setTimeout(() => ctx.close(), 1000)
  } catch {
    /* sem áudio disponível */
  }
}

/** Avisa que a fase acabou: som, vibração e, com o app em segundo plano, uma notificação. */
export function notifyPhaseEnd(phase: TimerPhase) {
  // Som e vibração só depois de algum toque na página; antes disso o navegador bloqueia e registra erro.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return notifyInBackground(phase)
  beep()
  navigator.vibrate?.([200, 100, 200])
  notifyInBackground(phase)
}

function notifyInBackground(phase: TimerPhase) {
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
    const { title, body } = MESSAGES[phase]
    navigator.serviceWorker?.ready
      .then((reg) => reg.showNotification(title, { body, icon: '/pwa-192x192.png', badge: '/badge-96.png', tag: 'timer' }))
      .catch(() => new Notification(title, { body }))
  }
}

/** Pede permissão de notificação uma vez, no primeiro início do timer (precisa vir de um toque do usuário). */
export function askNotificationPermissionOnce() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission().catch(() => {})
  }
}
