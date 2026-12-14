import { formatCurrency, formatPercent, MONTH_NAMES } from '../../hooks/dashboard-summary.utils'
import type { HealthSnapshot } from '../../types'
import styles from './HealthIndicators.module.css'

interface Props {
  snapshot: HealthSnapshot | null
  periodLabel: string
  valuesVisible: boolean
}

const dateLabel = (iso: string) => iso.split('-').reverse().join('/')
const monthsLabel = (months: number) => {
  if (months > 0 && months < 0.1) return 'Menos de 0,1 mês'
  const value = months.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  return value + (value === '1' ? ' mês' : ' meses')
}

export const HealthIndicators = ({ snapshot, periodLabel, valuesVisible }: Props) => {
  if (!snapshot) {
    return <p className={styles.empty}>Saúde do caixa · {periodLabel} ainda não começou.</p>
  }
  const { cash, cashChange, burn, runway, growth, asOf, previousEnd, closedEnd } = snapshot
  const reference = MONTH_NAMES[Number(closedEnd.slice(5, 7)) - 1] + '/' + closedEnd.slice(0, 4)
  const change = cashChange === null ? 'Sem saldo anterior' :
    (cashChange > 0 ? '+' : '') + formatCurrency(cashChange) + ' no período'
  const noBurn = burn !== null && burn <= 0
  const cards = [
    {
      label: 'Saldo em conta',
      value: cash === null ? 'Indisponível' : formatCurrency(cash),
      note: change,
      tone: cash !== null && cash < 0 ? styles.negative : ''
    },
    {
      label: !valuesVisible ? 'Fluxo mensal' : burn !== null && burn < 0 ? 'Geração de caixa' : 'Queima de caixa',
      value: burn === null ? 'Sem base' : formatCurrency(Math.abs(burn)),
      note: 'Mês encerrado · ' + reference,
      tone: !burn ? '' : burn > 0 ? styles.negative : styles.positive
    },
    {
      label: 'Autonomia estimada',
      value: runway !== null ? monthsLabel(runway) : noBurn ? 'Sem queima' : 'Sem base',
      note: 'No ritmo de ' + reference,
      tone: ''
    },
    {
      label: 'Crescimento das entradas',
      value: growth === null ? 'Sem base' : formatPercent(growth),
      note: 'Comparação até ' + dateLabel(previousEnd),
      tone: !growth ? '' : growth > 0 ? styles.positive : styles.negative
    }
  ]

  return (
    <section aria-label="Indicadores de saúde" className={styles.section}>
      <header>
        <h2>Saúde do caixa</h2>
        <span>{periodLabel} · Confirmado até {dateLabel(asOf)}</span>
      </header>
      <div className={styles.grid}>
        {cards.map(({ label, value, note, tone }) => (
          <article key={label} className={styles.item}>
            <span>{label}</span>
            <strong className={valuesVisible ? tone : ''}>{valuesVisible ? value : '••••••'}</strong>
            <small>{valuesVisible ? note : 'Valores ocultos'}</small>
          </article>
        ))}
      </div>
    </section>
  )
}
