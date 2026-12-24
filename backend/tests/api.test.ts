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
test("health, no-store, origin allowlist/rejection, preflight and anonymous denial through Express",async()=>{
 const ok=await http("/health")
 assert.match(ok,/200 OK/);assert.match(ok,/private, no-store/);assert.match(ok,/\{"ok":true\}/)
 assert.match(await http("/health","Origin: https:\/\/denied.example\r\n"),/403 Forbidden/)
 const allowed=await http("/health","Origin: https:\/\/allowed.example\r\n")
 assert.match(allowed,/200 OK/)
 assert.match(allowed,/access-control-allow-origin: https:\/\/allowed\.example/i)
 assert.match(allowed,/access-control-expose-headers: X-Request-Id/i)
 assert.match(await http("/api/me","Origin: https:\/\/allowed.example\r\n","OPTIONS"),/204 No Content/)
 assert.match(await http("/unknown"),/404 Not Found/)
 for(const path of ["me","progress","conversations","mentor/resume"]){
 const result=await http("/api/"+path);assert.match(result,/401 Unauthorized/);assert.match(result,/"requestId":"/)
 }
 for(const header of ["Authorization: Basic abc\r\n","Authorization: Bearer \r\n","Authorization: Bearer a,b\r\n"]){
 assert.match(await http("/api/me",header),/401 Unauthorized/)
 }
 const badJson=await http("/api/me","Content-Type: application/json\r\n","POST","{invalid")
 assert.match(badJson,/400 Bad Request/);assert.match(badJson,/"code":"invalid"/);assert.match(badJson,/"requestId":"/)
})
