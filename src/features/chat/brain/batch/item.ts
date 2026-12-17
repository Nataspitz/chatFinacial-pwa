import type { AssistantPaymentMethod, AssistantTransactionType, TransactionDraft } from '../../assistant/types'
import { removeDiacritics } from '../../assistant/core/normalizeText'
import { addDays, localDateToDateOnly } from '../../assistant/date-utils'
import { extractDatePeriod, parseBrDate } from '../../assistant/extractors/date.extractor'
import { toCategoryHint } from '../../assistant/extractors/category.extractor'
import { categoryVocabulary } from '../../assistant/vocabulary/categories.vocabulary'
import { monthIndexByName } from '../../assistant/vocabulary/dates.vocabulary'
import catalog from '../catalog.json'
import { prices } from './money'

export type BatchItem = Partial<TransactionDraft> & { raw: string; dateError?: string }

export const fold = (value: string) => removeDiacritics(value.toLowerCase())
export const compact = (input: string) => input.normalize('NFC').trim().replace(/\s+/g, ' ')

const months = Object.keys(monthIndexByName).join('|')
const dates = new RegExp(
  String.raw`\b(?:anteontem|ontem|hoje|depois de amanha|amanha|(?:dia )?(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{1,2} de (?:${months})(?: de \d{4})?)|dia \d{1,2})\b`, 'g'
)
const types = /\b(?:recebi|recebemos|receber|receberei|recebeu|recebid[oa]s?|recebimentos?|receitas?|entradas?|entrou|entraram|ganhei|vendi|caiu|cairam|a receber|gastei|gastamos|gastos?|paguei|pagamos|pagarei|pagar|pagou|pag[oa]s?|pagamentos?|despesas?|saidas?|saiu|sairam|comprei|desembolsei|a pagar)\b/g
const income = /^(?:receb|receit|entr|ganhei|vendi|cai|a receber)/
const methods = /\b(?:pix|dinheiro|em especie|(?:cartao (?:de )?)?(?:debito|credito))\b/g
const commands = /\b(?:eu|quero|preciso|fiz|vou|(?:ainda )?tenho que|por favor|pra mim|para mim|registrar|registre|registra|anota|anote|anotar|adicionar|adiciona|adicione|inclua|incluir|lance|lanca|lancar|criar|crie|cria|cadastrar|cadastre|cadastra|no valor de|lote|lancamentos?|transacoes|transacao|todos|todas|ambos|ambas|tudo|descricao|valor|data)\b/g
const counts = /\b(?:um|uma|dois|duas|tres|quatro|cinco|\d+) (?=(?:entradas|saidas|lancamentos|transacoes|despesas|receitas|gastos)\b)/g
const spaces = (token: string) => ' '.repeat(token.length)

// In “paguei a limpeza mas esqueci quanto foi”, the amount is missing.
// Remove only explicit uncertainty phrases, preserving offsets and the original row.
const unknownDetail = /\b(?:(?:mas |so que |e )?(?:eu )?(?:esqueci|nao lembro|nao sei|faltou)(?: de (?:colocar|informar|dizer|anotar))? (?:quanto(?: foi| custou| paguei| recebi)?|(?:o |a |do |da )?(?:valor|data|descricao))|sem (?:valor|data|descricao)(?: informad[oa])?)\b/g
export const maskMissing = (text: string) => text.replace(unknownDetail, spaces)

function readDate(token: string, now: Date): string | undefined {
  if (token === 'anteontem' || token === 'depois de amanha') {
    return localDateToDateOnly(addDays(now, token === 'anteontem' ? -2 : 2))
  }
  const date = token.replace(/^dia /, '').replace(/^(\d{4})-(\d\d?)-(\d\d?)$/, '$3/$2/$1')
  if (date.includes('/')) {
    const parsed = parseBrDate(date.replace(/^(\d+\/\d+)\/(\d\d)$/, '$1/20$2'), now)
    return parsed ? localDateToDateOnly(parsed) : undefined
  }
  const result = extractDatePeriod(token, now)
  return result?.start === result?.end ? result?.start : undefined
}

