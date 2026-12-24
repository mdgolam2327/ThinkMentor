import {setTimeout as sleep} from "node:timers/promises"
import type {Response} from "express"
import {digest} from "../config/index.js"
import {Router,Unavailable} from "../ai/router.js"
import {mentor} from "./mentor.js"
import {one,Problem,transaction,health,type Identity} from "../repositories/db.js"
import type {Turn} from "../validation/index.js"
const router=new Router(health)
const active=new Map<string,AbortController>()
type Ref={conversation:string,request:string}
type Saved={id:string,content:string,kind:string,stage:number}
const jobKey=(uid:string,rid:string)=>uid+":"+rid
export function chunks(text:string){
 const parts=Array.from(new Intl.Segmenter(undefined,{granularity:"grapheme"}).segment(text),x=>x.segment)
 const result:string[]=[]
 for(let i=0;i<parts.length;i+=6)result.push(parts.slice(i,i+6).join(""))
 return result
}
export function stream(res:Response){
 res.status(200).set({"Content-Type":"text/event-stream; charset=utf-8","Cache-Control":"private, no-store, no-transform","X-Accel-Buffering":"no"})
 res.flushHeaders()
 const alive=setInterval(()=>{if(!res.destroyed)res.write(": heartbeat\n\n")},8000)
 res.once("close",()=>clearInterval(alive))
 return (event:string,data:unknown,id?:number)=>{
 if(!res.destroyed&&!res.writableEnded)res.write((id?`id: ${id}\n`:"")+`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
 }
}
export async function deliver(msg:Saved,after:number,send:ReturnType<typeof stream>,closed:()=>boolean){
 const list=chunks(msg.content)
 for(let i=after;i<list.length&&!closed();i++){
 send("chunk",{text:list[i]},i+1)
 await sleep(16)
 }
 if(!closed())send("done",msg,list.length+1)
}
export async function cancel(user:Identity,ref:Ref){
 await transaction(user.uid,ref.conversation,ref.request,"cancel")
 active.get(jobKey(user.uid,ref.request))?.abort()
}
export async function run(res:Response,ref:Ref,turn?:Turn,after=0){
 const {student:user,requestId}=res.locals,{uid,db}=user,{conversation:cid,request:rid}=ref
 const tx=(op:string,data?:object)=>transaction(uid,cid,rid,op,data)
 const lookup=()=>one(db.from("mentor_requests").select("id,state,reply_id,action,lease_until").eq("conversation_id",cid).eq("client_id",rid).single())
 const claim=(item:Turn)=>tx("claim",{action:item.action,content:item.content||item.action,fingerprint:digest(JSON.stringify([cid,item.action,item.content||item.action])),retry:item.retry})
 let state=turn?await claim(turn):await lookup()
 const send=stream(res)
 const key=jobKey(uid,rid)
 let controller:AbortController|undefined
 let committed=false
 let lease:string|undefined
 let language="en"
 try{
 send("status","Understanding your problem")
 while(state.state==="running"){
 if(res.destroyed)return
 if(Date.parse(state.lease_until)<=Date.now()){
 const original=await one(db.from("messages").select("content").eq("request_id",state.id).eq("role","user").single())
 state=await claim({...ref,action:state.action,content:original.content,retry:false})
 }else{await sleep(900);state=await lookup()}
 }
 let saved:Saved
 if(state.state==="done"){
 saved=await one(db.from("messages").select("id,content,kind,stage").eq("conversation_id",cid).eq("id",state.reply_id??state.reply).single())
 }else if(state.state==="claimed"){
 lease=state.lease
 controller=new AbortController()
 active.set(key,controller)
 const [c,prefs,progress,history]=await Promise.all([
 one(db.from("conversations").select("stage,problem,mode,catalog").eq("id",cid).single()),
 one(db.from("user_preferences").select("detail,language,programming,topics,personalize,memory").single()),
 one(db.from("learning_progress").select("attempts").eq("conversation_id",cid).single()),
 one(db.from("messages").select("role,content,kind").eq("conversation_id",cid).order("seq",{ascending:false}).limit(101))
 ])
 language=prefs.language
 const latest=history[0]
 const input=turn??{...ref,action:latest.kind,content:latest.content,retry:false}
 const earlier=history.slice(1)
 const answer=history.length>100?{content:({bn:"কোন শর্তটি কঠিন লাগছে?",hi:"कौन सी शर्त कठिन है?"} as Record<string,string>)[language]??"Which condition is unclear?",stage:c.stage,kind:"guiding"}:
 await mentor({...c,selectCurated:process.env.AI_CURATED_SELECTION==="true",preferences:prefs,attempts:progress.attempts,prior:earlier.filter(x=>x.role==="assistant").map(x=>x.content).reverse(),previous:earlier.find(x=>x.role==="user")?.content},input,router.turn(uid,controller.signal),()=>send("status","Checking the hint"))
 controller.signal.throwIfAborted()
 saved=await tx("commit",{...answer,lease})
 committed=true
 }else throw new Problem(409,"retry","This turn stopped. Retry to continue.")
 await deliver(saved,after,send,()=>res.destroyed)
 }catch(e){
 if(lease&&!committed)await tx("fail",{lease}).catch(()=>{})
 const offline=language==="bn"?"মেন্টর এখন উপলব্ধ নেই। আবার চেষ্টা করো।":language==="hi"?"मेंटर अभी उपलब्ध नहीं है। फिर कोशिश करो।":"Mentor unavailable. Your work is saved. Retry later."
 const error=e instanceof Problem?e:e instanceof Unavailable?new Problem(503,"unavailable",offline):new Problem(503,"interrupted","Turn interrupted. Reconnect or retry.")
 send("error",{error:{code:error.code,message:error.message,requestId}})
 }finally{if(active.get(key)===controller)active.delete(key);res.end()}
}
