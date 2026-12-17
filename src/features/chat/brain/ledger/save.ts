import { financeService } from '../../../../services/finance.service'
import { transactionSettingsService } from '../../../../services/transaction-settings.service'
import { cashPlanningMovementsService } from '../../../../services/cash-planning-movements.service'
import { validateTransactionBySettings } from '../../../../types/transaction-settings.types'
import type { Transaction } from '../../../../types/transaction.types'
import { resolveTransactionCategory } from '../../../../utils/transaction-categories'
import { shouldAffectFinancialReports } from '../../../../utils/transaction-reports'
import { localDateToDateOnly } from '../../assistant/date-utils'
import { duplicateKey, issue, rowName, type BatchState, type Row } from './model'

type SaveResult = { saved: false; state: BatchState } | { saved: true; message: string }

function buildTransaction(row: Row, now: Date): Transaction {
  // The same date policy used by financeService.normalizeTransactionForCreate.
  const isConfirmed = row.date! <= localDateToDateOnly(now)
  return {
    id: row.id, type: row.type === 'income' ? 'entrada' : 'saida',
    description: row.description!.trim(), category: resolveTransactionCategory(row.categoryHint),
    amount: row.amount!, totalAmount: row.amount!, date: row.date!,
    isConfirmed, confirmedAt: isConfirmed ? now.toISOString() : null,
    paymentMethod: row.paymentMethod ?? 'pix',
    isMonthlyCost: false, monthlyEndDate: null, isInstallment: false,
    installmentGroupId: null, installmentNumber: 1, installmentCount: 1
  }
}

async function afterSave(rows: Transaction[]) {
  const categories = new Map(rows.map(row => [row.type + ':' + row.category, row]))
  const warnings = new Set<string>()
  for (const { category, type } of categories.values()) {
    try { await financeService.saveCategory(category, type) }
    catch { warnings.add('categorias') }
  }
  // Rules for fixed allocations depend on the amounts already reserved in the month.
  for (const row of rows) {
    if (row.type !== 'entrada' || !row.isConfirmed) continue
    try { await cashPlanningMovementsService.applyAutomaticRulesForIncome(row) }
    catch { warnings.add('regras de planejamento') }
  }
  window.dispatchEvent(new Event('financial-data-updated'))
  return [...warnings]
}

export async function saveBatch(
  userId: string, state: BatchState, now: Date, lockedBefore: string | undefined, override: boolean
): Promise<SaveResult> {
  const { items } = state
  const fail = (notice: string, focus = state.focus, duplicateCheck?: string): SaveResult =>
    ({ saved: false, state: { ...state, notice, focus, duplicateCheck } })
  if (!userId || !items.length || state.choice) return fail('Resolva a seleção antes de salvar.')
  for (const [index, item] of items.entries()) {
    const error = issue(item, lockedBefore)
    if (error) return fail(rowName(item, index) + ' · ' + error.question, item.id)
  }
  const rows = items.map(item => buildTransaction(item, now))
  try {
    const [settings, existing] = await Promise.all([
      transactionSettingsService.getSettings(), financeService.getTransactions()
    ])
    for (const [index, row] of rows.entries()) {
      const error = row.paymentMethod === 'credito' && settings.allowCreditWithoutInstallments === false
        ? 'Seu crédito exige parcelas. Use o Relatório ou escolha outra forma de pagamento.'
        : validateTransactionBySettings(row, settings)
      if (error) return fail(rowName(items[index], index) + ' · ' + error, row.id)
    }
    const savedById = new Map(existing.map(row => [row.id, row]))
    const already = rows.filter(row => savedById.has(row.id))
    if (already.length) {
      if (already.length !== rows.length) return fail('Encontrei parte deste lote no Relatório. Confira os registros antes de tentar de novo.')
      const changed = already.some(row => {
        const saved = savedById.get(row.id)!
        return saved.amount !== row.amount || saved.type !== row.type || saved.description !== row.description ||
          saved.category !== row.category || saved.date !== row.date || saved.paymentMethod !== row.paymentMethod
      })
      if (changed) return fail('Encontrei uma versão diferente deste lote já gravada. Revise os lançamentos no Relatório antes de cancelar o rascunho.')
      return { saved: true, message: 'Este lote já aparece no Relatório. Não gravei novamente. Confira as regras no Planejamento.' }
    }
    const known = new Set(existing.filter(shouldAffectFinancialReports).map(row =>
      duplicateKey({ ...row, raw: '', type: row.type === 'entrada' ? 'income' : 'expense' })))
    const duplicates: number[] = []
    items.forEach((item, index) => {
      const key = duplicateKey(item)
      if (known.has(key)) duplicates.push(index + 1)
      known.add(key)
    })
    if (duplicates.length) {
      const signature = JSON.stringify([duplicates, items.map(duplicateKey)])
      if (!override || signature !== state.duplicateCheck) {
        return fail('Possível duplicidade nos itens ' + duplicates.join(', ') +
          '. Confira o valor, o dia e a descrição antes de confirmar mesmo assim.', items[duplicates[0] - 1].id, signature)
      }
    }
  } catch {
    return fail('Não consegui conferir o histórico e as configurações. Nada foi enviado. Tente novamente.')
  }
  try {
    await financeService.saveTransactions(rows, userId)
  } catch {
    return fail('Não consegui confirmar a gravação. Mantive o lote e vou conferir o histórico antes de tentar novamente.')
  }
  const warnings = await afterSave(rows)
  const done = rows.length === 1 ? '1 lançamento salvo.' : rows.length + ' lançamentos salvos.'
  return { saved: true, message: done + (warnings.length ? ' Confira as ' + warnings.join(' e ') + '. Não reenvie o lote.' : '') }
}
