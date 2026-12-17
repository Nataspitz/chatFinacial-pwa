import { FiAlertTriangle, FiInfo } from 'react-icons/fi'
import type { CashPlanningAlert } from '../services/cashPlanningPageData'
import styles from '../Goals.module.css'

interface CashPlanningAlertsProps {
  alerts: CashPlanningAlert[]
}

export const CashPlanningAlerts = ({ alerts }: CashPlanningAlertsProps): JSX.Element | null => {
  if (alerts.length === 0) {
    return null
  }

  return (
    <section className={styles.alertSection} aria-label="Atenções do planejamento">
      {[false, true].map(system => {
        const group = alerts.filter(alert => Boolean(alert.system) === system)
        if (!group.length) return null
        return <div key={String(system)}>
          <header className={styles.sectionTitleBlock}>
            <h2>{system ? 'Informações do sistema' : 'Metas que precisam de atenção'}</h2>
          </header>
          <div className={styles.alertGrid}>
            {group.map(alert => (
              <article key={alert.message} className={`${styles.alertCard} ${styles[`alert${alert.type}`]}`}>
                {alert.type === 'info' ? <FiInfo aria-hidden /> : <FiAlertTriangle aria-hidden />}
                <span>{alert.message}</span>
              </article>
            ))}
          </div>
        </div>
      })}
    </section>
  )
}
