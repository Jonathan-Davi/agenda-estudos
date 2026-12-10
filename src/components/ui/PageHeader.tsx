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
        {subtitle && <span className="text-[13px] text-muted">{subtitle}</span>}
        <h1 className="m-0 font-display text-[32px] font-bold tracking-tight">{title}</h1>
      </div>
      {action}
    </header>
  )
}
