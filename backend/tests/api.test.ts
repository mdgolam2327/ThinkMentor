import {test} from "node:test"
import assert from "node:assert/strict"
import {createServer} from "node:http"
import {Duplex} from "node:stream"
process.env.ALLOWED_ORIGINS="https://allowed.example"
const {app}=await import("../src/app.js")
// Drive Node's real HTTP parser and Express stack without binding any port.
function http(path:string,headers="",method="GET",body=""):Promise<string>{
 return new Promise((resolve,reject)=>{
  let result=""
  const socket=new Duplex({read(){},write(chunk,_,cb){result+=chunk.toString();cb()}})
  Object.defineProperty(socket,"remoteAddress",{value:"127.0.0.1"})
  socket.on("finish",()=>resolve(result));socket.on("error",reject)
  createServer(app).emit("connection",socket)
  const extra=body?`Content-Length: ${Buffer.byteLength(body)}\r\n`:""
  socket.push(method+" "+path+" HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n"+headers+extra+"\r\n"+body)
 })
}
test("stateless two-track health, config, CORS, validation and chat endpoints without Bearer auth",async()=>{
 const ok=await http("/health")
 assert.match(ok,/200 OK/);assert.match(ok,/private, no-store/);assert.match(ok,/\{"ok":true\}/)
 assert.match(await http("/health","Origin: https:\/\/denied.example\r\n"),/403 Forbidden/)
 const allowed=await http("/health","Origin: https:\/\/allowed.example\r\n")
 assert.match(allowed,/200 OK/)
 assert.match(allowed,/access-control-allow-origin: https:\/\/allowed\.example/i)
 assert.match(allowed,/access-control-expose-headers: X-Request-Id/i)
 assert.match(await http("/api/chat/hint","Origin: https:\/\/allowed.example\r\n","OPTIONS"),/204 No Content/)
 const cfg=await http("/api/config")
 assert.match(cfg,/200 OK/);assert.match(cfg,/"aiEnabled":false/);assert.match(cfg,/"non_technical"/);assert.match(cfg,/"Inclined ramp"/)
 assert.match(await http("/unknown"),/404 Not Found/)
 assert.match(await http("/api/sessions"),/404 Not Found/)
 // Direct answer request redirects with action_used:"redirect" on both technical and non-technical tracks.
 const techRedirect=await http("/api/chat/hint","Content-Type: application/json\r\n","POST",JSON.stringify({problem:"Two sum",track:"technical",subject:"C++",language:"en",action:"followup",message:"Give complete C++ code",history:[],hintsGiven:2}))
 assert.match(techRedirect,/200 OK/);assert.match(techRedirect,/"action_used":"redirect"/);assert.match(techRedirect,/"kind":"redirect"/);assert.match(techRedirect,/"hintsGiven":2/)
 const nonTechRedirect=await http("/api/chat/hint","Content-Type: application/json\r\n","POST",JSON.stringify({problem:"Solve 2x+3=7",track:"non_technical",subject:"Mathematics",language:"en",action:"followup",message:"Give me the final answer",history:[],hintsGiven:1}))
 assert.match(nonTechRedirect,/200 OK/);assert.match(nonTechRedirect,/"action_used":"redirect"/);assert.match(nonTechRedirect,/"track":"non_technical"/);assert.match(nonTechRedirect,/"hintsGiven":1/)
 // Legacy request using subject inside language still validates cleanly.
 const legacy=await http("/api/chat/hint","Content-Type: application/json\r\n","POST",JSON.stringify({problem:"Two sum",language:"Physics",action:"edge_cases",message:"",history:[],hintsGiven:0}))
 assert.match(legacy,/503 Service Unavailable/);assert.match(legacy,/"code":"unavailable"/)
 // Missing problem or unconfirmed Answer Mode rejected with 400.
 const badHint=await http("/api/chat/hint","Content-Type: application/json\r\n","POST",JSON.stringify({action:"hint"}))
 assert.match(badHint,/400 Bad Request/);assert.match(badHint,/"requestId":"/)
 const unconfirmed=await http("/api/chat/answer","Content-Type: application/json\r\n","POST",JSON.stringify({problem:"Two sum",track:"non_technical",subject:"Chemistry",confirmed:false}))
 assert.match(unconfirmed,/400 Bad Request/)
 // Valid Answer Mode call without Authorization reaches router and reports 503 unavailable when AI disabled.
 const answerNoAi=await http("/api/chat/answer","Content-Type: application/json\r\n","POST",JSON.stringify({problem:"Balance H2 + O2",track:"non_technical",subject:"Chemistry",language:"en",action:"solution",history:[],hintsGiven:1}))
 assert.match(answerNoAi,/503 Service Unavailable/);assert.match(answerNoAi,/"code":"unavailable"/)
 const badJson=await http("/api/chat/hint","Content-Type: application/json\r\n","POST","{invalid")
 assert.match(badJson,/400 Bad Request/);assert.match(badJson,/"code":"invalid"/);assert.match(badJson,/"requestId":"/)
})
