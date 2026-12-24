import {useEffect,useRef} from "react"
import {HardDrive} from "lucide-react"
import {strings} from "@/lib/i18n"
import type {Language} from "@/lib/storage"
import {Button} from "./ui/button"
export function NoticeModal({open,language,onLanguage,onAccept}:{open:boolean,language:Language,onLanguage:(l:Language)=>void,onAccept:()=>void}){
 const okRef=useRef<HTMLButtonElement>(null)
 useEffect(()=>{if(open)okRef.current?.focus()},[open])
 if(!open)return null
 const t=strings[language]
 return <div className="modalBackdrop" role="presentation">
  <div className="modalCard card stack" role="dialog" aria-modal="true" aria-labelledby="notice-title">
   <div className="row between">
    <div className="row"><div className="symbol"><HardDrive size={22}/></div><h2 id="notice-title">{t.noticeTitle}</h2></div>
    <select aria-label="Language" className="langMini" value={language} onChange={e=>onLanguage(e.target.value as Language)}>
     <option value="en">English</option>
     <option value="bn">বাংলা</option>
     <option value="hi">हिन्दी</option>
    </select>
   </div>
   <ul className="noticeList">{t.noticeBullets.map((line,i)=><li key={i}>{line}</li>)}</ul>
   <div className="row justify-end"><Button ref={okRef} onClick={onAccept}>{t.noticeOk}</Button></div>
  </div>
 </div>
}
