import { isFinancialPeriodLocked } from '../../../../services/financial-audit-lock'
import { normalizeText } from '../../assistant/core/normalizeText'
import { localDateToDateOnly } from '../../assistant/date-utils'
import type { TransactionDraft } from '../../assistant/types'
import type { BatchItem } from '../batch'

export type Row = BatchItem & { id: string }
export type Patch = Partial<Pick<TransactionDraft, 'amount' | 'description' | 'type' | 'categoryHint' | 'date' | 'paymentMethod'>>
export interface BatchState {
  items: Row[]
  focus: string
  history: Row[][]
  lastField?: string
  choice?: { ids: string[]; patch?: Patch; remove?: boolean }
  duplicateCheck?: string
  notice?: string
}

export type Edit =
  | { op: 'add'; items: BatchItem[]; fillEmpty?: boolean }
  | { op: 'remove'; id: string }
  | { op: 'focus'; id: string }
  | { op: 'update'; ids: string[]; patch: Patch; typing?: boolean }
  | { op: 'undo' }
  | { op: 'choose'; id: string }

export const maxRows = 50
export const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const displayDate = (value: string) => value.split('-').reverse().join('/')
export const dayKey = (value: string) => {
  const parsed = new Date(value + 'T12:00:00')
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(parsed.getTime()) && localDateToDateOnly(parsed) === value
}
export const rowName = (item: Row, index: number) =>
  'Item ' + (index + 1) + (item.description?.trim() ? ' (' + item.description.trim() + ')' : '')

export function issue(item: Row, lockedBefore?: string) {
  if (item.type !== 'income' && item.type !== 'expense') return { field: 'type', question: 'É uma entrada ou uma saída?' }
  if (!item.amount || item.amount <= 0 || !Number.isSafeInteger(Math.round(item.amount * 100))
      || Math.abs(item.amount * 100 - Math.round(item.amount * 100)) > 0.000001) {
    return { field: 'amount', question: 'Qual é o valor? Use até duas casas decimais.' }
  }
  if (!item.description?.trim()) return { field: 'description', question: 'Qual é a descrição?' }
  if (item.dateError || !item.date || !dayKey(item.date)) {
    return { field: 'date', question: (item.dateError ? item.dateError + ' ' : '') + 'Qual é a data?' }
  }
  if ((lockedBefore && item.date < lockedBefore) || isFinancialPeriodLocked(item.date)) {
    return { field: 'date', question: 'A auditoria bloqueia ' + displayDate(item.date) + '. Qual a nova data?' }
  }
  return null
}

function newRow(item: BatchItem): Row {
  return { ...item, id: crypto.randomUUID(), paymentMethod: item.paymentMethod ?? 'pix', categoryHint: item.categoryHint || 'Geral' }
}

export function startBatch(items: BatchItem[], lockedBefore?: string): BatchState {
  const rows = items.map(newRow)
  return { items: rows, history: [], focus: (rows.find(row => issue(row, lockedBefore)) ?? rows[0]).id }
}

export function editBatch(state: BatchState, edit: Edit, lockedBefore?: string): BatchState {
  const { items, history } = state
  switch (edit.op) {
    case 'focus': return items.some(item => item.id === edit.id) ? { ...state, focus: edit.id, choice: undefined } : state
    case 'choose': {
      const { choice } = state
      if (!choice?.ids.includes(edit.id)) return state
      if (choice.remove) return editBatch(state, { op: 'remove', id: edit.id }, lockedBefore)
      if (choice.patch) return editBatch(state, { op: 'update', ids: [edit.id], patch: choice.patch }, lockedBefore)
      return editBatch(state, { op: 'focus', id: edit.id }, lockedBefore)
    }
  }
  let rows: Row[]
  let lastField: string | undefined
  let preferred = state.focus
  if (edit.op === 'undo') {
    if (!history.length) return { ...state, notice: 'Ainda não há edição para desfazer.' }
    rows = history[history.length - 1]
  } else if (edit.op === 'remove') {
    if (items.length === 1) return { ...state, notice: 'Para descartar o último item, cancele o lote.' }
    rows = items.filter(item => item.id !== edit.id)
  } else if (edit.op === 'add') {
    const empty = (row: Row) => !row.raw && !row.type && !row.amount && !row.description && !row.date &&
      row.categoryHint === 'Geral' && row.paymentMethod === 'pix'
    const kept = edit.fillEmpty ? items.filter(row => !empty(row)) : items
    if (kept.length + edit.items.length > maxRows) return { ...state, notice: 'Divida em lotes de até ' + maxRows + ' itens.' }
    const added = edit.items.map(newRow)
    preferred = added[0]?.id ?? preferred
    rows = [...kept, ...added]
  } else {
    if (edit.ids.length === 1) {
      preferred = edit.ids[0]
      const fields = Object.keys(edit.patch)
      if (edit.typing && fields.length === 1 && ['amount', 'description', 'categoryHint'].includes(fields[0])) {
        lastField = preferred + ':' + fields[0]
      }
    }
    rows = items.map(item => !edit.ids.includes(item.id) ? item : {
      ...item, ...edit.patch, dateError: 'date' in edit.patch ? undefined : item.dateError
    })
  }
  const current = rows.find(item => item.id === preferred)
  const next = current && issue(current, lockedBefore) ? current : rows.find(item => issue(item, lockedBefore))
  return {
    items: rows, focus: (next ?? current ?? rows[0]).id,
    lastField,
    history: edit.op === 'undo' ? history.slice(0, -1) :
      lastField && state.lastField === lastField ? history : [...history.slice(-19), items]
  }
}

export function pendingRow(state: BatchState, lockedBefore?: string) {
  const current = state.items.find(item => item.id === state.focus)
  return current && issue(current, lockedBefore) ? current : state.items.find(item => issue(item, lockedBefore))
}

export function batchPrompt(state: BatchState, lockedBefore?: string) {
  if (state.choice) return 'Encontrei mais de uma opção. Qual item você quis dizer?'
  const row = pendingRow(state, lockedBefore)
  if (row) return rowName(row, state.items.indexOf(row)) + ' · ' + issue(row, lockedBefore)!.question
  return 'Confira os itens e os totais. Para salvar, toque no botão ou escreva “confirmar lote”.'
}

export const duplicateKey = (item: Row) =>
  JSON.stringify([item.type, item.date, item.amount, normalizeText(item.description ?? '')])

export function totals(items: Row[], today: string) {
  const current = { income: 0, expense: 0 }
  const forecast = { income: 0, expense: 0 }
  for (const item of items) {
    if (!item.amount || !item.type || !item.date || !dayKey(item.date) || item.dateError) continue
    const group = item.date > today ? forecast : current
    group[item.type] += Math.round(item.amount * 100)
  }
  return [current, forecast].map(group => ({
    income: group.income / 100, expense: group.expense / 100, result: (group.income - group.expense) / 100
  }))
}
