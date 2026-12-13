import { Button } from '../../../components/ui'
import type { ReportLayoutMode } from '../../Report/report-layout-preference'
import { reportLayoutOptions } from '../../Report/report-layout-preference'
import styles from '../Settings.module.css'

interface AppearanceSettingsPanelProps {
  theme: 'light' | 'dark'
  reportLayout: ReportLayoutMode
  onThemeChange: (theme: 'light' | 'dark') => void
  onReportLayoutChange: (value: ReportLayoutMode) => void
}

export const AppearanceSettingsPanel = ({
  theme,
  reportLayout,
  onThemeChange,
  onReportLayoutChange
}: AppearanceSettingsPanelProps): JSX.Element => (
  <div className={styles.appearanceStack}>
    <section className={styles.settingsBlock}>
      <h3 className={styles.blockTitle}>Tema</h3>
      <div className={styles.themeOptions}>
        <Button
          type="button"
          variant={theme === 'light' ? 'primary' : 'ghost'}
          className={styles.themeButton}
          onClick={() => onThemeChange('light')}
        >
          Modo claro
        </Button>
        <Button
          type="button"
          variant={theme === 'dark' ? 'primary' : 'ghost'}
          className={styles.themeButton}
          onClick={() => onThemeChange('dark')}
        >
          Modo escuro
        </Button>
      </div>
    </section>

    <section className={styles.settingsBlock}>
      <h3 className={styles.blockTitle}>Layout padrão do relatório</h3>
      <div className={styles.themeOptions}>
        {reportLayoutOptions.map((option) => (
          <Button
            key={option.value}
            type="button"
            variant={reportLayout === option.value ? 'primary' : 'ghost'}
            className={styles.themeButton}
            onClick={() => onReportLayoutChange(option.value)}
          >
            {option.label}
          </Button>
        ))}
      </div>
    </section>
  </div>
)
