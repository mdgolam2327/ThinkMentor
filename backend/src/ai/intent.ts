import type {CanonicalHintAction} from "../validation/index.js"
const explainIntent=/\b(?:explain\s+only|only\s+explain|just\s+explain|explain\s+(?:this|the)\s+(?:problem|question|statement|task|prompt)|what\s+(?:does|is)\s+(?:this|the)\s+(?:problem|question)\s+(?:mean|ask(?:ing)?)|what\s+is\s+(?:an?|the)\s+[a-z][a-z0-9_-]{1,24}\b|rephrase\s+(?:this|the)\s+(?:problem|question)|clarify\s+(?:this|the)\s+(?:problem|question)|no\s+hint|without\s+(?:a\s+)?hint|don'?t\s+give\s+(?:a\s+)?hint|(?:question|problem|prashno|shomosha)\s*ta\s+bujhiye|bujhiye\s+dao|shudhu\s+(?:bujhiye|byakhya)|bujhte\s+parchi\s+na|(?:sawal|question|prashn)\s+samjha|sirf\s+samjha)\b|প্রশ্নটা\s*বুঝিয়ে|সমস্যাটা\s*বুঝিয়ে|শুধু\s*ব্যাখ্যা|ব্যাখ্যা\s*করো|মানে\s*কী|কি\s*বলা\s*হয়েছে|বুঝতে\s*পারছি\s*না|प्रश्न\s*समझा|सवाल\s*समझा|केवल\s*समझा|सिर्फ\s*समझा|क्या\s*है|मतलब\s*क्या/iu
const simplifyIntent=/\b(?:simplify|simpler|easier\s+words|in\s+simple\s+words|explain\s+again|sohoj\s+kore|aasan\s+bhasha|simple\s+bhasha)\b|সহজ\s*করে|আবার\s*বলো|आसान\s*भाषा|सरल\s*करें/iu
const edgeCaseIntent=/\b(?:edge\s+cases?|corner\s+cases?|boundary\s+cases?|unit(?:s)?\s+(?:and|&)\s+(?:common\s+)?traps?|common\s+traps?)\b/iu
const checkIntent=/\b(?:check\s+(?:my\s+)?(?:approach|logic|code|steps?|solution\s+attempt)|review\s+(?:my\s+)?(?:approach|logic|code|steps?)|find\s+(?:my\s+)?mistake|where\s+is\s+(?:my|the)\s+(?:bug|error|mistake))\b/iu
/**
 * Resolve explicit user intent inside free-form followup messages so requests like
 * "explain only" or "question ta bujhiye dao" run as explain-only (no hint increment),
 * while general followup turns delivering a conceptual hint map consistently to "hint".
 */
export function resolveHintIntent(canonical:CanonicalHintAction,message:string):CanonicalHintAction{
 if(canonical!=="followup")return canonical
 const normal=message.normalize("NFKC").trim()
 if(!normal)return "hint"
 if(explainIntent.test(normal))return "explain"
 if(simplifyIntent.test(normal))return "simplify"
 if(edgeCaseIntent.test(normal))return "edge_cases"
 if(checkIntent.test(normal))return "check_approach"
 // General Hint & Explain Mode follow-ups produce a conceptual hint nudge, so track them as "hint".
 return "hint"
}
