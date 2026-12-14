import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { bannerMessage } from './bannerMessage'

/**
 * Mostra erros que escaparam (promessas rejeitadas sem tratamento, erros de script),
 * para que nada falhe em silêncio.
 */
export function ErrorBanner() {
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    const show = (error: unknown) => {
      const text = bannerMessage(error)
      // Falhas do service worker não afetam o uso do app; o aviso de atualização cuida delas.
      if (/service ?worker|sw\.js/i.test(text)) return
      setMessage(text)
    }
    const onRejection = (e: PromiseRejectionEvent) => show(e.reason)
    const onError = (e: ErrorEvent) => show(e.error ?? e.message)
    window.addEventListener('unhandledrejection', onRejection)
    window.addEventListener('error', onError)
    // Falhas de gravação em segundo plano (Firestore), como ao ser barrado pelas regras.
    const onStoreError = (e: Event) => show((e as CustomEvent).detail)
    window.addEventListener('store-error', onStoreError)
    return () => {
      window.removeEventListener('unhandledrejection', onRejection)
      window.removeEventListener('error', onError)
      window.removeEventListener('store-error', onStoreError)
    }
  }, [])

  if (!message) return null
  return (
    <div
      role="alert"
      className="fixed inset-x-3 top-3 z-30 mx-auto flex max-w-md items-start gap-3 rounded-2xl bg-[#3a1d23] p-3.5 pr-1.5 text-sm text-[#ffc9d1] shadow-lg"
    >
      <p className="m-0 flex-1">
        <strong className="block text-[#ff9aa8]">Erro no app</strong>
        <span className="break-words">{message}</span>
      </p>
      <button
        aria-label="Fechar aviso de erro"
        onClick={() => setMessage(null)}
        className="flex size-9 shrink-0 items-center justify-center rounded-lg hover:bg-black/20"
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  )
}
