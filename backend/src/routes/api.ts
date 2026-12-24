import {Router} from "express"
import {rateLimit} from "express-rate-limit"
import {catalog} from "../ai/catalog.js"
import {MemoryHealth} from "../ai/health.js"
import {Fault} from "../ai/providers.js"
import {Router as AiRouter,Unavailable} from "../ai/router.js"
import {aiEnabled,providerNames} from "../config/index.js"
import {Problem} from "../errors.js"
import {answerMentor,hintMentor} from "../services/mentor.js"
import * as v from "../validation/index.js"
const aiRouter=new AiRouter(new MemoryHealth())
const chatLimit=rateLimit({windowMs:60000,limit:30,handler:()=>{throw new Problem(429,"rate","Too many mentor requests. Try again in one minute.")}})
const configHint=()=>process.env.NODE_ENV==="production"?"server environment variables":"backend/.env.local"
const localizedUnavailable=(lang:string)=>lang==="bn"?`মেন্টর এখন উপলব্ধ নেই। ${configHint()}-এ AI provider key, AI_ALLOWED_PROVIDERS এবং spending cap যাচাই করে আবার চেষ্টা করো।`:lang==="hi"?`मेंटर अभी उपलब्ध नहीं है। ${configHint()} में AI provider key, AI_ALLOWED_PROVIDERS और spending cap जाँचकर फिर कोशिश करें।`:`Mentor unavailable. Check ${configHint()} for AI provider keys, AI_ALLOWED_PROVIDERS, and spending limits, then retry.`
export const api=Router()
api.get("/config",(_,res)=>res.json({
 providers:providerNames,
 aiEnabled,
 catalog,
 tracks:{
  technical:v.TECHNICAL_SUBJECTS,
  non_technical:v.NON_TECHNICAL_SUBJECTS,
 },
}))
api.post("/chat/hint",chatLimit,async(req,res)=>{
 const item=v.hintRequest.parse(req.body)
 const ctrl=new AbortController()
 res.once("close",()=>{if(!res.writableEnded)ctrl.abort()})
 try{
  const result=await hintMentor(item,aiRouter.turn(req.ip||"anon",ctrl.signal))
  res.json(result)
 }catch(e){
  if(e instanceof Unavailable){
   console.error("Mentor 503 unavailable",{requestId:res.locals.requestId,endpoint:"/api/chat/hint",reason:e.reason,attempts:e.attempts,details:e.details})
   throw new Problem(503,"unavailable",localizedUnavailable(item.language))
  }
  if(e instanceof Fault&&e.reason==="stop")throw new Problem(400,"refusal","This request could not be completed due to safety policy.")
  if(ctrl.signal.aborted)throw new Problem(499,"cancelled","Request cancelled.")
  console.error("Mentor 503 offline",{requestId:res.locals.requestId,endpoint:"/api/chat/hint",error:e instanceof Fault?`${e.reason}:${e.status??""}`:"unexpected"})
  throw new Problem(503,"offline","Could not reach an AI provider. Please retry.")
 }
})
api.post("/chat/answer",chatLimit,async(req,res)=>{
 const item=v.answerRequest.parse(req.body)
 const ctrl=new AbortController()
 res.once("close",()=>{if(!res.writableEnded)ctrl.abort()})
 try{
  const result=await answerMentor(item,aiRouter.turn(req.ip||"anon",ctrl.signal))
  res.json(result)
 }catch(e){
  if(e instanceof Unavailable){
   console.error("Mentor 503 unavailable",{requestId:res.locals.requestId,endpoint:"/api/chat/answer",reason:e.reason,attempts:e.attempts,details:e.details})
   throw new Problem(503,"unavailable",localizedUnavailable(item.language))
  }
  if(e instanceof Fault&&e.reason==="stop")throw new Problem(400,"refusal","This request could not be completed due to safety policy.")
  if(e instanceof Fault){
   console.error("Mentor 503 partial",{requestId:res.locals.requestId,endpoint:"/api/chat/answer",error:`${e.reason}:${e.status??""}`})
   throw new Problem(503,"offline","Provider returned an incomplete answer. Please retry.")
  }
  if(ctrl.signal.aborted)throw new Problem(499,"cancelled","Request cancelled.")
  console.error("Mentor 503 offline",{requestId:res.locals.requestId,endpoint:"/api/chat/answer",error:"unexpected"})
  throw new Problem(503,"offline","Could not reach an AI provider. Please retry.")
 }
})
