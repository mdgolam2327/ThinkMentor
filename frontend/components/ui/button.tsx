import * as React from "react"
import {cn} from "@/lib/utils"
export function Button({className,variant="primary",type="button",...props}:React.ComponentProps<"button">&{variant?:"primary"|"outline"|"ghost"|"danger"}){
return <button data-slot="button" type={type} className={cn("btn inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50",variant,className)} {...props}/>
}
