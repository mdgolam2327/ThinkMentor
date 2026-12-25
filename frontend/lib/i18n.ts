import type {Language,Track} from "./storage"
export type Strings={
 appSubtitle:string
 trackTechnical:string
 trackNonTechnical:string
 subjectLabel:(track:Track)=>string
 problemLabel:(track:Track)=>string
 problemPlaceholder:(track:Track)=>string
 titlePlaceholder:(track:Track)=>string
 noticeTitle:string
 noticeBullets:string[]
 noticeOk:string
 answerTitle:string
 answerBody:(track:Track)=>string
 answerCancel:string
 answerConfirm:string
 resetButton:string
 resetConfirm:string
 hintMode:string
 answerMode:string
 hintsGiven:(n:number)=>string
 explainOnly:string
 nextHint:string
 checkApproach:string
 edgeCases:(track:Track)=>string
 simplify:string
 showSolution:string
 explainSolution:string
 placeholderHint:(track:Track)=>string
 placeholderAnswer:string
 problemMissing:string
 needAttempt:(track:Track)=>string
 needFollowup:string
 emptyHint:(track:Track)=>string
 emptyAnswer:(track:Track)=>string
 aiDisabled:string
 offlineBanner:string
 localOnlyBadge:string
 openAnswerCta:string
 sendingAs:string
 labelExplain:string
 labelHint:string
 labelApproach:string
 labelSimplified:string
 labelRedirected:string
 labelGuiding:string
 labelSolution:string
}
export const strings:Record<Language,Strings>={
 en:{
  appSubtitle:"Coding, Math & Science",
  trackTechnical:"Technical",
  trackNonTechnical:"Non-Technical",
  subjectLabel:tr=>tr==="technical"?"Programming language":"Subject",
  problemLabel:tr=>tr==="technical"?"Pinned coding / CS problem":"Pinned math, physics, chemistry or general problem",
  problemPlaceholder:tr=>tr==="technical"
   ?"Paste a coding, DSA, debugging, or CS theory problem with constraints and examples…"
   :"Paste a math, physics, chemistry, or general problem (include given values, units, and what to find)…",
  titlePlaceholder:tr=>tr==="technical"?"e.g. Lantern walk / Two Sum":"e.g. Inclined ramp / Quadratic roots",
  noticeTitle:"Local browser storage only",
  noticeBullets:[
   "ThinkMentor helps students across coding, DSA, CS theory, mathematics, physics, chemistry, and general problem solving.",
   "There is no database, no login or account, and no saved server-side chat history.",
   "All chats, your pinned problem, track/subject choice, notes, code drafts, and hint counts are stored temporarily in your browser local storage/cache and will be lost if you clear cache/site data or switch devices.",
  ],
  noticeOk:"OK",
  answerTitle:"Switch to Answer Mode?",
  answerBody:tr=>tr==="technical"
   ?"Answer Mode reveals the brute-force and optimal approach, complete solution code, and Time/Space complexity. Answer Mode messages are saved separately from Hint & Explain Mode."
   :"Answer Mode reveals the complete step-by-step derivation, formulas/laws used, calculations, units, and final answer. Answer Mode messages are saved separately from Hint & Explain Mode.",
  answerCancel:"Stay in Hint Mode",
  answerConfirm:"Open Answer Mode",
  resetButton:"Reset / Clear Chat",
  resetConfirm:"Clear the pinned problem, hints count, notes, code draft, and both Hint & Answer chats from this browser?",
  hintMode:"Hint & Explain Mode",
  answerMode:"Answer Mode",
  hintsGiven:n=>`Hints given: ${n} · Unlimited`,
  explainOnly:"Explain Only",
  nextHint:"Next Hint",
  checkApproach:"Check Approach",
  edgeCases:tr=>tr==="non_technical"?"Units & Common Traps":"Edge Cases",
  simplify:"Simplify",
  showSolution:"Show Full Solution",
  explainSolution:"Explain Solution",
  placeholderHint:tr=>tr==="technical"?"Share your idea, logic, or question…":"Share your steps, equation, or question…",
  placeholderAnswer:"Ask a follow-up about the solution…",
  problemMissing:"Pin or paste a problem first.",
  needAttempt:tr=>tr==="technical"?"Write your logic or add a code draft first.":"Write your steps or equation attempt first.",
  needFollowup:"Write a question first.",
  emptyHint:tr=>tr==="technical"
   ?"Start with Explain Only (no algorithms named) or ask for your first conceptual hint."
   :"Start with Explain Only (no formulas named) or ask for your first step-by-step nudge.",
  emptyAnswer:tr=>tr==="technical"
   ?"Click Show Full Solution to view brute-force + optimal approaches, code, and complexity."
   :"Click Show Full Solution to view the full step-by-step derivation, formulas, units, and final answer.",
  aiDisabled:"AI routes are not enabled on the backend yet. Add provider keys, AI_ALLOWED_PROVIDERS, AI_CALL_MICROS, and AI_DAILY_MICROS in backend/.env.local.",
  offlineBanner:"Backend is unreachable right now. Your local problem and chats remain safe in browser storage.",
  localOnlyBadge:"Local browser storage",
  openAnswerCta:"Open Answer Mode",
  sendingAs:"Sending as",
  labelExplain:"Explanation",
  labelHint:"Hint",
  labelApproach:"Approach check",
  labelSimplified:"Simplified",
  labelRedirected:"Redirected",
  labelGuiding:"Guiding question",
  labelSolution:"Solution",
 },
 bn:{
  appSubtitle:"কোডিং, গণিত ও বিজ্ঞান",
  trackTechnical:"Technical",
  trackNonTechnical:"Non-Technical",
  subjectLabel:tr=>tr==="technical"?"প্রোগ্রামিং ভাষা":"বিষয়",
  problemLabel:tr=>tr==="technical"?"পিন করা কোডিং / CS সমস্যা":"পিন করা গণিত, পদার্থবিজ্ঞান, রসায়ন বা সাধারণ সমস্যা",
  problemPlaceholder:tr=>tr==="technical"
   ?"কোডিং, DSA, ডিবাগিং বা CS থিওরি সমস্যা পেস্ট করো…"
   :"গণিত, পদার্থবিজ্ঞান, রসায়ন বা সাধারণ সমস্যা (প্রদত্ত মান, একক ও কী বের করতে হবে সহ) পেস্ট করো…",
  titlePlaceholder:tr=>tr==="technical"?"যেমন: Lantern walk / Two Sum":"যেমন: Inclined ramp / দ্বিঘাত সমীকরণ",
  noticeTitle:"শুধুমাত্র ব্রাউজার লোকাল স্টোরেজ",
  noticeBullets:[
   "ThinkMentor কোডিং, DSA, CS থিওরি, গণিত, পদার্থবিজ্ঞান, রসায়ন এবং সাধারণ সমস্যা সমাধানে সাহায্য করে।",
   "এখানে কোনো ডাটাবেস নেই, কোনো লগইন বা অ্যাকাউন্ট নেই, এবং সার্ভারে কোনো চ্যাট হিস্ট্রি সংরক্ষিত হয় না।",
   "সব চ্যাট, পিন করা সমস্যা, track/subject, নোট, কোড ড্রাফট এবং হিন্ট সংখ্যা অস্থায়ীভাবে শুধু আপনার ব্রাউজারের লোকাল স্টোরেজ/ক্যাশে সংরক্ষিত থাকে — ক্যাশ মুছে ফেললে বা ডিভাইস বদলালে এগুলো হারিয়ে যাবে।",
  ],
  noticeOk:"OK",
  answerTitle:"Answer Mode-এ যেতে চান?",
  answerBody:tr=>tr==="technical"
   ?"Answer Mode সম্পূর্ণ brute-force ও optimal পদ্ধতি, কোড এবং Time/Space complexity দেখাবে। Hint ও Answer চ্যাট আলাদা সংরক্ষিত থাকে।"
   :"Answer Mode সম্পূর্ণ ধাপে ধাপে সমাধান, সূত্র/আইন, হিসাব, একক এবং চূড়ান্ত উত্তর দেখাবে। Hint ও Answer চ্যাট আলাদা সংরক্ষিত থাকে।",
  answerCancel:"Hint Mode-এ থাকুন",
  answerConfirm:"Answer Mode খুলুন",
  resetButton:"Reset / Clear Chat",
  resetConfirm:"পিন করা সমস্যা, হিন্ট সংখ্যা, নোট, কোড ড্রাফট এবং Hint ও Answer উভয় চ্যাট এই ব্রাউজার থেকে মুছে ফেলবেন?",
  hintMode:"Hint & Explain Mode",
  answerMode:"Answer Mode",
  hintsGiven:n=>`দেওয়া হিন্ট: ${n} · আনলিমিটেড`,
  explainOnly:"শুধু ব্যাখ্যা",
  nextHint:"পরবর্তী হিন্ট",
  checkApproach:"আমার ধাপ যাচাই করো",
  edgeCases:tr=>tr==="non_technical"?"Units & Common Traps":"Edge Cases",
  simplify:"সহজ করো",
  showSolution:"সম্পূর্ণ সমাধান দেখাও",
  explainSolution:"সমাধান ব্যাখ্যা করো",
  placeholderHint:tr=>tr==="technical"?"তোমার চিন্তা, যুক্তি বা প্রশ্ন লিখো…":"তোমার ধাপ, সমীকরণ বা প্রশ্ন লিখো…",
  placeholderAnswer:"সমাধান নিয়ে ফলো-আপ প্রশ্ন লিখো…",
  problemMissing:"আগে একটি সমস্যা পেস্ট বা পিন করো।",
  needAttempt:tr=>tr==="technical"?"আগে তোমার যুক্তি বা কোড ড্রাফট লিখো।":"আগে তোমার ধাপ বা সমীকরণ লিখো।",
  needFollowup:"আগে একটি প্রশ্ন লিখো।",
  emptyHint:tr=>tr==="technical"
   ?"প্রশ্ন বুঝতে Explain Only চাপো (algorithm-এর নাম ছাড়া) অথবা প্রথম হিন্ট চাও।"
   :"প্রশ্ন বুঝতে Explain Only চাপো (সূত্রের নাম ছাড়া) অথবা প্রথম ধাপের হিন্ট চাও।",
  emptyAnswer:tr=>tr==="technical"
   ?"সম্পূর্ণ পদ্ধতি, কোড ও complexity দেখতে Show Full Solution চাপো।"
   :"ধাপে ধাপে সম্পূর্ণ সমাধান, সূত্র, একক ও চূড়ান্ত উত্তর দেখতে Show Full Solution চাপো।",
  aiDisabled:"ব্যাকএন্ডে AI route এখনো চালু হয়নি। backend/.env.local-এ provider key, AI_ALLOWED_PROVIDERS, AI_CALL_MICROS এবং AI_DAILY_MICROS সেট করো।",
  offlineBanner:"ব্যাকএন্ডে এখন পৌঁছানো যাচ্ছে না। তোমার লোকাল সমস্যা ও চ্যাট ব্রাউজার স্টোরেজে নিরাপদ আছে।",
  localOnlyBadge:"শুধু ব্রাউজার ক্যাশ",
  openAnswerCta:"Answer Mode খুলুন",
  sendingAs:"পাঠানো হচ্ছে",
  labelExplain:"ব্যাখ্যা",
  labelHint:"হিন্ট",
  labelApproach:"পদ্ধতি যাচাই",
  labelSimplified:"সহজ ব্যাখ্যা",
  labelRedirected:"Redirected",
  labelGuiding:"গাইডিং প্রশ্ন",
  labelSolution:"সমাধান",
 },
 hi:{
  appSubtitle:"कोडिंग, गणित और विज्ञान",
  trackTechnical:"Technical",
  trackNonTechnical:"Non-Technical",
  subjectLabel:tr=>tr==="technical"?"प्रोग्रामिंग भाषा":"विषय",
  problemLabel:tr=>tr==="technical"?"पिन की गई कोडिंग / CS समस्या":"पिन की गई गणित, भौतिकी, रसायन या सामान्य समस्या",
  problemPlaceholder:tr=>tr==="technical"
   ?"कोडिंग, DSA, डीबगिंग या CS थ्योरी की समस्या पेस्ट करें…"
   :"गणित, भौतिकी, रसायन या सामान्य समस्या (दिए गए मान, मात्रक और क्या निकालना है सहित) पेस्ट करें…",
  titlePlaceholder:tr=>tr==="technical"?"जैसे: Lantern walk / Two Sum":"जैसे: Inclined ramp / द्विघात समीकरण",
  noticeTitle:"केवल ब्राउज़र लोकल स्टोरेज",
  noticeBullets:[
   "ThinkMentor कोडिंग, DSA, CS थ्योरी, गणित, भौतिकी, रसायन और सामान्य समस्या हल करने में मदद करता है।",
   "यहाँ कोई डेटाबेस नहीं है, कोई लॉगिन या अकाउंट नहीं है, और सर्वर पर कोई चैट हिस्ट्री सेव नहीं होती।",
   "सभी चैट, पिन की गई समस्या, track/subject, नोट्स, कोड ड्राफ्ट और हिंट गिनती केवल आपके ब्राउज़र के लोकल स्टोरेज/कैश में अस्थायी रूप से सेव रहते हैं — कैश साफ़ करने या डिवाइस बदलने पर डेटा खो जाएगा।",
  ],
  noticeOk:"OK",
  answerTitle:"Answer Mode खोलना चाहते हैं?",
  answerBody:tr=>tr==="technical"
   ?"Answer Mode brute-force और optimal दृष्टिकोण, पूरा कोड और Time/Space complexity दिखाता है। Hint और Answer चैट अलग सेव रहते हैं।"
   :"Answer Mode पूरा चरण-दर-चरण हल, सूत्र/नियम, गणना, मात्रक और अंतिम उत्तर दिखाता है। Hint और Answer चैट अलग सेव रहते हैं।",
  answerCancel:"Hint Mode में रहें",
  answerConfirm:"Answer Mode खोलें",
  resetButton:"Reset / Clear Chat",
  resetConfirm:"पिन की गई समस्या, हिंट गिनती, नोट्स, कोड ड्राफ्ट और Hint व Answer दोनों चैट इस ब्राउज़र से मिटाएँ?",
  hintMode:"Hint & Explain Mode",
  answerMode:"Answer Mode",
  hintsGiven:n=>`दिए गए हिंट: ${n} · अनलिमिटेड`,
  explainOnly:"केवल समझाएँ",
  nextHint:"अगला हिंट",
  checkApproach:"मेरा तरीका जाँचें",
  edgeCases:tr=>tr==="non_technical"?"Units & Common Traps":"Edge Cases",
  simplify:"सरल करें",
  showSolution:"पूरा समाधान दिखाएँ",
  explainSolution:"समाधान समझाएँ",
  placeholderHint:tr=>tr==="technical"?"अपना विचार, लॉजिक या प्रश्न लिखें…":"अपने चरण, समीकरण या प्रश्न लिखें…",
  placeholderAnswer:"समाधान के बारे में अगला प्रश्न पूछें…",
  problemMissing:"पहले कोई समस्या पेस्ट या पिन करें।",
  needAttempt:tr=>tr==="technical"?"पहले अपना लॉजिक या कोड ड्राफ्ट लिखें।":"पहले अपने चरण या समीकरण लिखें।",
  needFollowup:"पहले एक प्रश्न लिखें।",
  emptyHint:tr=>tr==="technical"
   ?"प्रश्न समझने के लिए Explain Only दबाएँ (बिना एल्गोरिदम नाम) या पहला हिंट माँगें।"
   :"प्रश्न समझने के लिए Explain Only दबाएँ (बिना सूत्र नाम) या पहला हिंट माँगें।",
  emptyAnswer:tr=>tr==="technical"
   ?"पूरा दृष्टिकोण, कोड और complexity देखने के लिए Show Full Solution दबाएँ।"
   :"पूरा चरण-दर-चरण हल, सूत्र, मात्रक और अंतिम उत्तर देखने के लिए Show Full Solution दबाएँ।",
  aiDisabled:"बैकएंड पर AI route अभी चालू नहीं हैं। backend/.env.local में provider key, AI_ALLOWED_PROVIDERS, AI_CALL_MICROS और AI_DAILY_MICROS सेट करें।",
  offlineBanner:"बैकएंड अभी उपलब्ध नहीं है। आपकी लोकल समस्या और चैट ब्राउज़र स्टोरेज में सुरक्षित हैं।",
  localOnlyBadge:"लोकल ब्राउज़र कैश",
  openAnswerCta:"Answer Mode खोलें",
  sendingAs:"भेजा जा रहा है",
  labelExplain:"व्याख्या",
  labelHint:"हिंट",
  labelApproach:"तरीके की जाँच",
  labelSimplified:"सरल व्याख्या",
  labelRedirected:"Redirected",
  labelGuiding:"मार्गदर्शक प्रश्न",
  labelSolution:"समाधान",
 },
}
