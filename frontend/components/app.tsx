"use client"
import {useCallback,useEffect,useRef,useState} from "react"
import {Moon,Route,Sun,Trash2} from "lucide-react"
import {fetchConfig,type CatalogItem} from "@/lib/api"
import {strings} from "@/lib/i18n"
import {
 acceptNotice,
 isNoticeAccepted,
 loadLanguage,
 loadSubject,
 loadTrack,
 saveLanguage,
 saveSubject,
 saveTrack,
 type Language,
 type Track,
} from "@/lib/storage"
import {NoticeModal} from "./notice-modal"
import {Button} from "./ui/button"
import {Workspace} from "./workspace"
const fallbackCatalog:Record<string,CatalogItem>={
 lanterns:{title:"Lantern walk",problem:"Each night a lantern is either lit (1) or dark (0). Given the nights in order, report the length of the longest uninterrupted stretch of lit nights. If all are dark, report zero. There are 1 to 10,000 nights.",difficulty:"Easy",track:"technical",subject:"Python"},
 tickets:{title:"Museum tickets",problem:"Each visitor hands in a ticket with a positive whole number. Return the position of the earliest ticket whose number occurs only once in the entire line. Positions start at zero. Return -1 if none qualifies. There are 1 to 10,000 tickets.",difficulty:"Medium",track:"technical",subject:"Python"},
 ramp:{title:"Inclined ramp",problem:"A 4.0 kg block starts from rest and slides down a frictionless ramp tilted at 30 degrees above the horizontal. Use g = 9.8 m/s^2. Find the block's speed after it has traveled 5.0 m along the ramp.",difficulty:"Medium",track:"non_technical",subject:"Physics"},
 quadratic:{title:"Quadratic roots",problem:"For the equation 2x^2 - 7x + 3 = 0, find the real values of x and verify which root is smaller.",difficulty:"Easy",track:"non_technical",subject:"Mathematics"},
 reagent:{title:"Limiting reagent",problem:"5.0 g of H2 gas reacts with 32.0 g of O2 gas to form liquid water. Identify the limiting reagent and calculate the theoretical mass of water produced (H = 1 g/mol, O = 16 g/mol).",difficulty:"Medium",track:"non_technical",subject:"Chemistry"},
}
function ThemeToggle(){
 const [dark,setDark]=useState(false)
 useEffect(()=>setDark(document.documentElement.classList.contains("dark")),[])
 return <Button variant="ghost" className="icon" aria-label="Toggle theme" onClick={()=>{
  const next=!dark
  document.documentElement.classList.toggle("dark",next)
  try{localStorage.setItem("theme",next?"dark":"light")}catch{/* ignore */}
  setDark(next)
 }}>{dark?<Sun/>:<Moon/>}</Button>
}
export function App(){
 const [language,setLanguage]=useState<Language>("en")
 const [track,setTrack]=useState<Track>("technical")
 const [subject,setSubject]=useState<string>("Python")
 const [noticeOpen,setNoticeOpen]=useState(false)
 const [catalog,setCatalog]=useState<Record<string,CatalogItem>>(fallbackCatalog)
 const [aiEnabled,setAiEnabled]=useState<boolean|null>(null)
 const [offline,setOffline]=useState(false)
 const resetRef=useRef<()=>void>(()=>{})
 useEffect(()=>{
  const loadedTrack=loadTrack()
  setLanguage(loadLanguage())
  setTrack(loadedTrack)
  setSubject(loadSubject(loadedTrack))
  if(!isNoticeAccepted())setNoticeOpen(true)
  fetchConfig()
   .then(cfg=>{setAiEnabled(cfg.aiEnabled);if(cfg.catalog&&Object.keys(cfg.catalog).length)setCatalog(cfg.catalog);setOffline(false)})
   .catch(()=>setOffline(true))
 },[])
 const handleLanguage=(next:Language)=>{setLanguage(next);saveLanguage(next)}
 const handleTrack=(next:Track)=>{
  setTrack(next)
  saveTrack(next)
  const nextSubject=loadSubject(next)
  setSubject(nextSubject)
  saveSubject(nextSubject)
 }
 const handleSubject=(next:string)=>{setSubject(next);saveSubject(next)}
 const handleAcceptNotice=()=>{acceptNotice();setNoticeOpen(false)}
 const onResetReady=useCallback((fn:()=>void)=>{resetRef.current=fn},[])
 const t=strings[language]
 return <>
  <header>
   <nav className="wrap row between">
    <div className="row">
     <span className="brand"><span><Route strokeWidth={2.6} size={21}/></span>Think<b>Mentor</b></span>
     <span className="tag desktop">{t.appSubtitle}</span>
    </div>
    <div className="row navlinks">
     <select aria-label="Explanation language" className="langMini" value={language} onChange={e=>handleLanguage(e.target.value as Language)}>
      <option value="en">English</option>
      <option value="bn">বাংলা</option>
      <option value="hi">हिन्दी</option>
     </select>
     <Button variant="outline" className="compact desktop" onClick={()=>resetRef.current()}><Trash2 size={15}/>{t.resetButton}</Button>
     <ThemeToggle/>
    </div>
   </nav>
  </header>
  <Workspace
   language={language}
   track={track}
   subject={subject}
   onTrackChange={handleTrack}
   onSubjectChange={handleSubject}
   catalog={catalog}
   aiEnabled={aiEnabled}
   offline={offline}
   onResetReady={onResetReady}
  />
  <NoticeModal open={noticeOpen} language={language} onLanguage={handleLanguage} onAccept={handleAcceptNotice}/>
 </>
}
