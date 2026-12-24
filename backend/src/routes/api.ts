import {Router} from "express"
import {z} from "zod"
import {client,Problem,one,write,check} from "../repositories/db.js"
import * as v from "../validation/index.js"
import {catalog} from "../ai/catalog.js"
import {limits,routes} from "../config/index.js"
import {run,cancel} from "../services/stream.js"
export const api=Router()
api.post("/me/bootstrap",async(_,res)=>{
 const {uid,email}=res.locals.student
 res.json({...await write(uid,"bootstrap"),email,catalog,providers:limits.micros&&limits.daily?[...new Set(routes.map(r=>r.provider))]:[]})
})
api.get("/me",async(_,res)=>{
 const {email,db}=res.locals.student
 res.json({email,profile:await one(db.from("profiles").select().single()),preferences:await one(db.from("user_preferences").select().single())})
})
for(const op of ["profile","preferences","onboard"])api.put("/me/"+op,async(req,res)=>{
 res.json(await write(res.locals.student.uid,op,(op==="preferences"?v.preferences:v.profile).parse(req.body)))
})
// These JWT fields are consumed only after getUser verified this exact bearer.
const sessionClaims=z.object({session_id:v.id,amr:z.array(z.object({method:z.string(),timestamp:z.number().optional()})).optional()})
function verifiedSession(token:string){
 const part=token.split(".")[1]
 if(!part)throw new Problem(401,"session","Session expired. Sign in again.")
 let parsed:unknown
 try{parsed=JSON.parse(Buffer.from(part,"base64url").toString())}catch{throw new Problem(401,"session","Session expired. Sign in again.")}
 const claims=sessionClaims.safeParse(parsed)
 if(!claims.success)throw new Problem(401,"session","Session expired. Sign in again.")
 return {id:claims.data.session_id,otp:Number(claims.data.amr?.find(a=>a.method==="otp")?.timestamp)}
}
api.post("/me/reauth",async(_,res)=>{
 const {uid,token}=res.locals.student
 const {error}=await client(undefined,true).from("deletion_checks").upsert({owner:uid,prior_session:verifiedSession(token).id,started_at:new Date().toISOString()})
 check(error);res.json({ok:true})
})
api.delete("/me",async(req,res)=>{
 z.strictObject({confirm:z.literal("DELETE")}).parse(req.body)
 const {uid,token}=res.locals.student,admin=client(undefined,true),session=verifiedSession(token)
 const pending=await one(admin.from("deletion_checks").select().eq("owner",uid).single())
 const start=Date.parse(pending.started_at)
 if(!session.otp||session.id===pending.prior_session||session.otp*1000<start-1000||Date.now()-start>600000||Date.now()-session.otp*1000>300000)throw new Problem(403,"reauth","Request and verify a fresh email code.")
 const revoke=await admin.auth.admin.signOut(token,"global")
 if(revoke.error)throw new Problem(503,"revoke","Could not revoke sessions. Sign in again and retry.")
 const deleted=await admin.auth.admin.deleteUser(uid)
 if(deleted.error)throw new Problem(503,"deletion","Deletion failed. Sign in again and retry.")
 res.json({ok:true})
})
api.get("/progress",async(_,res)=>res.json(await one(res.locals.student.db.rpc("study_stats"))))
api.get("/conversations",async(req,res)=>{
 const {q,page}=v.page.parse(req.query)
 let query=res.locals.student.db.from("conversations").select("id,title,difficulty,last_activity,stage,status,mode")
 if(q)query=query.ilike("title","%"+q.replace(/[\\%_]/g,"\\$&")+"%")
 const rows=await one(query.order("last_activity",{ascending:false}).order("id").range(page*20,page*20+20))
 res.json({rows:rows.slice(0,20),more:rows.length>20})
})
api.post("/conversations",async(req,res)=>{
 const x=v.create.parse(req.body)
 res.json(await write(res.locals.student.uid,"create","catalog" in x?{...x,...catalog[x.catalog],mode:"strict"}:x))
})
api.get("/conversations/:id",async(req,res)=>{
 const db=res.locals.student.db,id=v.id.parse(req.params.id)
 const c=await one(db.from("conversations").select("*,learning_progress(*)").eq("id",id).single())
 const [last]=await one(db.from("mentor_requests").select("client_id,state,action").eq("conversation_id",id).order("created_at",{ascending:false}).limit(1))
 res.json({...c,last})
})
api.patch("/conversations/:id",async(req,res)=>{
 res.json(await one(res.locals.student.db.from("conversations").update(v.edit.parse(req.body)).eq("id",v.id.parse(req.params.id)).select("id").single()))
})
api.delete("/conversations/:id",async(req,res)=>{
 res.json(await one(res.locals.student.db.from("conversations").delete().eq("id",v.id.parse(req.params.id)).select("id").single()))
})
api.get("/conversations/:id/messages",async(req,res)=>{
 const {page}=v.page.parse(req.query)
 const db=res.locals.student.db,id=v.id.parse(req.params.id)
 await one(db.from("conversations").select("id").eq("id",id).single())
 res.json(await one(db.from("messages").select("*,feedback(helpful,revealed,note)").eq("conversation_id",id).order("seq",{ascending:false}).range(page*100,page*100+99)))
})
api.put("/conversations/:id/solved",async(req,res)=>{
 res.json(await write(res.locals.student.uid,"solved",{id:v.id.parse(req.params.id),...z.strictObject({solved:z.boolean()}).parse(req.body)}))
})
api.put("/feedback",async(req,res)=>{
 await write(res.locals.student.uid,"feedback",v.rating.parse(req.body))
 res.json({ok:true})
})
api.post("/mentor/turn",async(req,res)=>{const item=v.turn.parse(req.body);await run(res,item,item)})
api.post("/mentor/resume",async(req,res)=>{const ref=v.resume.parse(req.body);await run(res,ref,undefined,ref.after)})
api.post("/mentor/cancel",async(req,res)=>{await cancel(res.locals.student,v.resume.parse(req.body));res.json({ok:true})})
