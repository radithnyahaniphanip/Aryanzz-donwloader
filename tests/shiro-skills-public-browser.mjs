import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { chromium } from "playwright";
import { PERSONAL_SKILLS } from "../src/ai-tool-config.js";
import { handleAIStudio } from "../src/ai-studio.js";

const read=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
const skills=PERSONAL_SKILLS.filter(x=>x.source);
const browser=await chromium.launch();
try{
  assert.equal(skills.length,7);
  const h=await read("public/index.html");
  await assert.rejects(access(new URL("../public/shiro-skills.html",import.meta.url)),{code:"ENOENT"});
  const origin="https://guest-skills.test";
  const p=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,reducedMotion:"reduce"});
  const mutations=[];
  await p.route("**/*",async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin)return route.abort();
   if(route.request().method()!=="GET"){mutations.push(url.pathname);return route.abort();}
   if(url.pathname==="/")return route.fulfill({status:200,contentType:"text/html",body:h.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,"")});
   if(url.pathname.endsWith(".css")){
    const base=resolve("public"),f=resolve(base,"."+url.pathname);
    if(f.startsWith(base+sep)){
     try{return route.fulfill({status:200,contentType:"text/css",body:await readFile(f,"utf8")});}catch{}
    }
   }
   return route.fulfill({status:404,body:""});
  });
  await p.goto(origin);
  assert.equal(await p.locator('a[href="/shiro-skills.html"]').count(),0);
  await p.goto(origin+"/?open=shiro");
  for(const path of ["public/workspace-navigation.js","public/ai-registration-gate.js"])
   await p.addScriptTag({content:await read(path)});
  const gate=p.getByRole("region",{name:"Akun ARYANZZ diperlukan"});
  await gate.waitFor();
  assert.equal(await p.locator("#aryAiSend").isDisabled(),true);
  assert.equal(await gate.getByRole("link",{name:/7 Skills Shiro/}).count(),0);
  const register=gate.getByRole("button",{name:"Daftar akun",exact:true});
  const login=gate.getByRole("button",{name:"Sudah punya akun? Masuk",exact:true});
  await p.evaluate(()=>{window.mockAccountOpens=[];window.ARYANZZAccount={open:mode=>window.mockAccountOpens.push(mode)};});
  await register.tap();
  await login.tap();
  assert.deepEqual(await p.evaluate(()=>window.mockAccountOpens),["register","login"]);
  const oldGuide=await p.goto(origin+"/shiro-skills.html");
  assert.equal(oldGuide.status(),404);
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
  console.log("PASS guest Shiro at 393px: no public guides, signup and login remain actionable, no account writes.");
}finally{await browser.close();}
