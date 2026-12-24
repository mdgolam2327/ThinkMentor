import * as React from "react"
import {cn} from "@/lib/utils"
export function Input({className,...props}:React.ComponentProps<"input">){
return <input data-slot="input" className={cn("field w-full min-w-0 rounded-xl border bg-transparent px-3 py-3 shadow-sm",className)} {...props}/>
}
