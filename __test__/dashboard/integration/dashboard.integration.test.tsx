import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Dashboard } from '../../../src/pages/Dashboard/Dashboard'
import { buildDashboardHookMock } from '../mocks/dashboard-hook.mock'

const useDashboardDataMock = vi.fn()

vi.mock('../../../src/pages/Dashboard/hooks/useDashboardData', () => ({
  useDashboardData: () => useDashboardDataMock()
}))

describe('Dashboard integration', () => {
  it('renderiza secao de evolucao geral com os dados carregados', () => {
    useDashboardDataMock.mockReturnValue(buildDashboardHookMock())

    render(<Dashboard />)

    expect(screen.getByText('Saldo em conta').closest('article')).toHaveTextContent('R$ 1.500,00')
    expect(screen.queryByText('Saldo acumulado')).not.toBeInTheDocument()
    expect(screen.getByText('Simulação e médias')).toBeInTheDocument()
    expect(screen.getByText('Dashboard Executiva')).toBeInTheDocument()
    expect(screen.getByText('Evolução geral')).toBeInTheDocument()
    expect(screen.getByText('Receitas e despesas por mês ou ano.')).toBeInTheDocument()
  })

  it('alterna a comparação por categorias sem alterar o período', () => {
    useDashboardDataMock.mockReturnValue(buildDashboardHookMock())
    render(<Dashboard />)
    const select = screen.getByRole('combobox', { name: 'Detalhamento de receita e despesa' })
    fireEvent.change(select, { target: { value: 'revenue' } })
    const list = screen.getByRole('list', { name: 'Participação nas receitas' })
    expect(within(list).getByText('Hospedagem direta')).toBeInTheDocument()
    expect(within(list).getByText('75%')).toBeInTheDocument()
    expect(within(list).getByText('Airbnb')).toBeInTheDocument()
    fireEvent.change(select, { target: { value: 'expense' } })
    expect(screen.queryByText('Airbnb')).not.toBeInTheDocument()
    expect(screen.getByText('Limpeza')).toBeInTheDocument()
    expect(screen.getByText('Participação nas despesas · Abr/2026')).toBeInTheDocument()
    fireEvent.change(select, { target: { value: 'overview' } })
    expect(screen.getByRole('list', { name: 'Receita e despesa' })).toBeInTheDocument()
  })

  it('mostra a autonomia em meses e oculta todos os indicadores no modo privado', () => {
    const mock = buildDashboardHookMock()
    useDashboardDataMock.mockReturnValue(mock)
    const { rerender } = render(<Dashboard />)
    const health = within(screen.getByRole('region', { name: 'Indicadores de saúde' }))
    expect(health.getByText('5 meses')).toBeInTheDocument()
    expect(health.getByText('Queima de caixa')).toBeInTheDocument()
    useDashboardDataMock.mockReturnValue({ ...mock, isValuesVisible: false })
    rerender(<Dashboard />)
    expect(health.getAllByText('••••••')).toHaveLength(4)
    expect(health.queryByText(/meses|R\$|%|Queima de caixa/)).not.toBeInTheDocument()
  })

  it('renderiza estado vazio quando nao ha transacoes', () => {
    useDashboardDataMock.mockReturnValue({
      ...buildDashboardHookMock(),
      shouldShowLoadedContent: false,
      shouldShowEmptyState: true
    })

    render(<Dashboard />)

    expect(screen.getByText('Nenhuma transação encontrada')).toBeInTheDocument()
  })
})
