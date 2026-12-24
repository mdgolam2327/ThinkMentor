begin;
create extension if not exists pgtap with schema extensions;
select plan(10);
select ok((select count(*)=10 from pg_class where relnamespace='public'::regnamespace and relrowsecurity and relname in
 ('profiles','user_preferences','conversations','learning_progress','messages','feedback','mentor_requests','provider_state','ai_usage','deletion_checks')), 'all tables protected');
select ok(not has_table_privilege('anon','public.profiles','select'),'no guest access');
select ok(not has_table_privilege('authenticated','public.messages','insert'),'cannot forge roles');
select ok(not has_column_privilege('authenticated','public.conversations','owner','update'),'cannot reassign');
select ok(not has_column_privilege('authenticated','public.conversations','stage','update'),'no stage override');
select ok(not has_column_privilege('authenticated','public.learning_progress','hints','update'),'private counters');
select ok(not has_table_privilege('authenticated','public.provider_state','select'),'private routes');
select ok(not has_function_privilege('authenticated','public.turn_write(uuid,uuid,uuid,text,jsonb)','execute'),'private commits');
select ok(not has_function_privilege('anon','public.student_write(uuid,text,jsonb)','execute'),'private bootstrap');
select ok(has_column_privilege('authenticated','public.conversations','notes','update'),'owners can edit notes under RLS');
select * from finish();
rollback;
