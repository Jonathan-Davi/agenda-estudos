import type { ImportedCard, ImportedSubject, ImportedTrack, ParsedContent } from '@/features/import/contentFile'

/** Limites de uma proposta da IA (o servidor também limita; aqui é a conferência final antes de gravar). */
export const PROPOSAL_LIMITS = { tracks: 3, subjects: 30, topics: 300, cards: 100, name: 300, front: 300, back: 1000 }

export type ProposalResult = { ok: true; content: ParsedContent } | { ok: false; reason: string }

type Json = Record<string, unknown>
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

class Invalid extends Error {}

/** Confere e apara a proposta da IA e a devolve no formato da importação. Não grava nada. */
export function validateProposal(raw: unknown): ProposalResult {
  try {
    return { ok: true, content: parse(raw) }
  } catch (e) {
    if (e instanceof Invalid) return { ok: false, reason: e.message }
    throw e
  }
}

function checkLength(text: string, max: number, what: string) {
  if (text.length > max) throw new Invalid(`${what} com mais de ${max} caracteres`)
}

function parse(raw: unknown): ParsedContent {
  const rawTracks = isObj(raw) ? arr(raw.tracks) : []
  if (rawTracks.length === 0) throw new Invalid('proposta vazia')
  if (rawTracks.length > PROPOSAL_LIMITS.tracks) throw new Invalid(`mais de ${PROPOSAL_LIMITS.tracks} trilhas`)

  const warnings: string[] = []
  let subjectCount = 0
  let topicCount = 0
  let cardCount = 0

  const tracks = rawTracks.map((rt): ImportedTrack => {
    const t = isObj(rt) ? rt : {}
    const name = str(t.name)
    if (!name) throw new Invalid('trilha sem nome')
    checkLength(name, PROPOSAL_LIMITS.name, `trilha "${name.slice(0, 30)}…"`)
    if (t.type !== 'faculdade' && t.type !== 'concurso') throw new Invalid(`trilha "${name}" sem tipo`)

    const subjects = arr(t.subjects).map((rs): ImportedSubject => {
      const s = isObj(rs) ? rs : {}
      const subjectName = str(s.name)
      if (!subjectName) throw new Invalid('matéria sem nome')
      checkLength(subjectName, PROPOSAL_LIMITS.name, `matéria "${subjectName.slice(0, 30)}…"`)
      if (++subjectCount > PROPOSAL_LIMITS.subjects) throw new Invalid(`mais de ${PROPOSAL_LIMITS.subjects} matérias`)

      const topics = arr(s.topics)
        .map(str)
        .filter(Boolean)
      for (const title of topics) checkLength(title, PROPOSAL_LIMITS.name, `tópico "${title.slice(0, 30)}…"`)
      topicCount += topics.length
      if (topicCount > PROPOSAL_LIMITS.topics) throw new Invalid(`mais de ${PROPOSAL_LIMITS.topics} tópicos`)

      const cards: ImportedCard[] = []
      for (const rc of arr(s.cards)) {
        if (++cardCount > PROPOSAL_LIMITS.cards) throw new Invalid(`mais de ${PROPOSAL_LIMITS.cards} cartões`)
        const c = isObj(rc) ? rc : {}
        const front = str(c.front)
        const back = str(c.back)
        if (!front || !back) {
          warnings.push(`Cartão sem pergunta ou sem resposta em "${subjectName}" foi descartado.`)
          continue
        }
        checkLength(front, PROPOSAL_LIMITS.front, 'pergunta')
        checkLength(back, PROPOSAL_LIMITS.back, 'resposta')
        const topic = str(c.topic)
        cards.push(topic ? { front, back, topic } : { front, back })
      }
      return { name: subjectName, topics, cards, questions: [] }
    })
    return { name, type: t.type, subjects }
  })
  return { tracks, warnings }
}
