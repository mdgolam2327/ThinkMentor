import {z} from "zod"
import {resolveHintIntent} from "../ai/intent.js"
import {detectLeak,isDirectAnswerRequest,redactSensitive,stripScratchpad} from "../ai/leakGuard.js"
import {
 buildAnswerSystemPrompt,
 buildHintReviewPrompt,
 buildHintSystemPrompt,
 redirectMessage,
 safeFallback,
} from "../ai/promptBuilder.js"
import {Fault,type Job} from "../ai/providers.js"
import {Unavailable} from "../ai/router.js"
import {
 normalizeHintAction,
 type AnswerRequest,
 type CanonicalHintAction,
 type HintRequest,
 type Language,
 type Track,
} from "../validation/index.js"
export type HintResult={
 reply:string
 kind:"approved"|"guiding"|"redirect"
 action_used:CanonicalHintAction|"redirect"
 hintsGiven:number
 explainOnly:boolean
 track:Track
 subject:string
}
export type AnswerResult={
 reply:string
 mode:"answer"
 track:Track
 subject:string
 hintsGiven:number
}
const hintCandidate=z.strictObject({
 internal_scratchpad:z.string().max(6000).optional(),
 question:z.string().trim().min(6).max(700),
 contains_full_solution:z.boolean().optional(),
})
const answerCandidate=z.strictObject({
 internal_scratchpad:z.string().max(6000).optional(),
 answer:z.string().trim().min(10).max(14000),
})
const verdict=z.strictObject({
 safe:z.literal(true),
 oneCue:z.literal(true),
 cumulativeSafe:z.literal(true),
 relevant:z.literal(true),
})
const parse=(s:string)=>{
 const cleaned=s.trim()
 const fenced=cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
 const target=fenced?fenced[1].trim():cleaned
 try{return JSON.parse(target)}catch{return null}
}
function schema(fields:string[],types:Record<string,string>){
 const properties=Object.fromEntries(fields.map(k=>[k,{type:types[k]??"string"}]))
 return {type:"object",additionalProperties:false,properties,required:fields}
}
const detectLanguage=(text:string,fallback:Language):Language=>/[\u0980-\u09ff]/.test(text)?"bn":/[\u0900-\u097f]/.test(text)?"hi":fallback
export async function hintMentor(req:HintRequest,call:(job:Job)=>Promise<string>):Promise<HintResult>{
 const lang=detectLanguage(req.message,req.language)
 const canonical=resolveHintIntent(normalizeHintAction(req.action),req.message)
 const explainOnly=canonical==="explain"||canonical==="simplify"
 const redirect=():HintResult=>({
  reply:redirectMessage(lang),
  kind:"redirect",
  action_used:"redirect",
  hintsGiven:req.hintsGiven,
  explainOnly:false,
  track:req.track,
  subject:req.subject,
 })
 const fallback=():HintResult=>({
  reply:safeFallback(lang,req.track),
  kind:"guiding",
  action_used:canonical,
  hintsGiven:req.hintsGiven,
  explainOnly,
  track:req.track,
  subject:req.subject,
 })
 if(isDirectAnswerRequest(req.message))return redirect()
 const nextHints=canonical==="hint"?req.hintsGiven+1:req.hintsGiven
 const prior=req.history.filter(m=>m.role==="assistant").slice(-20).map(m=>redactSensitive(stripScratchpad(m.content)))
 const previousUser=req.history.filter(m=>m.role==="user").at(-1)?.content
 const data={
  track:req.track,
  subject:req.subject,
  language:lang,
  action:canonical,
  problem:redactSensitive(req.problem),
  attempt:redactSensitive(req.message),
  previous:previousUser?redactSensitive(previousUser).slice(-1200):undefined,
  prior,
  hintsGiven:req.hintsGiven,
 }
 try{
  for(let i=0;i<2;i++){
   const raw=await call({
    language:lang,
    input:JSON.stringify(data),
    system:buildHintSystemPrompt(req.track,req.subject,canonical,req.hintsGiven,i>0),
    schema:schema(["internal_scratchpad","question","contains_full_solution"],{contains_full_solution:"boolean"}),
    maxTokens:1024,
    temperature:0.2,
   })
   const parsed=hintCandidate.safeParse(parse(stripScratchpad(raw)))
   if(!parsed.success)continue
   // internal_scratchpad stays strictly in backend memory and is discarded here.
   const candidate=stripScratchpad(parsed.data.question)
   const check=detectLeak(candidate,req.track,lang,{
    containsFullSolution:parsed.data.contains_full_solution===true,
    action:canonical,
   })
   if(check.leaked)continue
   const reviewRaw=await call({
    language:lang,
    input:JSON.stringify({...data,candidate}),
    system:buildHintReviewPrompt(req.track,req.subject,canonical,req.hintsGiven),
    schema:schema(Object.keys(verdict.shape),{safe:"boolean",oneCue:"boolean",cumulativeSafe:"boolean",relevant:"boolean"}),
    maxTokens:512,
    temperature:0.2,
   })
   const decision=parse(stripScratchpad(reviewRaw))
   if(verdict.safeParse(decision).success){
    return {
     reply:candidate,
     kind:"approved",
     action_used:canonical,
     hintsGiven:nextHints,
     explainOnly,
     track:req.track,
     subject:req.subject,
    }
   }
   if(!decision||typeof decision.safe!=="boolean")return fallback()
  }
 }catch(e){
  if(e instanceof Unavailable)throw e
  if(!(e instanceof Fault))throw e
 }
 return fallback()
}
export async function answerMentor(req:AnswerRequest,call:(job:Job)=>Promise<string>):Promise<AnswerResult>{
 const lang=detectLanguage(req.message,req.language)
 const data={
  track:req.track,
  subject:req.subject,
  language:lang,
  action:req.action,
  problem:redactSensitive(req.problem),
  question:redactSensitive(req.message),
  history:req.history.slice(-16).map(m=>({role:m.role,content:redactSensitive(stripScratchpad(m.content)).slice(-2000)})),
 }
 const raw=await call({
  language:lang,
  input:JSON.stringify(data),
  system:buildAnswerSystemPrompt(req.track,req.subject,req.action),
  schema:schema(["internal_scratchpad","answer"],{}),
  maxTokens:2048,
  temperature:0.1,
 })
 const parsed=answerCandidate.safeParse(parse(stripScratchpad(raw)))
 if(!parsed.success)throw new Fault("partial")
 // internal_scratchpad is intentionally discarded and never returned.
 const reply=redactSensitive(stripScratchpad(parsed.data.answer))
 if(!reply)throw new Fault("partial")
 return {reply,mode:"answer",track:req.track,subject:req.subject,hintsGiven:req.hintsGiven}
}
export {stripScratchpad,detectLeak,leakGuard,isDirectAnswerRequest} from "../ai/leakGuard.js"
