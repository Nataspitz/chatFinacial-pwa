import { useAuditPreference } from '../../contexts/AuditContext'
import { getFinancialAuditLockCutoffDate } from '../../services/financial-audit-lock'
import { useCallback, useEffect, useRef, useState } from 'react'
import { PageTemplate } from '../../components/templates/PageTemplate/PageTemplate'
import { useAuth } from '../../contexts/AuthContext'
import { commandLabel, loadMemory, runAtlas, transactionMemory, type Command } from '../../features/chat/brain'
import { buildMessage, useChatState } from './ChatState'
import type { TransactionDraft } from '../../features/chat/assistant'
import { editBatch, type Edit } from '../../features/chat/brain/ledger/model'
import { BatchReview } from './components/BatchReview'
import { AssistantResponseView } from './components/AssistantResponseView'
import { ChatComposer } from './components/ChatComposer'
import { ChatMessageBubble } from './components/ChatMessageBubble'
import { ChatPromptActions } from './components/ChatPromptActions'
import styles from './Chat.module.css'

const formatMessageTime = (value: string): string =>
  new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date(value))

export const Chat = (): JSX.Element => {
  const { user } = useAuth()
  const { enabled } = useAuditPreference()
  const { messages, setMessages, session, setSession, draft, setDraft, isSending, setIsSending } = useChatState()
  const [opened, setOpened] = useState(false)
  const [memory, setMemory] = useState(() => transactionMemory([]))
  const [memoryStatus, setMemoryStatus] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle')
  const request = useRef(0)
  const refresh = useCallback(async () => {
    const id = ++request.current
    setMemoryStatus('loading')
    try {
      const result = await loadMemory()
      if (request.current === id) {
        setMemory(result)
        setMemoryStatus('ready')
      }
    } catch {
      if (request.current === id) setMemoryStatus('failed')
    }
  }, [])
  const lockedBefore = enabled ? getFinancialAuditLockCutoffDate() : undefined
  const hasDraft = Boolean(session?.draft || session?.batch)
  useEffect(() => {
    if (hasDraft) void refresh()
  }, [hasDraft, refresh])
  const latestResponse = messages.at(-1)?.response
  const menu = opened || messages.length === 1
  const editDraft = (value: TransactionDraft) => {
    setSession(prev => prev && ({ ...prev, draft: value, updatedAt: new Date().toISOString() }))
    setMessages(prev => prev.map(item => item.response?.type === 'transaction_draft' && item.response.draft === session?.draft
      ? { ...item, response: { ...item.response, draft: value } } : item))
  }
  const editBatchDraft = (edit: Edit, hold = false) => {
    const before = session?.batch
    if (!before || isSending) return
    const next = editBatch(before, edit, lockedBefore)
    if (hold) next.focus = before.focus
    setSession(prev => prev?.batch === before ? { ...prev, batch: next, updatedAt: new Date().toISOString() } : prev)
    setMessages(prev => prev.map(item => item.response?.type === 'batch_draft' && item.response.batch === before
      ? { ...item, response: { ...item.response, batch: next } } : item))
  }
  const sending = useRef(false)
  const resume = useRef(false)
  const listRef = useRef<HTMLDivElement | null>(null)

  const scrollToMessage = (activeDraft: boolean) => {
    const list = listRef.current
    if (!list) return
    const target = activeDraft ? list.querySelector('[data-active-draft="true"]') : list.lastElementChild
    if (target) list.scrollTop += target.getBoundingClientRect().top - list.getBoundingClientRect().top - 12
  }
  useEffect(() => {
    if (messages.length > 1) scrollToMessage(resume.current)
    resume.current = false
  }, [messages.length, isSending, opened])

  const sendMessage = async (rawMessage: string, displayMessage?: string, command?: Command): Promise<void> => {
    const userInput = rawMessage.trim()
    if (!userInput || isSending || sending.current) return
    sending.current = true

    const visibleMessage = displayMessage?.trim() || userInput
    setMessages((prev) => [...prev, buildMessage('user', visibleMessage)])
    if (!command && !displayMessage) setDraft('')
    setOpened(false)
    setIsSending(true)

    try {
      if (!user?.id) {
        setMessages((prev) => [
          ...prev,
          buildMessage('assistant', 'Você precisa estar autenticado para usar o assistente financeiro.')
        ])
        return
      }

      const result = await runAtlas({
        userId: user.id,
        message: userInput,
        lockedBefore,
        session
      }, command)

      setMessages(prev => {
        const messages = prev.map(item => {
          const oldSingle = item.response?.type === 'transaction_draft' && item.response.draft === session?.draft &&
            (result.response.type === 'transaction_draft' || result.response.type === 'batch_draft')
          const oldBatch = item.response?.type === 'batch_draft' && item.response.batch === session?.batch &&
            (result.response.type === 'batch_draft' || !result.session?.batch)
          if (!oldSingle && !oldBatch) return item
          return { ...item, response: undefined, content: result.session?.batch || result.session?.draft
            ? 'Rascunho atualizado abaixo.' : 'Revisão encerrada.' }
        })
        return [...messages, buildMessage('assistant', result.response.message, result.response)]
      })
      setSession(result.session)
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Erro inesperado.'
      setMessages((prev) => [...prev, buildMessage('assistant', `Não consegui responder agora. Detalhe: ${detail}`)])
    } finally {
      sending.current = false
      setIsSending(false)
    }
  }

  return (
    <PageTemplate className={styles.page}>
      <section className={styles.chatPanel}>
        <div ref={listRef} className={styles.messages} aria-live="polite">
          {messages.map((message, index) => (
            <ChatMessageBubble
              key={message.id}
              welcome={index === 0}
              role={message.role}
              createdAt={message.createdAt}
              label={message.role === 'user' ? 'Você' : 'Atlas'}
              time={formatMessageTime(message.createdAt)}
            >
              {message.response?.type === 'batch_draft' ? (
                <BatchReview
                  batch={message.response.batch}
                  memory={memory}
                  lockedBefore={lockedBefore}
                  active={message.response.batch === session?.batch}
                  busy={isSending}
                  onEdit={editBatchDraft}
                  onSend={(value, label) => void sendMessage(value, label)}
                />
              ) : message.role === 'assistant' && message.response ? (
                <AssistantResponseView
                  response={message.response}
                  memory={memory}
                  onEditDraft={editDraft}
                  disabled={isSending || (message.response.type === 'transaction_draft'
                    ? message.response.draft !== session?.draft : index !== messages.length - 1)}
                  onSendMessage={(value, label) => void sendMessage(value, label)}
                />
              ) : (
                <p className={styles.body}>{message.content}</p>
              )}
            </ChatMessageBubble>
          ))}

          {isSending ? (
            <ChatMessageBubble role="assistant" createdAt={new Date().toISOString()} label="Atlas" time="agora" typing>
              <div className={styles.typing} aria-label="Atlas está digitando">
                <span />
                <span />
                <span />
              </div>
            </ChatMessageBubble>
          ) : null}
          {menu && <ChatPromptActions
            disabled={isSending}
            writing={session?.pendingIntent === 'create_transaction'}
            history={session?.lastFilters ?? null}
            lastWasList={session?.lastIntent === 'list_transactions'}
            memory={memory}
            loading={memoryStatus === 'loading'}
            failed={memoryStatus === 'failed'}
            onLoad={refresh}
            onClose={messages.length > 1 ? () => setOpened(false) : undefined}
            onCommand={command => void sendMessage(commandLabel(command), undefined, command)}
          />}
        </div>

        <ChatComposer
          onActions={messages.length > 1 ? () => setOpened(prev => !prev) : undefined}
          expanded={opened}
          onResume={hasDraft && latestResponse?.type !== 'transaction_draft' && latestResponse?.type !== 'batch_draft' ? () => {
            if (opened) {
              resume.current = true
              setOpened(false)
            } else scrollToMessage(true)
          } : undefined}
          value={draft}
          isSending={isSending}
          onChange={setDraft}
          onSubmit={() => void sendMessage(draft)}
        />
      </section>
    </PageTemplate>
  )
}
