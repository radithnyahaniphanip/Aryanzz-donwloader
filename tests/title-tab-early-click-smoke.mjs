import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const html=read("public/index.html"),controller=read("public/v674.js");
const markup=read("public/early-activation.js");
const finish=controller.match(/if\(b\)\{\s*const pending=b\.dataset\.pendingActivation[\s\S]*?\n\}/)?.[0];
assert.ok(markup&&finish,"Early input and controller handoff must both exist");
const earlyAsset=html.indexOf('<script src="/early-activation.js?');
assert.ok(earlyAsset>=0&&earlyAsset<html.indexOf('<script src="/v674.js?'),"External early-activation must load before the deferred title controller");
assert.ok(controller.indexOf('b?.addEventListener("click",selectTitleMode)')<controller.indexOf(finish));
for(const via of ["touch","mouse","keyboard"]){
 for(const later of [null,"downloadLinkMode","downloadPlaylistMode"]){
  const pendingListeners=new Map(),b={dataset:{},parentElement:{addEventListener:(k,fn)=>pendingListeners.set(k,fn)}};
  const status={hidden:true,textContent:""};
  const retry={hidden:true,addEventListener(){}};
  const $=id=>id==="downloadTitleMode"?b:id==="aryTitleActivationStatus"?status:id==="aryTitleRetry"?retry:null;
  runInNewContext(markup,{document:{getElementById:$},window:{addEventListener(){}},setTimeout:()=>1,clearTimeout(){}});
  const click=id=>pendingListeners.get("click")({target:{closest:()=>({id})},pointerType:via});
  click("downloadTitleMode");
  assert.equal(b.dataset.pendingActivation,"true");
  assert.equal(status.hidden,false);
  // Repeating the same action before readiness still activates the mode once.
  click("downloadTitleMode");if(later)click(later);
  let activations=0;
  runInNewContext(finish,{b,$,selectTitleMode:()=>{activations++}});
  assert.equal(activations,later?0:1);
  assert.equal(b.dataset.pendingActivation,undefined);
  assert.equal(b.dataset.controlReady,"true");
  assert.equal(status.hidden,true);
  click("downloadTitleMode");
  assert.equal(b.dataset.pendingActivation,undefined);
 }
}
console.log("PASS: early title input is consumed once after readiness; later Link/Playlist cancels stale input.");

for(const scenario of ["slow","asset-error-before-click","asset-error-after-click","cancel"]){
 const events=new Map(),timers=new Map(),controllerNode={},unrelated={};
 const b={dataset:{},parentElement:{addEventListener:(k,fn)=>events.set(k,fn)}};
 const retry={hidden:true,addEventListener(){}};
 const status={hidden:true,textContent:""}, input={value:"https://example.test/owned.mp4"}, result={id:"untouched"};
 const $=id=>({downloadTitleMode:b,aryTitleActivationStatus:status,aryTitleController:controllerNode,aryTitleRetry:retry,url:input,downloadResult:result})[id];
 let next=0;
 runInNewContext(markup,{document:{getElementById:$},window:{addEventListener:(k,fn)=>events.set(k,fn)},
  setTimeout:(fn,delay)=>{assert.equal(delay,8000);timers.set(++next,fn);return next;},clearTimeout:id=>timers.delete(id)});
 const click=id=>events.get("click")({target:{closest:()=>({id})}});
 const error=target=>events.get("error")({target});
 if(scenario==="asset-error-before-click")error(controllerNode);
 click("downloadTitleMode");
 click("downloadTitleMode");
 if(scenario==="slow"){
  assert.equal(timers.size,1);
  error(unrelated);assert.equal(status.textContent,"Menyiapkan Cari judul…");
  timers.get(1)();
  assert.match(status.textContent,/lebih lama dari biasanya/);
  assert.equal(retry.hidden,true,"A timeout alone must never offer asset retry");
  let replayed=0;
  runInNewContext(finish,{b,$,selectTitleMode:()=>{replayed++;}});
  assert.equal(replayed,1,"Late successful controller still consumes the earlier action once");
  assert.equal(status.hidden,true);
 }else if(scenario==="cancel"){
  click("downloadLinkMode");error(controllerNode);
  assert.equal(status.hidden,true);assert.equal(status.textContent,"");
  assert.equal(timers.size,0);assert.equal(b.dataset.pendingActivation,undefined);
 }else{
  if(scenario==="asset-error-after-click"){error(unrelated);assert.equal(status.textContent,"Menyiapkan Cari judul…");error(controllerNode);}
  assert.match(status.textContent,/Cari judul belum bisa dimuat/);
  assert.equal(retry.hidden,false,"An exact script element error offers one explicit retry");
  assert.equal(timers.size,0);
 }
 assert.equal(input.value,"https://example.test/owned.mp4");
 assert.equal(result.id,"untouched");
}
console.log("PASS: bounded notice, exact script failure, unrelated error immunity, late recovery, and untouched media input.");


