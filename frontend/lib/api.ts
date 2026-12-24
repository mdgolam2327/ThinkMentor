import type {Language,Track} from "./storage"
const base=(process.env.NEXT_PUBLIC_API_URL??"http://localhost:4000").replace(/\/$/,"")
export type CatalogItem={
 title:string
 problem:string
 difficulty:"Unknown"|"Easy"|"Medium"|"Hard"
 track:Track
 subject:string
}
export type AppConfig={
 providers:string[]
 aiEnabled:boolean
 catalog:Record<string,CatalogItem>
 tracks:{technical:readonly string[],non_technical:readonly string[]}
}
export type HintAction="explain"|"hint"|"check_approach"|"edge_cases"|"simplify"|"followup"
export type HintPayload={
 problem:string
 track:Track
 subject:string
 language:Language
 action:HintAction
 message:string
 history:Array<{role:"user"|"assistant",content:string}>
 hintsGiven:number
}
export type HintResponse={
 reply:string
 kind:"approved"|"guiding"|"redirect"
 action_used:HintAction|"redirect"
 hintsGiven:number
 explainOnly:boolean
 track:Track
 subject:string
}
export type AnswerPayload={
 problem:string
 track:Track
 subject:string
 language:Language
 action:"solution"|"explain_solution"|"followup"
 message:string
 history:Array<{role:"user"|"assistant",content:string}>
 hintsGiven:number
 confirmed:true
}
export type AnswerResponse={
 reply:string
 mode:"answer"
 track:Track
 subject:string
 hintsGiven:number
}
export class ApiError extends Error{constructor(message:string,public code:string,public requestId?:string){super(message)}}
async function postJSON<T>(path:string,body:unknown,signal?:AbortSignal):Promise<T>{
 let r:Response
 try{
  r=await fetch(base+"/api/"+path,{
   method:"POST",
   headers:{"Content-Type":"application/json"},
   body:JSON.stringify(body),
   cache:"no-store",
   redirect:"error",
   signal:AbortSignal.any([AbortSignal.timeout(60000),...signal?[signal]:[]]),
  })
 }catch(e){
  if(signal?.aborted)throw e
  throw new ApiError("Could not reach the ThinkMentor backend. Check that it is running and retry.","offline")
 }
 if(!r.ok){
  const err=(await r.json().catch(()=>null))?.error
  throw new ApiError(err?.message??"Mentor unavailable. Please retry.",err?.code??"offline",err?.requestId??r.headers.get("x-request-id")??undefined)
 }
 return await r.json() as T
}
export async function fetchConfig():Promise<AppConfig>{
 const r=await fetch(base+"/api/config",{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)})
 if(!r.ok)throw new ApiError("Could not load backend config.","offline")
 return await r.json() as AppConfig
}
export const requestHint=(payload:HintPayload,signal?:AbortSignal)=>postJSON<HintResponse>("chat/hint",payload,signal)
export const requestAnswer=(payload:AnswerPayload,signal?:AbortSignal)=>postJSON<AnswerResponse>("chat/answer",payload,signal)
