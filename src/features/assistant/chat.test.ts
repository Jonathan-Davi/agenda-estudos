import { describe, expect, it, vi } from 'vitest'
import { store } from '@/db/store'
import type { Flashcard, Topic } from '@/db/types'
import { AssistantError } from './api'
import {
  createProposal,
  errorMessage,
  fetchReply,
  previewProposal,
  replyMessage,
  summaryText,
  updateProposal,
  userMessage,
  retryBase,
} from './chat'
import type { StoredMessage } from './history'

const proposal = {
  tracks: [
    {
      name: 'TRT',
      type: 'concurso',
      subjects: [{ name: 'Português', topics: ['Crase', 'Vírgula'], cards: [{ front: 'Crase antes de casa?', back: 'Não.' }] }],
    },
  ],
}

describe('mensagens do chat', () => {
  it('resposta vira mensagem do assistente com id em cada proposta', () => {
    const m = replyMessage({ text: 'Veja', proposals: [{ kind: 'conteudo', summary: 'Trilha TRT', content: proposal }] })
    expect(m.role).toBe('assistant')
    if (m.role !== 'assistant') throw new Error()
    expect(m.text).toBe('Veja')
    expect(m.proposals).toHaveLength(1)
    expect(m.proposals[0]).toMatchObject({ summary: 'Trilha TRT', content: proposal })
    expect(m.proposals[0].id).toBeTruthy()
    expect(m.proposals[0].created).toBeUndefined()
  })

  it('resposta malformada do servidor não quebra', () => {
    const m = replyMessage({} as never)
    expect(m).toMatchObject({ role: 'assistant', text: '', proposals: [] })
  })

  it('erro vira balão com o texto fixo; sessão expirada não oferece Tentar de novo', () => {
    expect(errorMessage(new AssistantError('rate_limited'))).toMatchObject({
      role: 'error',
      text: 'O assistente atingiu o limite de hoje. Tente mais tarde.',
      retry: true,
    })
    expect(errorMessage(new AssistantError('unauthorized'))).toMatchObject({
      text: 'Sua sessão expirou. Entre de novo para usar o assistente.',
      retry: false,
    })
    expect(errorMessage(new AssistantError('bad_request'))).toMatchObject({
      text: 'Não consegui falar com o assistente agora.',
      retry: false,
    })
    expect(errorMessage(new Error('x'))).toMatchObject({ text: 'Não consegui falar com o assistente agora.', retry: true })
  })

  it('fetchReply manda as mensagens do histórico e o contexto, e devolve a mensagem nova', async () => {
    const history: StoredMessage[] = [
      userMessage('oi'),
      { id: 'e', role: 'error', text: 'falhou', retry: true },
      userMessage('cartões de crase'),
    ]
    const ask = vi.fn().mockResolvedValue({ text: 'Pronto', proposals: [] })
    const m = await fetchReply(history, 'ctx', ask)
    expect(ask).toHaveBeenCalledWith(
      [
        { role: 'user', text: 'oi' },
        { role: 'user', text: 'cartões de crase' },
      ],
      'ctx',
    )
    expect(m).toMatchObject({ role: 'assistant', text: 'Pronto' })
  })

  it('fetchReply transforma falha em balão de erro', async () => {
    const ask = vi.fn().mockRejectedValue(new AssistantError('offline'))
    expect(await fetchReply([userMessage('oi')], '', ask)).toMatchObject({
      role: 'error',
      text: 'O assistente precisa de internet.',
    })
  })

  it('Tentar de novo volta até a última mensagem do usuário, sem duplicá-la', () => {
    const u = userMessage('oi')
    const history: StoredMessage[] = [u, { id: 'e1', role: 'error', text: 'x', retry: true }]
    expect(retryBase(history)).toEqual([u])
    // Proposta inválida: a resposta do assistente sai e a pergunta é refeita.
    const invalid = replyMessage({ text: '', proposals: [{ kind: 'conteudo', summary: '', content: { tracks: [] } }] })
    expect(retryBase([userMessage('antes'), u, invalid])).toHaveLength(2)
    expect(retryBase([userMessage('antes'), u, invalid]).at(-1)).toBe(u)
    expect(retryBase([invalid])).toEqual([])
  })

  it('updateProposal muda só a proposta indicada', () => {
    const a = replyMessage({ text: '', proposals: [{ kind: 'conteudo', summary: 'A', content: proposal }] })
    const b = replyMessage({ text: '', proposals: [{ kind: 'conteudo', summary: 'B', content: proposal }] })
    if (a.role !== 'assistant' || b.role !== 'assistant') throw new Error()
    const next = updateProposal([a, b], b.proposals[0].id, { discarded: true })
    expect(next[0]).toBe(a)
    expect(next[1]).toMatchObject({ proposals: [{ summary: 'B', discarded: true }] })
  })
})

describe('resumo da proposta', () => {
  it('monta o texto só com o que importa', () => {
    expect(
      summaryText({ newTracks: 1, newSubjects: 2, existingSubjects: 1, newTopics: 42, newCards: 20, newQuestions: 0, skipped: 5, subjectIds: [] }),
    ).toBe('1 trilha nova · 3 matérias · 42 tópicos · 20 cartões · 5 repetidos serão pulados')
    expect(
      summaryText({ newTracks: 0, newSubjects: 0, existingSubjects: 1, newTopics: 0, newCards: 1, newQuestions: 0, skipped: 1, subjectIds: [] }),
    ).toBe('1 matéria · 1 cartão · 1 repetido será pulado')
    expect(
      summaryText({ newTracks: 0, newSubjects: 0, existingSubjects: 1, newTopics: 0, newCards: 0, newQuestions: 0, skipped: 3, subjectIds: [] }),
    ).toBe('Nada novo: tudo já existe no app.')
  })
})

describe('prévia e criação', () => {
  it('prévia não grava nada', async () => {
    const r = await previewProposal(proposal)
    expect(r).toMatchObject({ ok: true, summary: { newTracks: 1, newSubjects: 1, newTopics: 2, newCards: 1 } })
    expect(await store().list('tracks')).toEqual([])
  })

  it('proposta inválida não grava e devolve o motivo', async () => {
    expect(await previewProposal({ tracks: [] })).toEqual({ ok: false, reason: 'proposta vazia' })
    expect(await createProposal({ tracks: [{ name: 'X', subjects: [] }] })).toEqual({ ok: false, reason: 'trilha "X" sem tipo' })
    expect(await store().list('tracks')).toEqual([])
  })

  it('Criar grava e devolve o resultado real; criar de novo não duplica', async () => {
    const first = await createProposal(proposal, new Date('2026-12-15T10:00:00Z'))
    expect(first).toMatchObject({
      ok: true,
      created: { at: '2026-12-15T10:00:00.000Z', newTopics: 2, newCards: 1 },
    })
    if (!first.ok) throw new Error()
    expect(first.created.subjectIds).toHaveLength(1)
    expect(await store().list<Topic>('topics')).toHaveLength(2)

    const second = await createProposal(proposal)
    expect(second).toMatchObject({ ok: true, created: { newTopics: 0, newCards: 0 } })
    expect(await store().list<Topic>('topics')).toHaveLength(2)
    expect(await store().list<Flashcard>('flashcards')).toHaveLength(1)
  })
})
