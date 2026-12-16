import { useState, type FormEvent } from 'react'
import { Plus, X } from 'lucide-react'
import { Dialog } from '@/components/ui/Dialog'
import { FormError } from '@/components/ui/FormError'
import { Field, Select, TextArea } from '@/components/ui/Field'
import { Segmented } from '@/components/ui/Segmented'
import { Button } from '@/components/ui/Button'
import { useSaving } from '@/lib/useSaving'
import { createQuestion, deleteQuestion, updateQuestion, validateQuestion } from '@/db/repos'
import type { QuestionInput } from '@/db/repos'
import type { Question, Topic } from '@/db/types'
import { DIFFICULTY_LABEL, KIND_LABEL } from './labels'

interface Props {
  open: boolean
  subjectId: string
  topics: Topic[]
  /** Questão a editar; sem ela, cria uma nova. */
  question?: Question | null
  onClose: () => void
}

const LETTERS = 'ABCDE'
const MIN_OPTIONS = 2
const MAX_OPTIONS = 5

export function QuestionDialog({ open, subjectId, topics, question, onClose }: Props) {
  return (
    <Dialog open={open} onClose={onClose} title={question ? 'Questão' : 'Nova questão'}>
      <QuestionForm key={question?.id ?? 'nova'} subjectId={subjectId} topics={topics} question={question ?? null} onDone={onClose} />
    </Dialog>
  )
}

function QuestionForm({
  subjectId,
  topics,
  question,
  onDone,
}: {
  subjectId: string
  topics: Topic[]
  question: Question | null
  onDone: () => void
}) {
  const { saving, error, guard } = useSaving()
  const [kind, setKind] = useState<Question['kind']>(question?.kind ?? 'choice')
  const [difficulty, setDifficulty] = useState<Question['difficulty']>(question?.difficulty ?? 'medium')
  const [topicId, setTopicId] = useState(question?.topicId ?? '')
  const [statement, setStatement] = useState(question?.statement ?? '')
  const [options, setOptions] = useState<string[]>(question?.options ?? ['', '', '', ''])
  const [correctIndex, setCorrectIndex] = useState<number | undefined>(question?.correctIndex)
  const [answer, setAnswer] = useState(question?.answer ?? '')
  const [explanation, setExplanation] = useState(question?.explanation ?? '')
  const [formError, setFormError] = useState<string | null>(null)

  function setOption(i: number, value: string) {
    setOptions((prev) => prev.map((o, j) => (j === i ? value : o)))
  }

  function addOption() {
    setOptions((prev) => (prev.length < MAX_OPTIONS ? [...prev, ''] : prev))
  }

  // Remover a marcada desmarca; remover uma anterior à marcada desloca o índice.
  function removeOption(i: number) {
    if (options.length <= MIN_OPTIONS) return
    setOptions((prev) => prev.filter((_, j) => j !== i))
    setCorrectIndex((c) => (c === undefined || c === i ? undefined : c > i ? c - 1 : c))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const input: QuestionInput = {
      subjectId,
      topicId: topicId || undefined,
      kind,
      difficulty,
      statement,
      explanation,
      ...(kind === 'choice' ? { options, correctIndex } : { answer }),
    }
    const invalid = validateQuestion(input)
    setFormError(invalid)
    if (invalid) return
    if (question) updateQuestion(question.id, input)
    else createQuestion(input)
    onDone()
  }

  async function handleDelete() {
    if (!question || !window.confirm('Apagar esta questão?')) return
    deleteQuestion(question.id)
    onDone()
  }

  return (
    <form onSubmit={guard(handleSubmit)} className="flex flex-col gap-4">
      <Segmented
        label="Tipo"
        value={kind}
        onChange={setKind}
        options={[
          { value: 'choice', label: KIND_LABEL.choice },
          { value: 'open', label: KIND_LABEL.open },
        ]}
      />
      <Segmented
        label="Dificuldade"
        value={difficulty}
        onChange={setDifficulty}
        options={[
          { value: 'easy', label: DIFFICULTY_LABEL.easy },
          { value: 'medium', label: DIFFICULTY_LABEL.medium },
          { value: 'hard', label: DIFFICULTY_LABEL.hard },
        ]}
      />

      {topics.length > 0 && (
        <Field label="Tópico (opcional)">
          {(id) => (
            <Select id={id} value={topicId} onChange={(e) => setTopicId(e.target.value)}>
              <option value="">Sem tópico</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}

      <Field label="Enunciado">
        {(id) => <TextArea id={id} data-autofocus rows={4} value={statement} onChange={(e) => setStatement(e.target.value)} />}
      </Field>

      {kind === 'choice' ? (
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-1 p-0 text-[13px] font-medium text-text-2">Alternativas (marque a certa)</legend>
          {options.map((o, i) => (
            <div key={i} className="flex items-start gap-2">
              <input
                type="radio"
                name="correta"
                aria-label={`Alternativa ${LETTERS[i]} é a certa`}
                checked={correctIndex === i}
                onChange={() => setCorrectIndex(i)}
                className="mt-3.5 size-4 shrink-0 accent-current"
              />
              <span className="mt-2.5 w-4 shrink-0 text-sm font-semibold text-muted">{LETTERS[i]}</span>
              <TextArea
                aria-label={`Alternativa ${LETTERS[i]}`}
                rows={1}
                value={o}
                onChange={(e) => setOption(i, e.target.value)}
                className="min-w-0 flex-1"
              />
              <button
                type="button"
                aria-label={`Remover alternativa ${LETTERS[i]}`}
                disabled={options.length <= MIN_OPTIONS}
                onClick={() => removeOption(i)}
                className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-3 disabled:opacity-30"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          ))}
          {options.length < MAX_OPTIONS && (
            <Button onClick={addOption} className="self-start">
              <Plus size={16} aria-hidden="true" /> Adicionar alternativa
            </Button>
          )}
        </fieldset>
      ) : (
        <Field label="Resposta esperada">
          {(id) => <TextArea id={id} rows={3} value={answer} onChange={(e) => setAnswer(e.target.value)} />}
        </Field>
      )}

      <Field label="Resolução (opcional)" hint="Aparece depois de responder.">
        {(id) => <TextArea id={id} rows={3} value={explanation} onChange={(e) => setExplanation(e.target.value)} />}
      </Field>

      <FormError message={formError ?? error} />
      <div className={`mt-1 flex gap-2 ${question ? 'justify-between' : 'justify-end'}`}>
        {question && (
          <Button variant="danger" onClick={guard(handleDelete)}>
            Apagar
          </Button>
        )}
        <Button type="submit" variant="primary" disabled={saving}>
          Salvar
        </Button>
      </div>
    </form>
  )
}
