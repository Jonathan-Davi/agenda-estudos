import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './schema'
import { clearAllData, seedExampleData } from './seed'
import { backupCounts, backupFileName, exportBackup, parseBackup, restoreBackup } from './backup'

beforeEach(clearAllData)

describe('backup', () => {
  it('exporta e restaura tudo igual, passando por JSON', async () => {
    await seedExampleData()
    const before = await exportBackup()
    const text = JSON.stringify(before)

    await clearAllData()
    await db.tracks.add({ id: 'sobra', name: 'Vai sumir', type: 'faculdade', color: '#fff' })

    await restoreBackup(parseBackup(text))
    const after = await exportBackup()
    expect(after.tables).toEqual(before.tables)
    expect(await db.tracks.get('sobra')).toBeUndefined()
    expect(backupCounts(after).topics).toBe(24)
  })

  it('recusa arquivos que não são backup', () => {
    expect(() => parseBackup('isto não é json')).toThrow('JSON válido')
    expect(() => parseBackup('{"foo":1}')).toThrow('não é um backup')
    expect(() => parseBackup('{"app":"agenda-estudos","version":2,"tables":{}}')).toThrow('versão mais nova')
    expect(() => parseBackup('{"app":"agenda-estudos","version":1,"tables":{"topics":[{"title":"sem id"}]}}')).toThrow(
      'topics',
    )
  })

  it('aceita tabelas ausentes como vazias', () => {
    const b = parseBackup('{"app":"agenda-estudos","version":1,"exportedAt":"x","tables":{"tracks":[]}}')
    expect(b.tables.reviews).toEqual([])
  })

  it('se a restauração falhar no meio, os dados antigos ficam', async () => {
    await seedExampleData()
    const original = await db.topics.count()
    const bad = parseBackup(
      JSON.stringify({
        app: 'agenda-estudos',
        version: 1,
        exportedAt: '',
        tables: { tracks: [{ id: 'a' }, { id: 'a' }] }, // id repetido: bulkAdd falha
      }),
    )
    await expect(restoreBackup(bad)).rejects.toThrow()
    expect(await db.topics.count()).toBe(original)
  })

  it('nome do arquivo usa a data local', () => {
    expect(backupFileName(new Date(2026, 11, 5))).toBe('agenda-estudos-2026-12-05.json')
  })
})
