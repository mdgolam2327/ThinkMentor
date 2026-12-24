import dynamic from "next/dynamic"
import {useState,useEffect,useRef,useCallback} from "react"
import {useQuery,useQueryClient} from "@tanstack/react-query"
import {PanelsTopLeft,ThumbsUp,Flag,Check,Send,Lightbulb,Square} from "lucide-react"
import {api,stream,type Me,type Conversation,type Message,type Turn} from "@/lib/api"
import {Button} from "./ui/button"
import {HistoryList} from "./study"
import {Loading,Notice} from "./app"
const Editor=dynamic(()=>import("./editor"),{ssr:false})
const actions={explain:"Explain",simplify:"Simplify",next:"Next Hint",review:"Review My Logic",mistake:"Find My Mistake",constraints:"Explain Constraints",followup:"Follow-up"}
const actionLabel=(s:string)=>actions[s as keyof typeof actions]??s
export function Workspace({id,me}:{id:string,me:Me}){
 const {data,error,refetch}=useQuery({queryKey:["conversation",id],queryFn:()=>api<Conversation>("conversations/"+id)})
 return error?<Notice error={error} retry={refetch}/>:data?<Desk c={data} me={me}/>:<Loading/>
}
type Work={notes:string,code:string,draft:string}
function useWork(c:Conversation){
 const [work,change]=useState<Work>({notes:c.notes,code:c.code,draft:c.draft}),[status,show]=useState("")
 const current=useRef(work),saved=useRef(work),queue=useRef(Promise.resolve())
 const save=useCallback(()=>{
 const snapshot=current.current
 queue.current=queue.current.then(async()=>{
 if(snapshot===saved.current)return
 if(snapshot.code.length>12000){show("Code exceeds 12,000 characters. Shorten to save.");return}
 show("Saving…")
 try{await api("conversations/"+c.id,"PATCH",snapshot);saved.current=snapshot;show("Saved")}catch{show("Not saved. Retry")}
 })
 },[c.id])
 useEffect(()=>{current.current=work;const timer=setTimeout(save,500);return ()=>clearTimeout(timer)},[save,work])
 useEffect(()=>{
 const warn=(e:BeforeUnloadEvent)=>{if(current.current!==saved.current)e.preventDefault()}
 window.addEventListener("beforeunload",warn)
 return ()=>{window.removeEventListener("beforeunload",warn);save()}
 },[save])
 return {work,change,status,save}
}
function Desk({c,me}:{c:Conversation,me:Me}){
 const [sidebar,toggle]=useState(true),[tab,setTab]=useState("Problem"),[editor,edit]=useState(false)
 const [solved,setSolved]=useState(false),[error,fail]=useState(""),[status,show]=useState(""),[partial,display]=useState(""),[input,setInput]=useState(""),[busy,pending]=useState(false)
 const [retry,setRetry]=useState<Turn>(),[older,expand]=useState(0)
 const controller=useRef<AbortController|null>(null),active=useRef(""),auto=useRef(false),end=useRef<HTMLDivElement>(null)
 const {work,change,status:saveStatus,save}=useWork(c)
 const qc=useQueryClient(),path="conversations/"+c.id
 const list=useQuery({queryKey:["messages",c.id,older],queryFn:async()=>{
 const pages:Message[]=[]
 for(let i=0;i<=older;i++)pages.push(...await api<Message[]>(path+"/messages?page="+i))
 return pages.reverse()
 }})
 const refresh=useCallback(async()=>{await Promise.all(["messages","conversation","stats","list"].map(key=>qc.invalidateQueries({queryKey:[key]})))},[qc])
 const send=useCallback(async(id:string,item?:Turn)=>{
 if(controller.current)return
 const ctrl=new AbortController();controller.current=ctrl;active.current=id
 fail("");show("Connecting…");display("");setInput(item?.retry?"":item?.content||"");pending(true);setRetry(undefined);setTab("Mentor")
 try{
 await stream({conversation:c.id,request:id},item,ctrl.signal,(type,text)=>{
 if(type==="status")show(text)
 else{show("");display(v=>type==="done"?text:v+text)}
 })
 }catch(e){
 if(!ctrl.signal.aborted){fail((e as Error).message);setRetry(item)}
 }finally{
 await refresh()
 if(controller.current===ctrl){controller.current=null;pending(false);display("");show("");setInput("")}
 }
 },[c.id,refresh])
 useEffect(()=>{
 if(!auto.current&&c.last?.state==="running"){auto.current=true;void send(c.last.client_id)}
 },[c.last,send])
 useEffect(()=>{end.current?.scrollIntoView({block:"nearest"})},[partial,input,list.data])
 async function perform(fn:()=>Promise<unknown>){
 fail("")
 try{await fn();await refresh()}catch(e){fail((e as Error).message)}
 }
 function ask(action:string){
 if(controller.current)return
 const include=action==="mistake"||action==="review"
 const content=[work.draft.trim(),include?work.code.trim():""].filter(Boolean).join("\n\n")
 if((include||action==="followup")&&!content){fail("Write an idea or question first. For a review, you can also use your code draft.");return}
 if(content.length>16500){fail("Please shorten your draft.");return}
 const request=crypto.randomUUID()
 change({...work,draft:""})
 void send(request,{conversation:c.id,request,content,action})
 }
 const last=list.data?.at(-1)
 const failed=c.last&&["cancelled","failed"].includes(c.last.state)&&last?.role==="user"?{request:c.last.client_id,action:c.last.action,content:last.content,conversation:c.id}:retry
 const p=c.learning_progress
 return <main className={"desk "+(sidebar?"withSide":"")}>
 {sidebar&&<aside><h3>History</h3><HistoryList current={c.id}/></aside>}
 <div className="study">
 <div className="row between studyTitle">
 <div className="row min-w-0"><Button className="icon sideToggle" variant="outline" aria-label="Toggle history sidebar" aria-expanded={sidebar} onClick={()=>toggle(!sidebar)}><PanelsTopLeft/></Button><h2 className="truncate">{c.title}</h2></div>
 <Button variant={c.status==="solved"?"primary":"outline"} disabled={solved} onClick={()=>{setSolved(true);void perform(()=>api(path+"/solved","PUT",{solved:c.status!=="solved"})).finally(()=>setSolved(false))}}><Check/>{c.status==="solved"?"Solved":"Mark as Solved"}</Button>
 </div>
 <div className="tabs row">{["Problem","Code","Mentor"].map(x=><Button key={x} aria-pressed={tab===x} variant={tab===x?"primary":"outline"} onClick={()=>{setTab(x);if(x==="Code")edit(true)}}>{x}</Button>)}</div>
 {error&&<p className="error" role="alert">{error}</p>}
 <div className="columns" data-tab={tab}>
 <section className="card task stack">
 <div className="row between desktop"><div className="row">{["Problem","Code"].map((x,i)=><Button key={x} variant={editor===!!i?"primary":"ghost"} onClick={()=>edit(!!i)}>{x}</Button>)}</div></div>
 <div className={editor?"statement desktopHidden":"statement"}>
 <span className="tag">{c.difficulty}</span>
 <h3>Problem statement</h3><p className="text">{c.problem}</p>
 <label>Private notes<textarea value={work.notes} maxLength={12000} rows={7} onChange={e=>change({...work,notes:e.target.value})} placeholder="Write down an assumption or a question…"/></label></div>
 <div className={editor?"codePane":"codePane desktopHidden"}>
 {(editor||tab==="Code")&&<Editor value={work.code} language={me.preferences.programming} onChange={code=>change(w=>({...w,code}))}/>}
 <p className="small">{me.preferences.programming} · Code is never run. Review My Logic and Find My Mistake include this draft.</p></div>
 <button className="small text-left" onClick={save}>{saveStatus||"Notes and drafts save privately."}</button>
 </section>
 <section className="card chat">
 <div className="row between"><h3 className="row"><Lightbulb/> Mentor</h3><span className="tag">{c.mode==="strict"?"Strict · Curated":"Generated · Reviewed"}</span></div>
 <p className="small">{p.attempts} attempts · {p.hints} hints · Stage {c.stage}/4</p>
 <div className="messages" aria-live="polite">
 {list.error?<Notice error={list.error} retry={list.refetch}/>:!list.data?<Loading/>:!list.data.length&&!busy?<div className="empty"><Lightbulb/><h3>Where are you stuck?</h3><p>{c.mode==="strict"?"Ask for an approved practice question. Strict mode won’t read or debug your code.":"Ask about a term, explain your reasoning, or start with the constraints."}</p></div>:null}
 {!!list.data?.length&&list.data.length===(older+1)*100&&<Button variant="outline" onClick={()=>expand(older+1)}>Load earlier</Button>}
 {list.data?.map(m=><div key={m.id} className={"bubble "+m.role}>
 <strong className="small">{m.role==="user"?actionLabel(m.kind):m.kind==="guiding"?"Guiding question":m.kind==="curated"?"Practice question":"Mentor"}</strong>
 {(m.role==="assistant"||m.kind!==m.content)&&<div className="text">{m.content}</div>}
 {m.role==="assistant"&&<div className="row flex-wrap">{["Helpful","Revealed Too Much"].map((name,i)=><Button key={name} variant={m.feedback?.[0]?.helpful===!i?"primary":"ghost"} className="tiny" onClick={()=>perform(()=>api("feedback","PUT",{message_id:m.id,helpful:!i,revealed:!!i}))}>{i?<Flag/>:<ThumbsUp/>}{name}</Button>)}</div>}</div>)}
 {input&&<div className="bubble user text">{input}</div>}
 {status&&<p role="status">{status}</p>}{partial&&<div className="bubble assistant text">{partial}</div>}
 {!busy&&failed&&<Button variant="outline" onClick={()=>send(failed.request,{...failed,retry:true})}>Retry last turn</Button>}
 <div ref={end}/></div>
 <div className="actions row flex-wrap">{Object.entries(actions).slice(0,-1).map(([key,label])=><Button key={key} className="compact" variant={key==="next"?"primary":"outline"} disabled={busy} onClick={()=>ask(key)}>{label}</Button>)}</div>
 <form className="row compose" onSubmit={e=>{e.preventDefault();ask("followup")}}>
 <textarea aria-label="Follow-up" rows={2} placeholder="Share your thinking…" maxLength={4000} value={work.draft} onChange={e=>change({...work,draft:e.target.value})} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();ask("followup")}}}/>
 {busy?<Button aria-label="Cancel turn" onClick={()=>perform(async()=>{const ctrl=controller.current;const rid=active.current;try{await api("mentor/cancel","POST",{conversation:c.id,request:rid})}finally{ctrl?.abort()}})}><Square/></Button>:<Button type="submit" aria-label="Send follow-up"><Send/></Button>}
 </form>
 </section></div></div></main>
}
