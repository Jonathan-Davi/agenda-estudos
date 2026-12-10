import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { PageHeader } from '@/components/ui/PageHeader'

export function TodayPage() {
  const today = format(new Date(), "EEEE, d 'de' MMMM", { locale: ptBR })
  return (
    <>
      <PageHeader title="Hoje" subtitle={today.charAt(0).toUpperCase() + today.slice(1)} />
      <p className="text-muted">Em breve: contagens regressivas, progresso do dia e blocos planejados.</p>
    </>
  )
}
