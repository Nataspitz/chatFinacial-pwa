import { useState } from 'react'
import { NumericFormat } from 'react-number-format'
import type { PeriodTotals } from '../../types'
import { formatCurrency, formatPercent, MONTH_NAMES } from '../../hooks/dashboard-summary.utils'
import styles from './RoiSection.module.css'

export interface SimulationData {
  year: number
  months: number
  activeMonths?: number
  totals: PeriodTotals
}

const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

function recoveryTime(months: number) {
  if (months < 1 / 30) return 'Menos de 1 dia'
  const inDays = months < 1
  const value = Math.round(months * (inDays ? 30 : 1) * 10) / 10
  const unit = inDays ? (value === 1 ? 'dia' : 'dias') : (value === 1 ? 'mês' : 'meses')
  return decimal.format(value) + ' ' + unit
}

const Metric = ({ label, value, note }: { label: string; value: string; note: string }) => (
  <article className={styles.item}>
    <span className={styles.label}>{label}</span>
    <strong className={styles.value}>{value}</strong>
    <small className={styles.hint}>{note}</small>
  </article>
)

export const RoiSection = ({ data, visible }: { data: SimulationData; visible: boolean }) => {
  const [input, setInput] = useState('')
  const [averages, setAverages] = useState(false)
  const [percentOnly, setPercentOnly] = useState(false)
  const [basis, setBasis] = useState('elapsed')
  const { year, totals } = data
  const months = !data.months ? 0 : basis === 'active' ? data.activeMonths ?? 0 : basis === 'year' ? 12 : data.months
  const investment = Number(input)
  const period = basis === 'active' ? 'Meses com operação em ' + year
    : months === 1 ? 'Jan/' + year : 'Jan a ' + MONTH_NAMES[months - 1] + '/' + year
  const average = months ? totals.profit / months : 0
  const monthlyRatio = investment ? average / investment : 0
  const annualRatio = monthlyRatio * 12
  const showToggle = Math.abs(annualRatio) >= 10
  const roi = (ratio: number) => {
    if (!investment) return '—'
    if (!percentOnly && Math.abs(ratio) >= 10) return decimal.format(ratio) + '×'
    return formatPercent(ratio * 100)
  }
  const payback = !investment ? '—' : average > 0 ? recoveryTime(investment / average) : 'Sem previsão'

  return (
    <div className={styles.panel}>
      <div className={styles.switcher} role="group" aria-label="Análise financeira">
        <button type="button" aria-pressed={!averages} onClick={() => setAverages(false)}>Simulação de investimento</button>
        <button type="button" aria-pressed={averages} onClick={() => setAverages(true)}>Médias</button>
      </div>
      {visible && data.months > 0 && <label className={styles.field}>
        Base da média · {months} {months === 1 ? 'mês' : 'meses'}
        <select value={basis} onChange={event => setBasis(event.target.value)}>
          <option value="elapsed">Meses decorridos</option>
          <option value="year">Ano inteiro (12 meses)</option>
          <option value="active">Somente meses com operação</option>
        </select>
      </label>}
      {!visible ? <p>Valores ocultos</p> : !months && data.months ? <p>Nenhum mês com operação.</p> : !months ? <p>O ano selecionado ainda não começou.</p> : averages ? (
        <>
          <small className={styles.hint}>{period}{basis !== 'active' && ' · Inclui meses sem movimentação.'}</small>
          <div className={styles.grid}>
            <Metric label="Faturamento médio mensal" value={formatCurrency(totals.revenue / months)} note={'Total de ' + formatCurrency(totals.revenue)} />
            <Metric label="Despesa média mensal" value={formatCurrency(totals.expense / months)} note={'Total de ' + formatCurrency(totals.expense)} />
            <Metric label="Resultado médio mensal" value={formatCurrency(average)} note={'Resultado de ' + formatCurrency(totals.profit)} />
          </div>
        </>
      ) : (
        <>
          <label className={styles.field}>Investimento simulado (R$)
            <NumericFormat inputMode="decimal" placeholder="0,00" value={input} valueIsNumericString
              thousandSeparator="." decimalSeparator="," decimalScale={2} fixedDecimalScale
              allowNegative={false} isAllowed={({ value }) => value.split('.')[0].length <= 12}
              onValueChange={({ value }) => setInput(value)} aria-describedby="simulation-help" />
          </label>
          <small id="simulation-help" className={styles.hint}>
            {input && !investment ? 'Informe um valor positivo.' :
              'Base de ' + period + ' · A simulação considera todo o resultado médio mensal de ' + formatCurrency(average) + ' disponível para recuperar o investimento.'}
          </small>
          <div className={styles.grid} aria-live="polite">
            <Metric label="ROI médio mensal" value={roi(monthlyRatio)} note={'Resultado médio de ' + formatCurrency(average)} />
            <Metric label="ROI projetado em 12 meses" value={roi(annualRatio)} note={'Projeção simples de ' + formatCurrency(average * 12)} />
            <Metric label="Prazo de recuperação" value={payback}
              note={average > 0 ? 'Estimativa com meses de 30 dias.' : 'O resultado médio mensal precisa ser positivo.'} />
          </div>
          {showToggle && (
            <div className={styles.units}>
              <small className={styles.hint}>1× equivale a 100% do investimento.</small>
              <button type="button" onClick={() => setPercentOnly(!percentOnly)}>
                {percentOnly ? 'Usar formato compacto' : 'Ver em porcentagem'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
