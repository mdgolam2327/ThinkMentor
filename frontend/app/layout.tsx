import "@fontsource-variable/plus-jakarta-sans"
import "./globals.css"
export const metadata={title:"ThinkDSA · Guided practice",description:"Understand a coding problem in your own words. Work through one small hint at a time."}
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en" suppressHydrationWarning><body><script dangerouslySetInnerHTML={{__html:"try{if((localStorage.theme|| (matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'))==='dark')document.documentElement.classList.add('dark')}catch{}"}}/>{children}</body></html>}
