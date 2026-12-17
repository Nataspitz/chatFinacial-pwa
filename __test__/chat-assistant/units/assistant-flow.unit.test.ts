import { beforeEach, describe, expect, it, vi } from 'vitest'
import { handleChatMessage } from '../../../src/features/chat/assistant'
import type { AssistantChatSessionState } from '../../../src/features/chat/assistant'
import { financeService } from '../../../src/services/finance.service'
import type { Transaction } from '../../../src/types/transaction.types'

vi.mock('../../../src/services/transaction-settings.service', () => ({
  transactionSettingsService: {
    getSettings: vi.fn(async () => ({ defaultConfirmedSaida: false, defaultConfirmedEntrada: true }))
  }
}))

vi.mock('../../../src/services/finance.service', () => ({
  financeService: {
    getTransactions: vi.fn(),
    saveCategory: vi.fn(),
    saveTransactions: vi.fn()
  }
}))

const referenceDate = new Date(2026, 4, 12)

const transactionsFixture: Transaction[] = [
  {
    id: 'tx-1',
    type: 'saida',
    category: 'Internet',
    amount: 70,
    description: 'internet casa',
    date: '2026-05-10',
    isConfirmed: true,
    isMonthlyCost: false,
    paymentMethod: 'pix',
    installmentGroupId: null,
    installmentNumber: 1,
    installmentCount: 1,
    totalAmount: 70,
    isInstallment: false
  },
  {
    id: 'tx-2',
    type: 'saida',
    category: 'Mercado',
    amount: 90,
    description: 'mercado',
    date: '2026-05-12',
    isConfirmed: true,
    isMonthlyCost: false,
    paymentMethod: 'pix',
    installmentGroupId: null,
    installmentNumber: 1,
    installmentCount: 1,
    totalAmount: 90,
    isInstallment: false
  }
]

