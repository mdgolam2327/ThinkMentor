import {useState,useRef,type FormEvent} from "react"
import {useQuery,useQueryClient} from "@tanstack/react-query"
import Link from "next/link"
import {useRouter} from "next/navigation"
import {z} from "zod"
import {Search,Pencil,Trash2,Plus,ArrowUpRight,BookOpen,ChevronRight} from "lucide-react"
import {api,type Me,type Conversation} from "@/lib/api"
import {Loading,Notice} from "./app"
import {Button} from "./ui/button"
import {Input} from "./ui/input"
type List={rows:Conversation[],more:boolean}
type Stats={problems:number,attempts:number,solved:number,independent:number,hints:number,weekly:number[]}
export function HistoryList({short=false,current}:{short?:boolean,current?:string}){
 const [q,search]=useState(""),[page,go]=useState(0),[error,setError]=useState("")
 const qc=useQueryClient(),router=useRouter()
 const list=useQuery({queryKey:["list",q,page],queryFn:()=>api<List>("conversations?page="+page+"&q="+encodeURIComponent(q))})
 async function edit(c:Conversation,remove=false){
 const title=remove?undefined:window.prompt("Rename conversation",c.title)?.trim()
 if(remove?!window.confirm("Delete this conversation, notes and progress permanently?"):!title)return
 try{
 await api("conversations/"+c.id,remove?"DELETE":"PATCH",remove?undefined:{title})
 if(current===c.id&&remove)router.replace("/history")
 await qc.invalidateQueries()
 }catch(e){setError((e as Error).message)}
 }
 return <div className="stack history">
 {!short&&<label className="search"><Search/><Input type="search" aria-label="Search history" value={q} maxLength={80} onChange={e=>{go(0);search(e.target.value)}} placeholder="Search by title"/></label>}
 {list.error?<Notice error={list.error} retry={list.refetch}/>:!list.data?<Loading/>:!list.data.rows.length?<p>{q||page?"No matching conversations.":"No saved problems yet. Start with a practice card or paste your own problem."}</p>:
 (short?list.data.rows.slice(0,4):list.data.rows).map(c=><div key={c.id} className={"historyItem row "+(current===c.id?"selected":"")}>
 <Link className="flex-1 min-w-0" href={"/workspace/"+c.id}><strong>{c.title}</strong><p className="small">{c.status==="solved"?"Solved":c.difficulty} · {new Date(c.last_activity).toLocaleDateString()}</p></Link>
 {short?<ChevronRight/>:<><Button variant="ghost" aria-label={"Rename "+c.title} className="icon" onClick={()=>edit(c)}><Pencil/></Button><Button variant="ghost" aria-label={"Delete "+c.title} className="icon" onClick={()=>edit(c,true)}><Trash2/></Button></>}
 </div>)}
 {error&&<p className="error" role="alert">{error}</p>}
 {!short&&(page>0||list.data?.more)&&<div className="row between"><Button disabled={!page} variant="outline" onClick={()=>go(page-1)}>Previous</Button><Button disabled={!list.data?.more} variant="outline" onClick={()=>go(page+1)}>Next</Button></div>}
 </div>
}
function useCreate(){
 const qc=useQueryClient(),router=useRouter()
 const [pending,set]=useState(false),[error,fail]=useState("")
 const lock=useRef(false),op=useRef({id:"",data:""})
 async function create(payload:object){
 if(lock.current)return
 lock.current=true;set(true);fail("")
 const data=JSON.stringify(payload)
 if(op.current.data!==data)op.current={id:crypto.randomUUID(),data}
 try{
 const c=await api<Conversation>("conversations","POST",{id:op.current.id,...payload})
 await qc.invalidateQueries({queryKey:["list"]})
 router.push("/workspace/"+c.id)
 }catch(e){fail((e as Error).message);lock.current=false;set(false)}
 }
 return {pending,error,create}
}
export function Dashboard({me}:{me:Me}){
 const {data:s,error,refetch}=useQuery({queryKey:["stats"],queryFn:()=>api<Stats>("progress")})
 const start=useCreate()
 return <main className="wrap page stack">
 <div className="row between flex-wrap"><div><p className="eyebrow">Your practice</p><h1>Welcome, {me.profile.display_name}</h1></div>
 <Link className="btn primary" href="/new"><Plus/>Paste a problem</Link></div>
 {error?<Notice error={error} retry={refetch}/>:s?<section className="card stats">
 {Object.entries({"Attempts":s.attempts,"Solved":s.solved,"Hints used":s.hints,"Hints / problem":s.problems?(s.hints/s.problems).toFixed(1):"0","Solved unaided":s.independent}).map(([label,value])=><div key={label}><h2>{value}</h2><p className="small">{label}</p></div>)}
 <div><div className="bars" role="img" aria-label={s.weekly.reduce((a,b)=>a+b,0)+" turns in the last 7 days"}>{s.weekly.map((n,i)=><span key={i} title={n+" turns"} style={{height:Math.max(2,n*34/Math.max(1,...s.weekly))}}/>)}</div><p className="small">{s.weekly.reduce((a,b)=>a+b,0)} turns · 7 days</p></div></section>:<Loading/>}
 <div className="grid md:grid-cols-2 gap-6">
 <section className="stack"><h2>Practice collection</h2><p>Strict mode · Reviewed questions only</p>
 {Object.entries(me.catalog).map(([key,c])=><button key={key} disabled={start.pending} className="card practice stack text-left" onClick={()=>start.create({catalog:key})}><div className="row between"><span className="tag"><BookOpen size={16}/> {c.difficulty}</span><ArrowUpRight/></div><h3>{c.title}</h3><p>{c.problem}</p></button>)}
 {start.error&&<p className="error">{start.error}</p>}</section>
 <section className="card stack"><div className="row between"><h2>Recent practice</h2><Link className="link" href="/history">View all</Link></div><HistoryList short/></section></div>
 </main>
}
export function NewProblem({me}:{me:Me}){
 const start=useCreate(),[mode,set]=useState("strict"),[invalid,fail]=useState(false)
 function submit(e:FormEvent<HTMLFormElement>){
 e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget))
 const parsed=z.object({title:z.string().trim().min(1).max(80),problem:z.string().trim().min(1).max(6000),difficulty:z.string()}).safeParse(data)
 fail(!parsed.success)
 if(parsed.success)start.create({...parsed.data,mode})
 }
 return <main className="wrap page narrow stack"><h1>New problem</h1>
 <form className="card stack" onSubmit={submit}>
 <label>Problem title<Input name="title" maxLength={80} required placeholder="A short name for your history"/></label>
 <label>Problem statement<textarea name="problem" maxLength={6000} rows={8} required placeholder="Paste the question, constraints and input format. Remove private details and credentials."/></label>
 <label>Difficulty<select name="difficulty">{["Unknown","Easy","Medium","Hard"].map(v=><option key={v}>{v}</option>)}</select></label>
 <fieldset className="stack"><legend>Guidance</legend>
 <label className="mode"><input type="radio" name="mode" checked={mode==="strict"} onChange={()=>set("strict")}/> Strict · Generic questions<p>Custom problems get approved clarification questions. No AI processing.</p></label>
 <label className="mode"><input type="radio" name="mode" checked={mode==="generated"} onChange={()=>set("generated")}/> Generated · AI review<p>{me.providers.length?"The problem, relevant messages, and any code or optional memory you submit may go to "+me.providers.join(", ")+" for generation and review, including failover.":"No AI routes enabled. Save your work now and retry after setup."} Review can take longer and may miss an overly revealing or incorrect hint.</p></label>
 </fieldset>
 {(invalid||start.error)&&<p role="alert" className="error">{start.error||"Enter a title and problem statement."}</p>}
 <Button type="submit" disabled={start.pending}>{start.pending?"Saving…":"Open workspace"}<ArrowUpRight/></Button></form></main>
}
