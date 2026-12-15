import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose'

const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'

let remoteKeys: JWTVerifyGetKey | undefined

/** Chaves públicas do Firebase Auth; criadas só no primeiro uso (a rede só é tocada ao conferir um token). */
function googleKeys(): JWTVerifyGetKey {
  remoteKeys ??= createRemoteJWKSet(new URL(JWKS_URL))
  return remoteKeys
}

/** Confere assinatura, emissor, projeto e validade do ID token do Firebase. Devolve o uid; lança se for inválido. */
export async function verifyIdToken(token: string, projectId: string, keys?: JWTVerifyGetKey): Promise<string> {
  if (!projectId) throw new Error('projectId ausente')
  const { payload } = await jwtVerify(token, keys ?? googleKeys(), {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
    algorithms: ['RS256'],
  })
  if (!payload.sub) throw new Error('token sem sub')
  return payload.sub
}
