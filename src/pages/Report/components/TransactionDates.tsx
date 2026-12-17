import type { Transaction } from '../../../types/transaction.types'
import { confirmationDay } from '../../../utils/report-period'
import { formatDate } from './report-page.date-utils'

export const TransactionDates = ({ item }: { item: Transaction }) => {
  const day = confirmationDay(item)
  const early = day && day < item.date
  const label = early ? (item.type === 'entrada' ? 'Recebido' : 'Pago') : 'Confirmado'
  return <span>
    {early || !item.isConfirmed ? 'Previsto para ' : ''}{formatDate(item.date)}
    {day && day !== item.date && <small style={{ display: 'block' }}>{label} em {formatDate(day)}</small>}
  </span>
}
