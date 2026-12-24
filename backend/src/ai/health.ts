import type {Health} from "./router.js"
type RouteState={reason:string|null,retryAt:number|null,probe:string|null,probeUntil:number|null,calls:number,tokens:number,latencyMs:number,failovers:number,failures:number}
type UsageBucket={calls:number,tokens:number,reservedMicros:number}
const utcDay=()=>new Date().toISOString().slice(0,10)
const blankRoute=():RouteState=>({reason:null,retryAt:null,probe:null,probeUntil:null,calls:0,tokens:0,latencyMs:0,failovers:0,failures:0})
const blankUsage=():UsageBucket=>({calls:0,tokens:0,reservedMicros:0})
/**
 * Stateless in-memory circuit breaker and daily budget tracker replacing Postgres RPCs.
 * Stores only hashed key/group/client IDs and aggregate counts — never secrets or prompts.
 */
export class MemoryHealth implements Health{
 private states=new Map<string,RouteState>()
 private usage=new Map<string,UsageBucket>()
 private day=utcDay()
 private rotate(){
  const today=utcDay()
  if(today!==this.day){this.usage.clear();this.day=today}
 }
 private state(id:string){
  let s=this.states.get(id)
  if(!s){s=blankRoute();this.states.set(id,s)}
  return s
 }
 private bucket(id:string){
  let b=this.usage.get(id)
  if(!b){b=blankUsage();this.usage.set(id,b)}
  return b
 }
 async reserve(args:Record<string,unknown>):Promise<string>{
  this.rotate()
  const k=String(args.k),g=String(args.g),u=String(args.u),ticket=String(args.ticket)
  const lim=args.limits as {calls:number,userTokens:number,tokens:number,micros:number,daily:number}
  const now=Date.now(),sk=this.state(k),sg=this.state(g)
  for(const s of [sk,sg]){
   if(s.reason!==null&&(s.retryAt===null||s.retryAt>now||(s.probeUntil!==null&&s.probeUntil>now)))return "skip"
  }
  const total=this.bucket("total"),client=this.bucket(u)
  if(total.reservedMicros+lim.micros>lim.daily)return "limit"
  if(client.calls>=lim.calls||client.tokens+lim.tokens>lim.userTokens)return "limit"
  total.calls++;total.tokens+=lim.tokens;total.reservedMicros+=lim.micros
  client.calls++;client.tokens+=lim.tokens;client.reservedMicros+=lim.micros
  for(const s of [sk,sg]){
   if(s.reason!==null){s.probe=ticket;s.probeUntil=now+65000}
  }
  return "go"
 }
 async report(args:Record<string,unknown>):Promise<void>{
  const k=String(args.k),g=String(args.g),ticket=String(args.ticket)
  const r=(args.result??{}) as {reason?:string,scope?:string,until?:string|null,tokens?:number,ms?:number,failovers?:number,aborted?:boolean}
  const sk=this.state(k),sg=this.state(g)
  sk.calls++
  sk.tokens+=Math.max(0,Number(r.tokens)||0)
  sk.latencyMs+=Math.max(0,Number(r.ms)||0)
  sk.failovers+=Math.max(0,Number(r.failovers)||0)
  if(r.reason)sk.failures++
  if(r.aborted){
   for(const s of [sk,sg]){if(s.probe===ticket){s.probe=null;s.probeUntil=null}}
   return
  }
  for(const s of [sk,sg]){
   if(s.probe===ticket){s.reason=null;s.retryAt=null;s.probe=null;s.probeUntil=null}
  }
  if(r.reason&&(r.scope===k||r.scope===g)){
   const target=r.scope===k?sk:sg
   const until=r.until?Date.parse(r.until):null
   const validUntil=until!==null&&Number.isFinite(until)?until:null
   if(target.reason===null||(target.retryAt!==null&&(validUntil===null||target.retryAt<validUntil))){
    target.reason=r.reason;target.retryAt=validUntil;target.probe=null;target.probeUntil=null
   }
  }
 }
}
