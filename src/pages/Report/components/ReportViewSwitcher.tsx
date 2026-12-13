import { FiList, FiClock } from 'react-icons/fi'
import type { ReportLayoutMode } from '../report-layout-preference'
import { reportLayoutOptions } from '../report-layout-preference'
import styles from '../Report.module.css'

const icons = {
  list: FiList,
  agenda: FiClock
}

interface ReportViewSwitcherProps {
  value: ReportLayoutMode
  onChange: (value: ReportLayoutMode) => void
}

export const ReportViewSwitcher = ({ value, onChange }: ReportViewSwitcherProps): JSX.Element => (
  <div className={styles.viewSwitcher} role="tablist" aria-label="Layout do relatório">
    {reportLayoutOptions.map((option) => {
      const Icon = icons[option.value]
      return (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          className={`${styles.viewSwitcherButton} ${value === option.value ? styles.viewSwitcherButtonActive : ''}`.trim()}
          onClick={() => onChange(option.value)}
        >
          <Icon aria-hidden />
          <span>{option.label}</span>
        </button>
      )
    })}
  </div>
)
