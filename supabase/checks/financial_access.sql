-- Run the whole file as postgres. Requires two existing accounts. No output of identifiers.
-- Both accounts' test rows and all trigger effects are discarded at the end.
begin;
set local lock_timeout = '2s';
set local statement_timeout = '15s';
do $checks$
declare
  actors uuid[];
  actor uuid;
  target record;
  expected bigint;
  visible bigint;
  own_rows bigint;
  item uuid;
  other_item uuid;
  goal uuid;
  movement uuid;
  audit_month date;
  audit_result public.financial_audits;
  today date := timezone('America/Sao_Paulo', now())::date;
  next_month date := (date_trunc('month', today) + interval '1 month')::date;
begin
  select array(select id from auth.users order by created_at, id limit 2) into actors;
  if cardinality(actors) <> 2 then raise exception 'Two accounts required'; end if;

  if exists (
    select from pg_proc where pronamespace = 'public'::regnamespace
      and (has_function_privilege('anon', oid, 'execute')
        or (prosecdef and has_function_privilege('authenticated', oid, 'execute')))
  ) or has_schema_privilege('anon', 'finance_internal', 'usage')
    or has_table_privilege('authenticated', 'public.financial_monthly_summaries', 'insert,update,delete')
    or has_column_privilege('authenticated', 'public.financial_audits', 'unlock_at', 'update')
  then raise exception 'Unexpected finance permissions'; end if;

  foreach actor in array actors loop
    perform set_config('request.jwt.claim.sub', actor::text, true);
    -- Compare the exact owner count with the client's visible and owned rows.
    for target in select * from (values
      ('companies', 'owner_user_id'),
      ('business_settings', '(select owner_user_id from public.companies where id = r.company_id)'),
      ('transaction_settings', 'user_id'),
      ('transaction_categories', 'user_id'),
      ('transactions', 'user_id'),
      ('goals', 'user_id'),
      ('cash_planning_movements', '(select user_id from public.goals where id = r.goal_id)'),
      ('financial_audits', 'user_id'),
      ('financial_audit_preferences', 'user_id'),
      ('financial_monthly_summaries', 'user_id')
    ) as tables(name, owner_expr) loop
      if has_table_privilege('anon', 'public.' || target.name, 'select,insert,update,delete,truncate')
        or has_table_privilege('authenticated', 'public.' || target.name, 'truncate,references,trigger')
      then raise exception 'Excess privileges on %', target.name; end if;
      execute format('select count(*) from public.%I r where %s = $1', target.name, target.owner_expr)
        into expected using actor;
      set local role authenticated;
      execute format('select count(*), count(*) filter (where %s = $1) from public.%I r',
                     target.owner_expr, target.name) into visible, own_rows using actor;
      reset role;
      if visible <> expected or own_rows <> expected then
        raise exception 'RLS mismatch on %', target.name;
      end if;
    end loop;

    set local role authenticated;
    if auth.uid() is distinct from actor then raise exception 'Session mismatch'; end if;
    perform public.ensure_transaction_category('check-' || gen_random_uuid()::text, 'entrada');
    insert into public.transactions(user_id, type, category, amount, total_amount, date)
      values (actor, 'entrada', 'Check', 1, 1, next_month) returning id into item;
    update public.transactions set category = 'Check 2' where id = item;
    if not found then raise exception 'Own update failed'; end if;

    if (select count(*) from public.refresh_financial_monthly_summaries(extract(year from today)::integer)
          where user_id = actor) <> 12 then raise exception 'Refresh failed'; end if;
    if exists (select from public.financial_monthly_summaries where user_id <> actor)
      then raise exception 'Foreign summary'; end if;

    insert into public.goals (user_id, title, target_amount) values (actor, 'Check', 1) returning id into goal;
    insert into public.cash_planning_movements (goal_id, type, amount, direction)
      values (goal, 'MANUAL_RESERVE', 1, 'IN') returning id into movement;
    update public.cash_planning_movements set transaction_id = item where id = movement;
    if not found then raise exception 'Own movement failed'; end if;
    if other_item is not null then
      if exists (select from public.transactions where id = other_item)
        then raise exception 'Foreign transaction visible'; end if;
      begin
        update public.cash_planning_movements set transaction_id = other_item where id = movement;
        raise exception 'Foreign transaction accepted on update';
      exception when insufficient_privilege then null;
      end;
      begin
        insert into public.cash_planning_movements (goal_id, type, amount, direction, transaction_id)
          values (goal, 'MANUAL_RESERVE', 1, 'IN', other_item);
        raise exception 'Foreign transaction accepted on insert';
      exception when insufficient_privilege then null;
      end;
    end if;
    -- Purge only the fixture created by the second session; the first remains
    -- available for the ownership check above. The FK must preserve the ledger.
    if other_item is not null then
      delete from public.transactions where id = item;
      if found then raise exception 'Active transaction deleted'; end if;
      update public.transactions set deleted_at = now() where id = item;
      update public.transactions set deleted_at = null where id = item;
      if not found then raise exception 'Restore failed'; end if;
      update public.transactions set deleted_at = now() where id = item;
      delete from public.transactions where id = item and deleted_at is not null;
      if not found then raise exception 'Purge failed'; end if;
      if not exists (select from public.cash_planning_movements where id = movement and transaction_id is null)
        then raise exception 'Ledger not preserved'; end if;
    end if;
    other_item := item;

    -- Exercise the same JSON RPC as the app in an unused past month.
    select m::date into strict audit_month
    from generate_series(date '2000-01-01', date '2009-12-01', interval '1 month') m
    where not exists (select from public.financial_audits where month_ref = m::date)
      and not exists (select from public.transactions where date between m::date and m::date + 30)
    limit 1;
    if (select count(*) from public.ensure_monthly_financial_audits(audit_month)) <> 3
      then raise exception 'Audit creation failed'; end if;
    audit_result := public.confirm_financial_audit_slice(
      audit_month, 1::smallint, 'financial-audit-certificates',
      actor::text || '/' || to_char(audit_month, 'YYYY-MM') || '/slice-1.json',
      'application/json', 100::bigint, jsonb_build_object(
        'version', 1, 'month_ref', audit_month, 'audit_slice', 1, 'period_start', audit_month,
        'period_end', audit_month + 9, 'unlock_at', audit_month + 10,
        'verdict', 'approved', 'generated_at', now()
      )
    );
    if audit_result.confirmed_by is distinct from actor or audit_result.status is distinct from 'confirmed'
      then raise exception 'Audit confirmation failed'; end if;
    reset role;
  end loop;
end;
$checks$;
select 'financial access checks passed' as result;
rollback;
