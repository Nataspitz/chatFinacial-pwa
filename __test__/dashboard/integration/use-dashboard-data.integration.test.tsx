/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest'
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDashboardData } from '../../../src/pages/Dashboard/hooks/useDashboardData'
import { businessService } from '../../../src/services/business.service'
import { financialSummaryService } from '../../../src/services/financial-summary.service'
import { financeService } from '../../../src/services/finance.service'
import type { FinancialMonthlySummary } from '../../../src/types/financial-summary.types'
import { buildTransaction, businessSettingsFixture, dashboardTransactionsFixture } from '../mocks/dashboard-fixtures'

vi.mock('../../../src/services/finance.service', () => ({
  financeService: {
    getTransactions: vi.fn()
  }
}))

vi.mock('../../../src/services/business.service', () => ({
  businessService: {
    getBusinessSettings: vi.fn()
  }
}))

vi.mock('../../../src/services/financial-summary.service', () => ({
  financialSummaryService: {
    listYear: vi.fn(),
    refreshYear: vi.fn()
  }
}))

describe('useDashboardData - integration', () => {
  const buildYearSummaries = (
    year: number,
    overrides: Record<number, Partial<FinancialMonthlySummary>> = {}
  ): FinancialMonthlySummary[] =>
    Array.from({ length: 12 }, (_, index) => {
      const month = index + 1
      const monthRef = `${year}-${String(month).padStart(2, '0')}-01`
      return {
        id: `summary-${monthRef}`,
        userId: 'company-1',
        monthRef,
        totalEntries: 0,
        totalOutcomes: 0,
        resultBalance: 0,
        accountBalance: 0,
        calculatedAt: '2026-04-17T12:00:00.000Z',
        createdAt: '2026-04-17T12:00:00.000Z',
        updatedAt: '2026-04-17T12:00:00.000Z',
        ...overrides[month]
      }
    })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-04-17T12:00:00Z'))

    vi.mocked(financeService.getTransactions).mockResolvedValue(dashboardTransactionsFixture)
    vi.mocked(businessService.getBusinessSettings).mockResolvedValue(businessSettingsFixture)
    vi.mocked(financialSummaryService.listYear).mockResolvedValue([])
    vi.mocked(financialSummaryService.refreshYear).mockResolvedValue([])
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('gera serie de desempenho sem lancamentos futuros e com meses futuros zerados no ano atual', async () => {
    const { result } = renderHook(() => useDashboardData())

    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(result.current.isLoading).toBe(false)
    const performanceSeries = result.current.performanceOverviewCurrentYearSeries
    expect(performanceSeries).toHaveLength(12)
    expect(performanceSeries[3]).toMatchObject({
      label: 'Abr',
      revenue: 50,
      expense: 100,
      profit: -50,
      cumulativeProfit: 650
    })
    expect(performanceSeries[4]).toMatchObject({
      label: 'Mai',
      revenue: 0,
      expense: 0,
      profit: 0,
      cumulativeProfit: 0
    })
  })

  it('usa a evolução no cartão mesmo se as configurações da empresa falharem', async () => {
    vi.mocked(businessService.getBusinessSettings).mockRejectedValue(new Error('offline'))
    const summaries = buildYearSummaries(2026, {
      2: { accountBalance: 0 },
      3: { accountBalance: 900 },
      4: { accountBalance: 1147.67 }
    })
    vi.mocked(financialSummaryService.listYear).mockResolvedValue(summaries)
    vi.mocked(financialSummaryService.refreshYear).mockResolvedValue(summaries)
    const { result } = renderHook(() => useDashboardData())
    await act(async () => {})
    expect(result.current.healthSnapshot).toMatchObject({ cash: 1147.67, cashChange: 247.67 })
    expect(result.current.healthSnapshot?.cash).toBe(result.current.performanceOverviewCurrentYearSeries[3].cumulativeProfit)
    act(() => result.current.setSelectedMonth(2))
    expect(result.current.healthSnapshot?.cash).toBe(0)
    await act(async () => { result.current.setMode('annual') })
    expect(result.current.healthSnapshot?.cash).toBe(1147.67)
  })

  it('mantém o saldo em conta do ano atual ao mudar o filtro principal', async () => {
    const summaries = buildYearSummaries(2026, { 4: { accountBalance: 1147.67, resultBalance: 50 } })
    vi.mocked(financialSummaryService.listYear).mockResolvedValue(summaries)
    vi.mocked(financialSummaryService.refreshYear).mockResolvedValue(summaries)
    const { result } = renderHook(() => useDashboardData())
    await act(async () => {})
    await act(async () => { result.current.setMode('annual'); result.current.setSelectedYear(2025) })
    expect(result.current.performanceOverviewCurrentYear).toBe(2026)
    expect(result.current.performanceOverviewCurrentYearSeries[3].cumulativeProfit).toBe(1147.67)
  })

  it('monta serie de evolucao para o card de receita usando campo revenue', async () => {
    const { result } = renderHook(() => useDashboardData())

    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(result.current.isLoading).toBe(false)
    const aprilPoint = result.current.lineSeries.find((item) => item.label === '04/26')
    expect(aprilPoint).toBeDefined()
    expect(aprilPoint?.revenue).toBe(750)
    expect(aprilPoint?.expense).toBe(100)
  })

  it('ignora entradas futuras não confirmadas no total anual sem resumos', async () => {
    vi.mocked(financeService.getTransactions).mockResolvedValue(
      dashboardTransactionsFixture.map((item) => item.date > '2026-04-17' ? { ...item, isConfirmed: false } : item)
    )
    const { result } = renderHook(() => useDashboardData())

    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })

    act(() => {
      result.current.setMode('annual')
    })

    expect(result.current.currentTotals).toMatchObject({
      revenue: 1050,
      expense: 400,
      profit: 650
    })

    expect(result.current.simulation).toMatchObject({
      year: 2026, months: 4, totals: { revenue: 1050, expense: 400, profit: 650 }
    })
    const currentYearPoint = result.current.lineSeries.find((item) => item.year === 2026)
    expect(currentYearPoint).toMatchObject({
      revenue: result.current.currentTotals.revenue,
      expense: result.current.currentTotals.expense,
      profit: result.current.currentTotals.profit
    })
  })

  it('soma os 12 meses da evolução geral em centavos, sem misturar anos ou saldo em conta', async () => {
    const summaries = buildYearSummaries(2026, {
      1: { totalEntries: 50000.11, totalOutcomes: 50000.01, resultBalance: 0.10 },
      4: { totalEntries: 4814.45, totalOutcomes: 3000.81, resultBalance: 1813.64, accountBalance: 1147.67 },
      12: { totalOutcomes: 672.10, resultBalance: -672.10 }
    })
    const previous = buildYearSummaries(2025, { 12: { totalEntries: 100, resultBalance: 100 } })
    vi.mocked(financialSummaryService.listYear).mockImplementation(async year => year === 2026 ? summaries : previous)
    vi.mocked(financialSummaryService.refreshYear).mockResolvedValue(summaries)
    const { result } = renderHook(() => useDashboardData())
    await act(async () => {})
    const months = result.current.lineSeries
    expect(months).toHaveLength(12)
    await act(async () => { result.current.setMode('annual') })
    expect(result.current.currentTotals).toMatchObject({ revenue: 54814.56, expense: 53672.92, profit: 1141.64 })
    expect(result.current.executiveResultAmount).toBe(1147.67)
    expect(result.current.profitVariationAmount).toBeCloseTo(1041.64)
    expect(result.current.lineSeries.at(-1)?.expense).toBeCloseTo(months.reduce((sum, month) => sum + month.expense, 0))
    await act(async () => { result.current.setSelectedYear(2025) })
    expect(result.current.currentTotals).toMatchObject({ revenue: 100, expense: 0, profit: 100 })
  })

  it('recalcula meses sem resumo completo e encerra custos recorrentes na data final', async () => {
    vi.mocked(financeService.getTransactions).mockResolvedValue([
      { ...buildTransaction({ id: 'cost', type: 'saida', amount: 100, date: '2026-01-10', isMonthlyCost: true }),
        monthlyEndDate: '2026-03-10' },
      buildTransaction({ id: 'confirmed', type: 'entrada', amount: 700, date: '2026-04-20' })
    ])
    vi.mocked(financialSummaryService.refreshYear).mockResolvedValue(
      buildYearSummaries(2026, { 1: { totalOutcomes: 999 } }).slice(0, 11)
    )
    const { result } = renderHook(() => useDashboardData())
    await act(async () => {})
    expect(result.current.lineSeries.slice(-4).map(point => point.expense)).toEqual([100, 100, 100, 0])
    await act(async () => { result.current.setMode('annual') })
    expect(result.current.currentTotals).toMatchObject({ revenue: 700, expense: 300, profit: 400 })
  })

  it('agrupa categorias por período, ordena valores e respeita recorrências, estornos e datas', async () => {
    vi.mocked(financeService.getTransactions).mockResolvedValue([
      buildTransaction({ id: '1', type: 'entrada', amount: 200, date: '2026-04-01', category: 'Booking' }),
      buildTransaction({ id: '2', type: 'entrada', amount: 110, date: '2026-04-02', category: 'Airbnb' }),
      buildTransaction({ id: '3', type: 'entrada', amount: 100, date: '2026-01-01', category: ' airbnb ' }),
      buildTransaction({ id: '4', type: 'entrada', amount: 800, date: '2025-04-01', category: 'Direta' }),
      { ...buildTransaction({ id: '5', type: 'saida', amount: 100, date: '2026-01-10', category: 'Internet', isMonthlyCost: true }),
        monthlyEndDate: '2026-03-10' },
      { ...buildTransaction({ id: '6', type: 'saida', amount: 50, date: '2026-04-02' }), status: 'refunded' },
      buildTransaction({ id: '7', type: 'saida', amount: 80, date: '2026-04-30', isConfirmed: false })
    ])
    const { result } = renderHook(() => useDashboardData())
    await act(async () => {})
    expect(result.current.categoryBreakdown).toEqual({
      revenue: [{ name: 'Booking', value: 200 }, { name: 'Airbnb', value: 110 }],
      expense: []
    })
    await act(async () => { result.current.setMode('annual') })
    expect(result.current.categoryBreakdown).toEqual({
      revenue: [{ name: 'Airbnb', value: 210 }, { name: 'Booking', value: 200 }],
      expense: [{ name: 'Internet', value: 300 }]
    })
  })

  it('usa saldo em conta do resumo mensal como resultado executivo anual', async () => {
    const summaries = buildYearSummaries(2026, {
        4: {
          totalEntries: 1050,
          totalOutcomes: 400,
          resultBalance: 650,
          accountBalance: 7626.96
        }
      })
    vi.mocked(financialSummaryService.listYear).mockResolvedValue(summaries)
    vi.mocked(financialSummaryService.refreshYear).mockResolvedValue(summaries)

    const { result } = renderHook(() => useDashboardData())

    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })

    act(() => {
      result.current.setMode('annual')
    })

    expect(result.current.currentTotals.profit).toBe(650)
    expect(result.current.executiveResultAmount).toBe(7626.96)
  })

  it('atualiza automaticamente o resumo salvo quando ele diverge dos totais do report', async () => {
    vi.mocked(financialSummaryService.listYear).mockResolvedValue(
      buildYearSummaries(2026, {
        4: {
          totalEntries: 999,
          totalOutcomes: 0,
          resultBalance: 999,
          accountBalance: 999
        }
      })
    )
    vi.mocked(financialSummaryService.refreshYear).mockResolvedValue(
      buildYearSummaries(2026, {
        4: {
          totalEntries: 750,
          totalOutcomes: 100,
          resultBalance: 650,
          accountBalance: 650
        }
      })
    )

    const { result } = renderHook(() => useDashboardData())

    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(financialSummaryService.refreshYear).toHaveBeenCalledWith(2026)
    expect(result.current.currentTotals).toMatchObject({
      revenue: 750,
      expense: 100,
      profit: 650
    })

    const aprilPoint = result.current.lineSeries.find((item) => item.year === 2026 && item.month === 4)
    expect(aprilPoint).toMatchObject({
      revenue: result.current.currentTotals.revenue,
      expense: result.current.currentTotals.expense,
      profit: result.current.currentTotals.profit
    })
  })
})
