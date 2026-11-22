import assert from "node:assert/strict";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
const origin=process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev";
const expected=process.env.EXPECTED_BUILD_VERSION||"";
async function check(browser,label,width,height,mobile){
 const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile,serviceWorkers:"block"});
 const page=await ctx.newPage();
 try{
  await page.goto(origin+"/",{waitUntil:"domcontentloaded",timeout:90000});
  await page.locator("#url").waitFor({state:"visible",timeout:90000});
  if(expected)assert.equal(await page.locator('meta[name="aryanzz-build-id"]').getAttribute("content"),expected,"Stale build");
  await page.evaluate(()=>window.aryanzzShowPanel?.("aiStudio"));
  await page.locator("#aiStudio.active").waitFor({state:"visible",timeout:15000});
  const dims=await page.evaluate(()=>{
   const rect=id=>{const el=document.querySelector(id),r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
   return {panel:rect("#aiStudio"),header:rect("#aiStudio .ary-ai-topbar"),messages:rect("#aryAiMessages"),
     composer:rect("#aryAiForm"),nav:rect("nav.nav"),viewport:{w:innerWidth,h:innerHeight},
     scrollWidth:document.documentElement.scrollWidth,sidebar:rect("#aryAiSidebar")};
  });
  assert.ok(dims.panel.width>width*(width>=900?.60:.85),label+" AI panel does not fit available content width "+JSON.stringify(dims));
  assert.ok(dims.composer.width>Math.min(250,width*.57),label+" composer too narrow "+JSON.stringify(dims));
  assert.ok(width>=900||dims.composer.bottom<=dims.nav.y+5,label+" composer hidden behind bottom nav "+JSON.stringify(dims));
  assert.ok(dims.composer.y>dims.messages.y+90,label+" message area collapsed "+JSON.stringify(dims));
  assert.ok(dims.scrollWidth<=width+4,label+" horizontal overflow "+JSON.stringify(dims));
  assert.ok(dims.header.y>=-2&&dims.header.bottom<height*(width>=900?.65:.28),label+" AI header invisible "+JSON.stringify(dims));
  if(mobile&&width<900){
   await page.locator("#aryAiHistoryToggle").click();
   // The drawer slides in over 220ms; wait for CSS transition to finish.
   await page.waitForFunction(()=>{const el=document.querySelector("#aryAiSidebar");
     const r=el?.getBoundingClientRect();return !!r&&r.x>=-5&&r.width<innerWidth*.94;
   },null,{timeout:4000});
   const drawer=await page.locator("#aryAiSidebar").boundingBox();
   assert.ok(drawer&&drawer.x>=-5&&drawer.width<width*.94,label+" history drawer should be readable on phone");
   await page.locator("#aryAiShade").click({position:{x:width-20,y:80}});
  }
  await page.locator("#aryAiProfileOpen").click();
  await page.locator("#aryAiProfileDialog").waitFor({state:"visible",timeout:5000});
  assert.ok(await page.locator("#aryAiProfileStyle").isVisible(),label+" AI profile preferences missing");
  await page.locator("#aryAiProfileClose").click();
  await page.locator("#aryAiProfileDialog").waitFor({state:"hidden",timeout:5000});
  if(width===390){
   // Real browser verification of the previously reported blank APK preview.
   await page.evaluate(()=>window.aryanzzShowPanel?.("codeToApk"));
   await page.locator("#codeToApk.active").waitFor({state:"visible",timeout:10000});
   const interactive='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="background:#101b30;color:white"><h1>Game Test</h1><button id="play" onclick="document.getElementById(\'result\').textContent=\'OK - dimainkan\'">Main</button><output id="result">Siap</output></body></html>';
   await page.locator("#aryApkSource").fill(interactive);
   await page.locator("#aryApkPreviewBtn").click();
   const inside=page.frameLocator("#aryApkPreview");
   await inside.locator("#play").waitFor({state:"visible",timeout:12000});
   await inside.locator("#play").click();
   assert.equal(await inside.locator("#result").textContent(),"OK - dimainkan","Embedded APK preview must execute JavaScript");
   await page.locator("#aryApkExpand").click();
   const expanded=page.frameLocator("#aryApkPreviewFull");
   await expanded.locator("#play").waitFor({state:"visible",timeout:12000});
   await expanded.locator("#play").click();
   assert.equal(await expanded.locator("#result").textContent(),"OK - dimainkan","Expanded APK preview must execute JavaScript");
   await page.locator("#aryApkClosePreview").click();
   console.log("PASS HTML game inline and expanded previews actually run in browser");
  }
  console.log("PASS AI responsive "+label+" viewport "+width+"x"+height+
   " composerBottom="+Math.round(dims.composer.bottom)+" navTop="+Math.round(dims.nav.y));
 }finally{await ctx.close();}
}
const browser=await chromium.launch({headless:true});
try{
 await check(browser,"Android narrow",360,780,true);
 await check(browser,"Android standard",390,844,true);
 await check(browser,"Chrome desktop site",980,800,true);
 await check(browser,"Desktop",1366,900,false);
}finally{await browser.close();}
