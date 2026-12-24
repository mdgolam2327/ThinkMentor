export const catalog={
 lanterns:{title:"Lantern walk",problem:"Each night a lantern is either lit (1) or dark (0). Given the nights in order, report the length of the longest uninterrupted stretch of lit nights. If all are dark, report zero. There are 1 to 10,000 nights.",difficulty:"Easy"},
 tickets:{title:"Museum tickets",problem:"Each visitor hands in a ticket with a positive whole number. Return the position of the earliest ticket whose number occurs only once in the entire line. Positions start at zero. Return -1 if none qualifies. There are 1 to 10,000 tickets.",difficulty:"Medium"}
}
export const approved={
 lanterns:[
 ["The result is a length. What would make two lit nights part of the same stretch?","ফলটি একটি দৈর্ঘ্য। কোন শর্তে দুটি আলোকিত রাত একই পর্বে পড়বে?","उत्तर एक लंबाई है। दो रोशन रातें किस शर्त पर एक ही अवधि में होंगी?"],
 ["Can an uninterrupted stretch include a dark night?","একটানা আলোকিত সময়ে কি অন্ধকার রাত থাকতে পারে?","क्या लगातार रोशन अवधि में अँधेरी रात आ सकती है?"],
 ["Does the last stretch have to be the longest?","শেষ পর্বটাই কি সব সময় দীর্ঘতম হবে?","क्या आखिरी अवधि हमेशा सबसे लंबी होगी?"],
 ["What would make a stretch easy to overlook?","কী হলে কোনো পর্ব তোমার নজর এড়াতে পারে?","कौन सी अवधि अनदेखी रह सकती है?"],
 ["How does your idea handle a single night?","একটি মাত্র রাত হলে তোমার ধারণা কীভাবে কাজ করবে?","सिर्फ एक रात हो तो तुम्हारा विचार कैसे काम करेगा?"]],
 tickets:[
 ["Return a position in the line. What makes a ticket eligible?","সারিতে টিকিটের অবস্থান চাওয়া হয়েছে। কোন শর্তে টিকিটটি যোগ্য হবে?","कतार में स्थान चाहिए। कौन सा टिकट योग्य होगा?"],
 ["Is the ticket number the same thing as its position?","টিকিটের নম্বর আর তার অবস্থান কি একই জিনিস?","क्या टिकट का नंबर और उसका स्थान एक ही बात हैं?"],
 ["Can a later visitor change whether an earlier ticket qualifies?","পরে আসা কেউ কি আগের টিকিটের যোগ্যতা বদলে দিতে পারে?","क्या बाद में आने वाला व्यक्ति पहले टिकट की पात्रता बदल सकता है?"],
 ["If several tickets qualify, what determines priority?","একাধিক টিকিট যোগ্য হলে কোনটির অগ্রাধিকার থাকবে?","कई योग्य टिकटों में प्राथमिकता किसे मिलेगी?"],
 ["How does your idea handle identical tickets?","সব টিকিট একই হলে তোমার ধারণা কীভাবে কাজ করবে?","सभी टिकट समान हों तो तुम्हारा विचार कैसे काम करेगा?"]],
 generic:[
 ["What does the question ask you to return?","প্রশ্নটি কী ফেরত দিতে বলছে?","प्रश्न में क्या लौटाना है?"],
 ["Which condition feels unclear?","কোন শর্তটি বুঝতে অসুবিধা হচ্ছে?","कौन सी शर्त समझना कठिन है?"],
 ["What have you tried so far?","এখন পর্যন্ত কী চেষ্টা করেছ?","अब तक क्या प्रयास किया?"],
 ["Which assumption could you test?","কোন ধারণাটি যাচাই করতে পারো?","कौन सी धारणा जाँच सकते हो?"],
 ["What boundary case worries you?","কোন সীমান্ত পরিস্থিতি নিয়ে চিন্তায় আছ?","किस सीमांत स्थिति पर संदेह है?"]]
}
export const safety=["Which condition are you stuck on?","কোন শর্তটা বুঝতে গিয়ে আটকে যাচ্ছ?","तुम किस शर्त पर अटक रहे हो?"]