{
 const events=new Map(),timers=new Map(),scripts=[];
 const title={dataset:{},parentElement:{addEventListener:(type,fn)=>events.set("tab:"+type,fn)}};
 const status={hidden:true,textContent:""},retry={hidden:true,addEventListener:(type,fn)=>events.set("retry:"+type,fn)};
 const v674={getAttribute:()=>"/v674.js?v=2.0.7521"};
 const $=id=>({downloadTitleMode:title,aryTitleActivationStatus:status,aryTitleRetry:retry,aryTitleController:v674})[id];
 let i=0;
 runInNewContext(markup,{
  document:{getElementById:$,createElement:()=>({addEventListener(){}}),head:{append:script=>scripts.push(script)}},
  window:{addEventListener:(type,fn)=>events.set(type,fn)},location:{href:"https://aryanzz.test/",origin:"https://aryanzz.test"},URL,
  setTimeout:fn=>{timers.set(++i,fn);return i;},clearTimeout:id=>timers.delete(id)
 });
 const tab=id=>events.get("tab:click")({target:{closest:()=>({id})}});
 tab("downloadTitleMode");events.get("error")({target:v674});
 assert.equal(retry.hidden,false);
 events.get("retry:click")();
 assert.equal(scripts.length,1);assert.equal(scripts[0].src,"https://aryanzz.test/v674.js?v=2.0.7521");
 assert.equal(retry.hidden,true);
 tab("downloadLinkMode");tab("downloadTitleMode");
 assert.equal(timers.size,1,"A hanging retry remains bounded across tab changes");
 [...timers.values()][0]();
 assert.match(status.textContent,/Cari judul belum bisa dimuat/);
 events.get("retry:click")();
 assert.equal(scripts.length,1,"Switching tabs cannot reset the one-retry limit");
}

