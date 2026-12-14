import { useRouteError } from 'react-router'
import { buttonClass } from '@/components/ui/Button'

/** Tela de erro do roteador: aparece no lugar de uma tela em branco quando algo quebra. */
export function AppError() {
  const error = useRouteError()
  const message = errorMessage(error)
  console.error(error)

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-5">
      <h1 className="m-0 font-display text-2xl font-bold">Algo deu errado</h1>
      <p className="m-0 text-sm text-text-2">
        O app encontrou um erro ao abrir esta tela. Seus dados continuam salvos na sua conta.
      </p>
      <pre className="m-0 overflow-x-auto rounded-xl border border-border bg-surface p-3.5 text-xs whitespace-pre-wrap text-muted">{message}</pre>
      <div className="flex flex-wrap gap-2">
        <button className={buttonClass('primary')} onClick={() => location.reload()}>
          Recarregar
        </button>
        <a href="/" className={buttonClass('secondary')}>
          Ir para Hoje
        </a>
      </div>
    </div>
  )
}

export function errorMessage(error: unknown) {
  if (error instanceof Error) return `${error.name}: ${error.message}`
  if (typeof error === 'object' && error && 'statusText' in error) return String((error as { statusText: unknown }).statusText)
  return String(error)
}
