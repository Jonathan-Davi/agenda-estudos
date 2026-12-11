import { useState, type FormEvent } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { FormError } from '@/components/ui/FormError'
import { useSaving } from '@/lib/useSaving'
import { Field, TextInput } from '@/components/ui/Field'
import { Segmented } from '@/components/ui/Segmented'
import { Button } from '@/components/ui/Button'
import { deleteTopic, renameTopic, setTopicStatus } from '@/db/repos'
import type { Topic, TopicStatus } from '@/db/types'
import { STATUS_LABEL } from './topicStatus'

export function TopicEditDialog({ topic, onClose }: { topic: Topic | null; onClose: () => void }) {
  return (
    <Dialog open={topic !== null} onClose={onClose} title="Tópico">
      {topic && <TopicEditForm topic={topic} onDone={onClose} />}
    </Dialog>
  )
}

function TopicEditForm({ topic, onDone }: { topic: Topic; onDone: () => void }) {
  const { saving, error: saveError, guard } = useSaving()
  const [title, setTitle] = useState(topic.title)
  const [status, setStatus] = useState<TopicStatus>(topic.status)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (title.trim() !== topic.title) await renameTopic(topic.id, title)
    if (status !== topic.status) await setTopicStatus(topic.id, status)
    onDone()
  }

  async function handleDelete() {
    if (!window.confirm(`Apagar o tópico "${topic.title}"?`)) return
    await deleteTopic(topic.id)
    onDone()
  }

  return (
    <form onSubmit={guard(handleSubmit)} className="flex flex-col gap-4">
      <Field label="Título">
        {(id) => <TextInput id={id} value={title} onChange={(e) => setTitle(e.target.value)} required />}
      </Field>
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-medium text-text-2">Status</span>
        <Segmented
          label="Status do tópico"
          value={status}
          onChange={setStatus}
          options={(['todo', 'doing', 'done'] as const).map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
        />
      </div>
      <div className="mt-2 flex justify-between gap-2">
        <Button variant="danger" onClick={guard(handleDelete)}>
          Apagar
        </Button>
        <Button type="submit" variant="primary" disabled={(!title.trim()) || saving}>
          Salvar
        </Button>
      </div>
      <FormError message={saveError} />
    </form>
  )
}
