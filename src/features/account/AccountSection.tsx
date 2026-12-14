import { useState } from 'react'
import { LogOut } from 'lucide-react'
import { buttonClass } from '@/components/ui/Button'
import { useCurrentUser } from './AuthGate'
import { forceSignOut, signOutAndClear } from './session'

export function AccountSection() {
  const user = useCurrentUser()
  const [busy, setBusy] = useState(false)

  async function handleSignOut() {
    setBusy(true)
    try {
      const result = await signOutAndClear()
      if (
        result === 'pending-writes' &&
        window.confirm('Há alterações que ainda não foram para a nuvem e serão perdidas. Sair mesmo assim?')
      ) {
        await forceSignOut()
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-surface p-4">
      <h2 className="mb-1 font-display text-lg font-semibold">Conta</h2>
      <p className="mb-3 break-all text-sm text-muted">{user.email}</p>
      <button className={buttonClass('secondary')} disabled={busy} onClick={handleSignOut}>
        <LogOut size={16} aria-hidden="true" /> Sair
      </button>
    </section>
  )
}
