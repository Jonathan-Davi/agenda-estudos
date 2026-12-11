import type { ReactNode } from 'react'

interface PageHeaderProps {
  title: string
  subtitle?: string
  action?: ReactNode
}

export function PageHeader({ title, subtitle, action }: PageHeaderProps) {
  return (
    <header className="mb-5 flex items-end justify-between gap-4">
      <div className="flex flex-col gap-0.5">
        {subtitle && <span className="text-[11px] font-medium tracking-[0.08em] text-muted uppercase">{subtitle}</span>}
        <h1 className="m-0 font-display text-[30px] font-semibold tracking-[-0.035em]">{title}</h1>
      </div>
      {action}
    </header>
  )
}
