import {test} from "node:test"
import assert from "node:assert/strict"
import {chromium,type Browser,type Page} from "playwright-core"
import {setTimeout as sleep} from "node:timers/promises"
const home="http://localhost:3000",api="http://localhost:4000/api",auth="http://127.0.0.1:54321",mail="http://127.0.0.1:54324"
const local=[home,new URL(api).origin,auth,mail,"ws://localhost:3000"]
const fresh=()=>"thinkdsa-"+crypto.randomUUID()+"@example.test"
async function browser(){
 try{return await chromium.launch({channel:"chrome",headless:true})}catch{throw new Error("Google Chrome could not launch. Check installation and browser permissions.")}
}
async function student(b:Browser,mobile=false){
 const context=await b.newContext({viewport:mobile?{width:390,height:844}:{width:1366,height:900},serviceWorkers:"block"})
 await context.route("**/*",r=>local.includes(new URL(r.request().url()).origin)?r.continue():r.abort())
 const page=await context.newPage()
 page.setDefaultTimeout(18000)
 return page
}
async function mailbox(address:string,prior?:string){
 for(let i=0;i<24;i++){
 const data=await (await fetch(mail+"/api/v1/search?query="+encodeURIComponent("to:"+address))).json()
 const id=data.messages?.[0]?.ID
 if(id&&id!==prior){
 const item=await (await fetch(mail+"/api/v1/message/"+encodeURIComponent(id))).json()
 const token=String(item.HTML).match(/>\s*(\d{6})\s*</)?.[1]
 if(!token||String(item.HTML).includes("ConfirmationURL"))throw new Error("Expected a numeric OTP template.")
 return {id,token}
 }
 await sleep(500)
 }
 throw new Error("No local email arrived.")
}
const click=(p:Page,name:string)=>p.getByRole("button",{name,exact:true}).click()
async function requestOTP(p:Page,email:string,prior?:string){
 await p.goto(home+"/login")
 await p.getByLabel("Email address").fill(email)
 await p.getByRole("button",{name:"Send email code"}).waitFor({timeout:70000})
 await p.getByRole("button",{name:"Send email code"}).evaluate((el:HTMLButtonElement)=>{el.click();el.click()})
 await p.getByLabel("Verification code").waitFor()
 return mailbox(email,prior)
}
async function verify(p:Page,digits:string){
 try{await p.getByLabel("Verification code").fill(digits)}catch{throw Error("Could not fill OTP field.")}
 await click(p,"Verify code")
}
async function onboard(p:Page){
 await p.waitForURL("**/onboarding")
 await p.getByLabel("Display name").fill("Local learner")
 await p.getByLabel("DSA experience").selectOption("Practicing")
 await click(p,"Start practicing");await p.waitForURL("**/dashboard")
}
async function access(page:Page,path:string,method="GET",data?:object){
 const response=await page.waitForRequest(r=>r.url()===api+"/me/bootstrap"&&r.method()==="POST")
 const authorization=await response.headerValue("authorization")
 if(!authorization)throw Error("Missing authorization")
 return async (suffix=path,verb=method,body=data)=>page.context().request.fetch(api+suffix,{headers:{authorization},method:verb,data:body,maxRedirects:0})
}
test("Chrome public landing page and login at desktop and mobile widths",async t=>{
 const b=await browser();t.after(()=>b.close())
 for(const small of [false,true]){
 const page=await student(b,small)
 await page.goto(home);await click(page,"Next hint")
 await click(page,"Toggle theme")
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await page.getByText("Start practicing").click()
 await page.getByLabel("Email address").waitFor()
 assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute("type")),"email")
 await page.context().close()
 }
})
test("Local Supabase and Mailpit, two accounts, returning user, direct API isolation and reauthentication",{timeout:330000},async t=>{
 try{for(const url of [auth+"/auth/v1/health",mail+"/api/v1/info",new URL(api).origin+"/health"])await fetch(url,{signal:AbortSignal.timeout(3000)})}
 catch{throw Error("Local Supabase, Mailpit and Express must be running. Hosted targets are excluded.")}
 const b=await browser();t.after(()=>b.close())
 const a=await student(b),other=await student(b,true),email=fresh(),otherEmail=fresh()
 let sends=0,publicKey=""
 a.on("request",r=>{if(r.url()===auth+"/auth/v1/otp"&&r.method()==="POST"){sends++;publicKey=r.headers().apikey}})
 const letter=await requestOTP(a,email)
 assert.equal(sends,1)
 await a.reload()
 assert.equal(await a.getByRole("button",{name:/Resend in/}).isDisabled(),true)
 const wrong=String((Number(letter.token)+1)%1000000).padStart(6,"0")
 await verify(a,wrong)
 await a.getByRole("alert").waitFor()
 const failed=(route:import("playwright-core").Route)=>route.abort()
 await a.route("**/api/me/bootstrap",failed)
 await verify(a,letter.token)
 await a.getByText("We couldn’t open your profile").waitFor()
 await a.unroute("**/api/me/bootstrap",failed)
 const readyA=access(a,"/me")
 await click(a,"Retry")
 const callA=await readyA
 await onboard(a)
 const identity=await (await callA()).json()
 const duplicate=await Promise.all([callA("/me/bootstrap","POST"),callA("/me/bootstrap","POST")])
 for(const r of duplicate)assert.ok((await r.json()).profile.id===identity.profile.id)
 const reused=await fetch(auth+"/auth/v1/verify",{method:"POST",headers:{apikey:publicKey,"Content-Type":"application/json"},body:JSON.stringify({email,token:letter.token,type:"email"})})
 assert.equal(reused.ok,false)
 await a.getByRole("button",{name:/Lantern walk/}).click()
 await a.waitForURL("**/workspace/*")
 const deep=a.url(),cid=deep.split("/").at(-1)!
 await click(a,"Next Hint")
 await a.getByText(/1 hints/).waitFor()
 await a.getByLabel("Private notes").fill("independent draft")
 await a.getByText("Saved",{exact:true}).waitFor()
 await a.reload();await a.getByLabel("Private notes").waitFor()
 assert.equal(await a.getByLabel("Private notes").inputValue(),"independent draft")
 await a.getByRole("link",{name:"Settings"}).click()
 await a.getByLabel("Display name").fill("Edited learner")
 await click(a,"Save changes");await a.getByText("Saved.",{exact:true}).waitFor()
 const letterB=await requestOTP(other,otherEmail)
 const readyB=access(other,"/me")
 await verify(other,letterB.token);const callB=await readyB;await onboard(other)
 for(const [verb,path,body] of [["GET","/conversations/"+cid,undefined],["PATCH","/conversations/"+cid,{title:"other"}],["DELETE","/conversations/"+cid,undefined],["POST","/mentor/resume",{conversation:cid,request:crypto.randomUUID()}]] as const)assert.equal((await callB(path,verb,body)).status(),404)
 const capture=other.waitForRequest(r=>r.url()===api+"/me/bootstrap"&&r.method()==="POST")
 await other.reload()
 const bearer=await (await capture).headerValue("authorization")
 if(!bearer)throw Error("Missing authorization")
 const rest=auth+"/rest/v1/conversations?id=eq."+cid
 for(const method of ["GET","PATCH","DELETE"]){
 const r=await fetch(rest,{method,headers:{apikey:publicKey,Authorization:bearer,Prefer:"return=representation","Content-Type":"application/json"},body:method==="PATCH"?JSON.stringify({title:"forged"}):undefined})
 assert.ok(r.ok&&(await r.json()).length===0)
 }
 assert.equal((await fetch(rest,{headers:{apikey:publicKey}})).ok,false)
 const second=await a.context().newPage()
 await second.goto(deep);await second.getByLabel("Private notes").waitFor()
 await click(a,"Sign out")
 await second.waitForURL("**/login")
 await a.goto(deep);await a.waitForURL("**/login")
 const again=await requestOTP(a,email,letter.id)
 const returning=access(a,"/me")
 await verify(a,again.token);await a.waitForURL(deep)
 const restored=await (await (await returning)()).json()
 assert.ok(restored.profile.id===identity.profile.id&&restored.profile.display_name==="Edited learner")
 await a.goto(home+"/history");await a.getByRole("button",{name:/Rename Lantern walk/}).waitFor()
 a.once("dialog",d=>d.accept("Private practice"))
 await a.getByRole("button",{name:/Rename Lantern walk/}).click()
 await a.getByText("Private practice").waitFor();await a.reload();await a.getByText("Private practice").waitFor()
 a.once("dialog",d=>d.accept())
 await a.getByRole("button",{name:"Delete Private practice"}).click()
 await a.getByText(/No saved problems/).waitFor()
 for(const [p,address,previous] of [[a,email,again.id],[other,otherEmail,letterB.id]] as const){
 await p.goto(home+"/settings");await click(p,"Begin account deletion")
 await p.getByRole("button",{name:"Send email code"}).click({timeout:70000})
 const check=await mailbox(address,previous);await verify(p,check.token)
 await p.getByLabel("Type DELETE").fill("DELETE")
 await click(p,"Permanently delete my account")
 await p.waitForURL(home+"/")
 await p.goBack();await p.getByText("Profile & settings").waitFor({state:"hidden"})
 }
})
