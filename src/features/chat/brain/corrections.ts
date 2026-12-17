import type { TransactionDraft } from '../assistant/types'
import { parseItem } from './batch'
import { normalizeText } from '../assistant/core/normalizeText'
import { extractDatePeriod } from '../assistant/extractors/date.extractor'
import { extractPaymentMethod } from '../assistant/extractors/paymentMethod.extractor'

// Only whole, unambiguous replies change a card. Questions still go through intent detection.
export function correctDraft(input: string, now: Date): Partial<TransactionDraft> | null {
  if (input.trim().endsWith('?')) return null
  const text = normalizeText(input)
  const amount = text.match(/^(?:valor |trocar para )?(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:[,.](\d{1,2}))?$/)
  if (amount) return { amount: Number(amount[1].replace(/\./g, '') + '.' + (amount[2] || '0')) }
  if (/^(hoje|ontem|amanha|\d{1,2}\/\d{1,2}(?:\/\d{4})?)$/.test(text)) {
    const period = extractDatePeriod(text, now)
    return period ? { date: period.start, confirmEarly: false } : null
  }
  if (/^(pix|dinheiro|(?:cartao de )?credito|(?:cartao de )?debito)$/.test(text)) {
    const paymentMethod = extractPaymentMethod(text)
    if (paymentMethod) return { paymentMethod }
  }
  const field = input.trim().match(/^(descri[cç][aã]o|categoria)\s*[:=]\s*(.+)$/i)
  if (field) return normalizeText(field[1]) === 'categoria' ? { categoryHint: field[2].trim() } : { description: field[2].trim() }
  const followup = text.replace(/^(?:na verdade |corrigindo |corrija |o valor |troque para )/, '')
  const item = parseItem(followup, now)
  if (!item.description && !item.dateError && (item.amount || item.date || item.paymentMethod || item.type)) {
    const patch: Partial<TransactionDraft> = {}
    if (item.amount) patch.amount = item.amount
    if (item.date) { patch.date = item.date; patch.confirmEarly = false }
    if (item.type) patch.type = item.type
    if (item.paymentMethod) patch.paymentMethod = item.paymentMethod
    return patch
  }
  return null
}
