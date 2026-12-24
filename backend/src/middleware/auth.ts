import type {RequestHandler} from "express"
import {client,Problem,type Identity} from "../repositories/db.js"
declare module "express-serve-static-core"{interface Locals{student:Identity;requestId:string}}
export const auth:RequestHandler=async(req,res,next)=>{
 const token=req.headers.authorization?.match(/^Bearer ([^\s,]+)$/i)?.[1]
 if(!token)throw new Problem(401,"session","Sign in to continue.")
 const {data:{user},error}=await client().auth.getUser(token)
 if(error&&(!error.status||error.status>=500||error.status===429))throw new Problem(503,"auth","Auth unavailable. Retry shortly.")
 if(error||!user)throw new Problem(401,"session","Session expired. Sign in again.")
 if(user.is_anonymous||!user.email_confirmed_at||!user.email)throw new Problem(403,"email","Verify your email to continue.")
 res.locals.student={uid:user.id,email:user.email,token,db:client(token)}
 next()
}
