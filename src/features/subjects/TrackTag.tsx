import type { TrackType } from '@/db/types'

const STYLES: Record<TrackType, { label: string; className: string }> = {
  faculdade: { label: 'Faculdade', className: 'text-faculdade' },
  concurso: { label: 'Concurso', className: 'text-concurso' },
}

/** Etiqueta da trilha: azul para faculdade, laranja para concurso. */
export function TrackTag({ type, children }: { type: TrackType; children?: string }) {
  const s = STYLES[type]
  return (
    <span className={`text-[11px] font-semibold tracking-[0.6px] uppercase ${s.className}`}>{children ?? s.label}</span>
  )
}
