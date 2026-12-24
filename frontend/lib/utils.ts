import {clsx,type ClassValue} from "clsx"
import {twMerge} from "tailwind-merge"
export const cn=(...values:ClassValue[])=>twMerge(clsx(values))
export const safePath=(s:string|null)=>s&&/^\/(?:dashboard|history|settings|new|workspace\/[a-f0-9-]{36})$/.test(s)?s:"/dashboard"
export const seconds=(value?:string,fallback=60)=>Number(value)>0?Number(value):fallback
