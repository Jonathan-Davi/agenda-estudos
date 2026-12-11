import { useState } from 'react'
import { useCollapsedTracks } from './useCollapsedTracks'
import { Link, useNavigate } from 'react-router'
import { ChevronDown, ChevronRight, Pencil, Plus } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { PageLoading } from '@/components/ui/PageLoading'
import { Button, buttonClass } from '@/components/ui/Button'
import { useSubjects, useTopicCounts, useTracks } from '@/db/hooks'
import { daysUntil, percent } from '@/lib/format'
import type { Subject, Track } from '@/db/types'
import { TrackFormDialog } from './TrackFormDialog'
import { SubjectFormDialog } from './SubjectFormDialog'
import { TrackTag } from './TrackTag'

export function SubjectsPage() {
  const navigate = useNavigate()
  const tracks = useTracks()
  const [showArchived, setShowArchived] = useState(false)
  const subjects = useSubjects({ includeArchived: true })
  const counts = useTopicCounts()
  const { isCollapsed, toggle, setAll } = useCollapsedTracks()

  const [trackDialog, setTrackDialog] = useState<{ open: boolean; track?: Track }>({ open: false })
  const [subjectDialog, setSubjectDialog] = useState<{ open: boolean; trackId?: string }>({ open: false })

  if (!tracks || !subjects) return <PageLoading />

  const archivedCount = subjects.filter((s) => s.archived).length
  const visible = subjects.filter((s) => showArchived || !s.archived)
  // Concurso antes de faculdade (ordem alfabética do tipo); dentro do tipo, por nome.
  const sortedTracks = [...tracks].sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name, 'pt-BR'))

  return (
    <>
      <PageHeader
        title="Matérias"
        action={
          <Button onClick={() => setTrackDialog({ open: true })}>
            <Plus size={18} aria-hidden="true" /> Trilha
          </Button>
        }
      />

      {tracks.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-border bg-surface p-5">
          <h2 className="m-0 font-display text-lg font-semibold">Comece por uma trilha</h2>
          <p className="m-0 text-sm text-muted">
            Uma trilha agrupa as matérias de um objetivo, como o semestre da faculdade ou um concurso.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => setTrackDialog({ open: true })}>
              Criar trilha
            </Button>
            <Link to="/ajustes" className={buttonClass('ghost')}>
              Usar dados de exemplo
            </Link>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-7">
          {tracks.length > 1 && (
            <div className="-mt-3 -mb-4 flex justify-end">
              {sortedTracks.every((t) => isCollapsed(t.id)) ? (
                <button className="min-h-11 text-[13px] text-muted hover:text-text" onClick={() => setAll([])}>
                  Expandir todas
                </button>
              ) : (
                <button
                  className="min-h-11 text-[13px] text-muted hover:text-text"
                  onClick={() => setAll(tracks.map((t) => t.id))}
                >
                  Recolher todas
                </button>
              )}
            </div>
          )}
          {sortedTracks.map((track) => (
            <TrackSection
              key={track.id}
              track={track}
              subjects={visible.filter((s) => s.trackId === track.id)}
              counts={counts ?? {}}
              collapsed={isCollapsed(track.id)}
              onToggle={() => toggle(track.id)}
              onEdit={() => setTrackDialog({ open: true, track })}
              onAddSubject={() => setSubjectDialog({ open: true, trackId: track.id })}
            />
          ))}
        </div>
      )}

      {archivedCount > 0 && (
        <button
          className="mt-6 min-h-11 text-sm text-muted underline-offset-4 hover:text-text hover:underline"
          onClick={() => setShowArchived((v) => !v)}
        >
          {showArchived ? 'Esconder arquivadas' : `Mostrar arquivadas (${archivedCount})`}
        </button>
      )}

      <TrackFormDialog
        open={trackDialog.open}
        track={trackDialog.track}
        onClose={() => setTrackDialog({ open: false })}
      />
      <SubjectFormDialog
        open={subjectDialog.open}
        defaultTrackId={subjectDialog.trackId}
        onClose={() => setSubjectDialog({ open: false })}
        onCreated={(id) => navigate(`/materias/${id}`)}
      />
    </>
  )
}

