import type { Transaction } from '../../../types/transaction.types'
import { shouldAffectFinancialReports } from '../../../utils/transaction-reports'
import { normalizeText } from '../assistant/core/normalizeText'
import type { TransactionDraft, AssistantTransactionType } from '../assistant/types'
import catalog from './catalog.json'

export type Suggestion = Pick<TransactionDraft, 'type' | 'amount' | 'description' | 'categoryHint' | 'paymentMethod'>

export function transactionMemory(rows: Transaction[]) {
  const valid = rows.filter(shouldAffectFinancialReports)
  const groups = new Map<string, { suggestion: Suggestion; count: number; date: string }>()
  for (const row of valid) {
    if (row.isInstallment || row.isMonthlyCost || !row.description.trim()) continue
    const description = normalizeText(row.description)
    if (/^(entrada|saida|despesa|receita|transacao)$/.test(description)) continue
    const key = JSON.stringify([row.type, description, row.category, row.paymentMethod])
    const previous = groups.get(key)
    const date = row.createdAt || row.date
    const suggestion: Suggestion = {
      type: row.type === 'entrada' ? 'income' : 'expense',
      amount: row.amount, description: row.description, paymentMethod: row.paymentMethod,
      categoryHint: row.category
    }
    if (previous && previous.date >= date) previous.count++
    else groups.set(key, { suggestion, date, count: (previous?.count ?? 0) + 1 })
  }
  const ranked = [...groups.values()].sort((a, b) => b.count - a.count || b.date.localeCompare(a.date))
  return {
    categories: [...new Set(valid.map(row => row.category))].filter(Boolean).sort((a,b) => a.localeCompare(b, 'pt-BR')),
    frequent: ranked.slice(0, 6),
    choices(type: AssistantTransactionType): Array<{ name: string; category: string; paymentMethod?: Suggestion['paymentMethod'] }> {
      const recent = ranked.filter(item => item.suggestion.type === type).slice(0, 4)
        .map(({ suggestion }) => ({ name: suggestion.description, category: suggestion.categoryHint || 'Geral', paymentMethod: suggestion.paymentMethod }))
      const known = new Set(recent.map(item => normalizeText(item.name)))
      return [...recent, ...catalog[type].filter(item => !known.has(normalizeText(item.name)))]
    },
    duplicate(draft: TransactionDraft) {
      return valid.some(row => row.date === draft.date && row.amount === draft.amount
        && row.type === (draft.type === 'income' ? 'entrada' : 'saida')
        && normalizeText(row.description) === normalizeText(draft.description))
    }
  }
}

export type AtlasMemory = ReturnType<typeof transactionMemory>
