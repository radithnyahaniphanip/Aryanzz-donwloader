const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT||"playwright");
import assert from "node:assert/strict";
import {createServer} from "node:http";
import worker from "../src/index.js";
const env={AUTH_SESSION_SECRET:"age-test-secret-".repeat(4),ARYANZZ_AGE_GATE:"enabled",AUTH_DB:{prepare(){throw Error("No auth expected");}},ASSETS:{fetch:async()=>new Response("<html><h1>Fixture app home</h1></html>",{headers:{"content-type":"text/html"}})}};
let counter=0;
const server=createServer(async(q,s)=>{
 try{const chunks=[];for await(const c of q)chunks.push(c);
 const headers=new Headers(q.headers);headers.set("cf-connecting-ip","198.51.100."+((counter++%200)+1));
 const body=Buffer.concat(chunks);
 const req=new Request("http://localhost:"+server.address().port+q.url,{method:q.method,headers,...(body.length?{body}:{} )});
 const r=await worker.fetch(req,env);
 for(const [k,v] of r.headers){if(k!=="set-cookie")s.setHeader(k,v)}
 if(r.headers.has("set-cookie"))s.setHeader("set-cookie",r.headers.getSetCookie());
 s.writeHead(r.status);s.end(Buffer.from(await r.arrayBuffer()));
 }catch(e){console.error(e);s.writeHead(500);s.end()}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));const origin="http://localhost:"+server.address().port;
const browser=await chromium.launch({executablePath:process.env.ARYANZZ_TAP_CHROME||undefined,headless:true,args:["--no-sandbox","--ignore-certificate-errors"]});
try{
 for(const width of [320,390,768]){
  for(const age of [16,17]){
   const context=await browser.newContext({viewport:{width,height:800}});const page=await context.newPage();
   await page.goto(origin+"/tools/my-profile");
   assert.equal(await page.locator("#age option").count(),101);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.selectOption("#age",String(age));await page.getByRole("button",{name:"Lanjutkan"}).click();
   if(age===16){await page.getByRole("heading",{name:"Akses tidak tersedia"}).waitFor({timeout:5000});await page.goto(origin+"/");await page.getByRole("heading",{name:"Akses tidak tersedia"}).waitFor({timeout:5000});}
   else{await page.getByRole("heading",{name:"Fixture app home"}).waitFor({timeout:5000});}
   await context.close();
  }
 }
 console.log("Mobile browser: 320/390/768 × 16/17 passed");
}finally{await browser.close();server.close();}
