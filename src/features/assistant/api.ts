import type { AssistantReply, ChatMessage } from './types'

export type AssistantErrorKind = 'offline' | 'unauthorized' | 'rate_limited' | 'bad_request' | 'failed'

export class AssistantError extends Error {
  kind: AssistantErrorKind
  constructor(kind: AssistantErrorKind) {
    super(kind)
    this.kind = kind
  }
}

const TEXTS: Record<AssistantErrorKind, string> = {
  offline: 'O assistente precisa de internet.',
  unauthorized: 'Sua sessão expirou. Entre de novo para usar o assistente.',
  rate_limited: 'O assistente atingiu o limite de hoje. Tente mais tarde.',
  // Pedido recusado pelo servidor (400): repetir não adianta.
  bad_request: 'Não consegui falar com o assistente agora.',
  failed: 'Não consegui falar com o assistente agora.',
}

export const errorText = (kind: AssistantErrorKind): string => TEXTS[kind]

type Deps = { fetch?: typeof fetch; getToken?: () => Promise<string>; online?: () => boolean }

async function defaultToken(): Promise<string> {
  // Import tardio: os testes injetam getToken e nunca carregam o Firebase.
  const { auth } = await import('@/lib/firebase')
  const user = auth.currentUser
  if (!user) throw new AssistantError('unauthorized')
  return user.getIdToken()
}

const defaultOnline = () => typeof navigator === 'undefined' || navigator.onLine

export async function askAssistant(messages: ChatMessage[], context: string, deps: Deps = {}): Promise<AssistantReply> {
  const doFetch = deps.fetch ?? fetch
  const getToken = deps.getToken ?? defaultToken
  const online = deps.online ?? defaultOnline
  if (!online()) throw new AssistantError('offline')

  let res: Response
  try {
    const token = await getToken()
    res = await doFetch('/api/assistente', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ messages, context }),
    })
  } catch (e) {
    if (e instanceof AssistantError) throw e
    throw new AssistantError('failed')
  }
  if (res.status === 401) throw new AssistantError('unauthorized')
  if (res.status === 400) throw new AssistantError('bad_request')
  if (res.status === 429) throw new AssistantError('rate_limited')
  if (!res.ok) throw new AssistantError('failed')
  try {
    return (await res.json()) as AssistantReply
  } catch {
    throw new AssistantError('failed')
  }
}
