import type { AssistantQuickAction, HandleChatMessageResult } from '../assistant/types'

// The future adapter will call an authenticated server. It has no access to
// the ledger, session, credentials or execution functions through this port.
export type Interpretation =
  | { mode: 'local' }
  | { mode: 'assisted'; suggest: (message: string) => Promise<unknown> }

export const interpretation: Interpretation = { mode: 'local' }

const options: Record<string, AssistantQuickAction> = {
  summary: { label: 'Resumo do mês', value: 'resumo' },
  forecast: { label: 'A receber', value: 'a receber' },
  categories: { label: 'Gastos por categoria', value: 'gastos por categoria' },
  income: { label: 'Criar entrada', value: 'criar entrada' },
  expense: { label: 'Criar saída', value: 'criar saida' },
  batch: { label: 'Vários lançamentos', value: 'varios lancamentos' }
}

// Only an allowlisted suggestion can reach the UI. Never execute returned text.
export async function suggestNextAction(
  local: HandleChatMessageResult, message: string, adapter: Interpretation
): Promise<HandleChatMessageResult> {
  if (adapter.mode === 'local' || local.session?.pendingIntent ||
      local.response.type !== 'text' || !local.response.unresolved) return local
  try {
    const key = await adapter.suggest(message)
    if (typeof key !== 'string' || !Object.hasOwn(options, key)) return local
    return { ...local, response: {
      type: 'text', message: 'É isto que você gostaria de fazer?', quickActions: [options[key]]
    } }
  } catch {
    return local
  }
}
