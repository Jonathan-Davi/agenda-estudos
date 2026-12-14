import { useState, type FormEvent } from 'react'
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
} from 'firebase/auth'
import { AppIcon } from '@/components/ui/AppIcon'
import { buttonClass } from '@/components/ui/Button'
import { Field, TextInput } from '@/components/ui/Field'
import { FormError } from '@/components/ui/FormError'
import { auth } from '@/lib/firebase'
import { authErrorMessage } from './authErrors'

type Mode = 'entrar' | 'criar' | 'esqueci'

const SUBMIT_LABEL: Record<Mode, string> = {
  entrar: 'Entrar',
  criar: 'Criar conta',
  esqueci: 'Enviar link',
}

export function LoginPage() {
  const [mode, setMode] = useState<Mode>('entrar')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  function changeMode(next: Mode) {
    setMode(next)
    setError(null)
    setInfo(null)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    setInfo(null)
    try {
      const mail = email.trim()
      if (mode === 'entrar') await signInWithEmailAndPassword(auth, mail, password)
      else if (mode === 'criar') await createUserWithEmailAndPassword(auth, mail, password)
      else {
        await sendPasswordResetEmail(auth, mail)
        setInfo('Enviamos um link para redefinir a senha.')
      }
      // Ao entrar/criar, o AuthGate troca a tela sozinho.
    } catch (err) {
      setError(authErrorMessage((err as { code?: string }).code ?? '', mode))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-8">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <AppIcon size={48} />
          <h1 className="m-0 font-display text-2xl font-semibold">Agenda de Estudos</h1>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Field label="E-mail">
            {(id) => (
              <TextInput
                id={id}
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            )}
          </Field>
          {mode !== 'esqueci' && (
            <Field label="Senha" hint={mode === 'criar' ? 'Pelo menos 6 caracteres.' : undefined}>
              {(id) => (
                <TextInput
                  id={id}
                  type="password"
                  autoComplete={mode === 'criar' ? 'new-password' : 'current-password'}
                  required
                  minLength={mode === 'criar' ? 6 : undefined}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              )}
            </Field>
          )}

          <FormError message={error} />
          {info && (
            <p role="status" className="m-0 text-sm text-text-2">
              {info}
            </p>
          )}

          <button type="submit" className={buttonClass('primary')} disabled={busy}>
            {busy ? 'Aguarde…' : SUBMIT_LABEL[mode]}
          </button>
        </form>

        <div className="mt-4 flex flex-col items-center gap-1 text-sm text-muted">
          {mode === 'entrar' && (
            <>
              <button type="button" className="min-h-11 underline hover:text-text" onClick={() => changeMode('criar')}>
                Criar conta
              </button>
              <button type="button" className="min-h-11 underline hover:text-text" onClick={() => changeMode('esqueci')}>
                Esqueci a senha
              </button>
            </>
          )}
          {mode !== 'entrar' && (
            <button type="button" className="min-h-11 underline hover:text-text" onClick={() => changeMode('entrar')}>
              Voltar para Entrar
            </button>
          )}
        </div>
      </div>
    </main>
  )
}
