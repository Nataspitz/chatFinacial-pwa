import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { createSupabaseChain } from '../shared/supabase-chain.mock'
import { AuditProvider } from '../../src/contexts/AuditContext'
import { AuditSettingsPanel } from '../../src/pages/Settings/components/AuditSettingsPanel'
import { Auditoria } from '../../src/pages/Auditoria/Auditoria'

vi.mock('../../src/services/financial-audit.service', () => ({
  financialAuditService: {
    getActiveMonth: () => '2026-06-01',
    mandatoryStartMonth: '2026-05-01',
    isMonthMandatory: () => true,
    ensureAuditsForMonth: async () => [],
    getHistory: async () => []
  }
}))

const from = vi.hoisted(() => vi.fn())
vi.mock('../../src/lib/supabase', () => ({ supabase: { from } }))

it('começa ativa, salva por usuário e mantém o bloqueio de acesso até reativar', async () => {
  const chain = createSupabaseChain({ data: null, error: null })
  from.mockReturnValue(chain)
  chain.single.mockResolvedValueOnce({ data: { enabled: false } }).mockResolvedValueOnce({ data: { enabled: true } })
  const view = render(<MemoryRouter><AuditProvider userId="a"><AuditSettingsPanel /></AuditProvider></MemoryRouter>)
  fireEvent.click(await screen.findByText('Desativar auditoria'))
  expect(await screen.findByText('Ativar auditoria')).toBeVisible()
  expect(chain.upsert).toHaveBeenCalledWith({ user_id: 'a', enabled: false })
  view.rerender(<MemoryRouter><AuditProvider userId="a"><Auditoria /></AuditProvider></MemoryRouter>)
  expect(screen.getByRole('heading', { name: /auditorias estão pausadas/ })).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Reativar auditorias' }))
  expect(await screen.findByText('Auditoria financeira')).toBeVisible()
  expect(chain.upsert).toHaveBeenLastCalledWith({ user_id: 'a', enabled: true })
})

it('preserva a preferência anterior quando a gravação falha', async () => {
  const chain = createSupabaseChain({ data: { enabled: false } })
  chain.single.mockResolvedValue({ error: new Error('offline') })
  from.mockReturnValue(chain)
  render(<AuditProvider userId="b"><AuditSettingsPanel /></AuditProvider>)
  fireEvent.click(await screen.findByText('Ativar auditoria'))
  expect(await screen.findByText(/preferência anterior/)).toBeVisible()
  expect(screen.getByText('Auditoria desativada')).toBeVisible()
})
