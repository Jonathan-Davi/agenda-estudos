/**
 * Regras do timer em funções puras: recebem o estado e o instante atual (`now`, em ms) e devolvem o novo estado.
 * O tempo é sempre calculado a partir de timestamps, nunca contando ticks, então continua certo
 * com a aba em segundo plano, o celular bloqueado ou o app fechado e reaberto.
 */

export type TimerMode = 'pomodoro' | 'livre'
export type TimerPhase = 'focus' | 'break'

export interface TimerSettings {
  focusMinutes: number
  breakMinutes: number
  longBreakMinutes: number
  /** Pausa longa a cada N focos completos. */
  longBreakEvery: number
}

export const DEFAULT_SETTINGS: TimerSettings = {
  focusMinutes: 25,
  breakMinutes: 5,
  longBreakMinutes: 15,
  longBreakEvery: 4,
}

export interface TimerState {
  mode: TimerMode
  phase: TimerPhase
  /** Instante (ms) em que a contagem atual começou ou foi retomada. `null` quando pausado ou parado. */
  resumedAt: number | null
  /** Tempo da fase atual acumulado antes de `resumedAt`. */
  accumulatedMs: number
  /** Início (ISO) do foco atual, salvo como `startedAt` da sessão. */
  focusStartedAt: string | null
  /** Focos completos no ciclo, para decidir quando a pausa é longa. */
  completedFocus: number
}

/** Sessão de estudo produzida por uma transição, para o chamador salvar no banco. */
export interface FinishedFocus {
  startedAt: string
  durationMinutes: number
  type: TimerMode
}

export interface Transition {
  state: TimerState
  finished?: FinishedFocus
  /** A fase acabou sozinha (para avisar com som/notificação). */
  phaseEnded?: TimerPhase
}

const MINUTE = 60_000
/** Focos com menos de 1 minuto não viram sessão. */
const MIN_SESSION_MS = MINUTE

export const initialTimerState = (mode: TimerMode = 'pomodoro'): TimerState => ({
  mode,
  phase: 'focus',
  resumedAt: null,
  accumulatedMs: 0,
  focusStartedAt: null,
  completedFocus: 0,
})

export const isRunning = (s: TimerState) => s.resumedAt !== null

/** Nada começou ainda nesta fase: dá para trocar o modo. */
export const isIdle = (s: TimerState) => s.resumedAt === null && s.accumulatedMs === 0

export const elapsedMs = (s: TimerState, now: number) => s.accumulatedMs + (s.resumedAt === null ? 0 : now - s.resumedAt)

/** Duração da fase atual no modo pomodoro. */
export function phaseDurationMs(s: TimerState, settings: TimerSettings) {
  if (s.phase === 'focus') return settings.focusMinutes * MINUTE
  const isLong = s.completedFocus > 0 && s.completedFocus % settings.longBreakEvery === 0
  return (isLong ? settings.longBreakMinutes : settings.breakMinutes) * MINUTE
}

/** Tempo que falta (pomodoro) ou tempo decorrido (livre), em ms, para mostrar no relógio. */
export function displayMs(s: TimerState, now: number, settings: TimerSettings) {
  const elapsed = elapsedMs(s, now)
  return s.mode === 'livre' ? elapsed : Math.max(0, phaseDurationMs(s, settings) - elapsed)
}

export function start(s: TimerState, now: number): TimerState {
  if (isRunning(s)) return s
  return {
    ...s,
    resumedAt: now,
    focusStartedAt: s.phase === 'focus' ? (s.focusStartedAt ?? new Date(now).toISOString()) : s.focusStartedAt,
  }
}

export function pause(s: TimerState, now: number): TimerState {
  if (!isRunning(s)) return s
  return { ...s, accumulatedMs: elapsedMs(s, now), resumedAt: null }
}

export function setMode(s: TimerState, mode: TimerMode): TimerState {
  return isIdle(s) && s.phase === 'focus' ? { ...initialTimerState(mode), completedFocus: s.completedFocus } : s
}

/** Descarta o foco ou a pausa atual sem salvar nada. */
export function reset(s: TimerState): TimerState {
  return { ...initialTimerState(s.mode), completedFocus: s.completedFocus }
}

function focusSession(s: TimerState, focusMs: number): FinishedFocus | undefined {
  if (focusMs < MIN_SESSION_MS || !s.focusStartedAt) return undefined
  return { startedAt: s.focusStartedAt, durationMinutes: Math.round(focusMs / MINUTE), type: s.mode }
}

/** Começa a pausa no instante `at`, já com `overflowMs` decorridos (tempo que passou enquanto ninguém olhava). */
function enterBreak(s: TimerState, at: number, overflowMs: number, settings: TimerSettings): TimerState {
  const next: TimerState = {
    ...s,
    phase: 'break',
    focusStartedAt: null,
    completedFocus: s.completedFocus + 1,
    accumulatedMs: overflowMs,
    resumedAt: at,
  }
  // Se a pausa inteira também já passou (ex.: app fechado por muito tempo), volta para o foco parado.
  if (overflowMs >= phaseDurationMs(next, settings)) return { ...initialTimerState(s.mode), completedFocus: next.completedFocus }
  return next
}

/**
 * Chamado a cada segundo (e quando o app volta ao primeiro plano).
 * No pomodoro, encerra a fase que chegou ao fim: foco vira sessão e começa a pausa; pausa acaba e o foco espera.
 */
export function tick(s: TimerState, now: number, settings: TimerSettings): Transition {
  if (s.mode !== 'pomodoro' || !isRunning(s)) return { state: s }
  const duration = phaseDurationMs(s, settings)
  const elapsed = elapsedMs(s, now)
  if (elapsed < duration) return { state: s }

  if (s.phase === 'focus') {
    return {
      state: enterBreak(s, now, elapsed - duration, settings),
      finished: focusSession(s, duration),
      phaseEnded: 'focus',
    }
  }
  return { state: { ...initialTimerState(s.mode), completedFocus: s.completedFocus }, phaseEnded: 'break' }
}

/** Pomodoro: encerra a fase atual antes da hora. Foco vira sessão (se tiver ao menos 1 min) e começa a pausa. */
export function skip(s: TimerState, now: number, settings: TimerSettings): Transition {
  if (s.phase === 'break') return { state: { ...initialTimerState(s.mode), completedFocus: s.completedFocus } }
  const elapsed = elapsedMs(s, now)
  if (elapsed === 0) return { state: s }
  return { state: enterBreak(s, now, 0, settings), finished: focusSession(s, elapsed) }
}

/** Termina o estudo agora: salva o foco feito até aqui (se tiver ao menos 1 min) e para o timer. */
export function finish(s: TimerState, now: number): Transition {
  const finished = s.phase === 'focus' ? focusSession(s, elapsedMs(s, now)) : undefined
  return { state: { ...initialTimerState(s.mode), completedFocus: s.completedFocus }, finished }
}

/**
 * 1122000 → "18:42"; acima de uma hora, "1:05:09".
 * Contagem regressiva arredonda para cima (mostra 00:01 até o fim); progressiva, para baixo.
 */
export function formatClock(ms: number, countdown: boolean) {
  const total = countdown ? Math.ceil(ms / 1000) : Math.floor(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const sec = total % 60
  const mmss = `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  return h ? `${h}:${mmss}` : mmss
}
