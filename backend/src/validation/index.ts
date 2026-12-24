import {z} from "zod"
export const id=z.uuid()
export const preferences=z.strictObject({programming:z.enum(["Python","C++","Java","JavaScript","Go"]),language:z.enum(["en","bn","hi"]),detail:z.enum(["Short","Detailed"]),topics:z.array(z.enum(["Arrays","Strings","Trees","Graphs","Sorting","Recursion","Math","Dynamic programming"])).max(8),personalize:z.boolean(),memory:z.string().trim().max(500)})
export const profile=preferences.extend({display_name:z.string().trim().min(1).max(64),experience:z.enum(["New","Practicing","Advanced"])})
export const title=z.string().trim().min(1).max(80)
export const create=z.union([z.strictObject({id,catalog:z.enum(["lanterns","tickets"])}),z.strictObject({id,title,problem:z.string().trim().min(1).max(6000),difficulty:z.enum(["Unknown","Easy","Medium","Hard"]),mode:z.enum(["strict","generated"])})])
export const edit=z.strictObject({title:title.optional(),notes:z.string().max(12000).optional(),code:z.string().max(12000).optional(),draft:z.string().max(4000).optional()}).refine(x=>Object.keys(x).length>0)
export const page=z.strictObject({page:z.coerce.number().int().min(0).max(100000).default(0),q:z.string().trim().max(80).default("")})
export const rating=z.strictObject({message_id:id,helpful:z.boolean(),revealed:z.boolean(),note:z.string().trim().max(500).optional()})
export const turn=z.strictObject({conversation:id,request:id,action:z.enum(["explain","simplify","next","review","mistake","constraints","followup"]),content:z.string().trim().max(16500),retry:z.boolean().default(false)}).refine(v=>!["followup","review","mistake"].includes(v.action)||v.content.length>0)
export const resume=z.strictObject({conversation:id,request:id,after:z.number().int().min(0).max(10000).default(0)})
export type Turn=z.infer<typeof turn>
export type Preferences=z.infer<typeof preferences>
