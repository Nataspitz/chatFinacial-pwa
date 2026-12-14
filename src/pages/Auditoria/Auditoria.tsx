import { useState } from 'react'
import { useAtlasArrival } from '../../components/Atlas/useAtlasArrival'
import { ButtonLoading } from '../../components/ui'
import { useAuditPreference } from '../../contexts/AuditContext'
import { FiExternalLink, FiPause, FiPlay } from 'react-icons/fi'
import { PageIntro } from '../../components/molecules/PageIntro/PageIntro'
import { PageTemplate } from '../../components/templates/PageTemplate/PageTemplate'
import { AUDITOR_AGENT_URL } from './auditoria.utils'
import { AuditActiveSection } from './components/AuditActiveSection'
import { AuditHistorySection } from './components/AuditHistorySection'
import styles from './Auditoria.module.css'
import { useAuditoriaData } from './hooks/useAuditoriaData'

export const Auditoria = (): JSX.Element => {
  const { enabled } = useAuditPreference()
  return enabled ? <ActiveAudit /> : <PausedAudit />
}

const AtlasArrival = () => {
  const { portrait, arrived } = useAtlasArrival<HTMLPictureElement>('audit')

  return (
    <picture ref={portrait} className={arrived ? undefined : styles.arriving}>
      <source media="(prefers-reduced-motion: reduce)" srcSet="/audit-dog.png" />
      <img src={arrived ? '/audit-dog.gif' : '/audit-dog.png'} width="180" height="180" alt="" />
    </picture>
  )
}

const PausedAudit = () => {
  const { change, saving } = useAuditPreference()
  const [failed, setFailed] = useState(false)

  const resume = async () => {
    setFailed(false)
    if (!await change(true)) setFailed(true)
  }

  return (
    <PageTemplate width="narrow" className={styles.paused}>
      <div className={styles.illustration} aria-hidden="true">
        <AtlasArrival />
        <span><FiPause fill="currentColor" /></span>
      </div>
      <h1>Ops, suas auditorias estão pausadas!</h1>
      <p>Seu histórico e seus certificados estão guardados. Ao reativar, os lembretes voltam e os períodos fechados ficam protegidos novamente.</p>
      <ButtonLoading type="button" loading={saving} onClick={resume} className={styles.resume}>
        <FiPlay aria-hidden="true" fill="currentColor" /> Reativar auditorias
      </ButtonLoading>
      {failed && <p role="alert" className={styles.errorMessage}>Não foi possível reativar as auditorias. Tente novamente.</p>}
    </PageTemplate>
  )
}

const ActiveAudit = (): JSX.Element => {
  const {
    activeMonth,
    mandatoryMonth,
    isActiveMonthMandatory,
    isLoading,
    error,
    certificateFeedback,
    certificateFeedbackTone,
    uploadingCertificateKey,
    activeSlices,
    upcomingMandatorySlices,
    historyByMonth,
    handleUploadCertificate
  } = useAuditoriaData()

  return (
    <PageTemplate className={styles.page}>
      <PageIntro
        title="Auditoria financeira"
        description="Controle das 3 auditorias mensais, com status ativo e histórico de meses auditados."
        action={
          <a
            className={styles.auditLinkButton}
            href={AUDITOR_AGENT_URL}
            target="_blank"
            rel="noreferrer noopener"
          >
            <FiExternalLink aria-hidden />
            <span>Fazer auditoria</span>
          </a>
        }
      />

      {isLoading ? <p className={styles.stateMessage}>Carregando auditorias...</p> : null}
      {!isLoading && error ? <p className={styles.errorMessage}>{error}</p> : null}
      {!isLoading && certificateFeedback ? (
        <p className={certificateFeedbackTone === 'error' ? styles.errorMessage : styles.successMessage}>{certificateFeedback}</p>
      ) : null}

      {!isLoading && !error ? (
        <>
          <AuditActiveSection
            activeMonth={activeMonth}
            mandatoryMonth={mandatoryMonth}
            isActiveMonthMandatory={isActiveMonthMandatory}
            activeSlices={activeSlices}
            upcomingMandatorySlices={upcomingMandatorySlices}
            uploadingCertificateKey={uploadingCertificateKey}
            onUploadCertificate={(item, file) => void handleUploadCertificate(item, file)}
          />
          <AuditHistorySection historyByMonth={historyByMonth} />
        </>
      ) : null}
    </PageTemplate>
  )
}
