import {createClient,type Session} from "@supabase/supabase-js"
const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const base=process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/,"")
export const configured=Boolean(url&&key&&base&&URL.canParse(url)&&URL.canParse(base)&&!key.startsWith("sb_secret_"))
let backoff=0
export const retryAfter=()=>backoff
export const supa=typeof window!=="undefined"&&configured?createClient(url!,key!,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false},global:{fetch:async(input,init)=>{
 const r=await fetch(input,{...init,signal:AbortSignal.any([AbortSignal.timeout(18000),...init?.signal?[init.signal]:[]])})
 const delay=r.headers.get("retry-after")
 if(r.status===429&&delay)backoff=Math.max(backoff,(Number(delay)?Date.now()+Number(delay)*1000:Date.parse(delay))||0)
 return r
}}}):null
export type Profile={display_name:string,experience:string,completed_at:string|null}
export type Preferences={language:string,programming:string,detail:string,topics:string[],personalize:boolean,memory:string}
export type Me={profile:Profile,preferences:Preferences,email:string,catalog:Record<string,{title:string,problem:string,difficulty:string}>,providers:string[]}
export type Conversation={id:string,title:string,difficulty:string,problem:string,stage:number,status:string,notes:string,code:string,draft:string,mode:string,last_activity:string,last?:{client_id:string,state:string,action:string},learning_progress:{attempts:number,hints:number}}
export type Message={id:string,seq:number,role:string,kind:string,content:string,feedback?:{helpful:boolean,revealed:boolean}[]}
export class ApiError extends Error{constructor(message:string,public code:string,public requestId?:string){super(message)}}
let refreshing:Promise<Session|null>|undefined
let identity:string|undefined
let lifecycle=new AbortController()
export function switchUser(uid?:string){
 if(uid===identity)return
 lifecycle.abort();lifecycle=new AbortController();identity=uid;refreshing=undefined
}
export async function request(path:string,method="GET",body?:unknown,signal?:AbortSignal){
 if(!supa)throw new Error("Set the public frontend variables and restart ThinkDSA.")
 const user=identity,life=lifecycle
 const session=(await supa.auth.getSession()).data.session
 if(!session||session.user.id!==user)throw new ApiError("Sign in again.","session")
 const send=(s:Session)=>{
 if(s.user.id!==user||life.signal.aborted)throw new Error("Account changed.")
 return fetch(base+"/api/"+path,{method,headers:{Authorization:"Bearer "+s.access_token,...body?{"Content-Type":"application/json"}:{}},body:body?JSON.stringify(body):undefined,cache:"no-store",redirect:"error",signal:AbortSignal.any([life.signal,AbortSignal.timeout(signal?160000:30000),...signal?[signal]:[]])})
 }
 let r=await send(session)
 if(r.status===401){
 const now=(await supa.auth.getSession()).data.session
 if(now?.user.id===user&&!life.signal.aborted){
 const fresh=now.access_token!==session.access_token?now:await (refreshing??=supa.auth.refreshSession().then(r=>r.data.session).finally(()=>{refreshing=undefined}))
 if(fresh)r=await send(fresh)
 }
 }
 if(!r.ok){const e=(await r.json().catch(()=>null))?.error;throw new ApiError(e?.message??"Service unavailable. Retry shortly.",e?.code??"offline",e?.requestId??r.headers.get("x-request-id")??undefined)}
 return r
}
export async function api<T=unknown>(path:string,method?:string,body?:unknown):Promise<T>{
 try{return await (await request(path,method,body)).json()}catch(e){if(e instanceof ApiError)throw e;throw new Error("Could not reach ThinkDSA. Check your connection and retry.")}
}
export type Turn={conversation:string,request:string,action:string,content:string,retry?:boolean}
export async function receive(response:Response,after:number,onEvent:(type:string,data:string)=>void){
 const reader=response.body!.pipeThrough(new TextDecoderStream()).getReader()
 let buffer=""
 try{while(true){
 const {value,done}=await reader.read()
 if(done)throw new Error("Disconnected")
 buffer=(buffer+value).replace(/\r\n/g,"\n")
 let end
 while((end=buffer.indexOf("\n\n"))>=0){
 const frame=buffer.slice(0,end);buffer=buffer.slice(end+2)
 const fields=Object.fromEntries(frame.split("\n").map(s=>{const idx=s.indexOf(":");return idx<0?["",s]:[s.slice(0,idx),s.slice(idx+1).trimStart()]}))
 if(!fields.event)continue
 const data=JSON.parse(fields.data)
 if(fields.event==="error")throw new ApiError(data.error.message,data.error.code,data.error.requestId)
 if(fields.event==="status")onEvent("status",data)
 if(fields.event==="done"){onEvent("done",data.content);return}
 const eventId=Number(fields.id)
 if(fields.event==="chunk"&&Number.isInteger(eventId)&&eventId>after){
 if(eventId!==after+1)throw new Error("Missing chunk")
 after++;onEvent("chunk",data.text)
 }
 }
 }}finally{await reader.cancel().catch(()=>{})}
}
export async function stream(ref:Pick<Turn,"request"|"conversation">,item:Turn|undefined,signal:AbortSignal,update:(type:string,text:string)=>void){
 let after=0,opened=false
 for(let i=0;i<4;i++){
 try{
 const r=await request(opened||!item?"mentor/resume":"mentor/turn","POST",opened||!item?{...ref,after}:item,signal)
 opened=true
 await receive(r,after,(type,text)=>{if(type==="chunk")after++;update(type,text)})
 return
 }catch(e){
 if(signal.aborted||e instanceof ApiError||i===3)throw e
 update("status","Reconnecting…")
 await new Promise(r=>setTimeout(r,600*(i+1)))
 }
 }
}
