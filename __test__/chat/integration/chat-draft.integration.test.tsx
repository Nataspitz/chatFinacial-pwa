import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { ChatProvider } from '../../../src/pages/Chat/ChatState'
import { Chat } from '../../../src/pages/Chat/Chat'
import { financeService } from '../../../src/services/finance.service'

vi.mock('../../../src/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'qa' } }) }))
vi.mock('../../../src/contexts/AuditContext', () => ({ useAuditPreference: () => ({ enabled: true }) }))
vi.mock('../../../src/services/transaction-settings.service', () => ({
  transactionSettingsService: { getSettings: async () => ({ defaultConfirmedEntrada: true }) }
}))
vi.mock('../../../src/services/finance.service', () => ({
  financeService: { getTransactions: vi.fn(async () => []), saveCategory: vi.fn(), saveTransactions: vi.fn() }
}))

it('mantém o cartão ao navegar e só salva os campos revisados após confirmar', async () => {
  const view = render(<ChatProvider><Chat /></ChatProvider>)
  fireEvent.change(screen.getByPlaceholderText('Digite aqui...'), { target: { value: 'recebi R$ 1.234,56 do Airbnb hoje' } })
  fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))
  fireEvent.change(await screen.findByLabelText('Descrição'), { target: { value: 'Repasse revisado' } })
  fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'Hospedagem' } })
  fireEvent.change(screen.getByLabelText('Pagamento'), { target: { value: 'dinheiro' } })
  view.rerender(<ChatProvider><div>Relatório</div></ChatProvider>)
  view.rerender(<ChatProvider><Chat /></ChatProvider>)
  expect(screen.getByLabelText('Descrição')).toHaveValue('Repasse revisado')
  expect(financeService.saveTransactions).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }))
  await waitFor(() => expect(financeService.saveTransactions).toHaveBeenCalledWith([
    expect.objectContaining({ description: 'Repasse revisado', category: 'Hospedagem', amount: 1234.56, paymentMethod: 'dinheiro' })
  ]))
})

it('permite lançar por toque digitando só o valor e cancelar sem gravar', async () => {
  vi.clearAllMocks()
  render(<ChatProvider><Chat /></ChatProvider>)
  fireEvent.click(screen.getByRole('button', { name: 'Criar entrada' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Repasse Airbnb' }))
  fireEvent.click(screen.getByRole('button', { name: 'Amanhã' }))
  fireEvent.change(screen.getByLabelText('Valor (R$)'), { target: { value: '230.17' } })
  expect(screen.getByLabelText('Categoria')).toHaveValue('Reserva')
  expect(screen.getByLabelText('Situação')).toHaveValue('forecast')
  expect(screen.getByRole('button', { name: 'Confirmar' })).toBeEnabled()
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(await screen.findByText('Ação cancelada.')).toBeVisible()
  expect(financeService.saveTransactions).not.toHaveBeenCalled()
})
