import { addMonths, getLastDayOfMonth, getPreviousDate } from '../Report/components/report-page.date-utils'
import { calculateAccountBalanceAt, resolveAccountBalanceBase } from '../Report/components/report-page.utils'
import { shouldAffectFinancialReports } from '../../utils/transaction-reports'
import { getPeriodTransactions } from './dashboard-calculations'
import { toMonthRef } from './hooks/dashboard-summary.utils'
import type { DashboardViewMode, HealthSnapshot, NormalizedTransaction } from './types'

interface HealthInput {
  transactions: NormalizedTransaction[]
  mode: DashboardViewMode
  year: number
  month: number
  today: string
  baseAmount: number | null
  baseDate: string
  closingBalance?: number
  previousBalance?: number
}

const cents = (value: number) => Math.round(value * 100)
const monthEnd = (date: string) => getLastDayOfMonth(date.slice(0, 4), date.slice(5, 7))

export function calculateCashHealth({
  transactions, mode, year, month, today, baseAmount, baseDate, closingBalance, previousBalance
}: HealthInput): HealthSnapshot | null {
  const annual = mode === 'annual'
  const start = toMonthRef(year, annual ? 1 : month)
  if (start > today) return null

  const end = monthEnd(toMonthRef(year, annual ? 12 : month))
  const asOf = end < today ? end : today
  const confirmed = transactions.filter(item => item.isConfirmed && shouldAffectFinancialReports(item) && item.date.slice(0, 10) <= asOf)
  const base = resolveAccountBalanceBase(confirmed, baseAmount ?? 0, baseDate)
  const balanceAt = (day: string) => cents(calculateAccountBalanceAt(
    confirmed, base.baseAmount, base.baseDate, day
  ))
  const cash = closingBalance !== undefined ? cents(closingBalance)
    : baseAmount === null || base.baseDate > asOf ? null : balanceAt(asOf)
  const previousCash = previousBalance !== undefined ? cents(previousBalance)
    : baseAmount === null || base.baseDate > start ? null : balanceAt(getPreviousDate(start))
  const cashChange = cash === null || previousCash === null ? null : cash - previousCash

  // Use a complete calendar month, including December when the filter crosses January.
  const closedEnd = asOf === monthEnd(asOf) ? asOf : getPreviousDate(asOf.slice(0, 7) + '-01')
  const closedMonth = getPeriodTransactions(
    confirmed, 'monthly', Number(closedEnd.slice(0, 4)), Number(closedEnd.slice(5, 7))
  )
  const burn = closedMonth.length > 0 || base.baseDate <= closedEnd
    ? closedMonth.reduce((sum, item) => sum + (item.type === 'saida' ? 1 : -1) * cents(item.amount), 0)
    : null

  const offset = annual ? -12 : -1
  const previousStart = addMonths(start, offset)
  const previousEnd = asOf === end ? getPreviousDate(start) : addMonths(asOf, offset)
  const income = (from: string, through: string) => confirmed.reduce((sum, item) => {
    const date = item.date.slice(0, 10)
    return item.type === 'entrada' && date >= from && date <= through ? sum + cents(item.amount) : sum
  }, 0)
  const previous = income(previousStart, previousEnd)
  const current = income(start, asOf)
  return {
    asOf,
    previousEnd,
    closedEnd,
    cash: cash === null ? null : cash / 100,
    cashChange: cashChange === null ? null : cashChange / 100,
    burn: burn === null ? null : burn / 100,
    runway: cash !== null && burn !== null && burn > 0 ? Math.max(0, cash) / burn : null,
    growth: previous > 0 ? ((current - previous) / previous) * 100 : null
  }
}
