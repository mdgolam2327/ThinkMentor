begin;
-- Safely handle missing or malformed session_id claims without raising 22P02.
create or replace function private.student() returns uuid language sql stable security definer set search_path='' as $$
 select u.id from auth.users u join auth.sessions s on s.user_id=u.id
 where u.id=(select auth.uid()) and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
 and s.id=case when ((select auth.jwt())->>'session_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
 then ((select auth.jwt())->>'session_id')::uuid end
$$;
revoke all on function private.student() from public,anon;
grant execute on function private.student() to authenticated;

-- Release probe leases cleanly on client abort without falsely marking degraded routes healthy.
create or replace function public.report_route(k text,g text,ticket uuid,result jsonb) returns void
language plpgsql set search_path=public,pg_temp as $$
declare
 fault text:=result->>'reason';
 scope text:=result->>'scope';
 until_at timestamptz:=(result->>'until')::timestamptz;
 aborted boolean:=coalesce((result->>'aborted')::boolean,false);
begin
 perform 1 from provider_state where id in (k,g) order by id for update;
 update provider_state set
  calls=calls+1,
  tokens=tokens+greatest(0,coalesce((result->>'tokens')::int,0)),
  latency_ms=latency_ms+greatest(0,coalesce((result->>'ms')::int,0)),
  failovers=failovers+greatest(0,coalesce((result->>'failovers')::int,0)),
  failures=failures+case when fault is null then 0 else 1 end,
  updated_at=now()
 where id=k;
 if aborted then
  update provider_state set probe=null,probe_until=null where id in (k,g) and probe=ticket;
  return;
 end if;
 -- A concurrent success cannot undo another worker's failure.
 update provider_state set reason=null,retry_at=null,probe=null,probe_until=null where id in (k,g) and probe=ticket;
 if scope in (k,g) and fault is not null then
  update provider_state set reason=fault,retry_at=until_at,probe=null,probe_until=null,updated_at=now()
  where id=scope and (reason is null or (retry_at is not null and (until_at is null or retry_at<until_at)));
 end if;
end $$;
revoke all on function public.report_route(text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.report_route(text,text,uuid,jsonb) to service_role;
commit;
