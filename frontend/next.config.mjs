import {cpSync,existsSync} from "node:fs"
import {createRequire} from "node:module"
import path from "node:path"
import {fileURLToPath} from "node:url"
const require=createRequire(import.meta.url)
const target=fileURLToPath(new URL("./public/vs",import.meta.url))
const loader=path.join(target,"loader.js")
try{
 const source=path.join(path.dirname(require.resolve("monaco-editor/package.json")),"min/vs")
 if(!existsSync(loader))cpSync(source,target,{recursive:true})
}catch{
 const state=globalThis
 if(!state.__thinkdsaMonacoWarned){
  state.__thinkdsaMonacoWarned=true
  console.warn("Monaco assets unavailable. Code tab will use plain text editing.")
 }
}
const rootDir=path.resolve(fileURLToPath(new URL(".",import.meta.url)))
export default {
 poweredByHeader:false,
 devIndicators:false,
 experimental:{cpus:2},
 webpack(config){
  config.resolve.alias={...(config.resolve.alias??{}),"@":rootDir}
  return config
 },
 async headers(){return [{source:"/:path*",headers:[{key:"X-Frame-Options",value:"DENY"},{key:"Referrer-Policy",value:"no-referrer"},{key:"X-Content-Type-Options",value:"nosniff"}]}]}
}