if(process.env.ARYANZZ_TAP_PLAYWRIGHT){
 // Test-only, offline routing. Supply an existing Playwright installation and Chromium
 // binary; the fixture holds the controller resource until after the trusted event.
 const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT);
 const path=await import("node:path"), fs=await import("node:fs");
 const {fileURLToPath}=await import("node:url");
 const assets=fileURLToPath(new URL("../public/",import.meta.url));
 const browser=await chromium.launch({executablePath:process.env.ARYANZZ_TAP_CHROME||undefined,headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  for(const via of ["touch","mouse","keyboard"]){
   const ctx=await browser.newContext({viewport:{width:393,height:852},isMobile:via==="touch",hasTouch:via==="touch",serviceWorkers:"block"});
   try{
    const page=await ctx.newPage(),events=[];
    await page.exposeBinding("aryanzzFirstTapTest",(_,ev)=>events.push(ev));
    await page.addInitScript(()=>document.addEventListener("click",e=>{
     if(e.target?.closest("#downloadTitleMode"))window.aryanzzFirstTapTest({trusted:e.isTrusted,pointer:e.pointerType});
    },true));
    let release;
    const gate=new Promise(resolve=>release=resolve);
    await ctx.route("**/*",async route=>{
     const url=new URL(route.request().url());
     if(url.hostname!=="fixture.aryanzz.test")return route.abort();
     if(url.pathname==="/v674.js")await gate;
     const file=path.join(assets,url.pathname==="/"?"index.html":url.pathname);
     if(fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
     return route.fulfill({status:404,contentType:"application/json",body:"{}"});
    });
    try{
     await page.goto("https://fixture.aryanzz.test/",{waitUntil:"commit"});
     const title=page.locator("#downloadTitleMode");
     assert.equal(await title.getAttribute("aria-selected"),"false");
     assert.equal(await page.evaluate(()=>typeof window.aryanzzFindAudioByTitle),"undefined");
     if(via==="touch")await title.tap({timeout:8000});
     else if(via==="mouse")await title.click({timeout:8000});
     else await title.press("Enter",{timeout:8000});
     assert.equal(await title.getAttribute("data-pending-activation"),"true");
     assert.equal(await title.getAttribute("aria-selected"),"false");
     assert.equal(await page.locator("#aryTitleActivationStatus").textContent(),"Menyiapkan Cari judul…");
    }finally{release();}
    await page.waitForFunction(()=>document.querySelector("#downloadTitleMode").getAttribute("aria-selected")==="true");
    assert.equal(await page.locator("#titleModePanel").isVisible(),true);
    assert.equal(await page.locator("#aryWorkspaceHeadline").textContent(),"Cari media dari judul");
    assert.equal(await page.locator("#aryTitleActivationStatus").isVisible(),false);
    assert.equal(events.length,1,"No second or synthetic click is needed");
    assert.equal(events[0].trusted,true);
    if(via!=="keyboard")assert.equal(events[0].pointer,via);
    console.log("PASS real Chromium delayed-controller "+via);
   }finally{await ctx.close();}
  }
  for(const scenario of ["first-fails-then-recovers","partial-execution"]){
   const ctx=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,serviceWorkers:"block"});
   try{
    const page=await ctx.newPage(),requests=[];
    let release;
    const gate=new Promise(resolve=>release=resolve);
    await ctx.route("**/*",async route=>{
     const url=new URL(route.request().url());
     if(url.hostname!=="fixture.aryanzz.test")return route.abort();
     if(url.pathname==="/v674.js"){
      requests.push(url.href);
      if(requests.length===1){
       await gate;
       if(scenario==="first-fails-then-recovers")return route.abort("failed");
       // Simulate an asset that loaded and partially executed but never became ready.
       return route.fulfill({status:200,contentType:"application/javascript",body:'document.body.dataset.partialTitleController="true";'});
      }
     }
     const file=path.join(assets,url.pathname==="/"?"index.html":url.pathname);
     if(fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
     return route.fulfill({status:404,contentType:"application/json",body:"{}"});
    });
    try{
     await page.goto("https://fixture.aryanzz.test/",{waitUntil:"commit"});
     const input=page.locator("#url"),status=page.locator("#aryTitleActivationStatus"),retry=page.locator("#aryTitleRetry"),title=page.locator("#downloadTitleMode");
     await input.fill("https://example.test/owned.mp4");
     await title.tap();
     assert.equal(await status.textContent(),"Menyiapkan Cari judul…");
     assert.equal(await retry.isVisible(),false);
     release();
     if(scenario==="partial-execution"){
      await page.getByText("Cari judul lebih lama dari biasanya.",{exact:false}).waitFor({state:"visible",timeout:12000});
      assert.equal(await page.locator("body").getAttribute("data-partial-title-controller"),"true");
      assert.equal(await retry.isVisible(),false);
      await title.tap();
      assert.equal(requests.length,1);
      assert.equal(await input.inputValue(),"https://example.test/owned.mp4");
      console.log("PASS real Chromium never retries a partially executed controller or timer expiry");
      continue;
     }
     await retry.waitFor({state:"visible",timeout:6000});
     assert.match(await status.textContent(),/Cari judul belum bisa dimuat/);
     assert.equal(requests.length,1,"Do not fetch again without the user's action");
     assert.equal(await input.inputValue(),"https://example.test/owned.mp4");
     await retry.tap();
     await page.locator("#titleModePanel").waitFor({state:"visible",timeout:6000});
     assert.equal(await title.getAttribute("aria-selected"),"true");
     assert.equal(await input.inputValue(),"https://example.test/owned.mp4");
     assert.equal(await retry.isVisible(),false);
     assert.equal(await status.isVisible(),false);
     assert.deepEqual(requests,[requests[0],requests[0]],"Retry once with the identical versioned same-origin URL");
     assert.equal(page.url(),"https://fixture.aryanzz.test/","No reload or navigation");
     console.log("PASS real Chromium explicit one-shot script recovery preserves existing link and activates title");
    }finally{release();}
   }finally{await ctx.close();}
  }
 }finally{await browser.close();}
}
