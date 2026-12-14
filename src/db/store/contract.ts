import { describe, expect, it } from 'vitest'
import { REMOVE, type DataStore } from './types'

// Sem imports do Firebase: a mesma suíte roda contra a memória e contra o emulador do Firestore.
export function runStoreContract(name: string, make: () => Promise<DataStore> | DataStore) {
  describe(`contrato DataStore: ${name}`, () => {
    it('set/get/list devolvem o objeto, sem campos undefined', async () => {
      const s = await make()
      s.write([{ type: 'set', table: 'subjects', value: { id: 'a', x: 1, y: undefined } }])
      expect(await s.get('subjects', 'a')).toEqual({ id: 'a', x: 1 })
      expect(await s.list('subjects')).toEqual([{ id: 'a', x: 1 }])
      expect(await s.get('subjects', 'nope')).toBeUndefined()
    })

    it('update mescla e REMOVE apaga o campo', async () => {
      const s = await make()
      s.write([{ type: 'set', table: 'subjects', value: { id: 'a', x: 1, y: 'z', w: 5 } }])
      s.write([{ type: 'update', table: 'subjects', id: 'a', changes: { x: 2, y: REMOVE } }])
      expect(await s.get('subjects', 'a')).toEqual({ id: 'a', x: 2, w: 5 })
    })

    it('delete remove', async () => {
      const s = await make()
      s.write([{ type: 'set', table: 'topics', value: { id: 'a' } }])
      s.write([{ type: 'delete', table: 'topics', id: 'a' }])
      expect(await s.get('topics', 'a')).toBeUndefined()
      expect(await s.list('topics')).toEqual([])
    })

    it('filtros ==, <=, >=, in combinados', async () => {
      const s = await make()
      const rows = [
        { id: '1', subjectId: 's1', startedAt: '2026-11-30' },
        { id: '2', subjectId: 's1', startedAt: '2026-12-05' },
        { id: '3', subjectId: 's2', startedAt: '2026-12-06' },
        { id: '4', subjectId: 's1', startedAt: '2026-12-20' },
      ]
      s.write(rows.map((value) => ({ type: 'set' as const, table: 'sessions' as const, value })))
      const ids = async (f: Parameters<DataStore['list']>[1]) =>
        (await s.list<{ id: string }>('sessions', f)).map((r) => r.id).sort()
      expect(await ids([['subjectId', '==', 's1'], ['startedAt', '>=', '2026-12-01']])).toEqual(['2', '4'])
      expect(await ids([['startedAt', '<=', '2026-12-05']])).toEqual(['1', '2'])
      expect(await ids([['subjectId', 'in', ['s2', 's1']], ['startedAt', '>=', '2026-12-05'], ['startedAt', '<=', '2026-12-06']])).toEqual(['2', '3'])
    })

    it('watch recebe o estado inicial e cada mudança, e para ao cancelar', async () => {
      const s = await make()
      const seen: { id: string }[][] = []
      const stop = s.watch<{ id: string }>('tracks', [], (rows) => seen.push(rows))
      await new Promise((r) => setTimeout(r, 50))
      expect(seen.at(-1)).toEqual([])
      s.write([{ type: 'set', table: 'tracks', value: { id: 'a' } }])
      await new Promise((r) => setTimeout(r, 50))
      expect(seen.at(-1)).toEqual([{ id: 'a' }])
      stop()
      const n = seen.length
      s.write([{ type: 'set', table: 'tracks', value: { id: 'b' } }])
      await new Promise((r) => setTimeout(r, 50))
      expect(seen.length).toBe(n)
    })

    it('write devolve undefined na hora', async () => {
      const s = await make()
      expect(s.write([{ type: 'set', table: 'tracks', value: { id: 'a' } }])).toBeUndefined()
    })

    it('settings: saveSettings mescla e watchSettings notifica', async () => {
      const s = await make()
      expect(await s.getSettings()).toEqual({})
      const seen: unknown[] = []
      const stop = s.watchSettings((v) => seen.push(v))
      const timer = { focusMin: 30 } as never
      s.saveSettings({ timer })
      await new Promise((r) => setTimeout(r, 50))
      expect((await s.getSettings()).timer).toEqual(timer)
      expect(seen.at(-1)).toEqual({ timer })
      stop()
    })
  })
}
