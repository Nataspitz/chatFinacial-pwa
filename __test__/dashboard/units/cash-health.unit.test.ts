import { describe, expect, it } from 'vitest'
import { calculateCashHealth } from '../../../src/pages/Dashboard/cash-health'
import { buildNormalizedTransaction } from '../mocks/normalized-transaction.mock'

const entry = (date: string, amount: number) => buildNormalizedTransaction(date, { amount })
const expense = (date: string, amount: number) => buildNormalizedTransaction(date, { type: 'saida', amount })
const input = {
  mode: 'monthly' as const, year: 2026, month: 4, today: '2026-04-17',
  baseDate: '2025-01-01', baseAmount: 1000,
  transactions: [
    entry('2026-03-02', 100), entry('2026-03-25', 100), expense('2026-03-28', 400),
    entry('2026-04-05', 150), expense('2026-04-12', 50),
    entry('2026-04-23', 800),
    { ...entry('2026-04-08', 900), isConfirmed: false },
    { ...entry('2026-04-09', 600), status: 'refunded' }
  ]
}

describe('Saúde do caixa', () => {
  it('usa o mês encerrado para a queima e o mesmo dia do mês anterior para crescimento', () => {
    expect(calculateCashHealth(input)).toMatchObject({
      cash: 900, cashChange: 100, closedEnd: '2026-03-31', burn: 200,
      runway: 4.5, previousEnd: '2026-03-17', growth: 50
    })
  })

  it('usa o fechamento selecionado e não divide por entrada anterior zero', () => {
    expect(calculateCashHealth({ ...input, month: 3 })).toMatchObject({
      cash: 800, cashChange: -200, burn: 200, runway: 4, growth: null, previousEnd: '2026-02-28'
    })
    expect(calculateCashHealth({ ...input, month: 5 })).toBeNull()
  })

  it('compara os anos até a mesma data e mantém a queima mensal', () => {
    expect(calculateCashHealth({ ...input, mode: 'annual', transactions: [
      ...input.transactions, entry('2025-03-03', 700), entry('2025-10-03', 200)
    ] })).toMatchObject({ cashChange: -100, burn: 200, growth: -50, previousEnd: '2025-04-17' })
  })

  it('respeita recorrências encerradas e não projeta autonomia quando há geração', () => {
    const cost = { ...expense('2026-01-31', 100.15), isMonthlyCost: true, monthlyEndDate: '2026-02-28' }
    expect(calculateCashHealth({ ...input, transactions: [cost, entry('2026-03-01', 250.15)] }))
      .toMatchObject({ cash: 1049.85, burn: -250.15, runway: null })
  })

  it('usa dezembro anterior em janeiro e considera o último dia do mês', () => {
    const result = calculateCashHealth({
      ...input, month: 1, today: '2026-01-15',
      transactions: [entry('2025-12-01', 500), expense('2025-12-31', 700), entry('2026-01-15', 300)]
    })
    expect(result).toMatchObject({ cash: 1100, cashChange: 300, burn: 200, runway: 5.5, growth: -40 })
  })

  it('trata saldo negativo, queima nula e saldo desconhecido separadamente', () => {
    expect(calculateCashHealth({ ...input, baseAmount: 0 })?.runway).toBe(0)
    expect(calculateCashHealth({ ...input, transactions: [] })).toMatchObject({ burn: 0, runway: null })
    expect(calculateCashHealth({ ...input, baseAmount: null })).toMatchObject({ cash: null, runway: null })
  })
})
