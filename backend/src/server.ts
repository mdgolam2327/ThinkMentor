import {app} from "./app.js"
import {aiEnabled,config,providerNames} from "./config/index.js"
const configLocation=process.env.NODE_ENV==="production"?"server environment variables":"backend/.env.local"
if(!aiEnabled)console.warn(`AI routes disabled. Set provider keys, AI_ALLOWED_PROVIDERS, AI_CALL_MICROS and AI_DAILY_MICROS in ${configLocation}.`)
const server=app.listen(config.port,"0.0.0.0",error=>{if(error){console.error("API listener failed",(error as NodeJS.ErrnoException).code);process.exitCode=1;return}console.log("ThinkDSA stateless API listening on port",config.port,"trustProxy="+String(config.trustProxy),"aiEnabled="+String(aiEnabled),"providers="+String(providerNames.length))})
for(const signal of ["SIGINT","SIGTERM"])process.once(signal,()=>{server.close();setTimeout(()=>server.closeAllConnections(),6000).unref()})
