import { describe, expect, it } from 'vitest'
import { authErrorMessage } from './authErrors'

describe('authErrorMessage', () => {
  it('traduz os erros conhecidos do Firebase', () => {
    expect(authErrorMessage('auth/invalid-credential')).toBe('E-mail ou senha incorretos.')
    expect(authErrorMessage('auth/email-already-in-use')).toBe(
      'Já existe uma conta com este e-mail. Entre ou recupere a senha.',
    )
    expect(authErrorMessage('auth/weak-password')).toBe('A senha precisa de pelo menos 6 caracteres.')
    expect(authErrorMessage('auth/network-request-failed')).toBe(
      'Sem internet. O primeiro acesso neste aparelho precisa de conexão.',
    )
    expect(authErrorMessage('auth/too-many-requests')).toBe('Muitas tentativas. Espere alguns minutos e tente de novo.')
  })

  it('traduz e-mail inválido e variantes de credencial', () => {
    expect(authErrorMessage('auth/invalid-email')).toBe('E-mail inválido.')
    expect(authErrorMessage('auth/user-not-found')).toBe('E-mail ou senha incorretos.')
    expect(authErrorMessage('auth/wrong-password')).toBe('E-mail ou senha incorretos.')
  })

  it('no modo "esqueci a senha" o genérico não fala em entrar', () => {
    expect(authErrorMessage('qualquer-outro', 'esqueci')).toBe('Não foi possível concluir. Tente de novo.')
  })

  it('usa uma mensagem genérica para o resto', () => {
    expect(authErrorMessage('qualquer-outro')).toBe('Não foi possível entrar. Tente de novo.')
  })
})
