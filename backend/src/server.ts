import {app} from "./app.js"
import {aiEnabled,config} from "./config/index.js"
if(!aiEnabled)console.warn("AI routes disabled. Set provider keys, AI_ALLOWED_PROVIDERS, AI_CALL_MICROS and AI_DAILY_MICROS in backend/.env.local.")
const server=app.listen(config.port,"0.0.0.0",error=>{if(error){console.error("API listener failed",(error as NodeJS.ErrnoException).code);process.exitCode=1;return}console.log("ThinkDSA stateless API listening on port",config.port)})
for(const signal of ["SIGINT","SIGTERM"])process.once(signal,()=>{server.close();setTimeout(()=>server.closeAllConnections(),6000).unref()})
