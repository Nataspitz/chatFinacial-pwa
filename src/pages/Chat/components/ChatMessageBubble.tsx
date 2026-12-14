import type { ReactNode } from 'react'
import { Atlas } from '../../../components/Atlas/Atlas'
import { useAtlasArrival } from '../../../components/Atlas/useAtlasArrival'
import { cx } from '../../../components/ui/utils'
import styles from '../Chat.module.css'

interface ChatMessageBubbleProps {
  role: 'user' | 'assistant'
  createdAt: string
  label: string
  time: string
  children: ReactNode
  footer?: ReactNode
  typing?: boolean
  welcome?: boolean
}

const WelcomeAvatar = () => {
  const { portrait } = useAtlasArrival<HTMLSpanElement>('chat')
  return <span ref={portrait} className={styles.welcomeAvatar}><Atlas /></span>
}

export const ChatMessageBubble = ({
  role,
  createdAt,
  label,
  time,
  children,
  footer,
  typing,
  welcome
}: ChatMessageBubbleProps): JSX.Element => (
  <article className={cx(styles.message, role === 'user' ? styles.userMessage : styles.assistantMessage)}>
    <div className={styles.metaRow}>
      <span className={styles.role}>
        {role === 'assistant' && (
          <span className={styles.avatar}>
            {typing ? (
              <picture>
                <source media="(prefers-reduced-motion: reduce)" srcSet="/audit-dog.png" />
                <img src="/audit-dog.gif" width="32" height="32" alt="" />
              </picture>
            ) : welcome ? <WelcomeAvatar /> : <Atlas />}
          </span>
        )}
        {label}
      </span>
      <time className={styles.time} dateTime={createdAt}>
        {time}
      </time>
    </div>

    <div className={cx(styles.bubble, role === 'user' ? styles.user : styles.assistant)}>{children}</div>
    {footer}
  </article>
)
