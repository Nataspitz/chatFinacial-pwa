import type { Transaction } from '../types/transaction.types'
import { shouldAffectFinancialReports } from './transaction-reports'

const normalizeTransactionDate = (value: string) => value.match(/^\d{4}-\d{2}-\d{2}/)?.[0]
const today = () => new Date().toLocaleDateString('sv-SE')

export const buildMonthlyCostForPeriod = (
  transaction: Transaction,
  selectedYear: string,
  selectedMonth: string,
  selectedDay: string,
  asOf = today()
): Transaction | null => {
  if (transaction.type !== 'saida' || !transaction.isMonthlyCost) return null
  if (!shouldAffectFinancialReports(transaction)) return null
  if (selectedYear === 'all' || selectedMonth === 'all') return null

  const normalizedDate = normalizeTransactionDate(transaction.date)
  if (!normalizedDate) return null

  const [year, month, originalDay] = normalizedDate.split('-').map(Number)
  const targetYear = Number(selectedYear)
  const targetMonth = Number(selectedMonth)
  const normalizedEndDate = transaction.monthlyEndDate ? normalizeTransactionDate(transaction.monthlyEndDate) : null

  if (!Number.isFinite(targetYear) || !Number.isFinite(targetMonth)) return null

  const isAfterStartMonth = targetYear > year || (targetYear === year && targetMonth >= month)
  if (!isAfterStartMonth) return null

  const lastDayInTargetMonth = new Date(targetYear, targetMonth, 0).getDate()
  const adjustedDay = Math.min(originalDay, lastDayInTargetMonth)
  const adjustedDayLabel = String(adjustedDay).padStart(2, '0')
  const targetMonthLabel = String(targetMonth).padStart(2, '0')
  const targetDate = `${selectedYear}-${targetMonthLabel}-${adjustedDayLabel}`
  const matchDay = selectedDay === 'all' || adjustedDay === Number(selectedDay)

  if (normalizedEndDate && targetDate > normalizedEndDate) return null
  if (!matchDay) return null

  const isGeneratedOccurrence = targetDate !== normalizedDate
  const isConfirmed = isGeneratedOccurrence
    ? Boolean(transaction.isConfirmed) && targetDate <= asOf
    : transaction.isConfirmed

  return {
    ...transaction,
    date: targetDate,
    isConfirmed,
    confirmedAt: isGeneratedOccurrence ? null : transaction.confirmedAt,
    monthlyCostStartDate: normalizedDate
  }
}

export const reportRowKey = (item: Transaction) => item.isMonthlyCost ? item.id + ':' + item.date : item.id

export const reportOccurrences = (items: Transaction[], start: string, end: string, asOf = today()): Transaction[] =>
  items.flatMap(item => {
    if (item.deletedAt) return []
    if (!item.isMonthlyCost || item.type !== 'saida' || !shouldAffectFinancialReports(item)) {
      return item.date >= start && item.date <= end ? [item] : []
    }
    const occurrences: Transaction[] = []
    if (item.date > end || (item.monthlyEndDate && item.monthlyEndDate < start)) return []
    const cursor = new Date(start.slice(0, 7) + '-01T12:00:00')
    const stop = new Date(end.slice(0, 7) + '-01T12:00:00')
    while (cursor <= stop) {
      const row = buildMonthlyCostForPeriod(item, String(cursor.getFullYear()), String(cursor.getMonth() + 1), 'all', asOf)
      if (row && row.date >= start && row.date <= end) occurrences.push(row.date === item.date ? item : row)
      cursor.setMonth(cursor.getMonth() + 1)
    }
    return occurrences
  })

export const confirmationDay = (item: Transaction): string => {
  if (!item.isConfirmed || !item.confirmedAt) return ''
  const date = new Date(item.confirmedAt)
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }) : ''
}
