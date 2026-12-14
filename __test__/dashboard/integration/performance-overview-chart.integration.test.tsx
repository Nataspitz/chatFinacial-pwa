/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PerformanceOverviewChart } from '../../../src/pages/Dashboard/components/PerformanceOverviewChart/PerformanceOverviewChart'
import { __rechartsMock } from '../mocks/recharts.mock'

vi.mock('recharts', async () => import('../mocks/recharts.mock'))

describe('PerformanceOverviewChart - integration', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 1, 20))
    __rechartsMock.reset()
  })

  afterEach(() => { vi.useRealTimers() })

  const props = {
    currentYear: 2026,
    valuesVisible: true,
    currentYearData: [
      { label: 'Jan', revenue: 1200, expense: 200, profit: 1000, cumulativeProfit: 1000 },
      { label: 'Fev', revenue: 300, expense: 500, profit: -200, cumulativeProfit: 800 }
    ],
    totalAnnualData: [{ label: '2026', revenue: 1500, expense: 700, profit: 800, cumulativeProfit: 800 }]
  }

  it('mostra saldo e diferença mensal e respeita a privacidade', () => {
    __rechartsMock.setTooltipPointIndex(1)
    const { rerender } = render(<PerformanceOverviewChart {...props} />)
    expect(screen.getByText('Saldo em conta')).toBeInTheDocument()
    // O valor só aparece no detalhe do ponto, sem repetir o cartão acima do gráfico.
    expect(screen.getAllByText('R$ 800,00')).toHaveLength(1)
    expect(screen.getByText('Resultado vs mês anterior')).toBeInTheDocument()
    expect(screen.getByText(/-R\$.*200,00/)).toBeInTheDocument()
    rerender(<PerformanceOverviewChart {...props} valuesVisible={false} />)
    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument()
  })

  it('alterna entre o ano atual e o período total', async () => {
    const user = userEvent.setup()
    render(<PerformanceOverviewChart {...props} />)
    await user.click(screen.getByRole('button', { name: 'Período total (anual)' }))
    expect(screen.getByText('Resultado vs ano anterior')).toBeInTheDocument()
    expect(screen.getByText('Sem base')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ano atual (2026)' }))
    expect(__rechartsMock.getLatestAreaChartData()[0].label).toBe('Jan')
  })
})
