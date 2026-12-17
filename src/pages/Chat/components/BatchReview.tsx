import { useEffect, useRef } from 'react'
import { NumericFormat } from 'react-number-format'
import { FiCheck, FiPlus, FiTrash2, FiRotateCcw, FiAlertCircle } from 'react-icons/fi'
import { addDays, localDateToDateOnly } from '../../../features/chat/assistant/date-utils'
import { batchPrompt, displayDate, issue, maxRows, money, totals, type BatchState, type Edit, type Patch } from '../../../features/chat/brain/ledger/model'
import type { AtlasMemory } from '../../../features/chat/brain'
import styles from '../BatchReview.module.css'

interface Props {
  batch: BatchState
  memory: AtlasMemory
  lockedBefore?: string
  active: boolean
  busy: boolean
  onEdit: (edit: Edit, hold?: boolean) => void
  onSend: (message: string, label: string) => void
}

const payments = { pix: 'Pix', dinheiro: 'Dinheiro', credito: 'Crédito', debito: 'Débito' }

export function BatchReview({ batch, memory, lockedBefore, active, busy, onEdit, onSend }: Props) {
  const { items, focus, choice } = batch
  const index = items.findIndex(row => row.id === focus)
  const row = items[index]
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const container = list.current
    const button = container?.querySelector<HTMLButtonElement>('[aria-pressed=true]')
    if (button && container) {
      const top = button.offsetTop
      if (top < container.scrollTop || top + button.offsetHeight > container.scrollTop + container.clientHeight) {
        container.scrollTop = top
      }
    }
  }, [focus])
  const now = new Date()
  const today = localDateToDateOnly(now)
  const missing = items.filter(item => issue(item, lockedBefore))
  const undated = items.filter(item => !item.date && !item.dateError)
  const summary = totals(items, today)
  const update = (patch: Patch, hold = false) => onEdit({ op: 'update', ids: [focus], patch, typing: hold }, hold)
  const pending = issue(row, lockedBefore)
  const prompt = batchPrompt(batch, lockedBefore)
  const save = 'Salvar ' + items.length + (items.length === 1 ? ' lançamento' : ' lançamentos')
  const choiceLabel = choice?.remove ? 'Remover' : 'Item'
  const suggestions = row.type ? memory.choices(row.type) : []
  const count = items.length - missing.length

  return <fieldset className={styles.review} disabled={busy || !active} data-active-draft={active} aria-label="Revisão do lote">
    <div className={styles.top}>
      <strong>{items.length === 1 ? '1 lançamento' : items.length + ' lançamentos'}</strong>
      <span>{count} de {items.length} completos</span>
    </div>
    {batch.notice && batch.notice !== prompt && <p role="alert" className={styles.warning}>{batch.notice}</p>}
    <p className={styles.question}>{prompt}</p>
    {choice && <div className={styles.options}>
      {items.map((item, i) => choice.ids.includes(item.id) && <button key={item.id}
        onClick={() => onEdit({ op: 'choose', id: item.id })}>{choiceLabel} {i + 1} · {item.amount ? money(item.amount) : item.description}</button>)}
      <button onClick={() => onEdit({ op: 'focus', id: focus })}>Ignorar ajuste</button>
    </div>}
    <div className={styles.rows} ref={list}>
      {items.map((item, i) => {
        const problem = issue(item, lockedBefore)
        const status = item.dateError ? 'Data inválida' : !item.date ? 'Sem data' : displayDate(item.date) + (item.date > today ? ' · Previsto' : ' · Confirmado')
        const label = ['Item ' + (i + 1), item.description || 'Sem descrição', status,
          item.type === 'income' ? 'Entrada' : item.type === 'expense' ? 'Saída' : 'Sem tipo',
          item.amount ? money(item.amount) : 'Sem valor', item.categoryHint, payments[item.paymentMethod ?? 'pix'],
          problem?.question || 'Completo'].filter(Boolean).join(', ')
        return <button type="button" key={item.id} aria-label={label} aria-pressed={focus === item.id} disabled={!!choice}
          onClick={() => onEdit({ op: 'focus', id: item.id })}>
          <span>{i + 1}</span>
          <span>{item.description || 'Sem descrição'}<small>{status}</small>
            <small>{item.categoryHint || 'Geral'} · {payments[item.paymentMethod ?? 'pix']}</small>
          </span>
          <strong className={item.type === 'income' ? styles.positive : item.type ? styles.negative : undefined}>
            {item.amount ? (item.type === 'income' ? '+ ' : item.type ? '− ' : '') + money(item.amount) : 'Sem valor'}
          </strong>
          {problem ? <FiAlertCircle aria-label={problem.question} /> : <FiCheck aria-label="Completo" />}
        </button>
      })}
    </div>

    {!missing.length && !choice && <div className={styles.summary}>
      {summary.map(({ income, expense, result }, i) => (income || expense) ? <div key={i}>
        <span>{i ? 'Previsto' : 'Confirmado'}<small>Entradas {money(income)} · Saídas {money(expense)}</small></span>
        <strong>{money(result)}</strong>
      </div> : null)}
    </div>}
    {!choice && <div className={styles.edit} key={row.id}>
      <div className={styles.top}>
        <strong>Editar item {index + 1}</strong>
        {items.length > 1 && <button onClick={() => onEdit({ op: 'remove', id: row.id })}><FiTrash2 /> Remover</button>}
      </div>
      {row.raw && <small className={styles.raw}>“{row.raw}”</small>}
      <div className={styles.options}>
        <button aria-pressed={row.type === 'income'} onClick={() => update({ type: 'income' }, true)}>Entrada</button>
        <button aria-pressed={row.type === 'expense'} onClick={() => update({ type: 'expense' }, true)}>Saída</button>
      </div>
      <div className={styles.fields}>
        <label>Valor (R$)
          <NumericFormat value={row.amount ?? ''} decimalSeparator="," thousandSeparator="." decimalScale={2}
            allowNegative={false} inputMode="decimal" placeholder="0,00" onValueChange={({ floatValue }, source) => {
              if (source.source === 'event') update({ amount: floatValue }, true)
            }} />
        </label>
        <label>Data<input type="date" value={row.date ?? ''} onChange={event => update({ date: event.target.value }, true)} /></label>
        <label className={styles.wide}>Descrição<input value={row.description ?? ''}
          placeholder="Ex. Limpeza do chalé" onChange={event => update({ description: event.target.value }, true)} /></label>
        <label>Categoria<input list="batch-categories" placeholder="Geral" value={row.categoryHint ?? ''}
          onChange={event => update({ categoryHint: event.target.value }, true)} /></label>
        <datalist id="batch-categories">{memory.categories.map(name => <option value={name} key={name} />)}</datalist>
        <label>Pagamento<select value={row.paymentMethod} onChange={event => update({ paymentMethod: event.target.value as keyof typeof payments }, true)}>
          {Object.entries(payments).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
      </div>
      {pending && <small>{pending.question}</small>}
      {!row.description && <div className={styles.options}>
        {suggestions.map(({ name, category, paymentMethod }, i) => <button key={i} onClick={() => update({
          description: name, categoryHint: category, paymentMethod: paymentMethod ?? row.paymentMethod
        })}>{name}</button>)}
      </div>}
      <div className={styles.options}>
        {[-1, 0, 1].map(offset => {
          const date = localDateToDateOnly(addDays(now, offset))
          return <button key={date} aria-pressed={row.date === date} disabled={!!lockedBefore && date < lockedBefore}
            onClick={() => update({ date })}>{['Ontem', 'Hoje', 'Amanhã'][offset + 1]}</button>
        })}
        {undated.length > 1 && <button onClick={() => onEdit({ op: 'update', ids: undated.map(item => item.id), patch: { date: today } })}>
          Hoje nos {undated.length} sem data
        </button>}
        {missing.length > 0 && !pending && <button onClick={() => onEdit({ op: 'focus', id: missing[0].id })}>Próximo incompleto</button>}
      </div>
    </div>}

    <div className={styles.options}>
      <button disabled={items.length >= maxRows || !!choice} onClick={() => onEdit({ op: 'add', items: [{ raw: '' }] })}><FiPlus /> Adicionar item</button>
      <button disabled={!batch.history.length} onClick={() => onEdit({ op: 'undo' })}><FiRotateCcw /> Desfazer</button>
    </div>
    {batch.duplicateCheck && <p role="alert">Há possíveis duplicatas. Confira os itens sinalizados acima.</p>}
    <div className={styles.options}>
      <button className={styles.save} disabled={!!missing.length || !!choice}
        onClick={() => onSend(batch.duplicateCheck ? 'confirmar mesmo assim' : 'confirmar lote', batch.duplicateCheck ? 'Confirmar mesmo assim' : save)}>
        {batch.duplicateCheck ? 'Confirmar mesmo assim' : save}
      </button>
      <button onClick={() => onSend('cancelar lote', 'Cancelar lote')}>Cancelar lote</button>
    </div>
  </fieldset>
}
