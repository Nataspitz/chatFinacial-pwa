import type { Transaction } from '../../types/transaction.types'

export type DashboardViewMode = 'monthly' | 'annual'

export interface NormalizedTransaction extends Transaction {
  parsedDate: Date
  year: number
  month: number
  day: number
}

export interface PeriodTotals {
  revenue: number
  expense: number
  profit: number
}

export interface CandleDatum {
  x: number
  y: [number, number, number, number]
}

export interface PerformanceOverviewPoint {
  label: string
  revenue: number
  expense: number
  profit: number
  cumulativeProfit: number
}

export interface TimePoint {
  label: string
  revenue: number
  expense: number
  profit: number
  year: number
  month: number
}

export interface HealthSnapshot {
  asOf: string
  previousEnd: string
  closedEnd: string
  cash: number | null
  cashChange: number | null
  burn: number | null
  runway: number | null
  growth: number | null
}

export interface CategorySlice {
  name: string
  value: number
}

export interface CategoryBreakdown {
  revenue: CategorySlice[]
  expense: CategorySlice[]
}
