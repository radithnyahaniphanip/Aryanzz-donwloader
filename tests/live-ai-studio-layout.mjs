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
  // A brand-new visitor gets an account invitation asynchronously after
  // authentication and guest bootstrap. This is a public AI layout test,
  // not an account-signup test. Wait for real initialization and dismiss the
  // optional invitation using its visible Close control, never a force click.
  await page.waitForFunction(()=>Boolean(window.ARYANZZAccount&&window.aryanzzAuthUser?.id),
    null,{timeout:30000});
  await page.evaluate(async()=>{await window.aryanzzAuthReady;await window.aryanzzGuestReady;});
  const account=await page.evaluate(()=>({id:window.aryanzzAuthUser?.id||"",role:window.aryanzzAuthUser?.role||""}));
  assert.match(account.id,/^ARY-[A-Z0-9]{10}$/,label+" expected a valid guest identity");
  if(await page.locator("#aryAuthGate").isVisible()){
    assert.equal(account.role,"guest",label+" unexpected member login overlay");
    await page.locator("#aryAuthClose").click();
    await page.locator("#aryAuthGate").waitFor({state:"hidden",timeout:10000});
    console.log("PASS "+label+" public AI visitor dismissed the first-visit signup invitation.");
  }
  if(expected)assert.equal(await page.locator('meta[name="aryanzz-build-id"]').getAttribute("content"),expected,"Stale build");
  await page.evaluate(()=>window.aryanzzShowPanel?.("aiStudio"));
  await page.locator("#aiStudio.active").waitFor({state:"visible",timeout:15000});
  // Real guest UI is locked before any private AI interaction.
  await page.locator("#aiStudio .ary-ai-access-gate").waitFor({state:"visible",timeout:15000});
  assert.ok(await page.locator("#aiStudio .ary-ai-access-card").isVisible(),
   label+" guests must see the AI registration gate");
  assert.ok(await page.locator("#aiStudio .ary-ai-access-card button").count()>=2,
   label+" gate should offer registration and login");
  // The real guest gate and server-side lock were verified above. Hide only
  // this overlay for subsequent member-workspace layout checks; no account or
  // credits are created and the browser remains a guest session.
  await page.addStyleTag({content:"#aiStudio .ary-ai-access-gate{display:none!important;pointer-events:none!important}"});
  // Client-side mock only for geometry, previews, and UI controls. Server
  // cookie remains a guest session: no real account or credits are changed.
  await page.evaluate(()=>{
   window.aryanzzAuthUser={...(window.aryanzzAuthUser||{}),role:"member",guest:false,localOnly:false};
   window.dispatchEvent(new CustomEvent("aryanzz:auth-change",{
    detail:{userId:window.aryanzzAuthUser.id,authenticated:true,guest:false,localOnly:false}
   }));
  });
  await page.locator("#aiStudio .ary-ai-access-gate").waitFor({state:"hidden",timeout:10000});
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

   // Simulate a completed AI coding answer without spending guest credits or
   // sending model requests. Exercise the real AI -> parser -> iframe -> APK
   // editor path, including button handling and JavaScript from separate blocks.
   await page.evaluate(()=>window.aryanzzShowPanel?.("aiStudio"));
   await page.locator("#aiStudio.active").waitFor({state:"visible",timeout:10000});
   await page.locator("#aryAiSend").waitFor({state:"visible",timeout:10000});
   const fence=String.fromCharCode(96).repeat(3);
   const generated=[
    "Berikut satu game web HTML yang bisa dimainkan.",
    fence+"html",
    '<!doctype html><html lang="id"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><h1>Game AI</h1><button id="aryAiDemoTap">Tambah skor</button><output id="aryAiDemoScore">0</output></body></html>',
    fence,
    fence+"css",
    'body{background:#172038;color:#fff}button{padding:15px;font-size:16px}',
    fence,
    fence+"javascript",
    'document.getElementById("aryAiDemoTap").addEventListener("click",()=>{const out=document.getElementById("aryAiDemoScore");out.textContent=String(Number(out.textContent)+1);});',
    fence
   ].join("\n");
   const uuid=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
   await page.route("**/api/ai/chat",async route=>{
    await new Promise(resolve=>setTimeout(resolve,1400));
    await route.fulfill({status:200,contentType:"application/json",
     body:JSON.stringify({ok:true,threadId:uuid(101),userMessageId:uuid(102),
      message:{id:uuid(103),role:"assistant",content:generated,createdAt:Date.now()},
      credits:0,sources:[],toolSuggestions:[],webSearched:false,webUnavailable:false})});
   });
   assert.equal(await page.locator("#aryAiModeLabel").textContent(),"Percakapan");
   await page.evaluate(()=>{const send=document.querySelector("#aryAiSend");if(send)send.disabled=false;});
   await page.locator("#aryAiPrompt").fill("Buat game HTML satu halaman yang berfungsi");
   await page.locator("#aryAiSend").click();
   await page.locator("#aryAiMessages .ary-ai-thinking").waitFor({state:"visible",timeout:7000});
   assert.match(await page.locator("#aryAiMessages .ary-ai-thinking").innerText(),/Sedang menjawab/,"Thinking indicator must be concise without fake retry countdown");
   const reply=page.locator("#aryAiMessages .ary-ai-message.is-assistant:not(.ary-ai-thinking)").last();
   await reply.locator(".ary-ai-message-actions button", {hasText:"Preview"}).waitFor({state:"visible",timeout:15000});
   await reply.locator(".ary-ai-message-actions button",{hasText:"Preview"}).click();
   const aiPreview=page.frameLocator("#aryAiPreviewFrame");
   await aiPreview.locator("#aryAiDemoTap").waitFor({state:"visible",timeout:10000});
   await aiPreview.locator("#aryAiDemoTap").click();
   assert.equal(await aiPreview.locator("#aryAiDemoScore").textContent(),"1","AI full-screen preview must run combined HTML + JS");
   assert.equal(await aiPreview.locator("#aryPreviewRuntimeWarning").count(),0,"Generated AI game should not show runtime errors");
   await page.locator("#aryAiPreviewClose").click();
   await reply.locator(".ary-ai-message-actions button",{hasText:"Code to APK"}).click();
   await page.locator("#codeToApk.active").waitFor({state:"visible",timeout:10000});
   assert.ok((await page.locator("#aryApkSource").inputValue()).includes("aryAiDemoTap"),
    "AI-to-APK transfer lost generated code");
   await page.locator("#aryApkPreviewBtn").click();
   const apkPreview=page.frameLocator("#aryApkPreview");
   await apkPreview.locator("#aryAiDemoTap").waitFor({state:"visible",timeout:10000});
   await apkPreview.locator("#aryAiDemoTap").click();
   assert.equal(await apkPreview.locator("#aryAiDemoScore").textContent(),"1","Imported APK preview must run generated AI JavaScript");
   await page.locator("#aryApkExpand").click();
   const apkFull=page.frameLocator("#aryApkPreviewFull");
   await apkFull.locator("#aryAiDemoTap").waitFor({state:"visible",timeout:10000});
   await apkFull.locator("#aryAiDemoTap").click();
   assert.equal(await apkFull.locator("#aryAiDemoScore").textContent(),"1","Imported full-screen APK preview must run generated AI JavaScript");
   await page.locator("#aryApkClosePreview").click();
   await page.locator("#aryApkSource").fill("<!doctype html><html><body><script>bad(");
   await page.waitForFunction(()=>document.querySelector("#aryApkPreviewBtn")?.disabled===true,null,{timeout:7000});
   assert.match(await page.locator("#aryApkDetected").innerText(),/belum lengkap|tidak seimbang/i,
    "Incomplete code must show clear validation rather than a blank preview");
   console.log("PASS mocked AI answer -> preview -> Code to APK inline/full-screen playable game; broken code rejected");

   // Retired the standalone MAX self-test panel; trial now uses the
   // regular chat/media composer with temporary account-scoped credits.
   await page.evaluate(()=>window.aryanzzShowPanel?.("aiStudio"));
   await page.locator("#aiStudio.active").waitFor({state:"visible",timeout:10000});
   // Local TXT/CSV creation is intentionally available. AI attachments
   // remain staged locally until the separate, explicit Send action.
   await page.waitForFunction(()=>!!window.ARYANZZFileWorkspace&&!!window.ARYANZZDocumentImport,null,{timeout:7000});
   await page.locator("#aryAiComposerPlus").click();
   await page.locator("#aryAiPlusFile").waitFor({state:"visible",timeout:5000});
   assert.equal(await page.locator("#aryAiPlusNewFile").isVisible(),true);
   assert.match(await page.locator("#aryAiPlusNewFile").innerText(),/Buat file lokal/i);
   assert.equal(await page.locator("#aryAiPlusEditFile").isVisible(),false);
   await page.locator("#aryAiPlusNewFile").click();
   const localEditor=page.locator("#aryAiLocalFileWorkspace");
   await localEditor.waitFor({state:"visible",timeout:5000});
   assert.equal(await localEditor.getByRole("button",{name:"TXT",exact:true}).isVisible(),true);
   assert.equal(await localEditor.getByRole("button",{name:"CSV",exact:true}).isVisible(),true);
   await localEditor.getByRole("button",{name:"Tutup",exact:true}).click();
   await localEditor.waitFor({state:"hidden",timeout:5000});
   await page.locator("#aryAiComposerPlus").click();
   let fileChatRequests=0;
   const observeFileChat=request=>{
    if(request.method()==="POST"&&new URL(request.url()).pathname==="/api/ai/chat")fileChatRequests++;
   };
   page.on("request",observeFileChat);
   const sourceHtml="<!doctype html><html><body><h1>Game lokal</h1></body></html>";
   await page.locator("#aryAiFileInput").setInputFiles({
    name:"game-contoh.html",mimeType:"text/html",
    buffer:Buffer.from(sourceHtml)
   });
   await page.locator("#aryAiFileChip").getByText(/game-contoh\.html/).waitFor({state:"visible",timeout:10000});
   assert.equal(await page.evaluate(()=>window.ARYANZZFileWorkspace.current()?.name),"game-contoh.html");
   assert.equal(await page.evaluate(()=>window.ARYANZZFileWorkspace.current()?.content),sourceHtml);
   assert.equal(fileChatRequests,0,"Selecting a file must not submit AI work");
   await page.locator("#aryAiPrompt").fill("Periksa dan perbaiki file HTML ini.");
   const submitted=page.waitForRequest(request=>request.method()==="POST"&&new URL(request.url()).pathname==="/api/ai/chat");
   await page.locator("#aryAiSend").click();
   const fileRequest=(await submitted).postDataJSON();
   assert.equal(fileRequest.file.name,"game-contoh.html");
   assert.equal(fileRequest.file.content,sourceHtml);
   assert.match(fileRequest.message,/Periksa dan perbaiki file HTML ini/);
   const revised=page.locator("#aryAiMessages .ary-ai-result-file").last();
   await revised.locator("a[download]").waitFor({state:"visible",timeout:15000});
   assert.equal(await revised.locator("a[download]").getAttribute("download"),"game-contoh-revisi.html");
   page.off("request",observeFileChat);
   assert.equal(fileChatRequests,1,"Explicit Send must submit exactly one file chat request");
   assert.equal(await page.locator("#aryAiFileWorkspace").isVisible(),false);
   await page.locator("#aryAiComposerPlus").click();
   await page.locator("#aryAiPlusPlugin").click();
   await page.locator("#aryAiPlugins").waitFor({state:"visible",timeout:5000});
   await page.locator("#aryAiPluginSearch").fill("Game HTML5");
   await page.locator("#aryAiToolsList .ary-plugin-entry").filter({hasText:"Game HTML5"}).click();
   assert.match(await page.locator("#aryAiPrompt").inputValue(),/game HTML5 satu berkas/i);
   assert.equal(await page.locator("#aryAiPlugins").isVisible(),false);
   const providers=await page.locator("#aryAiProvider option").allTextContents();
   assert.equal(providers.length,1,"AI provider selection must be unified to one automatic option");
   assert.equal(await page.locator("#aryAiProvider").inputValue(),"auto","Shiro must route through the single automatic provider option.");
   assert.match(providers[0],/Shiro ARYANZZ\s*[·-]\s*pilih jalur terbaik/i,"The unified provider must use the current Shiro-first automatic-routing label.");
   assert.doesNotMatch(providers[0],/\b(?:OpenAI|Claude|Gemini|GroqCloud|Grok|OpenRouter)\b/i,"The public selector must not reveal underlying provider brands.");
   console.log("PASS "+label+" +local file editor, explicit Send and reply attachment, unified model and native Game HTML5 plugin");

   assert.equal(await page.locator("#aryAiQaPanel").count(),0,"Standalone owner MAX test panel must be removed");
   assert.equal(await page.locator("#aryAiQaToggle").count(),0,"No owner-only testing button in public AI Studio");

   // Mock a verified Starter member with promo Credits. Verify the seven
   // paid Shiro reasoning levels and reject a 9-minute clip before any provider
   // request. Free creative fallback was removed because its server endpoint is unavailable.
   let generatedVideos=0;
   await page.route("**/api/ai/wallet",async route=>route.fulfill({
    status:200,headers:{"x-aryanzz-qa-wallet":"mocked"},contentType:"application/json",
    body:JSON.stringify({ok:true,balance:1000,membership:{tier:"starter",active:true,period:"weekly"},
      qaTestAvailable:false,
      catalog:{models:[{id:"shiro",name:"Shiro ARYANZZ",minPeriod:"weekly",minTier:"starter",unlocked:true}],
      efforts:[{id:"auto",label:"Otomatis",unlocked:true},
       ...["low","medium","high","extreme","hard-extreme","ultra-extreme","astra-max"].map(id=>({id,label:id,unlocked:true}))],
      costs:[],access:{featuredModelId:"shiro",requiresMembership:false,identity:"Shiro ARYANZZ"}}})
   }));
   await page.route("**/api/ai/video",async route=>{generatedVideos++;await route.fulfill({
    status:500,contentType:"application/json",body:JSON.stringify({ok:false,error:"Video should not be called for nine-minute requests"})});});
   // Wait for the intercepted wallet response itself before checking the
   // rendered balance. On a returning page, an earlier guest-wallet request
   // can still be in flight when the panel-open event queues this member mock.
   // Waiting only for the ready flag can observe the previous request's state.
   const mockedWalletResponse=page.waitForResponse(response=>
    response.url().includes("/api/ai/wallet")&&response.request().method()==="GET"&&
    response.headers()["x-aryanzz-qa-wallet"]==="mocked",
    {timeout:20000});
   await page.evaluate(()=>document.dispatchEvent(new CustomEvent("aryanzz:panel-opened",{detail:{panelId:"aiStudio"}})));
   await mockedWalletResponse;
   let walletState=null;
   try{
    await page.waitForFunction(()=>document.querySelector("#aryAiBalance")?.textContent==="1000"&&window.ARYANZZAiWalletReady===true,null,{timeout:15000});
   }catch(error){
    walletState=await page.evaluate(()=>({
     ready:window.ARYANZZAiWalletReady===true,
     balance:document.querySelector("#aryAiBalance")?.textContent??null,
     profileBalance:document.querySelector("#aryAiProfileBalance")?.textContent??null,
     memberStatus:document.querySelector("#aryAiMemberStatus")?.textContent??null,
     status:document.querySelector("#aryAiStatus")?.textContent??null,
     role:window.aryanzzAuthUser?.role??null
    })).catch(()=>({evaluation:"failed"}));
    console.log("AI_WALLET_QA_STATE",JSON.stringify({label,walletState,error:String(error?.message||error)}));
    throw error;
   }
   assert.equal(await page.locator("#aryAiModeMenu").count(),0,"No public media mode chooser");
   // Model and thinking controls were intentionally moved into the chat (+)
   // composer; the old toolbar <details> summary is intentionally invisible.
   // Test the same actual UI path customers use rather than a hidden selector.
   await page.locator("#aryAiComposerPlus").click();
   await page.locator("#aryAiPlusThink").click();
   const efforts=page.locator("#aryAiEffortChoices .ary-ai-effort-option");
   await efforts.first().waitFor({state:"visible",timeout:5000});
   const choices=await efforts.evaluateAll(nodes=>nodes.map(x=>({
    text:x.textContent.trim(),disabled:x.disabled
   })));
   assert.equal(choices.length,8,"Automatic plus seven Shiro reasoning levels");
   assert.equal(choices.filter(x=>!x.disabled).length,8,"Active Starter membership unlocks the Shiro reasoning controls.");
   assert.match(choices[0].text,/Otomatis/);
   assert.equal(await page.locator("#aryAiEffort").inputValue(),"auto");
   assert.equal(await page.locator('#aryAiModel option[value="shiro"]').isDisabled(),false,"Public model selector must expose the single unified Shiro identity.");
   assert.equal(await page.locator('#aryAiModel option[value="topux"]').count(),0,"Internal execution profiles must not be exposed as separate public models.");
   await page.evaluate(()=>window.ARYANZZFileWorkspace?.clear());
   await page.locator("#aryAiPrompt").fill("Buat video premium pemandangan fotorealistik 5 detik");
   assert.match(await page.locator("#aryAiCost").textContent(),/20 Credits \/ video/,"Premium video must show its actual paid credit cost when the AI video provider is enabled.");
   await page.locator("#aryAiPrompt").fill("Buat video premium pemandangan fotorealistik 20 detik");
   assert.match(await page.locator("#aryAiCost").textContent(),/80 Credits \/ video/,"A 20-second premium clip must scale the 5-second base cost proportionally.");
   await page.locator("#aryAiComposerPlus").click();
   await page.locator("#aryAiComposerPlusMenu").waitFor({state:"hidden",timeout:5000});
   // The preceding file-upload test deliberately keeps its attachment available
   // for follow-up turns. Remove it explicitly before testing a separate video job.
   await page.evaluate(()=>window.ARYANZZFileWorkspace?.clear());
   assert.equal(await page.evaluate(()=>window.ARYANZZFileWorkspace?.current()||null),null,"Video mode test must not inherit the previous file attachment.");
   await page.waitForFunction(()=>document.querySelector("#aryAiSend")?.disabled===false&&!document.querySelector("#aiStudio")?.classList.contains("ai-generating"),null,{timeout:10000});
   await page.locator("#aryAiPrompt").fill("Buat video vertikal 9:16 dengan durasi 9 menit");
   const priorStatus=await page.locator("#aryAiStatus").textContent();
   await page.locator("#aryAiSend").click();
   await page.waitForFunction(previous=>document.querySelector("#aryAiStatus")?.textContent!==previous,priorStatus,{timeout:5000}).catch(()=>{});
   const durationGuard=await page.evaluate(()=>({mode:document.querySelector("#aryAiMode")?.value,prompt:document.querySelector("#aryAiPrompt")?.value,status:document.querySelector("#aryAiStatus")?.textContent,sendDisabled:document.querySelector("#aryAiSend")?.disabled,videoDuration:document.querySelector("#aryAiVideoDuration")?.value,cost:document.querySelector("#aryAiCost")?.textContent,bodyClass:document.querySelector("#aiStudio")?.className}));
   console.log("VIDEO_DURATION_GUARD_STATE",JSON.stringify(durationGuard));
   assert.match(durationGuard.status,/120 detik|maksimum/i,"Long-video request must be rejected before provider or credit request: "+JSON.stringify(durationGuard));
   assert.equal(generatedVideos,0,"Over-120-second video must be rejected before provider/credit request");
   console.log("PASS paid Starter UI mock: Shiro plus seven reasoning levels, separate local renderer, 9-minute safe rejection");
   // The removed Railway fallback must not be offered. An explicit free request
   // is rejected before any API call, keeps the prompt visible, and never reaches
   // the paid provider or spends Credits.
   let freeJobs=0;
   await page.route("**/api/ai/creative/jobs",async route=>{
    freeJobs++;
    await route.fulfill({status:503,contentType:"application/json",body:JSON.stringify({ok:false,code:"AI_CREATIVE_FALLBACK_UNAVAILABLE"})});
   });
   const freePrompt="Buat video pemandangan pantai 9:16 gratis";
   await page.locator("#aryAiPrompt").fill(freePrompt);
   assert.match(await page.locator("#aryAiCost").textContent(),/Mode video tanpa kredit belum tersedia/);
   const freeStatusBefore=await page.locator("#aryAiStatus").textContent();
   await page.locator("#aryAiSend").click();
   await page.waitForFunction(previous=>document.querySelector("#aryAiStatus")?.textContent!==previous,freeStatusBefore,{timeout:5000}).catch(()=>{});
   assert.match(await page.locator("#aryAiStatus").textContent(),/Mode video tanpa kredit belum tersedia/i);
   assert.equal(await page.locator("#aryAiPrompt").inputValue(),freePrompt,"A rejected free request must remain editable in the composer.");
   assert.equal(freeJobs,0,"The removed creative fallback API must never be called.");
   assert.equal(generatedVideos,0,"An explicit free request must never reach the paid video provider.");
   console.log("PASS explicit free video request is rejected honestly before billing or provider calls");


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
