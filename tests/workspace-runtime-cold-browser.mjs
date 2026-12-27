import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,readFileSync} from "node:fs";
import {promisify} from "node:util";
import {resolve,extname} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {inlineReleaseTheme} from "../scripts/inline-release-theme.mjs";
import {inlineWorkspaceRuntime} from "../scripts/inline-workspace-runtime.mjs";
const root=fileURLToPath(new URL("../public/",import.meta.url));
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:"playwright");
const mime={".js":"text/javascript",".css":"text/css",".html":"text/html",".json":"application/json",".svg":"image/svg+xml",".webp":"image/webp"};
const source=readFileSync(resolve(root,"index.html"),"utf8");
const built=inlineWorkspaceRuntime(inlineReleaseTheme(source,root),root).replaceAll("__ARYANZZ_VERSION__","2.0.9990");
for(const name of ["workspace-layout.js","workspace-navigation.js"]){
 assert.ok(built.includes('data-ary-release-runtime="'+name+'"'));
 assert.ok(!new RegExp('<script[^>]*src=["\']/'+name.replace(".","\\.")).test(built));
}
const server=createServer(async(req,res)=>{try{
 const p=new URL(req.url,"http://fixture.invalid").pathname;
 if(p.startsWith("/api/")){
  let x={ok:true,items:[],results:[]};
  if(p==="/api/auth/config")x={ok:true,ready:true,socialProviders:{google:true,github:true,discord:true}};
  if(p==="/api/auth/me"||p==="/api/auth/guest/bootstrap")x={ok:true,user:{id:"ARY-QAFIX",role:"guest",age:24}};
  res.writeHead(200,{"content-type":"application/json"}).end(JSON.stringify(x));return;
 }
 const file=p==="/"||p.startsWith("/tools")?"index.html":p.slice(1);
 if(file==="index.html"){res.writeHead(200,{"content-type":"text/html"}).end(built);return;}
 const data=await promisify(readFile)(resolve(root,file));res.setHeader("content-type",mime[extname(file)]||"application/octet-stream");res.end(data);
}catch{res.writeHead(404).end()}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
const routes=[["allTools","tools","/tools"],["history","library","/tools/library"],["owner","owner","/tools/owner-profile"],["profile","profile","/tools/my-profile"],["home","home","/"],["membership","tool","/tools/membership-aryanzz"]];
try{
 for(const width of [320,360,390]){
  for(const fail of [false,true]){
   const ctx=await browser.newContext({viewport:{width,height:800},isMobile:true,hasTouch:true,serviceWorkers:"block"});
   try{
    await ctx.route("**/*",r=>{
     if(!r.request().url().startsWith(base))return r.abort();
     if(fail&&/\/workspace-(?:navigation|layout|tools)\.js(?:\?|$)/.test(r.request().url()))return r.abort();
     return r.continue();
    });
    const p=await ctx.newPage();
    await p.goto(base+"/tools/my-profile",{waitUntil:"domcontentloaded"});
    await p.waitForFunction(()=>document.body.dataset.view==="profile"&&!!window.ARYANZZWorkspaceNavigation);
    const check=async([id,view,path])=>{
     await p.waitForFunction(({id,view,path})=>document.body.dataset.view===view&&location.pathname===path&&document.querySelector(".nav [data-nav='"+id+"']").classList.contains("active"),{id,view,path});
     assert.equal(await p.locator(id==="home"?"#home":"#"+id).isVisible(),true);
    };
    for(const route of routes){await p.locator('.nav [data-nav="'+route[0]+'"]').click({timeout:8000});await check(route);}
    if(fail){assert.equal(await p.locator(".nav").getAttribute("data-ary-navigation-rescue"),"1");await p.locator('.nav [data-nav="home"]').click();await check(routes[4]);}
    else{await p.locator(".ary-tools-back").click();await check(routes[0]);}
    console.log("PASS inline workspace navigation "+width+" "+(fail?"blocked catalog/runtime assets":"healthy")+"; profile deep link, six menus, return route");
   }finally{await ctx.close();}
  }
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
