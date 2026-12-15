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

type Json = Record<string, unknown>
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const isStr = (v: unknown): v is string => typeof v === 'string'
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

function readCreated(v: unknown): StoredProposal['created'] | null {
  if (!isObj(v)) return null
  const { at, subjectIds, newTopics, newCards } = v
  if (!isStr(at) || !Array.isArray(subjectIds) || !subjectIds.every(isStr) || !isNum(newTopics) || !isNum(newCards)) return null
  return { at, subjectIds, newTopics, newCards }
}

function readProposal(v: unknown): StoredProposal | null {
  if (!isObj(v) || !isStr(v.id) || !isStr(v.summary)) return null
  const p: StoredProposal = { id: v.id, summary: v.summary, content: v.content }
  if (v.created !== undefined) {
    // "Criado" ilegível: descarta a proposta em vez de oferecer Criar de novo.
    const created = readCreated(v.created)
    if (!created) return null
    p.created = created
  }
  if (v.discarded === true) p.discarded = true
  return p
}

/** Uma mensagem do histórico, só se tiver o formato que a tela lê; senão `null`. */
function readMessage(v: unknown): StoredMessage | null {
  if (!isObj(v) || !isStr(v.id) || !isStr(v.text)) return null
  const { id, text } = v
  if (v.role === 'user') return { id, role: 'user', text }
  if (v.role === 'assistant') {
    const proposals = Array.isArray(v.proposals) ? v.proposals.flatMap((p) => readProposal(p) ?? []) : []
    return { id, role: 'assistant', text, proposals }
  }
  if (v.role === 'error') {
    if (v.retry !== undefined && typeof v.retry !== 'boolean') return null
    return v.retry === undefined ? { id, role: 'error', text } : { id, role: 'error', text, retry: v.retry }
  }
  return null
}

/** Lê a conversa do aparelho; JSON inválido ou indisponível começa uma conversa nova; mensagens com formato errado saem. */
export function loadHistory(uid: string): StoredMessage[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PREFIX + uid) ?? '[]')
    return Array.isArray(parsed) ? parsed.flatMap((m) => readMessage(m) ?? []) : []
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

/** Texto do assistente como a IA o vê: a fala mais cada proposta (resumo, conteúdo e estado). Nunca vazio. */
function assistantText(m: Extract<StoredMessage, { role: 'assistant' }>): string {
  const parts = m.proposals.map((p) => {
    const state = p.created ? ' [proposta criada]' : p.discarded ? ' [proposta descartada]' : ''
    return `Proposta: ${p.summary} ${JSON.stringify(p.content) ?? 'null'}${state}`
  })
  const text = [m.text.trim(), ...parts].filter(Boolean).join('\n')
  return text || '(sem texto)'
}

/** Mensagens que vão para a IA: só usuário/assistente, as últimas 20, cada uma com até 4000 caracteres (o começo). */
export function toRequestMessages(msgs: StoredMessage[]): ChatMessage[] {
  return msgs
    .filter((m): m is Extract<StoredMessage, { role: 'user' | 'assistant' }> => m.role !== 'error')
    .map((m) => ({ role: m.role, text: (m.role === 'assistant' ? assistantText(m) : m.text).slice(0, MAX_CHARS) }))
    .slice(-MAX_SENT)
}
