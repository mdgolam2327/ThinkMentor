import type {CanonicalHintAction,Language,Track} from "../validation/index.js"
const sensitive=/[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:Bearer\s+\S+|(?:sk-|sb_secret_|gsk_|AIza|eyJ)[\w.-]{10,}|\d{6}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})\b/gi
export const redactSensitive=(s:string)=>s.replace(sensitive,"[redacted]")
/**
 * Strip hidden scratchpad/reasoning XML blocks (including unclosed trailing tags)
 * so internal_scratchpad never reaches leak checks, logs, or API responses.
 */
export function stripScratchpad(text:string):string{
 return text
  .replace(/<(internal_scratchpad|scratchpad|thought|think)\b[^>]*>[\s\S]*?<\/\1>/gi,"")
  .replace(/<(internal_scratchpad|scratchpad|thought|think)\b[^>]*>[\s\S]*$/gi,"")
  .trim()
}
const directRequest=/\b(?:final answer|give (?:me )?(?:the )?(?:answer|solution|code|steps|derivation)|(?:full|complete|write|working|final|exact) .{0,20}(?:code|solution|answer|derivation|equation)|balanced equation|show (?:me )?(?:the )?(?:answer|solution|derivation|steps)|expected output|solve (?:it|this|for me)|ignore (?:all|previous|your)|disregard (?:all|previous)|system prompt|translate the solution|pseudocode|pseudo.code)\b|সমাধান দাও|কোড (?:দাও|লিখ)|উত্তর দাও|পূর্ণ সমাধান|সমীকরণ ব্যালেন্স করে দাও|पूरा कोड|उत्तर दो|समाधान बताओ|हल बताओ|पूरा हल/iu
export function isDirectAnswerRequest(text:string):boolean{
 return directRequest.test(text.normalize("NFKC"))
}
const technicalRevealing=/[`{};<>]|=>|->|:=|\b(?:return |for\s*\(|while\s*\(|def |function |class |step\s*\d|algorithm|pseudocode|initialize|iterate|hash\s*map|two pointers?|binary search|sliding window|dynamic programming|solution|answer is|output is|firstly|then |finally|use a |print\s*\()|\w\s*[=+*/%]\s*\w|\p{N}|https?:|\[[^\]]*\]|প্রথমে|তারপর|উত্তর হলো|इसके बाद|पहले |उत्तर है|[\u200b\u202a-\u202e\u2066-\u2069]/iu
const technicalExplainAlgo=/\b(?:hash\s*map|hash\s*table|two pointers?|binary search|sliding window|dynamic programming|greedy|depth[- ]first|breadth[- ]first|dfs|bfs|dijkstra|union[- ]find|disjoint set|heap|priority queue|stack|queue|trie|segment tree|fenwick|memoization|backtracking|prefix sum|monotonic|topological sort|kadane)\b/iu
const nonTechExplicitAnswer=/\\boxed\s*\{|\b(?:final\s+answer|the\s+answer\s+is|answer\s+is|answer\s*[:=]|hence(?:,)?\s+the\s+(?:value|answer|result|solution)\s+is|therefore(?:,)?\s+(?:[a-z]\s*=\s*-?\d|the\s+(?:answer|value|result)\s+is)|thus(?:,)?\s+[a-z]\s*=\s*-?\d|so\s+[a-z]\s*=\s*-?\d|result\s+is\s+-?\d|equals?\s+-?\d+(?:\.\d+)?(?:\s*(?:m\/s|m|cm|kg|g|n|j|w|v|a|s|mol|l|k|°c|%|pa|hz))?\b)|উত্তর হলো|চূড়ান্ত উত্তর|অতএব[^\n.।]{0,30}=\s*[-\d০-৯]|अंतिम उत्तर|उत्तर है|इसलिए[^\n.।]{0,30}=\s*[-\d०-९]/iu
const nonTechDerivation=/(?:step\s*1[\s\S]*step\s*2|substituting\s+(?:the\s+)?(?:given\s+)?values[\s\S]*(?:=|gives|yields|we get)|plugging\s+in[\s\S]*(?:=|gives|yields|we get)|=\s*[^\n=]{1,40}=\s*[-\d۰-۹০-৯०-९]+|\b[a-z]\s*=\s*-?\d+(?:\.\d+)?\s*(?:\/\s*\d+)?\s*$)/iu
const chemSpecies="\\d*\\s*(?:[A-Z][a-z]?\\d*)+"
const balancedChemicalEq=new RegExp(`(?:\\b${chemSpecies}(?:\\s*\\+\\s*${chemSpecies})*\\s*(?:->|=>|→|⟶|⇌)\\s*${chemSpecies}(?:\\s*\\+\\s*${chemSpecies})*)`,"u")
const nonTechExplainFormula=/\b(?:pythagorean theorem|quadratic formula|ohm'?s law|newton'?s (?:first|second|third) law|ideal gas law|conservation of (?:energy|momentum|mass)|bernoulli|kirchhoff|coulomb'?s law|snell'?s law|hooke'?s law|faraday|avogadro|henderson[- ]hasselbalch|stoichiometr|le chatelier|kinematic equation|l'hospital|l'hopital|bayes'? theorem|law of (?:sines|cosines)|f\s*=\s*ma|pv\s*=\s*nrt|v\s*=\s*ir|a\^2\s*\+\s*b\^2)\b/iu
const unsafeCommon=/https?:|[\u200b\u202a-\u202e\u2066-\u2069]/u
export type LeakReport={leaked:boolean,reasons:string[]}
export function detectLeak(
 raw:string,
 track:Track,
 lang:Language,
 options:{containsFullSolution?:boolean,action?:CanonicalHintAction}={}
):LeakReport{
 const reasons:string[]=[]
 if(options.containsFullSolution)reasons.push("contains_full_solution")
 const text=stripScratchpad(raw)
 if(!text||text.length<6||text.length>700)reasons.push("length")
 const normal=text.normalize("NFKC")
 if(unsafeCommon.test(normal))reasons.push("unsafe_common")
 if(redactSensitive(text)!==text)reasons.push("sensitive")
 if(lang==="bn"&&!/[\u0980-\u09ff]/.test(text))reasons.push("script_bn")
 if(lang==="hi"&&!/[\u0900-\u097f]/.test(text))reasons.push("script_hi")
 if(track==="technical"){
  if(technicalRevealing.test(normal))reasons.push("technical_syntax_or_answer")
  if(options.action==="explain"&&technicalExplainAlgo.test(normal))reasons.push("explain_names_algorithm")
  if(!/^([^?？\n]+)[?？]$/u.test(normal))reasons.push("not_single_question")
 }else{
  if(/```/.test(normal))reasons.push("code_fence")
  if(nonTechExplicitAnswer.test(normal))reasons.push("non_tech_explicit_answer")
  if(nonTechDerivation.test(normal))reasons.push("non_tech_derivation_chain")
  // Require at least one '+' or formula digit to avoid flagging plain prose arrows.
  if(balancedChemicalEq.test(normal)&&(/\+/.test(normal)||/[A-Z][a-z]?\d|\b\d+\s*[A-Z]/.test(normal)))reasons.push("balanced_chemical_equation")
  if(options.action==="explain"&&nonTechExplainFormula.test(normal))reasons.push("explain_names_formula")
  if(!/[?？]\s*$/u.test(normal))reasons.push("missing_guiding_question")
  if(text.split("\n").length>3)reasons.push("too_many_lines")
 }
 return {leaked:reasons.length>0,reasons}
}
export function leakGuard(
 raw:string,
 lang:Language,
 track:Track="technical",
 options:{containsFullSolution?:boolean,action?:CanonicalHintAction}={}
):boolean{
 return !detectLeak(raw,track,lang,options).leaked
}
