import { useEffect, useState } from 'react'
import { buttonClass } from './Button'
import { AppIcon } from './AppIcon'

/** Mostrado enquanto os dados da tela carregam. Fica invisível no começo para não piscar em carregamentos rápidos. */
export function PageLoading() {
  const [stage, setStage] = useState<'hidden' | 'loading' | 'slow'>('hidden')

  useEffect(() => {
    const show = setTimeout(() => setStage('loading'), 400)
    const slow = setTimeout(() => setStage('slow'), 6000)
    return () => {
      clearTimeout(show)
      clearTimeout(slow)
    }
  }, [])

  if (stage === 'hidden') return null
  if (stage === 'loading') {
    return (
      <div role="status" className="flex flex-col items-center gap-3 py-12 text-sm text-muted">
        <AppIcon size={40} className="animate-pulse" />
        Carregando…
      </div>
    )
  }
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-2xl border border-border bg-surface p-5">
      <p className="m-0 text-sm text-text-2">
        Os dados estão demorando para carregar. Isso costuma se resolver recarregando o app.
      </p>
      <button className={buttonClass('primary')} onClick={() => location.reload()}>
        Recarregar
      </button>
    </div>
  )
}
