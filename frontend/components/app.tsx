"use client"
import Link from "next/link"
import {useRouter,usePathname} from "next/navigation"
import {useEffect,useState} from "react"
import {QueryClient,QueryClientProvider,useQuery} from "@tanstack/react-query"
import {ArrowRight,Sun,Moon,Plus,History,Languages,Layers,Feather,ChevronRight,Lightbulb,Route,LogOut} from "lucide-react"
import {supa,api,switchUser,type Me} from "@/lib/api"
import {safePath} from "@/lib/utils"
import {Login} from "./login"
import {Button} from "./ui/button"
import {Profile} from "./profile"
import {Dashboard,NewProblem,HistoryList} from "./study"
import {Workspace} from "./workspace"
export function Notice({error,retry}:{error:Error,retry?:()=>void}){
 return <div className="error" role="alert">{error.message} {retry&&<Button variant="outline" onClick={()=>retry()}>Retry</Button>}</div>
}
export function Loading(){return <div className="loading" role="status">Loading…</div>}
function Brand(){return <Link href="/" className="brand"><span><Route strokeWidth={2.6} size={21}/></span>Think<b>DSA</b></Link>}
function Theme(){
 const [dark,set]=useState(false)
 useEffect(()=>set(document.documentElement.classList.contains("dark")),[])
 return <Button variant="ghost" className="icon" aria-label="Toggle theme" onClick={()=>{document.documentElement.classList.toggle("dark",!dark);localStorage.theme=dark?"light":"dark";set(!dark)}}>{dark?<Sun/>:<Moon/>}</Button>
}
function Landing(){
 const [step,change]=useState(0)
 const questions=["What makes two lit nights part of the same stretch?","Could a dark night belong inside that stretch?","Would the longest stretch always come last?"]
 return <main className="home wrap">
 <div className="hero">
 <section><span className="eyebrow"><span className="spark"/> Guided DSA practice</span>
 <h1>Find your way<br/>to the <em>answer.</em></h1>
 <p>Paste a coding problem. Understand it in your language, try an idea, and get one small hint when you need it.</p>
 <Link className="btn primary big" href="/login">Start practicing <ArrowRight/></Link>
 <div className="langs"><Languages size={17}/> English <i/> বাংলা <i/> हिन्दी</div></section>
 <section className="illustration" aria-label="Interactive practice example">
 <div className="exercise card">
 <div className="row between"><span className="tag">Practice example</span><span className="small">01 / Arrays</span></div>
 <h2>Lantern walk</h2><p>How long is the longest stretch of lit nights?</p>
 <svg viewBox="0 0 350 115" width="100%" aria-label="Seven lanterns, some lit and some dark" role="img">
 <path d="M-2 14Q175 68 352 14" fill="none" stroke="currentColor" opacity=".35" strokeWidth="2"/>
 {[1,0,1,1,1,0,1].map((lit,i)=>{const x=25+50*i,y=41-(i-3)**2*2.2;return <g key={i} transform={`translate(${x} ${y})`}>
 <path d="M0 0v13" stroke="currentColor" strokeWidth="2"/><rect x="-16" y="12" width="32" height="34" rx="11" fill={lit?"#ffce67":"var(--soft)"} stroke={lit?"#e39223":"var(--line)"} strokeWidth="1.3"/>
 <path d="M-9 11h18M-9 47h18M0 47v7" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round"/><path d="M-5 13q-6 15 0 32m10 0q6-17 0-32" stroke={lit?"#f6a926":"var(--line)"} fill="none" strokeWidth="2"/>
 </g>})}</svg>
 <div className="cue"><div className="row"><Lightbulb size={18}/> {step?"Hint "+step:"Think about it"}</div><div aria-live="polite">{questions[step]}</div></div>
 <div className="row between"><div className="row">{questions.map((_,i)=><i className={i===step?"dot active":"dot"} key={i}/>)}</div><Button variant="ghost" onClick={()=>change((step+1)%3)}>{step===2?"Start over":"Next hint"}<ChevronRight size={16}/></Button></div>
 </div></section></div>
 <div className="features">{[[Languages,"Understand the question","Clarify the wording and constraints."],[Feather,"Try your own idea","Keep private notes and code together."],[Layers,"Get a single hint","Ask for another only when you’re ready."]].map(([Icon,label,desc],i)=>typeof Icon!=="string"&&<div key={i}><Icon/><h3>{String(label)}</h3><p>{String(desc)}</p></div>)}</div>
 </main>
}
export async function logout(){
 if(!supa)return
 const {error}=await supa.auth.signOut({scope:"local"})
 if(error)throw new Error("Sign out failed. Reconnect and retry.")
 sessionStorage.removeItem("challenge");sessionStorage.removeItem("destination")
}
function Shell(){
 const router=useRouter(),path=usePathname()
 const [uid,setUid]=useState<string|null|undefined>(),[offline,setOffline]=useState(false)
 const [client]=useState(()=>new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}}))
 useEffect(()=>{
 const connection=()=>setOffline(!navigator.onLine);connection()
 window.addEventListener("online",connection);window.addEventListener("offline",connection)
 let last:string|undefined
 const subscription=supa?.auth.onAuthStateChange((event,session)=>{
 const current=session?.user.id
 if(last!==current||event==="SIGNED_OUT"){client.clear();switchUser(current);last=current}
 setUid(current??null)
 })
 if(!supa)setUid(null)
 return ()=>{subscription?.data.subscription.unsubscribe();window.removeEventListener("online",connection);window.removeEventListener("offline",connection)}
 },[client])
 return <QueryClientProvider client={client}>{offline&&<div className="error" role="status">You’re offline. Reconnect to save and continue.</div>}
 <Screen key={uid??"public"} uid={uid} path={path} navigate={router.replace}/></QueryClientProvider>
}
function Screen({uid,path,navigate}:{uid?:string|null,path:string,navigate:(p:string)=>void}){
 const me=useQuery({queryKey:["me",uid],enabled:!!uid,queryFn:()=>api<Me>("me/bootstrap","POST"),staleTime:Infinity})
 const user=me.data,done=!!user?.profile.completed_at
 const [error,setError]=useState("")
 useEffect(()=>{
 if(uid===undefined)return
 if(!uid){
 if(!["/login","/"].includes(path)){sessionStorage.setItem("destination",safePath(path));navigate("/login")}
 return
 }
 if(!user)return
 sessionStorage.removeItem("challenge")
 if(!done&&path!=="/onboarding"){if(path!=="/"&&path!=="/login")sessionStorage.setItem("destination",safePath(path));navigate("/onboarding")}
 else if(done&&path!==safePath(path)){const target=safePath(sessionStorage.getItem("destination"));sessionStorage.removeItem("destination");navigate(target)}
 },[uid,user,done,path,navigate])
 const signout=()=>logout().then(()=>navigate("/login")).catch(e=>setError(e.message))
 const header=<header><nav className="wrap row between"><Brand/><div className="row navlinks">
 {done?<><Link href="/history" aria-label="History"><History/><span>History</span></Link><Link href="/new" aria-label="New problem" className="btn primary"><Plus/><span>New problem</span></Link><Link className="avatar" aria-label="Settings" href="/settings">{initials(user!.profile.display_name)}</Link></>:uid?<Button variant="ghost" onClick={signout}><LogOut/>Sign out</Button>:path==="/"&&<Link className="btn outline" href="/login">Sign in <ArrowRight/></Link>}
 <Theme/></div></nav></header>
 let view
 if(!uid&&path==="/")view=<Landing/>
 else if(uid===null&&path==="/login")view=<main className="card centered"><Login/></main>
 else if(me.error)view=<main className="card centered stack"><h2>We couldn’t open your profile</h2><Notice error={me.error} retry={me.refetch}/><Button onClick={signout}>Sign out</Button></main>
 else if(!user||!uid||!done&&path!=="/onboarding")view=<Loading/>
 else if(path==="/settings"||path==="/onboarding")view=<Profile me={user} onboard={!done} saved={()=>me.refetch()} signout={signout}/>
 else if(path==="/dashboard")view=<Dashboard me={user}/>
 else if(path==="/history")view=<main className="wrap page narrow"><h1>Practice history</h1><HistoryList/></main>
 else if(path==="/new")view=<NewProblem me={user}/>
 else if(path.startsWith("/workspace/")&&safePath(path)===path)view=<Workspace key={path} id={path.slice(11)} me={user}/>
 else view=<Loading/>
 return <>{header}{error&&<p role="alert" className="error">{error}</p>}{view}</>
}
export function initials(name:string){return name.trim().split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]).join("").toUpperCase()}
export function App(){return <Shell/>}
