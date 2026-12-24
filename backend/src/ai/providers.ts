import {GoogleGenAI} from "@google/genai"
import {z} from "zod"
import type {Route} from "../config/index.js"
export type Job={system:string,input:string,schema:Record<string,unknown>,language:string,maxTokens?:number,temperature?:number}
export type Output={text:string,tokens:number}
export type Adapter=(route:Route,job:Job,signal:AbortSignal,price:number)=>Promise<Output>
export class Fault extends Error{
 constructor(public reason:"stop"|"exhausted"|"key"|"temporary"|"partial"|"config",public wait?:number,public status?:number){super(reason)}
}
function delay(h:Headers,body:string){
 const a=h.get("retry-after")||""
 const waits=[/^\d+(\.\d+)?$/.test(a)?Number(a)*1000:Date.parse(a)-Date.now()]
 for(const [key,v] of h){
 if(!/^(x-)?ratelimit-reset(-requests|-tokens)?$/.test(key))continue
 if(/^\d+$/.test(v))waits.push(+v>1e12?+v-Date.now():+v>1e9?+v*1000-Date.now():+v*1000)
 else waits.push([...v.matchAll(/([\d.]+)(ms|h|m|s)/g)].reduce((sum,[,n,u])=>sum+Number(n)*({ms:1,h:3600000,m:60000,s:1000}[u]||0),0))
 }
 const retry=body.match(/(?:retryDelay["':\s]+|retry in )([\d.]+)s/i)
 if(retry)waits.push(+retry[1]*1000)
 return Math.max(0,...waits.filter(Number.isFinite))||undefined
}
export function normalize(status:number,data:unknown,h=new Headers()):Fault{
 const msg=JSON.stringify(data??"").slice(0,16000).toLowerCase()
 const wait=delay(h,msg)
 const limitSource=typeof data==="object"&&data!==null?"limit_source" in data?String((data as {limit_source?:unknown}).limit_source):String((data as {error?:{metadata?:{limit_source?:unknown}}})?.error?.metadata?.limit_source??""):""
 const source=limitSource.toLowerCase()
 if(/account[_ -]suspend|suspend|content[_ -]policy|policy[_ -]violation|refusal|moderation|safety|content[_ -]filter|prohibited|abuse|account[_ -]disabled|terms[_ -]of[_ -]service/.test(msg))return new Fault("stop",undefined,status)
 if(status===401||/invalid[_ -](api[_ -])?(key|token)|key.invalid|key.revoked|api key not valid|authentication error|api_key_invalid/.test(msg))return new Fault("key",undefined,status)
 if(status===402&&(source==="openrouter_in_flight_budget"||wait||h.has("retry-after")||/in[_ -]flight/.test(msg)))return new Fault("temporary",wait,status)
 if(status===402||source==="openrouter_credits"||source==="openrouter_key_limit"||/insufficient[_ -](credits?|quota|balance|funds)|credit[s ]*(_| )?(exhausted|depleted)|billing[_ -](hard.limit|quota|exhausted)|daily.limit.exceeded|exceeded your current quota|requestsperday|perdayperproject|balance.too.low/.test(msg))return new Fault("exhausted",wait,status)
 if(status===429||status>=500||status===408||/rate[_ -]limit|overloaded|resource_exhausted|temporar/.test(msg))return new Fault("temporary",wait,status)
 if(status===404||/model[_ -]not[_ -]found|model[_ -]decommissioned|unknown model|unknown name|unsupported parameter|no endpoints found|does not support|json[_ -]schema|response[_ -]format|responsejsonschema|invalid value for|maximum context length|context[_ -]length|invalid account/.test(msg))return new Fault("config",undefined,status)
 if(status>=400&&status<500)return new Fault("stop",undefined,status)
 return new Fault("temporary",wait,status)
}
const google="https://generativelanguage.googleapis.com"
const usage=z.number().int().min(0).max(10000000).catch(0)
const completion=z.object({choices:z.array(z.object({finish_reason:z.string(),message:z.object({content:z.string().nullable().optional(),refusal:z.unknown().optional(),tool_calls:z.unknown().optional(),function_call:z.unknown().optional()})})).length(1),usage:z.object({total_tokens:usage}).optional()})
export function createAdapter(transport:typeof fetch=fetch):Adapter{
 return async(r,job,signal,price)=>{
 const call=async(url:string,init:RequestInit)=>{
 const resp=await transport(url,{...init,redirect:"error",signal})
 if(resp.status>=300&&resp.status<400)throw new Fault("config")
 if(!resp.ok){
  const rawText=await resp.text().catch(()=>"")
  let parsedBody:unknown=rawText
  try{parsedBody=JSON.parse(rawText)}catch{/* leave as raw string */}
  throw normalize(resp.status,parsedBody,resp.headers)
 }
 const obj=await resp.json().catch(()=>{throw new Fault("partial")})
 if(obj?.error||obj?.errors?.length||obj?.success===false||obj?.choices?.[0]?.error){
 const err=obj.error??obj.errors?.[0]??obj.choices?.[0]?.error
 throw normalize(Number(err?.code)||500,err,resp.headers)
 }
 return new Response(JSON.stringify(obj),{headers:{"content-type":"application/json"}})
 }
 if(r.provider==="gemini"){
 const ai=new GoogleGenAI({apiKey:r.key,vertexai:false,httpOptions:{baseUrl:google,retryOptions:{attempts:1}}})
 // Pinned SDK exposes no fetch option. Scope the transport to this instance only.
 const client=(ai as unknown as {apiClient:{apiCall:typeof call}}).apiClient
 if(typeof client?.apiCall!=="function")throw new Fault("config")
 client.apiCall=(url,init)=>{if(new URL(url).origin!==google)throw new Fault("config");return call(url,init)}
 const result=await ai.models.generateContent({model:r.model,contents:job.input,config:{systemInstruction:job.system,responseMimeType:"application/json",responseJsonSchema:job.schema,maxOutputTokens:job.maxTokens??1024,temperature:job.temperature??0.2,abortSignal:signal}})
 const candidate=result.candidates?.[0]
 if(result.promptFeedback?.blockReason||candidate?.safetyRatings?.some(x=>x.blocked)||/SAFETY|PROHIBITED|BLOCK|RECITATION|SPII/.test(candidate?.finishReason??""))throw new Fault("stop")
 if(candidate?.finishReason!=="STOP")throw new Fault("partial")
 const parts=candidate.content?.parts??[]
 if(parts.some(x=>x.functionCall||x.executableCode))throw new Fault("stop")
 return {text:parts.filter(x=>!x.thought).map(x=>x.text??"").join(""),tokens:usage.parse(result.usageMetadata?.totalTokenCount)}
 }
 const urls={openrouter:"https://openrouter.ai/api/v1/chat/completions",cloudflare:"https://api.cloudflare.com/client/v4/accounts/"+r.account+"/ai/v1/chat/completions",nvidia_nim:"https://integrate.api.nvidia.com/v1/chat/completions",groq:"https://api.groq.com/openai/v1/chat/completions"}
 const cap=job.maxTokens??1024
 const body={model:r.model,messages:[{role:"system",content:job.system},{role:"user",content:job.input}],
 temperature:job.temperature??0.2,
 ...(r.provider==="groq"?{max_completion_tokens:cap}:{max_tokens:cap}),
 ...(r.strict?{response_format:{type:"json_schema",json_schema:{name:"guidance",strict:true,schema:job.schema}}}:{}),
 ...(r.provider==="openrouter"?{provider:{data_collection:"deny",zdr:true,allow_fallbacks:false,require_parameters:true,max_price:{prompt:price,completion:price}}}:{})}
 const resp=await call(urls[r.provider],{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+r.key},body:JSON.stringify(body)})
 const parsed=completion.safeParse(await resp.json())
 if(!parsed.success)throw new Fault("partial")
 const {message,finish_reason}=parsed.data.choices[0]
 if(message.refusal||message.tool_calls||message.function_call||/content_filter|safety|refusal|tool_calls/.test(finish_reason))throw new Fault("stop")
 if(finish_reason!=="stop"||!message.content)throw new Fault("partial")
 return {text:message.content,tokens:parsed.data.usage?.total_tokens??0}
 }
}
