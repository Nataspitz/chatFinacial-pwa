import { confirmationDay, reportRowKey } from '../../../utils/report-period'
import { TransactionDates } from './TransactionDates'
import { useMemo, useState, type MouseEvent } from 'react'
import {
  FiAlertTriangle,
  FiArrowDown,
  FiArrowUp,
  FiCalendar,
  FiCheckCircle,
  FiChevronLeft,
  FiChevronRight,
  FiClock,
  FiCreditCard,
  FiDollarSign,
  FiMoreVertical,
  FiRepeat,
  FiShield
} from 'react-icons/fi'
import { Button, ButtonLoading } from '../../../components/ui'
import type { Transaction } from '../../../types/transaction.types'
import { getFinancialReportAmount, getTransactionStatusLabel, isRefundedOrCanceled } from '../../../utils/transaction-reports'
import { formatPaymentMethod, getCategorySelectOptions } from './transactionTable.utils'
import { TransactionContextMenu } from './TransactionContextMenu'
import type { EditField, TransactionContextMenuCoordinates } from './transactions-table.types'
import styles from '../Report.module.css'

const normalizeDate = (value: string): string => value.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? value.slice(0, 10)

const toDateKey = (date: Date): string => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const dateFromKey = (value: string): Date => {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

const addDays = (value: string, amount: number): string => {
  const date = dateFromKey(value)
  date.setDate(date.getDate() + amount)
  return toDateKey(date)
}

const formatAgendaDate = (value: string): string =>
  new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }).format(dateFromKey(value))

const formatShortWeekDay = (value: string): string =>
  new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(dateFromKey(value)).replace('.', '')

const getPeriodLabel = (transaction: Transaction): string => {
  if (!transaction.isConfirmed) return 'Pendente'
  if (transaction.type === 'entrada') return 'Entrada confirmada'
  return 'Saída confirmada'
}

interface ReportAgendaViewProps {
  byConfirmation?: boolean
  transactions: Transaction[]
  categoryOptions: {
    entrada: string[]
    saida: string[]
  }
  confirmingId: string | null
  deletingId: string | null
  editingDraft: Transaction | null
  editingId: string | null
  isSavingEdit: boolean
  formatCurrency: (value: number) => string
  formatDate: (value: string) => string
  onDelete: (transaction: Transaction) => Promise<void>
  onConfirmStart: (transaction: Transaction) => void
  onDuplicate: (transaction: Transaction) => void
  onAllocationStart: (transaction: Transaction) => void
  onRefundStart: (transaction: Transaction) => void
  onEditStart: (transaction: Transaction) => void
  onEditCancel: () => void
  onEditChange: (field: EditField, value: string | boolean) => void
  onEditSave: () => Promise<void>
  isActionLocked: (transaction: Transaction) => boolean
}

type AgendaFilter = 'all' | 'entrada' | 'saida' | 'pending'

