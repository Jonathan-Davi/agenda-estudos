import type { Subject, Topic, Track } from '@/db/types'

/** Acima disso a lista de tópicos fica de fora para não estourar o limite de contexto da IA. */
const MAX_TOPICS = 400
/** O servidor recusa contexto maior que isso (LIMITS.contextChars em api/_lib/assistant.ts). */
export const MAX_CONTEXT_CHARS = 60_000
const CUT_NOTE = '(lista cortada)'

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'pt-BR')

/** Texto com as trilhas, matérias e tópicos do usuário, para a IA. Matérias arquivadas ficam de fora. */
export function buildContext(tracks: Track[], subjects: Subject[], topics: Topic[]): string {
  if (tracks.length === 0) return 'Nenhuma trilha cadastrada ainda.'

  const activeSubjects = subjects.filter((s) => !s.archived)
  const activeIds = new Set(activeSubjects.map((s) => s.id))
  const activeTopics = topics.filter((t) => activeIds.has(t.subjectId))
  const cut = activeTopics.length > MAX_TOPICS

  const blocks = [...tracks].sort(byName).map((track) => {
    const lines = [`Trilha: ${track.name} (${track.type})`]
    const mine = activeSubjects.filter((s) => s.trackId === track.id).sort(byName)
    for (const subject of mine) {
      lines.push(`- Matéria: ${subject.name}`)
      if (cut) continue
      const subjectTopics = activeTopics.filter((t) => t.subjectId === subject.id).sort((a, b) => a.order - b.order)
      for (const topic of subjectTopics) lines.push(`  · ${topic.title}`)
    }
    return lines.join('\n')
  })

  if (cut) blocks.push('(lista de tópicos cortada)')
  const full = blocks.join('\n\n')
  if (full.length <= MAX_CONTEXT_CHARS) return full
  // Ainda grande demais: corta numa quebra de linha e termina avisando.
  const room = MAX_CONTEXT_CHARS - CUT_NOTE.length - 1
  const head = full.slice(0, room)
  const lastBreak = head.lastIndexOf('\n')
  return `${lastBreak > 0 ? head.slice(0, lastBreak) : head}\n${CUT_NOTE}`
}
