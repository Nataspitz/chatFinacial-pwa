import { useMemo, useState } from 'react'
import type { Transaction } from '../../../types/transaction.types'
import { isRefundedOrCanceled } from '../../../utils/transaction-reports'
import { confirmationDay, reportOccurrences } from '../../../utils/report-period'
import { getCurrentMonth, getCurrentYear, getLastDayOfMonth, normalizeTransactionDate } from '../components/report-page.date-utils'
import { formatCurrency, sortTransactionsByDateAsc } from '../components/report-page.utils'
import {
  initialCombinedFilterDraftState,
  initialListFilterState
} from '../components/report-page.forms'
import { MONTH_LABELS, type CombinedFilterDraftState, type ListFilterState } from '../components/report-page.types'

export const useReportFilters = (transactions: Transaction[]) => {
  const [byConfirmation, setByConfirmation] = useState(false)
  const [selectedYear, setSelectedYear] = useState(getCurrentYear)
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth)
  const [selectedDay, setSelectedDay] = useState('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [isListFilterModalOpen, setIsListFilterModalOpen] = useState(false)
  const [appliedListFilter, setAppliedListFilter] = useState<ListFilterState>(initialListFilterState)
  const [draftCombinedFilter, setDraftCombinedFilter] = useState<CombinedFilterDraftState>(initialCombinedFilterDraftState)

  const yearOptions = useMemo(() => {
    const years = transactions
      .flatMap(item => [normalizeTransactionDate(item.date), confirmationDay(item) || null])
      .filter((value): value is string => Boolean(value))
      .map((value) => value.slice(0, 4))
    const uniqueYears = Array.from(new Set(years)).sort((a, b) => Number(b) - Number(a))
    const currentYear = getCurrentYear()
    return ['all', ...Array.from(new Set([currentYear, ...uniqueYears])).sort((a, b) => Number(b) - Number(a))]
  }, [transactions])

  const filteredTransactions = useMemo(() => {
    const rows = byConfirmation || selectedYear === 'all'
      ? transactions
      : reportOccurrences(transactions, selectedYear + '-' + (selectedMonth === 'all' ? '01' : selectedMonth) + '-01',
          getLastDayOfMonth(selectedYear, selectedMonth === 'all' ? '12' : selectedMonth))
    return rows.filter(item => {
      const date = byConfirmation ? confirmationDay(item) : normalizeTransactionDate(item.date)
      if (!date || item.deletedAt) return false
      const [year, month, day] = date.split('-')
      return (selectedYear === 'all' || year === selectedYear)
        && (selectedMonth === 'all' || month === selectedMonth)
        && (selectedDay === 'all' || day === selectedDay)
    })
  }, [byConfirmation, selectedDay, selectedMonth, selectedYear, transactions])

  const combinedFilterDayOptions = useMemo(() => {
    const days = transactions
      .map(item => byConfirmation ? confirmationDay(item) : normalizeTransactionDate(item.date))
      .filter((value): value is string => !!value)
      .filter((value) => {
        const year = value.slice(0, 4)
        const month = value.slice(5, 7)
        return (
          (draftCombinedFilter.selectedYear === 'all' || year === draftCombinedFilter.selectedYear)
          && (draftCombinedFilter.selectedMonth === 'all' || month === draftCombinedFilter.selectedMonth)
        )
      })
      .map((value) => value.slice(8, 10))

    return ['all', ...Array.from(new Set(days)).sort((a, b) => Number(a) - Number(b))]
  }, [byConfirmation, draftCombinedFilter.selectedMonth, draftCombinedFilter.selectedYear, transactions])

  const displayedTransactions = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase()
    const maxAmountLimit = Number(appliedListFilter.maxAmountLimit)
    const hasMaxAmountLimit = appliedListFilter.maxAmountLimit.trim() !== '' && Number.isFinite(maxAmountLimit)

    const filtered = filteredTransactions.filter((item) => {
      if (appliedListFilter.operationType !== 'all' && item.type !== appliedListFilter.operationType) return false
      if (hasMaxAmountLimit && item.amount > maxAmountLimit) return false
      if (!normalizedSearch) return true

      const searchableAmount = `${item.amount}`.replace('.', ',')
      const searchableText =
        `${item.category} ${item.description} ${item.amount} ${searchableAmount} ${formatCurrency(item.amount)}`.toLowerCase()
      return searchableText.includes(normalizedSearch)
    })

    return byConfirmation ? filtered.sort((a, b) => confirmationDay(a).localeCompare(confirmationDay(b))) : sortTransactionsByDateAsc(filtered)
  }, [byConfirmation, appliedListFilter, filteredTransactions, searchTerm])

  const amountRangeMax = useMemo(() => {
    const maxAmount = transactions.reduce((highest, item) => Math.max(highest, item.amount), 0)
    return Math.max(100, Math.ceil(maxAmount / 100) * 100)
  }, [transactions])

  const mainTransactions = useMemo(
    () => displayedTransactions.filter((item) => isRefundedOrCanceled(item) || item.isConfirmed),
    [displayedTransactions]
  )
  const futureTransactions = useMemo(
    () => displayedTransactions.filter((item) => !isRefundedOrCanceled(item) && !item.isConfirmed),
    [displayedTransactions]
  )

  const handleApplyListFilter = (): void => {
    setSelectedYear(draftCombinedFilter.selectedYear)
    setSelectedMonth(draftCombinedFilter.selectedMonth)
    setSelectedDay(draftCombinedFilter.selectedDay)
    setAppliedListFilter({
      operationType: draftCombinedFilter.operationType,
      maxAmountLimit: draftCombinedFilter.maxAmountLimit.trim()
    })
    setIsListFilterModalOpen(false)
  }

  const handleClearListFilter = (): void => {
    setByConfirmation(false)
    setSelectedYear(getCurrentYear())
    setSelectedMonth(getCurrentMonth())
    setSelectedDay('all')
    setAppliedListFilter(initialListFilterState)
    setDraftCombinedFilter(initialCombinedFilterDraftState())
  }

  const hasActiveCombinedFilter =
    byConfirmation || selectedYear !== getCurrentYear()
    || selectedMonth !== getCurrentMonth()
    || selectedDay !== 'all'
    || appliedListFilter.operationType !== 'all'
    || appliedListFilter.maxAmountLimit.trim() !== ''

  return {
    byConfirmation,
    setByConfirmation,
    periodLabel: [
      selectedDay === 'all' ? '' : 'Dia ' + selectedDay,
      selectedMonth === 'all' && selectedDay === 'all' ? '' : MONTH_LABELS[selectedMonth],
      selectedYear === 'all' ? 'Todos os anos' : selectedYear
    ].filter(Boolean).join(' · '),
    searchTerm,
    setSearchTerm,
    isListFilterModalOpen,
    setIsListFilterModalOpen,
    appliedListFilter,
    draftCombinedFilter,
    setDraftCombinedFilter,
    yearOptions,
    combinedFilterDayOptions,
    mainTransactions,
    futureTransactions,
    amountRangeMax,
    hasActiveCombinedFilter,
    handleApplyListFilter,
    handleClearListFilter,
    selectedYear,
    selectedMonth,
    selectedDay
  }
}
