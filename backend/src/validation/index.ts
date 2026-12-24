import {z} from "zod"
export const track=z.enum(["technical","non_technical"])
export const language=z.enum(["en","bn","hi"])
export const TECHNICAL_SUBJECTS=["Python","Java","C++","JavaScript","Auto"] as const
export const NON_TECHNICAL_SUBJECTS=["Mathematics","Physics","Chemistry","General","Auto"] as const
export const legacyProgramming=z.enum(["Python","C++","Java","JavaScript","Go"])
const knownSubjects=new Set<string>([...TECHNICAL_SUBJECTS,...NON_TECHNICAL_SUBJECTS,"Go"])
export const subject=z.string().trim().min(1).max(40)
export const historyItem=z.strictObject({role:z.enum(["user","assistant"]),content:z.string().max(12000)})
export const hintAction=z.enum(["explain","hint","check_approach","edge_cases","simplify","followup","next","review","mistake","constraints"])
export const answerAction=z.enum(["solution","explain_solution","followup"])
export type CanonicalHintAction="explain"|"hint"|"check_approach"|"edge_cases"|"simplify"|"followup"
export function normalizeHintAction(action:z.infer<typeof hintAction>):CanonicalHintAction{
 if(action==="next")return "hint"
 if(action==="review"||action==="mistake")return "check_approach"
 if(action==="constraints")return "explain"
 return action
}
function normalizeInput(raw:unknown){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return raw
 const obj={...(raw as Record<string,unknown>)}
 // Legacy compatibility: callers might send programming without subject, or a subject inside language.
 const rawLang=typeof obj.language==="string"?obj.language.trim():""
 if(rawLang&&!["en","bn","hi"].includes(rawLang)&&knownSubjects.has(rawLang)){
  if(!obj.subject)obj.subject=rawLang
  obj.language="en"
 }
 if(!obj.subject&&typeof obj.programming==="string"&&obj.programming.trim()){
  obj.subject=obj.programming.trim()
 }
 if(!obj.track){
  const s=typeof obj.subject==="string"?obj.subject:""
  obj.track=["Mathematics","Physics","Chemistry","General"].includes(s)?"non_technical":"technical"
 }
 if(!obj.subject){
  obj.subject=obj.track==="non_technical"?"Mathematics":"Python"
 }
 return obj
}
export const hintRequest=z.preprocess(normalizeInput,z.strictObject({
 problem:z.string().trim().min(1).max(6000),
 track:track.default("technical"),
 subject:subject.default("Python"),
 language:language.default("en"),
 programming:legacyProgramming.optional(),
 action:hintAction.default("hint"),
 message:z.string().trim().max(12000).default(""),
 history:z.array(historyItem).max(40).default([]),
 hintsGiven:z.number().int().min(0).max(100000).default(0),
})).refine(v=>!["followup","check_approach","review","mistake"].includes(v.action)||v.message.length>0,{message:"Write a question or attempt first."})
export const answerRequest=z.preprocess(normalizeInput,z.strictObject({
 problem:z.string().trim().min(1).max(6000),
 track:track.default("technical"),
 subject:subject.default("Python"),
 language:language.default("en"),
 programming:legacyProgramming.optional(),
 action:answerAction.default("solution"),
 message:z.string().trim().max(12000).default(""),
 history:z.array(historyItem).max(40).default([]),
 hintsGiven:z.number().int().min(0).max(100000).default(0),
 confirmed:z.boolean().default(true),
})).refine(v=>v.confirmed===true,{message:"Confirm Answer Mode before revealing solutions."}).refine(v=>v.action!=="followup"||v.message.length>0,{message:"Write a follow-up question first."})
export type Track=z.infer<typeof track>
export type Language=z.infer<typeof language>
export type HistoryItem=z.infer<typeof historyItem>
export type HintRequest=z.infer<typeof hintRequest>
export type AnswerRequest=z.infer<typeof answerRequest>
