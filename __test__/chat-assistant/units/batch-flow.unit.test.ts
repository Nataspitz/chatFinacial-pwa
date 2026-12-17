import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AssistantChatSessionState } from '../../../src/features/chat/assistant'
import { runAtlas } from '../../../src/features/chat/brain'
import { totals } from '../../../src/features/chat/brain/ledger/model'
import { cashPlanningMovementsService } from '../../../src/services/cash-planning-movements.service'
import { financeService } from '../../../src/services/finance.service'
import { transactionSettingsService } from '../../../src/services/transaction-settings.service'
import { DEFAULT_TRANSACTION_SETTINGS } from '../../../src/types/transaction-settings.types'
import { buildTransaction } from '../../report/mocks/transactions.mock'

vi.mock('../../../src/services/finance.service', () => ({
  financeService: { getTransactions: vi.fn(), saveCategory: vi.fn(), saveTransactions: vi.fn() }
}))
vi.mock('../../../src/services/transaction-settings.service', () => ({
  transactionSettingsService: { getSettings: vi.fn() }
}))
vi.mock('../../../src/services/cash-planning-movements.service', () => ({
  cashPlanningMovementsService: { applyAutomaticRulesForIncome: vi.fn() }
}))

const referenceDate = new Date(2026, 11, 17, 12)
const complete = 'Hoje recebi 412,35 do Airbnb e paguei 86,47 de limpeza no Pix'
const send = (message: string, session: AssistantChatSessionState | null = null, lockedBefore?: string) =>
  runAtlas({ userId: 'qa', referenceDate, message, session, lockedBefore })

function expectNoWrites() {
  expect(financeService.saveCategory).not.toHaveBeenCalled()
  expect(financeService.saveTransactions).not.toHaveBeenCalled()
  expect(cashPlanningMovementsService.applyAutomaticRulesForIncome).not.toHaveBeenCalled()
}

