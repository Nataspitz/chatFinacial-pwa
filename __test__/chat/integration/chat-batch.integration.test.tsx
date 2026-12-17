import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Chat } from '../../../src/pages/Chat/Chat'
import { ChatProvider } from '../../../src/pages/Chat/ChatState'
import { cashPlanningMovementsService } from '../../../src/services/cash-planning-movements.service'
import { financeService } from '../../../src/services/finance.service'
import { transactionSettingsService } from '../../../src/services/transaction-settings.service'
import { DEFAULT_TRANSACTION_SETTINGS } from '../../../src/types/transaction-settings.types'

vi.mock('../../../src/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'qa' } }) }))
vi.mock('../../../src/contexts/AuditContext', () => ({ useAuditPreference: () => ({ enabled: true }) }))
vi.mock('../../../src/services/finance.service', () => ({
  financeService: { getTransactions: vi.fn(), saveCategory: vi.fn(), saveTransactions: vi.fn() }
}))
vi.mock('../../../src/services/transaction-settings.service', () => ({
  transactionSettingsService: { getSettings: vi.fn() }
}))
vi.mock('../../../src/services/cash-planning-movements.service', () => ({
  cashPlanningMovementsService: { applyAutomaticRulesForIncome: vi.fn() }
}))

const review = () => screen.getByRole('group', { name: 'Revisão do lote' })
const button = (name: string | RegExp) => typeof name === 'string'
  ? screen.getByText(name, { selector: 'button' })
  : screen.getByRole('button', { name })
const tap = (name: string | RegExp) => fireEvent.click(button(name))
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const send = (value: string) => {
  fill('Mensagem para o Atlas', value)
  fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))
}

describe('Atlas · revisão de lançamentos em lote na conversa', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 17, 12))
    vi.resetAllMocks()
    vi.mocked(financeService.getTransactions).mockResolvedValue([])
    vi.mocked(financeService.saveTransactions).mockResolvedValue(undefined)
    vi.mocked(financeService.saveCategory).mockResolvedValue(undefined)
    vi.mocked(transactionSettingsService.getSettings).mockResolvedValue(DEFAULT_TRANSACTION_SETTINGS)
    vi.mocked(cashPlanningMovementsService.applyAutomaticRulesForIncome).mockResolvedValue(undefined)
  })
  afterEach(() => { vi.useRealTimers() })

  it('pergunta só pelo valor ausente, mantém as edições durante uma consulta e salva uma única vez', async () => {
    const view = render(<ChatProvider><Chat /></ChatProvider>)
    send('Recebi 412,35 do Airbnb hoje; paguei limpeza hoje; recebi 230,17 do Booking amanhã')
    expect(await screen.findByText(/Item 2.*limpeza.*Qual é o valor/i)).toBeVisible()
    expect(button('Salvar 3 lançamentos')).toBeDisabled()
    expect(screen.getByLabelText('Valor (R$)')).toHaveValue('')
    send('86,47 no Pix')
    expect(await screen.findByText('3 de 3 completos')).toBeVisible()
    expect(within(review()).getByText('R$ 325,88')).toBeVisible()
    expect(within(review()).getByText('R$ 230,17')).toBeVisible()
    tap(/2.*limpeza.*86,47/i)
    fill('Pagamento', 'debito')
    fill('Descrição', 'Limpeza do chalé')
    tap('Ações')
    tap('Resumo do mês')
    expect(await screen.findByText('Resultado')).toBeVisible()
    tap('Voltar ao rascunho')
    expect(review()).toBeEnabled()
    expect(screen.getByLabelText('Descrição')).toHaveValue('Limpeza do chalé')
    view.rerender(<ChatProvider><div>Relatório</div></ChatProvider>)
    view.rerender(<ChatProvider><Chat /></ChatProvider>)
    expect(screen.getByLabelText('Pagamento')).toHaveValue('debito')
    expect(financeService.saveTransactions).not.toHaveBeenCalled()
    tap('Salvar 3 lançamentos')
    expect(await screen.findByText('3 lançamentos salvos.')).toBeVisible()
    expect(screen.queryByRole('group', { name: 'Revisão do lote' })).not.toBeInTheDocument()
    expect(financeService.saveTransactions).toHaveBeenCalledExactlyOnceWith([
      expect.objectContaining({ type: 'entrada', amount: 412.35, date: '2026-12-17', isConfirmed: true }),
      expect.objectContaining({ type: 'saida', description: 'Limpeza do chalé', amount: 86.47, paymentMethod: 'debito' }),
      expect.objectContaining({ type: 'entrada', amount: 230.17, date: '2026-12-18', isConfirmed: false })
    ], 'qa')
    expect(cashPlanningMovementsService.applyAutomaticRulesForIncome).toHaveBeenCalledTimes(1)
  })

  it('permite montar um lote por toque digitando apenas os valores', async () => {
    render(<ChatProvider><Chat /></ChatProvider>)
    tap('Vários lançamentos')
    expect(await screen.findByText('Editar item 1')).toBeVisible()
    tap('Entrada')
    tap('Repasse Airbnb')
    fill('Valor (R$)', '1234,56')
    tap('Hoje nos 2 sem data')
    expect(screen.getByText('Editar item 2')).toBeVisible()
    tap('Saída')
    tap('Limpeza')
    fill('Valor (R$)', '80,50')
    expect(screen.getByText('2 de 2 completos')).toBeVisible()
    expect(within(review()).getByText('R$ 1.154,06')).toBeVisible()
    expect(financeService.saveTransactions).not.toHaveBeenCalled()
    tap('Salvar 2 lançamentos')
    expect(await screen.findByText('2 lançamentos salvos.')).toBeVisible()
    expect(financeService.saveTransactions).toHaveBeenCalledExactlyOnceWith([
      expect.objectContaining({ type: 'entrada', amount: 1234.56, description: 'Repasse Airbnb', category: 'Reserva' }),
      expect.objectContaining({ type: 'saida', amount: 80.5, description: 'Limpeza', category: 'Limpeza' })
    ], 'qa')
  })

  it('adiciona, remove, desfaz e cancela só com botões, sem gravar nada', async () => {
    render(<ChatProvider><Chat /></ChatProvider>)
    tap('Vários lançamentos')
    expect(await screen.findByText('Editar item 1')).toBeVisible()
    tap('Adicionar item')
    expect(screen.getByText('Editar item 3')).toBeVisible()
    tap('Saída')
    tap('Supermercado')
    tap('Amanhã')
    tap('Remover')
    expect(button('Salvar 2 lançamentos')).toBeDisabled()
    tap('Desfazer')
    expect(button(/3.*Supermercado.*Previsto/i)).toBeEnabled()
    tap('Cancelar lote')
    expect(await screen.findByText(/Lote cancelado/i)).toBeVisible()
    expect(screen.queryByRole('group', { name: 'Revisão do lote' })).not.toBeInTheDocument()
    expect(financeService.saveTransactions).not.toHaveBeenCalled()
    expect(financeService.saveCategory).not.toHaveBeenCalled()
    expect(cashPlanningMovementsService.applyAutomaticRulesForIncome).not.toHaveBeenCalled()
  })
})
