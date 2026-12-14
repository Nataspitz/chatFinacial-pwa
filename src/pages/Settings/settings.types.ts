export type SettingsSection = 'transactions' | 'appearance' | 'audit' | 'account'

export interface AccountSettingsDraft {
  fullName: string
  phone: string
  companyName: string
  preferredCurrency: string
}
