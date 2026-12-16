import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { format, startOfWeek } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronLeft, Pencil, Plus } from 'lucide-react'
import { Segmented } from '@/components/ui/Segmented'
import { PageLoading } from '@/components/ui/PageLoading'
import { buttonClass } from '@/components/ui/Button'
import { useQuestionLogs, useQuestions, useSubject, useSubjectSessions, useTopics, useTrack } from '@/db/hooks'
import { formatMinutes, percent } from '@/lib/format'
import type { StudySession } from '@/db/types'
import { QuestionsPanel } from '@/features/questions/QuestionsPanel'
import { BatteryDialog } from '@/features/questions/BatteryDialog'
import { QuestionLogDialog } from '@/features/questions/QuestionLogDialog'
import { FlashcardsPanel } from '@/features/flashcards/FlashcardsPanel'
import { SubjectFormDialog } from './SubjectFormDialog'
import { TopicList } from './TopicList'
import { TrackTag } from './TrackTag'

type Tab = 'topics' | 'questions' | 'cards' | 'sessions'

export function SubjectDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const subject = useSubject(id)
  const track = useTrack(subject?.trackId)
  const topics = useTopics(id)
  const logs = useQuestionLogs(id)
  const bank = useQuestions(id)
  const sessions = useSubjectSessions(id)
  // ?aba=cartoes abre direto na aba de cartões (ao voltar do estudo).
  const [params] = useSearchParams()
  const aba = params.get('aba')
  const [tab, setTab] = useState<Tab>(aba === 'cartoes' ? 'cards' : aba === 'questoes' ? 'questions' : 'topics')
  const [editing, setEditing] = useState(false)
  const [loggingQuestions, setLoggingQuestions] = useState(false)
  // Diálogo de montar a bateria de questões.
  const [solving, setSolving] = useState(false)

  if (subject === undefined) return <PageLoading />
  if (subject === null) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-muted">Matéria não encontrada.</p>
        <Link to="/materias" className={buttonClass('secondary')}>
          Voltar para Matérias
        </Link>
      </div>
    )
  }

  const done = topics?.filter((t) => t.status === 'done').length ?? 0
  const total = topics?.length ?? 0
  const questions = (logs ?? []).reduce((acc, l) => ({ total: acc.total + l.total, correct: acc.correct + l.correct }), {
    total: 0,
    correct: 0,
  })
  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 }).toISOString()
  const weekMinutes = (sessions ?? []).filter((s) => s.startedAt >= weekStart).reduce((sum, s) => sum + s.durationMinutes, 0)

  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <Link to="/materias" aria-label="Voltar para Matérias" className={buttonClass('secondary', 'w-11 px-0')}>
          <ChevronLeft size={18} aria-hidden="true" />
        </Link>
        <div className="flex gap-2">
          <button onClick={() => setLoggingQuestions(true)} className={buttonClass('secondary')}>
            <Plus size={16} aria-hidden="true" /> Questões
          </button>
          <button onClick={() => setEditing(true)} aria-label="Editar matéria" className={buttonClass('secondary', 'w-11 px-0')}>
            <Pencil size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-col gap-1.5">
        {track && <TrackTag type={track.type}>{track.name}</TrackTag>}
        <h1 className="m-0 flex items-center gap-2.5 font-display text-2xl font-bold tracking-tight">
          <span className="size-3 shrink-0 rounded-[4px]" style={{ background: subject.color }} aria-hidden="true" />
          {subject.name}
          {subject.archived && <span className="font-sans text-sm font-normal text-muted">arquivada</span>}
        </h1>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-2">
        <Stat label={track?.type === 'concurso' ? 'Edital' : 'Conteúdo'} value={`${percent(done, total)}%`} detail={`${done}/${total} tópicos`} />
        <Stat
          label="Acertos"
          value={questions.total ? `${percent(questions.correct, questions.total)}%` : '–'}
          detail={`${questions.total} questões`}
          valueClass={questions.total ? 'text-success' : ''}
        />
        <Stat
          label="Semana"
          value={formatMinutes(weekMinutes)}
          detail={subject.weeklyGoalMinutes ? `meta de ${formatMinutes(subject.weeklyGoalMinutes)}` : 'sem meta'}
        />
      </div>

      <div className="mb-4">
        <Segmented
          label="Seção"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'topics', label: 'Tópicos' },
            { value: 'questions', label: 'Questões' },
            { value: 'cards', label: 'Cartões' },
            { value: 'sessions', label: 'Sessões' },
          ]}
        />
      </div>

      {tab === 'topics' && topics && <TopicList subjectId={subject.id} color={subject.color} topics={topics} />}
      {tab === 'questions' && (
        <QuestionsPanel
          logs={logs ?? []}
          topics={topics ?? []}
          questions={bank ?? []}
          subjectId={subject.id}
          onRegister={() => setLoggingQuestions(true)}
          onSolve={() => setSolving(true)}
        />
      )}
      {tab === 'cards' && <FlashcardsPanel subjectId={subject.id} topics={topics ?? []} />}
      {tab === 'sessions' && <SessionHistory sessions={sessions ?? []} />}

      <SubjectFormDialog
        open={editing}
        subject={subject}
        onClose={() => setEditing(false)}
        onDeleted={() => navigate('/materias', { replace: true })}
      />
      <BatteryDialog open={solving} subjectId={subject.id} topics={topics ?? []} questions={bank ?? []} onClose={() => setSolving(false)} />
      <QuestionLogDialog open={loggingQuestions} subjectId={subject.id} onClose={() => setLoggingQuestions(false)} />
    </>
  )
}

function Stat({ label, value, detail, valueClass = '' }: { label: string; value: string; detail: string; valueClass?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl border border-border bg-surface p-3">
      <span className="text-xs text-muted">{label}</span>
      <span className={`font-display text-[22px] leading-tight font-semibold ${valueClass}`}>{value}</span>
      <span className="truncate text-[11px] text-muted">{detail}</span>
    </div>
  )
}

function SessionHistory({ sessions }: { sessions: StudySession[] }) {
  if (sessions.length === 0) return <Empty text="Nenhuma sessão ainda. Use o Timer para registrar seu tempo de estudo." />
  return (
    <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
      {sessions.map((s) => (
        <li key={s.id} className="flex items-center gap-3 rounded-xl border border-border bg-surface-2 px-3.5 py-3 text-sm">
          <span className="flex-1 text-text-2">{format(new Date(s.startedAt), "EEEEEE, d MMM 'às' HH:mm", { locale: ptBR })}</span>
          <span className="text-xs text-muted">{s.type === 'pomodoro' ? 'Pomodoro' : 'Livre'}</span>
          <span className="w-14 text-right font-semibold tabular-nums">{formatMinutes(s.durationMinutes)}</span>
        </li>
      ))}
    </ul>
  )
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-xl border border-border bg-surface-2 p-4 text-sm text-muted">{text}</p>
}
