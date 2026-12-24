import {randomUUID} from "node:crypto"
import {setTimeout as sleep} from "node:timers/promises"
import {configIssues,digest,limits,routes,type Route} from "../config/index.js"
import {type Adapter,createAdapter,Fault,type Job} from "./providers.js"
type Payload=Record<string,unknown>
export interface Health{
 reserve:(args:Payload)=>Promise<string>
 report:(args:Payload)=>Promise<void>
}
export class Unavailable extends Error{
 constructor(public reason="unavailable",public attempts=0,public details:string[]=[]){
  super(reason)
 }
}
const isRetryableOverload=(f:Fault)=>f.reason==="temporary"&&f.status!==undefined&&[502,503,504].includes(f.status)&&(f.wait??0)<=1500
export class Router{
 constructor(private health:Health,private pool:Route[]=routes,private budget=limits,private send:Adapter=createAdapter()){}
 turn(uid:string,abort:AbortSignal){
  const b=this.budget,deadline=AbortSignal.timeout(b.deadline)
  let attempts=0
  return async(job:Job)=>{
   const tokens=Buffer.byteLength(JSON.stringify(job))+1536
   let failovers=0
   const details:string[]=[]
   if(!b.micros||!b.daily||!b.timeout)throw new Unavailable("budget_disabled",attempts,configIssues.length?configIssues:["AI_CALL_MICROS/AI_DAILY_MICROS/AI_TIMEOUT_MS must be positive"])
   if(!this.pool.length)throw new Unavailable("no_routes",attempts,configIssues.length?configIssues:["No enabled AI routes"])
   for(const r of this.pool){
    abort.throwIfAborted()
    if(!r.languages.includes(job.language)||tokens>r.context){details.push(`${r.provider}:ineligible`);continue}
    if(attempts>=b.attempts||deadline.aborted){details.push(deadline.aborted?"deadline":"attempt_limit");break}
    let retried=false
    for(let sub=0;sub<2;sub++){
     if(sub>0&&(attempts>=b.attempts||deadline.aborted))break
     const ticket=randomUUID(),ref={k:r.k,g:r.g,ticket}
     const access=await this.health.reserve({...ref,u:digest(uid),limits:{calls:b.calls,userTokens:b.userTokens,tokens,micros:b.micros,daily:b.daily}})
     if(access==="limit"){details.push("budget_limit");return Promise.reject(new Unavailable("budget_limit",attempts,details))}
     if(access!=="go"){details.push(`${r.provider}:cooldown_or_exhausted`);break}
     const start=Date.now(),signal=AbortSignal.any([abort,deadline,AbortSignal.timeout(b.timeout)])
     const result:Payload={failovers:failovers?1:0}
     let retryDelay=0
     try{
      signal.throwIfAborted()
      attempts++
      const out=await this.send(r,job,signal,b.price,b.openrouter)
      signal.throwIfAborted()
      result.tokens=out.tokens
      return out.text
     }catch(e){
      if(abort.aborted){result.aborted=true;throw abort.reason}
      const f=e instanceof Fault?e:new Fault("temporary")
      if(f.reason==="stop")throw f
      const canRetry=!retried&&isRetryableOverload(f)&&attempts<b.attempts&&!deadline.aborted
      if(canRetry){
       retried=true
       retryDelay=Math.min(1500,f.wait??(350+Math.floor(Math.random()*250)))
       // Report the failed sub-attempt as a brief retry without tripping a long group cooldown yet.
       Object.assign(result,{reason:"temporary"})
      }else{
       const group=["exhausted","temporary"].includes(f.reason)
       const permanent=f.reason==="key"||f.reason==="exhausted"
       const cooldown=f.wait??(permanent?0:(f.reason==="config"?300000:4000)+Math.floor(Math.random()*2000))
       Object.assign(result,{scope:group?r.g:r.k,reason:f.reason,until:cooldown?new Date(Date.now()+Math.min(cooldown,8e15)).toISOString():null})
       const tag=`${r.provider}:${f.reason}${f.status?":"+f.status:""}${f.category?":"+f.category:""}`
       details.push(tag)
       if(permanent||f.reason==="config")console.warn("AI route unavailable",r.provider,r.k.slice(0,10),f.reason,f.status??"",f.category??"")
       failovers++
      }
     }finally{
      await this.health.report({...ref,result:{...result,ms:Date.now()-start}})
     }
     if(retryDelay>0){
      try{await sleep(retryDelay,undefined,{signal:AbortSignal.any([abort,deadline])})}
      catch{if(abort.aborted)throw abort.reason;break}
      continue
     }
     break
    }
   }
   throw new Unavailable(details.includes("budget_limit")?"budget_limit":"all_routes_unavailable",attempts,details)
  }
 }
}
