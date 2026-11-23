/* Read-only browser E2E: run the real AI chat composer against mocked
 * authenticated API replies. This exercises chat -> image/video/voice/music
 * intent, progress completion/failure, account history and QA wallet display.
 * No real model, Cloudflare media generator, membership grant or payment is used.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {publicAiCatalog} from "../src/ai-models.js";
const path=process.env.PLAYWRIGHT_MODULE||"/tmp/aryanzz-qa/node_modules/playwright/index.mjs";
const {chromium}=await import(path.startsWith("/")?pathToFileURL(path).href:path);
const origin=String(process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/+$/,"");
const entitlement={tier:"max",period:"yearly",active:true,testOnly:true,
 expiresAt:Date.parse("2099-01-01T00:00:00Z")};
const catalog=publicAiCatalog(entitlement);
const prefix="ARYANZZ_MEDIA_V1:";
const sampleImage="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/Vf8AAAAASUVORK5CYII=";
const uuid=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const browser=await chromium.launch({headless:true});
async function run(viewport,mobile){
 const ctx=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,
  serviceWorkers:"block",deviceScaleFactor:mobile?2:1});
 const page=await ctx.newPage();
 // PR is still a Draft. Load its updated PWA/media scripts for browser QA,
 // rather than testing stale versions deployed on the public website.
 for(const script of ["update-manager","downloader"]){
  await page.route("**/"+script+".js?*",route=>route.fulfill({
   status:200,contentType:"application/javascript; charset=utf-8",
   body:readFileSync(new URL("../public/"+script+".js",import.meta.url),"utf8")
  }));
 }
 const calls=[],pageErrors=[],failed=[];
 let count=0,simulateFailure=null;
 page.on("pageerror",error=>pageErrors.push(String(error.stack||error.message||error).slice(0,550)));
 // The PR is a draft and not deployed to production: exercise the proposed
 // browser implementation in the actual public HTML without changing the live
 // site, replacing only its AI Studio client script from this checked-out PR.
 await page.route("**/ai-studio.js?*",route=>route.fulfill({status:200,
  contentType:"application/javascript; charset=utf-8",
  body:readFileSync(new URL("../public/ai-studio.js",import.meta.url),"utf8")}));
 await page.route("**/api/auth/guest/bootstrap",route=>route.fulfill({status:200,contentType:"application/json",
  body:JSON.stringify({ok:true,guest:true})}));
 await page.route("**/api/membership/me",route=>route.fulfill({status:200,contentType:"application/json",
  body:JSON.stringify({ok:true,membership:{tier:"free",status:"free"}})}));
 await page.route("**/api/ai/**",async route=>{
  const req=route.request(),url=new URL(req.url()),key=url.pathname.split("/").at(-1);
  if(req.method()==="GET"){
   const data=key==="status"?{ok:true,ready:true,videoEnabled:true,voiceEnabled:true,musicEnabled:true,
     providers:{auto:true,aryanzz:true,openai:false,anthropic:false,gemini:false}}
    :key==="wallet"?{ok:true,balance:900,trialCredits:900,realCredits:600,membership:entitlement,
      catalog,moderation:{warnings:0,blocked:false},free:{remaining:10,max:10}}
    :key==="settings"?{ok:true,model:"hourfix",effort:"low",provider:"aryanzz",
      providers:{auto:true,aryanzz:true},membership:"max"}
    :key==="threads"?{ok:true,threads:[]}:{ok:true};
   return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify(data)});
  }
  const body=req.postDataJSON?.()||{};
  // Test runner is the sole provider of mocked responses. No POST goes live.
  calls.push({key,body});
  if(key!=="chat"&&!["image","video","voice","music"].includes(key))
   return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({ok:true})});
  await new Promise(r=>setTimeout(r,250));
  if(key===simulateFailure){
   failed.push(key);
   return route.fulfill({status:502,contentType:"application/json",
    body:JSON.stringify({ok:false,code:"AI_"+key.toUpperCase()+"_UNAVAILABLE",
      category:"CAPACITY",creditsRefunded:true,error:"Penyedia sedang sibuk. Kredit uji dikembalikan."})});
  }
  count++;
  const threadId=body.threadId||uuid(1000),requestPrompt=String(body.prompt||body.text||body.message||"");
  const history={saved:true,threadId,userMessageId:uuid(2000+count),
   message:{id:uuid(3000+count),role:"assistant",createdAt:Date.now(),
    content:prefix+JSON.stringify({kind:key,url:key==="image"?"":"https://cdn.example.test/qa-"+key+(key==="video"?".mp4":".mp3"),
       prompt:requestPrompt,createdAt:Date.now(),permanent:false})}};
  const base={ok:true,credits:900,model:"hourfix",spent:1,
   history,engine:"qa/mock-"+key};
  const data=key==="chat"?{
   ok:true,threadId,userMessageId:uuid(2000+count),
   message:{id:uuid(3000+count),role:"assistant",createdAt:Date.now(),content:"Jawaban baru untuk "+requestPrompt},
   credits:900,model:"hourfix",provider:"aryanzz",engine:"mock-text",sources:[],toolSuggestions:[]
  }:key==="image"?{...base,image:sampleImage,format:"png"}:
   key==="video"?{...base,video:"https://cdn.example.test/qa-video.mp4",format:"mp4"}:
   {...base,audio:"https://cdn.example.test/qa-"+key+".mp3",format:"mp3"};
  return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify(data)});
 });
 try{
  await page.goto(origin+"/",{waitUntil:"domcontentloaded",timeout:90000});
  await page.locator("#url").waitFor({state:"visible",timeout:60000});
  await page.evaluate(()=>window.aryanzzShowPanel?.("aiStudio"));
  await page.locator("#aiStudio.active").waitFor({state:"visible",timeout:10000});
  await page.waitForFunction(()=>document.querySelector("#aryAiBalance")?.textContent==="900",null,{timeout:15000});
  const trialLine=await page.locator("#aryAiMemberStatus").innerText();
  assert.match(trialLine,/Saldo biasa \(600 Credits\) aman/i,"QA UI must label ordinary credits as protected");
  assert.ok(!trialLine.includes("1500 Credits"),"Do not add real wallet to spendable QA credits");
  const tests=[
   {kind:"image",text:"Buat gambar kucing putih dengan topi biru"},
   {kind:"video",text:"Buat video kucing bermain 5 detik 9:16"},
   {kind:"voice",text:"Bacakan ini: Halo semua, selamat datang!"},
   {kind:"music",text:"Buat musik original instrumental bernuansa hujan"},
   {kind:"chat",text:"Apa perbedaan awan dan kabut?"}
  ];
  for(const scenario of tests){
   await page.locator("#aryAiMode").selectOption("chat");
   await page.locator("#aryAiPrompt").fill(scenario.text);
   const before=calls.length;
   await page.locator("#aryAiSend").click();
   await page.waitForFunction(()=>document.querySelector("#aryAiSend")?.disabled===false,null,{timeout:15000});
   const latest=calls.slice(before).find(x=>["chat","image","video","voice","music"].includes(x.key));
   assert.equal(latest?.key,scenario.kind,"Incorrect unified intent routing: "+scenario.text);
   if(scenario.kind==="voice")assert.equal(latest.body.text,"Halo semua, selamat datang!");
   if(scenario.kind==="video")assert.equal(latest.body.duration,5);
   if(scenario.kind==="image")assert.equal(latest.body.prompt,scenario.text);
   if(scenario.kind!=="chat"){
    const lastProgress=page.locator("#aryAiMessages .ary-ai-progress-percent").last();
    await lastProgress.waitFor({state:"visible",timeout:10000});
    assert.equal(await lastProgress.textContent(),"100%","Successful "+scenario.kind+" should reach 100%");
    assert.ok(await page.locator("#aryAiMessages .ary-ai-message.is-assistant img, #aryAiMessages .ary-ai-message.is-assistant video, #aryAiMessages .ary-ai-message.is-assistant audio").count()>0,
     "Media player or image should appear after "+scenario.kind);
   }else{
    assert.match(await page.locator("#aryAiMessages").innerText(),/Jawaban baru untuk Apa perbedaan awan dan kabut/);
   }
   await page.locator("#aryAiNewTop").click();
  }
  // Explicit failure: no 100% and composer restores original prompt.
  simulateFailure="video";
  const badPrompt="Buat video kucing tersenyum 5 detik";
  await page.locator("#aryAiMode").selectOption("chat");
  await page.locator("#aryAiPrompt").fill(badPrompt);
  const previousProgress=await page.locator("#aryAiMessages .ary-ai-progress-percent").count();
  await page.locator("#aryAiSend").click();
  await page.waitForFunction(()=>document.querySelector("#aryAiStatus")?.dataset.error==="true",null,{timeout:15000});
  const progress=page.locator("#aryAiMessages .ary-ai-progress-percent").last();
  assert.ok(await page.locator("#aryAiMessages .ary-ai-progress-percent").count()>previousProgress);
  assert.notEqual(await progress.textContent(),"100%","Failed generator must never show 100%");
  assert.equal(await page.locator("#aryAiPrompt").inputValue(),badPrompt,"Retry prompt must remain after failure");
  assert.deepEqual(failed,["video"]);
  assert.ok(calls.every(x=>x.key!=="payment"),"Never reach real payments");
  console.log("[ARYANZZ_UNIFIED_MEDIA_UI] "+JSON.stringify({
   viewport:viewport.width+"x"+viewport.height,verifiedModes:tests.map(x=>x.kind),
   voiceScriptPreserved:true,videoDurationPreserved:true,
   successProgress100:true,failureProgressNever100:true,
   trialCreditsDisplayed:900,paidCreditsProtected:600,apiMode:"mocked-only",
   paidMediaGeneration:0,pageErrors:pageErrors.slice(0,5)}));
 }finally{await ctx.close();}
}
try{
 await run({width:390,height:844},true);
 await run({width:1366,height:900},false);
 console.log("PASS ARYANZZ unified composer AI media mock E2E, QA wallet segregation, progress and failures");
}finally{await browser.close();}
