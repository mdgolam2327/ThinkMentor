begin;
-- Conversation row is always locked first. A lease fences late workers after takeover.
create function public.turn_write(uid uuid, cid uuid, rid uuid, op text, payload jsonb default '{}')
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare c conversations; r mentor_requests; m messages; next_stage int; delta int;
begin
 select * into strict c from conversations where id=cid and owner=uid for update;
 select * into r from mentor_requests where owner=uid and client_id=rid for update;
 if found and (r.conversation_id<>cid or (payload?'fingerprint' and r.fingerprint<>payload->>'fingerprint')) then raise exception 'conflict'; end if;
 if op='claim' then
  if r.state='done' or (r.state='running' and r.lease_until>now()) or
   (r.state in ('cancelled','failed') and not coalesce((payload->>'retry')::boolean,false))
   then return jsonb_build_object('state',r.state,'reply',r.reply_id); end if;
  if r.id is not null and r.revision<>c.revision then raise exception 'stale'; end if;
  if exists(select from mentor_requests where conversation_id=cid and state='running' and lease_until>now()) then raise exception 'busy'; end if;
  update mentor_requests set state='failed' where conversation_id=cid and state='running';
  if r.id is null then
   update conversations set revision=revision+1,last_activity=now() where id=cid returning * into c;
   insert into mentor_requests(owner,client_id,conversation_id,fingerprint,state,lease,lease_until,revision,action)
   values(uid,rid,cid,payload->>'fingerprint','running',gen_random_uuid(),now()+interval '75 seconds',c.revision,payload->>'action') returning * into r;
   insert into messages(conversation_id,seq,role,content,kind,stage,request_id)
    values(cid,c.revision*2-1,'user',payload->>'content',r.action,c.stage,r.id);
  else
   update mentor_requests set state='running',lease=gen_random_uuid(),lease_until=now()+interval '75 seconds' where id=r.id returning * into r;
  end if;
  return jsonb_build_object('state','claimed','lease',r.lease,'revision',c.revision);
 end if;
 if r.id is null then raise no_data_found; end if;
 if op='cancel' then
  update mentor_requests set state='cancelled' where id=r.id and state='running';
  return '{}'::jsonb;
 end if;
 if r.state<>'running' or r.revision<>c.revision or r.lease is distinct from (payload->>'lease')::uuid or r.lease_until<=now() then raise exception 'stale'; end if;
 if op='fail' then update mentor_requests set state='failed' where id=r.id;return '{}'::jsonb; end if;
 if op<>'commit' then raise exception 'invalid'; end if;
 next_stage:=(payload->>'stage')::int;
 delta:=next_stage-c.stage;
 if delta not in (0,1) or (delta=1 and (r.action<>'next' or payload->>'kind' not in ('approved','curated'))) then raise exception 'stale'; end if;
 insert into messages(conversation_id,seq,role,content,kind,stage,request_id)
 values(cid,c.revision*2,'assistant',payload->>'content',payload->>'kind',next_stage,r.id) returning * into m;
 update conversations set stage=next_stage,last_activity=now() where id=cid;
 update learning_progress set attempts=attempts+case when r.action in ('review','mistake') then 1 else 0 end,
 hints=hints+case when next_stage<=3 then delta else 0 end where conversation_id=cid;
 update mentor_requests set state='done',reply_id=m.id where id=r.id;
 return to_jsonb(m);
end $$;
revoke all on function public.turn_write from public,anon,authenticated;
grant execute on function public.turn_write to service_role;

create table public.provider_state(
 id text primary key, reason text, retry_at timestamptz, probe uuid, probe_until timestamptz,
 calls bigint not null default 0, tokens bigint not null default 0, latency_ms bigint not null default 0,
 failovers bigint not null default 0, failures bigint not null default 0, updated_at timestamptz not null default now()
);
create table public.ai_usage(
 day date not null default (now() at time zone 'UTC')::date,
 bucket text not null, calls int not null default 0, tokens bigint not null default 0, reserved_micros bigint not null default 0,
 primary key(day,bucket)
);
alter table public.provider_state enable row level security;
alter table public.ai_usage enable row level security;
revoke all on public.provider_state,public.ai_usage from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.provider_state,public.ai_usage to service_role;

-- Always reserve the full configured upper bound before dispatch, including timeouts.
create function public.reserve_route(k text,g text,u text,ticket uuid,limits jsonb) returns text
language plpgsql set search_path=public,pg_temp as $$
declare d date:=(now() at time zone 'UTC')::date; ceiling int:=(limits->>'micros')::int;
begin
 insert into provider_state(id) select unnest(array[k,g]) order by 1 on conflict do nothing;
 perform 1 from provider_state where id in (k,g) order by id for update;
 if exists(select from provider_state where id in (k,g) and reason is not null and
   (retry_at is null or retry_at>now() or probe_until>now())) then return 'skip'; end if;
 insert into ai_usage(bucket) values('total'),(u) on conflict do nothing;
 perform 1 from ai_usage where day=d and bucket in ('total',u) order by bucket for update;
 if exists(select from ai_usage where day=d and
  ((bucket='total' and reserved_micros+ceiling>(limits->>'daily')::bigint)
   or (bucket=u and (calls>=(limits->>'calls')::int or tokens+(limits->>'tokens')::int>(limits->>'userTokens')::int)))) then return 'limit'; end if;
 update ai_usage set calls=calls+1,tokens=tokens+(limits->>'tokens')::int,reserved_micros=reserved_micros+ceiling where day=d and bucket in ('total',u);
 update provider_state set probe=ticket,probe_until=now()+interval '65 seconds' where id in(k,g) and reason is not null;
 return 'go';
end $$;
create function public.report_route(k text,g text,ticket uuid,result jsonb) returns void
language plpgsql set search_path=public,pg_temp as $$
declare fault text:=result->>'reason'; scope text:=result->>'scope'; until_at timestamptz:=(result->>'until')::timestamptz;
begin
 perform 1 from provider_state where id in (k,g) order by id for update;
 update provider_state set calls=calls+1,tokens=tokens+coalesce((result->>'tokens')::int,0),
 latency_ms=latency_ms+(result->>'ms')::int,failovers=failovers+(result->>'failovers')::int,
 failures=failures+case when fault is null then 0 else 1 end,updated_at=now() where id=k;
 -- A concurrent success cannot undo another worker's failure.
 update provider_state set reason=null,retry_at=null,probe=null,probe_until=null where id in (k,g) and probe=ticket;
 if scope in (k,g) and fault is not null then
  update provider_state set reason=fault,retry_at=until_at,probe=null,probe_until=null,updated_at=now()
  where id=scope and (reason is null or (retry_at is not null and (until_at is null or retry_at<until_at)));
 end if;
end $$;
revoke all on function public.reserve_route,public.report_route from public,anon,authenticated;
grant execute on function public.reserve_route,public.report_route to service_role;
commit;
