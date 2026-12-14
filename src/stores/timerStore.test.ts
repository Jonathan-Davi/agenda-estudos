import { beforeEach, describe, expect, it, vi } from 'vitest'
import { currentStore, setStore } from '@/db/store'
import { DEFAULT_SETTINGS } from '@/features/timer/timerMachine'
import { useTimerStore } from './timerStore'

beforeEach(() => {
  useTimerStore.setState({ settings: DEFAULT_SETTINGS })
})

describe('tempos do Pomodoro na conta', () => {
  it('setSettings grava os tempos completos na conta', async () => {
    useTimerStore.getState().setSettings({ focusMinutes: 50 })
    const saved = await currentStore()!.getSettings()
    expect(saved.timer).toEqual({ ...DEFAULT_SETTINGS, focusMinutes: 50 })
    expect(useTimerStore.getState().settings.focusMinutes).toBe(50)
  })

  it('applyRemoteSettings atualiza só o estado local, sem regravar', () => {
    const save = vi.spyOn(currentStore()!, 'saveSettings')
    useTimerStore.getState().applyRemoteSettings({ ...DEFAULT_SETTINGS, focusMinutes: 40 })
    expect(useTimerStore.getState().settings.focusMinutes).toBe(40)
    expect(save).not.toHaveBeenCalled()
  })

  it('sem usuário, setSettings só muda o local e não falha', () => {
    setStore(null)
    expect(() => useTimerStore.getState().setSettings({ focusMinutes: 33 })).not.toThrow()
    expect(useTimerStore.getState().settings.focusMinutes).toBe(33)
  })

  it('clearForSignOut devolve os tempos ao padrão', () => {
    useTimerStore.getState().applyRemoteSettings({ ...DEFAULT_SETTINGS, focusMinutes: 40 })
    useTimerStore.getState().clearForSignOut()
    expect(useTimerStore.getState().settings).toEqual(DEFAULT_SETTINGS)
  })
})
