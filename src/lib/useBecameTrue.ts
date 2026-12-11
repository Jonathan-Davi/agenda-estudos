import { useEffect, useRef } from 'react'

/**
 * Fica `true` a partir da renderização em que `value` passou de falso para verdadeiro com o componente
 * já na tela, e volta a `false` quando `value` volta a ser falso. Serve para animar uma conclusão
 * sem animar o que já vem concluído ao abrir a tela.
 */
export function useBecameTrue(value: boolean) {
  const previous = useRef(value)
  const became = useRef(false)
  if (!value) became.current = false
  else if (!previous.current) became.current = true
  useEffect(() => {
    previous.current = value
  }, [value])
  return became.current
}
