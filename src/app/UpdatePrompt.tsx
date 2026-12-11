import { useRegisterSW } from 'virtual:pwa-register/react'

/** Avisa quando há uma versão nova do app e deixa o usuário decidir quando recarregar. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  if (!needRefresh) return null

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-24 z-20 flex items-center gap-3 rounded-2xl border border-border bg-surface p-4 shadow-xl md:right-6 md:bottom-6 md:left-auto md:w-96"
    >
      <span className="flex-1 text-sm">Nova versão disponível.</span>
      <button className="min-h-11 px-3 text-sm text-muted" onClick={() => setNeedRefresh(false)}>
        Depois
      </button>
      <button
        className="min-h-11 rounded-xl bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-hover"
        onClick={() => updateServiceWorker(true)}
      >
        Atualizar
      </button>
    </div>
  )
}
