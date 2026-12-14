import { describe, expect, it } from 'vitest'
import { bannerMessage } from './bannerMessage'

const firebaseError = (code: string) => Object.assign(new Error(`[code=${code}]: Missing or insufficient permissions.`), {
  name: 'FirebaseError',
  code,
})

describe('bannerMessage', () => {
  it('traduz os erros conhecidos do Firestore', () => {
    expect(bannerMessage(firebaseError('permission-denied'))).toBe(
      'Sem permissão para salvar. Saia e entre de novo na conta.',
    )
    expect(bannerMessage(firebaseError('resource-exhausted'))).toBe(
      'Limite diário do banco atingido. Tente de novo amanhã.',
    )
    expect(bannerMessage(firebaseError('unavailable'))).toBe(
      'Sem conexão com o servidor. As mudanças ficam guardadas e sobem quando a internet voltar.',
    )
  })

  it('outro erro do Firebase: mensagem genérica em português com o código', () => {
    const text = bannerMessage(firebaseError('internal'))
    expect(text).toContain('internal')
    expect(text).not.toContain('Missing')
  })

  it('erros que não são do Firebase mantêm a mensagem original', () => {
    expect(bannerMessage(new TypeError('x is undefined'))).toBe('TypeError: x is undefined')
    expect(bannerMessage('texto')).toBe('texto')
  })
})
