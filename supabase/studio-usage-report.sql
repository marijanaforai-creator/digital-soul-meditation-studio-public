-- Owner preview reporting only. No credit, payment or provider operation.
begin;
create index if not exists studio_credit_ledger_ai_created
  on public.studio_credit_ledger(created_at,user_id,kind)
  where kind in ('ai_script','ai_voice','ai_music') and delta<0;

create or replace function public.studio_usage_report(p_days integer,p_user_id uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
  report jsonb;
  end_at timestamptz:=now();
  start_at timestamptz;
begin
  if p_days is null or p_days not in (7,30,90) then
    raise exception 'Invalid report period';
  end if;
  start_at:=end_at-p_days*interval '1 day';
  select jsonb_build_object(
    'from',start_at,'until',end_at,
    'active_accounts',count(distinct user_id),
    'script',jsonb_build_object('requests',count(*) filter(where kind='ai_script'),
      'credits',coalesce(sum(-delta::bigint) filter(where kind='ai_script'),0)),
    'voice',jsonb_build_object('requests',count(*) filter(where kind='ai_voice'),
      'credits',coalesce(sum(-delta::bigint) filter(where kind='ai_voice'),0)),
    'music',jsonb_build_object('requests',count(*) filter(where kind='ai_music'),
      'credits',coalesce(sum(-delta::bigint) filter(where kind='ai_music'),0),
      'known_seconds',coalesce(sum(-delta::bigint) filter(where kind='ai_music' and delta in (-30,-60,-120)),0),
      'unknown_requests',count(*) filter(where kind='ai_music' and delta not in (-30,-60,-120)))
  ) into report
  from public.studio_credit_ledger
  where kind in ('ai_script','ai_voice','ai_music') and delta<0
    and created_at>=start_at and created_at<=end_at
    and (p_user_id is null or user_id=p_user_id);
  return report;
end;
$$;
revoke all on function public.studio_usage_report(integer,uuid) from public,anon,authenticated;
grant execute on function public.studio_usage_report(integer,uuid) to service_role;
commit;
