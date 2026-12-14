const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/email-already-in-use': 'Já existe uma conta com este e-mail. Entre ou recupere a senha.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/user-not-found': 'E-mail ou senha incorretos.',
  'auth/invalid-email': 'E-mail inválido.',
  'auth/weak-password': 'A senha precisa de pelo menos 6 caracteres.',
  'auth/network-request-failed': 'Sem internet. O primeiro acesso neste aparelho precisa de conexão.',
  'auth/too-many-requests': 'Muitas tentativas. Espere alguns minutos e tente de novo.',
}

/** Traduz o código de erro do Firebase Auth (as mensagens originais vêm em inglês). */
export function authErrorMessage(code: string, mode: 'entrar' | 'criar' | 'esqueci' = 'entrar'): string {
  if (MESSAGES[code]) return MESSAGES[code]
  return mode === 'esqueci' ? 'Não foi possível concluir. Tente de novo.' : 'Não foi possível entrar. Tente de novo.'
}
