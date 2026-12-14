import { useState } from 'react'
import { Button, ButtonLoading, ModalBase } from '../../../components/ui'
import { financeService } from '../../../services/finance.service'
import type { Transaction } from '../../../types/transaction.types'
import styles from '../Report.module.css'

interface Props {
  transaction: Transaction
  categories: string[]
  onClose: () => void
  onSaved: () => void
}

export function ClassificationModal({ transaction, categories, onClose, onSaved }: Props) {
  const [category, setCategory] = useState(transaction.category)
  const [monthly, setMonthly] = useState(Boolean(transaction.isMonthlyCost))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const save = async () => {
    setSaving(true)
    try {
      await financeService.updateClassification(transaction, category, monthly)
      onSaved()
    } catch {
      setError('Não foi possível atualizar a classificação. Tente novamente.')
      setSaving(false)
    }
  }
  return (
    <ModalBase open title="Editar classificação" onClose={() => { if (!saving) onClose() }}>
      <div className={styles.confirmDeleteContent}>
        <p>Período fechado. A data, o valor e os demais dados continuam protegidos.</p>
        <label className={styles.createField}>Categoria
          <select value={category} disabled={saving} onChange={event => setCategory(event.target.value)}>
            {!category && <option value="">Escolha uma categoria</option>}
            {[...new Set([...categories, transaction.category])].filter(Boolean).map(name =>
              <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        {transaction.type === 'saida' && !transaction.isInstallment && (
          <label><input type="checkbox" checked={monthly} disabled={saving}
            onChange={event => setMonthly(event.target.checked)} /> Custo mensal</label>
        )}
        {(transaction.isMonthlyCost || monthly) && (
          <p>A alteração vale para toda a série, desde o lançamento original. Desmarcar custo mensal mantém apenas o lançamento original.</p>
        )}
        {error && <p role="alert">{error}</p>}
        <div className={styles.createActions}>
          <Button type="button" variant="ghost" disabled={saving} onClick={onClose}>Cancelar</Button>
          <ButtonLoading type="button" loading={saving} onClick={save} disabled={!category.trim()}>Salvar classificação</ButtonLoading>
        </div>
      </div>
    </ModalBase>
  )
}
