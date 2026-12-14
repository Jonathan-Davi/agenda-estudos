export interface ReadEnv {
  online: () => boolean
  timeoutMs: number
}

export const defaultReadEnv: ReadEnv = {
  online: () => typeof navigator === 'undefined' || navigator.onLine !== false,
  timeoutMs: 3000,
}

/**
 * Leitura que nunca trava offline: sem rede lê só do cache; com rede, tenta o servidor e,
 * se demorar além do limite (ou o cliente se disser offline), usa o cache.
 * Erros reais (ex.: permissão negada) continuam sendo lançados.
 */
export async function readWithFallback<T>(
  server: () => Promise<T>,
  cache: () => Promise<T>,
  env: ReadEnv = defaultReadEnv,
): Promise<T> {
  if (!env.online()) return cache()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<'timeout'>((r) => { timer = setTimeout(() => r('timeout'), env.timeoutMs) })
  try {
    const result = await Promise.race([server(), timeout])
    return result === 'timeout' ? await cache() : result
  } catch (e) {
    if ((e as { code?: string })?.code === 'unavailable') return cache()
    throw e
  } finally {
    clearTimeout(timer)
  }
}
