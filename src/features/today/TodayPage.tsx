import { Link } from 'react-router'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Settings } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'

export function TodayPage() {
  const today = format(new Date(), "EEEE, d 'de' MMMM", { locale: ptBR })
  return (
    <>
      <PageHeader
        title="Hoje"
        subtitle={today.charAt(0).toUpperCase() + today.slice(1)}
        action={
          <Link
            to="/ajustes"
            aria-label="Ajustes"
            className="flex size-11 items-center justify-center rounded-xl bg-surface text-text-2 hover:text-text"
          >
            <Settings size={20} aria-hidden="true" />
          </Link>
        }
      />
      <p className="text-muted">Em breve: contagens regressivas, progresso do dia e blocos planejados.</p>
    </>
  )
}
