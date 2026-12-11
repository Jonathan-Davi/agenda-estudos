import { db, newId } from '../schema'
import type { Track } from '../types'
import { deleteSubjectsCascade } from './subjects'

export type TrackInput = Omit<Track, 'id'>

export async function createTrack(input: TrackInput) {
  const id = newId()
  await db.tracks.add({ ...input, id })
  return id
}

export function updateTrack(id: string, changes: Partial<TrackInput>) {
  return db.tracks.update(id, changes)
}

/** Apaga a trilha e tudo o que pertence às matérias dela. */
export function deleteTrack(id: string) {
  return db.transaction('rw', db.tables, async () => {
    const subjectIds = await db.subjects.where('trackId').equals(id).primaryKeys()
    await deleteSubjectsCascade(subjectIds)
    await db.tracks.delete(id)
  })
}
