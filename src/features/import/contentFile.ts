import { normalizeQuestionInput, validateQuestion, type QuestionInput } from '@/db/repos/questions'
import type { Difficulty, QuestionKind, TrackType } from '@/db/types'

/**
 * Conteúdo de estudo vindo de um arquivo (CSV ou JSON): trilhas, matérias, tópicos e cartões.
 * Diferente do backup, só acrescenta; nada do aparelho é apagado.
 */
export interface ImportedCard {
  front: string
  back: string
  topic?: string
}
export type ImportedQuestion = Omit<QuestionInput, 'subjectId' | 'topicId'> & { topic?: string }
export interface ImportedSubject {
  name: string
  color?: string
  weeklyGoalMinutes?: number
  topics: string[]
  cards: ImportedCard[]
  questions: ImportedQuestion[]
}
export interface ImportedTrack {
  name: string
  type: TrackType
  subjects: ImportedSubject[]
}
export interface ParsedContent {
  tracks: ImportedTrack[]
  /** Avisos sobre linhas ou itens ignorados, para mostrar antes de importar. */
  warnings: string[]
}

export class ImportError extends Error {}

/** Lê o arquivo escolhido: JSON se começar com "{" ou "[" (ou terminar em .json), senão CSV. */
export function parseContentFile(fileName: string, text: string): ParsedContent {
  const clean = text.replace(/^\uFEFF/, '')
  const looksJson = /\.json$/i.test(fileName) || /^\s*[{[]/.test(clean)
  const parsed = looksJson ? parseJson(clean) : parseCsvContent(clean)
  if (parsed.tracks.length === 0) throw new ImportError('Não encontrei nenhuma matéria no arquivo. Confira o formato no modelo.')
  return parsed
}

/** Para comparar nomes: sem acento, sem diferença de maiúsculas e espaços extras. */
export const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

function parseType(raw: string | undefined, where: string, warnings: string[]): TrackType {
  const t = normalize(raw ?? '')
  if (t === '' ) return 'faculdade'
  if (t.startsWith('conc')) return 'concurso'
  if (t.startsWith('facul')) return 'faculdade'
  warnings.push(`${where}: tipo "${raw}" não reconhecido; usei "faculdade".`)
  return 'faculdade'
}

/** Junta as linhas no formato de árvore, somando o que aparece repetido. */
class Builder {
  tracks: ImportedTrack[] = []
  warnings: string[] = []

  track(name: string, type: TrackType) {
    let t = this.tracks.find((x) => normalize(x.name) === normalize(name))
    if (!t) this.tracks.push((t = { name: name.trim(), type, subjects: [] }))
    return t
  }

  subject(track: ImportedTrack, name: string) {
    let s = track.subjects.find((x) => normalize(x.name) === normalize(name))
    if (!s) track.subjects.push((s = { name: name.trim(), topics: [], cards: [], questions: [] }))
    return s
  }

  topic(subject: ImportedSubject, title: string) {
    if (!subject.topics.some((t) => normalize(t) === normalize(title))) subject.topics.push(title.trim())
  }
}

// ---------- JSON ----------

const KINDS: Record<string, QuestionKind> = { multipla: 'choice', aberta: 'open' }
const DIFFICULTIES: Record<string, Difficulty> = { facil: 'easy', medio: 'medium', dificil: 'hard' }
const LETTERS = ['a', 'b', 'c', 'd', 'e']

/** Converte uma questão do arquivo; devolve o motivo (em português) se não der para aproveitar. */
function parseQuestion(q: unknown): ImportedQuestion | string {
  if (!isObj(q)) return 'formato inválido'
  const kind = KINDS[normalize(str(q.tipo))]
  const difficulty = DIFFICULTIES[normalize(str(q.dificuldade))]
  const letter = normalize(str(q.correta))
  const correctIndex = LETTERS.indexOf(letter)
  if (!kind || !difficulty || (kind === 'choice' && (letter.length !== 1 || correctIndex < 0))) {
    return 'tipo/dificuldade/correta inválidos'
  }
  const input: QuestionInput = {
    subjectId: '',
    kind,
    difficulty,
    statement: str(q.enunciado),
    explanation: str(q.resolucao) || undefined,
    ...(kind === 'choice' ? { options: arr(q.alternativas).map(str), correctIndex } : { answer: str(q.resposta) }),
  }
  const error = validateQuestion(input)
  if (error) return error
  const { subjectId: _s, topicId: _t, ...rest } = normalizeQuestionInput(input)
  return { ...rest, topic: str(q.topico) || undefined }
}

type Json = Record<string, unknown>
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')
const arr = (v: unknown) => (Array.isArray(v) ? v : [])

function parseJson(text: string): ParsedContent {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new ImportError('O arquivo não é um JSON válido.')
  }
  if (isObj(data) && data.app === 'agenda-estudos') {
    throw new ImportError('Este arquivo é um backup completo. Para usá-lo, vá em Backup → Restaurar backup.')
  }
  const b = new Builder()
  const tracks = Array.isArray(data) ? data : isObj(data) ? arr(data.trilhas) : []
  tracks.forEach((rawTrack, ti) => {
    if (!isObj(rawTrack) || !str(rawTrack.nome)) return b.warnings.push(`Trilha ${ti + 1} sem "nome"; ignorada.`)
    const track = b.track(str(rawTrack.nome), parseType(str(rawTrack.tipo), `Trilha "${str(rawTrack.nome)}"`, b.warnings))
    arr(rawTrack.materias).forEach((rawSubject, si) => {
      if (!isObj(rawSubject) || !str(rawSubject.nome)) {
        return b.warnings.push(`Matéria ${si + 1} de "${track.name}" sem "nome"; ignorada.`)
      }
      const subject = b.subject(track, str(rawSubject.nome))
      const color = str(rawSubject.cor)
      if (/^#[0-9a-f]{6}$/i.test(color)) subject.color = color
      const hours = Number(rawSubject.metaSemanalHoras)
      if (Number.isFinite(hours) && hours > 0) subject.weeklyGoalMinutes = Math.round(hours * 60)
      for (const t of arr(rawSubject.topicos)) if (str(t)) b.topic(subject, str(t))
      arr(rawSubject.questoes).forEach((rawQuestion, qi) => {
        const q = parseQuestion(rawQuestion)
        if (typeof q === 'string') return b.warnings.push(`Questão ${qi + 1} de "${subject.name}": ${q}; ignorada.`)
        if (q.topic) b.topic(subject, q.topic)
        subject.questions.push(q)
      })
      for (const c of arr(rawSubject.cartoes)) {
        if (!isObj(c) || !str(c.frente) || !str(c.verso)) {
          b.warnings.push(`Cartão sem "frente" ou "verso" em "${subject.name}"; ignorado.`)
          continue
        }
        const topic = str(c.topico) || undefined
        if (topic) b.topic(subject, topic)
        subject.cards.push({ front: str(c.frente), back: str(c.verso), topic })
      }
    })
  })
  return { tracks: b.tracks, warnings: b.warnings }
}

// ---------- CSV ----------

/** Separa um CSV em linhas e campos, respeitando aspas. Detecta ";" (Excel em português), "," ou tabulação. */
export function parseCsv(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  const delimiter = ['\t', ';', ','].reduce((best, d) => (count(firstLine, d) > count(firstLine, best) ? d : best), ';')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"' && field === '') quoted = true
    else if (ch === delimiter) {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += ch
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ''))
}

const count = (s: string, d: string) => s.split(d).length - 1

const COLUMNS = {
  trilha: ['trilha'],
  tipo: ['tipo'],
  materia: ['materia', 'disciplina'],
  topico: ['topico', 'assunto'],
  frente: ['frente', 'pergunta'],
  verso: ['verso', 'resposta'],
} as const

function parseCsvContent(text: string): ParsedContent {
  const rows = parseCsv(text)
  if (rows.length < 2) throw new ImportError('O CSV precisa de uma linha de cabeçalho e pelo menos uma linha de conteúdo.')
  const header = rows[0].map(normalize)
  const col = Object.fromEntries(
    Object.entries(COLUMNS).map(([key, names]) => [key, header.findIndex((h) => (names as readonly string[]).includes(h))]),
  ) as Record<keyof typeof COLUMNS, number>
  if (col.trilha < 0 || col.materia < 0) {
    throw new ImportError('O CSV precisa das colunas "trilha" e "materia" no cabeçalho. Baixe o modelo para ver o formato.')
  }

  const b = new Builder()
  rows.slice(1).forEach((r, i) => {
    const line = i + 2
    const get = (k: keyof typeof COLUMNS) => (col[k] >= 0 ? (r[col[k]] ?? '').trim() : '')
    const [trackName, subjectName] = [get('trilha'), get('materia')]
    if (!trackName || !subjectName) return b.warnings.push(`Linha ${line}: falta trilha ou matéria; ignorada.`)
    const track = b.track(trackName, parseType(get('tipo'), `Linha ${line}`, b.warnings))
    const subject = b.subject(track, subjectName)
    const topic = get('topico')
    if (topic) b.topic(subject, topic)
    const [front, back] = [get('frente'), get('verso')]
    if (front && back) subject.cards.push({ front, back, topic: topic || undefined })
    else if (front || back) b.warnings.push(`Linha ${line}: cartão sem frente ou sem verso; ignorado.`)
  })
  return { tracks: b.tracks, warnings: b.warnings }
}
