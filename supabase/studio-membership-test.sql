-- Isolated membership simulation. Does not change existing credits, plans, or billing.
begin;

create table if not exists public.studio_membership_test_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free','basic','pro')),
  status text not null default 'idle' check (status in ('idle','active','ended')),
  balance integer not null default 0,
  version integer not null default 0 check (version between 0 and 1000000000),
  period_start timestamptz,
  period_end timestamptz,
  check (balance between 0 and case plan when 'basic' then 600 when 'pro' then 1800 else 0 end),
  check ((status='idle' and plan='free' and balance=0 and period_start is null and period_end is null)
      or (status in ('active','ended') and plan in ('basic','pro') and period_start is not null
          and period_end is not null and period_end>period_start and (status='active' or balance=0)))
);
create table if not exists public.studio_membership_test_events (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  expected_version integer not null,
  action text not null check (action in ('start','spend','renew','end')),
  requested_plan text,
  requested_amount integer,
  plan text not null check (plan in ('basic','pro')),
  delta integer not null,
  balance_after integer not null check (balance_after between 0 and 1800),
  rollover integer not null check (rollover between 0 and 900),
  period_start timestamptz not null,
  period_end timestamptz not null,
  created_at timestamptz not null default now(),
  unique(user_id,request_id)
);
create index if not exists studio_membership_test_events_recent
  on public.studio_membership_test_events(user_id,id desc);
alter table public.studio_membership_test_accounts enable row level security;
alter table public.studio_membership_test_events enable row level security;
revoke all on public.studio_membership_test_accounts,public.studio_membership_test_events from public,anon,authenticated;
grant select on public.studio_membership_test_accounts,public.studio_membership_test_events to service_role;

create or replace function public.studio_membership_test_apply(
  p_actor_id uuid,p_user_id uuid,p_request_id uuid,p_expected_version integer,
  p_action text,p_plan text,p_amount integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  a public.studio_membership_test_accounts%rowtype;
  previous public.studio_membership_test_events%rowtype;
  next_plan text;
  next_status text;
  next_balance integer;
  start_at timestamptz;
  end_at timestamptz;
  quota integer;
  carry integer:=0;
  old_balance integer;
begin
  if p_actor_id is null or p_user_id is null or p_request_id is null or p_expected_version is null
     or p_expected_version not between 0 and 999999999
     or p_action is null or p_action not in ('start','spend','renew','end')
     or (p_action='start' and (p_plan is null or p_plan not in ('basic','pro') or p_amount is not null))
     or (p_action='spend' and (p_plan is not null or p_amount is null or p_amount not between 1 and 1800))
     or (p_action in ('renew','end') and (p_plan is not null or p_amount is not null)) then
    raise exception 'Invalid test action';
  end if;
  if not exists(select 1 from auth.users where id=p_actor_id)
     or not exists(select 1 from auth.users where id=p_user_id) then
    raise exception 'Unknown user';
  end if;
  insert into public.studio_membership_test_accounts(user_id) values(p_user_id) on conflict(user_id) do nothing;
  select * into strict a from public.studio_membership_test_accounts where user_id=p_user_id for update;
  select * into previous from public.studio_membership_test_events where user_id=p_user_id and request_id=p_request_id;
  if found then
    if previous.actor_id is distinct from p_actor_id or previous.action is distinct from p_action
       or previous.expected_version is distinct from p_expected_version
       or previous.requested_plan is distinct from p_plan or previous.requested_amount is distinct from p_amount then
      raise exception 'Test request conflict';
    end if;
    return jsonb_build_object('applied',false,'state',to_jsonb(a));
  end if;
  if a.version<>p_expected_version then raise exception 'Stale membership test'; end if;
  next_plan:=a.plan; next_status:=a.status; next_balance:=a.balance;
  old_balance:=a.balance; start_at:=a.period_start; end_at:=a.period_end;
  if p_action='start' then
    if a.status='active' then raise exception 'Invalid test transition'; end if;
    next_plan:=p_plan; next_status:='active';
    next_balance:=case p_plan when 'basic' then 300 else 900 end;
    start_at:=greatest(now(),coalesce(a.period_end,now()));
    end_at:=((start_at at time zone 'UTC')+interval '1 month') at time zone 'UTC';
  else
    if a.status<>'active' then raise exception 'Invalid test transition'; end if;
    quota:=case a.plan when 'basic' then 300 else 900 end;
    if p_action='spend' then
      if p_amount>a.balance then raise exception 'Insufficient test credits'; end if;
      next_balance:=a.balance-p_amount;
    elsif p_action='renew' then
      -- Explicit simulation: advance one billing period, with at most one quota carried forward.
      carry:=least(a.balance,quota);
      next_balance:=carry+quota;
      start_at:=a.period_end;
      end_at:=((start_at at time zone 'UTC')+interval '1 month') at time zone 'UTC';
    else
      next_balance:=0; next_status:='ended';
    end if;
  end if;
  update public.studio_membership_test_accounts set plan=next_plan,status=next_status,balance=next_balance,
    period_start=start_at,period_end=end_at,version=a.version+1 where user_id=p_user_id returning * into a;
  insert into public.studio_membership_test_events(actor_id,user_id,request_id,expected_version,action,requested_plan,
    requested_amount,plan,delta,balance_after,rollover,period_start,period_end)
  values(p_actor_id,p_user_id,p_request_id,p_expected_version,p_action,p_plan,p_amount,next_plan,
    next_balance-old_balance,next_balance,carry,start_at,end_at);
  return jsonb_build_object('applied',true,'state',to_jsonb(a));
end;
$$;
revoke all on function public.studio_membership_test_apply(uuid,uuid,uuid,integer,text,text,integer) from public,anon,authenticated;
grant execute on function public.studio_membership_test_apply(uuid,uuid,uuid,integer,text,text,integer) to service_role;
commit;
