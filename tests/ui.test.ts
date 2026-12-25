import {test} from "node:test"
import assert from "node:assert/strict"
import {JSDOM} from "jsdom"
import {createElement,act} from "react"
import {
 STORAGE_KEYS,
 acceptNotice,
 clearLocalStudyData,
 isNoticeAccepted,
 loadAnswerMessages,
 loadHintMessages,
 loadHintsGiven,
 loadLanguage,
 loadPinnedProblem,
 loadSubject,
 loadTrack,
 saveAnswerMessages,
 saveHintMessages,
 saveHintsGiven,
 saveLanguage,
 savePinnedProblem,
 saveSubject,
 saveTrack,
} from "../frontend/lib/storage.js"
test("localStorage helpers persist track/subject safely, recover from corruption and isolate threads",()=>{
 const dom=new JSDOM('<div id="root"></div>',{url:"http://localhost:3000"})
 const win=dom.window
 for(const key of ["window","document","localStorage"] as const)Object.defineProperty(globalThis,key,{value:win[key],configurable:true})
 // Corrupted/malformed/legacy localStorage defaults safely.
 localStorage.setItem(STORAGE_KEYS.problem,"{not json")
 localStorage.setItem(STORAGE_KEYS.hintMessages,'[{"bad":true}]')
 localStorage.setItem(STORAGE_KEYS.answerMessages,"12345")
 localStorage.setItem(STORAGE_KEYS.hintsGiven,"-9")
 localStorage.setItem(STORAGE_KEYS.language,"xx")
 localStorage.setItem(STORAGE_KEYS.track,"unknown_track")
 localStorage.setItem(STORAGE_KEYS.legacyProgramming,"C++")
 assert.equal(loadPinnedProblem(),null)
 assert.deepEqual(loadHintMessages(),[])
 assert.deepEqual(loadAnswerMessages(),[])
 assert.equal(loadHintsGiven(),0)
 assert.equal(loadLanguage(),"en")
 assert.equal(loadTrack(),"technical")
 assert.equal(loadSubject("technical"),"C++")
 assert.equal(loadSubject("non_technical"),"Mathematics")
 assert.equal(isNoticeAccepted(),false)
 // Valid writes stay strictly separate.
 saveTrack("non_technical")
 saveSubject("Physics")
 saveLanguage("bn")
 acceptNotice()
 savePinnedProblem({title:"Inclined ramp",problem:"Find speed",difficulty:"Medium"})
 saveHintsGiven(4)
 saveHintMessages([{id:"h1",role:"assistant",content:"Hint one?",createdAt:"2026-12-24T00:00:00.000Z"}])
 saveAnswerMessages([{id:"a1",role:"assistant",content:"Full answer",createdAt:"2026-12-24T00:00:00.000Z"}])
 assert.equal(loadTrack(),"non_technical")
 assert.equal(loadSubject("non_technical"),"Physics")
 assert.equal(loadHintMessages()[0].content,"Hint one?")
 assert.equal(loadAnswerMessages()[0].content,"Full answer")
 assert.equal(loadHintsGiven(),4)
 assert.equal(isNoticeAccepted(),true)
 // Reset wipes study data while keeping notice flag, language, track & subject.
 clearLocalStudyData()
 assert.equal(loadPinnedProblem(),null)
 assert.equal(loadHintsGiven(),0)
 assert.deepEqual(loadHintMessages(),[])
 assert.deepEqual(loadAnswerMessages(),[])
 assert.equal(loadLanguage(),"bn")
 assert.equal(loadTrack(),"non_technical")
 assert.equal(loadSubject("non_technical"),"Physics")
 assert.equal(isNoticeAccepted(),true)
 win.close()
})
test("NoticeModal, track-aware AnswerConfirmModal, math formatting and offline editor",async t=>{
 const dom=new JSDOM('<div id="root"></div>',{url:"http://localhost:3000"})
 const win=dom.window
 for(const key of ["window","document","HTMLElement","localStorage","sessionStorage","navigator","MutationObserver"] as const)Object.defineProperty(globalThis,key,{value:win[key],configurable:true})
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})
 const {createRoot}=await import("react-dom/client")
 const {NoticeModal}=await import("../frontend/components/notice-modal.js")
 const {AnswerConfirmModal}=await import("../frontend/components/answer-confirm-modal.js")
 const {MessageText,formatMathText}=await import("../frontend/components/message-text.js")
 const {default:Editor}=await import("../frontend/components/editor.js")
 const root=createRoot(document.querySelector("#root")!)
 t.after(async()=>{await act(()=>root.unmount());win.close()})
 let accepted=false
 await act(()=>root.render(createElement(NoticeModal,{open:true,language:"en",onLanguage:()=>{},onAccept:()=>{accepted=true}})))
 assert.ok(document.querySelector('[role="dialog"]'))
 assert.match(document.body.textContent??"",/mathematics, physics, chemistry/i)
 assert.match(document.body.textContent??"",/no database/i)
 const okBtn=[...document.querySelectorAll("button")].find(b=>b.textContent==="OK")!
 assert.equal(document.activeElement,okBtn)
 await act(()=>{okBtn.click()})
 assert.equal(accepted,true)
 let confirmed=false,cancelled=false
 await act(()=>root.render(createElement(AnswerConfirmModal,{open:true,track:"non_technical",language:"en",onCancel:()=>{cancelled=true},onConfirm:()=>{confirmed=true}})))
 assert.match(document.body.textContent??"",/step-by-step derivation/i)
 await act(()=>{[...document.querySelectorAll("button")].find(b=>b.textContent==="Open Answer Mode")!.click()})
 assert.equal(confirmed,true);assert.equal(cancelled,false)
 // Math formatting converts simple LaTeX cleanly and MessageText escapes HTML.
 assert.equal(formatMathText("x = \\frac{1}{2}, \\sqrt{9} \\times \\theta \\Rightarrow \\boxed{7}"),"x = (1 / 2), √(9) × θ → [ 7 ]".replace("→","⇒"))
 await act(()=>root.render(createElement(MessageText,{content:"Explain <script>alert(1)</script> \\boxed{7}\n```cpp\nint x = 1;\n```"})))
 assert.equal(document.querySelector("script"),null)
 assert.match(document.body.textContent??"",/\[ 7 \]/)
 assert.equal(document.querySelector("pre code")?.textContent,"int x = 1;\n")
 let text=""
 await act(()=>root.render(createElement(Editor,{value:"initial",language:"Python",onChange:(s:string)=>{text=s}})))
 await act(()=>{document.querySelector("script")?.dispatchEvent(new win.Event("error"))})
 const area=document.querySelector("textarea")!
 assert.equal(area.value,"initial")
 await act(()=>{Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype,"value")!.set!.call(area,"draft");area.dispatchEvent(new win.Event("input",{bubbles:true}))})
 assert.equal(text,"draft")
 // Client intent detection matches backend rules for chip auto-selection.
 const {detectTypedHintAction}=await import("../frontend/lib/intent.js")
 assert.equal(detectTypedHintAction("explain only"),"explain")
 assert.equal(detectTypedHintAction("question ta bujhiye dao"),"explain")
 assert.equal(detectTypedHintAction("explain this problem"),"explain")
 assert.equal(detectTypedHintAction("simplify please"),"simplify")
 assert.equal(detectTypedHintAction("units and common traps"),"edge_cases")
 assert.equal(detectTypedHintAction("check my approach"),"check_approach")
 assert.equal(detectTypedHintAction("where am I stuck?"),null)
})
