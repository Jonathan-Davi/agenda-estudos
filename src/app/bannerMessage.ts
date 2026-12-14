import { errorMessage } from './AppError'

const FIREBASE_MESSAGES: Record<string, string> = {
  'permission-denied': 'Sem permissão para salvar. Saia e entre de novo na conta.',
  'resource-exhausted': 'Limite diário do banco atingido. Tente de novo amanhã.',
  unavailable: 'Sem conexão com o servidor. As mudanças ficam guardadas e sobem quando a internet voltar.',
}

function firebaseCode(error: unknown): string | null {
  if (!(error instanceof Error) || error.name !== 'FirebaseError') return null
  const { code } = error as Error & { code?: unknown }
  return typeof code === 'string' ? code : null
}

/** Texto do ErrorBanner: erros do Firebase em português (a mensagem dele vem em inglês); os demais como vieram. */
export function bannerMessage(error: unknown): string {
  const code = firebaseCode(error)
  if (code === null) return errorMessage(error)
  return FIREBASE_MESSAGES[code] ?? `Erro ao falar com o servidor (${code}). Tente de novo.`
}
