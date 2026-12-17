import { buildSession, clearPendingSession } from '../../assistant/context/assistantContext.store'
import { normalizeText } from '../../assistant/core/normalizeText'
import { detectIntent } from '../../assistant/core/detectIntent'
import { handleChatMessage } from '../../assistant/handle-chat-message'
import type { HandleChatMessageParams, HandleChatMessageResult } from '../../assistant/types'
import { parseBatch, parseItem, type BatchItem } from '../batch'
import { batchPrompt, editBatch, maxRows, startBatch, type BatchState, type Edit } from './model'
import { replyToBatch } from './conversation'
import { saveBatch } from './save'

export type BatchCommand = { kind: 'batch'; edit?: Edit }

const confirmation = /^(?:confirmar lote|salvar lote|confirmar mesmo assim)$/
const cancellation = /^(?:cancelar|cancela|cancelar lote|descartar lote|desistir)$/
const queryIntent = new Set(['list_transactions', 'show_balance', 'show_summary', 'analyze_transactions'])
const addition = /^(?:adicion(?:ar|a|e)|inclu(?:ir|a)|acrescent(?:a|ar|e)|mais uma?)\s+/i

export async function runBatch(
  params: HandleChatMessageParams, command?: BatchCommand
): Promise<HandleChatMessageResult | null> {
  const { session, message, userId, referenceDate = new Date(), lockedBefore } = params
  const state = session?.batch
  const text = normalizeText(message)
  const draft = (batch: BatchState): HandleChatMessageResult => ({
    response: {
      type: 'batch_draft', batch,
      message: [batch.notice, batchPrompt(batch, lockedBefore)].filter(Boolean).filter((line, i, all) => all.indexOf(line) === i).join('\n')
    },
    session: buildSession(userId, {
      ...session, draft: null, pendingIntent: 'create_transaction', pendingSlot: null, missingSlots: [],
      slots: {}, batch
    })
  })
  const info = (message: string): HandleChatMessageResult => ({ session, response: { type: 'text', message } })
  const done = (message: string): HandleChatMessageResult => ({
    session: clearPendingSession(session, userId),
    response: { type: 'text', message, quickActions: [{ label: 'Ver resumo do mês', value: 'ver resumo do mês' }] }
  })

  if (state) {
    if (command?.edit) return draft(editBatch(state, command.edit, lockedBefore))
    if (cancellation.test(text) && !message.includes('?')) return done('Lote cancelado. Nenhum item foi enviado agora.')
    if (confirmation.test(text) && !message.includes('?')) {
      const result = await saveBatch(userId, state, referenceDate, lockedBefore, text === 'confirmar mesmo assim')
      return result.saved ? done(result.message) : draft(result.state)
    }
    const fieldChange = /^(?:descricao|categoria|item|linha|corrigir|corrija|troque|mude|remover)\b/.test(text) && !message.includes('?')
    if (queryIntent.has(detectIntent(message)) && !addition.test(text) && !fieldChange && !parseBatch(message, referenceDate).length) {
      const query = await handleChatMessage({ ...params, session: clearPendingSession(session, userId) })
      return { response: query.response, session: buildSession(userId, {
        ...session, lastFilters: query.session?.lastFilters, lastIntent: query.session?.lastIntent
      }) }
    }
    return draft(replyToBatch(state, message, referenceDate, lockedBefore))
  }
  if (command?.edit || confirmation.test(text)) return info('Não há lote ativo nesta conta. Inicie um novo lote.')
  const writing = session?.pendingIntent === 'create_transaction'
  const add = writing && text.match(addition)
  const body = add ? message.trim().slice(add[0].length) : message
  const start = command || /^(?:novo lote|varios lancamentos|criar lote|lancar em lote)$/.test(text)
  const items: BatchItem[] = start ? [] : parseBatch(body, referenceDate)
  if (add && !items.length) items.push(parseItem(body, referenceDate))
  if (!items.length && !start) return null
  if (writing) {
    const prior = session.draft ?? session.slots
    if (session.draft?.confirmEarly) return info('Conclua primeiro o lançamento com confirmação antecipada.')
    if (prior.description || prior.amount || prior.type) items.unshift({ ...prior, raw: '' })
  }
  if (start) while (items.length < 2) items.push({ raw: '' })
  if (items.length > maxRows) return info('Recebi ' + items.length + ' itens. Divida em lotes de até ' + maxRows + ' para revisar.')
  return draft(startBatch(items, lockedBefore))
}
