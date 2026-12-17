import { beforeEach, describe, expect, it, vi } from 'vitest'
import { runAtlas } from '../../../src/features/chat/brain'
import type { AssistantChatSessionState } from '../../../src/features/chat/assistant'
import { interpretation, type Interpretation } from '../../../src/features/chat/brain/interpretation'
import { financeService } from '../../../src/services/finance.service'

vi.mock('../../../src/services/finance.service', () => ({
  financeService: { getTransactions: vi.fn(async () => []), saveTransactions: vi.fn() }
}))

const now = new Date(2026, 11, 17, 12)
const send = (message: string, session: AssistantChatSessionState | null = null, adapter?: Interpretation) =>
  runAtlas({ userId: 'qa', message, session, referenceDate: now }, undefined, adapter)

describe('Atlas · contexto e dados incompletos', () => {
  beforeEach(() => { vi.clearAllMocks() })
  it('aceita linguagem informal, valor por extenso e correção antes de responder à data', async () => {
    const first = await send('Caiu uma graninha do Airbnb')
    expect(first.session).toMatchObject({ pendingSlot: 'amount', slots: { description: 'Airbnb', type: 'income' } })
    const value = await send('uns quinhentos reais', first.session)
    expect(value.session).toMatchObject({ pendingSlot: 'date', slots: { amount: 500 } })
    const fix = await send('na verdade foi 550', value.session)
    expect(fix.session?.pendingSlot).toBe('date')
    const complete = await send('ontem no débito', fix.session)
    expect(complete.session?.draft).toMatchObject({
      amount: 550, description: 'Airbnb', categoryHint: 'Reserva', date: '2026-12-16', paymentMethod: 'debito', type: 'income'
    })
    const edit = await send('na verdade foi 580,50 no Pix', complete.session)
    expect(edit.session?.draft).toMatchObject({ amount: 580.5, paymentMethod: 'pix', description: 'Airbnb' })
    expect(financeService.saveTransactions).not.toHaveBeenCalled()
  })
  it('retém os outros campos mesmo se a primeira mensagem tiver data inválida', async () => {
    const attempt = await send('paguei 100 de limpeza em 31/02')
    expect(attempt.response.message).toMatch(/Data inválida/)
    const valid = await send('hoje', attempt.session)
    expect(valid.session?.draft).toMatchObject({ type: 'expense', description: 'limpeza', date: '2026-12-17', amount: 100 })
    const unsure = await send('confirmar?', valid.session)
    expect(unsure.session?.draft).toEqual(valid.session?.draft)
    expect(financeService.saveTransactions).not.toHaveBeenCalled()
  })
  it('muda só o filtro mencionado e mantém o lote ao consultar', async () => {
    const batch = await send('recebi 200 hoje de João e paguei 80 hoje de limpeza')
    const q = await send('quanto entrou em novembro?', batch.session)
    const forecast = await send('e os previstos?', q.session)
    expect(forecast.session?.lastFilters).toMatchObject({ period: { start: '2026-11-01' }, type: 'income', scope: 'forecast' })
    const month = await send('e em dezembro?', forecast.session)
    expect(month.session?.lastFilters).toMatchObject({ period: { start: '2026-12-01' }, type: 'income', scope: 'forecast' })
    const prev = await send('compare com o mês anterior', month.session)
    expect(prev.response).toMatchObject({ type: 'summary', previous: { period: { start: '2026-11-01' } } })
    expect(prev.session?.batch).toEqual(batch.session?.batch)
    expect(financeService.saveTransactions).not.toHaveBeenCalled()
  })
  it('converte um cartão em lote e recebe alterações pontuais com acentos e maiúsculas', async () => {
    const card = await send('recebi 300 de João hoje')
    const add = await send('vários lançamentos', card.session)
    const types = await send('saída no Pix', add.session)
    const detail = await send('86,47 de limpeza ontem', types.session)
    const rename = await send('descrição do item 2: Chalé do João', detail.session)
    const category = await send('categoria do item 2: Serviços Gerais', rename.session)
    expect(category.session?.batch?.items).toMatchObject([
      { type: 'income', amount: 300, description: 'João' },
      { type: 'expense', amount: 86.47, date: '2026-12-16', paymentMethod: 'pix', description: 'Chalé do João', categoryHint: 'Serviços Gerais' }
    ])
    expect(financeService.saveTransactions).not.toHaveBeenCalled()
  })
  it('cola uma lista no lote vazio e adiciona mais linhas sem perder as anteriores', async () => {
    const open = await send('vários lançamentos')
    const filled = await send('Recebi 100 do João ontem\nPaguei 30 de café hoje', open.session)
    expect(filled.session?.batch?.items).toHaveLength(2)
    const added = await send('adicionar entrada 35 do Pedro hoje\nsaída 90 de luz amanhã', filled.session)
    expect(added.session?.batch?.items.map(item => item.amount)).toEqual([100, 30, 35, 90])
    const undo = await send('desfazer', added.session)
    expect(undo.session?.batch?.items).toEqual(filled.session?.batch?.items)
  })
  it('corrige duas linhas juntas e desfaz as duas sem criar itens extras', async () => {
    const start = await send('recebi 500 do Airbnb e 200 do Booking hoje')
    const edit = await send('a primeira foi 350 e a segunda foi 150', start.session)
    expect(edit.session?.batch?.items.map(row => row.amount)).toEqual([350, 150])
    const undo = await send('desfazer', edit.session)
    expect(undo.session?.batch?.items).toEqual(start.session?.batch?.items)
    const named = await send('o Airbnb foi 350 e o Booking foi 150', undo.session)
    expect(named.session?.batch?.items.map(row => row.amount)).toEqual([350, 150])
    for (const phrase of ['o Airbnb foi 350 na segunda', 'o segundo do Airbnb foi 350', 'a primeira foi 100 e a terceira foi 20']) {
      const ambiguous = await send(phrase, start.session)
      expect(ambiguous.session?.batch?.items).toEqual(start.session?.batch?.items)
      expect(ambiguous.session?.batch?.notice).toBeTruthy()
    }
  })
  it('usa a linha da pergunta, mesmo se o editor estiver em outra linha', async () => {
    const start = await send('recebi 500 de Ana hoje e paguei a limpeza hoje')
    const state = start.session!.batch!
    const focused = await runAtlas({ userId: 'qa', message: '', referenceDate: now, session: start.session },
      { kind: 'batch', edit: { op: 'focus', id: state.items[0].id } })
    expect(focused.response.message).toMatch(/Item 2.*valor/)
    const completed = await send('90', focused.session)
    expect(completed.session?.batch?.items.map(row => row.amount)).toEqual([500, 90])
    const corrected = await send('os dois foram ontem', completed.session)
    expect(corrected.session?.batch?.items.map(row => row.date)).toEqual(['2026-12-16', '2026-12-16'])
  })
  it('respeita o novo valor ao esclarecer qual das duas limpezas corrigir', async () => {
    const start = await send('paguei 50 de limpeza e 70 de limpeza hoje')
    const ambiguous = await send('a limpeza foi 60', start.session)
    expect(ambiguous.session?.batch?.choice).toBeTruthy()
    const result = await send('item 2 foi 80', ambiguous.session)
    expect(result.session?.batch?.items.map(row => row.amount)).toEqual([50, 80])
  })
  it('reconhece que “não lembro quanto foi” indica valor ausente na segunda operação', async () => {
    const open = await send('Hoje recebi 500 do Airbnb e paguei a limpeza mas não lembro quanto foi')
    expect(open.response.message).toMatch(/Item 2.*limpeza.*valor/)
    expect(open.session?.batch?.items[1].description).toBe('limpeza')
    const filled = await send('foi oitenta e cinco reais e cinquenta centavos', open.session)
    expect(filled.session?.batch?.items.map(row => row.amount)).toEqual([500, 85.50])
    const query = await send('quanto recebi do Airbnb e quanto paguei de limpeza?', filled.session)
    expect(query.response.type).toBe('summary')
    expect(query.session?.batch).toEqual(filled.session?.batch)
  })
  it('recebe um cabeçalho de entradas depois de abrir o lote pelo atalho', async () => {
    const start = await send('vários lançamentos')
    const result = await send('Entradas de ontem: 100 de João; 200 de Ana', start.session)
    expect(result.session?.batch?.items).toMatchObject([
      { type: 'income', amount: 100, date: '2026-12-16' },
      { type: 'income', amount: 200, date: '2026-12-16' }
    ])
  })
  it('não confunde artigos com preços e oferece botões para dados ausentes', async () => {
    const open = await send('quero registrar uma entrada')
    expect(open.session?.pendingSlot).toBe('amount')
    const value = await send('230,17', open.session)
    expect(value.response.quickActions).toContainEqual({ label: 'Repasse Airbnb', value: 'Repasse Airbnb' })
    const detail = await send('Repasse Airbnb', value.session)
    expect(detail.response.quickActions).toContainEqual({ label: 'Amanhã', value: 'Amanhã' })
  })
})

