import {z} from "zod"
export type Track="technical"|"non_technical"
export type Language="en"|"bn"|"hi"
export type Difficulty="Unknown"|"Easy"|"Medium"|"Hard"
export type PinnedProblem={title:string,problem:string,difficulty:Difficulty}
export type ChatMessage={id:string,role:"user"|"assistant",content:string,kind?:string,createdAt:string}
export const TECHNICAL_SUBJECTS=["Python","Java","C++","JavaScript","Auto"] as const
export const NON_TECHNICAL_SUBJECTS=["Mathematics","Physics","Chemistry","General","Auto"] as const
export const SUBJECTS_BY_TRACK:Record<Track,readonly string[]>={
 technical:TECHNICAL_SUBJECTS,
 non_technical:NON_TECHNICAL_SUBJECTS,
}
export const defaultSubject=(track:Track):string=>track==="non_technical"?"Mathematics":"Python"
export const STORAGE_KEYS={
 problem:"dsa_mentor_problem",
 track:"dsa_mentor_track",
 subject:"dsa_mentor_subject",
 language:"dsa_mentor_language",
 legacyProgramming:"dsa_mentor_programming",
 hintsGiven:"dsa_mentor_hints_given",
 hintMessages:"dsa_mentor_hint_messages",
 answerMessages:"dsa_mentor_answer_messages",
 code:"dsa_mentor_code",
 notes:"dsa_mentor_notes",
 noticeAccepted:"dsa_mentor_notice_accepted",
} as const
const trackSchema=z.enum(["technical","non_technical"])
const langSchema=z.enum(["en","bn","hi"])
const problemSchema=z.object({
 title:z.string().max(80),
 problem:z.string().max(6000),
 difficulty:z.enum(["Unknown","Easy","Medium","Hard"]).catch("Unknown"),
})
const messagesSchema=z.array(z.object({
 id:z.string().min(1).max(80),
 role:z.enum(["user","assistant"]),
 content:z.string().max(16000),
 kind:z.string().max(40).optional(),
 createdAt:z.string().max(60),
})).max(100)
const safeStore=():Storage|null=>{
 try{return typeof window!=="undefined"&&window.localStorage?window.localStorage:null}catch{return null}
}
export function readRaw(key:string):string|null{
 try{return safeStore()?.getItem(key)??null}catch{return null}
}
export function writeRaw(key:string,value:string):void{
 try{safeStore()?.setItem(key,value)}catch{/* ignore quota or blocked storage */}
}
export function removeRaw(key:string):void{
 try{safeStore()?.removeItem(key)}catch{/* ignore blocked storage */}
}
function readParsed<T>(key:string,schema:z.ZodType<T>,fallback:T):T{
 const raw=readRaw(key)
 if(!raw)return fallback
 try{
  const parsed=schema.safeParse(JSON.parse(raw))
  return parsed.success?parsed.data:fallback
 }catch{
  return fallback
 }
}
export const loadTrack=():Track=>{
 const raw=readRaw(STORAGE_KEYS.track)
 const parsed=trackSchema.safeParse(raw)
 return parsed.success?parsed.data:"technical"
}
export const saveTrack=(track:Track)=>writeRaw(STORAGE_KEYS.track,track)
export const loadSubject=(track:Track):string=>{
 const allowed=SUBJECTS_BY_TRACK[track]
 const raw=readRaw(STORAGE_KEYS.subject)
 if(raw&&allowed.includes(raw))return raw
 if(track==="technical"){
  const legacy=readRaw(STORAGE_KEYS.legacyProgramming)
  if(legacy&&allowed.includes(legacy))return legacy
 }
 return defaultSubject(track)
}
export const saveSubject=(subject:string)=>writeRaw(STORAGE_KEYS.subject,subject)
export const loadLanguage=():Language=>{
 const raw=readRaw(STORAGE_KEYS.language)
 const parsed=langSchema.safeParse(raw)
 return parsed.success?parsed.data:"en"
}
export const saveLanguage=(lang:Language)=>writeRaw(STORAGE_KEYS.language,lang)
export const loadPinnedProblem=():PinnedProblem|null=>readParsed<PinnedProblem|null>(STORAGE_KEYS.problem,problemSchema,null)
export const savePinnedProblem=(p:PinnedProblem|null)=>{
 if(!p||(!p.title.trim()&&!p.problem.trim()))removeRaw(STORAGE_KEYS.problem)
 else writeRaw(STORAGE_KEYS.problem,JSON.stringify(p))
}
export const loadHintsGiven=():number=>{
 const raw=readRaw(STORAGE_KEYS.hintsGiven)
 if(!raw)return 0
 const n=Number(raw)
 return Number.isInteger(n)&&n>=0&&n<=100000?n:0
}
export const saveHintsGiven=(n:number)=>writeRaw(STORAGE_KEYS.hintsGiven,String(Math.max(0,Math.floor(Number.isFinite(n)?n:0))))
export const loadHintMessages=():ChatMessage[]=>readParsed(STORAGE_KEYS.hintMessages,messagesSchema,[])
export const saveHintMessages=(msgs:ChatMessage[])=>writeRaw(STORAGE_KEYS.hintMessages,JSON.stringify(msgs.slice(-100)))
export const loadAnswerMessages=():ChatMessage[]=>readParsed(STORAGE_KEYS.answerMessages,messagesSchema,[])
export const saveAnswerMessages=(msgs:ChatMessage[])=>writeRaw(STORAGE_KEYS.answerMessages,JSON.stringify(msgs.slice(-100)))
export const loadCode=():string=>readRaw(STORAGE_KEYS.code)??""
export const saveCode=(code:string)=>writeRaw(STORAGE_KEYS.code,code.slice(0,12000))
export const loadNotes=():string=>readRaw(STORAGE_KEYS.notes)??""
export const saveNotes=(notes:string)=>writeRaw(STORAGE_KEYS.notes,notes.slice(0,12000))
export const isNoticeAccepted=():boolean=>readRaw(STORAGE_KEYS.noticeAccepted)==="true"
export const acceptNotice=():void=>writeRaw(STORAGE_KEYS.noticeAccepted,"true")
export function clearLocalStudyData():void{
 removeRaw(STORAGE_KEYS.problem)
 removeRaw(STORAGE_KEYS.hintsGiven)
 removeRaw(STORAGE_KEYS.hintMessages)
 removeRaw(STORAGE_KEYS.answerMessages)
 removeRaw(STORAGE_KEYS.code)
 removeRaw(STORAGE_KEYS.notes)
}
