import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { chromium } from "playwright";
import { PERSONAL_SKILLS } from "../src/ai-tool-config.js";
import { handleAIStudio } from "../src/ai-studio.js";

const read=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
const skills=PERSONAL_SKILLS.filter(x=>x.source);
const browser=await chromium.launch();
try{
 if(process.argv.includes("--live")){
  // Fresh browser; public site only. No session/account credentials or POSTs leave this fixture.
  const origin="https://aryanzz-donwloader.aryanz.workers.dev";
  const p=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,serviceWorkers:"block"});
  await p.route("**/*", route=>route.request().method()==="GET"?route.continue():route.abort());
  try{
   const r=await p.goto(origin+"/?open=shiro",{waitUntil:"domcontentloaded",timeout:18000});
   const gate=p.locator("#aiStudio .ary-ai-access-gate");
   const visible=await gate.waitFor({state:"visible",timeout:6500}).then(()=>true,()=>false);
   if(!visible){
    const tools=p.getByRole("button",{name:/Alat/}).filter({visible:true}).first();
    if(await tools.isVisible())await tools.click({timeout:3500}).catch(()=>{});
    const shiro=p.getByRole("button",{name:/Shiro ARYANZZ AI utama/}).first();
    if(await shiro.isVisible())await shiro.click({timeout:3500}).catch(()=>{});
   }
   const page=await p.evaluate(()=>({build:document.querySelector('script[src*="ai-plugin-hub"]')?.src,
    view:document.body.dataset.view,shiro:!document.querySelector("#aiStudio")?.hidden,
    gate:Array.from(document.querySelectorAll(".ary-ai-access-gate")).some(x=>!x.hidden&&x.getClientRects().length),
    mutatorVisible:Array.from(document.querySelectorAll("#aryAiPlugins")).some(x=>!x.hidden&&x.getClientRects().length)}));
   console.log("CURRENT PUBLIC MOBILE (read-only)",JSON.stringify({http:r?.status(),...page}));
  }catch(err){console.log("CURRENT PUBLIC MOBILE unavailable",String(err.message).slice(0,330));}
 } else {
  assert.equal(skills.length,7);
  const h=await read("public/index.html"), standalone=await read("public/shiro-skills.html");
  assert.ok(!/<script\b|<form\b|<iframe\b/i.test(standalone),"Public directory is inert");
  const origin="https://guest-skills.test";
  const p=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,reducedMotion:"reduce"});
  const mutations=[];
  await p.route("**/*",async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin)return route.abort();
   if(route.request().method()!=="GET"){mutations.push(url.pathname);return route.abort();}
   if(url.pathname==="/")return route.fulfill({status:200,contentType:"text/html",body:h.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,"")});
   if(url.pathname==="/shiro-skills.html")return route.fulfill({status:200,contentType:"text/html",body:standalone});
   if(url.pathname.endsWith(".css")){
    const base=resolve("public"),f=resolve(base,"."+url.pathname);
    if(f.startsWith(base+sep)){
     try{return route.fulfill({status:200,contentType:"text/css",body:await readFile(f,"utf8")});}catch{}
    }
   }
   return route.fulfill({status:404,body:""});
  });
  const catalog=async()=>{
   await p.getByRole("heading",{name:"7 Skills Shiro ARYANZZ",exact:true}).waitFor();
   for(const item of skills){
    assert.ok(await p.getByRole("heading",{name:item.name,exact:true}).isVisible());
    assert.equal(await p.getByRole("link",{name:"Sumber GitHub: "+item.name,exact:true}).getAttribute("href"),item.source);
   }
   assert.equal(await p.getByRole("link",{name:/Sumber GitHub:/}).count(),7);
   assert.equal(await p.locator("button,input,textarea,form").count(),0);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  };
  await p.goto(origin);
  await p.getByRole("link",{name:"Lihat 7 Skills Shiro ARYANZZ"}).tap();
  await catalog();
  await p.goto(origin+"/?open=shiro");
  for(const path of ["public/workspace-navigation.js","public/ai-registration-gate.js"])
   await p.addScriptTag({content:await read(path)});
  const gate=p.getByRole("region",{name:"Akun ARYANZZ diperlukan"});
  await gate.waitFor();
  assert.equal(await p.locator("#aryAiSend").isDisabled(),true);
  await gate.getByRole("link",{name:"Lihat 7 Skills Shiro tanpa login"}).tap();
  await catalog();
  assert.deepEqual(mutations,[]);

  // No account state is made public by the directory.
  const unauthEnv={AUTH_DB:{prepare(){throw Error("Anonymous request must not read personal state");}}};
  for(const method of ["GET","POST"]){
   const res=await handleAIStudio(new Request(origin+"/api/ai/tools/skills",{method,headers:{origin}}),unauthEnv);
   assert.equal(res.status,401);
   const result=await res.json();
   assert.equal(result.code,"AI_LOGIN_REQUIRED");
   assert.equal(result.state,undefined);
  }
  console.log("PASS public Shiro Skills: seven pinned read-only guides via homepage and guest gate at 393px; no writes or auth/AI access bypass.");
 }
}finally{await browser.close();}
