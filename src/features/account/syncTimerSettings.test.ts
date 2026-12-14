import { beforeEach, describe, expect, it, vi } from 'vitest'
import { currentStore, setStore } from '@/db/store'
import { DEFAULT_SETTINGS } from '@/features/timer/timerMachine'
import { useTimerStore } from '@/stores/timerStore'
import { syncTimerSettings } from './syncTimerSettings'

beforeEach(() => useTimerStore.setState({ settings: DEFAULT_SETTINGS }))

describe('syncTimerSettings', () => {
  it('aplica o valor remoto sem regravar', () => {
    const stop = syncTimerSettings()
    const save = vi.spyOn(currentStore()!, 'saveSettings')
    currentStore()!.saveSettings({ timer: { ...DEFAULT_SETTINGS, focusMinutes: 42 } })
    expect(useTimerStore.getState().settings.focusMinutes).toBe(42)
    expect(save).toHaveBeenCalledTimes(1) // só a chamada do teste
    stop()
  })

  it('remoto sem timer deixa os tempos locais intactos', () => {
    useTimerStore.setState({ settings: { ...DEFAULT_SETTINGS, focusMinutes: 31 } })
    const stop = syncTimerSettings()
    expect(useTimerStore.getState().settings.focusMinutes).toBe(31)
    stop()
  })

  it('ignora valor remoto inválido', () => {
    const stop = syncTimerSettings()
    currentStore()!.saveSettings({ timer: { ...DEFAULT_SETTINGS, focusMinutes: 0 } })
    expect(useTimerStore.getState().settings).toEqual(DEFAULT_SETTINGS)
    stop()
  })

  it('para de ouvir ao cancelar', () => {
    const stop = syncTimerSettings()
    stop()
    currentStore()!.saveSettings({ timer: { ...DEFAULT_SETTINGS, focusMinutes: 45 } })
    expect(useTimerStore.getState().settings).toEqual(DEFAULT_SETTINGS)
  })

  it('sem usuário não assina nada', () => {
    setStore(null)
    expect(() => syncTimerSettings()()).not.toThrow()
  })
})
