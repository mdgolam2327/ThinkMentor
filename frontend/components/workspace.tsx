import dynamic from "next/dynamic"
import {useCallback,useEffect,useRef,useState} from "react"
import {BookOpen,CheckCircle2,Code2,FlaskConical,Lightbulb,Send,Sparkles,Square,Trash2} from "lucide-react"
import {requestAnswer,requestHint,type CatalogItem,type HintAction} from "@/lib/api"
import {detectTypedHintAction} from "@/lib/intent"
import {strings} from "@/lib/i18n"
import {
 SUBJECTS_BY_TRACK,
 clearLocalStudyData,
 loadAnswerMessages,
 loadCode,
 loadHintMessages,
 loadHintsGiven,
 loadNotes,
 loadPinnedProblem,
 saveAnswerMessages,
 saveCode,
 saveHintMessages,
 saveHintsGiven,
 saveNotes,
 savePinnedProblem,
 type ChatMessage,
 type Difficulty,
 type Language,
 type PinnedProblem,
 type Track,
} from "@/lib/storage"
import {AnswerConfirmModal} from "./answer-confirm-modal"
import {MessageText} from "./message-text"
import {Button} from "./ui/button"
import {Input} from "./ui/input"
const Editor=dynamic(()=>import("./editor"),{ssr:false})
type Mode="hint"|"answer"
const newMsg=(role:"user"|"assistant",content:string,kind?:string):ChatMessage=>({
 id:typeof crypto!=="undefined"&&crypto.randomUUID?crypto.randomUUID():String(Date.now())+"-"+Math.random().toString(36).slice(2),
 role,content,kind,createdAt:new Date().toISOString(),
})
const blankProblem:PinnedProblem={title:"",problem:"",difficulty:"Unknown"}
export function Workspace({
 language,track,subject,onTrackChange,onSubjectChange,catalog,aiEnabled,offline,onResetReady,
}:{
 language:Language
 track:Track
 subject:string
 onTrackChange:(t:Track)=>void
 onSubjectChange:(s:string)=>void
 catalog:Record<string,CatalogItem>
 aiEnabled:boolean|null
 offline:boolean
 onResetReady:(fn:()=>void)=>void
}){
 const t=strings[language]
 const [hydrated,setHydrated]=useState(false)
 const [pinned,setPinned]=useState<PinnedProblem>(blankProblem)
 const [notes,setNotes]=useState("")
 const [code,setCode]=useState("")
 const [hintsGiven,setHintsGiven]=useState(0)
 const [hintMessages,setHintMessages]=useState<ChatMessage[]>([])
 const [answerMessages,setAnswerMessages]=useState<ChatMessage[]>([])
 const [mode,setMode]=useState<Mode>("hint")
 const [answerConfirmed,setAnswerConfirmed]=useState(false)
 const [showAnswerModal,setShowAnswerModal]=useState(false)
 const [tab,setTab]=useState<"Problem"|"Code"|"Mentor">("Problem")
 const [showEditor,setShowEditor]=useState(false)
 const [draft,setDraft]=useState("")
 const [selectedAction,setSelectedAction]=useState<Exclude<HintAction,"followup">>("hint")
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState("")
 const ctrlRef=useRef<AbortController|null>(null)
 const endRef=useRef<HTMLDivElement>(null)
 useEffect(()=>{
  setPinned(loadPinnedProblem()??blankProblem)
  setNotes(loadNotes())
  setCode(loadCode())
  setHintsGiven(loadHintsGiven())
  setHintMessages(loadHintMessages())
  setAnswerMessages(loadAnswerMessages())
  setHydrated(true)
 },[])
 useEffect(()=>{if(hydrated)savePinnedProblem(pinned)},[hydrated,pinned])
 useEffect(()=>{if(hydrated)saveNotes(notes)},[hydrated,notes])
 useEffect(()=>{if(hydrated)saveCode(code)},[hydrated,code])
 useEffect(()=>{if(hydrated)saveHintsGiven(hintsGiven)},[hydrated,hintsGiven])
 useEffect(()=>{if(hydrated)saveHintMessages(hintMessages)},[hydrated,hintMessages])
 useEffect(()=>{if(hydrated)saveAnswerMessages(answerMessages)},[hydrated,answerMessages])
 useEffect(()=>{endRef.current?.scrollIntoView({block:"nearest"})},[hintMessages,answerMessages,mode,busy])
 useEffect(()=>{if(track==="non_technical"&&showEditor){setShowEditor(false);if(tab==="Code")setTab("Problem")}},[track,showEditor,tab])
 const resetAll=useCallback(()=>{
  if(typeof window!=="undefined"&&!window.confirm(t.resetConfirm))return
  ctrlRef.current?.abort()
  ctrlRef.current=null
  clearLocalStudyData()
  setPinned(blankProblem)
  setNotes("")
  setCode("")
  setHintsGiven(0)
  setHintMessages([])
  setAnswerMessages([])
  setDraft("")
  setSelectedAction("hint")
  setError("")
  setBusy(false)
  setAnswerConfirmed(false)
  setMode("hint")
 },[t.resetConfirm])
 useEffect(()=>{onResetReady(resetAll)},[onResetReady,resetAll])
 function switchMode(next:Mode){
  setError("")
  if(next==="answer"&&!answerConfirmed){setShowAnswerModal(true);return}
  setMode(next)
 }
 function confirmAnswerMode(){
  setAnswerConfirmed(true)
  setShowAnswerModal(false)
  setMode("answer")
 }
 function selectStarter(item:CatalogItem){
  setError("")
  if(item.track!==track)onTrackChange(item.track)
  onSubjectChange(item.subject)
  setPinned({title:item.title,problem:item.problem,difficulty:item.difficulty})
 }
 const actionLabel=(action:string)=>{
  if(action==="explain")return t.explainOnly
  if(action==="hint")return t.nextHint
  if(action==="check_approach")return t.checkApproach
  if(action==="edge_cases")return t.edgeCases(track)
  if(action==="simplify")return t.simplify
  if(action==="solution")return t.showSolution
  if(action==="explain_solution")return t.explainSolution
  return ""
 }
 const assistantLabel=(kind?:string)=>{
  if(kind==="explain")return t.labelExplain
  if(kind==="simplify")return t.labelSimplified
  if(kind==="check_approach")return t.labelApproach
  if(kind==="edge_cases")return t.edgeCases(track)
  if(kind==="redirect")return t.labelRedirected
  if(kind==="guiding")return t.labelGuiding
  if(kind==="answer")return t.labelSolution
  return t.labelHint
 }
 const isRawActionToken=(text:string)=>["explain","hint","check_approach","edge_cases","simplify","followup","solution","explain_solution","next","review","mistake","constraints"].includes(text.trim())
 const effectiveTypedAction:Exclude<HintAction,"followup">=detectTypedHintAction(draft)??selectedAction
 async function sendHint(action:HintAction){
  if(ctrlRef.current)return
  setError("")
  const prob=pinned.problem.trim()
  if(!prob){setError(t.problemMissing);setTab("Problem");return}
  const resolvedAction=action==="followup"?(detectTypedHintAction(draft)??selectedAction):action
  setSelectedAction(resolvedAction)
  const includeWork=resolvedAction==="check_approach"
  const extra=track==="technical"?code.trim():notes.trim()
  const message=[draft.trim(),includeWork?extra:""].filter(Boolean).join("\n\n")
  if(includeWork&&!message){setError(t.needAttempt(track));return}
  if(action==="followup"&&!draft.trim()&&!includeWork){setError(t.needFollowup);return}
  const userText=message||actionLabel(resolvedAction)
  const userMsg=newMsg("user",userText,message?"typed":resolvedAction)
  const history=hintMessages.slice(-20).map(m=>({role:m.role,content:m.content}))
  setHintMessages(prev=>[...prev,userMsg])
  setDraft("")
  setTab("Mentor")
  const ctrl=new AbortController()
  ctrlRef.current=ctrl
  setBusy(true)
  try{
   const res=await requestHint({problem:prob,track,subject,language,action:resolvedAction,message,history,hintsGiven},ctrl.signal)
   setHintsGiven(res.hintsGiven)
   const displayKind=res.kind==="approved"?res.action_used:res.kind
   setHintMessages(prev=>[...prev,newMsg("assistant",res.reply,displayKind)])
  }catch(e){
   if(!ctrl.signal.aborted){
    setError((e as Error).message)
    setDraft(draft)
   }
  }finally{
   if(ctrlRef.current===ctrl){ctrlRef.current=null;setBusy(false)}
  }
 }
 async function sendAnswer(action:"solution"|"explain_solution"|"followup"){
  if(ctrlRef.current)return
  setError("")
  if(!answerConfirmed){setShowAnswerModal(true);return}
  const prob=pinned.problem.trim()
  if(!prob){setError(t.problemMissing);setTab("Problem");return}
  const message=draft.trim()
  if(action==="followup"&&!message){setError(t.needFollowup);return}
  const userText=message||actionLabel(action)
  const userMsg=newMsg("user",userText,message?"typed":action)
  const history=answerMessages.slice(-16).map(m=>({role:m.role,content:m.content}))
  setAnswerMessages(prev=>[...prev,userMsg])
  setDraft("")
  setTab("Mentor")
  const ctrl=new AbortController()
  ctrlRef.current=ctrl
  setBusy(true)
  try{
   const res=await requestAnswer({problem:prob,track,subject,language,action,message,history,hintsGiven,confirmed:true},ctrl.signal)
   setAnswerMessages(prev=>[...prev,newMsg("assistant",res.reply,"answer")])
  }catch(e){
   if(!ctrl.signal.aborted){
    setError((e as Error).message)
    setDraft(draft)
   }
  }finally{
   if(ctrlRef.current===ctrl){ctrlRef.current=null;setBusy(false)}
  }
 }
 const activeMessages=mode==="hint"?hintMessages:answerMessages
 const trackStarters=Object.entries(catalog).filter(([,item])=>item.track===track)
 const subjects=SUBJECTS_BY_TRACK[track]
 return <main className="study wrap">
  {offline&&<p className="error" role="status">{t.offlineBanner}</p>}
  {!offline&&aiEnabled===false&&<p className="banner" role="status">{t.aiDisabled}</p>}
  <div className="tabs row">
   <Button aria-pressed={tab==="Problem"} variant={tab==="Problem"?"primary":"outline"} onClick={()=>setTab("Problem")}>Problem</Button>
   {track==="technical"&&<Button aria-pressed={tab==="Code"} variant={tab==="Code"?"primary":"outline"} onClick={()=>{setTab("Code");setShowEditor(true)}}>Code</Button>}
   <Button aria-pressed={tab==="Mentor"} variant={tab==="Mentor"?"primary":"outline"} onClick={()=>setTab("Mentor")}>Mentor</Button>
  </div>
  <div className="columns" data-tab={tab}>
   <section className="card task stack">
    <div className="row between flex-wrap">
     <div className="row trackSwitch" role="group" aria-label="Study track">
      <Button variant={track==="technical"?"primary":"outline"} className="compact" aria-pressed={track==="technical"} onClick={()=>onTrackChange("technical")}><Code2 size={15}/>{t.trackTechnical}</Button>
      <Button variant={track==="non_technical"?"primary":"outline"} className="compact" aria-pressed={track==="non_technical"} onClick={()=>onTrackChange("non_technical")}><FlaskConical size={15}/>{t.trackNonTechnical}</Button>
     </div>
     <span className="tag"><CheckCircle2 size={14}/>{t.localOnlyBadge}</span>
    </div>
    {track==="technical"&&<div className="row desktop">
     <Button variant={!showEditor?"primary":"ghost"} className="compact" onClick={()=>setShowEditor(false)}>Problem</Button>
     <Button variant={showEditor?"primary":"ghost"} className="compact" onClick={()=>setShowEditor(true)}>Code</Button>
    </div>}
    <div className={showEditor?"statement desktopHidden":"statement"}>
     {trackStarters.length>0&&<div className="row flex-wrap">
      {trackStarters.map(([key,item])=><Button key={key} variant="outline" className="compact" onClick={()=>selectStarter(item)}><BookOpen size={14}/>{item.title}</Button>)}
     </div>}
     <div className="grid sm:grid-cols-2 gap-3">
      <label>{t.subjectLabel(track)}<select aria-label={t.subjectLabel(track)} value={subjects.includes(subject)?subject:subjects[0]} onChange={e=>onSubjectChange(e.target.value)}>
       {subjects.map(s=><option key={s} value={s}>{s}</option>)}
      </select></label>
      <label>Difficulty<select value={pinned.difficulty} onChange={e=>setPinned({...pinned,difficulty:e.target.value as Difficulty})}>
       {(["Unknown","Easy","Medium","Hard"] as const).map(d=><option key={d} value={d}>{d}</option>)}
      </select></label>
     </div>
     <label>Title<Input maxLength={80} value={pinned.title} onChange={e=>setPinned({...pinned,title:e.target.value})} placeholder={t.titlePlaceholder(track)}/></label>
     <label>{t.problemLabel(track)}<textarea rows={7} maxLength={6000} value={pinned.problem} onChange={e=>setPinned({...pinned,problem:e.target.value})} placeholder={t.problemPlaceholder(track)}/></label>
     <label>{track==="technical"?"Local notes":"Working steps / scratchpad"}<textarea rows={5} maxLength={12000} value={notes} onChange={e=>setNotes(e.target.value)} placeholder={track==="technical"?"Write assumptions or observations (saved locally)…":"Write your equations, units, or working steps (saved locally)…"}/></label>
    </div>
    {track==="technical"&&<div className={showEditor?"codePane":"codePane desktopHidden"}>
     {(showEditor||tab==="Code")&&<Editor value={code} language={subject==="Auto"?"Python":subject} onChange={setCode}/>}
     <p className="small">{subject} · Code is never executed. Stored locally in this browser only.</p>
    </div>}
   </section>
   <section className="card chat">
    <div className="row between flex-wrap">
     <div className="row modeSwitch" role="tablist" aria-label="Mentor mode">
      <Button role="tab" aria-selected={mode==="hint"} variant={mode==="hint"?"primary":"outline"} className="compact" onClick={()=>switchMode("hint")}><Lightbulb size={15}/>{t.hintMode}</Button>
      <Button role="tab" aria-selected={mode==="answer"} variant={mode==="answer"?"primary":"outline"} className="compact" onClick={()=>switchMode("answer")}><Sparkles size={15}/>{t.answerMode}</Button>
     </div>
     <Button variant="ghost" className="compact" onClick={resetAll} aria-label={t.resetButton}><Trash2 size={15}/>{t.resetButton}</Button>
    </div>
    <p className="small">{mode==="hint"?t.hintsGiven(hintsGiven):`${t.answerMode} · ${subject}`}</p>
    {error&&<p className="error" role="alert">{error}</p>}
    <div className="messages" aria-live="polite">
     {!activeMessages.length&&!busy&&<div className="empty">
      {mode==="hint"?<Lightbulb size={28}/>:<Sparkles size={28}/>}
      <h3>{mode==="hint"?t.hintMode:t.answerMode}</h3>
      <p>{mode==="hint"?t.emptyHint(track):t.emptyAnswer(track)}</p>
     </div>}
     {activeMessages.map(m=>{
      const displayContent=m.role==="user"&&isRawActionToken(m.content)?actionLabel(m.content):m.content
      const rawChipLabel=m.role==="user"&&m.kind&&m.kind!=="typed"&&!isRawActionToken(m.content)?actionLabel(m.kind):""
      const chipLabel=rawChipLabel===displayContent?"":rawChipLabel
      const header=m.role==="assistant"?assistantLabel(m.kind):chipLabel
      return <div key={m.id} className={"bubble "+m.role}>
       {header&&<strong className="small">{header}</strong>}
       <MessageText content={displayContent}/>
       {m.kind==="redirect"&&<div className="redirectRow"><Button variant="outline" className="compact" onClick={()=>switchMode("answer")}><Sparkles size={14}/>{t.openAnswerCta}</Button></div>}
      </div>
     })}
     {busy&&<p className="small" role="status">Thinking…</p>}
     <div ref={endRef}/>
    </div>
    {mode==="hint"?<>
     <div className="actions row flex-wrap">
      {(["explain","hint","check_approach","edge_cases","simplify"] as const).map(act=><Button key={act} className="compact" variant={effectiveTypedAction===act?"primary":"outline"} aria-pressed={effectiveTypedAction===act} disabled={busy} onClick={()=>{setSelectedAction(act);void sendHint(act)}}>{actionLabel(act)}</Button>)}
     </div>
     <p className="small" aria-live="polite">{t.sendingAs}: <strong>{actionLabel(effectiveTypedAction)}</strong></p>
    </>:<div className="actions row flex-wrap">
     <Button className="compact" variant="primary" disabled={busy} onClick={()=>void sendAnswer("solution")}>{t.showSolution}</Button>
     <Button className="compact" variant="outline" disabled={busy} onClick={()=>void sendAnswer("explain_solution")}>{t.explainSolution}</Button>
    </div>}
    <form className="row compose" onSubmit={e=>{e.preventDefault();if(mode==="hint")void sendHint("followup");else void sendAnswer("followup")}}>
     <textarea aria-label="Follow-up" rows={2} maxLength={4000} value={draft} placeholder={mode==="hint"?t.placeholderHint(track):t.placeholderAnswer} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();if(mode==="hint")void sendHint("followup");else void sendAnswer("followup")}}}/>
     {busy?<Button aria-label="Cancel request" onClick={()=>ctrlRef.current?.abort()}><Square size={16}/></Button>:<Button type="submit" aria-label="Send message"><Send size={16}/></Button>}
    </form>
   </section>
  </div>
  <AnswerConfirmModal open={showAnswerModal} track={track} language={language} onCancel={()=>setShowAnswerModal(false)} onConfirm={confirmAnswerMode}/>
 </main>
}
