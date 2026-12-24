begin;
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
-- Only a verified, active email identity can enter owner policies, even over REST.
create function private.student() returns uuid language sql stable security definer set search_path='' as $$
 select u.id from auth.users u join auth.sessions s on s.user_id=u.id
 where u.id=(select auth.uid()) and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
 and s.id=((select auth.jwt())->>'session_id')::uuid
$$;
revoke all on function private.student() from public,anon;
grant execute on function private.student() to authenticated;

create table public.profiles(
 id uuid primary key references auth.users on delete cascade,
 display_name text check(char_length(trim(display_name)) between 1 and 64),
 experience text check(experience in ('New','Practicing','Advanced')),
 completed_at timestamptz, created_at timestamptz not null default now(),
 check(completed_at is null or (display_name is not null and experience is not null))
);
create table public.user_preferences(
 id uuid primary key references public.profiles on delete cascade,
 programming text not null default 'Python' check(programming in ('Python','C++','Java','JavaScript','Go')),
 language text not null default 'en' check(language in ('en','bn','hi')),
 detail text not null default 'Short' check(detail in ('Short','Detailed')),
 topics text[] not null default '{}' check(cardinality(topics)<=8 and topics <@ array['Arrays','Strings','Trees','Graphs','Sorting','Recursion','Math','Dynamic programming']),
 personalize boolean not null default false, memory text not null default '' check(length(memory)<=500),
 created_at timestamptz not null default now()
);
create table public.conversations(
 id uuid primary key default gen_random_uuid(), owner uuid not null references public.profiles on delete cascade,
 title text not null check(length(trim(title)) between 1 and 80),
 problem text not null check(length(trim(problem)) between 1 and 6000),
 difficulty text not null check(difficulty in ('Easy','Medium','Hard','Unknown')),
 topic text check(length(topic)<=40), mode text not null check(mode in ('strict','generated')),
 catalog text check(catalog is null or (catalog in ('lanterns','tickets') and mode='strict')),
 notes text not null default '' check(length(notes)<=12000),
 code text not null default '' check(length(code)<=12000), draft text not null default '' check(length(draft)<=4000),
 stage smallint not null default 0 check(stage between 0 and 4), revision int not null default 0 check(revision>=0),
 status text not null default 'open' check(status in ('open','solved')),
 created_at timestamptz not null default now(), last_activity timestamptz not null default now(), unique(id,owner)
);
create index conversation_history on public.conversations(owner,last_activity desc,id);
create table public.learning_progress(
 conversation_id uuid primary key references public.conversations on delete cascade,
 attempts int not null default 0 check(attempts>=0), hints int not null default 0 check(hints between 0 and 3),
 solved boolean not null default false, solved_at timestamptz, check(solved=(solved_at is not null))
);
create table public.mentor_requests(
 id uuid primary key default gen_random_uuid(), owner uuid not null, conversation_id uuid not null,
 client_id uuid not null, fingerprint text not null, state text not null check(state in ('running','done','failed','cancelled')),
 lease uuid not null, lease_until timestamptz not null, revision int not null,
 action text not null, reply_id uuid, created_at timestamptz not null default now(),
 foreign key(conversation_id,owner) references public.conversations(id,owner) on delete cascade,
 unique(owner,client_id), unique(id,conversation_id), check((state='done')=(reply_id is not null))
);
create unique index one_running on public.mentor_requests(conversation_id) where state='running';
create index requests_history on public.mentor_requests(conversation_id,created_at desc);
create table public.messages(
 id uuid primary key default gen_random_uuid(), conversation_id uuid not null references public.conversations on delete cascade,
 seq int not null check(seq>0), role text not null check(role in ('user','assistant')),
 content text not null check(length(content) between 1 and 17000), kind text not null, stage smallint not null check(stage between 0 and 4),
 request_id uuid not null, created_at timestamptz not null default now(),
 foreign key(request_id,conversation_id) references public.mentor_requests(id,conversation_id) on delete cascade,
 unique(conversation_id,seq),unique(request_id,role),unique(id,request_id)
);
alter table public.mentor_requests add foreign key(reply_id,id) references public.messages(id,request_id) deferrable initially deferred;
create index request_reply on public.mentor_requests(reply_id);
create table public.feedback(
 id uuid primary key default gen_random_uuid(), owner uuid not null references public.profiles on delete cascade,
 message_id uuid not null references public.messages on delete cascade, helpful boolean not null,
 revealed boolean not null, note text check(length(note)<=500), created_at timestamptz not null default now(),unique(owner,message_id)
);
create index feedback_message on public.feedback(message_id);
do $$ declare t text; begin
 foreach t in array array['profiles','user_preferences','conversations','learning_progress','mentor_requests','messages','feedback'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public, anon, authenticated, service_role',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('grant select,insert,update,delete on public.%I to service_role',t);
 end loop;
end $$;
create policy own_profile on public.profiles for select to authenticated using (id=(select private.student()));
create policy own_preferences on public.user_preferences for select to authenticated using(id=(select private.student()));
create policy own_threads on public.conversations for all to authenticated using(owner=(select private.student())) with check(owner=(select private.student()));
grant update(title,notes,code,draft),delete on public.conversations to authenticated;
create policy own_progress on public.learning_progress for select to authenticated using(exists(select 1 from public.conversations c where c.id=conversation_id));
create policy own_messages on public.messages for select to authenticated using(exists(select 1 from public.conversations c where c.id=conversation_id));
create policy own_requests on public.mentor_requests for select to authenticated using(owner=(select private.student()) and exists(select 1 from public.conversations c where c.id=conversation_id));
revoke select on public.mentor_requests from authenticated;
grant select(client_id,conversation_id,state,lease_until,action,created_at,reply_id,id) on public.mentor_requests to authenticated;
create policy own_ratings on public.feedback for all to authenticated using(owner=(select private.student()) and exists(select 1 from public.messages m where m.id=message_id and m.role='assistant')) with check(owner=(select private.student()) and exists(select 1 from public.messages m where m.id=message_id and m.role='assistant'));
grant insert(owner,message_id,helpful,revealed,note),update(helpful,revealed,note),delete on public.feedback to authenticated;

-- Only the API can issue these commands. The UID always comes from Auth.
create function public.student_write(uid uuid, op text, payload jsonb default '{}') returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare p profiles; pref user_preferences; c conversations; b boolean;
begin
 if op='bootstrap' then
  insert into profiles(id) values(uid) on conflict do nothing;
  insert into user_preferences(id) values(uid) on conflict do nothing;
 end if;
 select * into strict p from profiles where id=uid for update;
 if op='onboard' and p.completed_at is not null then op:='bootstrap'; end if;
 if op in ('onboard','profile') then
  update profiles set display_name=payload->>'display_name',experience=payload->>'experience',
   completed_at=coalesce(completed_at,now()) where id=uid returning * into strict p;
 end if;
 if op in ('onboard','profile','preferences') then
  update user_preferences set programming=payload->>'programming',language=payload->>'language',
  detail=payload->>'detail',topics=array(select jsonb_array_elements_text(payload->'topics')),
  personalize=(payload->>'personalize')::boolean,memory=payload->>'memory' where id=uid;
 elsif op='create' and p.completed_at is not null then
  insert into conversations(id,owner,title,problem,difficulty,mode,catalog)
   values((payload->>'id')::uuid,uid,payload->>'title',payload->>'problem',payload->>'difficulty',payload->>'mode',payload->>'catalog') on conflict do nothing;
  select * into strict c from conversations where owner=uid and id=(payload->>'id')::uuid and problem=payload->>'problem' and mode=payload->>'mode';
  insert into learning_progress(conversation_id) values(c.id) on conflict do nothing;
  return to_jsonb(c);
 elsif op='solved' then
  b:=(payload->>'solved')::boolean;
  update conversations set status=case when b then 'solved' else 'open' end,last_activity=now()
    where id=(payload->>'id')::uuid and owner=uid returning * into strict c;
  update learning_progress set solved=b,solved_at=case when b then coalesce(solved_at,now()) end where conversation_id=c.id;
  return to_jsonb(c);
 elsif op='feedback' then
  insert into feedback(owner,message_id,helpful,revealed,note)
   select uid,m.id,(payload->>'helpful')::boolean,(payload->>'revealed')::boolean,payload->>'note' from messages m join conversations t on t.id=m.conversation_id
   where t.owner=uid and m.id=(payload->>'message_id')::uuid and m.role='assistant'
   on conflict(owner,message_id) do update set helpful=excluded.helpful,revealed=excluded.revealed,note=excluded.note;
  if not found then raise no_data_found; end if;
 elsif op<>'bootstrap' then raise no_data_found;
 end if;
 select * into strict pref from user_preferences where id=uid;
 return jsonb_build_object('profile',p,'preferences',pref);
end $$;
revoke all on function public.student_write from public,anon,authenticated;
grant execute on function public.student_write to service_role;

create function public.study_stats() returns jsonb language sql stable set search_path=public,pg_temp as $$
 with daily as (
 select (created_at at time zone 'UTC')::date d,count(*) n from messages where role='user' and created_at>=now()-interval '7 days' group by 1
 )
 select jsonb_build_object('problems',count(*),'solved',count(*) filter(where solved),
 'independent',count(*) filter(where solved and hints=0),'hints',coalesce(sum(hints),0),'attempts',coalesce(sum(attempts),0),
 'weekly',(select jsonb_agg(coalesce(n,0) order by i desc) from generate_series(0,6) i left join daily on d=(now() at time zone 'UTC')::date-i)) from learning_progress
$$;
revoke all on function public.study_stats from public,anon;
grant execute on function public.study_stats to authenticated;
create table public.deletion_checks(
 owner uuid primary key references auth.users(id) on delete cascade,
 prior_session uuid not null, started_at timestamptz not null default now()
);
alter table public.deletion_checks enable row level security;
revoke all on public.deletion_checks from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.deletion_checks to service_role;
commit;
