import {existsSync} from "node:fs"
import {fileURLToPath} from "node:url"
import {createHash} from "node:crypto"
import {z} from "zod"
const file=fileURLToPath(new URL("../../.env.local",import.meta.url))
if(!["production","test"].includes(process.env.NODE_ENV??"")&&existsSync(file))process.loadEnvFile(file)
const env=process.env
export const digest=(s:string)=>createHash("sha256").update(s).digest("hex")
const value=(s:string)=>env[s]?.trim()||""
export function parseTrustProxy(e:NodeJS.ProcessEnv,warn=(msg:string)=>console.warn(msg)):boolean|number{
 const raw=e.TRUST_PROXY?.trim().toLowerCase()
 if(!raw)return e.RENDER?.trim().toLowerCase()==="true"?1:false
 if(raw==="false"||raw==="0")return false
 if(raw==="true"){
  warn("TRUST_PROXY=true is overly permissive for IP rate limiting; using 1 proxy hop instead.")
  return 1
 }
 const n=z.coerce.number().int().min(0).max(10).safeParse(raw)
 if(!n.success){
  warn("TRUST_PROXY invalid value; defaulting to false.")
  return false
 }
 return n.data
}
export const config={
 port:z.coerce.number().int().min(1).max(65535).parse(env.PORT||4000),
 trustProxy:parseTrustProxy(env),
 origins:value("ALLOWED_ORIGINS").split(",").map(x=>x.trim()).filter(x=>/^https?:\/\//.test(x)&&URL.canParse(x)&&new URL(x).origin===x),
}
const vars={
 gemini:["GEMINI_API_KEY","GEMINI_MODEL"],openrouter:["OPENROUTER_API_KEYS","OPENROUTER_MODEL"],
 cloudflare:["CLOUDFLARE_API_KEYS","CLOUDFLARE_MODEL"],nvidia_nim:["NVIDIA_NIM_API_KEYS","NVIDIA_NIM_MODEL"],
 groq:["GPT_OSS_API_KEYS","GPT_OSS_MODEL"],openai:["OPENAI_API_KEY","OPENAI_MODEL"]
} as const
const defaultOrder=["gemini","openrouter","cloudflare","nvidia_nim","groq"] as const
export type Provider=keyof typeof vars
export type Route={provider:Provider,key:string,model:string,account?:string,k:string,g:string,languages:string[],context:number,strict:boolean}
export function keys(raw:string):string[]{
 if(!raw.trim())return []
 const list=raw.trim().startsWith("[")?JSON.parse(raw):raw.split(",")
 return [...new Set(z.array(z.string().trim().min(4).max(2048).regex(/^[A-Za-z0-9._~+/=-]+$/)).min(1).max(64).parse(list))]
}
const slot=z.strictObject({group:z.string().regex(/^[\w-]{1,64}$/).optional(),account:z.string().regex(/^[a-f0-9]{32}$/i).optional(),languages:z.array(z.enum(["en","bn","hi"])).optional(),context:z.number().int().positive().optional(),strict:z.boolean().optional()})
export type RegistryResult={routes:Route[],issues:string[]}
const boolFlag=(raw:string|undefined,fallback:boolean)=>{
 const v=raw?.trim().toLowerCase()
 if(v==="true"||v==="1")return true
 if(v==="false"||v==="0")return false
 return fallback
}
export type OpenRouterPolicy={
 zdr:boolean
 dataCollection:"deny"|"allow"
 allowFallbacks:boolean
 requireParameters:boolean
}
export function openRouterPolicy(e:NodeJS.ProcessEnv):OpenRouterPolicy{
 const dc=e.OPENROUTER_DATA_COLLECTION?.trim().toLowerCase()==="allow"?"allow":"deny"
 return {
  zdr:boolFlag(e.OPENROUTER_ZDR,true),
  dataCollection:dc,
  allowFallbacks:boolFlag(e.OPENROUTER_ALLOW_FALLBACKS,false),
  requireParameters:boolFlag(e.OPENROUTER_REQUIRE_PARAMETERS,true),
 }
}
export function inspectRegistry(e:NodeJS.ProcessEnv,warn=(msg:string)=>console.warn(msg)):RegistryResult{
 const issues:string[]=[]
 const note=(msg:string)=>{issues.push(msg);warn(msg)}
 const allowedRaw=(e.AI_ALLOWED_PROVIDERS||"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean)
 const allowed=new Set(allowedRaw)
 for(const name of allowed){
  if(!Object.hasOwn(vars,name))note(`Unknown provider in AI_ALLOWED_PROVIDERS: ${name}`)
 }
 if(!allowedRaw.length){
  issues.push("AI_ALLOWED_PROVIDERS is empty")
  return {routes:[],issues}
 }
 const orderRaw=(e.AI_PROVIDER_ORDER??defaultOrder.join(",")).split(",").map(x=>x.trim().toLowerCase()).filter(Boolean)
 const order=new Set(orderRaw)
 let slots:Record<string,unknown>
 try{slots=z.record(z.string(),z.unknown()).parse(JSON.parse(e.AI_ROUTE_CONFIG||"{}"))}catch{note("AI_ROUTE_CONFIG invalid JSON. Routing is disabled.");return {routes:[],issues}}
 const routes:Route[]=[]
 for(const name of order){
  if(!Object.hasOwn(vars,name)){note(`Unknown provider in AI_PROVIDER_ORDER: ${name}`);continue}
  if(!allowed.has(name))continue
  const provider=name as Provider,[keyName,modelName]=vars[provider]
  const rawKey=name==="groq"?(e.GROQ_API_KEYS?.trim()?e.GROQ_API_KEYS:e.GPT_OSS_API_KEYS||""):name==="openai"?(e.OPENAI_API_KEYS?.trim()?e.OPENAI_API_KEYS:e.OPENAI_API_KEY||""):(e[keyName]||"")
  const sourceKeyName=name==="groq"&&e.GROQ_API_KEYS?.trim()?"GROQ_API_KEYS":name==="openai"&&e.OPENAI_API_KEYS?.trim()?"OPENAI_API_KEYS":keyName
  const model=e[modelName]?.trim()||(name==="groq"?"openai/gpt-oss-20b":"")
  if(!/^[\w@][\w./:@-]{0,159}$/.test(model)||model.includes("..")){note(modelName+" missing or invalid");continue}
  if(name==="cloudflare"&&!/^@(cf|hf)\//.test(model))warn("CLOUDFLARE_MODEL normally starts with @cf/ or @hf/")
  let creds:string[]
  try{creds=keys(rawKey)}catch{note(sourceKeyName+" malformed");continue}
  if(!creds.length){note(sourceKeyName+" missing");continue}
  creds.forEach((key,i)=>{
   // Never send a credential belonging to another provider across endpoints.
   if(name==="groq"&&/^sk-/i.test(key)){
    const target=/^sk-or-/i.test(key)?"OPENROUTER_API_KEYS (provider: openrouter)":"OPENAI_API_KEY (provider: openai)"
    note(`${sourceKeyName} slot ${i} contains a non-Groq sk- key and was skipped; Groq keys start with gsk_. Use ${target} instead.`)
    return
   }
   if(name==="openai"&&/^(gsk_|sk-or-)/i.test(key)){
    const target=/^gsk_/i.test(key)?"GROQ_API_KEYS / GPT_OSS_API_KEYS (provider: groq)":"OPENROUTER_API_KEYS (provider: openrouter)"
    note(`${sourceKeyName} slot ${i} contains a non-OpenAI key and was skipped. Use ${target} instead.`)
    return
   }
   const id=name+":"+i,opts=slot.safeParse(slots[id]??{})
   if(!opts.success){note(id+" invalid route config");return}
   const {group,account=e.CLOUDFLARE_ACCOUNT_ID?.trim(),languages=["en","bn","hi"],context=32768,strict}=opts.data
   if(name==="cloudflare"&&!/^[\da-f]{32}$/i.test(account||"")){note(id+" missing or invalid CLOUDFLARE_ACCOUNT_ID");return}
   routes.push({provider,key,model,account:name==="cloudflare"?account:undefined,languages,context,strict:strict??(name==="groq"&&/^openai\/gpt-oss-(20|120)b$/.test(model)),k:digest(name+":"+key),g:digest("quota:"+name+":"+(group||(name==="cloudflare"?account:"shared")))})
  })
 }
 if(!routes.length&&!issues.length)issues.push("No provider is present in both AI_PROVIDER_ORDER and AI_ALLOWED_PROVIDERS")
 const orPol=openRouterPolicy(e),orPrice=z.coerce.number().nonnegative().max(1000).catch(0).parse(e.OPENROUTER_MAX_PRICE)
 if(routes.some(r=>r.provider==="openrouter")&&orPol.zdr&&orPrice===0){
  warn("OpenRouter has OPENROUTER_ZDR=true with OPENROUTER_MAX_PRICE=0; most free models return 404 (no ZDR endpoints). Check https://openrouter.ai/api/v1/endpoints/zdr or explicitly adjust OPENROUTER_ZDR / OPENROUTER_MAX_PRICE.")
 }
 return {routes,issues}
}
export function registry(e:NodeJS.ProcessEnv,warn=(msg:string)=>console.warn(msg)):Route[]{
 return inspectRegistry(e,warn).routes
}
export function settings(e:NodeJS.ProcessEnv){
 const int=(key:string,fallback:number,max:number,min=1)=>{const raw=e[key]?.trim();const r=z.coerce.number().int().min(min).max(max).safeParse(raw?raw:fallback);return r.success?r.data:0}
 return {timeout:int("AI_TIMEOUT_MS",12000,60000),deadline:int("AI_DEADLINE_MS",50000,60000),attempts:int("AI_MAX_ATTEMPTS",8,16),calls:int("AI_USER_CALLS",80,100000),userTokens:int("AI_USER_TOKENS",500000,2000000000),daily:int("AI_DAILY_MICROS",0,2000000000,0),micros:int("AI_CALL_MICROS",0,1000000000,0),price:z.coerce.number().nonnegative().max(1000).catch(0).parse(e.OPENROUTER_MAX_PRICE),openrouter:openRouterPolicy(e)}
}
export const limits=settings(env)
const loadedRegistry=inspectRegistry(env)
export const routes=loadedRegistry.routes
export const configIssues:string[]=[
 ...loadedRegistry.issues,
 ...(limits.micros<=0?["AI_CALL_MICROS must be > 0"]:[]),
 ...(limits.daily<=0?["AI_DAILY_MICROS must be > 0"]:[]),
 ...(limits.timeout<=0?["AI_TIMEOUT_MS must be > 0"]:[]),
]
export const aiEnabled=Boolean(routes.length&&limits.daily>0&&limits.micros>0&&limits.timeout>0)
export const providerNames=aiEnabled?[...new Set(routes.map(r=>r.provider))]:[]
if(!aiEnabled&&configIssues.length)console.warn("AI disabled:",configIssues.join("; "))
