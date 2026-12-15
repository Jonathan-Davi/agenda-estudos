import { addWeeks } from 'date-fns'
import { parseISODate, toISODate } from '@/lib/dates'
import { newId } from '../ids'
import { store } from '../store'
import type { Deadline, ScheduleBlock } from '../types'

export type DeadlineInput = Omit<Deadline, 'id' | 'done'>
export type BlockInput = Omit<ScheduleBlock, 'id'>

export async function createDeadline(input: DeadlineInput) {
  const id = newId()
  store().write([{ type: 'set', table: 'deadlines', value: { ...input, title: input.title.trim(), id, done: false } }])
  return id
}

export function updateDeadline(id: string, changes: Partial<Omit<Deadline, 'id'>>) {
  store().write([{ type: 'update', table: 'deadlines', id, changes }])
}

export function deleteDeadline(id: string) {
  store().write([{ type: 'delete', table: 'deadlines', id }])
}

function assertValidTimes({ start, end }: { start: string; end: string }) {
  // 'HH:mm' com zero à esquerda compara certo como texto.
  if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) throw new Error('Horário inválido.')
  if (end <= start) throw new Error('O fim precisa ser depois do início.')
}

/**
 * Cria o bloco no dia escolhido e, se `repeatWeeks` > 0, cópias no mesmo dia da semana nas semanas seguintes.
 * Cada cópia é independente: dá para editar ou apagar uma sem mexer nas outras.
 */
export async function createBlock(input: BlockInput, repeatWeeks = 0) {
  assertValidTimes(input)
  const first = parseISODate(input.date)
  const blocks: ScheduleBlock[] = Array.from({ length: repeatWeeks + 1 }, (_, i) => ({
    ...input,
    id: newId(),
    date: toISODate(addWeeks(first, i)),
  }))
  store().write(blocks.map((b) => ({ type: 'set' as const, table: 'blocks' as const, value: { ...b } })))
  return blocks.map((b) => b.id)
}

export async function updateBlock(id: string, changes: Partial<BlockInput>) {
  const current = await store().get<ScheduleBlock>('blocks', id)
  if (!current) return
  assertValidTimes({ ...current, ...changes })
  store().write([{ type: 'update', table: 'blocks', id, changes }])
}

export function deleteBlock(id: string) {
  store().write([{ type: 'delete', table: 'blocks', id }])
}

/** Minutos entre 'HH:mm' e 'HH:mm'. */
export function blockMinutes({ start, end }: { start: string; end: string }) {
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
  return toMin(end) - toMin(start)
}

/** Blocos da lista que se sobrepõem ao horário dado (ignorando o próprio bloco, ao editar). */
export function overlapping(blocks: ScheduleBlock[], slot: { start: string; end: string }, ignoreId?: string) {
  return blocks.filter((b) => b.id !== ignoreId && b.start < slot.end && slot.start < b.end)
}

/**
 * Grava de uma vez os blocos aceitos na prévia do gerador da semana. Só cria blocos novos; os que já existem
 * ficam como estão. Devolve os ids criados.
 */
export function applyProposedBlocks(blocks: BlockInput[]): string[] {
  if (blocks.length === 0) return []
  const created: ScheduleBlock[] = blocks.map((b) => ({ ...b, id: newId() }))
  store().write(created.map((b) => ({ type: 'set' as const, table: 'blocks' as const, value: { ...b } })))
  return created.map((b) => b.id)
}
