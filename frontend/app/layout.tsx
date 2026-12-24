import "@fontsource-variable/plus-jakarta-sans"
import "./globals.css"
export const metadata={title:"ThinkMentor · Coding, Math & Science",description:"Guided study mentor for coding, DSA, CS theory, mathematics, physics, chemistry, and general problem solving."}
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en" suppressHydrationWarning><body><script dangerouslySetInnerHTML={{__html:"try{if((localStorage.theme|| (matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'))==='dark')document.documentElement.classList.add('dark')}catch{}"}}/>{children}</body></html>}
