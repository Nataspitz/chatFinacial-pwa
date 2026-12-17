import { suggestNextAction, interpretation, type Interpretation } from './interpretation'
import { runBatch, type BatchCommand } from './ledger'
import { followUp } from './followUp'
import { correctDraft } from './corrections'
import { financeService } from '../../../services/finance.service'
import { executeIntent } from '../assistant/actions/executeAssistantAction'
import { buildSession, readSession } from '../assistant/context/assistantContext.store'
import { handleChatMessage as handleAssistantMessage } from '../assistant'
import { normalizeText } from '../assistant/core/normalizeText'
import { localDateToDateOnly } from '../assistant/date-utils'
import type {
  AssistantEntities, AssistantPeriod, AssistantTransactionType, HandleChatMessageParams,
  HandleChatMessageResult, TransactionDraft
} from '../assistant/types'
import catalog from './catalog.json'
import { transactionMemory, type Suggestion } from './memory'
import { periods, periodLabel } from './periods'

export { transactionMemory, type AtlasMemory } from './memory'
export { periods, periodLabel } from './periods'
export const loadMemory = async () => transactionMemory(await financeService.getTransactions())

export type Query = AssistantEntities & { period: AssistantPeriod }
export type Command =
  | BatchCommand
  | { kind: 'write'; type: AssistantTransactionType; repeat?: Suggestion }
  | { kind: 'query'; view: 'summary' | 'list' | 'categories'; filters: Query }

export function commandLabel(command: Command) {
  if (command.kind === 'batch') return 'Vários lançamentos'
  if (command.kind === 'write') return command.repeat ? 'Repetir lançamento' : command.type === 'income' ? 'Criar entrada' : 'Criar saída'
  const { filters, view } = command
  const title = view === 'categories' ? 'Por categoria' : view === 'list' ? 'Lançamentos' : 'Resumo'
  const type = filters.type === 'income' ? 'Entradas' : filters.type === 'expense' ? 'Saídas' : ''
  const scope = filters.comparePrevious ? 'Comparar períodos' : filters.scope === 'compare' ? 'Confirmado e previsto'
    : filters.scope === 'forecast' ? 'Previsto' : 'Confirmado'
  return [title, type, filters.exactCategory, filters.paymentMethod, filters.description, scope, periodLabel(filters.period)].filter(Boolean).join(' · ')
}

function shortcut(message: string, now: Date): Command | undefined {
  const text = normalizeText(message)
  const { income, expense, forecast, summary } = catalog.shortcuts
  if (message.trim().endsWith('?') && (income.includes(text) || expense.includes(text))) return
  if (income.includes(text)) return { kind: 'write', type: 'income' }
  if (expense.includes(text)) return { kind: 'write', type: 'expense' }
  if (text === 'gastos por categoria' || text === 'analisar gastos por categoria este mes') {
    return { kind: 'query', view: 'categories', filters: { period: periods(now)[0], type: 'expense' } }
  }
  if (summary.includes(text)) return { kind: 'query', view: 'summary', filters: { period: periods(now)[0] } }
  if (forecast.includes(text)) return { kind: 'query', view: 'list', filters: {
    period: periods(now)[0], scope: 'forecast', type: text.includes('pagar') ? 'expense' : 'income'
  } }
}

// Shortcuts can open a review but never authorize a save.
export async function runAtlas(
  params: HandleChatMessageParams, action?: Command, adapter: Interpretation = interpretation
): Promise<HandleChatMessageResult> {
  const { userId, referenceDate = new Date() } = params
  const session = readSession(params.session, userId)
  if (params.message.length > 12000) {
    return { session, response: { type: 'text', message: 'Divida o texto em mensagens de até 12 mil caracteres para eu conseguir revisar cada item.' } }
  }
  const command = action ?? shortcut(params.message, referenceDate) ?? followUp(params.message, session, referenceDate)
  if (!userId) return { session: null, response: { type: 'text', message: 'Entre na sua conta para continuar.' } }
  if (!command || command.kind === 'batch') {
    const batch = await runBatch({ ...params, session, referenceDate }, command)
    if (batch) return batch
    if (command) return { session, response: { type: 'text', message: 'Não encontrei um lote ativo.' } }
  }
  if (!command && session?.draft) {
    const patch = correctDraft(params.message, referenceDate)
    if (patch) {
      const draft = { ...session.draft, ...patch }
      return {
        session: buildSession(userId, { ...session, draft }),
        response: { type: 'transaction_draft', draft, message: 'Atualizei o cartão. Confira antes de confirmar.' }
      }
    }
  }
  if (!command) {
    const local = await handleAssistantMessage({ ...params, session, referenceDate })
    return suggestNextAction(local, params.message, adapter)
  }
  if (command.kind === 'write') {
    if (session?.pendingIntent === 'create_transaction') {
      return { session, response: { type: 'text', message: 'Conclua ou cancele o lançamento em andamento antes de iniciar outro.' } }
    }
    const draft: TransactionDraft = {
      description: '', amount: 0, paymentMethod: 'pix', categoryHint: 'Geral',
      ...command.repeat, type: command.type, date: localDateToDateOnly(referenceDate)
    }
    return {
      response: { type: 'transaction_draft', message: command.repeat ? 'Revise a cópia com a data de hoje.' : 'Escolha uma descrição e informe o valor.', draft },
      session: buildSession(userId, { ...session, pendingIntent: 'create_transaction', pendingAction: 'create_draft',
        pendingSlot: null, missingSlots: [], slots: {}, draft })
    }
  }
  const filters = { ...command.filters, groupByCategory: command.view === 'categories' }
  if (!filters.period.start || !filters.period.end || filters.period.start > filters.period.end) {
    return { session, response: { type: 'text', message: 'Confira as datas do período selecionado.' } }
  }
  const intent = command.view === 'summary' ? 'show_summary' : 'list_transactions'
  const response = await executeIntent(userId, intent, filters)
  return {
    response,
    session: buildSession(userId, {
      ...(session?.pendingIntent === 'create_transaction' ? session : {}),
      lastIntent: intent, lastFilters: filters
    })
  }
}
