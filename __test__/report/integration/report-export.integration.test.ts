import { act, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useReportExport } from '../../../src/pages/Report/hooks/useReportExport'
import { useReportFilters } from '../../../src/pages/Report/hooks/useReportFilters'
import { financeService } from '../../../src/services/finance.service'
import { buildTransaction } from '../mocks/transactions.mock'

vi.mock('../../../src/services/finance.service', () => ({ financeService: { exportReportPdf: vi.fn() } }))
vi.mock('../../../src/services/business.service', () => ({
  businessService: { getBusinessSettings: async () => ({ account_balance_base_amount: 0, account_balance_base_date: '2026-01-01' }) }
}))

const rows = [
  buildTransaction({ type: 'entrada', date: '2026-11-30', amount: 120.05, isConfirmed: true }),
  buildTransaction({ type: 'entrada', date: '2026-12-17', amount: 412.35, isConfirmed: true }),
  buildTransaction({ type: 'saida', date: '2026-12-17', amount: 86.47, isConfirmed: true }),
  buildTransaction({ type: 'entrada', date: '2026-12-28', amount: 230.17, isConfirmed: false }),
  { ...buildTransaction({ date: '2026-12-17', amount: 99 }), status: 'canceled' as const }
]

it.each([['year', 445.93], ['month', 325.88]] as const)('mantém previsões fora da prévia e do PDF (%s)', async (periodType, expected) => {
  const { result } = renderHook(() => useReportExport(rows, {}))
  act(() => result.current.setExportForm(prev => ({ ...prev, periodType, year: '2026', month: '12' })))
  expect(result.current.exportResultBalance).toBeCloseTo(expected)
  await act(() => result.current.handleExportReport())
  expect(financeService.exportReportPdf).toHaveBeenLastCalledWith(expect.objectContaining({
    resultBalance: expect.closeTo(expected), currentAccountBalance: expect.closeTo(445.93),
    forecasts: [expect.objectContaining({ amount: 230.17 })]
  }))
})

it('filtra confirmação pelo dia brasileiro sem trocar a data prevista', () => {
  const early = { ...rows[3], isConfirmed: true, confirmedAt: '2026-12-18T01:30:00Z' }
  const { result } = renderHook(() => useReportFilters([early]))
  act(() => {
    result.current.setByConfirmation(true)
    result.current.setDraftCombinedFilter(prev => ({ ...prev, selectedDay: '17', selectedYear: '2026', selectedMonth: '12' }))
  })
  act(() => result.current.handleApplyListFilter())
  expect(result.current.mainTransactions).toEqual([early])
  act(() => result.current.setByConfirmation(false))
  expect(result.current.mainTransactions).toHaveLength(0)
})

it('não soma uma previsão vencida sem confirmação', () => {
  const overdue = { ...rows[3], date: '2020-01-10' }
  const { result } = renderHook(() => useReportExport([overdue], {}))
  act(() => result.current.setExportForm(prev => ({ ...prev, periodType: 'year', year: '2020' })))
  expect(result.current.exportResultBalance).toBe(0)
  expect(result.current.forecasts).toHaveLength(1)
})
