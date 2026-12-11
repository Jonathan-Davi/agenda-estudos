import { differenceInCalendarDays } from 'date-fns'
import { parseISODate } from '@/lib/dates'

/** "de novo", "amanhã", "4 dias", "2 meses", "1 ano": quando o cartão volta. */
export function formatInterval(days: number) {
  if (days <= 0) return 'de novo'
  if (days === 1) return 'amanhã'
  if (days < 30) return `${days} dias`
  if (days < 365) {
    const months = Math.round(days / 30)
    return months === 1 ? '1 mês' : `${months} meses`
  }
  return '1 ano'
}

/** Rótulo da próxima vez de um cartão na lista: "Para hoje", "Amanhã", "Em 5 dias". */
export function dueLabel(dueDate: string, today = new Date()) {
  const days = differenceInCalendarDays(parseISODate(dueDate), today)
  if (days <= 0) return 'Para hoje'
  if (days === 1) return 'Amanhã'
  return `Em ${days} dias`
}
