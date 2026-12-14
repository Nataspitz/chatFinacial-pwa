import type { JSX } from 'react'
import { useState } from 'react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { formatCurrency } from '../../hooks/dashboard-summary.utils'
import type { CategoryBreakdown } from '../../types'
import { SectionContainer } from '../SectionContainer/SectionContainer'
import styles from './RevenueExpenseBarChart.module.css'

interface RevenueExpenseBarChartProps {
  revenue: number
  expense: number
  categories: CategoryBreakdown
  label: string
  valuesVisible: boolean
}

type View = 'overview' | 'revenue' | 'expense'
const palette = ['#4285f4', '#f5ac36', '#a78bfa', '#06b6d4', '#f472b6', '#84cc16', '#fb923c']
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 2 })

export const RevenueExpenseBarChart = ({
  revenue, expense, categories, label, valuesVisible
}: RevenueExpenseBarChartProps): JSX.Element => {
  const [view, setView] = useState<View>('overview')
  const overview = view === 'overview'
  const data = view === 'overview'
    ? [
        { name: 'Receita', value: revenue, color: '#16c784' },
        { name: 'Despesa', value: expense, color: '#ef4444' }
      ]
    : categories[view].map((slice, index) => ({
        ...slice,
        color: index === 0
          ? view === 'revenue' ? '#16c784' : '#ef4444'
          : palette[index - 1] ?? `hsl(${(index * 137.508) % 360} 68% 58%)`
      }))
  const total = data.reduce((sum, item) => sum + item.value, 0)
  const expected = view === 'revenue' ? revenue : expense
  const mismatch = !overview && Math.round(total * 100) !== Math.round(expected * 100)
  const money = (amount: number) => valuesVisible ? formatCurrency(amount) : '••••••'
  const description = overview ? 'Receita e despesa' : view === 'revenue' ? 'Participação nas receitas' : 'Participação nas despesas'

  return (
    <SectionContainer
      title="Receita vs despesa"
      description={`${description} · ${label}`}
      action={
        <select
          className={styles.select}
          aria-label="Detalhamento de receita e despesa"
          value={view}
          onChange={(event) => setView(event.target.value as View)}
        >
          <option value="overview">Visão geral</option>
          <option value="revenue">Receitas por categoria</option>
          <option value="expense">Despesas por categoria</option>
        </select>
      }
    >
      <div className={styles.chartWrap}>
        {mismatch && (
          <p role="status" className={styles.notice}>
            Os lançamentos disponíveis diferem do resumo. Os percentuais usam apenas os lançamentos disponíveis.
          </p>
        )}
        {total > 0 ? (
          <>
            <div className={styles.plot}>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    data={data}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="68%"
                    outerRadius="96%"
                    stroke="var(--card-bg)"
                    strokeWidth={1}
                    isAnimationActive={false}
                  >
                    {data.map(entry => <Cell key={entry.name} fill={entry.color} />)}
                  </Pie>
                  <Tooltip
                    formatter={value => money(Number(value))}
                    contentStyle={{ borderRadius: 10, border: '1px solid var(--border-color)', background: 'var(--card-bg)' }}
                    itemStyle={{ color: 'var(--text-primary)' }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className={styles.center}>
                <span>{overview ? 'Resultado' : view === 'revenue' ? 'Receitas' : 'Despesas'}</span>
                <strong>{money(overview ? revenue - expense : total)}</strong>
              </div>
            </div>
            <ul className={styles.list} aria-label={description}>
              {data.map(item => (
                <li key={item.name}>
                  <span className={styles.dot} style={{ background: item.color }} aria-hidden />
                  <span className={styles.name}>{item.name}</span>
                  <span className={styles.percent}>{percent.format(item.value / total)}</span>
                  <strong>{money(item.value)}</strong>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p role="status" className={styles.empty}>Sem movimentações para esta seleção.</p>
        )}
      </div>
    </SectionContainer>
  )
}