interface TrackSectionProps {
  track: Track
  subjects: Subject[]
  counts: Record<string, { done: number; total: number }>
  collapsed: boolean
  onToggle: () => void
  onEdit: () => void
  onAddSubject: () => void
}

function TrackSection({ track, subjects, counts, collapsed, onToggle, onEdit, onAddSubject }: TrackSectionProps) {
  const days = track.examDate ? daysUntil(track.examDate) : undefined
  const label = track.type === 'concurso' ? 'prova' : 'fim do semestre'
  const listId = `trilha-${track.id}`
  const topicTotals = subjects.reduce(
    (acc, s) => ({ done: acc.done + (counts[s.id]?.done ?? 0), total: acc.total + (counts[s.id]?.total ?? 0) }),
    { done: 0, total: 0 },
  )

  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center gap-1">
        <button
          onClick={onToggle}
          aria-expanded={!collapsed}
          aria-controls={listId}
          className="-ml-2 flex min-w-0 flex-1 items-center gap-2 rounded-xl py-1 pl-2 text-left hover:bg-surface/60"
        >
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <TrackTag type={track.type} />
            <h2 className="m-0 truncate font-display text-lg font-semibold">{track.name}</h2>
            <span className="text-[13px] text-muted">
              {[
                days === undefined
                  ? null
                  : days > 0
                    ? `${days} dias para a ${label}`
                    : days === 0
                      ? `${label} é hoje`
                      : `${label} já passou`,
                collapsed
                  ? `${subjects.length} ${subjects.length === 1 ? 'matéria' : 'matérias'}` +
                    (topicTotals.total ? ` · ${percent(topicTotals.done, topicTotals.total)}% do conteúdo` : '')
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </span>
          <ChevronDown
            size={20}
            aria-hidden="true"
            className={`shrink-0 text-muted transition-transform ${collapsed ? '-rotate-90' : ''}`}
          />
        </button>
        <button
          aria-label={`Editar trilha ${track.name}`}
          onClick={onEdit}
          className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-surface hover:text-text"
        >
          <Pencil size={18} aria-hidden="true" />
        </button>
      </div>

      {!collapsed && (
        <div id={listId} className="flex flex-col gap-2.5">
          {subjects.map((s) => {
            const c = counts[s.id] ?? { done: 0, total: 0 }
            const p = percent(c.done, c.total)
            return (
              <Link
                key={s.id}
                to={`/materias/${s.id}`}
                className={`flex items-center gap-3 rounded-2xl border border-border bg-surface-2 p-3.5 transition-colors hover:bg-surface ${
                  s.archived ? 'opacity-50' : ''
                }`}
              >
                <span className="size-3 shrink-0 rounded-[4px]" style={{ background: s.color }} aria-hidden="true" />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="flex items-center gap-2 text-[15px] font-semibold">
                    <span className="truncate">{s.name}</span>
                    {s.archived && <span className="text-xs font-normal text-muted">arquivada</span>}
                  </span>
                  <div className="flex items-center gap-3">
                    <div
                      className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3"
                      role="progressbar"
                      aria-label={`Progresso de ${s.name}`}
                      aria-valuenow={p}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div className="h-full rounded-full" style={{ width: `${p}%`, background: s.color }} />
                    </div>
                    <span className="shrink-0 text-xs text-muted tabular-nums">
                      {c.total === 0 ? 'sem tópicos' : `${c.done}/${c.total} tópicos`}
                    </span>
                  </div>
                </div>
                <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
              </Link>
            )
          })}

          <button
            onClick={onAddSubject}
            className="flex min-h-11 items-center gap-2 rounded-2xl border border-dashed border-border px-3.5 text-sm text-muted hover:border-muted hover:text-text"
          >
            <Plus size={16} aria-hidden="true" /> Adicionar matéria
          </button>
        </div>
      )}
    </section>
  )
}
