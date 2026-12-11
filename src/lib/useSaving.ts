import { useCallback, useRef, useState } from 'react'

/** Depois disso sem resposta do banco, avisa o usuário (a gravação pode ainda terminar). */
const SLOW_MS = 8000

/**
 * Protege ações que gravam no banco:
 * - ignora cliques repetidos enquanto a primeira gravação não termina (evita itens duplicados);
 * - mostra o erro em vez de falhar em silêncio;
 * - avisa se o banco demorar demais para responder.
 *
 * Uso: `onSubmit={guard(handleSubmit)}`, `onClick={guard(handleDelete)}`. O `preventDefault` do evento é feito aqui.
 */
export function useSaving() {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const busy = useRef(false)

  const guard = useCallback(
    <A extends unknown[]>(action: (...args: A) => unknown) =>
      (...args: A) => {
        const event = args[0] as { preventDefault?: () => void } | undefined
        event?.preventDefault?.()
        if (busy.current) return
        busy.current = true
        setSaving(true)
        setError(null)
        const slow = setTimeout(
          () => setError('O app não está conseguindo salvar. Recarregue a página e confira se o item foi criado.'),
          SLOW_MS,
        )
        Promise.resolve()
          .then(() => action(...args))
          .catch((e: unknown) => {
            console.error(e)
            setError(e instanceof Error && e.message ? `Não foi possível salvar: ${e.message}` : 'Não foi possível salvar.')
          })
          .finally(() => {
            clearTimeout(slow)
            busy.current = false
            setSaving(false)
          })
      },
    [],
  )

  return { saving, error, guard }
}
