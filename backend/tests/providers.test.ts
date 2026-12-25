import {test} from "node:test"
import assert from "node:assert/strict"
import {inspectRegistry,keys,openRouterPolicy,registry,settings,type Route} from "../src/config/index.js"
import {createAdapter,Fault,normalize,type Job} from "../src/ai/providers.js"
import {Router,Unavailable,type Health} from "../src/ai/router.js"
import {MemoryHealth} from "../src/ai/health.js"
const env={GEMINI_API_KEY:"gem1,gem2",GEMINI_MODEL:"gemini-fixture",GPT_OSS_API_KEYS:"groq1",OPENROUTER_API_KEYS:"open1",OPENROUTER_MODEL:"model",NVIDIA_NIM_API_KEYS:"nvidia1",NVIDIA_NIM_MODEL:"model",CLOUDFLARE_API_KEYS:"cf-a,cf-b",CLOUDFLARE_MODEL:"model",CLOUDFLARE_ACCOUNT_ID:"a".repeat(32),AI_ROUTE_CONFIG:JSON.stringify({"cloudflare:1":{account:"b".repeat(32)}}),AI_ALLOWED_PROVIDERS:"gemini,openrouter,cloudflare,nvidia_nim,groq",AI_CALL_MICROS:"1",AI_DAILY_MICROS:"100"}
const pool=registry(env),budget=settings(env),job:Job={system:"Policy",input:"Untrusted sample",language:"bn",schema:{type:"object",properties:{safe:{type:"boolean"}},required:["safe"],additionalProperties:false}}
const ok={text:'{"safe":true}',tokens:31}
function storage(){
 const blocked=new Set<string>()
 const health:Health={reserve:async a=>blocked.has(String(a.k))||blocked.has(String(a.g))?"skip":"go",report:async a=>{const b=a.result as {scope?:string};if(b.scope)blocked.add(b.scope)}}
 return health
}
const fresh=()=>new AbortController().signal
test("keys, stable identity, Cloudflare pairing and fail-closed routing",()=>{
 assert.deepEqual(keys(' ["abcd"," abc2 ","abcd"]'),["abcd","abc2"])
 assert.deepEqual(keys("abcd,efgh,abcd"),["abcd","efgh"])
 for(const bad of ["abc def","a,,b","[oops","[1234]"])assert.throws(()=>keys(bad))
 assert.equal(pool.length,7);assert.equal(pool[0].g,pool[1].g)
 assert.equal(pool[0].k,registry(env)[0].k)
 assert.notEqual(pool[0].k,registry({...env,GEMINI_API_KEY:"replacement"})[0].k)
 assert.notEqual(pool[3].g,pool[4].g)
 assert.equal(registry({...env,AI_ALLOWED_PROVIDERS:""}).length,0)
})
test("all five real adapters hit exact URLs with isolated headers and return only visible content",async()=>{
 const urls=["https://generativelanguage.googleapis.com","https://generativelanguage.googleapis.com","https://openrouter.ai/api/v1/chat/completions",...["a","b"].map(c=>"https://api.cloudflare.com/client/v4/accounts/"+c.repeat(32)+"/ai/v1/chat/completions"),"https://integrate.api.nvidia.com/v1/chat/completions","https://api.groq.com/openai/v1/chat/completions"]
 for(const [i,r] of pool.entries()){
 let calls=0
 const send=createAdapter(async(url,init)=>{
 calls++
 const body=JSON.parse(String(init?.body)),headers=new Headers(init?.headers)
 assert.equal(init?.redirect,"error");assert.equal(body.tools,undefined)
 if(i<2){
 assert.equal(new URL(String(url)).origin,urls[i])
 assert.equal(headers.get("x-goog-api-key"),r.key)
 assert.equal(body.generationConfig.responseMimeType,"application/json")
 return Response.json({candidates:[{finishReason:"STOP",content:{parts:[{thought:true,text:"private"},{text:ok.text}]}}],usageMetadata:{totalTokenCount:31}})
 }
 assert.equal(url,urls[i]);assert.equal(headers.get("authorization"),"Bearer "+r.key)
 if(i===2)assert.equal(body.provider.zdr,true)
 if(i===6){assert.equal(body.model,"openai/gpt-oss-20b");assert.equal(body.response_format.json_schema.strict,true)}
 return Response.json({choices:[{finish_reason:"stop",message:{content:ok.text,reasoning:"private"}}],usage:{total_tokens:31}})
 })
 assert.deepEqual(await send(r,job,fresh(),0),ok);assert.equal(calls,1)
 }
})
test("credit failover, shared project skipped, later routes take over including on review",async()=>{
 const called:string[]=[]
 let exhausted=2
 const router=new Router(storage(),pool,budget,createAdapter(async(url,opts)=>{
 const h=new Headers(opts?.headers),key=h.get("x-goog-api-key")||h.get("Authorization")!.slice(7)
 called.push(key)
 const i=pool.findIndex(r=>r.key===key)
 if(i<exhausted)return Response.json({error:{code:i<2?429:402,message:i<2?"insufficient_quota":"credit exhausted"}},{status:i<2?429:402})
 return Response.json({choices:[{finish_reason:"stop",message:{content:ok.text}}]})
 }))
 const call=router.turn("student",fresh())
 assert.equal(await call(job),ok.text)
 assert.deepEqual(called,["gem1","open1"])
 exhausted=3
 await call(job)
 assert.equal(called.at(-1),"cf-a")
 for(exhausted=4;exhausted<7;exhausted++)await router.turn("student",fresh())(job)
 assert.deepEqual(called,["gem1","open1","open1","cf-a","cf-a","cf-b","cf-b","nvidia1","nvidia1","groq1"])
})
test("temporary vs permanent 402, 429, revoked key, unknown errors, refusal and interruptions",async()=>{
 assert.equal(normalize(402,{}).reason,"exhausted")
 assert.equal(normalize(402,{},new Headers({"Retry-After":"60"})).wait,60000)
 assert.equal(normalize(402,{message:"in-flight"}).reason,"temporary")
 assert.equal(normalize(429,{message:"slow down"}).reason,"temporary")
 assert.equal(normalize(429,{},new Headers({"x-ratelimit-reset-tokens":"2m1s"})).wait,121000)
 assert.equal(normalize(403,{message:"API_KEY_INVALID"}).reason,"key")
 assert.equal(normalize(403,{}).reason,"stop")
 assert.equal(normalize(500,{}).reason,"temporary")
 for(const [data,reason] of [[{error:{code:429,message:"overloaded"}},"temporary"],[{choices:[{finish_reason:"length",message:{content:"partial"}}]},"partial"],[{choices:[{finish_reason:"content_filter",message:{content:null}}]},"stop"]] as const){
 await assert.rejects(createAdapter(async()=>Response.json(data))(pool[2],job,fresh(),0),{reason})
 }
 for(const reason of ["key","partial","stop","temporary"] as const){
 const calls:Route[]=[]
 const turn=new Router(storage(),pool,budget,async r=>{calls.push(r);if(calls.length===1)throw new Fault(reason);return ok}).turn("a",fresh())
 if(reason==="stop"){await assert.rejects(turn(job),{reason});assert.equal(calls.length,1)}
 else{await turn(job);assert.equal(calls[1],pool[reason==="temporary"?2:1])}
 }
})
test("timeouts, cancellation, attempt limit, eligibility and daily cap",async()=>{
 let count=0
 const router=new Router(storage(),pool,{...budget,timeout:5,attempts:2},async(_,__,signal)=>{
 count++
 await new Promise(resolve=>setTimeout(resolve,10))
 signal.throwIfAborted();return ok
 })
 await assert.rejects(router.turn("u",fresh())(job),Unavailable)
 assert.equal(count,2)
 const ctrl=new AbortController();ctrl.abort()
 await assert.rejects(router.turn("u",ctrl.signal)(job),{name:"AbortError"})
 for(const b of [{...budget,daily:0},budget]){
 await assert.rejects(new Router({reserve:async()=>"limit",report:async()=>{}},pool,b,async()=>{count++;return ok}).turn("u",fresh())(job),Unavailable)
 }
 await assert.rejects(new Router(storage(),pool,budget,async()=>{count++;return ok}).turn("u",fresh())({...job,language:"unsupported"}),Unavailable)
 assert.equal(count,2)
})
test("empty env fallbacks, trailing comma order, OpenRouter 402 limit_source, 401 policy and aborted probes",async()=>{
 const warnings:string[]=[]
 const parsed=registry({...env,AI_PROVIDER_ORDER:"gemini,openrouter,"},m=>warnings.push(m))
 assert.equal(parsed.length,3)
 assert.equal(warnings.some(w=>w.includes("Unknown provider")),false)
 assert.equal(settings({...env,AI_TIMEOUT_MS:"",AI_DAILY_MICROS:"0",AI_CALL_MICROS:"0"}).timeout,12000)
 assert.equal(settings({...env,AI_DAILY_MICROS:"0"}).daily,0)
 assert.equal(normalize(401,{message:"Invalid key — check API key policy"}).reason,"key")
 assert.equal(normalize(401,{message:"account_suspended"}).reason,"stop")
 assert.equal(normalize(402,{error:{metadata:{limit_source:"openrouter_in_flight_budget"}}}).reason,"temporary")
 assert.equal(normalize(402,{error:{metadata:{limit_source:"openrouter_credits"}}}).reason,"exhausted")
 assert.equal(normalize(402,{error:{metadata:{limit_source:"openrouter_key_limit"}}}).reason,"exhausted")
 assert.equal(normalize(429,{error:{message:"You exceeded your current quota"}}).reason,"exhausted")
 let reported:Record<string,unknown>|undefined
 const ctrl=new AbortController()
 const abortedRouter=new Router(
  {reserve:async()=>"go",report:async a=>{reported=a.result as Record<string,unknown>}},
  [pool[0]],budget,
  async(_,__,signal)=>{ctrl.abort();signal.throwIfAborted();return ok}
 )
 await assert.rejects(abortedRouter.turn("u",ctrl.signal)(job),{name:"AbortError"})
 assert.equal(reported?.aborted,true)
 // Separate quota groups inside the same provider try the sibling key before moving on.
 const split=registry({...env,AI_ALLOWED_PROVIDERS:"gemini,openrouter",AI_ROUTE_CONFIG:JSON.stringify({"gemini:0":{group:"g0"},"gemini:1":{group:"g1"}})})
 const visited:string[]=[]
 const splitRouter=new Router(storage(),split,budget,async r=>{
  visited.push(r.key)
  if(visited.length===1)throw new Fault("temporary",1000)
  return ok
 })
 assert.equal(await splitRouter.turn("u",fresh())(job),ok.text)
 assert.deepEqual(visited,["gem1","gem2"])
})
test("MemoryHealth enforces single recovery probe, aborted probe retention, exhaustion skip and shared daily cap",async()=>{
 const h=new MemoryHealth()
 const lim={micros:2,daily:6,calls:5,tokens:50,userTokens:200}
 const reserve=(k:string,g="g",ticket="t1")=>h.reserve({k,g,u:"u",ticket,limits:lim})
 assert.equal(await reserve("k","g","t1"),"go")
 await h.report({k:"k",g:"g",ticket:"t1",result:{scope:"g",reason:"temporary",until:new Date(0).toISOString(),ms:2,failovers:0}})
 assert.deepEqual(await Promise.all([reserve("k","g","t2"),reserve("sibling","g","t3")]),["go","skip"])
 // Aborting a probe clears only the probe lease and keeps the degraded group state intact.
 await h.report({k:"k",g:"g",ticket:"t2",result:{aborted:true,ms:1,failovers:0}})
 assert.equal(await reserve("sibling","g","t4"),"go")
 await h.report({k:"sibling",g:"g",ticket:"t4",result:{scope:"g",reason:"exhausted",until:null,ms:2,failovers:0}})
 assert.equal(await reserve("sibling","g","t5"),"skip")
 assert.equal(await reserve("other","independent","t6"),"limit")
})
test("case-insensitive allowlist, redacted inspectRegistry issues, JSON 402 body parsing and 400 config failover",async()=>{
 const mixed=registry({...env,AI_ALLOWED_PROVIDERS:"Gemini,Groq",AI_PROVIDER_ORDER:"GROQ,GEMINI"})
 assert.deepEqual(mixed.map(r=>r.provider),["groq","gemini","gemini"])
 const empty=inspectRegistry({...env,AI_ALLOWED_PROVIDERS:""},()=>{})
 assert.equal(empty.routes.length,0)
 assert.ok(empty.issues.some(x=>x.includes("AI_ALLOWED_PROVIDERS is empty")))
 const unknown=inspectRegistry({...env,AI_ALLOWED_PROVIDERS:"bogus"},()=>{})
 assert.ok(unknown.issues.some(x=>x.includes("bogus")))
 // HTTP 402 with JSON string body preserves error.metadata.limit_source in real fetch responses.
 const orInFlight=createAdapter(async()=>new Response(JSON.stringify({error:{code:402,message:"limit",metadata:{limit_source:"openrouter_in_flight_budget"}}}),{status:402,headers:{"content-type":"application/json"}}))
 await assert.rejects(orInFlight(pool[2],job,fresh(),0),{reason:"temporary",status:402})
 // HTTP 400 unsupported schema/model errors return config so failover continues to healthy providers.
 for(const message of ["json_schema is not supported","model_decommissioned","Invalid value for 'temperature'","No endpoints found matching your data policy"]){
  assert.equal(normalize(400,{error:{message}}).reason,"config")
 }
 assert.equal(normalize(400,{error:{message:"content_policy violation"}}).reason,"stop")
 // Unavailable includes redacted fault tags without exposing keys.
 let err:Unavailable|undefined
 const failRouter=new Router(storage(),[pool[0],pool[2]],budget,async r=>{throw new Fault(r.provider==="gemini"?"exhausted":"config",undefined,r.provider==="gemini"?429:404)})
 try{await failRouter.turn("u",fresh())(job)}catch(e){err=e as Unavailable}
 assert.ok(err instanceof Unavailable)
 assert.equal(err.reason,"all_routes_unavailable")
 assert.equal(err.attempts,2)
 assert.deepEqual(err.details,["gemini:exhausted:429","openrouter:config:404"])
 assert.equal(err.details.join(" ").includes("gem1"),false)
 assert.equal(err.details.join(" ").includes("open1"),false)
})
test("bounded 503 retry, OpenRouter policy flags, fault categories and redacted provider warnings",async()=>{
 // Single transient 503 retries once on the same route and succeeds.
 const seen:string[]=[]
 const retryOk=new Router(storage(),[pool[0],pool[2]],budget,async r=>{
  seen.push(r.provider)
  if(seen.length===1)throw new Fault("temporary",1,503,"upstream_overload")
  return ok
 })
 assert.equal(await retryOk.turn("u",fresh())(job),ok.text)
 assert.deepEqual(seen,["gemini","gemini"])
 // Two consecutive 503s fail over cleanly to the next route.
 const seen2:string[]=[]
 const retryFail=new Router(storage(),[pool[0],pool[2]],budget,async r=>{
  seen2.push(r.provider)
  if(r.provider==="gemini")throw new Fault("temporary",1,503,"upstream_overload")
  return ok
 })
 assert.equal(await retryFail.turn("u",fresh())(job),ok.text)
 assert.deepEqual(seen2,["gemini","gemini","openrouter"])
 // OpenRouter policy defaults strictly and honors explicit overrides.
 assert.deepEqual(openRouterPolicy({}),{zdr:true,dataCollection:"deny",allowFallbacks:false,requireParameters:true})
 const relaxed=openRouterPolicy({OPENROUTER_ZDR:"false",OPENROUTER_DATA_COLLECTION:"allow",OPENROUTER_ALLOW_FALLBACKS:"true",OPENROUTER_REQUIRE_PARAMETERS:"false"})
 assert.deepEqual(relaxed,{zdr:false,dataCollection:"allow",allowFallbacks:true,requireParameters:false})
 let sentProvider:Record<string,unknown>|undefined
 const sendOr=createAdapter(async(_,init)=>{sentProvider=JSON.parse(String(init?.body)).provider;return Response.json({choices:[{finish_reason:"stop",message:{content:ok.text}}]})})
 await sendOr(pool[2],job,fresh(),0,relaxed)
 assert.deepEqual(sentProvider,{data_collection:"allow",zdr:false,allow_fallbacks:true,require_parameters:false,max_price:{prompt:0,completion:0}})
 // Fixed-enum redacted fault categories.
 assert.equal(normalize(404,{error:{message:"No endpoints found matching your data policy"}}).category,"zdr_or_endpoint_policy")
 assert.equal(normalize(404,{error:{message:"Function not found for account"}}).category,"account_not_entitled")
 assert.equal(normalize(404,{error:{message:"model_not_found"}}).category,"model_not_found")
 assert.equal(normalize(401,{error:{message:"Authentication error"}}).category,"auth_invalid")
 assert.equal(normalize(503,{error:{message:"Service unavailable"}}).category,"upstream_overload")
 // Redacted misconfiguration warnings (never echoing keys) and strict Groq/OpenAI key separation.
 const warns:string[]=[]
 const skipped=inspectRegistry({...env,GPT_OSS_API_KEYS:"sk-wrong-provider-key",CLOUDFLARE_MODEL:"llama-without-prefix"},m=>warns.push(m))
 assert.equal(skipped.routes.some(r=>r.provider==="groq"),false)
 assert.ok(warns.some(w=>w.includes("GPT_OSS_API_KEYS")&&w.includes("OPENAI_API_KEY")&&!w.includes("sk-wrong-provider-key")))
 assert.ok(warns.some(w=>w.includes("CLOUDFLARE_MODEL")))
 assert.ok(warns.some(w=>w.includes("OPENROUTER_ZDR=true")))
 // GROQ_API_KEYS preferred over legacy GPT_OSS_API_KEYS, and OpenAI opt-in stays isolated.
 const groqPref=registry({...env,AI_ALLOWED_PROVIDERS:"groq",AI_PROVIDER_ORDER:"groq",GROQ_API_KEYS:"gsk_fixture_key",GPT_OSS_API_KEYS:"sk-should-not-win"})
 assert.equal(groqPref.length,1)
 assert.equal(groqPref[0].provider,"groq")
 assert.equal(groqPref[0].key,"gsk_fixture_key")
 // Default order omits openai unless explicitly opted in; cross-provider keys are skipped.
 assert.equal(registry({...env,OPENAI_API_KEY:"sk-fixture-openai",OPENAI_MODEL:"gpt-4o-mini"}).some(r=>r.provider==="openai"),false)
 const oaWarns:string[]=[]
 const oa=inspectRegistry({...env,AI_ALLOWED_PROVIDERS:"openai",AI_PROVIDER_ORDER:"openai",OPENAI_API_KEY:"gsk_wrong,sk-or-wrong,sk-valid-fixture",OPENAI_MODEL:"gpt-4o-mini"},m=>oaWarns.push(m))
 assert.equal(oa.routes.length,1)
 assert.equal(oa.routes[0].provider,"openai")
 assert.equal(oa.routes[0].key,"sk-valid-fixture")
 assert.equal(oaWarns.length,2)
 assert.ok(oaWarns.every(w=>!w.includes("gsk_wrong")&&!w.includes("sk-or-wrong")))
 // OpenAI adapter hits official endpoint with max_completion_tokens and Bearer header.
 let oaUrl=""
 let oaBody:Record<string,unknown>={}
 let oaAuth=""
 const sendOa=createAdapter(async(url,init)=>{
  oaUrl=String(url);oaBody=JSON.parse(String(init?.body));oaAuth=new Headers(init?.headers).get("authorization")||""
  return Response.json({choices:[{finish_reason:"stop",message:{content:ok.text}}]})
 })
 await sendOa(oa.routes[0],job,fresh(),0)
 assert.equal(oaUrl,"https://api.openai.com/v1/chat/completions")
 assert.equal(oaAuth,"Bearer sk-valid-fixture")
 assert.equal(oaBody.max_completion_tokens,1024)
 assert.equal(oaBody.max_tokens,undefined)
})
