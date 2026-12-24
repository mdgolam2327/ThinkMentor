import {useEffect,useRef,useState,type FormEvent} from "react"
import {Mail,ArrowRight,KeyRound} from "lucide-react"
import {z} from "zod"
import {retryAfter,supa} from "@/lib/api"
import {seconds} from "@/lib/utils"
import {Button} from "./ui/button"
import {Input} from "./ui/input"
const cooldown=seconds(process.env.NEXT_PUBLIC_RESEND_SECONDS),expiry=seconds(process.env.NEXT_PUBLIC_OTP_SECONDS,600)
const sitekey=process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
type Captcha={render:(el:HTMLElement,opts:object)=>string,remove:(id:string)=>void}
declare global{interface Window{turnstile?:Captcha}}
export const validCode=z.string().regex(/^\d{6}$/)
export const normalizeEmail=(v:string)=>z.email().max(254).parse(v.trim().toLowerCase())
const getStored=(store:Storage|undefined,key:string)=>{try{return store?.getItem(key)??null}catch{return null}}
const setStored=(store:Storage|undefined,key:string,val:string)=>{try{store?.setItem(key,val)}catch{}}
const delStored=(store:Storage|undefined,key:string)=>{try{store?.removeItem(key)}catch{}}
const deadlineOf=()=>{const n=Number(getStored(typeof localStorage!=="undefined"?localStorage:undefined,"resend"));return Number.isFinite(n)&&n>0?n:0}
export function Login({reauth,verified}:{reauth?:string,verified?:()=>void}){
 const [address,setAddress]=useState(reauth??""),[challenge,setChallenge]=useState(""),[code,setCode]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false),[wait,setWait]=useState(0)
 const [proof,setProof]=useState(""),[round,setRound]=useState(0)
 const lock=useRef(false),captcha=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null)
 useEffect(()=>{
 if(!reauth){const active=getStored(sessionStorage,"challenge");if(active){setChallenge(active);setAddress(active)}}
 const tick=()=>setWait(Math.max(0,Math.ceil((deadlineOf()-Date.now())/1000)))
 tick();const timer=setInterval(tick,500)
 return ()=>clearInterval(timer)
 },[reauth])
 useEffect(()=>{input.current?.focus()},[challenge])
 useEffect(()=>{
 if(!sitekey)return
 let id="",disposed=false
 function draw(){if(!disposed&&captcha.current&&window.turnstile)id=window.turnstile.render(captcha.current,{sitekey,callback:setProof,"expired-callback":()=>setProof("")})}
 const script=document.createElement("script")
 if(window.turnstile)draw()
 else{script.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";script.onload=draw;script.onerror=()=>setError("Could not load the anti-abuse check. Retry online.");document.head.append(script)}
 return ()=>{disposed=true;if(id)window.turnstile?.remove(id);script.remove()}
 },[round])
 function pause(until:number){
 const deadline=Math.max(Number.isFinite(until)?until:0,deadlineOf())
 setStored(localStorage,"resend",String(deadline));setWait(Math.max(0,Math.ceil((deadline-Date.now())/1000)))
 }
 async function submit(e?:FormEvent,resend=false){
 e?.preventDefault()
 if(lock.current)return
 const verify=!!challenge&&!resend
 if(!supa){setError("Configure frontend/.env.local and restart the app.");return}
 lock.current=true;setBusy(true);setError("")
 try{
 if(!navigator.onLine)throw new Error("offline")
 if(verify){
 const token=validCode.parse(code)
 const {data,error}=await supa.auth.verifyOtp({email:challenge,token,type:"email"})
 if(error)throw error
 if(!data.session||!data.user?.email_confirmed_at||data.user.email?.toLowerCase()!==challenge)throw new Error("unverified")
 delStored(sessionStorage,"challenge");setCode("");verified?.()
 }else{
 if(deadlineOf()>Date.now())return
 const email=normalizeEmail(resend?challenge:address)
 const {error}=await supa.auth.signInWithOtp({email,options:{shouldCreateUser:true,...proof?{captchaToken:proof}:{}}})
 if(error)throw error
 pause(Date.now()+cooldown*1000);setCode("");setChallenge(email);setAddress(email)
 if(!reauth)setStored(sessionStorage,"challenge",email)
 }
 }catch(e){
 const err=e as {status?:number,message?:string}
 if(e instanceof z.ZodError)setError(verify?"Enter all six digits.":"Enter a valid email address.")
 else if(err.message==="unverified")setError("Your email could not be verified for this account. Request a new code and retry.")
 else if(err.status===429){pause(Math.max(retryAfter(),Date.now()+1000*Math.max(cooldown,Number(err.message?.match(/(\d+) seconds/)?.[1]??0))));setError("Too many attempts. Wait for the timer and follow any longer email service limit.")}
 else if(!navigator.onLine||!err.status||err.status>=500)setError("Could not reach the email service. Check your connection and try again. If a code arrives, use the latest one.")
 else setError(verify?"That code is invalid, expired or already used. Check the latest email or request a new code.":"Could not request a code. Check the address and retry later.")
 }finally{if(!verify&&sitekey){setProof("");setRound(v=>v+1)}lock.current=false;setBusy(false)}
 }
 const errId=error?"login-error":undefined
 return <form className="stack" onSubmit={submit}>
 <div className="symbol">{challenge?<KeyRound/>:<Mail/>}</div>
 <h1>{challenge?"Check your email":reauth?"Verify before deleting":"Continue with email"}</h1>
 {challenge?<><p>We requested a six-digit code for <strong>{challenge}</strong>. It expires in {expiry/60} minutes. Check spam too.</p>
 <label>Verification code<Input ref={input} className="digits" inputMode="numeric" type="text" required autoComplete="one-time-code" aria-invalid={!!error} aria-describedby={errId} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))}/></label></>:
 <label>Email address<Input ref={input} type="email" autoComplete="email" required placeholder="you@example.com" readOnly={!!reauth} aria-invalid={!!error} aria-describedby={errId} value={address} onChange={e=>setAddress(e.target.value)}/></label>}
 <div ref={captcha} hidden={!sitekey}/>
 {error&&<p id="login-error" className="error" role="alert">{error}</p>}
 <Button type="submit" disabled={busy||(!challenge&&(wait>0||!!sitekey&&!proof))}>{busy?"Please wait…":challenge?"Verify code":wait?"Try again in "+wait+"s":"Send email code"} <ArrowRight size={17}/></Button>
 {challenge?<div className="row between">{!reauth&&<Button variant="ghost" disabled={busy} onClick={()=>{setCode("");setChallenge("");setError("");delStored(sessionStorage,"challenge")}}>Edit email</Button>}
 <Button variant="outline" disabled={busy||wait>0||!!sitekey&&!proof} onClick={()=>submit(undefined,true)}>Resend{wait?" in "+wait+"s":""}</Button></div>:<p className="small">One email code for both new and returning students.</p>}
 </form>
}