describe('assistant flow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(financeService.getTransactions).mockResolvedValue(transactionsFixture)
    vi.mocked(financeService.saveCategory).mockResolvedValue(undefined)
    vi.mocked(financeService.saveTransactions).mockResolvedValue(undefined)
  })

  it('pede periodo quando falta em listagem e continua no turno seguinte', async () => {
    const first = await handleChatMessage({
      userId: 'user-1',
      message: 'quero listar transacoes',
      session: null,
      referenceDate
    })

    expect(first.response.type).toBe('question')

    const second = await handleChatMessage({
      userId: 'user-1',
      message: 'maio de 2026',
      session: first.session,
      referenceDate
    })

    expect(second.response.type).toBe('transactions_list')
    if (second.response.type === 'transactions_list') {
      expect(second.response.period?.start).toBe('2026-05-01')
      expect(second.response.period?.end).toBe('2026-05-31')
    }
  })

  it('usa contexto para "so as de internet"', async () => {
    const start = await handleChatMessage({
      userId: 'user-1',
      message: 'listar transacoes de maio de 2026',
      session: null,
      referenceDate
    })

    const follow = await handleChatMessage({
      userId: 'user-1',
      message: 'so as de internet',
      session: start.session,
      referenceDate
    })

    expect(follow.response.type).toBe('transactions_list')
    if (follow.response.type === 'transactions_list') {
      expect(follow.response.data).toHaveLength(1)
      expect(follow.response.data[0].category).toBe('Internet')
    }
  })

  it('aplica contexto anterior quando usuario diz "dia 12"', async () => {
    const start = await handleChatMessage({
      userId: 'user-1',
      message: 'listar transacoes de maio de 2026',
      session: null,
      referenceDate
    })

    const follow = await handleChatMessage({
      userId: 'user-1',
      message: 'dia 12',
      session: start.session,
      referenceDate
    })

    expect(follow.response.type).toBe('transactions_list')
    if (follow.response.type === 'transactions_list') {
      expect(follow.response.period?.start).toBe('2026-05-12')
      expect(follow.response.period?.end).toBe('2026-05-12')
    }
  })

  it('gera draft e confirma criacao', async () => {
    const draftResult = await handleChatMessage({
      userId: 'user-1',
      message: 'gastei 50 no mercado ontem',
      session: null,
      referenceDate
    })

    expect(draftResult.response.type).toBe('transaction_draft')

    const confirmed = await handleChatMessage({
      userId: 'user-1',
      message: 'confirmar',
      session: draftResult.session as AssistantChatSessionState,
      referenceDate
    })

    expect(vi.mocked(financeService.saveTransactions)).toHaveBeenCalledTimes(1)
    const savedTransactions = vi.mocked(financeService.saveTransactions).mock.calls[0]?.[0] as Transaction[]
    expect(savedTransactions[0]).toMatchObject({ isConfirmed: false, confirmedAt: null })
    expect(savedTransactions[0].category).toBe('Mercado')
    expect(vi.mocked(financeService.saveCategory)).toHaveBeenCalledWith('Mercado', 'saida')
    expect(confirmed.response.type).toBe('text')
  })

  it('separa perguntas e previsões mesmo durante um cadastro', async () => {
    const ask = (message: string, session: AssistantChatSessionState | null = null) =>
      handleChatMessage({ userId: 'user-1', message, session, referenceDate: new Date(2026, 11, 17) })
    const entry = { ...transactionsFixture[0], type: 'entrada' as const, date: '2026-12-17', amount: 412.35 }
    vi.mocked(financeService.getTransactions).mockResolvedValue([
      entry,
      { ...entry, type: 'saida', amount: 86.47 },
      { ...entry, date: '2026-12-28', amount: 230.17, isConfirmed: false },
      { ...entry, amount: 120.05, date: '2026-11-30' },
      { ...entry, status: 'refunded' }
    ])
    const monthly = await ask('Ver resumo do mês')
    expect(monthly.response).toMatchObject({ type: 'summary', data: { balance: expect.closeTo(325.88) } })
    const compare = await ask('comparar desse periodo', monthly.session)
    expect(compare.response).toMatchObject({ forecast: { balance: 230.17 }, data: { balance: expect.closeTo(325.88) } })
    const pending = await ask('criar entrada')
    const query = await ask('quanto entrou confirmado em dezembro sem os lançamentos futuros?', pending.session)
    expect(query.response).toMatchObject({ type: 'summary', data: { incomeTotal: 412.35, expenseTotal: 0 } })
    expect(query.session).toMatchObject({ pendingIntent: 'create_transaction', pendingSlot: 'amount', slots: pending.session?.slots })
    const comparison = await ask('comparar desse periodo', query.session)
    expect(comparison.response).toMatchObject({ type: 'summary', data: { incomeTotal: 412.35 }, forecast: { incomeTotal: 230.17 } })
    expect(vi.mocked(financeService.saveTransactions)).not.toHaveBeenCalled()
  })

  it('preserva a descrição e o valor ao corrigir uma data inválida', async () => {
    const ask = (message: string, session: AssistantChatSessionState | null = null) =>
      handleChatMessage({ userId: 'user-1', message, session, referenceDate })
    const start = await ask('criar entrada')
    const value = await ask('412,35', start.session)
    expect(value.response).toMatchObject({ missingSlot: 'description' })
    const description = await ask('Repasse Airbnb', value.session)
    const invalid = await ask('31/02', description.session)
    expect(invalid.response.message).toContain('Data inválida')
    const final = await ask('12/05', invalid.session)
    expect(final.response).toMatchObject({ type: 'transaction_draft', draft: {
      amount: 412.35, description: 'Repasse Airbnb', categoryHint: 'Reserva', date: '2026-05-12'
    } })
  })

  it('cancela draft sem salvar transacao', async () => {
    const draftResult = await handleChatMessage({
      userId: 'user-1',
      message: 'recebi 500 de salario hoje',
      session: null,
      referenceDate
    })

    expect(draftResult.response.type).toBe('transaction_draft')

    const cancelled = await handleChatMessage({
      userId: 'user-1',
      message: 'cancelar',
      session: draftResult.session as AssistantChatSessionState,
      referenceDate
    })

    expect(vi.mocked(financeService.saveTransactions)).not.toHaveBeenCalled()
    expect(cancelled.response.message.toLowerCase()).toContain('cancelada')
  })

  it('retorna fallback util para texto desconhecido', async () => {
    const response = await handleChatMessage({
      userId: 'user-1',
      message: 'asdf qualquer coisa nada a ver',
      session: null,
      referenceDate
    })

    expect(response.response.type).toBe('text')
    expect(response.response.message.toLowerCase()).toContain('posso te ajudar')
  })
})
