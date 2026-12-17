import { useEffect, useMemo, useState } from 'react'
import { businessService } from '../../../services/business.service'
import { financeService } from '../../../services/finance.service'
import type { ExportReportPdfPayload } from '../../../types/report-export.types'
import type { Transaction } from '../../../types/transaction.types'
import { shouldAffectFinancialReports } from '../../../utils/transaction-reports'
import {
  getPreviousDate,
  getLastDayOfMonth,
  getTodayDate,
  normalizeTransactionDate
} from '../components/report-page.date-utils'
import { initialExportFormState } from '../components/report-page.forms'
import {
  calculateAccountBalanceAt,
  formatCurrency,
  getExportDateRange,
  normalizeCategoryValue,
  resolveAccountBalanceBase,
  sortTransactionsByDateAsc,
  toExportReportPdfTransaction
} from '../components/report-page.utils'
import { confirmationDay, reportOccurrences } from '../../../utils/report-period'
import { MONTH_LABELS, type ExportFormState } from '../components/report-page.types'

export const useReportExport = (transactions: Transaction[], userMetadata: Record<string, unknown>, byConfirmation = false) => {
  const [isExporting, setIsExporting] = useState(false)
  const [isExportModalOpen, setIsExportModalOpen] = useState(false)
  const [exportFeedback, setExportFeedback] = useState('')
  const [exportForm, setExportForm] = useState<ExportFormState>(initialExportFormState)

  const exportYearOptions = useMemo(() => {
    const years = transactions
      .flatMap(item => [normalizeTransactionDate(item.date), confirmationDay(item) || null])
      .filter((value): value is string => Boolean(value))
      .map((value) => value.slice(0, 4))
    const uniqueYears = Array.from(new Set([String(new Date().getFullYear()), ...years])).sort((a, b) => Number(b) - Number(a))
    return uniqueYears
  }, [transactions])

  const exportDayOptions = useMemo(() => {
    const lastDay = Number(getLastDayOfMonth(exportForm.year, exportForm.month).slice(8, 10))
    return Array.from({ length: lastDay }, (_, index) => String(index + 1).padStart(2, '0'))
  }, [exportForm.month, exportForm.year])

  useEffect(() => {
    if (!exportYearOptions.includes(exportForm.year)) {
      setExportForm((prev) => ({ ...prev, year: exportYearOptions[0] }))
    }
  }, [exportForm.year, exportYearOptions])

  useEffect(() => {
    if (!exportDayOptions.includes(exportForm.day)) {
      setExportForm((prev) => ({ ...prev, day: exportDayOptions[0] }))
    }
    if (!exportDayOptions.includes(exportForm.startDay)) {
      setExportForm((prev) => ({ ...prev, startDay: exportDayOptions[0] }))
    }
    if (!exportDayOptions.includes(exportForm.endDay)) {
      setExportForm((prev) => ({ ...prev, endDay: exportDayOptions[exportDayOptions.length - 1] ?? exportDayOptions[0] }))
    }
  }, [exportDayOptions, exportForm.day, exportForm.endDay, exportForm.startDay])

  const { exportTransactions, forecasts } = useMemo(() => {
    const { startDate, endDate } = getExportDateRange(exportForm)
    const eligible = transactions.filter(shouldAffectFinancialReports)
    const rows = byConfirmation
      ? eligible.flatMap(item => {
          const date = confirmationDay(item)
          return date && date >= startDate && date <= endDate ? [{ ...item, date }] : []
        })
      : reportOccurrences(eligible, startDate, endDate)
    return {
      exportTransactions: rows.filter(item => item.isConfirmed),
      forecasts: sortTransactionsByDateAsc(rows.filter(item => !item.isConfirmed)).map(toExportReportPdfTransaction)
    }
  }, [byConfirmation, exportForm, transactions])

  const exportEntries = useMemo(
    () => sortTransactionsByDateAsc(exportTransactions.filter((item) => item.type === 'entrada')).map(toExportReportPdfTransaction),
    [exportTransactions]
  )
  const exportOutcomes = useMemo(
    () => sortTransactionsByDateAsc(exportTransactions.filter((item) => item.type === 'saida')).map(toExportReportPdfTransaction),
    [exportTransactions]
  )
  const exportTotalEntries = useMemo(() => exportEntries.reduce((acc, item) => acc + item.amount, 0), [exportEntries])
  const exportTotalOutcomes = useMemo(() => exportOutcomes.reduce((acc, item) => acc + item.amount, 0), [exportOutcomes])
  const exportResultBalance = useMemo(() => exportTotalEntries - exportTotalOutcomes, [exportTotalEntries, exportTotalOutcomes])

  const getExportPeriodLabel = (): string => {
    if (exportForm.periodType === 'year') return `Ano: ${exportForm.year}`
    const monthLabel = MONTH_LABELS[exportForm.month] ?? exportForm.month
    if (exportForm.periodType === 'month') return `Mês: ${monthLabel}/${exportForm.year}`
    if (exportForm.periodType === 'monthRange') {
      return `Período: ${exportForm.startDay}/${exportForm.month}/${exportForm.year} a ${exportForm.endDay}/${exportForm.month}/${exportForm.year} (${monthLabel})`
    }
    return `Dia: ${exportForm.day}/${exportForm.month}/${exportForm.year} (${monthLabel})`
  }

  const handleExportReport = async (): Promise<void> => {
    const fileName = normalizeCategoryValue(exportForm.fileName)
    if (!fileName) {
      setExportFeedback('Informe o nome do arquivo.')
      return
    }
    if (exportForm.periodType === 'day' && !exportForm.day) {
      setExportFeedback('Selecione o dia para exportar.')
      return
    }
    if (exportForm.periodType === 'monthRange' && exportForm.startDay > exportForm.endDay) {
      setExportFeedback('Selecione um período com dia inicial menor ou igual ao dia final.')
      return
    }

    const companyName =
      typeof userMetadata.company_name === 'string' && userMetadata.company_name.trim()
        ? userMetadata.company_name.trim()
        : 'Empresa não informada'
    const exportRange = getExportDateRange(exportForm)
    const previousBalanceDate = getPreviousDate(exportRange.startDate)

    setIsExporting(true)
    setExportFeedback('')

    const balanceRows = byConfirmation
      ? transactions.flatMap(item => {
          const date = confirmationDay(item)
          return date ? [{ ...item, date, isMonthlyCost: false }] : []
        })
      : transactions
    let accountBalanceBase = resolveAccountBalanceBase(balanceRows, 0, getTodayDate())
    try {
      const businessSettings = await businessService.getBusinessSettings()
      accountBalanceBase = resolveAccountBalanceBase(
        balanceRows,
        businessSettings.account_balance_base_amount,
        businessSettings.account_balance_base_date
      )
    } catch (balanceError) {
      console.warn('Não foi possível carregar o saldo de conta para o PDF.', balanceError)
    }

    const previousAccountBalance = calculateAccountBalanceAt(
      balanceRows,
      accountBalanceBase.baseAmount,
      accountBalanceBase.baseDate,
      previousBalanceDate
    )
    const currentAccountBalance = calculateAccountBalanceAt(
      balanceRows,
      accountBalanceBase.baseAmount,
      accountBalanceBase.baseDate,
      exportRange.endDate
    )

    const payload: ExportReportPdfPayload = {
      fileName,
      companyName,
      createdAt: new Date().toISOString(),
      periodLabel: getExportPeriodLabel() + (byConfirmation ? ' · Data de confirmação' : ' · Data do lançamento'),
      entries: exportEntries,
      forecasts,
      outcomes: exportOutcomes,
      totalEntries: exportTotalEntries,
      totalOutcomes: exportTotalOutcomes,
      resultBalance: exportResultBalance,
      previousAccountBalance,
      currentAccountBalance,
      dashboardMetrics: [
        { label: 'Receita do período', value: formatCurrency(exportTotalEntries) },
        { label: 'Despesa do período', value: formatCurrency(exportTotalOutcomes) },
        { label: 'Resultado financeiro', value: formatCurrency(exportResultBalance) },
        { label: 'Saldo anterior', value: formatCurrency(previousAccountBalance) },
        { label: 'Saldo acumulado', value: formatCurrency(currentAccountBalance) },
        { label: 'Margem', value: exportTotalEntries > 0 ? (exportResultBalance / exportTotalEntries).toLocaleString('pt-BR', { style: 'percent', minimumFractionDigits: 2 }) : 'N/D' }
      ]
    }

    try {
      await financeService.exportReportPdf(payload)
      setIsExportModalOpen(false)
    } catch {
      setExportFeedback('Não foi possível exportar o relatório em PDF.')
    } finally {
      setIsExporting(false)
    }
  }

  return {
    isExporting,
    isExportModalOpen,
    setIsExportModalOpen,
    exportFeedback,
    setExportFeedback,
    exportForm,
    setExportForm,
    exportYearOptions,
    exportDayOptions,
    forecasts,
    exportTotalEntries,
    exportTotalOutcomes,
    exportResultBalance,
    handleExportReport
  }
}
