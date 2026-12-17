import { addDays, endOfMonth, localDateToDateOnly as iso, startOfMonth } from '../assistant/date-utils'
import type { AssistantPeriod } from '../assistant/types'

export function periods(today = new Date()): AssistantPeriod[] {
  const year = today.getFullYear()
  const last = new Date(year, today.getMonth() - 1, 1)
  const range = (label: string, start: Date, end: Date) => ({ label, start: iso(start), end: iso(end) })
  return [
    range('Este mês', startOfMonth(today), endOfMonth(today)),
    range('Mês passado', last, endOfMonth(last)),
    range('Hoje', today, today),
    range('Últimos 7 dias', addDays(today, -6), today),
    range('Este ano', new Date(year, 0, 1), new Date(year, 11, 31)),
    range('Próximos 30 dias', today, addDays(today, 29))
  ]
}

export function previousPeriod(period: AssistantPeriod): AssistantPeriod {
  const start = new Date(period.start + 'T12:00:00')
  const end = new Date(period.end + 'T12:00:00')
  const previousEnd = addDays(start, -1)
  const fullMonths = start.getDate() === 1 && iso(endOfMonth(end)) === period.end
  const months = (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth() + 1
  const days = Math.round((end.getTime() - start.getTime()) / 86400000) + 1
  const previousStart = fullMonths ? new Date(start.getFullYear(), start.getMonth() - months, 1) : addDays(start, -days)
  return { start: iso(previousStart), end: iso(previousEnd) }
}

export const periodLabel = ({ start, end }: AssistantPeriod) => {
  const br = (day: string) => day.split('-').reverse().join('/')
  return start === end ? br(start) : br(start) + ' a ' + br(end)
}