export function priceSpans(text: string) {
  return prices(text.replace(dates, spaces).replace(counts, spaces))
}

const descriptionOf = (value: string) => {
  const fillers = /^(?:de|da|do|das|dos|pra|para|na|no|nos|nas|a|o|as|os|por|pelo|pela|via|com|em|e|ou|mais|tambem|um|uma|uns|umas|foi|era|nova|novo|reais|real)$/
  const parts = compact(value.replace(/[,;:|=]+/g, ' ')).split(' ')
  const ignored = (part: string) => fillers.test(fold(part)) || /^[+.\-–•]+$/.test(part)
  const start = parts.findIndex(part => !ignored(part))
  if (start === -1) return ''
  let end = parts.length
  while (end > start && ignored(parts[end - 1])) end--
  return parts.slice(start, end).join(' ').replace(/[.!]+$/, '')
}

export function parseItem(input: string, now: Date): BatchItem {
  const raw = compact(input)
  const item: BatchItem = { raw }
  // All removals preserve string offsets and therefore the original accents and case.
  let remaining = maskMissing(fold(raw))
  const remove = (start: number, length: number) => {
    remaining = remaining.slice(0, start) + ' '.repeat(length) + remaining.slice(start + length)
  }
  const original = () => remaining.replace(/\S+/g, (part, index) => raw.slice(index, index + part.length))

  const dateTokens = remaining.match(dates) ?? []
  if (dateTokens.length === 1) {
    const date = readDate(dateTokens[0], now)
    if (date) item.date = date
    else item.dateError = 'Data inválida (' + dateTokens[0] + '). Informe uma data válida.'
  } else if (dateTokens.length > 1) {
    item.dateError = 'Há mais de uma data. Informe uma única data para este lançamento.'
  }
  remaining = remaining.replace(dates, spaces).replace(counts, spaces)

  const foundTypes = new Set<AssistantTransactionType>()
  const foundMethods = new Set<AssistantPaymentMethod>()
  if (/^[+-] *(?:r\$|\d)/.test(remaining)) foundTypes.add(remaining.startsWith('+') ? 'income' : 'expense')
  remaining = remaining.replace(types, word => {
    foundTypes.add(income.test(word) ? 'income' : 'expense')
    return spaces(word)
  }).replace(methods, word => {
    foundMethods.add(word === 'pix' ? 'pix' : word.endsWith('credito') ? 'credito' : word.endsWith('debito') ? 'debito' : 'dinheiro')
    return spaces(word)
  })
  if (foundTypes.size === 1) item.type = [...foundTypes][0]
  if (foundMethods.size === 1) item.paymentMethod = [...foundMethods][0]

  const article = /^(?:um|uma)$/.test(remaining.trim()) && remaining.trim() !== fold(raw)
  const amounts = article ? [] : prices(remaining)
  if (amounts.length === 1 && amounts[0].amount > 0 && Number.isFinite(amounts[0].amount)) item.amount = amounts[0].amount
  for (const amount of amounts) remove(amount.start, amount.length)
  remaining = remaining.replace(/\b(?:uma? )?(?:graninha|grana|dinheirinho|quantia)\b/g, spaces).replace(commands, spaces)
  const category = /\bcategoria\b/.exec(remaining)
  if (category) {
    const name = descriptionOf(original().slice(category.index + category[0].length))
    if (name) item.categoryHint = name
    remove(category.index, remaining.length - category.index)
  }
  const description = descriptionOf(original())
  if (description && !/^(?:sem|nao sei|esqueci|faltou|a definir|pendente)$/.test(fold(description))) {
    item.description = description
    const text = ' ' + fold(description) + ' '
    const known = [...catalog.income, ...catalog.expense].find(choice => text.trim() === fold(choice.name))
    const match = categoryVocabulary.find(category => category.aliases.some(alias => text.includes(' ' + alias + ' ')))
    const inferred = known?.category ?? toCategoryHint(match?.name ?? null)
    if (inferred && !item.categoryHint) item.categoryHint = inferred
  }
  return item
}
