import {spawnSync} from "node:child_process"
import {readFileSync,writeFileSync,existsSync} from "node:fs"
import {parseEnv} from "node:util"
const location=name=>new URL("../"+name,import.meta.url)
if(["frontend","backend"].some(dir=>existsSync(location(dir+"/.env.local")))){
 console.error("An environment file already exists. No files changed. Configure manually using the setup guide.")
 process.exit(1)
}
const result=spawnSync("supabase",["status","-o","env","--override-name","auth.publishable_key=LOCAL_PUB","--override-name","auth.secret_key=LOCAL_SECRET"],{encoding:"utf8"})
const values=parseEnv(result.stdout||"")
const pub=values.LOCAL_PUB||values.PUBLISHABLE_KEY||values.ANON_KEY
const secret=values.LOCAL_SECRET||values.SECRET_KEY||values.SERVICE_ROLE_KEY
if(result.status||!pub||!secret||!/^http:\/\/(127\.0\.0\.1|localhost):54321\/?$/.test(values.API_URL??"")){
 console.error("No matching local Supabase stack. Start Docker and run npm run supabase -- start first.")
 process.exit(1)
}
for(const dir of ["frontend","backend"]){
 const template=readFileSync(location(dir+"/.env.example"),"utf8")
 const data=template.replace(/SUPABASE_PUBLISHABLE_KEY=$/m,()=>"SUPABASE_PUBLISHABLE_KEY="+pub).replace(/^SUPABASE_SECRET_KEY=$/m,()=>"SUPABASE_SECRET_KEY="+secret)
 writeFileSync(location(dir+"/.env.local"),data,{mode:0o600,flag:"wx"})
}
console.log("Local configuration created. AI remains disabled.")
