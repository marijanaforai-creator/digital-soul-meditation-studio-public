-- Digital Soul Studio: run after studio-credits.sql, in the same project.
-- No users, plans or balances are changed by installing this migration.
begin;
-- PostgreSQL names a multi-column CHECK from the original migration studio_credit_ledger_check.
-- Remove both the legacy generated name and the explicit replacement name.
alter table public.studio_credit_ledger drop constraint if exists studio_credit_ledger_check;
alter table public.studio_credit_ledger drop constraint if exists studio_credit_ledger_kind_check;
alter table public.studio_credit_ledger add constraint studio_credit_ledger_kind_check
  check ((kind in ('manual_test','refund') and delta>0)
      or (kind in ('ai_voice','ai_music','ai_script') and delta<0)
      or (kind='admin_adjust' and delta<>0));

create table if not exists public.studio_admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  delta integer not null check (delta between -100000 and 100000),
  previous_plan text not null check (previous_plan in ('free','basic','pro')),
  new_plan text not null check (new_plan in ('free','basic','pro')),
  requested_plan text check (requested_plan in ('free','basic','pro')),
  previous_balance integer not null check (previous_balance between 0 and 1000000000),
  balance_after integer not null check (balance_after between 0 and 1000000000),
  reason text not null check (char_length(reason) between 3 and 200),
  created_at timestamptz not null default now(),
  unique(user_id,request_id)
);
create index if not exists studio_admin_audit_user_recent on public.studio_admin_audit(user_id,id desc);
alter table public.studio_admin_audit enable row level security;
revoke all on public.studio_admin_audit from public,anon,authenticated;
grant select on public.studio_admin_audit,public.studio_credit_accounts,public.studio_credit_ledger to service_role;

-- The server must validate the authenticated owner before calling this RPC.
-- This is an internal test-plan/credit adjustment, not a billing operation.
create or replace function public.studio_admin_update(
  p_actor_id uuid,p_user_id uuid,p_request_id uuid,p_delta integer,p_plan text,p_reason text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  current_account public.studio_credit_accounts%rowtype;
  previous public.studio_admin_audit%rowtype;
  next_balance bigint;
  next_plan text;
begin
  if p_actor_id is null or p_user_id is null or p_request_id is null or p_delta is null
    or p_delta not between -100000 and 100000
    or (p_plan is not null and p_plan not in ('free','basic','pro'))
    or (p_delta=0 and p_plan is null)
    or p_reason is null or char_length(btrim(p_reason)) not between 3 and 200 then
    raise exception 'Invalid admin adjustment';
  end if;
  if not exists(select 1 from auth.users where id=p_actor_id)
    or not exists(select 1 from auth.users where id=p_user_id) then
    raise exception 'Unknown user';
  end if;
  insert into public.studio_credit_accounts(user_id) values(p_user_id) on conflict(user_id) do nothing;
  select * into strict current_account from public.studio_credit_accounts where user_id=p_user_id for update;
  select * into previous from public.studio_admin_audit where user_id=p_user_id and request_id=p_request_id;
  if found then
    if previous.actor_id<>p_actor_id or previous.delta<>p_delta
      or previous.requested_plan is distinct from p_plan or previous.reason<>btrim(p_reason) then
      raise exception 'Request identifier already used for a different adjustment';
    end if;
    return jsonb_build_object('applied',false,'balance',current_account.credits,'plan',current_account.plan);
  end if;
  if exists(select 1 from public.studio_credit_ledger where user_id=p_user_id and request_id=p_request_id) then
    raise exception 'Request identifier already used for a different adjustment';
  end if;
  next_balance:=current_account.credits::bigint+p_delta;
  if next_balance<0 then raise exception 'Insufficient credits'; end if;
  if next_balance>1000000000 then raise exception 'Credit limit exceeded'; end if;
  next_plan:=coalesce(p_plan,current_account.plan);
  update public.studio_credit_accounts set credits=next_balance::integer,plan=next_plan,updated_at=now() where user_id=p_user_id;
  if p_delta<>0 then
    insert into public.studio_credit_ledger(user_id,request_id,delta,kind,balance_after)
      values(p_user_id,p_request_id,p_delta,'admin_adjust',next_balance::integer);
  end if;
  insert into public.studio_admin_audit(actor_id,user_id,request_id,delta,previous_plan,new_plan,requested_plan,previous_balance,balance_after,reason)
    values(p_actor_id,p_user_id,p_request_id,p_delta,current_account.plan,next_plan,p_plan,current_account.credits,next_balance::integer,btrim(p_reason));
  return jsonb_build_object('applied',true,'balance',next_balance,'plan',next_plan);
end;
$$;
revoke all on function public.studio_admin_update(uuid,uuid,uuid,integer,text,text) from public,anon,authenticated;
grant execute on function public.studio_admin_update(uuid,uuid,uuid,integer,text,text) to service_role;
commit;
