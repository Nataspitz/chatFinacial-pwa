import type { FormEvent, KeyboardEvent } from 'react'
import { FiGrid, FiSend } from 'react-icons/fi'
import { ButtonLoading } from '../../../components/ui'
import styles from '../Chat.module.css'

interface ChatComposerProps {
  value: string
  isSending: boolean
  expanded?: boolean
  onActions?: () => void
  onResume?: () => void
  onChange: (value: string) => void
  onSubmit: () => void
}

export const ChatComposer = ({
  value,
  isSending,
  onActions,
  onResume,
  expanded,
  onChange,
  onSubmit
}: ChatComposerProps): JSX.Element => {
  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    onSubmit()
  }

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    onSubmit()
  }

  return (
    <form className={styles.composer} onSubmit={handleSubmit}>
      {onActions && <div className={styles.tools}>
        <button type="button" disabled={isSending} aria-expanded={expanded} onClick={onActions}><FiGrid /> Ações</button>
        {onResume && <button type="button" onClick={onResume}>Voltar ao rascunho</button>}
      </div>}
      <textarea
        className={styles.textarea}
        placeholder="Digite aqui..."
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleTextareaKeyDown}
        aria-label="Mensagem para o Atlas"
        rows={Math.min(4, value.split('\n').length)}
      />
      <ButtonLoading type="submit" className={styles.sendButton} loading={isSending} disabled={!value.trim()}>
        <span>Enviar</span>
        <FiSend aria-hidden />
      </ButtonLoading>
    </form>
  )
}
