-- Keep the PWA's public tables, row types, triggers and RPC signatures in place.
-- Supabase runs the migration atomically. Fail quickly rather than block the app.
set local lock_timeout = '3s';

-- Remove inherited and explicit grants, including TRUNCATE (not protected by RLS).
-- Only these application tables are in scope. Service and migration roles are unchanged.
revoke all on table
  public.companies, public.business_settings, public.transaction_categories,
  public.transaction_settings, public.transactions, public.goals,
  public.cash_planning_movements, public.financial_audits,
  public.financial_audit_preferences, public.financial_monthly_summaries
from public, anon, authenticated;

grant select, insert, update on table
  public.companies, public.business_settings, public.transaction_settings,
  public.financial_audit_preferences, public.goals
to authenticated;
-- Only the columns used by the creation and certificate RPCs. Do not allow
-- rewriting the owner, the period or the unlock date of an existing audit.
grant select, insert (user_id, month_ref, audit_slice, period_start, period_end, unlock_at),
  update (status, confirmed_at, confirmed_by, certificate_bucket, certificate_path,
          certificate_mime_type, certificate_size_bytes, certificate_assertion_id,
          certificate_generated_at, certificate_verdict, certificate_agent_id)
on table public.financial_audits to authenticated;
grant select, insert, update, delete on table
  public.transaction_categories, public.transactions, public.cash_planning_movements
to authenticated;
grant select on table public.financial_monthly_summaries to authenticated;

-- Triggers run via their existing bindings, never via client RPC. Only the
-- backend and the guarded session entry point may pass a user ID to the writer.
revoke execute on function
  public.handle_new_user_account_setup(),
  public.refresh_financial_monthly_summaries_after_transaction_change(),
  public.refresh_financial_monthly_summaries_for_user(uuid, integer),
  public.ensure_transaction_confirmation_state(),
  public.prevent_closed_financial_period_transaction_changes(),
  public.set_financial_audits_updated_at(),
  public.set_financial_monthly_summaries_updated_at(),
  public.set_goals_updated_at(),
  public.set_transaction_categories_updated_at(),
  public.set_transaction_settings_updated_at(),
  public.set_transactions_updated_at(),
  public.set_updated_at()
from public, anon, authenticated;

alter function public.set_financial_audits_updated_at() set search_path = '';
alter function public.set_financial_monthly_summaries_updated_at() set search_path = '';
alter function public.set_goals_updated_at() set search_path = '';
alter function public.set_transaction_categories_updated_at() set search_path = '';
alter function public.set_transaction_settings_updated_at() set search_path = '';
alter function public.set_transactions_updated_at() set search_path = '';
alter function public.set_updated_at() set search_path = '';
alter function public.handle_new_user_account_setup() set search_path = '';
alter function public.refresh_financial_monthly_summaries_after_transaction_change() set search_path = '';
alter function public.refresh_financial_monthly_summaries_for_user(uuid, integer) set search_path = '';

-- The category upsert already uses auth.uid() and can follow ordinary RLS.
alter function public.ensure_transaction_category(text, text) security invoker;
alter function public.ensure_transaction_category(text, text) set search_path = '';

-- Keep the privileged call outside exposed schemas. No client-supplied owner.
create schema finance_internal;
revoke all on schema finance_internal from public, anon, authenticated;
grant usage on schema finance_internal to authenticated, service_role;

create function finance_internal.refresh_own_summaries(p_year integer)
returns setof public.financial_monthly_summaries
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null then
    raise exception 'Usuario nao autenticado' using errcode = '42501';
  end if;
  return query select * from public.refresh_financial_monthly_summaries_for_user(actor, p_year);
end;
$$;
revoke all on function finance_internal.refresh_own_summaries(integer) from public, anon;
grant execute on function finance_internal.refresh_own_summaries(integer) to authenticated, service_role;

create or replace function public.refresh_financial_monthly_summaries(
  p_year integer default extract(year from timezone('America/Sao_Paulo', now()))::integer
)
returns setof public.financial_monthly_summaries
language sql security invoker set search_path = ''
as $$
  select * from finance_internal.refresh_own_summaries(p_year);
$$;

revoke execute on function
  public.ensure_transaction_category(text, text),
  public.calculate_financial_period_totals_for_user(uuid, date, date),
  public.get_financial_monthly_summaries_year(integer),
  public.refresh_financial_monthly_summaries(integer),
  public.is_financial_audit_period_locked(text),
  public.is_financial_audit_period_locked_for_user(uuid, text),
  public.ensure_monthly_financial_audits(date),
  public.cleanup_previous_month_audit_files(date),
  public.confirm_financial_audit_slice(date, smallint, text, text, text, bigint),
  public.confirm_financial_audit_slice(date, smallint, text, text, text, bigint, jsonb)
from public, anon;

-- Resolve the JWT once per statement. Preserve the per-command policy names.
alter policy companies_select_own on public.companies to authenticated
  using (owner_user_id = (select auth.uid()));