export const ReportAgendaView = ({
  byConfirmation,
  transactions,
  categoryOptions,
  confirmingId,
  deletingId,
  editingDraft,
  editingId,
  isSavingEdit,
  formatCurrency,
  formatDate,
  onDelete,
  onConfirmStart,
  onDuplicate,
  onAllocationStart,
  onRefundStart,
  onEditStart,
  onEditCancel,
  onEditChange,
  onEditSave,
  isActionLocked
}: ReportAgendaViewProps): JSX.Element => {
  const transactionDates = useMemo(
    () => Array.from(new Set(transactions.map((item) => (byConfirmation ? confirmationDay(item) : normalizeDate(item.date))))).sort(),
    [transactions, byConfirmation]
  )
  const [selectedDate, setSelectedDate] = useState(() => {
    const today = toDateKey(new Date())
    return transactionDates.includes(today) ? today : transactionDates[0] ?? today
  })
  const [filter, setFilter] = useState<AgendaFilter>('all')
  const [contextMenuState, setContextMenuState] = useState<{
    coordinates: TransactionContextMenuCoordinates
    transaction: Transaction
  } | null>(null)

  const selectedDateBase = dateFromKey(selectedDate)
  const dateStrip = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(selectedDateBase)
    date.setDate(selectedDateBase.getDate() + index - 3)
    const key = toDateKey(date)
    return {
      key,
      day: date.getDate(),
      label: formatShortWeekDay(key),
      hasTransactions: transactionDates.includes(key)
    }
  })

  const selectedTransactions = transactions
    .filter((item) => (byConfirmation ? confirmationDay(item) : normalizeDate(item.date)) === selectedDate)
    .filter((item) => {
      if (filter === 'entrada') return item.type === 'entrada'
      if (filter === 'saida') return item.type === 'saida'
      if (filter === 'pending') return !item.isConfirmed
      return true
    })
    .sort((a, b) => {
      if (a.isConfirmed !== b.isConfirmed) return a.isConfirmed ? 1 : -1
      return b.amount - a.amount
    })

  const allSelectedDateTransactions = transactions.filter((item) => (byConfirmation ? confirmationDay(item) : normalizeDate(item.date)) === selectedDate)
  const selectedEntriesTotal = allSelectedDateTransactions
    .filter((item) => item.isConfirmed && item.type === 'entrada')
    .reduce((acc, item) => acc + getFinancialReportAmount(item), 0)
  const selectedOutcomesTotal = allSelectedDateTransactions
    .filter((item) => item.isConfirmed && item.type === 'saida')
    .reduce((acc, item) => acc + getFinancialReportAmount(item), 0)

  const openContextMenu = (transaction: Transaction, event: MouseEvent<HTMLButtonElement>): void => {
    event.preventDefault()
    event.stopPropagation()
    const rect = event.currentTarget.getBoundingClientRect()
    setContextMenuState({
      transaction,
      coordinates: {
        x: event.clientX || rect.left + rect.width / 2,
        y: event.clientY || rect.top + rect.height / 2
      }
    })
  }

  const closeContextMenu = (): void => setContextMenuState(null)

  const handlePreviousDate = (): void => {
    setSelectedDate((current) => addDays(current, -1))
  }

  const handleNextDate = (): void => {
    setSelectedDate((current) => addDays(current, 1))
  }

  const handleContextEdit = (): void => {
    if (!contextMenuState) return
    onEditStart(contextMenuState.transaction)
    closeContextMenu()
  }

  const handleContextDuplicate = (): void => {
    if (!contextMenuState) return
    onDuplicate(contextMenuState.transaction)
    closeContextMenu()
  }

  const handleContextConfirm = (): void => {
    if (!contextMenuState) return
    onConfirmStart(contextMenuState.transaction)
    closeContextMenu()
  }

  const handleContextAllocation = (): void => {
    if (!contextMenuState) return
    onAllocationStart(contextMenuState.transaction)
    closeContextMenu()
  }

  const handleContextRefund = (): void => {
    if (!contextMenuState) return
    onRefundStart(contextMenuState.transaction)
    closeContextMenu()
  }

  const handleContextDelete = (): void => {
    if (!contextMenuState) return
    void onDelete(contextMenuState.transaction)
    closeContextMenu()
  }

  return (
    <section className={styles.agendaLayout}>
      <div className={styles.agendaHero}>
        <div className={styles.agendaTitleRow}>
          <div>
            <span>Agenda financeira</span>
            <strong>{formatAgendaDate(selectedDate)}</strong>
            <p>Totais confirmados por data de {byConfirmation ? 'confirmação' : 'lançamento'}.</p>
          </div>
          <div className={styles.agendaHeroTotals}>
            <article>
              <span>Entradas</span>
              <strong className={styles.resultPositive}>{formatCurrency(selectedEntriesTotal)}</strong>
            </article>
            <article>
              <span>Saídas</span>
              <strong className={styles.resultNegative}>{formatCurrency(selectedOutcomesTotal)}</strong>
            </article>
          </div>
        </div>

        <div className={styles.agendaWeek}>
          <button type="button" onClick={handlePreviousDate}>
            <FiChevronLeft />
          </button>
          {dateStrip.map((day) => (
            <button
              key={day.key}
              type="button"
              className={day.key === selectedDate ? styles.agendaDayActive : styles.agendaDay}
              onClick={() => setSelectedDate(day.key)}
            >
              <span>{day.key === toDateKey(new Date()) ? 'Hoje' : day.label}</span>
              <strong>{day.day}</strong>
              {day.hasTransactions ? <i aria-hidden /> : null}
            </button>
          ))}
          <button type="button" onClick={handleNextDate}>
            <FiChevronRight />
          </button>
        </div>
      </div>

      <div className={styles.agendaFilterBar}>
        <span>Filtros:</span>
        <button type="button" className={filter === 'all' ? styles.agendaFilterActive : styles.agendaFilter} onClick={() => setFilter('all')}>
          Todos
        </button>
        <button type="button" className={filter === 'entrada' ? styles.agendaFilterActive : styles.agendaFilter} onClick={() => setFilter('entrada')}>
          Entradas
        </button>
        <button type="button" className={filter === 'saida' ? styles.agendaFilterActive : styles.agendaFilter} onClick={() => setFilter('saida')}>
          Saídas
        </button>
        <button type="button" className={filter === 'pending' ? styles.agendaFilterActive : styles.agendaFilter} onClick={() => setFilter('pending')}>
          Pendentes
        </button>
      </div>

      <div className={styles.agendaTimeline}>
        {selectedTransactions.length === 0 ? (
          <p className={styles.empty}>Nenhuma transação encontrada para essa data.</p>
        ) : (
          selectedTransactions.map((transaction) => {
            const isEditing = editingId === reportRowKey(transaction) && editingDraft !== null
            return (
              <AgendaTransactionCard
                key={transaction.id}
                transaction={transaction}
                isEditing={isEditing}
                editingDraft={editingDraft}
                categoryOptions={categoryOptions[transaction.type]}
                formatCurrency={formatCurrency}
                formatDate={formatDate}
                isSavingEdit={isSavingEdit}
                onEditChange={onEditChange}
                onEditSave={onEditSave}
                onEditCancel={onEditCancel}
                onOpenContextMenu={openContextMenu}
              />
            )
          })
        )}
        <span className={styles.agendaEndMarker}>Fim do dia</span>
      </div>

      <TransactionContextMenu
        canConfirm={contextMenuState ? !contextMenuState.transaction.isConfirmed : false}
        isLocked={contextMenuState ? isActionLocked(contextMenuState.transaction) : false}
        coordinates={contextMenuState?.coordinates ?? null}
        isConfirming={Boolean(contextMenuState && confirmingId === contextMenuState.transaction.id)}
        isDeleting={Boolean(contextMenuState && deletingId === contextMenuState.transaction.id)}
        isOpen={contextMenuState !== null}
        onClose={closeContextMenu}
        onConfirm={handleContextConfirm}
        onDelete={handleContextDelete}
        onDuplicate={handleContextDuplicate}
        onAllocation={handleContextAllocation}
        onEdit={handleContextEdit}
        onRefund={handleContextRefund}
      />
    </section>
  )
}

