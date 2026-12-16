import { beforeEach, describe, expect, it } from 'vitest'
import { store } from './store'
import { clearAllData, seedExampleData } from './seed'
import { backupCounts, backupFileName, backupOps, exportBackup, parseBackup, restoreBackup } from './backup'

beforeEach(clearAllData)

describe('backup', () => {
  it('exporta e restaura tudo igual, passando por JSON', async () => {
    await seedExampleData()
    const before = await exportBackup()
    const text = JSON.stringify(before)

    await clearAllData()
    store().write([{ type: 'set', table: 'tracks', value: { id: 'sobra', name: 'Vai sumir', type: 'faculdade', color: '#fff' } }])

    await restoreBackup(parseBackup(text))
    const after = await exportBackup()
    expect(after.tables).toEqual(before.tables)
    expect(await store().get('tracks', 'sobra')).toBeUndefined()
    expect(backupCounts(after).topics).toBe(24)
  })

  it('o backup inclui questões e um backup antigo, sem a chave, restaura com 0', async () => {
    store().write([
      { type: 'set', table: 'questions', value: { id: 'q1', subjectId: 's', kind: 'open', difficulty: 'easy', statement: 'Q', answer: 'A', createdAt: 'x' } },
    ])
    const b = await exportBackup()
    expect(b.tables.questions).toHaveLength(1)
    expect(backupCounts(b).questions).toBe(1)

    const old = parseBackup('{"app":"agenda-estudos","version":1,"exportedAt":"x","tables":{"tracks":[]}}')
    expect(old.tables.questions).toEqual([])
    await restoreBackup(old)
    expect(await store().list('questions')).toHaveLength(0)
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

  it('restaurar substitui o que existe; sem replace, só acrescenta', async () => {
    await seedExampleData()
    const backup = await exportBackup()
    store().write([{ type: 'set', table: 'tracks', value: { id: 'sobra', name: 'Extra', type: 'faculdade', color: '#fff' } }])

    store().write(await backupOps(backup, { replace: false }))
    expect(await store().get('tracks', 'sobra')).toBeDefined()

    store().write(await backupOps(backup, { replace: true }))
    expect(await store().get('tracks', 'sobra')).toBeUndefined()
    expect((await exportBackup()).tables).toEqual(backup.tables)
  })

  it('nome do arquivo usa a data local', () => {
    expect(backupFileName(new Date(2026, 11, 5))).toBe('agenda-estudos-2026-12-05.json')
  })
})
