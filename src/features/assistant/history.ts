import type { ChatMessage } from './types'

export type StoredProposal = {
  id: string
  summary: string
  content: unknown
  created?: { at: string; subjectIds: string[]; newTopics: number; newCards: number }
  /** Descartada pelo usuário: o cartão some da conversa. */
  discarded?: boolean
}

export type StoredMessage =
  | { id: string; role: 'user'; text: string }
  | { id: string; role: 'assistant'; text: string; proposals: StoredProposal[] }
  | { id: string; role: 'error'; text: string; retry?: boolean }

const PREFIX = 'assistente:'
const MAX_STORED = 50
const MAX_SENT = 20
/** O servidor recusa mensagem maior que isso (LIMITS.messageChars em api/_lib/assistant.ts). */
const MAX_CHARS = 4000

/** Lê a conversa do aparelho; JSON inválido ou indisponível começa uma conversa nova. */
export function loadHistory(uid: string): StoredMessage[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PREFIX + uid) ?? '[]')
    return Array.isArray(parsed) ? (parsed as StoredMessage[]) : []
  } catch {
    return []
  }
}

/** Guarda só as últimas 50 mensagens. */
export function saveHistory(uid: string, msgs: StoredMessage[]): void {
  try {
    localStorage.setItem(PREFIX + uid, JSON.stringify(msgs.slice(-MAX_STORED)))
  } catch {
    // armazenamento cheio ou bloqueado: a conversa segue só na memória
  }
}

/** Apaga a conversa de todas as contas deste aparelho (ao sair). */
export function clearAllHistories(): void {
  try {
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k?.startsWith(PREFIX)) keys.push(k)
    }
    keys.forEach((k) => localStorage.removeItem(k))
  } catch {
    // sem localStorage: nada a apagar
  }
}

/** Mensagens que vão para a IA: só usuário/assistente, as últimas 20, cada uma com até 4000 caracteres (o começo). */
export function toRequestMessages(msgs: StoredMessage[]): ChatMessage[] {
  return msgs
    .filter((m): m is Extract<StoredMessage, { role: 'user' | 'assistant' }> => m.role !== 'error')
    .map((m) => ({ role: m.role, text: m.text.slice(0, MAX_CHARS) }))
    .slice(-MAX_SENT)
}