describe('Atlas · conversa com vários lançamentos', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(referenceDate)
    vi.resetAllMocks()
    vi.mocked(financeService.getTransactions).mockResolvedValue([])
    vi.mocked(financeService.saveCategory).mockResolvedValue(undefined)
    vi.mocked(financeService.saveTransactions).mockResolvedValue(undefined)
    vi.mocked(transactionSettingsService.getSettings).mockResolvedValue(DEFAULT_TRANSACTION_SETTINGS)
    vi.mocked(cashPlanningMovementsService.applyAutomaticRulesForIncome).mockResolvedValue(undefined)
  })
  afterEach(() => { vi.useRealTimers() })

  it('pede o valor do item incompleto, aceita uma consulta no meio e salva uma única vez', async () => {
    const first = await send('Recebi 412,35 do Airbnb hoje; paguei limpeza hoje; recebi 230,17 do Booking amanhã')
    expect(first.response.type).toBe('batch_draft')
    expect(first.response.message).toMatch(/valor|quanto/i)
    expect(first.response.message).toMatch(/2|segund|limpeza/i)
    const initial = first.session!.batch!.items
    expect(initial).toHaveLength(3)
    expect(initial[1].amount).toBeUndefined()

    const incomplete = await send('confirmar lote', first.session)
    expect(incomplete.session?.batch?.items).toEqual(initial)
    const query = await send('resumo', incomplete.session)
    expect(query.response.type).toBe('summary')
    expect(query.session?.batch?.items).toEqual(initial)
    const answer = await send('86,47 no pix', query.session)
    expect(answer.session?.batch?.items).toEqual([
      initial[0], { ...initial[1], amount: 86.47, paymentMethod: 'pix' }, initial[2]
    ])
    expect(totals(answer.session!.batch!.items, '2026-12-17')).toEqual([
      { income: 412.35, expense: 86.47, result: 325.88 },
      { income: 230.17, expense: 0, result: 230.17 }
    ])
    expectNoWrites()

    const saved = await send('confirmar lote', answer.session)
    expect(saved.session?.batch).toBeFalsy()
    expect(financeService.saveTransactions).toHaveBeenCalledTimes(1)
    const [transactions, owner] = vi.mocked(financeService.saveTransactions).mock.calls[0]
    expect(owner).toBe('qa')
    expect(transactions).toMatchObject([
      { type: 'entrada', amount: 412.35, date: '2026-12-17', isConfirmed: true },
      { type: 'saida', amount: 86.47, date: '2026-12-17', isConfirmed: true, paymentMethod: 'pix' },
      { type: 'entrada', amount: 230.17, date: '2026-12-18', isConfirmed: false }
    ])
    expect(new Set(transactions.map(item => item.id)).size).toBe(3)
    expect(cashPlanningMovementsService.applyAutomaticRulesForIncome).toHaveBeenCalledExactlyOnceWith(transactions[0])
    await send('confirmar lote', saved.session)
    expect(financeService.saveTransactions).toHaveBeenCalledTimes(1)
  })

  it('corrige valor por posição e pagamento por descrição sem trocar os demais dados', async () => {
    const start = await send(complete)
    const [income, expense] = start.session!.batch!.items
    const price = await send('a segunda foi 90', start.session)
    const payment = await send('a limpeza foi no débito', price.session)
    expect(payment.session?.batch?.items).toEqual([income, { ...expense, amount: 90, paymentMethod: 'debito' }])
    const undo = await send('desfazer', payment.session)
    expect(undo.session?.batch?.items).toEqual(price.session?.batch?.items)
    expectNoWrites()
  })

  it('solicita a data ausente e só aplica a todos quando solicitado', async () => {
    const start = await send('Recebi 500 do Airbnb; paguei 60 de limpeza')
    expect(start.response.message).toMatch(/dia|quando|data/i)
    const first = await send('hoje', start.session)
    expect(first.session?.batch?.items[0].date).toBe('2026-12-17')
    expect(first.session?.batch?.items[1].date).toBeUndefined()
    const all = await send('ontem em todos', first.session)
    expect(all.session?.batch?.items.map(item => item.date)).toEqual(['2026-12-16', '2026-12-16'])
    expectNoWrites()
  })

  it('adiciona e remove um item sem renumerar os identificadores e desfaz a remoção', async () => {
    const start = await send(complete)
    const added = await send('adicionar saída 15 café hoje', start.session)
    const items = added.session!.batch!.items
    expect(items).toHaveLength(3)
    expect(items.slice(0, 2)).toEqual(start.session?.batch?.items)
    expect(items[2]).toMatchObject({ type: 'expense', amount: 15, date: '2026-12-17' })
    const removed = await send('remova a primeira', added.session)
    expect(removed.session?.batch?.items).toEqual(items.slice(1))
    const undo = await send('desfazer', removed.session)
    expect(undo.session?.batch?.items).toEqual(items)
    const cancelled = await send('cancelar', undo.session)
    expect(cancelled.session?.batch).toBeFalsy()
    await send('confirmar lote', cancelled.session)
    expectNoWrites()
  })

  it('pede esclarecimento se duas descrições combinam com a correção', async () => {
    const start = await send('Hoje paguei 80 de limpeza e paguei 60 de limpeza')
    const edit = await send('a limpeza foi no débito', start.session)
    expect(edit.response.type).toBe('batch_draft')
    expect(edit.session?.batch?.items).toEqual(start.session?.batch?.items)
    expect(edit.session?.batch?.choice?.ids).toHaveLength(2)
    const selected = await send('2', edit.session)
    expect(selected.session?.batch?.items).toMatchObject([
      { amount: 80, paymentMethod: 'pix' }, { amount: 60, paymentMethod: 'debito' }
    ])
    expectNoWrites()
  })

  it('recupera a data inválida sem descartar o restante da linha', async () => {
    const start = await send('Recebi 412,35 do Airbnb hoje; paguei 86,47 de limpeza no Pix em 31/02')
    expect(start.response.message).toMatch(/inválida/i)
    const [first, second] = start.session!.batch!.items
    const fixed = await send('17/12', start.session)
    expect(fixed.session?.batch?.items).toMatchObject([first, { ...second, date: '2026-12-17', dateError: undefined }])
    expectNoWrites()
  })

  it('não grava se a confirmação for ambígua, o período estiver bloqueado ou a sessão for de outra conta', async () => {
    const start = await send(complete)
    const vague = await send('sim', start.session)
    expect(vague.session?.batch?.items).toEqual(start.session?.batch?.items)
    const locked = await send('confirmar lote', start.session, '2026-12-18')
    expect(locked.response.message).toMatch(/auditoria|bloquead|fechad/i)
    expect(locked.session?.batch?.items).toEqual(start.session?.batch?.items)
    const other = await runAtlas({ userId: 'outra', message: 'confirmar lote', session: start.session, referenceDate })
    expect(other.session?.batch).toBeFalsy()
    vi.advanceTimersByTime(31 * 60 * 1000)
    const expired = await send('confirmar lote', start.session)
    expect(expired.session?.batch).toBeFalsy()
    expectNoWrites()
  })

  it('exige confirmação reforçada se o histórico já tiver o mesmo lançamento', async () => {
    vi.mocked(financeService.getTransactions).mockResolvedValue([
      buildTransaction({ type: 'saida', amount: 86.47, date: '2026-12-17', description: 'Limpeza' })
    ])
    const start = await send(complete)
    const warning = await send('confirmar lote', start.session)
    expect(warning.session?.batch?.items).toEqual(start.session?.batch?.items)
    expectNoWrites()
    await send('confirmar mesmo assim', warning.session)
    expect(financeService.saveTransactions).toHaveBeenCalledTimes(1)
  })

  it('detecta repetição interna e exige nova revisão quando o lote muda', async () => {
    const start = await send('Hoje paguei 80 de limpeza e paguei 80 de limpeza')
    const warning = await send('confirmar mesmo assim', start.session)
    expect(warning.response.message).toMatch(/duplicidade/i)
    const changed = await send('item 2 no débito', warning.session)
    expect(changed.session?.batch?.items[1].paymentMethod).toBe('debito')
    const secondWarning = await send('confirmar mesmo assim', changed.session)
    expect(secondWarning.response.message).toMatch(/duplicidade/i)
    expectNoWrites()
  })

  it('bloqueia o lote inteiro se uma forma de pagamento exigir parcelas', async () => {
    vi.mocked(transactionSettingsService.getSettings).mockResolvedValue({
      ...DEFAULT_TRANSACTION_SETTINGS, allowCreditWithoutInstallments: false
    })
    const start = await send('Hoje recebi 500 do Airbnb e paguei 100 de luz no crédito')
    const blocked = await send('confirmar lote', start.session)
    expect(blocked.response.message).toMatch(/parcelas/i)
    expect(blocked.session?.batch?.focus).toBe(start.session?.batch?.items[1].id)
    expectNoWrites()
    const corrected = await send('item 2 no pix', blocked.session)
    await send('confirmar lote', corrected.session)
    expect(financeService.saveTransactions).toHaveBeenCalledTimes(1)
  })

  it('preserva os itens quando não é possível verificar o histórico', async () => {
    vi.mocked(financeService.getTransactions).mockRejectedValueOnce(new Error('Sem conexão'))
    const start = await send(complete)
    const failed = await send('confirmar lote', start.session)
    expect(failed.session?.batch?.items).toEqual(start.session?.batch?.items)
    expect(failed.response.message).toMatch(/histórico/i)
    expectNoWrites()
  })

  it('preserva o rascunho depois de uma falha de gravação e não executa regras automáticas', async () => {
    vi.mocked(financeService.saveTransactions).mockRejectedValueOnce(new Error('Falha simulada'))
    const start = await send(complete)
    const failed = await send('confirmar lote', start.session)
    expect(failed.response.type).toBe('batch_draft')
    expect(failed.session?.batch?.items).toEqual(start.session?.batch?.items)
    expect(financeService.saveTransactions).toHaveBeenCalledTimes(1)
    expect(cashPlanningMovementsService.applyAutomaticRulesForIncome).not.toHaveBeenCalled()
  })

  it('confere os identificadores antes de reenviar quando a resposta do banco se perde', async () => {
    vi.mocked(financeService.saveTransactions).mockRejectedValueOnce(new Error('Sem resposta'))
    const start = await send(complete)
    const failed = await send('confirmar lote', start.session)
    const [rows] = vi.mocked(financeService.saveTransactions).mock.calls[0]
    vi.mocked(financeService.getTransactions).mockResolvedValue([rows[0]])
    const partial = await send('confirmar lote', failed.session)
    expect(partial.session?.batch?.items).toEqual(start.session?.batch?.items)
    vi.mocked(financeService.getTransactions).mockResolvedValue(rows)
    const alreadySaved = await send('confirmar lote', partial.session)
    expect(alreadySaved.session?.batch).toBeFalsy()
    expect(financeService.saveTransactions).toHaveBeenCalledTimes(1)
    expect(cashPlanningMovementsService.applyAutomaticRulesForIncome).not.toHaveBeenCalled()
  })

  it('não oferece reenvio do lote se o erro acontecer depois da gravação', async () => {
    vi.mocked(cashPlanningMovementsService.applyAutomaticRulesForIncome).mockRejectedValueOnce(new Error('Falha simulada'))
    const start = await send(complete)
    const saved = await send('confirmar lote', start.session)
    expect(saved.session?.batch).toBeFalsy()
    expect(saved.response.message).toMatch(/planejamento/i)
    await send('confirmar lote', saved.session)
    expect(financeService.saveTransactions).toHaveBeenCalledTimes(1)
  })

  it('mistura ações por toque e resposta de texto para completar a linha em foco', async () => {
    const params = { userId: 'qa', referenceDate, message: '' }
    const start = await runAtlas({ ...params, session: null }, { kind: 'batch' })
    const [first, second] = start.session!.batch!.items
    const edited = await runAtlas({ ...params, session: start.session }, {
      kind: 'batch', edit: {
        op: 'update', ids: [second.id], patch: { type: 'income', description: 'Reserva', date: '2026-12-17' }
      }
    })
    expect(edited.session?.batch?.focus).toBe(second.id)
    const response = await send('500,15', edited.session)
    expect(response.session?.batch?.items).toMatchObject([
      first, { id: second.id, description: 'Reserva', amount: 500.15 }
    ])
    expect(response.session?.batch?.focus).toBe(first.id)
    expectNoWrites()
  })
})
