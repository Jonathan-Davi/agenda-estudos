import { useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { buttonClass } from '@/components/ui/Button'
import { AppIcon } from '@/components/ui/AppIcon'

const builtAt = format(new Date(__APP_BUILD__.date), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })

/** Mostra de quando é a versão aberta e deixa procurar uma mais nova na hora. */
export function AboutSection() {
  const [checking, setChecking] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  async function handleCheck() {
    setChecking(true)
    setMessage(null)
    try {
      const reg = await navigator.serviceWorker?.getRegistration()
      if (!reg) return setMessage('Não deu para procurar agora. Feche e abra o app para atualizar.')
      await reg.update()
      // O aviso "Nova versão disponível" aparece sozinho quando a versão nova termina de baixar.
      setMessage(
        reg.installing || reg.waiting
          ? 'Versão nova encontrada. Toque em "Atualizar" no aviso que aparece embaixo.'
          : 'Você já está na versão mais recente.',
      )
    } catch {
      setMessage('Sem conexão para procurar atualização.')
    } finally {
      setChecking(false)
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-center gap-3">
        <AppIcon size={44} className="shrink-0" />
        <div className="flex flex-col gap-0.5">
          <h2 className="m-0 font-display text-lg font-semibold">Agenda de Estudos</h2>
          <p className="m-0 text-sm text-muted">
            Versão de {builtAt} <span className="font-mono text-[13px]">({__APP_BUILD__.commit})</span>
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className={buttonClass('secondary')} disabled={checking} onClick={handleCheck}>
          {checking ? 'Procurando…' : 'Procurar atualização'}
        </button>
        {message && (
          <span role="status" className="text-[13px] text-muted">
            {message}
          </span>
        )}
      </div>
    </section>
  )
}
