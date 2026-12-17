import { describe, expect, it, vi, beforeEach } from 'vitest'
import { financeService } from '../../../src/services/finance.service'
import { runAtlas, transactionMemory, periods, type Command } from '../../../src/features/chat/brain'
import { previousPeriod } from '../../../src/features/chat/brain/periods'
import { buildTransaction } from '../../report/mocks/transactions.mock'
import type { AssistantChatSessionState } from '../../../src/features/chat/assistant'

vi.mock('../../../src/services/finance.service', () => ({
  financeService: { getTransactions: vi.fn(), saveTransactions: vi.fn(), saveCategory: vi.fn() }
}))
const referenceDate = new Date(2026, 2, 31)
const month = periods(referenceDate)[0]
const send = (message: string, session: AssistantChatSessionState | null = null, command?: Command) =>
  runAtlas({ userId: 'qa', referenceDate, message, session }, command)
const cleaning = buildTransaction({ type: 'saida', amount: 86.47, date: '2026-03-31', category: 'Limpeza', description: 'Limpeza do chalé' })

describe('Atlas por toque', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(financeService.getTransactions).mockResolvedValue([
      cleaning, { ...cleaning, date: '2026-02-20', amount: 65 },
      { ...cleaning, isConfirmed: false, amount: 200 },
      { ...cleaning, category: 'Outra', description: 'Limpeza', amount: 100 }
    ])
  })

  it('compara meses completos mesmo em 31 de março, sem confundir categoria e descrição', async () => {
    const { response } = await send('', null, {
      kind: 'query', view: 'summary', filters: { period: month, exactCategory: 'Limpeza', comparePrevious: true }
    })
    expect(response).toMatchObject({ type: 'summary', data: { balance: -86.47 }, previous: {
      period: { start: '2026-02-01', end: '2026-02-28' }, balance: -65
    } })
    expect(financeService.getTransactions).toHaveBeenCalledTimes(1)
    expect(previousPeriod({ start: '2026-01-01', end: '2026-01-07' })).toEqual({ start: '2025-12-25', end: '2025-12-31' })
  })

  it('lembra padrões válidos e alerta sobre duplicação, sem salvar a cópia', async () => {
    const memory = transactionMemory([cleaning, { ...cleaning, date: '2026-03-15' },
      { ...cleaning, status: 'canceled' }, { ...cleaning, isInstallment: true }, { ...cleaning, isMonthlyCost: true }])
    expect(memory.frequent).toHaveLength(1)
    expect(memory.frequent[0].count).toBe(2)
    const { session } = await send('', null, { kind: 'write', type: 'expense', repeat: memory.frequent[0].suggestion })
    expect(memory.duplicate(session!.draft!)).toBe(true)
    expect(financeService.saveTransactions).not.toHaveBeenCalled()
    const otherUser = await runAtlas({ userId: 'other', message: 'confirmar', session })
    expect(otherUser.session?.draft).toBeFalsy()
    expect(financeService.saveTransactions).not.toHaveBeenCalled()
  })

  it('combina toques e respostas curtas e preserva o rascunho durante consultas', async () => {
    const opened = await send('nova entrada')
    const amount = await send('R$ 1234,56', opened.session)
    const date = await send('amanhã', amount.session)
    const edit = await send('descrição: Reserva A', date.session)
    const query = await send('resumo', edit.session)
    expect(query.response.type).toBe('summary')
    expect(query.session?.draft).toMatchObject({ date: '2026-04-01', amount: 1234.56, description: 'Reserva A' })
    expect(financeService.saveTransactions).not.toHaveBeenCalled()
  })
})
