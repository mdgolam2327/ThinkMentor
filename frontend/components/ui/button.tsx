import * as React from "react"
import {cn} from "@/lib/utils"
export const Button=React.forwardRef<HTMLButtonElement,React.ComponentProps<"button">&{variant?:"primary"|"outline"|"ghost"|"danger"}>(function Button({className,variant="primary",type="button",...props},ref){
 return <button ref={ref} data-slot="button" type={type} className={cn("btn inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50",variant,className)} {...props}/>
})
