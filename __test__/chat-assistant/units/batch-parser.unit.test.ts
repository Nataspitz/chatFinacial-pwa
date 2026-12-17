import { describe, expect, it } from 'vitest'
import { parseBatch, parseItem } from '../../../src/features/chat/brain/batch'

const now = new Date(2026, 11, 17, 12)

describe('Atlas · interpretação de vários lançamentos', () => {
  it('separa entrada de saída na mesma frase, sem trocar valor, descrição, categoria ou pagamento', () => {
    const items = parseBatch('Hoje recebi R$ 1.234,56 do Airbnb e paguei 80 de limpeza no Pix', now)
    expect(items).toMatchObject([
      { type: 'income', amount: 1234.56, date: '2026-12-17', categoryHint: 'Reserva', description: expect.stringMatching(/airbnb/i) },
      { type: 'expense', amount: 80, date: '2026-12-17', categoryHint: 'Limpeza', description: expect.stringMatching(/limpeza/i), paymentMethod: 'pix' }
    ])
  })

  it('usa o cabeçalho como contexto e conserva o item que ainda não tem valor', () => {
    const items = parseBatch('Saídas de ontem: mercado 30,50; gasolina 100; luz', now)
    expect(items.map(item => item.type)).toEqual(['expense', 'expense', 'expense'])
    expect(items.map(item => item.date)).toEqual(['2026-12-16', '2026-12-16', '2026-12-16'])
    expect(items.map(item => item.amount)).toEqual([30.5, 100, undefined])
    expect(items[2].description).toMatch(/luz/i)
  })

  it('preserva as datas e formas de pagamento individuais de um texto colado', () => {
    const items = parseBatch('Recebi 500 de hospedagem ontem por Pix\r\nPaguei 75,90 de mercado hoje em dinheiro\nEntrada de 120 do Booking amanhã', now)
    expect(items).toMatchObject([
      { type: 'income', amount: 500, date: '2026-12-16', paymentMethod: 'pix' },
      { type: 'expense', amount: 75.9, date: '2026-12-17', paymentMethod: 'dinheiro' },
      { type: 'income', amount: 120, date: '2026-12-18' }
    ])
  })

  it('distingue vírgulas de separação das casas decimais', () => {
    const items = parseBatch('Recebi 412,35 do Airbnb, paguei 86,47 de limpeza, recebi 230,17 do Booking', now)
    expect(items.map(item => item.amount)).toEqual([412.35, 86.47, 230.17])
  })

  it('não leva a data do último item para uma linha anterior sem data', () => {
    const items = parseBatch('Recebi 500 do Airbnb\nPaguei 75 de luz hoje', now)
    expect(items.map(item => item.date)).toEqual([undefined, '2026-12-17'])
  })

  it('aplica o contexto final compartilhado sem apagar exceções individuais', () => {
    const items = parseBatch('Recebi 500 do Airbnb ontem em dinheiro; paguei 75 de luz; tudo hoje no Pix', now)
    expect(items).toMatchObject([
      { type: 'income', amount: 500, date: '2026-12-16', paymentMethod: 'dinheiro' },
      { type: 'expense', amount: 75, date: '2026-12-17', paymentMethod: 'pix' }
    ])
  })

  it('entende um valor por extenso em cada item e a data comum no fim', () => {
    const items = parseBatch('Recebi quinhentos reais do Booking e duzentos do Airbnb hoje', now)
    expect(items).toMatchObject([
      { type: 'income', amount: 500, date: '2026-12-17', description: expect.stringMatching(/booking/i) },
      { type: 'income', amount: 200, date: '2026-12-17', description: expect.stringMatching(/airbnb/i) }
    ])
  })

  it('isola o erro de data e evita transformar o dia em valor', () => {
    const [first, second] = parseBatch('entrada 120 reserva; saída limpeza 31/02', now)
    expect(first).toMatchObject({ type: 'income', amount: 120 })
    expect(first.date).toBeUndefined()
    expect(first.dateError).toBeUndefined()
    expect(second.description).toMatch(/limpeza/i)
    expect(second.dateError).toBeTruthy()
    expect(second.date).toBeUndefined()
    expect(second.amount).toBeUndefined()
  })

  it.each([
    'Quanto recebi do Airbnb e quanto paguei de limpeza hoje?',
    'Comparar entradas e saídas de 01/12 até 17/12',
    'Liste as entradas de R$ 100 e R$ 200',
    'Recebi R$ 1.234,56 do Airbnb hoje',
    'Paguei cento e vinte e três reais e quarenta e cinco centavos de mercado',
    'Paguei 50 de limpeza e manutenção hoje'
  ])('não abre lote para consulta ou lançamento único — %s', input => {
    expect(parseBatch(input, now)).toEqual([])
  })
})

describe('Atlas · fragmentos de resposta', () => {
  it.each([
    ['80,50', 80.5],
    ['R$ 1.234,56', 1234.56],
    ['cento e vinte e três reais e quarenta e cinco centavos', 123.45],
    ['dois mil e cinquenta', 2050],
    ['vinte e cinco', 25]
  ] as const)('lê o valor de "%s" sem adivinhar os outros campos', (input, amount) => {
    const fragment = parseItem(input, now)
    expect(fragment.amount).toBe(amount)
    expect(fragment.type).toBeUndefined()
    expect(fragment.date).toBeUndefined()
    expect(fragment.description).toBeUndefined()
  })

  it('não confunde uma resposta curta com a descrição do lançamento', () => {
    const payment = parseItem('dinheiro', now)
    expect(payment.paymentMethod).toBe('dinheiro')
    expect(payment.description).toBeUndefined()
    const date = parseItem('17/12/2026', now)
    expect(date.date).toBe('2026-12-17')
    expect(date.amount).toBeUndefined()
    expect(date.description).toBeUndefined()
  })

  it('mantém o número do chalé e aplica a categoria explícita no lugar da sugestão', () => {
    const item = parseItem('Recebi R$ 1.500,25 do Airbnb chalé 3 em 29/02/2024 categoria Hospedagem', now)
    expect(item).toMatchObject({
      type: 'income', amount: 1500.25, description: 'Airbnb chalé 3', date: '2024-02-29', categoryHint: 'Hospedagem'
    })
  })

  it('deixa indefinido o valor quando o usuário cita dois preços alternativos', () => {
    expect(parseItem('paguei 80 ou 90 de internet', now).amount).toBeUndefined()
    expect(parseItem('saída de 0 reais', now).amount).toBeUndefined()
  })
})
