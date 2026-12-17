import { addDays, localDateToDateOnly } from '../../../features/chat/assistant/date-utils'
import { periodLabel, type AtlasMemory } from '../../../features/chat/brain'
import actions from '../Actions.module.css'
import { useMemo, useState } from 'react'
import { useAuditPreference } from '../../../contexts/AuditContext'
import { getFinancialAuditLockCutoffDate } from '../../../services/financial-audit-lock'
import type { AssistantResponse, TransactionDraft } from '../../../features/chat/assistant'
import styles from '../Chat.module.css'

interface AssistantResponseViewProps {
  memory: AtlasMemory
  onEditDraft?: (value: TransactionDraft) => void
  response: AssistantResponse
  disabled?: boolean
  onSendMessage: (message: string, displayMessage?: string) => void
}

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const PAGE_SIZE = 8

const formatDate = (value: string): string => {
  const [year, month, day] = value.split('-')
  return year && month && day ? `${day}/${month}/${year}` : value
}

const getValueClassName = (value: number): string =>
  value >= 0 ? styles.positiveValue : styles.negativeValue

export const AssistantResponseView = ({
  response,
  disabled = false,
  memory,
  onEditDraft,
  onSendMessage
}: AssistantResponseViewProps) => {
  const { enabled } = useAuditPreference()
  const filters = <div className={styles.messageActions}>
    {response.quickActions?.map(action => <button key={action.value} type="button" className={styles.actionButtonSecondary}
      disabled={disabled} onClick={() => onSendMessage(action.value, action.label)}>{action.label}</button>)}
  </div>
  if (response.type === 'transactions_list') {
    return (
      <><TransactionsListResponse response={response} disabled={disabled} />{filters}</>
    )
  }

  if (response.type === 'transaction_draft') {
    const { draft } = response
    const choices = memory.choices(draft.type)
    const duplicate = !disabled && memory.duplicate(draft)
    const update = (patch: Partial<TransactionDraft>) => onEditDraft?.({ ...draft, ...patch })
    const future = draft.date > new Date().toLocaleDateString('sv-SE')
    const blocked = enabled && draft.date && draft.date < getFinancialAuditLockCutoffDate()
    const invalidAmount = draft.amount <= 0 || Math.abs(draft.amount * 100 - Math.round(draft.amount * 100)) > 0.000001
    const invalid = !draft.description.trim() || !draft.date || invalidAmount || !!blocked
    return (
      <div className={styles.responseBlock}>
        <p className={styles.body}>{response.message}</p>
        <fieldset className={styles.draftCard} disabled={disabled} data-active-draft={!disabled}>
          {!disabled && <>
            <div className={styles.suggestions}>
              <span>Descrição e categoria</span>
              <div className={actions.chips}>
                {choices.map((item, i) => <button type="button" key={item.name + i}
                  aria-pressed={draft.description === item.name && draft.categoryHint === item.category}
                  onClick={() => update({ description: item.name, categoryHint: item.category,
                    paymentMethod: item.paymentMethod ?? draft.paymentMethod })}>{item.name}</button>)}
              </div>
            </div>
            <div className={styles.suggestions}>
              <div className={actions.chips}>
                {[-1, 0, 1].map(offset => {
                  const date = localDateToDateOnly(addDays(new Date(), offset))
                  return <button key={date} type="button" aria-pressed={date === draft.date}
                    onClick={() => update({ date, confirmEarly: false })}>{['Ontem', 'Hoje', 'Amanhã'][offset + 1]}</button>
                })}
              </div>
            </div>
          </>}
          <label>Tipo<select value={draft.type} onChange={e => update({ type: e.target.value as TransactionDraft['type'] })}>
            <option value="income">Entrada</option><option value="expense">Saída</option>
          </select></label>
          <label>Valor (R$)<input type="number" min="0.01" step="0.01" value={draft.amount || ''}
            onChange={e => update({ amount: Number(e.target.value) })} /></label>
          <label>Descrição<input value={draft.description} onChange={e => update({ description: e.target.value })} /></label>
          <label>Categoria<input list={disabled ? undefined : 'atlas-categories'} placeholder="Geral" value={draft.categoryHint ?? 'Geral'}
            onChange={e => update({ categoryHint: e.target.value })} /></label>
          {!disabled && <datalist id="atlas-categories">{memory.categories.map(name => <option value={name} key={name} />)}</datalist>}
          <label>Pagamento<select value={draft.paymentMethod ?? 'pix'} onChange={e => update({ paymentMethod: e.target.value as TransactionDraft['paymentMethod'] })}>
            <option value="pix">Pix</option><option value="dinheiro">Dinheiro</option>
            <option value="debito">Débito</option><option value="credito">Crédito</option>
          </select></label>
          <label>Data<input type="date" value={draft.date} onChange={e => update({ date: e.target.value, confirmEarly: false })} /></label>
          <label>Situação<select disabled={!future} value={!future || draft.confirmEarly ? 'confirmed' : 'forecast'}
            onChange={e => update({ confirmEarly: e.target.value === 'confirmed' })}>
            <option value="forecast">Previsto</option><option value="confirmed">Confirmado</option>
          </select></label>
          {duplicate && <small role="status" className={styles.warning}>Já existe um lançamento com esta descrição, valor e data. Confira antes de confirmar outra vez.</small>}
          {invalidAmount && !!draft.amount && <small role="alert">Informe um valor positivo com até duas casas decimais.</small>}
          {blocked && <small role="alert">A auditoria bloqueia datas anteriores a {formatDate(getFinancialAuditLockCutoffDate())}.</small>}
        </fieldset>
        <div className={styles.messageActions}>
          <button
            type="button"
            className={styles.actionButton}
            disabled={disabled || invalid}
            onClick={() => onSendMessage('confirmar', 'Confirmar')}
          >
            Confirmar
          </button>
          {!draft.confirmEarly && <button type="button" className={styles.actionButtonSecondary}
            disabled={disabled} onClick={() => onSendMessage('vários lançamentos', 'Adicionar outro')}>
            Adicionar outro
          </button>}
          <button
            type="button"
            className={styles.actionButtonSecondary}
            disabled={disabled}
            onClick={() => onSendMessage('cancelar', 'Cancelar')}
          >
            Cancelar
          </button>
        </div>
      </div>
    )
  }

  if (response.type === 'summary') {
    return (
      <div className={styles.responseBlock}>
        <p className={styles.body}>{response.message}</p>
        <div className={styles.metricGrid}>
          <Metric label="Entradas" value={response.data.incomeTotal} />
          <Metric label="Despesas" value={-response.data.expenseTotal} />
          <Metric label="Resultado" value={response.data.balance} />
          <div className={styles.metricCard}>
            <span>Transações</span>
            <strong>{response.data.transactionCount}</strong>
          </div>
        </div>
        {response.previous && <>
          <strong>Período anterior · {periodLabel(response.previous.period)}</strong>
          <div className={styles.metricGrid}>
            <Metric label="Entradas" value={response.previous.incomeTotal} />
            <Metric label="Despesas" value={-response.previous.expenseTotal} />
            <Metric label="Resultado anterior" value={response.previous.balance} />
            <Metric label="Variação do resultado" value={response.data.balance - response.previous.balance} />
          </div>
        </>}
        {response.forecast && <>
          <strong>Previsto</strong>
          <div className={styles.metricGrid}>
            <Metric label="Entradas" value={response.forecast.incomeTotal} />
            <Metric label="Despesas" value={-response.forecast.expenseTotal} />
            <Metric label="Resultado" value={response.forecast.balance} />
          </div>
        </>}
        {filters}
      </div>
    )
  }

  if (response.type === 'balance') {
    return (
      <div className={styles.responseBlock}>
        <p className={styles.body}>{response.message}</p>
        <div className={styles.metricGrid}>
          <Metric label="Entradas" value={response.data.incomeTotal} />
          <Metric label="Despesas" value={-response.data.expenseTotal} />
          <Metric label="Resultado" value={response.data.balance} />
        </div>
        {filters}
      </div>
    )
  }

  return (
    <div className={styles.responseBlock}>
      <p className={styles.body}>{response.message}</p>
      {filters}
    </div>
  )
}

