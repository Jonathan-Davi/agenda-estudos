import { newId } from '../schema'
import { store } from '../store'
import type { Track } from '../types'
import { deleteSubjectsCascade } from './subjects'

export type TrackInput = Omit<Track, 'id'>

export async function createTrack(input: TrackInput) {
  const id = newId()
  store().write([{ type: 'set', table: 'tracks', value: { ...input, id } }])
  return id
}

export function updateTrack(id: string, changes: Partial<TrackInput>) {
  store().write([{ type: 'update', table: 'tracks', id, changes }])
}

/** Apaga a trilha e tudo o que pertence às matérias dela. */
export async function deleteTrack(id: string) {
  const subjects = await store().list<{ id: string }>('subjects', [['trackId', '==', id]])
  const ops = await deleteSubjectsCascade(subjects.map((s) => s.id))
  store().write([...ops, { type: 'delete', table: 'tracks', id }])
}
