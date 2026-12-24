import test from "node:test"
import assert from "node:assert/strict"
import {PGlite} from "@electric-sql/pglite"
import {readFileSync,readdirSync} from "node:fs"
import {randomUUID} from "node:crypto"

// Database role fixtures only. The browser suite requires real GoTrue and Mailpit.
test("migrations, RLS, leased turns and shared budgets in PostgreSQL",async t=>{
 const db=new PGlite()
 t.after(()=>db.close())
 const a=randomUUID(),b=randomUUID(),cid=randomUUID(),rid=randomUUID(),sid=randomUUID()
 await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key,email_confirmed_at timestamptz default now(),is_anonymous boolean default false);
 create table auth.sessions(id uuid primary key,user_id uuid);
 create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id','${sid}'::text)$$;
 insert into auth.users(id) values('${a}'),('${b}'); insert into auth.sessions values('${sid}','${a}');`)
 for(const name of readdirSync("supabase/migrations").sort())await db.exec(readFileSync('supabase/migrations/'+name,'utf8'))
 const q=async(sql:string,...args:unknown[])=> (await db.query<{v:unknown}>(sql,args)).rows[0]?.v
 const write=(op:string,data:object={},uid=a)=>q("select student_write($1,$2,$3) v",uid,op,data)
 const turn=(op:string,data:object={},uid=a,id=rid)=>q("select turn_write($1,$2,$3,$4,$5) v",uid,cid,id,op,data) as Promise<{lease:string,state:string,id:string}>
 await db.exec("set role service_role")
 await t.test("bootstrap preserves edits and onboarding",async()=>{
 await Promise.all([write("bootstrap"),write("bootstrap")])
 const prefs={display_name:"Learner",experience:"New",programming:"Go",language:"bn",detail:"Short",topics:["Trees"],personalize:false,memory:""}
 const saved=await write("onboard",prefs)
 assert.deepEqual(await write("onboard",{...prefs,display_name:"stale"}),saved)
 assert.deepEqual(await write("bootstrap"),saved)
 assert.equal(await q("select count(*)::int v from user_preferences"),1)
 await write("bootstrap",{},b)
 await write("create",{id:cid,problem:"study",title:"Title",mode:"generated",difficulty:"Easy"})
 })
 const input={fingerprint:'fp',content:'Next hint',action:'next'}
 let message=''
 await t.test("single claim, abandoned worker fencing, replay, cancellation and safe retry",async()=>{
 const first=await turn("claim",input)
 assert.equal((await turn("claim",input)).state,'running')
 await assert.rejects(turn("claim",input,b))
 await assert.rejects(turn("claim",{...input,fingerprint:"other"}))
 await assert.rejects(turn("claim",input,a,randomUUID()))
 await db.exec("update mentor_requests set lease_until=now()-interval '1 second'")
 const next=await turn("claim",input)
 const reply={stage:1,content:"What is a position?",kind:"approved"}
 await assert.rejects(turn("commit",{...reply,lease:first.lease}))
 message=(await turn("commit",{...reply,lease:next.lease})).id
 assert.equal((await turn("claim",input)).state,"done")
 const another=randomUUID()
 const prev=await turn("claim",input,a,another)
 await turn("cancel",{},a,another)
 await assert.rejects(turn("commit",{...reply,lease:prev.lease},a,another))
 const retry=await turn("claim",{...input,retry:true},a,another)
 await turn("fail",{lease:retry.lease},a,another)
 assert.equal(await q("select count(*)::int v from messages"),3)
 assert.equal(await q("select hints v from learning_progress"),1)
 await assert.rejects(write('feedback',{message_id:message,helpful:true,revealed:false},b))
 })
 await t.test("direct API role restrictions, anonymous and cross-owner access",async()=>{
 await db.exec(`reset role; set test.uid='${a}';set role authenticated`)
 assert.equal(await q("select count(*)::int v from messages"),3)
 assert.equal(await q("select study_stats()->'hints' v"),1)
 for(const sql of ["update conversations set stage=4","update conversations set owner=gen_random_uuid()","insert into messages default values","update learning_progress set attempts=10","select * from provider_state","select student_write(gen_random_uuid(),'bootstrap')"])await assert.rejects(q(sql))
 await db.exec(`reset role; update auth.sessions set user_id='${b}'; set test.uid='${b}';set role authenticated`)
 for(const table of ['conversations','messages','learning_progress','mentor_requests'])assert.equal(await q("select count(*)::int v from "+table),0)
 assert.equal(await q("delete from conversations returning id v"),undefined)
 assert.equal(await q("update conversations set title='forged' returning id v"),undefined)
 await assert.rejects(q("insert into feedback(owner,message_id,helpful,revealed) values($1,$2,true,false)",b,message))
 await db.exec("reset role;set role anon")
 await assert.rejects(q("select * from conversations"))
 await db.exec("reset role;set role service_role")
 })
 await t.test("one probe, exhausted group, aborted probe and shared ceiling",async()=>{
 const token=randomUUID()
 const reserve=(k:string,g='g')=>q("select reserve_route($1,$2,'u',$3,$4) v",k,g,token,{micros:2,daily:6,calls:5,tokens:50,userTokens:200})
 const report=(reason:string,until:string|null)=>q("select report_route('k','g',$1,$2)",token,{scope:'g',reason,until,ms:2,failovers:0})
 assert.equal(await reserve('k'),'go')
 await report("temporary",new Date(0).toISOString())
 assert.deepEqual(await Promise.all([reserve("k"),reserve("sibling")]),['go','skip'])
 // Aborting a probe clears only the probe lease and keeps the degraded group state intact.
 await q("select report_route('k','g',$1,$2)",token,{aborted:true,ms:1,failovers:0})
 assert.equal(await q("select reason v from provider_state where id='g'"),"temporary")
 assert.equal(await q("select probe v from provider_state where id='g'"),null)
 assert.equal(await reserve("sibling"),"go")
 await report("exhausted",null)
 assert.equal(await reserve("sibling"),"skip")
 assert.equal(await reserve("other","independent"),"limit")
 // Malformed session_id claims must return NULL cleanly instead of raising 22P02.
 await db.exec(`reset role; set test.uid='${a}';
 create or replace function auth.jwt() returns jsonb language sql as $$select '{"session_id":"not-a-uuid"}'::jsonb$$;
 set role authenticated`)
 assert.equal(await q("select private.student() v"),null)
 assert.equal(await q("select count(*)::int v from conversations"),0)
 await db.exec(`reset role; set role service_role`)
 // Confirm all 10 public tables have RLS enabled.
 assert.equal(await q("select count(*)::int v from pg_class where relnamespace='public'::regnamespace and relrowsecurity and relname in ('profiles','user_preferences','conversations','learning_progress','messages','feedback','mentor_requests','provider_state','ai_usage','deletion_checks')"),10)
 await db.exec("reset role;delete from auth.users")
 assert.equal(await q("select count(*)::int v from messages"),0)
 })
})
