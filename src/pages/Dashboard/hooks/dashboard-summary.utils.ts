import { resolveTransactionCategory } from '../../../utils/transaction-categories'
import type { FinancialMonthlySummary } from '../../../types/financial-summary.types'
import type { CategoryBreakdown, CategorySlice, DashboardViewMode, NormalizedTransaction, PerformanceOverviewPoint, PeriodTotals, TimePoint } from '../types'

export const MONTH_NAMES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

export const formatCurrency = (value: number): string =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

export const formatPercent = (value: number | null): string => {
  if (value === null) return 'N/D'
  return new Intl.NumberFormat('pt-BR', { signDisplay: 'always', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value) + '%'
}

export const toMonthRef = (year: number, month: number): string => `${year}-${String(month).padStart(2, '0')}-01`

export const isValidYearSummary = (summaries: FinancialMonthlySummary[], year: number): boolean => {
  if (summaries.length !== 12) return false
  return Array.from({ length: 12 }, (_, index) => toMonthRef(year, index + 1)).every((monthRef) => {
    const summary = summaries.find((item) => item.monthRef === monthRef)
    return Boolean(summary?.calculatedAt)
  })
}

export const getSummaryMonth = (
  summaries: FinancialMonthlySummary[],
  year: number,
  month: number
): FinancialMonthlySummary | null => summaries.find((item) => item.monthRef === toMonthRef(year, month)) ?? null

export const toPeriodTotals = (summary: FinancialMonthlySummary | null): PeriodTotals => ({
  revenue: summary?.totalEntries ?? 0,
  expense: summary?.totalOutcomes ?? 0,
  profit: summary?.resultBalance ?? 0
})

export const toIsoDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

const isOpenFutureTransaction = (dateValue: string, isConfirmed: boolean, todayDate: string): boolean =>
  dateValue > todayDate && !isConfirmed

const occursInReportMonth = (item: NormalizedTransaction, year: number, month: number, todayDate: string): boolean => {
  if (item.type === 'saida' && item.isMonthlyCost && !item.isConfirmed) return false
  let occurrenceDate = item.date.slice(0, 10)
  let occurrenceConfirmed = item.isConfirmed

  if (!(item.year === year && item.month === month)) {
    if (item.type !== 'saida' || !item.isMonthlyCost) {
      return false
    }

    const isAfterStartMonth = year > item.year || (year === item.year && month >= item.month)
    if (!isAfterStartMonth) {
      return false
    }

    const lastDayInTargetMonth = new Date(year, month, 0).getDate()
    const adjustedDay = Math.min(item.day, lastDayInTargetMonth)
    occurrenceDate = `${year}-${String(month).padStart(2, '0')}-${String(adjustedDay).padStart(2, '0')}`
    occurrenceConfirmed = Boolean(item.isConfirmed) && occurrenceDate <= todayDate
  }

  if (item.isMonthlyCost && item.monthlyEndDate && occurrenceDate > item.monthlyEndDate) return false
  if (isOpenFutureTransaction(occurrenceDate, occurrenceConfirmed, todayDate)) {
    return false
  }

  return true
}

export const buildCategoryBreakdown = (
  transactions: NormalizedTransaction[],
  mode: DashboardViewMode,
  year: number,
  month: number,
  today: string
): CategoryBreakdown => {
  const groups = { entrada: new Map<string, CategorySlice>(), saida: new Map<string, CategorySlice>() }
  for (const item of transactions) {
    const recurring = item.type === 'saida' && item.isMonthlyCost
    const first = mode === 'monthly' ? month : recurring ? 1 : item.month
    const last = mode === 'annual' && recurring ? 12 : first
    let count = 0
    for (let m = first; m <= last; m++) {
      if (occursInReportMonth(item, year, m, today)) count++
    }
    if (!count) continue
    const name = resolveTransactionCategory(item.category)
    const key = name.toLocaleLowerCase('pt-BR')
    const group = groups[item.type]
    const slice = group.get(key) ?? { name, value: 0 }
    slice.value += Math.round(item.amount * 100) * count
    group.set(key, slice)
  }

  const sorted = (group: Map<string, CategorySlice>) => Array.from(group.values())
    .filter(slice => slice.value > 0)
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'pt-BR'))
    .map(({ name, value }) => ({ name, value: value / 100 }))

  return { revenue: sorted(groups.entrada), expense: sorted(groups.saida) }
}

export const calculateReportMonthTotals = (
  transactions: NormalizedTransaction[],
  year: number,
  month: number,
  todayDate: string
): PeriodTotals => {
  return transactions.reduce<PeriodTotals>((totals, item) => {
    if (!occursInReportMonth(item, year, month, todayDate)) return totals
    if (item.type === 'entrada') {
      totals.revenue += item.amount
    } else {
      totals.expense += item.amount
    }
    totals.profit = totals.revenue - totals.expense
    return totals
  }, { revenue: 0, expense: 0, profit: 0 })
}

export const sumMonthlyTotals = (months: PeriodTotals[]): PeriodTotals => {
  const revenue = months.reduce((sum, month) => sum + Math.round(month.revenue * 100), 0)
  const expense = months.reduce((sum, month) => sum + Math.round(month.expense * 100), 0)
  return { revenue: revenue / 100, expense: expense / 100, profit: (revenue - expense) / 100 }
}

export const getYearTotals = (
  transactions: NormalizedTransaction[],
  summaries: FinancialMonthlySummary[],
  year: number,
  today: string
): PeriodTotals => {
  if (isValidYearSummary(summaries, year)) {
    return sumMonthlyTotals(summaries.map(toPeriodTotals))
  }

  const relevant = transactions.filter((item) => item.year === year || (item.isMonthlyCost && item.year < year))
  return sumMonthlyTotals(MONTH_NAMES.map((_, index) =>
    calculateReportMonthTotals(relevant, year, index + 1, today)
  ))
}

export const buildSummaryCurrentYearSeries = (
  summaries: FinancialMonthlySummary[],
  year: number,
  currentMonth: number
): PerformanceOverviewPoint[] =>
  Array.from({ length: 12 }, (_, index) => {
    const month = index + 1
    const summary = getSummaryMonth(summaries, year, month)
    const isFutureMonth = month > currentMonth
    return {
      label: MONTH_NAMES[index],
      revenue: isFutureMonth ? 0 : summary?.totalEntries ?? 0,
      expense: isFutureMonth ? 0 : summary?.totalOutcomes ?? 0,
      profit: isFutureMonth ? 0 : summary?.resultBalance ?? 0,
      cumulativeProfit: isFutureMonth ? 0 : summary?.accountBalance ?? 0
    }
  })

export const buildSummaryLineSeries = (summaries: FinancialMonthlySummary[]): TimePoint[] =>
  summaries.map((summary) => {
    const year = Number(summary.monthRef.slice(0, 4))
    const month = Number(summary.monthRef.slice(5, 7))
    return {
      label: `${String(month).padStart(2, '0')}/${String(year).slice(-2)}`,
      revenue: summary.totalEntries,
      expense: summary.totalOutcomes,
      profit: summary.resultBalance,
      year,
      month
    }
  })
