import type { JSX } from 'react'
import { FiArrowDownLeft, FiArrowUpRight, FiDollarSign, FiPercent, FiActivity } from 'react-icons/fi'
﻿import styles from './ExecutiveCards.module.css'

const icons = { revenue: FiArrowDownLeft, expense: FiArrowUpRight, balance: FiDollarSign, margin: FiPercent, variation: FiActivity }

interface ExecutiveCardsProps {
  annual: boolean
  revenue: string
  expense: string
  profit: string
  margin: string
  variation: string
  variationPositive: boolean
}

interface ExecutiveCardItem {
  explanation: string
  label: string
  value: string
  tone?: 'neutral' | 'positive' | 'negative'
  variant: 'balance' | 'revenue' | 'expense' | 'margin' | 'variation'
}

export const ExecutiveCards = ({ annual, revenue, expense, profit, margin, variation, variationPositive }: ExecutiveCardsProps): JSX.Element => {
  const items: ExecutiveCardItem[] = [
    {
      explanation: 'Total que entrou no caixa no período selecionado.',
      label: 'Receita do período',
      value: revenue,
      tone: 'positive',
      variant: 'revenue'
    },
    {
      explanation: 'Total que saiu do caixa no período selecionado.',
      label: 'Despesa do período',
      value: expense,
      tone: 'negative',
      variant: 'expense'
    },
    {
      explanation: annual ? 'Saldo em conta até o fim do período, incluindo o saldo anterior.' : 'Entradas menos saídas do período.',
      label: annual ? 'Saldo acumulado' : 'Resultado do período',
      value: profit,
      tone: 'neutral',
      variant: 'balance'
    },
    {
      explanation: 'Percentual de lucro sobre a receita do período.',
      label: 'Margem',
      value: margin,
      tone: 'neutral',
      variant: 'margin'
    },
    {
      explanation: 'Diferença em reais do lucro em relação ao período anterior.',
      label: 'Variação vs período anterior',
      value: variation,
      tone: variationPositive ? 'positive' : 'negative',
      variant: 'variation'
    }
  ]

  return (
    <section className={styles.grid} aria-label="Resumo executivo">
      {items.map((item) => {
        const Icon = icons[item.variant]
        return (
          <article
            key={item.label}
            className={`${styles.card} ${styles[item.variant]}`}
            title={item.explanation}
          >
            <p className={styles.label}><Icon aria-hidden />{item.label}</p>
            <strong className={[styles.value, styles[item.tone ?? 'neutral']].join(' ')}>{item.value}</strong>
          </article>
        )
      })}
    </section>
  )
}
