import { useRef, useState, type ChangeEvent } from 'react'
import { FileDown, FileUp } from 'lucide-react'
import { buttonClass } from '@/components/ui/Button'
import { ImportError, parseContentFile, type ParsedContent } from './contentFile'
import { importContent, type ImportSummary } from './importContent'
import { CSV_TEMPLATE, JSON_TEMPLATE, downloadText } from './templates'

interface ImportSectionProps {
  busy: boolean
  run: (action: () => Promise<unknown>, done: string) => Promise<void>
}

interface Preview {
  fileName: string
  content: ParsedContent
  summary: ImportSummary
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Acrescenta matérias, tópicos e cartões de um arquivo CSV ou JSON, mostrando antes o que vai entrar. */
export function ImportSection({ busy, run }: ImportSectionProps) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError(null)
    setPreview(null)
    try {
      const content = parseContentFile(file.name, await file.text())
      const summary = await importContent(content, { dryRun: true })
      setPreview({ fileName: file.name, content, summary })
    } catch (err) {
      setError(err instanceof ImportError ? err.message : 'Não consegui ler esse arquivo.')
    }
  }

  async function confirm() {
    if (!preview) return
    const { content } = preview
    await run(async () => {
      await importContent(content)
      setPreview(null)
    }, 'Conteúdo importado.')
  }

  const s = preview?.summary
  const nothingNew = s && s.newTracks + s.newSubjects + s.newTopics + s.newCards + s.newQuestions === 0

  return (
    <section id="importar" className="rounded-2xl border border-border bg-surface p-4">
      <h2 className="mb-1 font-display text-lg font-semibold">Importar conteúdo</h2>
      <p className="mb-3 text-sm text-muted">
        Traga matérias, tópicos e cartões de uma planilha (CSV) ou de um arquivo JSON. Só acrescenta: o que você já tem
        continua igual, e o que já existir com o mesmo nome não é duplicado.
      </p>

      <div className="flex flex-wrap gap-2">
        <button className={buttonClass('primary')} disabled={busy} onClick={() => fileInput.current?.click()}>
          <FileUp size={16} aria-hidden="true" /> Escolher arquivo
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".csv,.json,.txt,.tsv,text/csv,application/json,text/plain"
          className="hidden"
          onChange={handleFile}
          aria-label="Arquivo para importar"
        />
      </div>

      {error && (
        <p role="alert" className="mt-3 mb-0 rounded-xl border border-border bg-surface-2 px-3 py-2.5 text-sm text-text-2">
          {error}
        </p>
      )}

      {preview && s && (
        <div className="mt-3 flex flex-col gap-3 rounded-xl border border-hero-border bg-hero p-3.5">
          <div>
            <p className="m-0 truncate text-[13px] text-muted">{preview.fileName}</p>
            {nothingNew ? (
              <p className="m-0 mt-1 text-sm text-text-2">Tudo deste arquivo já está no app. Nada novo para importar.</p>
            ) : (
              <ul className="m-0 mt-1.5 flex list-none flex-col gap-1 p-0 text-sm">
                {s.newTracks > 0 && <li>{plural(s.newTracks, 'trilha nova', 'trilhas novas')}</li>}
                {s.newSubjects > 0 && <li>{plural(s.newSubjects, 'matéria nova', 'matérias novas')}</li>}
                {s.existingSubjects > 0 && (
                  <li className="text-text-2">
                    {plural(s.existingSubjects, 'matéria que já existe recebe', 'matérias que já existem recebem')} o que
                    faltar
                  </li>
                )}
                {s.newTopics > 0 && <li>{plural(s.newTopics, 'tópico', 'tópicos')}</li>}
                {s.newCards > 0 && <li>{plural(s.newCards, 'cartão', 'cartões')} (para estudar a partir de hoje)</li>}
                {s.newQuestions > 0 && <li>{plural(s.newQuestions, 'questão', 'questões')}</li>}
                {s.skipped > 0 && (
                  <li className="text-muted">{plural(s.skipped, 'item repetido será pulado', 'itens repetidos serão pulados')}</li>
                )}
              </ul>
            )}
          </div>

          {preview.content.warnings.length > 0 && (
            <details className="text-[13px] text-muted">
              <summary className="cursor-pointer">
                {plural(preview.content.warnings.length, 'aviso', 'avisos')} sobre o arquivo
              </summary>
              <ul className="m-0 mt-1.5 flex flex-col gap-0.5 pl-4">
                {preview.content.warnings.slice(0, 20).map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
                {preview.content.warnings.length > 20 && <li>…e mais {preview.content.warnings.length - 20}.</li>}
              </ul>
            </details>
          )}

          <div className="flex flex-wrap gap-2">
            {!nothingNew && (
              <button className={buttonClass('primary')} disabled={busy} onClick={confirm}>
                Importar
              </button>
            )}
            <button className={buttonClass('secondary')} disabled={busy} onClick={() => setPreview(null)}>
              {nothingNew ? 'Fechar' : 'Cancelar'}
            </button>
          </div>
        </div>
      )}

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-text-2">Como montar o arquivo</summary>
        <div className="mt-2 flex flex-col gap-2 text-muted">
          <p className="m-0">
            <strong className="font-medium text-text-2">CSV</strong> (Excel, Google Planilhas): uma linha por item, com as
            colunas <code className="font-mono text-[13px]">trilha; tipo; materia; topico; frente; verso</code>. Só
            trilha e matéria são obrigatórias; tipo é “faculdade” ou “concurso”. Preencha tópico para criar um tópico e
            frente/verso para criar um cartão.
          </p>
          <p className="m-0">
            <strong className="font-medium text-text-2">JSON</strong>: trilhas com matérias, cada uma com{' '}
            <code className="font-mono text-[13px]">topicos</code> e <code className="font-mono text-[13px]">cartoes</code>;
            dá para definir também cor e meta semanal em horas.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              className={buttonClass('secondary')}
              onClick={() => downloadText('modelo-agenda-estudos.csv', CSV_TEMPLATE, 'text/csv')}
            >
              <FileDown size={16} aria-hidden="true" /> Modelo CSV
            </button>
            <button
              className={buttonClass('secondary')}
              onClick={() => downloadText('modelo-agenda-estudos.json', JSON_TEMPLATE, 'application/json')}
            >
              <FileDown size={16} aria-hidden="true" /> Modelo JSON
            </button>
          </div>
        </div>
      </details>
    </section>
  )
}
