create table public.financial_audit_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default true
);
alter table public.financial_audit_preferences enable row level security;
revoke all on public.financial_audit_preferences from public, anon, authenticated;
grant select, insert, update on public.financial_audit_preferences to authenticated;
create policy own_audit_preferences on public.financial_audit_preferences
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.is_financial_audit_period_locked_for_user(p_user_id uuid, p_date text)
returns boolean language plpgsql stable security invoker set search_path = public as $$
declare
  day_value date;
  month_start date := date_trunc('month', timezone('America/Sao_Paulo', now()))::date;
begin
  if exists (select 1 from public.financial_audit_preferences where user_id = p_user_id and not enabled) then
    return false;
  end if;
  if p_date is null or left(p_date,10) !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return false; end if;
  day_value := left(p_date,10)::date;
  return day_value < month_start or exists (
    select 1 from public.financial_audits
    where user_id = p_user_id and status = 'confirmed' and day_value between period_start and period_end
  );
end;
$$;

create or replace function public.prevent_closed_financial_period_transaction_changes()
returns trigger language plpgsql security invoker set search_path = public as $$
declare
  month_start date := date_trunc('month', timezone('America/Sao_Paulo', now()))::date;
  changed_except_classification boolean;
begin
  if tg_op = 'INSERT' then
    if not public.is_financial_audit_period_locked_for_user(new.user_id,new.date::text) then return new; end if;
  elsif tg_op = 'DELETE' then
    if not public.is_financial_audit_period_locked_for_user(old.user_id,old.date::text) then return old; end if;
  else
    if not (public.is_financial_audit_period_locked_for_user(old.user_id,old.date::text)
      or public.is_financial_audit_period_locked_for_user(new.user_id,new.date::text)) then return new; end if;

    -- Preserve the confirmation performed when a certificate is accepted.
    if not old.is_confirmed and new.is_confirmed and new.confirmed_at is not null
      and (to_jsonb(new) - array['is_confirmed','confirmed_at','updated_at']) =
          (to_jsonb(old) - array['is_confirmed','confirmed_at','updated_at']) then return new; end if;

    changed_except_classification :=
      (to_jsonb(new) - array['category','is_monthly_cost','monthly_end_date','updated_at']) <>
      (to_jsonb(old) - array['category','is_monthly_cost','monthly_end_date','updated_at']);
    if not changed_except_classification then
      if new.is_monthly_cost is not distinct from old.is_monthly_cost
        and new.monthly_end_date is not distinct from old.monthly_end_date then return new; end if;
      if old.type = 'saida' and not old.is_installment then
        if new.is_monthly_cost is distinct from old.is_monthly_cost and new.monthly_end_date is null then return new; end if;
        -- An open occurrence can still end the series after the last closed period.
        if old.is_monthly_cost and new.is_monthly_cost and new.monthly_end_date >= old.date::date
          and new.monthly_end_date >= coalesce((select max(period_end) from public.financial_audits
            where user_id = old.user_id and month_ref = month_start and status = 'confirmed'), month_start - 1)
          then return new; end if;
      end if;
    end if;
  end if;
  raise exception 'Período fechado pela auditoria. Apenas categoria e custo mensal podem ser alterados.';
end;
$$;

-- A classification-only edit must not confirm an overdue transaction.
create or replace trigger trg_ensure_transaction_confirmation_state
before insert or update of date, is_confirmed, confirmed_at on public.transactions
for each row execute function public.ensure_transaction_confirmation_state();
