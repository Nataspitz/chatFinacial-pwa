export type ReportLayoutMode = 'list' | 'agenda'

export const REPORT_LAYOUT_STORAGE_KEY = 'chatfinacial.report.layout'

export const reportLayoutOptions: Array<{ value: ReportLayoutMode; label: string }> = [
  { value: 'list', label: 'Lista' },
  { value: 'agenda', label: 'Agenda' }
]

export const isReportLayoutMode = (value: string | null): value is ReportLayoutMode =>
  value === 'list' || value === 'agenda'

export const getStoredReportLayout = (): ReportLayoutMode => {
  if (typeof window === 'undefined') return 'list'

  const stored = window.localStorage.getItem(REPORT_LAYOUT_STORAGE_KEY)
  if (stored === 'calendar') return 'agenda'
  return isReportLayoutMode(stored) ? stored : 'list'
}

export const storeReportLayout = (value: ReportLayoutMode): void => {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(REPORT_LAYOUT_STORAGE_KEY, value)
}
