import {test} from "node:test"
import assert from "node:assert/strict"
import {JSDOM} from "jsdom"
import {createElement,act} from "react"
import {safePath} from "../frontend/lib/utils.js"
test("safe navigation blocks external, backslash and scheme-relative destinations",()=>{
 for(const s of ["//bad.invalid","https://bad.invalid","/\\bad","/login","/settings?next=x"])assert.equal(safePath(s),"/dashboard")
 assert.equal(safePath("/history"),"/history")
})
test("DOM email form, OTP leading zeros, cooldown restoration and offline editor",async t=>{
 const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost:3000'})
 const win=dom.window
 for(const key of ["window","document","HTMLElement","localStorage","sessionStorage","navigator","MutationObserver"] as const)Object.defineProperty(globalThis,key,{value:win[key],configurable:true})
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})
 const {createRoot}=await import("react-dom/client")
 const {Login,validCode,normalizeEmail}=await import("../frontend/components/login.js")
 const {default:Editor}=await import("../frontend/components/editor.js")
 const root=createRoot(document.querySelector("#root")!)
 t.after(async()=>{await act(()=>root.unmount());win.close()})
 assert.equal(normalizeEmail(" Student@example.TEST "),"student@example.test")
 const digits=Array.from({length:6},(_,i)=>i?Math.floor(Math.random()*10):0).join("")
 assert.equal(validCode.parse(digits),digits)
 assert.equal(validCode.safeParse(digits.slice(1)).success,false)
 await act(()=>root.render(createElement(Login)))
 assert.equal(document.activeElement?.getAttribute("type"),"email")
 sessionStorage.setItem("challenge","disposable@example.test")
 localStorage.setItem("resend",String(Date.now()+60000))
 await act(()=>root.render(createElement(Login,{key:"reload"})))
 assert.equal(document.activeElement?.getAttribute("autocomplete"),"one-time-code")
 assert.equal(document.activeElement?.getAttribute("inputmode"),"numeric")
 assert.equal([...document.querySelectorAll("button")].find(x=>x.textContent.includes("Resend"))?.disabled,true)
 let text=""
 await act(()=>root.render(createElement(Editor,{value:"initial",language:"Go",onChange:(s:string)=>{text=s}})))
 await act(()=>{document.querySelector("script")?.dispatchEvent(new win.Event("error"))})
 const area=document.querySelector("textarea")!
 assert.equal(area.value,"initial")
 await act(()=>{Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype,"value")!.set!.call(area,"draft");area.dispatchEvent(new win.Event("input",{bubbles:true}))})
 assert.equal(text,"draft")
 // Corrupted resend timestamp does not produce NaN, pasted formatted OTP keeps leading zeros, and reauth hides Edit email.
 localStorage.setItem("resend","not-a-number")
 await act(()=>root.render(createElement(Login,{key:"paste"})))
 const codeInput=document.querySelector('input[autocomplete="one-time-code"]') as HTMLInputElement
 assert.ok(codeInput)
 await act(()=>{Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype,"value")!.set!.call(codeInput,"012 345");codeInput.dispatchEvent(new win.Event("input",{bubbles:true}))})
 assert.equal(codeInput.value,"012345")
 assert.equal([...document.querySelectorAll("button")].find(x=>x.textContent.includes("Resend"))?.disabled,false)
 await act(()=>root.render(createElement(Login,{key:"reauth",reauth:"owner@example.test"})))
 const emailInput=document.querySelector('input[type="email"]') as HTMLInputElement
 assert.equal(emailInput.readOnly,true)
 assert.equal([...document.querySelectorAll("button")].find(x=>x.textContent==="Edit email"),undefined)
})