describe('Atlas · integração opcional', () => {
  it('mantém o adaptador desligado e funciona sem provedor', async () => {
    expect(interpretation).toEqual({ mode: 'local' })
    const result = await send('xyz xyz')
    expect(result.response).toMatchObject({ unresolved: true })
  })
  it('só oferece uma ação por clique em frases sem solução local, sem encaminhar dados da conta', async () => {
    const suggest = vi.fn(async () => 'batch')
    const adapter = { mode: 'assisted' as const, suggest }
    const query = await send('resumo', null, adapter)
    const unknown = await send('xyz xyz', query.session, adapter)
    expect(unknown.response.quickActions).toEqual([{ label: 'Vários lançamentos', value: 'varios lancamentos' }])
    expect(unknown.session?.batch).toBeFalsy()
    const draft = await send('recebi 500 do Airbnb hoje', unknown.session, adapter)
    await send('xyz xyz', draft.session, adapter)
    const lot = await send('recebi 200 de Ana e 300 de João hoje', null, adapter)
    await send('xyz xyz', lot.session, adapter)
    expect(suggest).toHaveBeenCalledExactlyOnceWith('xyz xyz')
    expect(financeService.saveTransactions).not.toHaveBeenCalled()
  })
  it('descarta comandos, respostas inesperadas e falhas do provedor', async () => {
    const local = await send('xyz xyz')
    for (const suggest of [async () => 'confirmar lote', async () => '__proto__', async () => { throw Error() }]) {
      const result = await send('xyz xyz', null, { mode: 'assisted', suggest })
      expect(result).toEqual(local)
    }
    expect(financeService.saveTransactions).not.toHaveBeenCalled()
  })
})
