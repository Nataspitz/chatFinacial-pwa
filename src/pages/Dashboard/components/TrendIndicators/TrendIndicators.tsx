import type { JSX } from 'react'
﻿import styles from './TrendIndicators.module.css'

interface TrendIndicatorsProps {
  variation: number | null
  trend: 'subindo' | 'descendo' | 'estavel'
  valuesVisible?: boolean
}

export const TrendIndicators = ({ variation, trend, valuesVisible = true }: TrendIndicatorsProps): JSX.Element => {
  const isUp = variation !== null && variation >= 0
  const indicatorClass = !variation ? styles.neutral : isUp ? styles.positive : styles.negative
  const variationLabel = variation === null ? 'Sem base de comparação' : `${variation >= 0 ? '+' : ''}${variation.toFixed(2).replace('.', ',')}%`
  const visibleVariationLabel = valuesVisible ? variationLabel : '••••••'

  return (
    <section className={styles.wrapper}>
      <article className={styles.item}>
        <p className={styles.label}>Direção do crescimento</p>
        <strong className={indicatorClass}>{variation === null ? 'Sem base' : variation === 0 ? 'Estável' : isUp ? 'Subindo' : 'Caindo'}</strong>
      </article>
      <article className={styles.item}>
        <p className={styles.label}>Variação percentual</p>
        <strong className={indicatorClass}>{visibleVariationLabel}</strong>
      </article>
      <article className={styles.item}>
        <p className={styles.label}>Tendência média</p>
        <strong className={styles.neutral}>{trend === 'estavel' ? 'Estável' : trend}</strong>
      </article>
    </section>
  )
}