alter policy companies_insert_own on public.companies to authenticated
  with check (owner_user_id = (select auth.uid()));
alter policy companies_update_own on public.companies to authenticated
  using (owner_user_id = (select auth.uid()))
  with check (owner_user_id = (select auth.uid()));

-- company_id identifies a company, not an auth user.
alter policy business_settings_select_own on public.business_settings to authenticated
  using (company_id in (select id from public.companies where owner_user_id = (select auth.uid())));
alter policy business_settings_insert_own on public.business_settings to authenticated
  with check (company_id in (select id from public.companies where owner_user_id = (select auth.uid())));
alter policy business_settings_update_own on public.business_settings to authenticated
  using (company_id in (select id from public.companies where owner_user_id = (select auth.uid())))
  with check (company_id in (select id from public.companies where owner_user_id = (select auth.uid())));

alter policy transaction_settings_select_own on public.transaction_settings to authenticated
  using (user_id = (select auth.uid()));
alter policy transaction_settings_insert_own on public.transaction_settings to authenticated
  with check (user_id = (select auth.uid()));
alter policy transaction_settings_update_own on public.transaction_settings to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

alter policy transaction_categories_select_own on public.transaction_categories to authenticated
  using (user_id = (select auth.uid()));
alter policy transaction_categories_insert_own on public.transaction_categories to authenticated
  with check (user_id = (select auth.uid()));
alter policy transaction_categories_update_own on public.transaction_categories to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
alter policy transaction_categories_delete_own on public.transaction_categories to authenticated
  using (user_id = (select auth.uid()));

alter policy select_own_transactions on public.transactions to authenticated
  using (user_id = (select auth.uid()));
alter policy insert_own_transactions on public.transactions to authenticated
  with check (user_id = (select auth.uid()));
alter policy update_own_transactions on public.transactions to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
-- The app moves rows to the trash first. Only a purge can remove them.
alter policy delete_own_transactions on public.transactions to authenticated
  using (user_id = (select auth.uid()) and deleted_at is not null);

alter policy goals_select_own on public.goals to authenticated
  using (user_id = (select auth.uid()));
alter policy goals_insert_own on public.goals to authenticated
  with check (user_id = (select auth.uid()));
alter policy goals_update_own on public.goals to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
-- The app archives goals via status. Hard deletion cascades to the movement ledger.
drop policy goals_delete_own on public.goals;

-- Manual movements can have no transaction. Linked movements require both owners.
alter policy cash_planning_movements_select_own on public.cash_planning_movements to authenticated
  using (goal_id in (select id from public.goals where user_id = (select auth.uid())));
alter policy cash_planning_movements_delete_own on public.cash_planning_movements to authenticated
  using (goal_id in (select id from public.goals where user_id = (select auth.uid())));
alter policy cash_planning_movements_insert_own on public.cash_planning_movements to authenticated
  with check (
    goal_id in (select id from public.goals where user_id = (select auth.uid()))
    and (transaction_id is null or exists (
      select 1 from public.transactions t
      where t.id = cash_planning_movements.transaction_id and t.user_id = (select auth.uid())
    ))
  );
alter policy cash_planning_movements_update_own on public.cash_planning_movements to authenticated
  using (goal_id in (select id from public.goals where user_id = (select auth.uid())))
  with check (
    goal_id in (select id from public.goals where user_id = (select auth.uid()))
    and (transaction_id is null or exists (
      select 1 from public.transactions t
      where t.id = cash_planning_movements.transaction_id and t.user_id = (select auth.uid())
    ))
  );

-- Audit creation and confirmation are invoker RPCs. Their writes must stay
-- within the user's own certificate directory and may only name that user.
alter policy financial_audits_select_own on public.financial_audits to authenticated
  using (user_id = (select auth.uid()));
alter policy financial_audits_insert_own on public.financial_audits to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending');
alter policy financial_audits_update_own on public.financial_audits to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid()) and confirmed_by = user_id and status = 'confirmed'
    and unlock_at <= timezone('America/Sao_Paulo', now())::date
    and certificate_bucket = 'financial-audit-certificates'
    and certificate_path = user_id::text || '/' || to_char(month_ref, 'YYYY-MM')
                           || '/slice-' || audit_slice::text || '.json'
  );
drop policy financial_audits_delete_own on public.financial_audits;
create index financial_audits_confirmed_by_idx on public.financial_audits (confirmed_by);

-- Derived data: no client writes, even if a future grant is too broad.
alter policy financial_monthly_summaries_select_own on public.financial_monthly_summaries to authenticated
  using (user_id = (select auth.uid()));
drop policy financial_monthly_summaries_insert_own on public.financial_monthly_summaries;
drop policy financial_monthly_summaries_update_own on public.financial_monthly_summaries;
drop policy financial_monthly_summaries_delete_own on public.financial_monthly_summaries;
