import type { AssistantResponse } from '../types'

export const fallbackQuickActions = [
  { label: 'Criar entrada', value: 'criar entrada' },
  { label: 'Criar saída', value: 'criar saida' },
  { label: 'Vários lançamentos', value: 'varios lancamentos' },
  { label: 'Resumo do mês', value: 'ver resumo do mes' },
  { label: 'Gastos por categoria', value: 'analisar gastos por categoria este mes' }
]

export const greetingResponse = (): AssistantResponse => ({
  type: 'text',
  message:
    'Olá. O que você quer fazer hoje? Posso te ajudar a criar uma transação, listar transações, analisar gastos ou ver um resumo financeiro.',
  quickActions: fallbackQuickActions
})

export const helpResponse = (): AssistantResponse => ({
  type: 'text',
  message:
    'Posso te ajudar a registrar e consultar seu caixa. Para criar vários lançamentos, escreva um por linha ou separe com “e”. Se faltar algum dado, pergunto qual é. Para corrigir, diga “a segunda foi 90” ou “a limpeza foi no débito”.',
  quickActions: fallbackQuickActions
})

export const unknownResponse = (): AssistantResponse => ({
  type: 'text',
  message:
    'Posso te ajudar a consultar ou lançar. Tente “quanto entrou este mês?” ou “paguei 80 de limpeza hoje”. Para lançar uma lista, cole uma operação por linha.',
  unresolved: true,
  quickActions: fallbackQuickActions
})

export const confirmDraftResponse = (): AssistantResponse => ({
  type: 'question',
  message: 'Você quer confirmar ou cancelar essa transação?',
  quickActions: [
    { label: 'Confirmar', value: 'confirmar' },
    { label: 'Cancelar', value: 'cancelar' }
  ]
})
