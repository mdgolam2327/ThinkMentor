import express,{type ErrorRequestHandler} from "express"
import helmet from "helmet"
import {rateLimit} from "express-rate-limit"
import {randomUUID} from "node:crypto"
import {ZodError} from "zod"
import {config} from "./config/index.js"
import {Problem} from "./repositories/db.js"
import {auth} from "./middleware/auth.js"
import {api} from "./routes/api.js"
export const app=express()
app.disable("x-powered-by")
app.set("trust proxy",config.trustProxy)
app.use(helmet(),(req,res,next)=>{
 res.locals.requestId=randomUUID()
 res.set({"Cache-Control":"private, no-store","X-Request-Id":res.locals.requestId})
 const origin=req.headers.origin
 if(origin&&!config.origins.includes(origin))throw new Problem(403,"origin","Origin not allowed.")
 res.vary("Origin")
 if(origin)res.set({"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Allow-Methods":"GET,POST,PUT,PATCH,DELETE,OPTIONS","Access-Control-Expose-Headers":"X-Request-Id"})
 if(req.method==="OPTIONS"){res.sendStatus(204);return}
 next()
})
app.get("/health",(_,res)=>res.json({ok:true}))
const limited=()=>{throw new Problem(429,"rate","Too many requests. Try again in one minute.")}
app.use("/api",rateLimit({windowMs:60000,limit:600,handler:limited}),express.json({limit:"100kb",inflate:false}),auth,rateLimit({windowMs:60000,limit:120,keyGenerator:(_,res)=>res.locals.student.uid,handler:limited}),api)
app.use(()=>{throw new Problem(404,"missing","Unknown endpoint.")})
const errors:ErrorRequestHandler=(e,req,res,next)=>{
 if(res.headersSent){next(e);return}
 const status=typeof e==="object"&&e!==null&&"status" in e&&typeof (e as {status?:unknown}).status==="number"?(e as {status:number}).status:undefined
 const p=e instanceof Problem?e:e instanceof ZodError||(status!==undefined&&[400,413,415].includes(status))?new Problem(status??400,"invalid","Check input fields and size limits."):new Problem(503,"offline","Service unavailable. Please retry.")
 res.status(p.status).json({error:{code:p.code,message:p.message,requestId:res.locals.requestId}})
}
app.use(errors)
