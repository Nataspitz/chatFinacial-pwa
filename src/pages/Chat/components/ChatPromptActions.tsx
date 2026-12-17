import { useEffect, useRef, useState } from 'react'
import { Link, useInRouterContext } from 'react-router-dom'
import { FiArrowDownLeft, FiArrowUpRight, FiBarChart2, FiCalendar, FiChevronLeft, FiClock, FiFilter, FiGrid, FiLayers, FiRepeat, FiX } from 'react-icons/fi'
import { periods, periodLabel, type AtlasMemory, type Command, type Query } from '../../../features/chat/brain'
import type { AssistantEntities } from '../../../features/chat/assistant'
import styles from '../Actions.module.css'

interface Props {
  disabled: boolean
  writing: boolean
  history: AssistantEntities | null
  lastWasList: boolean
  memory: AtlasMemory
  loading: boolean
  failed: boolean
  onCommand: (command: Command) => void
  onClose?: () => void
  onLoad: () => void
}

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const destinations = [
  ['/report', 'Relatório e PDF'], ['/goals', 'Planejamento'], ['/notificacoes', 'Pendências'],
  ['/auditoria', 'Auditoria'], ['/dashboard', 'Dashboard'], ['/settings', 'Configurações']
]

export function ChatPromptActions({ disabled, writing, history, lastWasList, memory, loading, failed, onLoad, onCommand, onClose }: Props) {
  const [page, setPage] = useState<'main' | 'query' | 'repeat' | 'more'>('main')
  const panel = useRef<HTMLFieldSetElement>(null)
  useEffect(() => {
    const current = panel.current
    const list = current?.parentElement
    if (page !== 'main' && current && list) {
      list.scrollTop += current.getBoundingClientRect().top - list.getBoundingClientRect().top - 12
    }
  }, [page])
  const [view, setView] = useState<'summary' | 'list' | 'categories'>('summary')
  const dates = periods()
  const [filters, setFilters] = useState<Query>({ period: dates[0], scope: 'confirmed' })
  const lastPeriod = history?.period
  const inRouter = useInRouterContext()
  const change = (fields: AssistantEntities) => setFilters(prev => ({ ...prev, ...fields }))
  const submit = (filters: Query, view: 'summary' | 'list' | 'categories' = 'summary') =>
    onCommand({ kind: 'query', view, filters })
  const heading = { main: 'Ações rápidas', query: 'Consultar lançamentos', repeat: 'Repetir lançamento', more: 'Abrir no aplicativo' }[page]
  const scope = filters.comparePrevious ? 'previous' : filters.scope ?? 'confirmed'
  const invalid = !filters.period.start || !filters.period.end || filters.period.end < filters.period.start

  return <fieldset ref={panel} className={styles.panel} disabled={disabled} aria-label={heading}>
    <div className={styles.header}>
      {page !== 'main' && <button type="button" onClick={() => setPage('main')} aria-label="Voltar"><FiChevronLeft /></button>}
      <strong>{heading}</strong>
      {onClose && <button type="button" onClick={onClose} aria-label="Fechar ações"><FiX /></button>}
    </div>
    {page === 'main' && <>
      <div className={styles.grid}>
        <button className={styles.income} disabled={writing} onClick={() => onCommand({ kind: 'write', type: 'income' })}><FiArrowDownLeft />Criar entrada</button>
        <button className={styles.expense} disabled={writing} onClick={() => onCommand({ kind: 'write', type: 'expense' })}><FiArrowUpRight />Criar saída</button>
        <button onClick={() => submit({ period: dates[0] })}><FiBarChart2 />Resumo do mês</button>
        <button onClick={() => { setPage('query'); onLoad() }}><FiFilter />Consultar</button>
        <button onClick={() => submit({ type: 'expense', period: dates[0] }, 'categories')}><FiGrid />Gastos por categoria</button>
        <button disabled={writing} onClick={() => { setPage('repeat'); onLoad() }}><FiRepeat />Repetir lançamento</button>
      </div>
      <div className={styles.chips}>
        <button disabled={writing} onClick={() => onCommand({ kind: 'batch' })}><FiLayers />Vários lançamentos</button>
        <button onClick={() => submit({ period: dates[5], scope: 'forecast' }, 'list')}><FiCalendar />Próximos 30 dias</button>
        <button onClick={() => submit({ period: dates[0], comparePrevious: true })}><FiClock />Mês anterior × atual</button>
        {lastPeriod && <button onClick={() => submit({ ...history, period: lastPeriod }, history.groupByCategory ? 'categories' : lastWasList ? 'list' : 'summary')}>Refazer consulta</button>}
        {inRouter && <button onClick={() => setPage('more')}>Mais ações</button>}
      </div>
    </>}
    {page === 'more' && <div className={styles.grid}>
      {destinations.map(([to, name]) => <Link key={to} to={to}>{name}</Link>)}
    </div>}
    {page === 'repeat' && <>
      <small>Escolha uma operação avulsa para revisar com a data de hoje.</small>
      {loading ? <span role="status">Buscando lançamentos…</span> : failed ? <button onClick={onLoad}>Tentar de novo</button>
        : !memory.frequent.length ? <span>Ainda não há lançamentos avulsos com descrição para repetir.</span>
        : memory.frequent.map(({ suggestion, count }, i) => <button key={i} className={styles.repeat}
            onClick={() => onCommand({ kind: 'write', type: suggestion.type, repeat: suggestion })}>
            <span>{suggestion.description}<small>{suggestion.categoryHint} · {count} {count === 1 ? 'vez' : 'vezes'}</small></span>
            <strong>{suggestion.type === 'income' ? '+' : '−'} {money.format(suggestion.amount)}</strong>
          </button>)}
    </>}
    {page === 'query' && <>
      <div className={styles.chips}>
        {dates.map((period, index) => <button key={period.label} aria-pressed={filters.period.label === period.label}
          onClick={() => change(index === 5 ? { period, scope: 'forecast', comparePrevious: false } : { period })}>{period.label}</button>)}
      </div>
      <div className={styles.fields}>
        <label>De<input type="date" value={filters.period.start} onChange={e => change({ period: { start: e.target.value, end: filters.period.end } })} /></label>
        <label>Até<input type="date" value={filters.period.end} onChange={e => change({ period: { end: e.target.value, start: filters.period.start } })} /></label>
        <label>Movimento<select value={filters.type ?? ''} onChange={e => change({ type: e.target.value as Query['type'] || undefined })}>
          <option value="">Entradas e saídas</option><option value="income">Entradas</option><option value="expense">Saídas</option>
        </select></label>
        <label>Situação<select value={scope} onChange={e => {
          const mode = e.target.value
          change({ scope: mode === 'previous' ? 'confirmed' : mode as Query['scope'], comparePrevious: mode === 'previous' })
          if (mode === 'previous' || mode === 'compare') setView('summary')
        }}>
          <option value="confirmed">Confirmado</option><option value="forecast">Previsto</option>
          <option value="compare">Confirmado × previsto</option><option value="previous">Comparar períodos</option>
        </select></label>
        <label>Categoria<select value={filters.exactCategory ?? ''} onChange={e => change({ exactCategory: e.target.value || undefined })}>
          <option value="">{loading ? 'Carregando…' : 'Todas'}</option>
          {memory.categories.map(category => <option key={category}>{category}</option>)}
        </select></label>
        <label>Pagamento<select value={filters.paymentMethod ?? ''} onChange={e => change({ paymentMethod: e.target.value as Query['paymentMethod'] || undefined })}>
          <option value="">Todos</option><option value="pix">Pix</option><option value="dinheiro">Dinheiro</option>
          <option value="credito">Crédito</option><option value="debito">Débito</option>
        </select></label>
      </div>
      {failed && <small>Não consegui carregar as categorias. <button onClick={onLoad}>Tentar de novo</button></small>}
      <input aria-label="Buscar descrição" placeholder="Buscar por descrição (opcional)" value={filters.description ?? ''}
        onChange={e => change({ description: e.target.value || undefined })} />
      {scope !== 'previous' && scope !== 'compare' && <div className={styles.chips}>
        {(['summary','list','categories'] as const).map((item, i) => <button key={item} aria-pressed={view === item}
          onClick={() => setView(item)}>{['Resumo','Lista','Por categoria'][i]}</button>)}
      </div>}
      <button className={styles.primary} disabled={invalid} onClick={() => submit(filters, view)}>
        {invalid ? 'Confira o período' : 'Consultar · ' + periodLabel(filters.period)}
      </button>
    </>}
  </fieldset>
}
