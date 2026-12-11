import { differenceInCalendarDays, format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { parseISODate } from './dates'

/** 45 → "45 min", 60 → "1h", 250 → "4h10". */
export function formatMinutes(minutes: number) {
  const m = Math.round(minutes)
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const rest = m % 60
  return rest === 0 ? `${h}h` : `${h}h${String(rest).padStart(2, '0')}`
}

/** Dias de hoje até a data 'YYYY-MM-DD' (negativo se já passou). */
export const daysUntil = (iso: string) => differenceInCalendarDays(parseISODate(iso), new Date())

/** "hoje", "amanhã", "em 5 dias", "há 2 dias". */
export function formatDaysUntil(iso: string) {
  const d = daysUntil(iso)
  if (d === 0) return 'hoje'
  if (d === 1) return 'amanhã'
  if (d === -1) return 'ontem'
  return d > 0 ? `em ${d} dias` : `há ${-d} dias`
}

/** 'YYYY-MM-DD' → "sex, 12 dez". (No pt-BR do date-fns, o dia curto é 'EEEEEE'; 'EEE' sai por extenso.) */
export const formatShortDate = (iso: string) => format(parseISODate(iso), 'EEEEEE, d MMM', { locale: ptBR })

export const percent = (part: number, total: number) => (total === 0 ? 0 : Math.round((part / total) * 100))
