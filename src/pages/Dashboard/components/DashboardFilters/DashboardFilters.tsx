import type { JSX } from 'react'
import { useEffect, useState, type ReactNode } from 'react'
import { FiFilter } from 'react-icons/fi'
import { Button, ModalBase } from '../../../../components/ui'
import type { DashboardViewMode } from '../../types'
import styles from './DashboardFilters.module.css'

interface DashboardFiltersProps {
  selectedYear: number
  selectedMonth: number
  mode: DashboardViewMode
  years: number[]
  helpAction?: ReactNode
  onYearChange: (value: number) => void
  onMonthChange: (value: number) => void
  onModeChange: (value: DashboardViewMode) => void
}

const MONTH_OPTIONS = [
  { value: 1, label: 'Jan' },
  { value: 2, label: 'Fev' },
  { value: 3, label: 'Mar' },
  { value: 4, label: 'Abr' },
  { value: 5, label: 'Mai' },
  { value: 6, label: 'Jun' },
  { value: 7, label: 'Jul' },
  { value: 8, label: 'Ago' },
  { value: 9, label: 'Set' },
  { value: 10, label: 'Out' },
  { value: 11, label: 'Nov' },
  { value: 12, label: 'Dez' }
]

const getActiveFilterLabel = (mode: DashboardViewMode, year: number, month: number): string => {
  if (mode === 'annual') {
    return `Anual · ${year}`
  }

  const monthLabel = MONTH_OPTIONS.find((item) => item.value === month)?.label ?? String(month).padStart(2, '0')
  return `Mensal · ${monthLabel}/${year}`
}

export const DashboardFilters = ({
  selectedYear,
  selectedMonth,
  mode,
  years,
  helpAction,
  onYearChange,
  onMonthChange,
  onModeChange
}: DashboardFiltersProps): JSX.Element => {
  const [isOpen, setIsOpen] = useState(false)
  const [draftYear, setDraftYear] = useState(selectedYear)
  const [draftMonth, setDraftMonth] = useState(selectedMonth)
  const [draftMode, setDraftMode] = useState<DashboardViewMode>(mode)

  useEffect(() => {
    if (!isOpen) {
      return
    }

    setDraftYear(selectedYear)
    setDraftMonth(selectedMonth)
    setDraftMode(mode)
  }, [isOpen, mode, selectedMonth, selectedYear])

  const handleApplyFilters = (): void => {
    onYearChange(draftYear)
    onMonthChange(draftMonth)
    onModeChange(draftMode)
    setIsOpen(false)
  }

  const activeFilterLabel = getActiveFilterLabel(mode, selectedYear, selectedMonth)

  return (
    <>
      <section className={styles.filters} aria-label="Filtros da dashboard">
        <div className={styles.activeFilterBadge} aria-live="polite">
          <span className={styles.activeFilterLabel}>Filtro ativo</span>
          <strong className={styles.activeFilterValue}>{activeFilterLabel}</strong>
        </div>

        <button
          type="button"
          className={`${styles.filterIconButton} ${isOpen ? styles.filterIconButtonActive : ''}`.trim()}
          aria-label="Abrir filtros da dashboard"
          onClick={() => setIsOpen(true)}
        >
          <FiFilter />
        </button>
        {helpAction}
      </section>

      <ModalBase
        open={isOpen}
        title="Filtros da dashboard"
        onClose={() => setIsOpen(false)}
      >
        <form
          className={styles.filterModalForm}
          onSubmit={(event) => {
            event.preventDefault()
            handleApplyFilters()
          }}
        >
          <div className={styles.fieldsGrid}>
            <label className={styles.field}>
              <span>Ano</span>
              <select value={draftYear} onChange={(event) => setDraftYear(Number(event.target.value))}>
                {years.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.field}>
              <span>Mês</span>
              <select
                value={draftMonth}
                disabled={draftMode === 'annual'}
                onChange={(event) => setDraftMonth(Number(event.target.value))}
              >
                {MONTH_OPTIONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className={styles.modeToggle} role="group" aria-label="Modo de visualização">
            <button
              type="button"
              className={draftMode === 'monthly' ? `${styles.modeButton} ${styles.active}` : styles.modeButton}
              onClick={() => setDraftMode('monthly')}
            >
              Visão mensal
            </button>
            <button
              type="button"
              className={draftMode === 'annual' ? `${styles.modeButton} ${styles.active}` : styles.modeButton}
              onClick={() => setDraftMode('annual')}
            >
              Visão anual
            </button>
          </div>

          <div className={styles.modalActions}>
            <Button type="button" variant="ghost" onClick={() => setIsOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">
              Aplicar filtros
            </Button>
          </div>
        </form>
      </ModalBase>
    </>
  )
}
