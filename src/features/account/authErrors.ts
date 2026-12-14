const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/email-already-in-use': 'Já existe uma conta com este e-mail. Entre ou recupere a senha.',
  'auth/weak-password': 'A senha precisa de pelo menos 6 caracteres.',
  'auth/network-request-failed': 'Sem internet. O primeiro acesso neste aparelho precisa de conexão.',
  'auth/too-many-requests': 'Muitas tentativas. Espere alguns minutos e tente de novo.',
}

/** Traduz o código de erro do Firebase Auth (as mensagens originais vêm em inglês). */
export function authErrorMessage(code: string): string {
  return MESSAGES[code] ?? 'Não foi possível entrar. Tente de novo.'
}
