import type { JSX } from 'react'
import { ExecutiveCards } from '../ExecutiveCards/ExecutiveCards'
import { GrowthLineChart } from '../GrowthLineChart/GrowthLineChart'
import { HealthIndicators } from '../HealthIndicators/HealthIndicators'
import { PerformanceOverviewChart } from '../PerformanceOverviewChart/PerformanceOverviewChart'
import { RevenueExpenseBarChart } from '../RevenueExpenseBarChart/RevenueExpenseBarChart'
import { RoiSection } from '../RoiSection/RoiSection'
import { SectionContainer } from '../SectionContainer/SectionContainer'
import type { CategoryBreakdown, HealthSnapshot, PerformanceOverviewPoint, TimePoint } from '../../types'
import styles from '../../Dashboard.module.css'

interface DashboardContentProps {
  categoryBreakdown: CategoryBreakdown
  periodLabel: string
  revenue: number
  expense: number
  executiveProfit: number
  executiveMargin: number | null
  variationAmount: number
  performanceOverviewCurrentYearSeries: PerformanceOverviewPoint[]
  performanceOverviewTotalAnnualSeries: PerformanceOverviewPoint[]
  performanceOverviewCurrentYear: number
  lineSeries: TimePoint[]
  healthSnapshot: HealthSnapshot | null
  businessSettingsFailed: boolean
  investmentAmount: number | null
  accumulatedProfit: number
  roi: number | null
  valuesVisible: boolean
  formatCurrency: (value: number) => string
  formatPercent: (value: number | null) => string
  withPrivacyMask: (value: string) => string
}

export const DashboardContent = ({
  periodLabel,
  categoryBreakdown,
  revenue,
  expense,
  executiveProfit,
  executiveMargin,
  variationAmount,
  performanceOverviewCurrentYearSeries,
  performanceOverviewTotalAnnualSeries,
  performanceOverviewCurrentYear,
  lineSeries,
  healthSnapshot,
  businessSettingsFailed,
  investmentAmount,
  accumulatedProfit,
  roi,
  valuesVisible,
  formatCurrency,
  formatPercent,
  withPrivacyMask
}: DashboardContentProps): JSX.Element => {
  const variationAmountLabel = `${variationAmount >= 0 ? '+' : '-'}${formatCurrency(Math.abs(variationAmount))}`

  return (
    <div className={styles.layout}>
      <HealthIndicators snapshot={healthSnapshot} periodLabel={periodLabel} valuesVisible={valuesVisible} />

      <SectionContainer title="Resumo executivo" description={`Período selecionado: ${periodLabel}`}>
        <ExecutiveCards
          revenue={withPrivacyMask(formatCurrency(revenue))}
          expense={withPrivacyMask(formatCurrency(expense))}
          profit={withPrivacyMask(formatCurrency(executiveProfit))}
          margin={withPrivacyMask(formatPercent(executiveMargin))}
          variation={withPrivacyMask(variationAmountLabel)}
          variationPositive={variationAmount >= 0}
        />
      </SectionContainer>

      <PerformanceOverviewChart
        currentYear={performanceOverviewCurrentYear}
        currentYearData={performanceOverviewCurrentYearSeries}
        totalAnnualData={performanceOverviewTotalAnnualSeries}
        valuesVisible={valuesVisible}
      />

      <div className={styles.twoColumns}>
        <SectionContainer title="Evolução geral" description="Receitas e despesas por mês ou ano.">
          <GrowthLineChart data={lineSeries} valuesVisible={valuesVisible} />
        </SectionContainer>

        <RevenueExpenseBarChart
          revenue={revenue}
          expense={expense}
          categories={categoryBreakdown}
          label={periodLabel}
          valuesVisible={valuesVisible}
        />
      </div>

      <SectionContainer title="ROI e acumulado" description="Retorno sobre o investimento.">
        {businessSettingsFailed ? (
          <p className={styles.roiFallback}>Não foi possível carregar as configurações empresariais no momento.</p>
        ) : null}

        <RoiSection
          accumulatedProfit={withPrivacyMask(formatCurrency(accumulatedProfit))}
          roi={withPrivacyMask(formatPercent(roi))}
          investmentConfigured={investmentAmount !== null}
        />
      </SectionContainer>

    </div>
  )
}
