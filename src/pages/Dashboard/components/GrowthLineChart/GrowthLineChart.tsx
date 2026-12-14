import { useId } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatCurrency } from '../../hooks/dashboard-summary.utils'
import type { TimePoint } from '../../types'
import styles from './GrowthLineChart.module.css'

interface GrowthLineChartProps {
  data: TimePoint[]
  valuesVisible?: boolean
}

const series = [
  { key: 'revenue', name: 'Receita', color: 'var(--income-line)' },
  { key: 'expense', name: 'Despesa', color: 'var(--expense-line)' }
]
const tick = { fill: 'var(--text-secondary)', fontSize: 11 }
const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })

export const GrowthLineChart = ({ data, valuesVisible = true }: GrowthLineChartProps) => {
  const id = useId().replace(/[^a-z0-9]/gi, '')

  return (
    <div className={styles.chartWrap}>
      <ResponsiveContainer width="100%" height={252}>
        <AreaChart data={data} margin={{ top: 16, right: 20, bottom: 4, left: valuesVisible ? 0 : 20 }}>
          <defs>
            {series.map(({ key, color }) => (
              <linearGradient key={key} id={id + key} x1="0" x2="0" y1="0" y2="1">
                <stop stopColor={color} stopOpacity={0.26} />
                <stop offset="55%" stopColor={color} stopOpacity={0.08} />
                <stop offset="100%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="3 6" stroke="var(--border-color)" />
          <XAxis dataKey="label" tick={tick} tickMargin={10} tickLine={false} axisLine={false}
            interval="preserveStartEnd" minTickGap={10} />
          <YAxis hide={!valuesVisible} tick={tick} width={50} tickLine={false} axisLine={false}
            tickFormatter={value => compact.format(value)} />
          {valuesVisible && <Tooltip
            formatter={value => formatCurrency(Number(value))}
            contentStyle={{
              borderRadius: 14,
              border: '1px solid var(--card-border)',
              background: 'var(--panel-surface)',
              color: 'var(--text-primary)',
              boxShadow: 'var(--panel-shadow)',
              fontSize: 13,
              fontVariantNumeric: 'tabular-nums'
            }}
            cursor={{ stroke: 'var(--text-muted)', strokeDasharray: '3 4' }}
          />}
          {series.map(({ key, name, color }) => (
            <Area
              key={key}
              className={styles[key]}
              type="monotone"
              dataKey={key}
              name={name}
              stroke={color}
              strokeLinecap="round"
              strokeWidth={2.8}
              fill={'url(#' + id + key + ')'}
              fillOpacity={1}
              isAnimationActive={false}
              dot={({ cx, cy, index }) => index === data.length - 1
                ? <circle key={index} cx={cx} cy={cy} r={4.5} fill={color} stroke="var(--card-bg)" strokeWidth={2} />
                : <g key={index} />}
              activeDot={{ r: 5, fill: color, strokeWidth: 2, stroke: 'var(--card-bg)' }}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
      <div className={styles.legend}>
        {series.map(({ key, name, color }) => (
          <span key={key}><i aria-hidden style={{ color }} />{name}</span>
        ))}
      </div>
    </div>
  )
}
