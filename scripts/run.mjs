import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const npmExec=process.env.npm_execpath
const children=['frontend','backend'].map(name=>{
 const cwd=fileURLToPath(new URL('../'+name+'/',import.meta.url))
 return npmExec
  ?spawn(process.execPath,[npmExec,'run','dev'],{cwd,stdio:'inherit',detached:true})
  :spawn(process.platform==='win32'?'npm.cmd':'npm',['run','dev'],{cwd,stdio:'inherit',detached:true})
})
let stopping=false
function stop(code=0){
 if(stopping)return
 stopping=true
 process.exitCode=code
 for(const child of children){
  if(!child.pid)continue
  try{process.kill(-child.pid,'SIGTERM')}catch(e){if(e.code!=='ESRCH')throw e}
 }
}
for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>stop(0))
for(const child of children){
 child.on('exit',code=>{if(!stopping)stop(code??1)})
 child.on('error',()=>stop(1))
}
