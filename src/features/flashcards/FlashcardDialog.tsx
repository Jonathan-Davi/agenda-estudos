import { useRef, useState, type FormEvent, type Ref } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { FormError } from '@/components/ui/FormError'
import { Field, Select, TextArea } from '@/components/ui/Field'
import { Segmented } from '@/components/ui/Segmented'
import { Button } from '@/components/ui/Button'
import { useSaving } from '@/lib/useSaving'
import { createFlashcard, createFlashcards, deleteFlashcard, parseCardLines, updateFlashcard } from '@/db/repos'
import type { Flashcard, Topic } from '@/db/types'

interface Props {
  open: boolean
  subjectId: string
  topics: Topic[]
  /** Cartão a editar; sem ele, cria cartões novos. */
  card?: Flashcard | null
  onClose: () => void
}

export function FlashcardDialog({ open, subjectId, topics, card, onClose }: Props) {
  return (
    <Dialog open={open} onClose={onClose} title={card ? 'Cartão' : 'Novo cartão'}>
      {card ? (
        <EditForm card={card} topics={topics} onDone={onClose} />
      ) : (
        <CreateForm subjectId={subjectId} topics={topics} onDone={onClose} />
      )}
    </Dialog>
  )
}

function TopicField({ topics, value, onChange }: { topics: Topic[]; value: string; onChange: (v: string) => void }) {
  if (topics.length === 0) return null
  return (
    <Field label="Tópico (opcional)">
      {(id) => (
        <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Sem tópico</option>
          {topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </Select>
      )}
    </Field>
  )
}

function CardFields({
  front,
  back,
  setFront,
  setBack,
  frontRef,
}: {
  front: string
  back: string
  setFront: (v: string) => void
  setBack: (v: string) => void
  frontRef?: Ref<HTMLTextAreaElement>
}) {
  return (
    <>
      <Field label="Frente (pergunta)">
        {(id) => (
          <TextArea
            id={id}
            ref={frontRef}
            data-autofocus
            rows={2}
            value={front}
            onChange={(e) => setFront(e.target.value)}
            required
          />
        )}
      </Field>
      <Field label="Verso (resposta)">
        {(id) => <TextArea id={id} rows={3} value={back} onChange={(e) => setBack(e.target.value)} required />}
      </Field>
    </>
  )
}

type Mode = 'one' | 'many'

function CreateForm({ subjectId, topics, onDone }: { subjectId: string; topics: Topic[]; onDone: () => void }) {
  const { saving, error, guard } = useSaving()
  const [mode, setMode] = useState<Mode>('one')
  const [front, setFront] = useState('')
  const [back, setBack] = useState('')
  const [topicId, setTopicId] = useState('')
  const [text, setText] = useState('')
  const [saved, setSaved] = useState(0)
  const frontRef = useRef<HTMLTextAreaElement>(null)
  const parsed = parseCardLines(text)

  // "Salvar e criar outro" mantém a janela aberta e o tópico escolhido, para criar vários seguidos.
  async function saveOne(keepOpen: boolean) {
    await createFlashcard({ subjectId, topicId, front, back })
    if (!keepOpen) return onDone()
    setFront('')
    setBack('')
    setSaved((n) => n + 1)
    frontRef.current?.focus()
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (mode === 'many') {
      await createFlashcards(subjectId, parsed.cards, topicId || undefined)
      return onDone()
    }
    await saveOne(false)
  }

  const canSaveOne = front.trim() !== '' && back.trim() !== '' && !saving

  return (
    <form onSubmit={guard(handleSubmit)} className="flex flex-col gap-4">
      <Segmented
        label="Como criar"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'one', label: 'Um cartão' },
          { value: 'many', label: 'Colar vários' },
        ]}
      />

      {mode === 'one' ? (
        <CardFields front={front} back={back} setFront={setFront} setBack={setBack} frontRef={frontRef} />
      ) : (
        <Field
          label="Um cartão por linha"
          hint='Frente e verso separados por ";" (ou colados de duas colunas de uma planilha).'
        >
          {(id) => (
            <TextArea
              id={id}
              data-autofocus
              rows={7}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={'Prazo do mandado de segurança ; 120 dias\nLIMPE ; Legalidade, impessoalidade, moralidade, publicidade, eficiência'}
              className="text-sm"
            />
          )}
        </Field>
      )}

      <TopicField topics={topics} value={topicId} onChange={setTopicId} />

      {mode === 'one' ? (
        <div className="mt-1 flex flex-wrap items-center justify-end gap-2">
          {saved > 0 && (
            <span role="status" className="mr-auto text-[13px] text-success">
              {saved === 1 ? '1 cartão salvo' : `${saved} cartões salvos`}
            </span>
          )}
          <Button disabled={!canSaveOne} onClick={guard(() => saveOne(true))}>
            Salvar e criar outro
          </Button>
          <Button type="submit" variant="primary" disabled={!canSaveOne}>
            Salvar
          </Button>
        </div>
      ) : (
        <div className="mt-1 flex flex-wrap items-center justify-end gap-2">
          <span className="mr-auto text-[13px] text-muted">
            {parsed.cards.length === 1 ? '1 cartão' : `${parsed.cards.length} cartões`}
            {parsed.skipped > 0 && ` · ${parsed.skipped} ${parsed.skipped === 1 ? 'linha ignorada' : 'linhas ignoradas'} (sem ";")`}
          </span>
          <Button type="submit" variant="primary" disabled={parsed.cards.length === 0 || saving}>
            Criar {parsed.cards.length || ''} {parsed.cards.length === 1 ? 'cartão' : 'cartões'}
          </Button>
        </div>
      )}
      <FormError message={error} />
    </form>
  )
}

function EditForm({ card, topics, onDone }: { card: Flashcard; topics: Topic[]; onDone: () => void }) {
  const { saving, error, guard } = useSaving()
  const [front, setFront] = useState(card.front)
  const [back, setBack] = useState(card.back)
  const [topicId, setTopicId] = useState(card.topicId ?? '')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    await updateFlashcard(card.id, { topicId, front, back })
    onDone()
  }

  async function handleDelete() {
    if (!window.confirm('Apagar este cartão?')) return
    await deleteFlashcard(card.id)
    onDone()
  }

  return (
    <form onSubmit={guard(handleSubmit)} className="flex flex-col gap-4">
      <CardFields front={front} back={back} setFront={setFront} setBack={setBack} />
      <TopicField topics={topics} value={topicId} onChange={setTopicId} />
      <div className="mt-1 flex justify-between gap-2">
        <Button variant="danger" onClick={guard(handleDelete)}>
          Apagar
        </Button>
        <Button type="submit" variant="primary" disabled={!front.trim() || !back.trim() || saving}>
          Salvar
        </Button>
      </div>
      <FormError message={error} />
    </form>
  )
}
