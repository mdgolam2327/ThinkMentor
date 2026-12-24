import {useState,useRef,type FormEvent} from "react"
import {z} from "zod"
import {ShieldCheck,LogOut} from "lucide-react"
import Link from "next/link"
import {api,type Me} from "@/lib/api"
import {Button} from "./ui/button"
import {Input} from "./ui/input"
import {initials,logout} from "./app"
import {Login} from "./login"
const choices={experience:["New","Practicing","Advanced"],programming:["Python","C++","Java","JavaScript","Go"],language:["en","bn","hi"],detail:["Short","Detailed"]}
const labels={experience:"DSA experience",programming:"Programming language",language:"Explanation language",detail:"Hint detail"}
export function Profile({me,onboard,saved,signout}:{me:Me,onboard:boolean,saved:()=>Promise<unknown>,signout:()=>void}){
 const [draft,update]=useState({...me.preferences,display_name:me.profile.display_name??"",experience:me.profile.experience??""})
 const {display_name,experience,programming,language,detail,personalize,topics,memory}=draft
 const [error,setError]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false)
 const [deleting,remove]=useState(0),[confirm,change]=useState("")
 const lock=useRef(false)
 async function save(e?:FormEvent,erase=false){
 e?.preventDefault()
 if(lock.current)return
 lock.current=true;setBusy(true);setError("");setMessage("")
 try{
 if(!z.string().trim().min(1).max(64).safeParse(display_name).success||!experience)throw new Error("Fill in your name and experience.")
 const values={display_name,experience,programming,language,detail,personalize:erase?false:personalize,topics,memory:erase?"":memory}
 await api("me/"+(onboard?"onboard":"profile"),"PUT",values)
 update(values);setMessage(erase?"Memory erased.":"Saved.");await saved()
 }catch(e){setError((e as Error).message)}finally{lock.current=false;setBusy(false)}
 }
 async function deletion(){
 if(lock.current)return
 lock.current=true;setBusy(true);setError("")
 try{
 if(!deleting){await api("me/reauth","POST");remove(1)}
 else if(deleting===2&&confirm==="DELETE"){
 await api("me","DELETE",{confirm});await logout();window.location.replace("/")
 }
 }catch(e){setError((e as Error).message)}finally{lock.current=false;setBusy(false)}
 }
 return <main className="page narrow wrap stack"><h1>{onboard?"Make this your practice space":"Profile & settings"}</h1>
 <form className="card stack" onSubmit={save}>
 <div className="row"><div className="avatar">{initials(display_name)||<ShieldCheck/>}</div><div><p className="small">Verified email</p><strong>{me.email}</strong></div></div>
 <label>Display name<Input required maxLength={64} value={display_name} onChange={e=>update({...draft,display_name:e.target.value})}/></label>
 <div className="grid sm:grid-cols-2 gap-4">{(Object.keys(choices) as Array<keyof typeof choices>).map(key=><label key={key}>{labels[key]}<select required value={draft[key]} onChange={e=>update({...draft,[key]:e.target.value})}>
 <option value="" disabled>Choose…</option>{choices[key].map(v=><option key={v} value={v}>{{en:"English",bn:"বাংলা",hi:"हिन्दी"}[v]??v}</option>)}</select></label>)}</div>
 <fieldset><legend>Topics of interest</legend><div className="row flex-wrap mt-2">{["Arrays","Strings","Trees","Graphs","Sorting","Recursion","Math","Dynamic programming"].map(topic=><Button className="compact" key={topic} variant={topics.includes(topic)?"primary":"outline"} aria-pressed={topics.includes(topic)} onClick={()=>update({...draft,topics:topics.includes(topic)?topics.filter(t=>t!==topic):[...topics,topic]})}>{topic}</Button>)}</div></fieldset>
 <h3>Learning memory</h3><p className="small">Optional. Only the note below is shared across generated chats when enabled. Keep personal details out. Turning it off retains your note and history.</p>
 <label className="row"><input type="checkbox" checked={personalize} onChange={e=>update({...draft,personalize:e.target.checked})}/>Use my note across conversations</label>
 <label>Memory note<textarea value={memory} rows={3} maxLength={500} placeholder="For example, ask me to explain unfamiliar terms." onChange={e=>update({...draft,memory:e.target.value})}/></label>
 <div className="row between"><Button type="submit" disabled={busy}>{busy?"Saving…":onboard?"Start practicing":"Save changes"}</Button>
 {!onboard&&<Button variant="outline" disabled={busy} onClick={()=>{if(window.confirm("Erase memory and save current preferences?"))save(undefined,true)}}>Erase memory</Button>}</div>
 {message&&<p role="status">{message}</p>}
 </form>
 {error&&<p role="alert" className="error">{error}</p>}
 {!onboard&&<section className="stack card"><div className="row between"><Link className="btn outline" href="/history">Manage history</Link><Button variant="ghost" onClick={signout}><LogOut/> Sign out</Button></div>
 <h3>Delete account</h3><p>This permanently deletes your profile, conversations, notes, memory and progress. Verify your email again to continue.</p>
 {deleting===1?<Login reauth={me.email} verified={()=>remove(2)}/>:<>
 {deleting===2&&<label>Type DELETE to confirm<Input value={confirm} onChange={e=>change(e.target.value)}/></label>}
 <Button variant="danger" disabled={busy||deleting===2&&confirm!=="DELETE"} onClick={deletion}>{deleting?"Permanently delete my account":"Begin account deletion"}</Button></>}
 {!!deleting&&<Button variant="outline" onClick={()=>{remove(0);change("")}}>Cancel</Button>}
 </section>}</main>
}
