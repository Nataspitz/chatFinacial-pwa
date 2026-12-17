import { useEffect, useMemo, useState } from 'react'
import {
  buildPerformanceOverviewSeries,
  buildLast12MonthsSeries,
  calculateMargin,
  getPreviousPeriod,
} from '../dashboard-calculations'
import { useDashboardSources } from './useDashboardSources'
import {
  MONTH_NAMES,
  buildCategoryBreakdown,
  buildSummaryCurrentYearSeries,
  buildSummaryLineSeries,
  calculateReportMonthTotals,
  getYearTotals,
  sumMonthlyTotals,
  toIsoDate,
  toMonthRef,
  formatCurrency,
  formatPercent,
  getSummaryMonth,
  isValidYearSummary,
  toPeriodTotals
} from './dashboard-summary.utils'
import { calculateCashHealth } from '../cash-health'
import type { DashboardViewMode } from '../types'

export const useDashboardData = () => {
  const currentYear = new Date().getFullYear()
  const currentMonth = new Date().getMonth() + 1
  const [mode, setMode] = useState<DashboardViewMode>('monthly')
  const [selectedYear, setSelectedYear] = useState(currentYear)
  const [selectedMonth, setSelectedMonth] = useState(currentMonth)
  const [isHelpPanelOpen, setIsHelpPanelOpen] = useState(false)
  const [isValuesVisible, setIsValuesVisible] = useState(true)
  const previousPeriod = getPreviousPeriod(mode, selectedYear, selectedMonth)
  const dashboardSources = useDashboardSources(currentYear, selectedYear, previousPeriod.year)
  const {
    transactions,
    summariesByYear: storedSummaries,
    businessSettings,
    isLoading,
    error,
    businessSettingsFailed,
    isRefreshingSummaries,
    refreshSummaries,
    summaryFeedback,
    summaryFeedbackTone
  } = dashboardSources

  const availableYears = useMemo(() => {
    const years = Array.from(new Set(transactions.map((item) => item.year))).sort((a, b) => b - a)
    return years.length ? years : [currentYear]
  }, [transactions, currentYear])

  useEffect(() => {
    if (!availableYears.includes(selectedYear)) {
      setSelectedYear(availableYears[0])
    }
  }, [availableYears, selectedYear])

  const today = toIsoDate(new Date())
  // Resumos antigos podem incluir previsões vencidas. Reconstrua somente os meses afetados.
  const summariesByYear = useMemo(() => {
    const pending = new Set(transactions.filter(item => !item.isConfirmed && item.date <= today)
      .map(item => toMonthRef(item.year, item.month)))
    if (!pending.size) return storedSummaries
    const summaries = { ...storedSummaries }
    for (const year of Object.keys(summaries).map(Number)) {
      summaries[year] = summaries[year].map(summary => {
        if (!pending.has(summary.monthRef)) return summary
        const totals = calculateReportMonthTotals(transactions, year, Number(summary.monthRef.slice(5, 7)), today)
        return { ...summary, totalEntries: totals.revenue, totalOutcomes: totals.expense, resultBalance: totals.profit }
      })
    }
    return summaries
  }, [storedSummaries, transactions, today])
  const selectedYearSummaries = summariesByYear[selectedYear] ?? []
  const hasValidSelectedYearSummary = isValidYearSummary(selectedYearSummaries, selectedYear)
  const currentYearSummaries = summariesByYear[currentYear] ?? []
  const hasValidCurrentYearSummary = isValidYearSummary(currentYearSummaries, currentYear)
  const summarySource: 'database' | 'fallback' = hasValidSelectedYearSummary ? 'database' : 'fallback'

  const categoryBreakdown = useMemo(
    () => buildCategoryBreakdown(transactions, mode, selectedYear, selectedMonth, today),
    [transactions, mode, selectedYear, selectedMonth, today]
  )

  const annualSeries = useMemo(() => {
    if (mode !== 'annual') return []
    return Array.from({ length: 6 }, (_, index) => {
      const year = selectedYear - 5 + index
      const totals = getYearTotals(transactions, summariesByYear[year] ?? [], year, today)
      return { label: String(year), year, month: 12, ...totals }
    })
  }, [mode, selectedYear, summariesByYear, today, transactions])

  const [currentTotals, previousTotals] = useMemo(() => {
    if (mode === 'annual') {
      return [annualSeries[annualSeries.length - 1], annualSeries[annualSeries.length - 2]]
    }

    const monthTotals = (year: number, month: number) => {
      const summaries = summariesByYear[year] ?? []
      return isValidYearSummary(summaries, year)
        ? toPeriodTotals(getSummaryMonth(summaries, year, month))
        : calculateReportMonthTotals(transactions, year, month, today)
    }
    return [
      monthTotals(selectedYear, selectedMonth),
      monthTotals(previousPeriod.year, previousPeriod.month)
    ]
  }, [annualSeries, mode, previousPeriod.month, previousPeriod.year, selectedMonth, selectedYear, summariesByYear, today, transactions])

  const executiveCurrentTotals = currentTotals
  const executivePreviousTotals = previousTotals

  const executiveResultAmount = useMemo(() => {
    if (mode !== 'annual') {
      return executiveCurrentTotals.profit
    }

    const balanceMonth = selectedYear === currentYear ? currentMonth : 12
    const balanceSummary = getSummaryMonth(selectedYearSummaries, selectedYear, balanceMonth)
    if (balanceSummary?.calculatedAt) {
      return balanceSummary.accountBalance
    }

    const baseAmount = selectedYear === currentYear ? businessSettings?.account_balance_base_amount ?? 0 : 0
    return baseAmount + executiveCurrentTotals.profit
  }, [
    businessSettings?.account_balance_base_amount,
    currentMonth,
    currentYear,
    executiveCurrentTotals.profit,
    mode,
    selectedYear,
    selectedYearSummaries
  ])

  const profitVariationAmount = useMemo(
    () => executiveCurrentTotals.profit - executivePreviousTotals.profit,
    [executiveCurrentTotals.profit, executivePreviousTotals.profit]
  )

  const performanceCutoffTime = useMemo(() => {
    const today = new Date()
    today.setHours(23, 59, 59, 999)
    return today.getTime()
  }, [])

  const performanceOverviewTransactions = useMemo(
    () => transactions.filter((item) => item.isConfirmed && item.parsedDate.getTime() <= performanceCutoffTime),
    [transactions, performanceCutoffTime]
  )

  const performanceOverviewCurrentYearSeries = useMemo(
    () =>
      hasValidCurrentYearSummary
        ? buildSummaryCurrentYearSeries(currentYearSummaries, currentYear, currentMonth)
        : buildPerformanceOverviewSeries(performanceOverviewTransactions, 'monthly', currentYear, {
            zeroFutureMonthsAfter: currentMonth,
            cutoffTime: performanceCutoffTime
          }),
    [
      currentYear,
      currentMonth,
      currentYearSummaries,
      hasValidCurrentYearSummary,
      performanceCutoffTime,
      performanceOverviewTransactions
    ]
  )

  const performanceOverviewTotalAnnualSeries = useMemo(
    () =>
      buildPerformanceOverviewSeries(performanceOverviewTransactions, 'annual', currentYear, {
        cutoffTime: performanceCutoffTime
      }),
    [performanceOverviewTransactions, currentYear, performanceCutoffTime]
  )

  const hasDataInSelection = useMemo(() => {
    if (summarySource === 'database') {
      return true
    }

    if (mode === 'annual') {
      return transactions.length > 0
    }

    return transactions.some((item) => item.year === selectedYear)
  }, [transactions, mode, selectedYear, summarySource])

  const lineSeries = useMemo(() => {
    if (mode === 'annual') return annualSeries
    if (summarySource === 'database') return buildSummaryLineSeries(selectedYearSummaries)

    return buildLast12MonthsSeries(
      (year, month) => calculateReportMonthTotals(transactions, year, month, today),
      selectedYear,
      selectedMonth
    )
  }, [annualSeries, mode, selectedMonth, selectedYear, selectedYearSummaries, summarySource, today, transactions])

  const healthSnapshot = useMemo(() => {
    const balanceFor = (year: number, month: number) => {
      if (year === currentYear) return performanceOverviewCurrentYearSeries[month - 1]?.cumulativeProfit
      const summary = getSummaryMonth(summariesByYear[year] ?? [], year, month)
      return summary?.calculatedAt ? summary.accountBalance : undefined
    }
    const endMonth = mode === 'monthly' ? selectedMonth : selectedYear === currentYear ? currentMonth : 12
    return calculateCashHealth({
      transactions,
      mode,
      year: selectedYear,
      month: selectedMonth,
      today,
      closingBalance: balanceFor(selectedYear, endMonth),
      previousBalance: balanceFor(previousPeriod.year, previousPeriod.month),
      baseAmount: businessSettingsFailed ? null : businessSettings?.account_balance_base_amount ?? 0,
      baseDate: businessSettings?.account_balance_base_date ?? today
    })
  }, [transactions, mode, selectedYear, selectedMonth, today, businessSettingsFailed, businessSettings,
    performanceOverviewCurrentYearSeries, currentYear, currentMonth, summariesByYear, previousPeriod.year, previousPeriod.month])

  const simulation = useMemo(() => {
    const months = selectedYear < currentYear ? 12 : selectedYear === currentYear ? currentMonth : 0
    const monthly = Array.from({ length: months }, (_, index) =>
      hasValidSelectedYearSummary
        ? toPeriodTotals(getSummaryMonth(selectedYearSummaries, selectedYear, index + 1))
        : calculateReportMonthTotals(transactions, selectedYear, index + 1, today)
    )
    const activeMonths = monthly.filter(item => item.revenue > 0 || item.expense > 0).length
    return { year: selectedYear, months, activeMonths, totals: sumMonthlyTotals(monthly) }
  }, [selectedYear, currentYear, currentMonth, hasValidSelectedYearSummary, selectedYearSummaries,
    transactions, today])

  const executiveMargin = useMemo(
    () => calculateMargin(executiveCurrentTotals.revenue, executiveCurrentTotals.profit),
    [executiveCurrentTotals.revenue, executiveCurrentTotals.profit]
  )

  const periodLabel = useMemo(() => {
    if (mode === 'annual') {
      return String(selectedYear)
    }

    return `${MONTH_NAMES[selectedMonth - 1]}/${selectedYear}`
  }, [mode, selectedYear, selectedMonth])

  const withPrivacyMask = (value: string): string => {
    if (isValuesVisible) {
      return value
    }

    return '••••••'
  }

  const hasDashboardData = summarySource === 'database' || transactions.length > 0
  const shouldShowEmptyState = !error && !hasDashboardData
  const shouldShowLoadedContent = !error && hasDashboardData

  return {
    simulation,
    availableYears,
    categoryBreakdown,
    businessSettingsFailed,
    performanceOverviewCurrentYearSeries,
    performanceOverviewTotalAnnualSeries,
    performanceOverviewCurrentYear: currentYear,
    currentTotals,
    error,
    executiveCurrentTotals,
    executiveResultAmount,
    executiveMargin,
    hasDataInSelection,
    healthSnapshot,
    isHelpPanelOpen,
    isLoading,
    isValuesVisible,
    lineSeries,
    mode,
    periodLabel,
    profitVariationAmount,
    selectedMonth,
    selectedYear,
    shouldShowEmptyState,
    shouldShowLoadedContent,
    withPrivacyMask,
    setMode,
    setSelectedYear,
    setSelectedMonth,
    setIsValuesVisible,
    toggleHelpPanel: () => setIsHelpPanelOpen((prev) => !prev),
    closeHelpPanel: () => setIsHelpPanelOpen(false),
    formatCurrency,
    formatPercent,
    isRefreshingSummaries,
    refreshSummaries,
    summaryFeedback,
    summaryFeedbackTone,
    summarySource
  }
}
