import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react'
import { supabase } from '../lib/supabase'
import { setFinancialAuditLockedPeriods } from '../services/financial-audit-lock'

const AuditContext = createContext({
  enabled: true, failed: false, saving: false,
  change: async (_enabled: boolean) => false
})
export const useAuditPreference = () => useContext(AuditContext)

export function AuditProvider({ userId, children }: PropsWithChildren<{ userId: string }>) {
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    let active = true
    setFinancialAuditLockedPeriods([])
    const load = async () => {
      try {
        const { data, error } = await supabase.from('financial_audit_preferences')
          .select('enabled').eq('user_id', userId).maybeSingle()
        if (error) throw error
        if (active) setEnabled(data?.enabled ?? true)
      } catch {
        if (active) {
          setFailed(true)
          setEnabled(true)
        }
      }
    }
    void load()
    return () => { active = false }
  }, [userId])

  const change = async (value: boolean) => {
    setSaving(true)
    try {
      const { data, error } = await supabase.from('financial_audit_preferences')
        .upsert({ user_id: userId, enabled: value }).select('enabled').single()
      if (error || data?.enabled !== value) return false
      setFinancialAuditLockedPeriods([])
      setEnabled(value)
      return true
    } catch {
      return false
    } finally {
      setSaving(false)
    }
  }
  if (enabled === null) return <p role="status">Carregando preferências…</p>
  return <AuditContext.Provider value={{ enabled, failed, saving, change }}>{children}</AuditContext.Provider>
}
