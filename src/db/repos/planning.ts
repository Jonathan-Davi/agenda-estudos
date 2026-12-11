import { db, newId } from '../schema'
import type { Deadline, ScheduleBlock } from '../types'

export type DeadlineInput = Omit<Deadline, 'id' | 'done'>
export type BlockInput = Omit<ScheduleBlock, 'id'>

export async function createDeadline(input: DeadlineInput) {
  const id = newId()
  await db.deadlines.add({ ...input, id, done: false })
  return id
}

export function updateDeadline(id: string, changes: Partial<Omit<Deadline, 'id'>>) {
  return db.deadlines.update(id, changes)
}

export function deleteDeadline(id: string) {
  return db.deadlines.delete(id)
}

export async function createBlock(input: BlockInput) {
  const id = newId()
  await db.blocks.add({ ...input, id })
  return id
}

export function updateBlock(id: string, changes: Partial<BlockInput>) {
  return db.blocks.update(id, changes)
}

export function deleteBlock(id: string) {
  return db.blocks.delete(id)
}
