import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFileSync,existsSync} from "node:fs";
import {resolve,extname} from "node:path";
const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT||"playwright");
const pub=resolve("public"), types={".html":"text/html;charset=utf-8",".js":"text/javascript",".css":"text/css",".svg":"image/svg+xml",".json":"application/json"};
const html=readFileSync(resolve(pub,"index.html"),"utf8").replaceAll("__ARYANZZ_VERSION__","2.0.9800");
const server=createServer((req,res)=>{
 const u=new URL(req.url,"http://fixture.test"),p=u.pathname;
 if(p.startsWith("/api/")){res.writeHead(200,{"content-type":"application/json"}).end(JSON.stringify({ok:true,loginReady:true,registrationReady:true,socialProviders:{google:true}}));return}
 if(p==="/"||p==="/api/ui/latest"||p==="/tools"||p.startsWith("/tools/")){res.writeHead(200,{"content-type":"text/html;charset=utf-8"}).end(html);return}
 const f=resolve(pub,p.slice(1));if(!f.startsWith(pub+"/")||!existsSync(f)){res.writeHead(404).end();return}
 try{res.writeHead(200,{"content-type":types[extname(f)]||"application/octet-stream"}).end(readFileSync(f))}catch{res.writeHead(404).end()}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.ARYANZZ_TAP_CHROME||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
 const c=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true});
 const page=await c.newPage();let release;const navGate=new Promise(r=>release=r);
 await page.route("**/*",async route=>{const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();if(u.pathname==="/workspace-navigation.js")await navGate;return route.continue()});
 await page.goto(origin+"/tools/my-profile",{waitUntil:"commit"});await page.locator("#aryRouteBoot").waitFor({state:"visible",timeout:15000});
 assert(await page.locator("html[data-ary-route-pending]").count());
 await page.locator("#home").waitFor({state:"hidden"});assert.equal(await page.locator("nav.nav").isVisible(),false);
 release();await page.locator("#aryCompactProfile").waitFor({state:"visible",timeout:20000});
 assert.equal(await page.locator("#aryRouteBoot").isVisible(),false);assert.equal(await page.locator("#home").isVisible(),false);assert.equal(await page.locator("html[data-ary-route-pending]").count(),0);
 assert.equal(new URL(page.url()).pathname,"/tools/my-profile");
 await page.reload({waitUntil:"domcontentloaded"});await page.locator("#aryCompactProfile").waitFor({state:"visible"});assert.equal(await page.locator("#home").isVisible(),false);
 await page.locator('nav [data-nav="home"]').click();await page.locator("#home").waitFor({state:"visible"});assert.equal(await page.locator("#aryRouteBoot").isVisible(),false);
 await page.goto(origin+"/tools/my-profile?embed=1",{waitUntil:"domcontentloaded"});await page.locator("#aryCompactProfile").waitFor({state:"visible"});assert.equal(new URL(page.url()).searchParams.get("embed"),"1");
 console.log("PASS embedded route preserves embed query; delayed mobile deep-route first paint never presents Home, then opens Profile, preserves Profile on reload and explicit Home navigation.");
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
