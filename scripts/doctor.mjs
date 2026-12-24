import {readFileSync,existsSync} from "node:fs"
import {parseEnv} from "node:util"
function read(name){
 const path=new URL("../"+name+"/.env.local",import.meta.url)
 return {...(process.env.NODE_ENV!=="production"&&existsSync(path)?parseEnv(readFileSync(path,"utf8")):{}),...process.env}
}
const f=read("frontend"),b=read("backend")
const fail=message=>{console.error(message);process.exitCode=1}
if(!f.NEXT_PUBLIC_API_URL)fail("Missing NEXT_PUBLIC_API_URL")
else if(!URL.canParse(f.NEXT_PUBLIC_API_URL)||!/^https?:\/\//.test(f.NEXT_PUBLIC_API_URL))fail("Invalid NEXT_PUBLIC_API_URL")
else if(process.env.NODE_ENV==="production"&&/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/i.test(f.NEXT_PUBLIC_API_URL))fail("NEXT_PUBLIC_API_URL points to localhost in production")
if(!b.ALLOWED_ORIGINS)fail("Missing ALLOWED_ORIGINS")
const legacy=[...Object.keys(f),...Object.keys(b)].filter(k=>/^(VITE_)?(NEXT_PUBLIC_)?SUPABASE_/i.test(k))
if(legacy.length)console.log("Notice: unused legacy Supabase variable names found (safe to remove manually):",[...new Set(legacy)].join(", "))
if(!b.AI_ALLOWED_PROVIDERS||!(+b.AI_DAILY_MICROS>0&&+b.AI_CALL_MICROS>0)){
 console.log("AI routes disabled. Set provider keys, AI_ALLOWED_PROVIDERS, AI_CALL_MICROS, and AI_DAILY_MICROS in backend/.env.local.")
}else{
 console.log("AI routing configuration present for:",b.AI_ALLOWED_PROVIDERS)
}
if(!process.exitCode)console.log("ThinkDSA stateless environment looks ready.")
