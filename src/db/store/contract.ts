import { describe, expect, it, vi } from 'vitest'
import type { TimerSettings } from '@/features/timer/timerMachine'
import { REMOVE, type DataStore } from './types'

// Sem imports do Firebase: a mesma suíte roda contra a memória e contra o emulador do Firestore.
export function runStoreContract(
  name: string,
  make: () => Promise<DataStore> | DataStore,
  /** Espera as gravações pendentes chegarem ao servidor (só faz sentido em stores com servidor). */
  settle: () => Promise<void> = async () => {},
  /** Quantos documentos a tabela tem no servidor (na memória, a própria lista). */
  serverCount?: (s: DataStore, table: 'subjects') => Promise<number>,
) {
  const countOnServer = serverCount ?? (async (s: DataStore, t: 'subjects') => (await s.list(t)).length)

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

    it('update de documento inexistente é ignorado e não cria nada', async () => {
      const s = await make()
      s.write([{ type: 'update', table: 'subjects', id: 'fantasma', changes: { x: 1 } }])
      s.write([{ type: 'set', table: 'subjects', value: { id: 'ok' } }])
      await vi.waitFor(async () => expect(await s.get('subjects', 'ok')).toEqual({ id: 'ok' }))
      expect(await s.get('subjects', 'fantasma')).toBeUndefined()
      expect(await s.list('subjects')).toEqual([{ id: 'ok' }])
    })

    it('update de documento cuja gravação o servidor já confirmou aplica', async () => {
      const s = await make()
      s.write([{ type: 'set', table: 'subjects', value: { id: 'a', x: 1 } }])
      await s.get('subjects', 'a')
      await settle()
      s.write([{ type: 'update', table: 'subjects', id: 'a', changes: { x: 2 } }])
      await vi.waitFor(async () => expect(await s.get('subjects', 'a')).toEqual({ id: 'a', x: 2 }))
    })

    it('update no mesmo write de um set anterior aplica', async () => {
      const s = await make()
      s.write([
        { type: 'set', table: 'subjects', value: { id: 'a', x: 1 } },
        { type: 'update', table: 'subjects', id: 'a', changes: { x: 2 } },
      ])
      expect(await s.get('subjects', 'a')).toEqual({ id: 'a', x: 2 })
    })

    it('watch recebe o estado inicial e cada mudança, e para ao cancelar', async () => {
      const s = await make()
      const seen: { id: string }[][] = []
      const stop = s.watch<{ id: string }>('tracks', [], (rows) => seen.push(rows))
      await vi.waitFor(() => expect(seen.at(-1)).toEqual([]))
      s.write([{ type: 'set', table: 'tracks', value: { id: 'a' } }])
      await vi.waitFor(() => expect(seen.at(-1)).toEqual([{ id: 'a' }]))
      stop()
      const n = seen.length
      s.write([{ type: 'set', table: 'tracks', value: { id: 'b' } }])
      await s.get('tracks', 'b') // dá tempo de qualquer notificação indevida chegar
      await new Promise((r) => setTimeout(r, 50))
      expect(seen.length).toBe(n)
    })

    it('watch só é notificado por mudanças da própria tabela', async () => {
      const s = await make()
      let calls = 0
      const stop = s.watch('tracks', [], () => calls++)
      await vi.waitFor(() => expect(calls).toBeGreaterThan(0))
      const n = calls
      s.write([{ type: 'set', table: 'subjects', value: { id: 'a' } }])
      await s.get('subjects', 'a')
      await new Promise((r) => setTimeout(r, 50))
      expect(calls).toBe(n)
      stop()
    })

    it('flush resolve só depois de o servidor ter todos os documentos (mais de um lote)', async () => {
      const s = await make()
      const ops = Array.from({ length: 501 }, (_, i) => ({
        type: 'set' as const,
        table: 'subjects' as const,
        value: { id: `s${i}` },
      }))
      s.write(ops)
      await s.flush()
      expect(await countOnServer(s, 'subjects')).toBe(501)
    })

    it('flush sem gravações pendentes resolve', async () => {
      const s = await make()
      await expect(s.flush()).resolves.toBeUndefined()
    })

    it('write devolve undefined na hora', async () => {
      const s = await make()
      expect(s.write([{ type: 'set', table: 'tracks', value: { id: 'a' } }])).toBeUndefined()
    })

    it('settings: saveSettings substitui o timer inteiro e watchSettings notifica', async () => {
      const s = await make()
      expect(await s.getSettings()).toEqual({})
      const seen: unknown[] = []
      const stop = s.watchSettings((v) => seen.push(v))
      const first: TimerSettings = { focusMinutes: 30, breakMinutes: 6, longBreakMinutes: 20, longBreakEvery: 3 }
      const second: TimerSettings = { focusMinutes: 50, breakMinutes: 10, longBreakMinutes: 30, longBreakEvery: 2 }
      s.saveSettings({ timer: first })
      await vi.waitFor(() => expect(seen.at(-1)).toEqual({ timer: first }))
      s.saveSettings({ timer: second })
      await vi.waitFor(() => expect(seen.at(-1)).toEqual({ timer: second }))
      expect((await s.getSettings()).timer).toEqual(second)
      stop()
    })

    it('settings: chaves não relacionadas sobrevivem a saveSettings({ timer })', async () => {
      const s = await make()
      const timer: TimerSettings = { focusMinutes: 40, breakMinutes: 8, longBreakMinutes: 25, longBreakEvery: 4 }
      s.saveSettings({ other: 'keep' } as never) // chave futura fora do tipo atual
      s.saveSettings({ timer })
      await vi.waitFor(async () => expect((await s.getSettings()).timer).toEqual(timer))
      expect(await s.getSettings()).toEqual({ other: 'keep', timer })
    })
  })
}
