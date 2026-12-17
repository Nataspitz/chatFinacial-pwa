import { mergeSlots } from '../assistant/context/assistantContext.store'
import { extractSlots } from '../assistant/core/extractSlots'
import { normalizeText } from '../assistant/core/normalizeText'
import type { AssistantChatSessionState } from '../assistant/types'
import type { Command } from './index'

// Keep the period and other filters when the next question changes just one facet.
export function followUp(message: string, session: AssistantChatSessionState | null, now: Date): Command | undefined {
  const previous = session?.lastFilters
  if (!previous?.period || !session?.lastIntent || !['show_summary', 'show_balance', 'list_transactions', 'analyze_transactions'].includes(session.lastIntent)) return
  const text = normalizeText(message)
  const comparePrevious = /^(?:e )?compar(?:a|e|ar) (?:com )?(?:o )?(?:mes|periodo) (?:anterior|passado)$/.test(text)
  if (!comparePrevious && !/^(?:e |agora |so |apenas )/.test(text)) return
  if (/[\n;]|r\$/i.test(message) || /\b(?:item|linha|lancar|criar|adicionar|recebi|paguei|gastei|desfazer|todos|todas|ambos|ambas|tudo)\b/.test(text)) return
  if (!comparePrevious && session.pendingIntent && !message.includes('?') && !/\b(?:previst[oa]s|confirmad[oa]s|pendentes|entradas|saidas|despesas)\b/.test(text)) return
  const next = comparePrevious ? {} : extractSlots(message, 'show_summary', now)
  if (!comparePrevious && !next.type && !next.period && !next.scope && !next.paymentMethod && !next.categoryHint && !next.groupByCategory) return
  const merged = mergeSlots(previous, next)
  if (next.categoryHint) delete merged.exactCategory
  if (comparePrevious && merged.scope === 'compare') merged.scope = 'confirmed'
  const view = comparePrevious || merged.scope === 'compare' ? 'summary' : merged.groupByCategory ? 'categories' :
    session.lastIntent === 'list_transactions' ? 'list' : 'summary'
  return { kind: 'query', view, filters: { ...merged, period: merged.period ?? previous.period, comparePrevious } }
}
