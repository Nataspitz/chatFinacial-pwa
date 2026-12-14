import { useId, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { PerformanceOverviewPoint } from '../../types'
import { formatCurrency } from '../../hooks/dashboard-summary.utils'
import styles from './PerformanceOverviewChart.module.css'

interface Props {
  currentYearData: PerformanceOverviewPoint[]
  totalAnnualData: PerformanceOverviewPoint[]
  currentYear: number
  valuesVisible: boolean
}

const tick = { fill: 'var(--text-secondary)', fontSize: 11 }
const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })
interface BalancePoint extends PerformanceOverviewPoint {
  deltaFromPrevious: number | null
}

function Detail({ point, annual }: { point: BalancePoint; annual: boolean }) {
  const delta = point.deltaFromPrevious
  return (
    <div className={styles.tooltip}>
      <strong>{point.label}</strong>
      <span>Saldo em conta</span><b>{formatCurrency(point.cumulativeProfit)}</b>
      <span>Resultado vs {annual ? 'ano' : 'mês'} anterior</span>
      {delta === null ? <b>Sem base</b> : (
        <b className={delta < 0 ? styles.down : styles.up}>
          {delta < 0 ? '-' : '+'}{formatCurrency(Math.abs(delta))}
        </b>
      )}
    </div>
  )
}

export const PerformanceOverviewChart = ({ currentYearData, totalAnnualData, currentYear, valuesVisible }: Props) => {
  const [historical, setHistorical] = useState(false)
  const id = useId().replace(/[^a-z0-9]/gi, '')
  const base = historical ? totalAnnualData : currentYearData.slice(0, new Date().getMonth() + 1)
  const points = base.map((point, index) => ({
    ...point,
    deltaFromPrevious: index === 0 ? null : point.cumulativeProfit - base[index - 1].cumulativeProfit
  }))
  const last = points.at(-1)
  const crossesZero = points.some(p => p.cumulativeProfit < 0) && points.some(p => p.cumulativeProfit >= 0)

  return (
    <section className={styles.wrapper} aria-label="Evolução do saldo em conta">
      <header className={styles.header}>
        <h2>Evolução do saldo em conta</h2>
        <div className={styles.scopeToggle} role="group" aria-label="Período do saldo">
          <button aria-pressed={!historical} onClick={() => setHistorical(false)}>Ano atual ({currentYear})</button>
          <button aria-pressed={historical} onClick={() => setHistorical(true)}>Período total (anual)</button>
        </div>
      </header>
      {last ? <>
        <div className={styles.summary}>
          <strong>{valuesVisible ? formatCurrency(last.cumulativeProfit) : '••••••'}</strong>
        </div>
        <p className={styles.caption}>{historical ? 'Saldo por ano' : 'Saldo mensal'} · {last.label}</p>
        <div className={styles.chartWrap}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 16, right: 22, left: valuesVisible ? 0 : 20, bottom: 0 }}>
              <defs>
                <linearGradient id={id + 'stroke'} x1="0" x2="1" y1="0" y2="0">
                  <stop stopColor="var(--curve-start)" />
                  <stop offset=".52" stopColor="var(--curve-middle)" />
                  <stop offset="1" stopColor="var(--curve-end)" />
                </linearGradient>
                <linearGradient id={id + 'fill'} x1="0" x2="0" y1="0" y2="1">
                  <stop stopColor="var(--curve-end)" stopOpacity=".35" />
                  <stop offset=".6" stopColor="var(--curve-middle)" stopOpacity=".14" />
                  <stop offset="1" stopColor="var(--curve-start)" stopOpacity=".015" />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--border-color)" strokeDasharray="3 6" />
              <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} tickMargin={10} minTickGap={22} interval="preserveStartEnd" />
              <YAxis hide={!valuesVisible} width={60} tick={tick} axisLine={false} tickLine={false}
                domain={['auto', 'auto']} tickFormatter={n => compact.format(n)} />
              {crossesZero && <ReferenceLine y={0} stroke="var(--text-muted)" strokeDasharray="5 4" />}
              {valuesVisible && <Tooltip cursor={{ stroke: 'var(--curve-end)', strokeDasharray: '3 4' }}
                content={({ active, payload }) => active && payload?.[0] ? <Detail point={payload[0].payload} annual={historical} /> : null} />}
              <Area type="monotone" dataKey="cumulativeProfit" name="Saldo em conta" baseValue="dataMin"
                stroke={'url(#' + id + 'stroke)'} strokeWidth={3} fill={'url(#' + id + 'fill)'} fillOpacity={1}
                isAnimationActive={false} activeDot={{ r: 5, fill: 'var(--curve-end)', stroke: 'var(--card-bg)' }}
                dot={({ cx, cy, index }) => index === points.length - 1
                  ? <circle key={index} cx={cx} cy={cy} r={5} fill="var(--curve-end)" stroke="var(--card-bg)" strokeWidth={2} />
                  : <g key={index} />} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </> : <p className={styles.caption}>Sem saldo disponível para o período selecionado.</p>}
    </section>
  )
}
