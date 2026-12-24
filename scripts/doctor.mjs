import {readFileSync,existsSync} from "node:fs"
import {parseEnv} from "node:util"
function read(name){
 const path=new URL("../"+name+"/.env.local",import.meta.url)
 return {...(process.env.NODE_ENV!=="production"&&existsSync(path)?parseEnv(readFileSync(path,"utf8")):{}),...process.env}
}
const f=read("frontend"),b=read("backend")
const fail=message=>{console.error(message);process.exitCode=1}
for(const [env,names] of [[f,["NEXT_PUBLIC_API_URL","NEXT_PUBLIC_SUPABASE_URL","NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]],[b,["SUPABASE_URL","SUPABASE_PUBLISHABLE_KEY","SUPABASE_SECRET_KEY","ALLOWED_ORIGINS"]]]){
 for(const n of names)if(!env[n])fail("Missing "+n)
}
if(!process.exitCode){
 if(!URL.canParse(f.NEXT_PUBLIC_API_URL)||!/^https?:\/\//.test(f.NEXT_PUBLIC_API_URL))fail("Invalid NEXT_PUBLIC_API_URL")
 else if(process.env.NODE_ENV==="production"&&/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/i.test(f.NEXT_PUBLIC_API_URL))fail("NEXT_PUBLIC_API_URL points to localhost in production")
 if(f.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/,"")!==b.SUPABASE_URL.replace(/\/$/,"")||f.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!==b.SUPABASE_PUBLISHABLE_KEY)fail("Supabase project or publishable key mismatch")
 if(f.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.startsWith("sb_secret_")||f.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY===b.SUPABASE_SECRET_KEY)fail("Unsafe public key. Remove and rotate before building.")
 if(!/^https:\/\/[a-zA-Z0-9.-]+\/?$|^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(b.SUPABASE_URL))fail("Invalid SUPABASE_URL")
 if(!process.exitCode){
  const base=b.SUPABASE_URL.replace(/\/$/,"")
  async function check(name,path,key){
   try{
    const r=await fetch(base+path,{headers:{apikey:key,...key.startsWith("eyJ")?{Authorization:"Bearer "+key}:{}},signal:AbortSignal.timeout(6000),redirect:"error"})
    if(r.ok)console.log(name+" ready")
    else if([401,403].includes(r.status))fail(name+" authorization failed. Check keys and project.")
    else if(r.status===404||r.status===400)fail(name+" missing. Apply migrations in order and reload PostgREST.")
    else fail(name+" service unavailable")
   }catch{fail(name+" offline. Check URL, network and Docker.")}
  }
  await check("Auth","/auth/v1/settings",b.SUPABASE_PUBLISHABLE_KEY)
  for(const table of ["profiles","user_preferences","conversations","learning_progress","messages","feedback","mentor_requests","deletion_checks","provider_state","ai_usage"])await check(table,"/rest/v1/"+table+"?select=*&limit=0",b.SUPABASE_SECRET_KEY)
 }
}
if(!b.AI_ALLOWED_PROVIDERS||!(+b.AI_DAILY_MICROS>0&&+b.AI_CALL_MICROS>0))console.log("Generated guidance disabled. Configure privacy and spending settings.")
