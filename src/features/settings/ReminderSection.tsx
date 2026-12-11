import { useEffect, useState } from 'react'
import { Field, Select, TextInput } from '@/components/ui/Field'
import { buttonClass } from '@/components/ui/Button'
import { useReminderStore } from '@/stores/reminderStore'
import { notificationsSupported, showNotification } from '@/features/reminders/notify'

const LEAD_OPTIONS = [
  { value: 'off', label: 'Não avisar' },
  { value: '0', label: 'Na hora' },
  { value: '5', label: '5 min antes' },
  { value: '10', label: '10 min antes' },
  { value: '15', label: '15 min antes' },
  { value: '30', label: '30 min antes' },
]

type Permission = NotificationPermission | 'unsupported'

const currentPermission = (): Permission => (notificationsSupported() ? Notification.permission : 'unsupported')

export function ReminderSection() {
  const { settings, setSettings } = useReminderStore()
  const [permission, setPermission] = useState<Permission>(currentPermission)
  const [testMessage, setTestMessage] = useState<string | null>(null)

  // A permissão pode mudar nas configurações do navegador enquanto o app está aberto.
  useEffect(() => {
    const update = () => setPermission(currentPermission())
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])

  async function handleToggle() {
    if (settings.enabled) return setSettings({ enabled: false })
    let p = currentPermission()
    if (p === 'default') p = await Notification.requestPermission()
    setPermission(p)
    if (p === 'granted') setSettings({ enabled: true })
  }

  async function handleTest() {
    const ok = await showNotification('Lembrete de teste', 'Assim chegam os avisos dos blocos e o resumo do dia.', {
      tag: 'teste',
    })
    setTestMessage(ok ? 'Notificação enviada.' : 'Não foi possível mostrar a notificação.')
  }

  const on = settings.enabled && permission === 'granted'

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 font-display text-lg font-semibold">Lembretes</h2>
          <p className="m-0 text-sm text-muted">Avisa quando um bloco da agenda vai começar e manda um resumo do dia.</p>
        </div>
        <button
          role="switch"
          aria-checked={on}
          aria-label="Lembretes"
          disabled={permission === 'unsupported' || permission === 'denied'}
          onClick={handleToggle}
          className={`relative mt-1 h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-40 ${on ? 'bg-accent' : 'bg-surface-3'}`}
        >
          <span
            className={`absolute top-1 left-1 size-5 rounded-full bg-text transition-transform ${on ? 'translate-x-5' : ''}`}
          />
        </button>
      </div>

      {permission === 'unsupported' && (
        <p className="m-0 text-[13px] text-muted">
          Este navegador não tem notificações. No iPhone, elas só funcionam com o app instalado na Tela de Início.
        </p>
      )}
      {permission === 'denied' && (
        <p className="m-0 text-[13px] text-[#ff9aa8]">
          As notificações estão bloqueadas para este site. Libere nas configurações do navegador (ícone de cadeado ao lado do
          endereço, ou Ajustes do sistema no celular) e volte aqui.
        </p>
      )}

      {on && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Aviso de bloco">
              {(id) => (
                <Select
                  id={id}
                  value={settings.blockLeadMinutes === null ? 'off' : String(settings.blockLeadMinutes)}
                  onChange={(e) => setSettings({ blockLeadMinutes: e.target.value === 'off' ? null : Number(e.target.value) })}
                >
                  {LEAD_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Resumo do dia" hint="Vazio desliga">
              {(id) => (
                <TextInput
                  id={id}
                  type="time"
                  value={settings.summaryTime ?? ''}
                  onChange={(e) => setSettings({ summaryTime: e.target.value || null })}
                />
              )}
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button className={buttonClass('secondary')} onClick={handleTest}>
              Testar notificação
            </button>
            {testMessage && (
              <span role="status" className="text-[13px] text-muted">
                {testMessage}
              </span>
            )}
          </div>
        </>
      )}

      <p className="m-0 text-[13px] text-muted">
        Como o app não tem servidor, os avisos saem só enquanto ele está aberto ou em segundo plano. Se ele estiver fechado
        (ou o celular em economia de bateria), o resumo do dia chega quando você abrir o app, e os avisos de blocos que já
        começaram há mais de 5 minutos são pulados.
      </p>
    </section>
  )
}