interface AgendaTransactionCardProps {
  transaction: Transaction
  isEditing: boolean
  editingDraft: Transaction | null
  categoryOptions: string[]
  formatCurrency: (value: number) => string
  formatDate: (value: string) => string
  isSavingEdit: boolean
  onEditChange: (field: EditField, value: string | boolean) => void
  onEditSave: () => Promise<void>
  onEditCancel: () => void
  onOpenContextMenu: (transaction: Transaction, event: MouseEvent<HTMLButtonElement>) => void
}

const AgendaTransactionCard = ({
  transaction,
  isEditing,
  editingDraft,
  categoryOptions,
  formatCurrency,
  formatDate,
  isSavingEdit,
  onEditChange,
  onEditSave,
  onEditCancel,
  onOpenContextMenu
}: AgendaTransactionCardProps): JSX.Element => {
  const isEntrada = transaction.type === 'entrada'
  const Icon = isEntrada ? FiArrowDown : FiArrowUp
  const statusLabel = getTransactionStatusLabel(transaction)
  const hasZeroImpact = isRefundedOrCanceled(transaction)

  return (
    <article className={`${styles.agendaCard} ${isEntrada ? styles.agendaCardIncome : styles.agendaCardExpense}`.trim()}>
      <div className={styles.agendaTimeRail}>
        <span>{transaction.isConfirmed ? 'Confirmado' : 'Pendente'}</span>
        <strong><TransactionDates item={transaction} /></strong>
      </div>

      <div className={styles.agendaCardIcon}>
        <Icon aria-hidden />
      </div>

      <div className={styles.agendaCardBody}>
        {isEditing && editingDraft ? (
          <div className={styles.agendaEditGrid}>
            <input
              type="date"
              className={styles.cellInput}
              value={editingDraft.date}
              onChange={(event) => onEditChange('date', event.target.value)}
            />
            <select
              className={styles.cellInput}
              value={editingDraft.category}
              onChange={(event) => onEditChange('category', event.target.value)}
            >
              {getCategorySelectOptions(categoryOptions, editingDraft.category).map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
            <input
              type="text"
              className={styles.cellInput}
              value={editingDraft.description}
              onChange={(event) => onEditChange('description', event.target.value)}
            />
            <input
              type="number"
              step="0.01"
              min="0"
              className={styles.cellInput}
              value={String(editingDraft.amount)}
              onChange={(event) => onEditChange('amount', event.target.value)}
            />
            <select
              className={styles.cellInput}
              value={editingDraft.paymentMethod}
              onChange={(event) => onEditChange('paymentMethod', event.target.value)}
            >
              <option value="pix">Pix</option>
              <option value="debito">Débito</option>
              <option value="dinheiro">Dinheiro</option>
              <option value="credito">Crédito</option>
            </select>
            <label className={styles.agendaCheck}>
              <input
                type="checkbox"
                checked={editingDraft.isConfirmed}
                onChange={(event) => onEditChange('isConfirmed', event.target.checked)}
              />
              Confirmado
            </label>
            {editingDraft.type === 'saida' ? (
              <label className={styles.agendaCheck}>
                <input
                  type="checkbox"
                  checked={editingDraft.isMonthlyCost}
                  onChange={(event) => onEditChange('isMonthlyCost', event.target.checked)}
                />
                Custo mensal
              </label>
            ) : null}
            <div className={styles.agendaEditActions}>
              <ButtonLoading type="button" loading={isSavingEdit} onClick={() => void onEditSave()}>
                Salvar
              </ButtonLoading>
              <Button type="button" variant="secondary" disabled={isSavingEdit} onClick={onEditCancel}>
                Cancelar
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className={styles.agendaCardTags}>
              <span>{isEntrada ? 'Entrada' : 'Saída'}</span>
              <span>{transaction.category}</span>
              {statusLabel ? <span>{statusLabel}</span> : null}
            </div>
            <h3>{transaction.description}</h3>
            <div className={styles.agendaMetaGrid}>
              <span><FiCalendar /> {formatDate(transaction.date)}</span>
              <span><FiCreditCard /> {formatPaymentMethod(transaction.paymentMethod)}</span>
              <span><FiRepeat /> {transaction.paymentMethod === 'credito' ? `${transaction.installmentNumber}/${transaction.installmentCount}` : 'Parcela única'}</span>
              <span><FiCheckCircle /> {getPeriodLabel(transaction)}</span>
              <span><FiDollarSign /> {transaction.isMonthlyCost ? 'Custo mensal' : 'Lançamento único'}</span>
              <span><FiShield /> {transaction.reimbursementResponsible ? `Reembolso: ${transaction.reimbursementResponsible}` : 'Sem reembolso'}</span>
            </div>
          </>
        )}
      </div>

      <div className={styles.agendaCardAmount}>
        <strong className={hasZeroImpact ? styles.zeroImpactAmount : undefined}>{formatCurrency(transaction.amount)}</strong>
        {!transaction.isConfirmed ? (
          <span className={styles.agendaPending}><FiAlertTriangle /> Pendente</span>
        ) : (
          <span className={styles.agendaConfirmed}><FiClock /> Confirmado</span>
        )}
      </div>

      {!isEditing ? (
        <button
          type="button"
          className={styles.agendaMenuButton}
          aria-label="Abrir menu da transação"
          onClick={(event) => onOpenContextMenu(transaction, event)}
        >
          <FiMoreVertical />
        </button>
      ) : null}
    </article>
  )
}
