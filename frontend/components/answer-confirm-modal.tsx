import {useEffect,useRef} from "react"
import {AlertTriangle} from "lucide-react"
import {strings} from "@/lib/i18n"
import type {Language,Track} from "@/lib/storage"
import {Button} from "./ui/button"
export function AnswerConfirmModal({open,track="technical",language,onCancel,onConfirm}:{open:boolean,track?:Track,language:Language,onCancel:()=>void,onConfirm:()=>void}){
 const cancelRef=useRef<HTMLButtonElement>(null)
 useEffect(()=>{
  if(!open)return
  cancelRef.current?.focus()
  const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape")onCancel()}
  window.addEventListener("keydown",onKey)
  return ()=>window.removeEventListener("keydown",onKey)
 },[open,onCancel])
 if(!open)return null
 const t=strings[language]
 return <div className="modalBackdrop" role="presentation" onClick={onCancel}>
  <div className="modalCard card stack" role="dialog" aria-modal="true" aria-labelledby="answer-modal-title" onClick={e=>e.stopPropagation()}>
   <div className="row"><div className="symbol warnSymbol"><AlertTriangle size={22}/></div><h2 id="answer-modal-title">{t.answerTitle}</h2></div>
   <p>{t.answerBody(track)}</p>
   <div className="row justify-end">
    <Button ref={cancelRef} variant="outline" onClick={onCancel}>{t.answerCancel}</Button>
    <Button onClick={onConfirm}>{t.answerConfirm}</Button>
   </div>
  </div>
 </div>
}
