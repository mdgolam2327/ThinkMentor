/**
 * Safe per-provider smoke diagnostic (reads runtime env or backend/.env.local).
 * Never prints API keys, account IDs, headers, or raw upstream response bodies.
 */
import {limits,routes} from "../backend/src/config/index.js"
import {createAdapter,Fault} from "../backend/src/ai/providers.js"
if(!routes.length){
 console.error("No valid enabled routes found. Check AI_ALLOWED_PROVIDERS, keys, and models.")
 process.exit(1)
}
const send=createAdapter()
const job={
 language:"en",
 system:'Respond ONLY with JSON {"ok":true}.',
 input:'Ping',
 schema:{type:"object",additionalProperties:false,properties:{ok:{type:"boolean"}},required:["ok"]},
 maxTokens:64,
 temperature:0,
}
let passed=0
for(const r of routes){
 const start=Date.now()
 try{
  const out=await send(r,job,AbortSignal.timeout(limits.timeout||12000),limits.price,limits.openrouter)
  passed++
  console.log(`PASS | ${r.provider} | ${r.k.slice(0,10)} | model=${r.model} | ${Date.now()-start}ms | tokens=${out.tokens}`)
 }catch(e){
  const f=e instanceof Fault?e:null
  console.error(`FAIL | ${r.provider} | ${r.k.slice(0,10)} | model=${r.model} | ${Date.now()-start}ms | reason=${f?.reason??"network"} | status=${f?.status??"none"} | category=${f?.category??"unknown"}`)
 }
}
console.log(`Summary: ${passed}/${routes.length} routes passed.`)
if(!passed)process.exitCode=1
