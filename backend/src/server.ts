import {app} from "./app.js"
import {config,ready} from "./config/index.js"
if(!ready)console.warn("Incomplete Supabase settings. Run npm run doctor.")
const server=app.listen(config.port,"0.0.0.0",error=>{if(error){console.error("API listener failed",(error as NodeJS.ErrnoException).code);process.exitCode=1;return}console.log("ThinkDSA API listening on port",config.port)})
for(const signal of ["SIGINT","SIGTERM"])process.once(signal,()=>{server.close();setTimeout(()=>server.closeAllConnections(),6000).unref()})
