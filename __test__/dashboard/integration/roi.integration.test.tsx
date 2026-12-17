import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { RoiSection } from '../../../src/pages/Dashboard/components/RoiSection/RoiSection'
import { buildDashboardHookMock } from '../mocks/dashboard-hook.mock'

const data = buildDashboardHookMock().simulation
const enter = (value: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value } })

it('calcula retorno mensal, anual e prazo com formato brasileiro e preserva a simulação entre abas', () => {
  render(<RoiSection data={data} visible />)
  enter('10.000,00')
  expect(screen.getByText('+7,50%')).toBeVisible()
  expect(screen.getByText('+90,00%')).toBeVisible()
  expect(screen.getByText('13,3 meses')).toBeVisible()
  fireEvent.click(screen.getByText('Médias'))
  expect(screen.getByText('R$ 1.000,00')).toBeVisible()
  expect(screen.getByText('R$ 250,00')).toBeVisible()
  fireEvent.click(screen.getByText('Simulação de investimento'))
  expect(screen.getByRole('textbox')).toHaveValue('10.000,00')
})

it('evita prazo fictício em prejuízo e oculta o investimento no modo privado', () => {
  const loss = { ...data, totals: { revenue: 0, expense: 400, profit: -400 } }
  const view = render(<RoiSection data={loss} visible />)
  enter('0')
  expect(screen.getByText(/Informe um valor positivo/)).toBeVisible()
  enter('1000')
  expect(screen.getByText('-10,00%')).toBeVisible()
  expect(screen.getByText('Sem previsão')).toBeVisible()
  view.rerender(<RoiSection data={loss} visible={false} />)
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(screen.queryByText('-10,00%')).toBeNull()
})

it('usa a mesma média nos três indicadores e permite digitar reais e centavos', async () => {
  const user = userEvent.setup()
  const scenario = { year: 2026, months: 12, totals: { revenue: 54966.12, expense: 53666.88, profit: 1299.24 } }
  render(<RoiSection data={scenario} visible />)
  const field = screen.getByRole('textbox')
  await user.type(field, '5')
  expect(field).toHaveValue('5,00')
  expect(screen.getByText('21,65×')).toBeVisible()
  expect(screen.getByText('259,85×')).toBeVisible()
  expect(screen.getByText('1,4 dias')).toBeVisible()
  await user.click(screen.getByText('Ver em porcentagem'))
  expect(screen.getByText('+2.165,40%')).toBeVisible()
  expect(screen.getByText('+25.984,80%')).toBeVisible()
  await user.clear(field)
  await user.type(field, '1234,567')
  expect(field).toHaveValue('1.234,56')
})

it('troca o divisor entre ano inteiro e meses com operação', () => {
  render(<RoiSection data={{ year: 2026, months: 12, activeMonths: 2, totals: { revenue: 120, expense: 0, profit: 120 } }} visible />)
  fireEvent.click(screen.getByText('Médias'))
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'active' } })
  expect(screen.getAllByText('R$ 60,00')).toHaveLength(2)
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'year' } })
  expect(screen.getAllByText('R$ 10,00')).toHaveLength(2)
})