interface TransactionsListResponseProps {
  response: Extract<AssistantResponse, { type: 'transactions_list' }>
  disabled: boolean
}

const TransactionsListResponse = ({ response, disabled }: TransactionsListResponseProps) => {
  const [page, setPage] = useState(1)
  const total = response.data.length
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const safePage = Math.min(Math.max(1, page), totalPages)
  const start = (safePage - 1) * PAGE_SIZE
  const currentItems = response.data.slice(start, start + PAGE_SIZE)

  const grouped = useMemo(
    () => ({
      entries: currentItems.filter((item) => item.type === 'entrada'),
      outcomes: currentItems.filter((item) => item.type === 'saida')
    }),
    [currentItems]
  )

  const renderGroup = (
    title: string,
    items: typeof currentItems,
    amountClassName: string
  ) => {
    if (items.length === 0) return null
    return (
      <div className={styles.compactList}>
        <span className={styles.hintText}>{title}</span>
        {items.map((transaction) => (
          <div key={transaction.id + transaction.date} className={styles.transactionItem}>
            <div>
              <strong>{transaction.description}</strong>
              <span>
                {formatDate(transaction.date)} · {transaction.category}
              </span>
            </div>
            <strong className={amountClassName}>{currency.format(transaction.amount)}</strong>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className={styles.responseBlock}>
      <p className={styles.body}>{response.message}</p>

      {response.byCategory?.map(group => <Metric key={group.category} label={group.category} value={group.balance} />)}
      {renderGroup('Entradas', grouped.entries, styles.positiveValue)}
      {renderGroup('Saídas', grouped.outcomes, styles.negativeValue)}

      {totalPages > 1 ? (
        <div className={styles.messageActions}>
          <button
            type="button"
            className={styles.actionButtonSecondary}
            disabled={disabled || safePage <= 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Página anterior
          </button>
          <span className={styles.hintText}>
            Página {safePage} de {totalPages}
          </span>
          <button
            type="button"
            className={styles.actionButtonSecondary}
            disabled={disabled || safePage >= totalPages}
            onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
          >
            Próxima página
          </button>
        </div>
      ) : null}
    </div>
  )
}

interface MetricProps {
  label: string
  value: number
}

const Metric = ({ label, value: amount }: MetricProps) => (
  <div className={styles.metricCard}>
    <span>{label}</span>
    <strong className={getValueClassName(amount)}>{currency.format(amount || 0)}</strong>
  </div>
)
