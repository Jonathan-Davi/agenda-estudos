export class TimeoutError extends Error {
  constructor(ms: number) {
    super(`Sem resposta em ${ms / 1000} s`)
    this.name = 'TimeoutError'
  }
}

/** Rejeita com TimeoutError se a promessa não terminar a tempo (ela segue rodando, mas é ignorada). */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError(ms)), ms)
  })
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer))
}
