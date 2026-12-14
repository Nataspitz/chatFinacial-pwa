import type { JSX } from 'react'
﻿import type { PropsWithChildren, ReactNode } from 'react'
import styles from './SectionContainer.module.css'

interface SectionContainerProps extends PropsWithChildren {
  title: string
  description?: string
  action?: ReactNode
}

export const SectionContainer = ({ title, description, action, children }: SectionContainerProps): JSX.Element => {
  return (
    <section className={styles.section}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <h2 className={styles.title}>{title}</h2>
          {action}
        </div>
        {description ? <p className={styles.description}>{description}</p> : null}
      </header>
      {children}
    </section>
  )
}
