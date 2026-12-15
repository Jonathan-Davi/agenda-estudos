import { newId } from '@/db/ids'
import { importContent, type ImportSummary } from '@/features/import/importContent'
import { AssistantError, askAssistant, errorText } from './api'
import { toRequestMessages, type StoredMessage, type StoredProposal } from './history'
import type { ParsedContent } from '@/features/import/contentFile'
import { validateProposal } from './proposal'
import type { AssistantReply } from './types'

/** Sugestões tocáveis da conversa vazia: preenchem o campo. */
export const SUGGESTIONS = [
  'Montar uma trilha a partir do edital',
  'Criar cartões de um tópico',
  'Sugerir tópicos para uma matéria',
]

export const userMessage = (text: string): StoredMessage => ({ id: newId(), role: 'user', text })

/** Resposta do servidor no formato do histórico; cada proposta ganha um id. */
export function replyMessage(reply: AssistantReply): StoredMessage {
  const proposals: StoredProposal[] = (Array.isArray(reply?.proposals) ? reply.proposals : []).map((p) => ({
    id: newId(),
    summary: typeof p?.summary === 'string' ? p.summary : '',
    content: p?.content,
  }))
  return { id: newId(), role: 'assistant', text: typeof reply?.text === 'string' ? reply.text : '', proposals }
}

/** Falha vira balão de erro. Sessão expirada (precisa entrar outra vez) e pedido recusado (400) não adiantam tentar de novo. */
export function errorMessage(e: unknown): StoredMessage {
  const kind = e instanceof AssistantError ? e.kind : 'failed'
  return { id: newId(), role: 'error', text: errorText(kind), retry: kind !== 'unauthorized' && kind !== 'bad_request' }
}

type Ask = (messages: ReturnType<typeof toRequestMessages>, context: string) => Promise<AssistantReply>

/** Pede a resposta para a conversa como está; nunca lança (erro vira mensagem). */
export async function fetchReply(history: StoredMessage[], context: string, ask: Ask = askAssistant): Promise<StoredMessage> {
  try {
    return replyMessage(await ask(toRequestMessages(history), context))
  } catch (e) {
    return errorMessage(e)
  }
}

/**
 * Para "Tentar de novo" (balão de erro ou proposta inválida): tira tudo depois da última mensagem do usuário,
 * que é reenviada sem ser duplicada. Sem mensagem do usuário, devolve [].
 */
export function retryBase(history: StoredMessage[]): StoredMessage[] {
  let end = history.length
  while (end > 0 && history[end - 1].role !== 'user') end--
  return end === history.length ? history : history.slice(0, end)
}

/** Muda uma proposta do histórico (Criado, Descartado) sem mexer no resto. */
export function updateProposal(
  history: StoredMessage[],
  proposalId: string,
  patch: Partial<Pick<StoredProposal, 'created' | 'discarded'>>,
): StoredMessage[] {
  return history.map((m) =>
    m.role === 'assistant' && m.proposals.some((p) => p.id === proposalId)
      ? { ...m, proposals: m.proposals.map((p) => (p.id === proposalId ? { ...p, ...patch } : p)) }
      : m,
  )
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "1 trilha nova · 3 matérias · 42 tópicos · 20 cartões · 5 repetidos serão pulados". */
export function summaryText(s: ImportSummary): string {
  if (s.newTracks + s.newSubjects + s.newTopics + s.newCards === 0) return 'Nada novo: tudo já existe no app.'
  const parts: string[] = []
  if (s.newTracks > 0) parts.push(plural(s.newTracks, 'trilha nova', 'trilhas novas'))
  const subjects = s.newSubjects + s.existingSubjects
  if (subjects > 0) parts.push(plural(subjects, 'matéria', 'matérias'))
  if (s.newTopics > 0) parts.push(plural(s.newTopics, 'tópico', 'tópicos'))
  if (s.newCards > 0) parts.push(plural(s.newCards, 'cartão', 'cartões'))
  if (s.skipped > 0) parts.push(plural(s.skipped, 'repetido será pulado', 'repetidos serão pulados'))
  return parts.join(' · ')
}

export type PreviewResult = { ok: true; content: ParsedContent; summary: ImportSummary } | { ok: false; reason: string }
export type CreateResult = { ok: true; created: NonNullable<StoredProposal['created']> } | { ok: false; reason: string }

/** Valida e calcula o que seria criado com os dados de agora. Não grava. */
export async function previewProposal(content: unknown): Promise<PreviewResult> {
  const valid = validateProposal(content)
  if (!valid.ok) return valid
  return { ok: true, content: valid.content, summary: await importContent(valid.content, { dryRun: true }) }
}

/** Valida de novo e grava com os dados de agora (repetidos são pulados). Devolve o resultado real. */
export async function createProposal(content: unknown, now = new Date()): Promise<CreateResult> {
  const valid = validateProposal(content)
  if (!valid.ok) return valid
  const s = await importContent(valid.content, { dryRun: false })
  return {
    ok: true,
    created: { at: now.toISOString(), subjectIds: s.subjectIds, newTopics: s.newTopics, newCards: s.newCards },
  }
}
