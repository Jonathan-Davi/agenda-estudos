import { addDays, format } from 'date-fns'

/** Dia no formato 'YYYY-MM-DD', no fuso local (é o formato salvo no banco). */
export const toISODate = (date: Date) => format(date, 'yyyy-MM-dd')

/** 'YYYY-MM-DD' de hoje somado a `days` dias. */
export const isoDaysFromToday = (days: number) => toISODate(addDays(new Date(), days))

/** Converte 'YYYY-MM-DD' em Date à meia-noite local (new Date('YYYY-MM-DD') usaria UTC). */
export const parseISODate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}
