-- Run once in the Supabase SQL Editor for Digital Soul Meditation Studio.
-- This migration does not grant credits, enable billing, or expose paid AI.
begin;
create table if not exists public.studio_credit_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free','basic','pro')),
  credits integer not null default 0 check (credits between 0 and 1000000000),
  updated_at timestamptz not null default now()
);
create table if not exists public.studio_credit_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.studio_credit_accounts(user_id) on delete cascade,
  request_id uuid not null,
  delta integer not null check (delta <> 0 and delta between -1000000000 and 1000000000),
  kind text not null check ((kind in ('manual_test','refund') and delta > 0) or (kind in ('ai_voice','ai_music','ai_script') and delta < 0)),
  balance_after integer not null check (balance_after between 0 and 1000000000),
  created_at timestamptz not null default now(),
  unique(user_id,request_id)
);
create index if not exists studio_credit_ledger_user_recent on public.studio_credit_ledger(user_id,id desc);
alter table public.studio_credit_accounts enable row level security;
alter table public.studio_credit_ledger enable row level security;
revoke all on public.studio_credit_accounts,public.studio_credit_ledger from public,anon,authenticated;
grant select on public.studio_credit_accounts,public.studio_credit_ledger to authenticated;
drop policy if exists studio_credit_account_own_read on public.studio_credit_accounts;
create policy studio_credit_account_own_read on public.studio_credit_accounts for select to authenticated using ((select auth.uid())=user_id);
drop policy if exists studio_credit_ledger_own_read on public.studio_credit_ledger;
create policy studio_credit_ledger_own_read on public.studio_credit_ledger for select to authenticated using ((select auth.uid())=user_id);

-- Trusted server only: request ID is an idempotency key. A duplicate returns
-- applied=false; the caller MUST NOT generate or refund twice.
-- Future integration must additionally enforce provider limits and reconcile
-- failed/uncertain provider requests; this function does not call AI or bill.
create or replace function public.studio_credit_adjust(
  p_user_id uuid,p_request_id uuid,p_delta integer,p_kind text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  current_balance integer;
  next_balance bigint;
  previous public.studio_credit_ledger%rowtype;
begin
  if p_user_id is null or p_request_id is null or p_delta is null or p_kind is null
    or p_delta=0 or p_delta not between -1000000000 and 1000000000
    or not ((p_kind in ('manual_test','refund') and p_delta>0)
      or (p_kind in ('ai_voice','ai_music','ai_script') and p_delta<0)) then
    raise exception 'Invalid credit adjustment';
  end if;
  insert into public.studio_credit_accounts(user_id) values(p_user_id)
    on conflict(user_id) do nothing;
  select credits into strict current_balance from public.studio_credit_accounts
    where user_id=p_user_id for update;
  select * into previous from public.studio_credit_ledger
    where user_id=p_user_id and request_id=p_request_id;
  if found then
    if previous.delta<>p_delta or previous.kind<>p_kind then
      raise exception 'Request identifier already used for a different adjustment';
    end if;
    return jsonb_build_object('applied',false,'balance',current_balance,'balance_after',previous.balance_after);
  end if;
  next_balance:=current_balance::bigint+p_delta;
  if next_balance<0 then raise exception 'Insufficient credits'; end if;
  if next_balance>1000000000 then raise exception 'Credit limit exceeded'; end if;
  update public.studio_credit_accounts set credits=next_balance::integer,updated_at=now() where user_id=p_user_id;
  insert into public.studio_credit_ledger(user_id,request_id,delta,kind,balance_after)
    values(p_user_id,p_request_id,p_delta,p_kind,next_balance::integer);
  return jsonb_build_object('applied',true,'balance',next_balance,'balance_after',next_balance);
end;
$$;
revoke all on function public.studio_credit_adjust(uuid,uuid,integer,text) from public,anon,authenticated;
grant execute on function public.studio_credit_adjust(uuid,uuid,integer,text) to service_role;
commit;
