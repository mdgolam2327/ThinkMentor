import {useEffect,useRef,useState} from "react"
type Editor={getValue:()=>string,onDidChangeModelContent:(cb:()=>void)=>void,dispose:()=>void,getModel:()=>{dispose:()=>void}|null}
type Monaco={editor:{create:(el:HTMLElement,o:object)=>Editor,setTheme:(name:string)=>void}}
type Loader={config:(options:object)=>void,(files:string[],ok:()=>void,fail:()=>void):void}
let loading:Promise<Monaco>|undefined
function load(){
 return loading??=new Promise<Monaco>((resolve,reject)=>{
 const host=window as unknown as {require:Loader,monaco:Monaco}
 const script=document.createElement("script");script.src="/vs/loader.js"
 script.onload=()=>{host.require.config({paths:{vs:"/vs"}});host.require(["vs/editor/editor.main"],()=>resolve(host.monaco),reject)}
 script.onerror=reject;document.head.appendChild(script)
 })
}
export default function CodeEditor({value,language,onChange}:{value:string,language:string,onChange:(s:string)=>void}){
 const area=useRef<HTMLDivElement>(null),[fallback,set]=useState(false),[ready,started]=useState(false)
 const latest=useRef({value,onChange})
 useEffect(()=>{latest.current={value,onChange}},[value,onChange])
 useEffect(()=>{
 let dead=false,editor:Editor|undefined,observer:MutationObserver|undefined
 load().then(m=>{
 if(dead||!area.current)return
 function theme(){m.editor.setTheme(document.documentElement.classList.contains("dark")?"vs-dark":"vs")}
 theme();observer=new MutationObserver(theme);observer.observe(document.documentElement,{attributes:true,attributeFilter:["class"]})
 editor=m.editor.create(area.current,{value:latest.current.value,language:language==="C++"?"cpp":language.toLowerCase(),automaticLayout:true,minimap:{enabled:false},fontSize:14,wordWrap:"on",ariaLabel:"Code draft",tabFocusMode:true})
 editor.onDidChangeModelContent(()=>latest.current.onChange(editor!.getValue()))
 started(true)
 }).catch(()=>{if(!dead)set(true)})
 return ()=>{dead=true;observer?.disconnect();const model=editor?.getModel();editor?.dispose();model?.dispose()}
 },[language])
 if(fallback)return <label>Plain text editor · Monaco unavailable<textarea className="font-mono" rows={16} maxLength={12000} value={value} onChange={e=>onChange(e.target.value)}/></label>
 return <>{!ready&&<p role="status">Loading editor…</p>}<div className="editor" ref={area}/></>
}
