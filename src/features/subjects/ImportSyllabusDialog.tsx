import { useState } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { Field, TextArea } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { importSyllabus, parseSyllabus } from '@/db/repos'
import { FormError } from '@/components/ui/FormError'
import { useSaving } from '@/lib/useSaving'

interface ImportSyllabusDialogProps {
  open: boolean
  subjectId: string
  onClose: () => void
}

export function ImportSyllabusDialog({ open, subjectId, onClose }: ImportSyllabusDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title="Importar do edital">
      <ImportForm subjectId={subjectId} onDone={onClose} />
    </Dialog>
  )
}

function ImportForm({ subjectId, onDone }: { subjectId: string; onDone: () => void }) {
  const [text, setText] = useState('')
  const lines = parseSyllabus(text)
  const { saving, error: saveError, guard } = useSaving()

  async function handleImport() {
    await importSyllabus(subjectId, text)
    onDone()
  }

  return (
    <div className="flex flex-col gap-4">
      <Field label="Conteúdo programático" hint="Cole o texto do edital. Cada linha vira um tópico; linhas vazias são ignoradas.">
        {(id) => (
          <TextArea
            id={id}
            rows={8}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={'1. Princípios fundamentais\n2. Direitos e garantias fundamentais\n3. Direitos sociais'}
            data-autofocus
          />
        )}
      </Field>

      {lines.length > 0 && (
        <div className="rounded-xl border border-border bg-surface-2 p-3 text-sm">
          <p className="m-0 mb-2 font-semibold">
            {lines.length} {lines.length === 1 ? 'tópico será adicionado' : 'tópicos serão adicionados'}
          </p>
          <ol className="m-0 flex max-h-32 list-none flex-col gap-1 overflow-y-auto p-0 text-text-2">
            {lines.map((line, i) => (
              <li key={i} className="truncate">
                {line}
              </li>
            ))}
          </ol>
        </div>
      )}

      <Button variant="primary" className="self-end" disabled={lines.length === 0 || saving} onClick={guard(handleImport)}>
        Importar
      </Button>
      <FormError message={saveError} />
    </div>
  )
}
