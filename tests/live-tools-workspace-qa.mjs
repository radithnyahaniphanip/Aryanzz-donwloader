import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";

const modulePath=process.env.PLAYWRIGHT_MODULE||"/tmp/aryanzz-qa/node_modules/playwright/index.mjs";
const {chromium}=await import(pathToFileURL(modulePath).href);
const base=String(process.env.WORKER_URL||"").replace(/\/+$/,"");
const expectedCommit=String(process.env.EXPECTED_COMMIT||"").trim().toLowerCase().slice(0,8);
const screenshotDir=process.env.QA_SCREENSHOT_DIR||"/tmp/aryanzz-workspace-qa";
assert.ok(base,"WORKER_URL is required");
assert.match(expectedCommit,/^[0-9a-f]{8}$/,"EXPECTED_COMMIT must identify the PR head");
mkdirSync(screenshotDir,{recursive:true});

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let release=null,lastReleaseError=null;
for(let attempt=0;attempt<90;attempt++){
 try{
  const response=await fetch(base+"/release.json?workspace-qa="+Date.now(),{cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(response.ok){
   const data=await response.json();
   if(data.preview===true&&String(data.commit||"").toLowerCase().startsWith(expectedCommit)){release=data;break;}
   lastReleaseError=new Error("Preview is serving "+String(data.commit||"unknown")+" (preview="+String(data.preview)+")");
  }else lastReleaseError=new Error("Preview release manifest returned HTTP "+response.status);
 }catch(error){lastReleaseError=error;}
 await sleep(4000);
}
assert.ok(release,"Cloudflare branch Preview did not update to PR commit "+expectedCommit+": "+String(lastReleaseError?.message||"unknown error"));
console.log("PASS isolated Cloudflare Preview is current: "+release.buildId+" ("+release.commit+").");

const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const results=[];
const runtimeErrors=[];
const pendingResources=new Map();
const viewports=[
 {name:"desktop",width:1440,height:960,mobile:false,scale:1},
 {name:"mobile",width:390,height:844,mobile:true,scale:2}
];
const screenshots=new Set(["shiro-aryanzz","video-editor-studio","photo-studio","code-to-apk","pdf-text-tools","mp4-ke-mp3-converter","sticker-maker","100-tools-lab","aryanzz-creator-studio","library","membership-aryanzz"]);

try{
  const localContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});
  try{
   const localPage=await localContext.newPage();
   await localPage.route("**/api/**",route=>route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({ok:true})}));
   await localPage.goto(base+"/tools/batch-file-renamer",{waitUntil:"domcontentloaded",timeout:40000});
   const renameFiles=localPage.locator("#v1ltRenameFiles");
   await renameFiles.waitFor({state:"visible",timeout:20000});
   await localPage.evaluate(()=>window.aryanzzAuthReady);
   assert.equal(await localPage.locator("#aryAuthGate").isVisible(),false,"fresh guest must not get unsolicited signup on the local renamer");
   const long="a".repeat(130);
   await renameFiles.setInputFiles([{name:long+".txt",mimeType:"text/plain",buffer:Buffer.from("One")},{name:long.toUpperCase()+".TXT",mimeType:"text/plain",buffer:Buffer.from("Two")}]);
   assert.match(await localPage.locator("#v1ltRenameList").innerText(),/-2\.TXT/);
   const [zip]=await Promise.all([localPage.waitForEvent("download"),localPage.locator("#v1ltRenameExport").click()]);
   assert.match(zip.suggestedFilename(),/\.zip$/);
   assert.equal(await zip.failure(),null);
   console.log("PASS fresh mobile guest renamed long duplicate filenames and downloaded ZIP without signup.");
  }finally{await localContext.close();}

 for(const viewport of viewports){
  const context=await browser.newContext({
   viewport:{width:viewport.width,height:viewport.height},
   deviceScaleFactor:viewport.scale,
   isMobile:viewport.mobile,
   hasTouch:viewport.mobile
  });
  const page=await context.newPage();
  // Bypass the worker for fresh-page QA without Playwright injecting a
  // navigator.serviceWorker read into opaque-origin editor previews.
  const pageCDP=await context.newCDPSession(page);
  await pageCDP.send("Network.setBypassServiceWorker",{bypass:true});
  await page.addInitScript(()=>{
   window.__amsCaptureSize=null;window.__amsClipCalls=0;
   const capture=HTMLCanvasElement.prototype.captureStream;
   if(typeof capture==="function")HTMLCanvasElement.prototype.captureStream=function(...args){
    if(this.id==="amsCanvas")window.__amsCaptureSize={width:this.width,height:this.height,fps:Number(args[0])||0};
    return capture.apply(this,args);
   };
   const clip=CanvasRenderingContext2D.prototype.clip;
   CanvasRenderingContext2D.prototype.clip=function(...args){
    if(this.canvas?.id==="amsCanvas")window.__amsClipCalls++;
    return clip.apply(this,args);
   };
  });
  page.setDefaultTimeout(20000);
  page.on("pageerror",error=>runtimeErrors.push({viewport:viewport.name,url:page.url(),message:String(error?.message||error).slice(0,240)}));
  page.on("console",message=>{if(message.type()==="error")runtimeErrors.push({viewport:viewport.name,url:page.url(),message:"console: "+message.text().slice(0,240)});});
  page.on("request",request=>pendingResources.set(request.url(),request.resourceType()));
  page.on("requestfinished",request=>pendingResources.delete(request.url()));
  page.on("response",response=>{if(response.request().resourceType()==="script"&&response.status()>=400)runtimeErrors.push({viewport:viewport.name,url:response.url(),message:"script HTTP "+response.status()});});
  page.on("requestfailed",request=>{
   pendingResources.delete(request.url());
   runtimeErrors.push({viewport:viewport.name,url:request.url(),message:"requestfailed: "+String(request.failure()?.errorText||"unknown").slice(0,180)});
  });
  // This is a visual-only test: never invoke account, membership, payment,
  // provider, or download APIs while checking page layout and route handling.
  await page.route("**/api/**",route=>route.fulfill({
   status:200,
   contentType:"application/json",
   body:JSON.stringify({ok:true,results:[],items:[],data:[]})
  }));

  const creatorEntry=await page.goto(base+"/tools/aryanzz-motion-studio",{waitUntil:"domcontentloaded",timeout:30000});
  assert.equal(creatorEntry?.status(),200,viewport.name+" standalone Creator Studio entry must return HTTP 200");
  assert.equal(new URL(page.url()).pathname,"/tools/aryanzz-creator-studio",viewport.name+" old Motion Studio URL must redirect to Creator Studio");
  await page.locator("#amsTracks .ams-track-row").first().waitFor({state:"visible",timeout:15000});
  assert.equal(await page.locator("#amsTracks .ams-track-row").count(),8,viewport.name+" standalone editor must initialize eight editing tracks");
  assert.equal(await page.locator("#toolGrid").count(),0,viewport.name+" standalone editor must not render the Downloader catalogue");
  await page.screenshot({path:screenshotDir+"/"+viewport.name+"-creator-studio-standalone.png",animations:"disabled"});

  await page.locator("[data-ams-tab=photo]").click();
  await page.locator("#amsPhotoWorkspace #imageTools").waitFor({state:"visible",timeout:15000});
  await page.locator("[data-ams-tab=audio]").click();
  await page.locator("#amsAudioPick").waitFor({state:"visible",timeout:10000});
  await page.locator("[data-ams-tab=stickers]").click();
  await page.locator("#amsStickerWorkspace #emoteCanvas").waitFor({state:"visible",timeout:15000});
  assert.equal(await page.locator("#motionStudio iframe, #aryAuthGate").count(),0,viewport.name+" local Creator editors must not import a legacy iframe or auth dialog");
  await page.locator("[data-ams-tab=video]").click();
  console.log("PASS "+viewport.name+" standalone Creator Studio opens and initializes from the legacy route.");
  
  const homeResponse=await page.goto(base+"/",{waitUntil:"commit",timeout:30000});
  const homeBody=await homeResponse?.text().catch(()=> "");
  console.log("HOME_RESPONSE",JSON.stringify({
   status:homeResponse?.status()??null,
   url:homeResponse?.url()||page.url(),
   contentType:homeResponse?.headers()["content-type"]||"",
   title:await page.title().catch(()=> ""),
   bodyStart:String(homeBody||"").slice(0,700),
   hasToolGrid:String(homeBody||"").includes('id="toolGrid"')
  }));
  assert.ok(homeResponse&&homeResponse.status()===200,"Preview home route must return HTTP 200");
  assert.match(homeResponse.headers()["content-type"]||"",/text\/html/i,"Preview home route must return HTML");
  if(!String(homeBody||"").includes('id="toolGrid"')){
   console.error("HOME_HTML_MISSING_TOOL_GRID",JSON.stringify({url:page.url(),bodyStart:String(homeBody||"").slice(0,1600),runtimeErrors:runtimeErrors.slice(-25)}));
   throw new Error("Preview root HTML does not contain the ARYANZZ tool catalogue.");
  }
  try{await page.locator("#toolGrid").waitFor({state:"attached",timeout:20000});}
  catch(error){
   console.error("HOME_DOM_DIAGNOSTICS",JSON.stringify({url:page.url(),runtimeErrors:runtimeErrors.slice(-35)}));
   throw error;
  }
  console.log("HOME_DOMCONTENTLOADED",JSON.stringify({url:page.url(),runtimeErrors:runtimeErrors.slice(-8)}));
  const firstToolWait=await Promise.race([
   page.locator("#toolGrid .tool").first().waitFor({state:"attached",timeout:12000}).then(()=>({ok:true})).catch(error=>({ok:false,error:String(error?.message||error).slice(0,300)})),
   sleep(15000).then(()=>({ok:false,error:"Node watchdog: first tool card did not attach within 15 seconds"}))
  ]);
  if(!firstToolWait.ok){
   console.error("HOME_DOM_DIAGNOSTICS",JSON.stringify({
    url:page.url(),htmlToolClassCount:String(homeBody||"").split('class="tool').length-1,
    hasToolGrid:String(homeBody||"").includes('id="toolGrid"'),
    domToolCount:await page.locator("#toolGrid .tool").count().catch(()=>-1),
    domGridStart:await page.locator("#toolGrid").evaluate(el=>el.innerHTML.slice(0,1200)).catch(()=>"<missing>"),
    pendingResources:[...pendingResources.entries()].filter(([,type])=>type==="script"||type==="stylesheet").slice(0,25),
    runtimeErrors:runtimeErrors.slice(-35)
   }));
   throw new Error("Tool catalogue did not initialize: "+firstToolWait.error);
  }
  const cardCountWait=await Promise.race([
   page.waitForFunction(()=>[...document.querySelectorAll("#toolGrid .tool")].filter(card=>card.dataset.toolRoute).length>=40,null,{timeout:30000}).then(()=>({ok:true})).catch(error=>({ok:false,error:String(error?.message||error).slice(0,300)})),
   sleep(35000).then(()=>({ok:false,error:"Node watchdog: tool route registration exceeded 35 seconds"}))
  ]);
  if(!cardCountWait.ok){
   console.error("TOOL_GRID_DIAGNOSTICS",JSON.stringify({url:page.url(),runtimeErrors:runtimeErrors.slice(-30)}));
   throw new Error("Tool route registry did not initialize: "+cardCountWait.error);
  }
  console.log("HOME_TOOL_CATALOG_READY",await page.locator("#toolGrid .tool").count());
  const cards=await page.locator("#toolGrid .tool").evaluateAll(nodes=>nodes.map(card=>({
   slug:card.dataset.toolRoute||"",
   title:card.querySelector("b")?.textContent?.trim()||"",
   description:card.querySelector("small")?.textContent?.trim()||"",
   panelId:card.dataset.panel||"",
   toolId:card.dataset.v1ltOpen||"",
   guideId:card.dataset.guideOpen||""
  })).filter(item=>item.slug));
  assert.equal(cards.length,45,"The visible catalogue must register all 45 dedicated routes.");
  assert.equal(new Set(cards.map(item=>item.slug)).size,45,"Dedicated route slugs must be unique.");

  // Verify every server route without booting a fresh browser page 90 times.
  // The browser then exercises each route through the real popstate restoration
  // controller on both desktop and mobile.
  const routeResponses=[];
  for(let offset=0;offset<cards.length;offset+=9){
   const batch=await Promise.all(cards.slice(offset,offset+9).map(async card=>{
    const response=await fetch(base+"/tools/"+card.slug,{redirect:"follow",signal:AbortSignal.timeout(20000)});
    return {slug:card.slug,status:response.status,contentType:response.headers.get("content-type")||"",framePolicy:response.headers.get("content-security-policy")||"",xFrame:response.headers.get("x-frame-options")||""};
   }));
   routeResponses.push(...batch);
  }
  assert.equal(routeResponses.length,45,"All 45 dedicated server routes must be probed.");
  assert.ok(routeResponses.every(item=>item.status===200&&item.contentType.toLowerCase().includes("text/html")),
   "Every dedicated route must return its own HTML app shell: "+JSON.stringify(routeResponses.filter(item=>item.status!==200||!item.contentType.toLowerCase().includes("text/html"))));
  const photoRoute=routeResponses.find(item=>item.slug==="photo-studio");
  assert.ok(photoRoute?.framePolicy.includes("frame-ancestors 'self'"),"Photo Studio must allow embedding only from the same ARYANZZ origin");
  assert.equal(photoRoute?.xFrame,"SAMEORIGIN","Dedicated editor pages must retain same-origin clickjacking protection");

  const authGate=page.locator("#aryAuthGate");
  if(await authGate.isVisible().catch(()=>false)){
   const close=page.locator("#aryAuthClose");
   if(await close.isVisible().catch(()=>false)){
    await close.click();
    await authGate.waitFor({state:"hidden",timeout:10000});
   }
  }
  // Simulate an entitled client only for layout inspection. Every /api request
  // is stubbed above, so this cannot create a real account or grant server access.
  await page.waitForFunction(()=>Boolean(window.ARYANZZMembership),null,{timeout:15000});
  await page.evaluate(()=>{
   if(window.ARYANZZMembership)window.ARYANZZMembership.canAccess=()=>true;
  });

  const registeredRoutes=await page.evaluate(()=>window.ARYANZZWorkspaceNavigation?.listRoutes()||[]);
  assert.equal(registeredRoutes.length,45,viewport.name+" route API must register all 45 dedicated workspaces.");
  assert.deepEqual(registeredRoutes.map(item=>item.slug).sort(),cards.map(item=>item.slug).sort(),viewport.name+" route API and visible catalogue must stay in sync.");
  for(const card of cards){
   console.log("ROUTE_QA_START",viewport.name,card.slug);
   const opened=await page.evaluate(slug=>window.ARYANZZWorkspaceNavigation?.openRoute(slug,"replace")===true,card.slug);
   assert.ok(opened,viewport.name+" "+card.slug+" route registry could not open its own workspace.");
   if(card.slug==="aryanzz-creator-studio")await page.locator("#amsApp").waitFor({state:"attached",timeout:15000});
   await page.waitForFunction(expected=>{
    const root=document.getElementById("toolsArea");
    const panel=root?.querySelector(":scope > .panel.active");
    if(document.body.dataset.aryToolSlug!==expected.slug||!panel||panel.hidden)return false;
    if(expected.toolId){
     const subtool=panel.querySelector(".v1lt-view:not([hidden])");
     return document.body.dataset.aryToolId===expected.toolId&&subtool?.dataset.v1ltView===expected.toolId;
    }
    return true;
   },{slug:card.slug,toolId:card.toolId},{timeout:10000});

   const snapshot=await page.evaluate(()=> {
    const root=document.getElementById("toolsArea");
    const panel=root?.querySelector(":scope > .panel.active");
    const rect=panel?.getBoundingClientRect();
    const cssLink=document.querySelector('link[rel="stylesheet"][href*="workspace-identities.css"]');
    const script=document.querySelector('script[src*="workspace-identities.js"]');
    return {
     title:document.title,
     description:document.querySelector('meta[name="description"]')?.content||"",
     slug:document.body.dataset.aryToolSlug||"",
     theme:root?.dataset.aryToolTheme||"",
     layout:root?.dataset.aryToolLayout||"",
     view:root?.dataset.view||"",
     panel:panel?.id||"",
     toolId:document.body.dataset.aryToolId||"",
     subtool:panel?.querySelector(".v1lt-view:not([hidden])")?.dataset.v1ltView||"",
     panelWidth:rect?.width||0,
     scrollWidth:document.documentElement.scrollWidth,
     viewportWidth:innerWidth,
     accent:getComputedStyle(root).getPropertyValue("--ary-identity-accent").trim(),
     surface:getComputedStyle(root).getPropertyValue("--ary-identity-surface").trim(),
     browserTheme:document.querySelector('meta[name="theme-color"]')?.content||"",
     cssLoaded:!!cssLink,
     jsLoaded:!!script,
     canonical:document.querySelector('link[rel="canonical"]')?.href||""
    };
   });
   assert.equal(snapshot.slug,card.slug,viewport.name+" "+card.slug+" route identity mismatch");
   assert.ok(snapshot.title.startsWith(card.title+" · ARYANZZ"),viewport.name+" "+card.slug+" page title metadata mismatch: "+snapshot.title);
   assert.equal(snapshot.description,card.description.slice(0,155),viewport.name+" "+card.slug+" page description metadata mismatch");
   assert.ok(snapshot.theme,viewport.name+" "+card.slug+" has no visual identity theme");
   if(card.slug!=="aryanzz-creator-studio")assert.match(snapshot.layout,/^(focus|console|gallery|desk|dashboard)$/,viewport.name+" "+card.slug+" must use a dedicated layout family");
   assert.ok(snapshot.accent,viewport.name+" "+card.slug+" has no theme accent token");
   assert.ok(snapshot.surface&&snapshot.browserTheme===snapshot.surface,viewport.name+" "+card.slug+" Android browser chrome does not match its workspace theme");
   assert.equal(snapshot.panel,card.panelId||"allTools",viewport.name+" "+card.slug+" opened the wrong panel");
   if(card.toolId){
    assert.equal(snapshot.toolId,card.toolId,viewport.name+" "+card.slug+" selected the wrong subtool");
    assert.equal(snapshot.subtool,card.toolId,viewport.name+" "+card.slug+" did not open its own subtool view");
   }
   assert.ok(snapshot.panelWidth>0,viewport.name+" "+card.slug+" active panel is not visible");
   assert.ok(snapshot.cssLoaded&&snapshot.jsLoaded,viewport.name+" "+card.slug+" identity assets are missing");
   assert.ok(snapshot.scrollWidth<=snapshot.viewportWidth+4,viewport.name+" "+card.slug+" horizontal overflow: "+snapshot.scrollWidth+"px > "+snapshot.viewportWidth+"px");
   assert.equal(new URL(snapshot.canonical).pathname,"/tools/"+card.slug,viewport.name+" "+card.slug+" canonical URL mismatch");
   if(card.slug==="library"){
    await page.locator("#aryLibrarySearch").waitFor({state:"visible",timeout:10000});
    await page.evaluate(()=>{
     const api=window.ARYANZZLibrary;
     if(!api)throw new Error("Pustaka module did not initialize.");
     api.saveHistory({url:"https://example.com/aryanzz-qa-video.mp4",name:"Sample Video",platform:"YouTube",type:"video",at:Date.now()});
     api.saveHistory({url:"https://example.com/aryanzz-qa-photo.jpg",name:"Sample Photo",platform:"Local",type:"image",at:Date.now()+1});
     api.toggleFavorite({url:"https://example.com/aryanzz-qa-video.mp4",name:"Sample Video",platform:"YouTube",type:"video"});
    });
    assert.equal(await page.locator("#aryLibraryHistoryCount").innerText(),"2",viewport.name+" Pustaka must save media history.");
    assert.equal(await page.locator("#aryLibraryFavoriteCount").innerText(),"1",viewport.name+" Pustaka must save favorites.");
    await page.locator("#aryLibrarySearch").fill("Sample Video");
    assert.equal(await page.locator("#historyList .ary-library-item").count(),1,viewport.name+" Pustaka search must filter history.");
    await page.locator("#aryLibraryClearSearch").click();
    const clearedLibrarySearch=await page.evaluate(()=>({query:document.getElementById("aryLibrarySearch")?.value,rows:[...document.querySelectorAll("#historyList .ary-library-item")].map(row=>({mediaType:row.dataset.mediaType,text:row.textContent}))}));
    console.log("LIBRARY_SEARCH_CLEARED",viewport.name,JSON.stringify(clearedLibrarySearch));
    await page.waitForFunction(()=>document.querySelectorAll("#historyList .ary-library-item").length===2,null,{timeout:5000});
    await page.locator("#aryLibraryMediaFilter").selectOption("image");
    await page.waitForFunction(()=>document.querySelectorAll("#historyList .ary-library-item").length===1,null,{timeout:5000});
    const libraryFilterDiagnostics=await page.evaluate(()=>({
     selected:document.getElementById("aryLibraryMediaFilter")?.value,
     query:document.getElementById("aryLibrarySearch")?.value,
     history:window.ARYANZZLibrary?.readHistory?.().map(item=>({url:item.url,type:item.type,mediaType:item.mediaType,ext:item.ext,name:item.name,title:item.title})),
     rows:[...document.querySelectorAll("#historyList .ary-library-item")].map(row=>({mediaType:row.dataset.mediaType,text:row.textContent}))
    }));
    console.log("LIBRARY_FILTER_DIAGNOSTICS",viewport.name,JSON.stringify(libraryFilterDiagnostics));
    assert.equal(await page.locator("#historyList .ary-library-item").count(),1,viewport.name+" Pustaka media filter must isolate images.");
    await page.locator("#aryLibraryClearSearch").click();
    await page.locator("#aryLibraryFavoriteTab").click();
    assert.equal(await page.locator("#favoriteList .ary-library-item").count(),1,viewport.name+" Pustaka favorite tab must render saved items.");
    await page.evaluate(()=>Object.defineProperty(navigator,"clipboard",{
     configurable:true,value:{writeText:async text=>{window.__aryLibraryCopied=text}}
    }));
    const libraryCopy=page.locator("#favoriteList .ary-library-item button[aria-label='Salin tautan']").first();
    await libraryCopy.click();
    await page.waitForFunction(()=>document.querySelector("#favoriteList button[aria-label='Tautan disalin']")?.textContent==="✓");
    assert.ok(await page.evaluate(()=>String(window.__aryLibraryCopied||"").startsWith("https://")),viewport.name+" Copy action writes a valid media URL.");
    const [libraryBackup]=await Promise.all([
     page.waitForEvent("download",{timeout:15000}),
     page.locator("#aryLibraryExport").click()
    ]);
    assert.equal(await libraryBackup.failure(),null,viewport.name+" Pustaka export must finish downloading.");
    assert.match(libraryBackup.suggestedFilename(),/ARYANZZ-Pustaka-.*\.json$/);
    await page.locator("#aryLibraryImport").setInputFiles({
     name:"aryanzz-library-qa.json",mimeType:"application/json",
     buffer:Buffer.from(JSON.stringify({format:"aryanzz-library-backup",version:1,history:[{name:"Missing URL"},{url:"/not-a-media-link",name:"Relative URL"},{url:"https://example.com/aryanzz-imported.mp4",name:"Imported Video",type:"video"},{url:"https://example.com/aryanzz-imported.mp4",name:"Duplicate"}],favorites:[]}))
    });
    await page.waitForFunction(()=>document.getElementById("aryLibraryBackupStatus")?.textContent.includes("Berhasil memulihkan"),null,{timeout:10000});
    assert.equal(await page.locator("#aryLibraryHistoryCount").innerText(),"3",viewport.name+" Pustaka import must merge a restored item.");
   }
   results.push({viewport:viewport.name,slug:card.slug,theme:snapshot.theme,accent:snapshot.accent,surface:snapshot.surface,panel:snapshot.panel});

   console.log("ROUTE_QA_PASS",viewport.name,card.slug);
   if(screenshots.has(card.slug)){
    await page.screenshot({path:screenshotDir+"/"+viewport.name+"-"+card.slug+".png",animations:"disabled"});
   }
   if(card.slug==="aryanzz-creator-studio"){
    await page.locator("[data-ams-tab=video]").click();
    await page.locator("#amsTracks .ams-track-row").first().waitFor({state:"attached",timeout:15000});
    assert.equal(await page.locator("#amsTracks .ams-track-row").count(),8,viewport.name+" Motion Studio must render all eight editing tracks");
    await page.locator("#amsAddTitle").click();
    await page.locator("#amsAddEffect").click();
    assert.equal(await page.locator("#amsTracks .ams-clip").count(),2,viewport.name+" Motion Studio title and effect actions must create real timeline clips");
    assert.equal(await page.locator("#amsTracks .ams-clip-trim-left").count(),2,viewport.name+" Motion Studio clips must expose trim-in handles");
    assert.equal(await page.locator("#amsTracks .ams-clip-trim-right").count(),2,viewport.name+" Motion Studio clips must expose trim-out handles");
    if(viewport.name==="mobile"){
     const flow=await page.evaluate(()=>{
      const top=selector=>document.querySelector(selector)?.getBoundingClientRect().top??-1;
      const tabs=[...document.querySelectorAll("#motionStudio .ams-app-tabs button")].map(node=>node.getBoundingClientRect());
      return {
       preview:top("#motionStudio .ams-preview-column"),
       timeline:top("#motionStudio .ams-timeline-panel"),
       firstFrame:top("#amsPreviewStage")+scrollY,
       firstTimeline:top("#amsTimelineScroll")+scrollY,
       height:innerHeight,
       toolbar:top("#motionStudio .ams-commandbar"),
       media:top("#motionStudio .ams-media-library"),
       inspector:top("#motionStudio .ams-inspector"),
       viewport:innerWidth,
       document:document.documentElement.scrollWidth,
       tabsInside:tabs.every(rect=>rect.left>=0&&rect.right<=innerWidth+2),
       toolbarFits:(()=>{const bar=document.querySelector("#motionStudio .ams-commandbar");return !!bar&&bar.scrollWidth<=bar.clientWidth+1;})()
      };
     });
     assert.ok(flow.preview>=0&&flow.timeline>flow.preview&&flow.media>flow.timeline&&flow.inspector>flow.media,
      "Mobile Creator Studio must show preview, timeline, media library, then clip inspector: "+JSON.stringify(flow));
     assert.ok(flow.firstFrame<230&&flow.firstTimeline<flow.height&&flow.toolbar>flow.timeline,
      "Phone opening view must show canvas and timeline before the edit toolbar: "+JSON.stringify(flow));
     assert.ok(flow.document<=flow.viewport+2&&flow.tabsInside&&flow.toolbarFits,
      "Mobile Creator Studio must not clip tabs or overflow horizontally: "+JSON.stringify(flow));
    }
   }
   if(card.slug==="photo-studio"){
    await page.locator("#imageFilterPreset").waitFor({state:"visible",timeout:15000});
    await page.locator("#imageOverlayText").waitFor({state:"visible"});
    await page.locator("#imageSticker").waitFor({state:"visible"});
    await page.locator("#imageFrame").waitFor({state:"visible"});
   }
  }
  // Open the two flagship editors as real cold-start direct URLs as well.
  for(const slug of ["aryanzz-creator-studio","photo-studio"]){
   // The editor used to be shared as Motion Studio; old links must cold-start the renamed workspace.
   const entrySlug=slug==="aryanzz-creator-studio"?"aryanzz-motion-studio":slug;
   const direct=await page.goto(base+"/tools/"+entrySlug,{waitUntil:"commit",timeout:30000});
   assert.ok(direct&&direct.status()===200,viewport.name+" "+slug+" cold-start direct URL must return HTTP 200");
   await page.waitForFunction(expected=>document.body.dataset.aryToolSlug===expected&&document.querySelector(expected==="aryanzz-creator-studio"?"#motionStudio.active":"#toolsArea>.panel.active"),slug,{timeout:15000});
   if(slug==="aryanzz-creator-studio"){
    assert.equal(new URL(page.url()).pathname,"/tools/aryanzz-creator-studio",viewport.name+" legacy Motion Studio link must resolve to the canonical Creator Studio URL");
    await page.locator("#amsTracks .ams-track-row").first().waitFor({state:"attached",timeout:15000});
    await page.locator("#amsPreviewEmpty").waitFor({state:"visible",timeout:5000});
    const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAACAAAAAYCAIAAAAUMWhjAAAAMklEQVR42mP8fzqIgRSgvDqLJPVMDDQGoxaMWjBqwXCwgFGpbM9oEI1aMGrBqAUDbQEA6rQE1xT1N68AAAAASUVORK5CYII=","base64");
    const chooserPromise=page.waitForEvent("filechooser");
    await page.locator("#amsEmptyImport").click();
    const chooser=await chooserPromise;
    await chooser.setFiles({name:"qa-still.png",mimeType:"image/png",buffer:png});
    await page.waitForFunction(()=>document.querySelectorAll("#amsTracks .ams-clip").length>=1,null,{timeout:15000});
    await page.locator("#amsPreviewEmpty").waitFor({state:"hidden",timeout:5000});
    await page.locator("#amsTracks .ams-clip").first().click();
    await page.locator("#amsFitMode").selectOption("contain");
    await page.locator("#amsMaskShape").selectOption("circle");
    await page.waitForFunction(()=>window.__amsClipCalls>0,null,{timeout:10000});
    assert.equal(await page.locator("#amsFitMode").inputValue(),"contain",viewport.name+" Motion Studio must apply the contain fit mode");
    assert.equal(await page.locator("#amsMaskShape").inputValue(),"circle",viewport.name+" Motion Studio must apply the circular layer mask");
    if(viewport.name==="desktop"){
     await page.locator("#amsTrimOut").fill("0.2");
     await page.locator("#amsExportResolution").selectOption("720");
     assert.equal(await page.locator("#amsExportResolution option[value=\"2160\"]").count(),1,"Motion Studio must retain the 4K export option.");
     await page.locator("#amsExportFps").selectOption("24");
     await page.locator("#amsExportQuality").selectOption("4");
     await page.locator("#amsExportFormat").selectOption("webm");
     const videoExport=page.waitForEvent("download",{timeout:60000});
     await page.locator("#amsExport").click();
     const videoDownload=await videoExport;
     assert.equal(await videoDownload.failure(),null,viewport.name+" Motion Studio export must finish saving in Chromium");
     assert.match(videoDownload.suggestedFilename(),/\.webm$/i,viewport.name+" Motion Studio must export a real WebM file");
     const captureSize=await page.evaluate(()=>window.__amsCaptureSize);
     assert.deepEqual(captureSize,{width:1280,height:720,fps:24},viewport.name+" Motion Studio must export a real 720p WebM file at the selected frame rate.");
 
    }else{
     assert.equal(await page.locator("#amsExportResolution option[value=\"2160\"]").count(),1,"Mobile Motion Studio must expose the 4K export option");
    }
    await page.locator("#amsAddTitle").click();
    await page.locator("#amsAddEffect").click();
    assert.equal(await page.locator("#amsTracks .ams-track-row").count(),8,viewport.name+" Motion Studio must render all eight editing tracks");
    assert.equal(await page.locator("#amsTracks .ams-clip").count(),3,viewport.name+" importing media, adding a title and adding an effect must create three real timeline clips");
    assert.equal(await page.locator("#amsTracks .ams-clip-trim-left").count(),3,viewport.name+" Motion Studio clips must expose trim-in handles");
    assert.equal(await page.locator("#amsTracks .ams-clip-trim-right").count(),3,viewport.name+" Motion Studio clips must expose trim-out handles");
    await page.locator("#amsProjectName").fill("Motion Studio QA");
    if(viewport.mobile)await page.locator("#amsProjectMenuToggle").click();
    await page.locator("#amsSave").click();
    await page.waitForFunction(()=>document.querySelector("#amsStatus")?.textContent==="Project tersimpan");
    await page.reload({waitUntil:"commit",timeout:30000});
    if(viewport.mobile)await page.locator("#amsProjectMenuToggle").click();
    await page.locator("#amsLoad").click();
    await page.locator("#amsProjectList").getByRole("button",{name:"Open",exact:true}).click();
    await page.waitForFunction(()=>document.querySelector("#amsStatus")?.textContent==="Project dibuka");
    const reopenedTracks=await page.locator("#amsTracks .ams-clip").evaluateAll(clips=>clips.map(clip=>clip.dataset.track).sort());
    assert.deepEqual(reopenedTracks,["FX1","T1","V1"],viewport.name+" reopening a project must preserve effect, title, and media clips.");
   }else{
    await page.waitForFunction(()=>Boolean(window.aryanzzAuthReady),null,{timeout:15000});
    await page.evaluate(async()=>{await window.aryanzzAuthReady;});
    assert.equal(await page.locator("#aryAuthGate").isVisible(),false,viewport.name+" Photo Studio must not interrupt a local edit with unsolicited signup");
    // Reject a corrupt image, then verify a known-good 32 × 24 PNG imports in the same session.
    await page.locator("#imageStudioFile").setInputFiles({name:"qa-corrupt.png",mimeType:"image/png",buffer:Buffer.from("not-a-real-png")});
    await page.waitForFunction(()=>document.getElementById("imageEditorStatus")?.textContent.includes("Gagal membuka gambar"),null,{timeout:15000});
    await page.locator("#imageStudioFile").setInputFiles({name:"qa-photo.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAACAAAAAYCAIAAAAUMWhjAAAAMklEQVR42mP8fzqIgRSgvDqLJPVMDDQGoxaMWjBqwXCwgFGpbM9oEI1aMGrBqAUDbQEA6rQE1xT1N68AAAAASUVORK5CYII=","base64")});
    await page.waitForFunction(()=>document.getElementById("imageEditorEmpty")?.hidden===true&&document.getElementById("imageEditorStatus")?.textContent.includes("Gambar siap diedit"),null,{timeout:15000});
    await page.locator("#imageFilterPreset").selectOption("cinema");
    await page.locator("#imageOverlayText").fill("ARYANZZ QA");
    await page.locator("#imageSticker").selectOption("★");
    await page.locator("#imageFrame").selectOption("white");
    const [download]=await Promise.all([
     page.waitForEvent("download",{timeout:15000}),
     page.locator("#imageExport").click({timeout:10000})
    ]).catch(async error=>{
     console.error("PHOTO_EXPORT_DIAGNOSTICS",viewport.name,await page.evaluate(()=>({
      status:document.getElementById("imageEditorStatus")?.textContent,
      guestGate:document.getElementById("aryAuthGate")?.className,
      exportDisabled:document.getElementById("imageExport")?.disabled,
      currentPath:location.pathname
     })));
     throw error;
    });
    assert.equal(await download.failure(),null,viewport.name+" Photo Studio must finish saving the export");
    assert.match(download.suggestedFilename(),/\.(png|jpe?g|webp)$/i,viewport.name+" Photo Studio export must produce an image file");
   }
   if(screenshots.has(slug))await page.screenshot({path:screenshotDir+"/"+viewport.name+"-"+slug+".png",animations:"disabled"});
  }
  if(!viewport.mobile){
   const notificationPage=await context.newPage();
   await notificationPage.goto(base+"/",{waitUntil:"domcontentloaded"});
   const authGate=notificationPage.locator("#aryAuthGate");
   if(await authGate.isVisible()){
    await notificationPage.locator("#aryAuthClose").click();
    await authGate.waitFor({state:"hidden",timeout:10000});
   }
   const privacyNav=notificationPage.locator('nav.nav button[data-nav="privacy"]');
   await privacyNav.waitFor({state:"visible",timeout:15000});
   await privacyNav.scrollIntoViewIfNeeded();
   await privacyNav.click();
   await notificationPage.locator("#privacy").waitFor({state:"visible",timeout:15000});
   const refreshSecurity=notificationPage.locator("#aryPrivacyRefreshSecurity");
   if(await refreshSecurity.isVisible())await refreshSecurity.click();
   const notificationButton=notificationPage.locator("nav.nav .ary-desktop-notif-trigger");
   const notificationState=await notificationPage.evaluate(()=>{const button=document.querySelector("nav.nav .ary-desktop-notif-trigger"),nav=document.querySelector("nav.nav");if(!button||!nav)return null;const b=button.getBoundingClientRect(),n=nav.getBoundingClientRect(),style=getComputedStyle(button);return {innerWidth,bodyView:document.body.dataset.view,display:style.display,visibility:style.visibility,hidden:button.hidden,button:{left:b.left,right:b.right,top:b.top,bottom:b.bottom,width:b.width,height:b.height},nav:{top:n.top,bottom:n.bottom,scrollTop:nav.scrollTop,scrollHeight:nav.scrollHeight,clientHeight:nav.clientHeight}};});
   console.log("DESKTOP_NOTIFICATION_PREVIEW_STATE",JSON.stringify(notificationState));
   await notificationPage.evaluate(()=>window.aryanzzShowPanel?.("home"));
   await notificationPage.locator("#home").waitFor({state:"visible",timeout:10000});
   await notificationButton.scrollIntoViewIfNeeded();
   await notificationButton.click();
   await notificationPage.locator("#aryNotifications").waitFor({state:"visible",timeout:15000});
   console.log("PASS desktop notification trigger remains accessible after Privacy refresh.");
   await notificationPage.close();
  }
  await context.close();
  console.log("PASS "+viewport.name+": 45 tool routes, identities, metadata, responsive panels, and live Photo/Motion editing interactions.");
 }

 const accents=new Map();
 for(const result of results.filter(item=>item.viewport==="desktop")){
  const key=result.accent;
  if(!accents.has(key))accents.set(key,[]);
  accents.get(key).push(result.slug);
 }
 const shared=[...accents.entries()].filter(([,slugs])=>slugs.length>1);
 assert.equal(shared.length,0,"Every dedicated tool should resolve to its own accent token: "+JSON.stringify(shared));
 assert.equal(new Set(results.filter(item=>item.viewport==="desktop").map(item=>item.theme)).size,45,
  "Every tool must resolve to one of 45 unique visual themes.");
 assert.equal(new Set(results.filter(item=>item.viewport==="desktop").map(item=>item.surface)).size,45,
  "Every tool must use a distinct mobile browser-chrome surface color.");

 const navContext=await browser.newContext({viewport:{width:1280,height:900}});
 const navPage=await navContext.newPage();
 const navCDP=await navContext.newCDPSession(navPage);
 await navCDP.send("Network.setBypassServiceWorker",{bypass:true});
 await navPage.route("**/api/**",route=>route.fulfill({
  status:200,
  contentType:"application/json",
  body:JSON.stringify({ok:true,results:[],items:[],data:[]})
 }));
 await navPage.goto(base+"/tools",{waitUntil:"commit",timeout:30000});
 await navPage.waitForFunction(()=>Boolean(window.aryanzzAuthReady),null,{timeout:15000});
 await navPage.evaluate(async()=>{await window.aryanzzAuthReady;});
 const guestClose=navPage.locator("#aryAuthClose");
 if(await guestClose.isVisible())await guestClose.click();
 await navPage.locator("#toolGrid .tool").first().waitFor({state:"visible",timeout:20000});
 const first=await navPage.locator("#toolGrid .tool").first().getAttribute("data-tool-route");
 assert.ok(first,"Tools catalogue card did not expose its route");
 await navPage.locator("#toolGrid .tool").first().click();
 await navPage.waitForFunction(slug=>location.pathname==="/tools/"+slug&&document.body.dataset.aryToolSlug===slug,first,{timeout:15000});
 await navPage.evaluate(()=>history.back());
 await navPage.waitForFunction(()=>location.pathname==="/tools"&&document.body.dataset.view==="tools",{timeout:15000});
 await navPage.locator("#aryGuideOverlay").waitFor({state:"hidden",timeout:5000});
 await navPage.evaluate(()=>history.forward());
 await navPage.waitForFunction(slug=>location.pathname==="/tools/"+slug&&document.body.dataset.aryToolSlug===slug,first,{timeout:15000});
 await navContext.close();
 console.log("PASS browser back/forward and card navigation preserve dedicated tool routes.");

 assert.equal(runtimeErrors.length,0,"Uncaught browser errors: "+JSON.stringify(runtimeErrors.slice(0,12)));
 console.log("PASS no uncaught browser JavaScript errors across "+results.length+" desktop/mobile page loads.");
 console.log("WORKSPACE_QA_RESULT "+JSON.stringify({
  preview:base,
  commit:release.commit,
  buildId:release.buildId,
  routes:45,
  viewports:["desktop","mobile"],
  pageLoads:results.length,
  uniqueThemes:new Set(results.filter(item=>item.viewport==="desktop").map(item=>item.theme)).size,
  uniqueAccentTokens:accents.size,
  uniqueSurfaceTokens:new Set(results.filter(item=>item.viewport==="desktop").map(item=>item.surface)).size,
  screenshots:[...screenshots].flatMap(slug=>viewports.map(view=>view.name+"-"+slug+".png"))
 }));
}finally{
 await browser.close();
}
