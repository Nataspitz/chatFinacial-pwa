import { createContext, useContext, useState, type PropsWithChildren } from 'react'
import type { AssistantChatSessionState, AssistantResponse } from '../../features/chat/assistant'

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  response?: AssistantResponse
  createdAt: string
}

export const buildMessage = (
  role: ChatMessage['role'],
  content: string,
  response?: AssistantResponse
): ChatMessage => ({
  id: crypto.randomUUID(),
  role,
  content,
  response,
  createdAt: new Date().toISOString()
})

function useConversation() {
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    buildMessage(
      'assistant',
      'Posso te ajudar a criar uma transação ou consultar seu caixa. Para lançar vários de uma vez, escreva algo como “Recebi 500 do Airbnb hoje e paguei 80 de limpeza ontem”.'
    )
  ])
  const [session, setSession] = useState<AssistantChatSessionState | null>(null)
  const [draft, setDraft] = useState('')
  const [isSending, setIsSending] = useState(false)
  return { messages, setMessages, session, setSession, draft, setDraft, isSending, setIsSending }
}

const ChatContext = createContext<ReturnType<typeof useConversation> | null>(null)

export function ChatProvider({ children }: PropsWithChildren) {
  const conversation = useConversation()
  return <ChatContext.Provider value={conversation}>{children}</ChatContext.Provider>
}

export function useChatState() {
  const context = useContext(ChatContext)
  if (!context) throw new Error('O chat precisa de um ChatProvider.')
  return context
}
