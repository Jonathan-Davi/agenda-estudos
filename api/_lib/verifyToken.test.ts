import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose'
import { beforeAll, describe, expect, it } from 'vitest'
import { verifyIdToken } from './verifyToken.js'

const PROJECT = 'meu-projeto'
let privateKey: CryptoKey
let keys: ReturnType<typeof createLocalJWKSet>

beforeAll(async () => {
  const pair = await generateKeyPair('RS256')
  privateKey = pair.privateKey
  const jwk = await exportJWK(pair.publicKey)
  keys = createLocalJWKSet({ keys: [{ ...jwk, kid: 'k1', alg: 'RS256', use: 'sig' }] })
})

function sign(over: { aud?: string; iss?: string; exp?: string | number; sub?: string } = {}) {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setSubject(over.sub ?? 'uid-123')
    .setAudience(over.aud ?? PROJECT)
    .setIssuer(over.iss ?? `https://securetoken.google.com/${PROJECT}`)
    .setIssuedAt()
    .setExpirationTime(over.exp ?? '1h')
    .sign(privateKey)
}

describe('verifyIdToken', () => {
  it('token válido → uid', async () => {
    expect(await verifyIdToken(await sign(), PROJECT, keys)).toBe('uid-123')
  })

  it('aud de outro projeto → lança', async () => {
    await expect(verifyIdToken(await sign({ aud: 'outro' }), PROJECT, keys)).rejects.toThrow()
  })

  it('iss de outro projeto → lança', async () => {
    const t = await sign({ iss: 'https://securetoken.google.com/outro' })
    await expect(verifyIdToken(t, PROJECT, keys)).rejects.toThrow()
  })

  it('expirado → lança', async () => {
    const t = await sign({ exp: Math.floor(Date.now() / 1000) - 3600 })
    await expect(verifyIdToken(t, PROJECT, keys)).rejects.toThrow()
  })

  it('assinado por outra chave → lança', async () => {
    const other = await generateKeyPair('RS256')
    const t = await new SignJWT({})
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setSubject('x').setAudience(PROJECT).setIssuer(`https://securetoken.google.com/${PROJECT}`)
      .setExpirationTime('1h').sign(other.privateKey)
    await expect(verifyIdToken(t, PROJECT, keys)).rejects.toThrow()
  })

  it('sem projectId configurado → lança', async () => {
    await expect(verifyIdToken(await sign(), '', keys)).rejects.toThrow()
  })
})
