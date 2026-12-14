import { useState } from 'react'
import { useAuditPreference } from '../../../contexts/AuditContext'
import { Button } from '../../../components/ui'
import styles from '../Settings.module.css'

export function AuditSettingsPanel() {
  const { enabled, failed, saving, change } = useAuditPreference()
  const [message, setMessage] = useState('')
  if (failed) return <p role="alert">Não foi possível consultar a preferência. Por segurança, os bloqueios continuam ativos. Recarregue a página para tentar novamente.</p>
  return <div className={styles.settingsBlock}>
    <h3 className={styles.blockTitle}>Auditoria {enabled ? 'ativa' : 'desativada'}</h3>
    <p>Com a auditoria ativa, meses anteriores e períodos confirmados ficam protegidos. Ainda é possível ajustar a categoria e marcar ou desmarcar uma saída como custo mensal.</p>
    <p>Ao desativar, você pode criar, editar e excluir lançamentos de qualquer data. Os lembretes de auditoria ficam suspensos. O histórico e os certificados são mantidos, mas alterações podem deixar os valores diferentes dos certificados originais.</p>
    <div className={styles.actionsRow}>
      <Button type="button" disabled={saving} onClick={async () => {
        setMessage('')
        const ok = await change(!enabled)
        setMessage(ok ? 'Preferência salva.' : 'Não foi possível salvar. A preferência anterior foi mantida.')
      }}>{saving ? 'Salvando…' : enabled ? 'Desativar auditoria' : 'Ativar auditoria'}</Button>
    </div>
    <p role="status">{message}</p>
  </div>
}
