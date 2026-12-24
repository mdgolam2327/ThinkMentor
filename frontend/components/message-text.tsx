import {Fragment} from "react"
/**
 * Render simple LaTeX math symbols cleanly as readable Unicode text without external scripts or HTML injection.
 */
export function formatMathText(text:string):string{
 return text
  .replace(/\\boxed\{([^{}]+)\}/g,"[ $1 ]")
  .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g,"($1 / $2)")
  .replace(/\\sqrt\{([^{}]+)\}/g,"√($1)")
  .replace(/\\times\b/g,"×")
  .replace(/\\cdot\b/g,"·")
  .replace(/\\pm\b/g,"±")
  .replace(/\\leq?\b/g,"≤")
  .replace(/\\geq?\b/g,"≥")
  .replace(/\\neq?\b/g,"≠")
  .replace(/\\approx\b/g,"≈")
  .replace(/\\implies\b|\\Rightarrow\b/g,"⇒")
  .replace(/\\iff\b|\\Leftrightarrow\b/g,"⇔")
  .replace(/\\rightarrow\b|\\to\b/g,"→")
  .replace(/\\Delta\b/g,"Δ")
  .replace(/\\theta\b/g,"θ")
  .replace(/\\pi\b/g,"π")
  .replace(/\\mu\b/g,"μ")
  .replace(/\\lambda\b/g,"λ")
  .replace(/\\infty\b/g,"∞")
  .replace(/\$\$([\s\S]*?)\$\$/g,"$1")
  .replace(/\$([^$\n]+)\$/g,"$1")
}
/**
 * Safe plain-text + fenced code block renderer without raw HTML injection.
 */
export function MessageText({content}:{content:string}){
 const parts=content.split(/(```[\s\S]*?```)/g)
 return <div className="msgBody">{parts.map((part,i)=>{
  if(part.startsWith("```")&&part.endsWith("```")){
   const inner=part.slice(3,-3)
   const nl=inner.indexOf("\n")
   const lang=nl>=0?inner.slice(0,nl).trim():""
   const code=nl>=0?inner.slice(nl+1):inner
   return <pre key={i} className="codeBlock" data-lang={lang||undefined}><code>{code}</code></pre>
  }
  return part?<span key={i} className="text">{formatMathText(part)}</span>:<Fragment key={i}/>
 })}</div>
}
