import {createClient,type SupabaseClient} from "@supabase/supabase-js"
import {config,ready} from "../config/index.js"
import type {Health} from "../ai/router.js"
export class Problem extends Error{
 constructor(public status:number,public code:string,message:string){super(message)}
}
export const missing=()=>new Problem(503,"setup","Configure the backend Supabase URL and both API keys.")
export function check(error:{code?:string,message?:string}|null){
 if(!error)return
 if(["42P01","42883","42703","PGRST202","PGRST204","PGRST205"].includes(error.code??""))throw new Problem(503,"schema","Apply all ThinkDSA migrations and reload the schema cache.")
 if(error.code==="P0002"||error.code==="PGRST116")throw new Problem(404,"missing","Record not found. Refresh your history.")
 if(error.code==="42501")throw new Problem(403,"forbidden","Access denied.")
 if(error.code==="PGRST303"||error.code==="PGRST301")throw new Problem(401,"session","Refresh your session.")
 if(error.code==="23505"||["busy","conflict","stale"].includes(error.message??""))throw new Problem(409,"conflict","Turn is busy or outdated. Reload this conversation.")
 throw new Problem(503,"database","Database unavailable. Check the project configuration and retry.")
}
export function client(token?:string,admin=false){
 if(!ready)throw missing()
 return createClient(config.url,admin?config.secret:config.pub,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false},global:{headers:token?{Authorization:"Bearer "+token}:{},fetch:(url,init)=>fetch(url,{...init,redirect:"error",signal:AbortSignal.any([AbortSignal.timeout(9000),...init?.signal?[init.signal]:[]])})}})
}
export interface Identity{uid:string,email:string,token:string,db:SupabaseClient}
export async function rpc(name:string,args:Record<string,unknown>){
 const {data,error}=await client(undefined,true).rpc(name,args)
 check(error)
 return data
}
export const health:Health={reserve:args=>rpc("reserve_route",args),report:args=>rpc("report_route",args)}
export const write=(uid:string,op:string,payload:object={})=>rpc("student_write",{uid,op,payload})
export const transaction=(uid:string,cid:string,rid:string,op:string,payload:object={})=>rpc("turn_write",{uid,cid,rid,op,payload})
export async function one<T>(query:PromiseLike<{data:T,error:{code?:string}|null}>):Promise<NonNullable<T>>{
 const {data,error}=await query;check(error)
 if(data==null)throw new Problem(404,"missing","Record not found.")
 return data
}
