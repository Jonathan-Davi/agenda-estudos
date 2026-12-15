import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { RotateCcw, SendHorizontal, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { PageHeader } from '@/components/ui/PageHeader'
import { PageLoading } from '@/components/ui/PageLoading'
import { TextArea } from '@/components/ui/Field'
import { useSubjects, useTracks } from '@/db/hooks'
import { useWatch } from '@/db/useWatch'
import type { Topic } from '@/db/types'
import { useCurrentUser } from '@/features/account/AuthGate'
import { buildContext } from './context'
import { SUGGESTIONS, fetchReply, updateProposal, userMessage, retryBase } from './chat'
import { loadHistory, saveHistory, type StoredMessage } from './history'
import { ProposalCard } from './ProposalCard'

/** `navigator.onLine`, atualizado pelos eventos online/offline. */
function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  return online
}

const bubble = 'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap break-words'

export function AssistantPage() {
  const { uid } = useCurrentUser()
  const tracks = useTracks()
  const subjects = useSubjects({ includeArchived: false })
  const topics = useWatch<Topic>('topics', [], [])
  const online = useOnline()

  const [messages, setMessages] = useState<StoredMessage[]>(() => loadHistory(uid))
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState(false)
  // Muda a cada "Nova conversa": uma resposta que chega depois não entra na conversa nova.
  const conversation = useRef(0)
  const input = useRef<HTMLTextAreaElement>(null)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => saveHistory(uid, messages), [uid, messages])

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [messages.length, pending])

  // O campo cresce com o texto até o limite do max-h (5 linhas).
  useLayoutEffect(() => {
    const el = input.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [draft])

  function newConversation() {
    if (!window.confirm('Começar uma nova conversa? A conversa atual será apagada.')) return
    conversation.current++
    setMessages([])
    setPending(false)
  }

  const header = (
    <PageHeader
      title="Assistente"
      action={
        <Button variant="ghost" disabled={messages.length === 0} onClick={newConversation}>
          Nova conversa
        </Button>
      }
    />
  )

  if (!tracks || !subjects || !topics) {
    return (
      <>
        {header}
        <PageLoading />
      </>
    )
  }
  const context = buildContext(tracks, subjects, topics)

  async function ask(base: StoredMessage[]) {
    const current = conversation.current
    setMessages(base)
    setPending(true)
    const reply = await fetchReply(base, context)
    if (current !== conversation.current) return
    // Atualização funcional: Criar/Descartar tocados enquanto esperava não se perdem.
    setMessages((prev) => [...prev, reply])
    setPending(false)
  }

  function send(e?: FormEvent) {
    e?.preventDefault()
    const text = draft.trim()
    if (!text || pending || !online) return
    setDraft('')
    void ask([...messages, userMessage(text)])
  }

  function retry() {
    if (pending) return
    const base = retryBase(messages)
    if (base.at(-1)?.role !== 'user') return
    void ask(base)
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      send()
    }
  }

  function chooseSuggestion(text: string) {
    setDraft(text)
    input.current?.focus()
  }

  const last = messages.at(-1)

  return (
    <div className="flex min-h-[calc(100dvh-10rem)] flex-col">
      {header}

      <div role="log" aria-live="polite" className="flex flex-1 flex-col gap-3 pb-4">
        {messages.length === 0 && !pending && (
          <div className="flex flex-col items-start gap-3 rounded-2xl border border-border bg-surface p-5">
            <p className="m-0 text-sm text-text-2">
              Peça em poucas palavras e eu proponho trilhas, matérias, tópicos ou cartões. Nada é criado sem você tocar
              em Criar.
            </p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => chooseSuggestion(s)}
                  className="min-h-11 rounded-full border border-border bg-surface-2 px-3.5 text-left text-sm text-text-2 hover:text-text"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => {
          if (m.role === 'user') {
            return (
              <p key={m.id} className={`${bubble} m-0 self-end bg-accent text-white`}>
                {m.text}
              </p>
            )
          }
          if (m.role === 'error') {
            return (
              <div key={m.id} className="flex flex-col items-start gap-2 self-start">
                <p role="alert" className={`${bubble} m-0 bg-[#3a1d23] text-[#ff9aa8]`}>
                  {m.text}
                </p>
                {m === last && m.retry && !pending && (
                  <Button variant="ghost" onClick={retry} disabled={!online}>
                    <RotateCcw size={16} aria-hidden="true" /> Tentar de novo
                  </Button>
                )}
              </div>
            )
          }
          return (
            <div key={m.id} className="flex w-full flex-col items-start gap-2">
              {m.text && <p className={`${bubble} m-0 bg-surface-2 text-text`}>{m.text}</p>}
              {m.proposals
                .filter((p) => !p.discarded)
                .map((p) => (
                  <div key={p.id} className="w-full max-w-[85%]">
                    <ProposalCard
                      proposal={p}
                      onCreated={(created) => setMessages((prev) => updateProposal(prev, p.id, { created }))}
                      onDiscard={() => setMessages((prev) => updateProposal(prev, p.id, { discarded: true }))}
                      onRetry={m === last && !pending ? retry : undefined}
                      retryDisabled={!online}
                    />
                  </div>
                ))}
            </div>
          )
        })}

        {pending && (
          <p role="status" className={`${bubble} m-0 self-start bg-surface-2 text-muted`}>
            <span className="animate-pulse">pensando…</span>
          </p>
        )}
        <div ref={end} />
      </div>

      <form
        onSubmit={send}
        className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] flex flex-col gap-2 bg-bg pt-2 pb-2 md:bottom-0 md:pb-4"
      >
        {!online && (
          <p role="status" className="m-0 flex items-center gap-2 text-sm text-muted">
            <WifiOff size={16} aria-hidden="true" /> O assistente precisa de internet.
          </p>
        )}
        <div className="flex items-end gap-2">
          <TextArea
            ref={input}
            rows={1}
            maxLength={4000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={!online}
            placeholder="Escreva para o assistente"
            aria-label="Mensagem para o assistente"
            className="max-h-36 resize-none overflow-y-auto"
          />
          <Button
            type="submit"
            variant="primary"
            aria-label="Enviar"
            disabled={!online || pending || !draft.trim()}
            className="shrink-0 px-3"
          >
            <SendHorizontal size={20} aria-hidden="true" />
          </Button>
        </div>
      </form>
    </div>
  )
}
