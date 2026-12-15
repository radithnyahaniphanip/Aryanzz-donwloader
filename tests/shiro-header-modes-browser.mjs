import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium} from "playwright";

const read=name=>readFileSync(new URL("../public/"+name,import.meta.url),"utf8");
const html=read("index.html");
const start=html.indexOf('<section class="panel card ary-ai-studio-panel"');
const end=html.indexOf('<section class="panel card ary-world-chat"',start);
assert.ok(start>=0&&end>start);
const studio=html.slice(start,end).replace('aria-labelledby="aryAiTitle" hidden','aria-labelledby="aryAiTitle"');
const styles=[...html.matchAll(/<link\s[^>]*\bhref="(\/[^?"<>]+\.css)(?:\?[^"]*)?"[^>]*>/g)].map(a=>a[1]);
assert.ok(styles.indexOf("/ai-studio.css")>=0&&styles.indexOf("/ai-chat-modern.css")>styles.indexOf("/ai-studio.css"));
const scripts=["ai-rich-text.js","ai-document-import.js","ai-file-workspace.js","ai-chat-intent.js","ai-tools-catalog.js","ai-plugin-hub.js","ai-composer-plus.js","shiro-animation.js","ai-sfx-engine.js","ai-vfx-engine.js","ai-studio.js"];
const origin="https://shiro-ui.invalid";
const browser=await chromium.launch({channel:"chrome"});
const opened=[];
try{
 async function fixture(width,scale,ready=false,member=false){
  const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:"reduce"});
  opened.push(page);
  page.setDefaultTimeout(8000);
  const recorded=[];
  const enabled=ready?{localVisualOnly:false,videoEnabled:true,voiceEnabled:true,musicEnabled:true}:{localVisualOnly:true,videoEnabled:true,voiceEnabled:false,musicEnabled:false};
  await page.route("**/*",async route=>{
   const req=route.request(),url=new URL(req.url()),path=url.pathname;
   if(url.origin!==origin)return route.abort();
   if(path==="/fixture")return route.fulfill({contentType:"text/html; charset=utf-8",body:
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles.map(href=>'<link rel="stylesheet" href="'+href+'">').join("")+
    '<style>html{font-size:'+scale+'% !important}body{margin:0}</style>'+studio+
    '<script>window.aryanzzAuthUser={id:"fixture-signed-in",role:"member"};</script>'+scripts.map(n=>'<script defer src="/'+n+'"></script>').join("")});
   if(styles.includes(path)||scripts.some(x=>"/"+x===path))
    return route.fulfill({contentType:path.endsWith(".css")?"text/css; charset=utf-8":"text/javascript; charset=utf-8",body:read(path.slice(1))});
   if(path.startsWith("/api/")){
    if(req.method()!=="GET")recorded.push({path,method:req.method(),body:req.postDataJSON()});
    const data=path==="/api/ai/status"?{ready:true,providers:{auto:true,aryanzz:true},...enabled}
     :path==="/api/ai/wallet"?{balance:598,membership:{active:member,tier:member?"starter":null}}
     :path==="/api/ai/threads"?{threads:[]}
     :path==="/api/ai/chat"?{threadId:"test-only",userMessageId:"file-send-1",message:{role:"assistant",id:"file-reply-1",content:"Fixture file received."},credits:598}:
      /^\/api\/ai\/(?:image|video|voice|music)$/.test(path)?{image:"/fixture.png",video:"/fixture.mp4",audio:"/fixture.mp3",credits:598}:{};
    return route.fulfill({json:{ok:true,...data}});
   }
   return route.abort();
  });
  await page.goto(origin+"/fixture",{waitUntil:"load"});
  await page.waitForFunction(()=>window.ARYANZZAiWalletReady===true);
  const dimensions=await page.locator(".ary-ai-topbar").evaluate(bar=>{
   const q=s=>bar.querySelector(s),box=r=>({left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height});
   const bounds=el=>box(el.getBoundingClientRect());
   const title=q("#aryAiTitle"),range=document.createRange();range.selectNodeContents(title);
   return {bar:bounds(bar),credit:bounds(q(".ary-ai-credit-pill")),identity:bounds(q(".ary-ai-identity")),
    avatar:bounds(q("#aryAiHeaderAvatar")),text:[...range.getClientRects()].map(box),
    controls:[...bar.querySelectorAll("button")].map(bounds)};
  });
  assert.equal(await page.locator("#aryAiBalance").textContent(),"598");
  assert.equal(await page.locator("#aryAiTitle").textContent(),"Shiro ARYANZZ");
  assert.ok(dimensions.text.length>0);
  assert.ok(dimensions.credit.bottom<=dimensions.bar.bottom+1,width+" credits pill fully inside header");
  assert.ok(dimensions.identity.bottom<=dimensions.credit.top,width+" identity ends before credits row");
  for(const r of dimensions.text){
   assert.ok(r.left>=dimensions.avatar.right-1 && r.right<=dimensions.identity.right+1,width+" full title stays after avatar and within identity");
   assert.ok(r.bottom<=dimensions.credit.top,width+" title text cannot enter the credits row");
  }
  for(const r of dimensions.controls){
   assert.ok(r.width>=44&&r.height>=44,width+" minimum tap target");
   assert.ok(r.left>=dimensions.bar.left&&r.right<=dimensions.bar.right,width+" control inside header");
  }
  console.log("PASS header "+width+"px, "+scale+"% text scale");
  return {page,recorded};
 }
 for(const [width,scale] of [[320,100],[360,100],[393,100],[540,100],[360,150],[320,150]]){
  const {page,recorded}=await fixture(width,scale);
  if(width===360&&scale===100){
   assert.equal(await page.getByRole("button",{name:/^(?:Pilih jenis tugas Shiro ARYANZZ|Percakapan)$/}).count(),0);
   assert.equal(await page.locator("#aryAiModeLabel").textContent(),"Percakapan");
   assert.equal(await page.locator("#aryAiModeTrigger,#aryAiModeMenu").count(),0);
   await page.locator("#aryAiPrompt").fill("buatkan musik instrumental");
   assert.match(await page.locator("#aryAiCost").textContent(),/Generator musik belum aktif/);
   await page.locator("#aryAiPrompt").fill("");
   await page.locator("#aryAiComposerPlus").tap();
   await page.locator("#aryAiPlusAnimation").tap();
   const dialog=page.locator("#shiroMotion[open]");
   await dialog.waitFor({state:"visible"});
   await dialog.locator("#shiroMotionPrompt").fill("Bintang biru meluncur 3 detik");
   await dialog.locator("[data-build]").tap();
   await dialog.locator("canvas:visible").waitFor({state:"visible"});
   assert.equal(await page.locator("#aryAiMode").inputValue(),"chat","local animation never switches to paid video mode");
   assert.equal(await page.locator("#aryAiBalance").textContent(),"598");
   await dialog.locator("[data-close]").tap();
   const plus=page.locator("#aryAiComposerPlus");
   const png=Buffer.from(await page.evaluate(()=>{
    const c=document.createElement("canvas");c.width=8;c.height=8;c.getContext("2d").fillRect(0,0,8,8);
    return c.toDataURL("image/png").split(",")[1];
   }),"base64");
   for(const [id,name] of [["Camera","camera-fixture.png"],["Photo","photo-fixture.png"],["File","file-fixture.txt"]]){
    await plus.tap();
    const capture=page.locator("#aryAi"+id+"Input");
    if(id==="Camera")assert.equal(await capture.getAttribute("capture"),"environment");
    const filePromise=page.waitForEvent("filechooser");
    await page.locator("#aryAiPlus"+id).tap();
    const chooser=await filePromise;
    assert.equal(await chooser.element().getAttribute("id"),"aryAi"+id+"Input");
    await chooser.setFiles({name,mimeType:id==="File"?"text/plain":"image/png",buffer:id==="File"?Buffer.from("Fixture text only"):png});
    if(id==="File"){
     await page.locator("#aryAiFileChip").getByText(/file-fixture\.txt/).waitFor({state:"visible"});
     assert.equal(await page.evaluate(()=>window.ARYANZZFileWorkspace.current()?.content),"Fixture text only");
    }else{
     await page.locator("#aryAiAttachmentChip img").waitFor({state:"visible"});
     assert.equal(await page.evaluate(()=>window.ARYANZZComposerAttachment.current()?.photos.length),1);
     await page.locator("#aryAiAttachmentChip").getByRole("button",{name:"Hapus semua"}).tap();
    }
   }
   assert.deepEqual(recorded.filter(x=>x.path.startsWith("/api/ai/")),[],"menu, local animation and test attachments don't submit AI work");
   await page.locator("#aryAiPrompt").fill("Ringkas dokumen contoh ini");
   const submitted=page.waitForRequest(req=>req.url()===origin+"/api/ai/chat"&&req.method()==="POST");
   await page.locator("#aryAiSend").tap();
   const request=await submitted;
   const draft=request.postDataJSON();
   assert.equal(draft.file.name,"file-fixture.txt");
   assert.equal(draft.file.content,"Fixture text only");
   assert.match(draft.message,/Ringkas dokumen contoh ini/);
   await page.getByText("Fixture file received.",{exact:true}).waitFor({state:"visible"});
   assert.equal(recorded.filter(x=>x.path==="/api/ai/chat"&&x.method==="POST").length,1,"explicit Kirim submits exactly once");
   console.log("PASS inactive providers shown honestly, local animation, synthetic camera/gallery/file stage locally, and explicit file Send submits once");
  }
  await page.close();
 }
 const {page:blocked,recorded:denials}=await fixture(393,100,true);
 const job="buatkan video AI lorong tua 5 detik";
 await blocked.locator("#aryAiPrompt").fill(job);
 await blocked.locator("#aryAiSend").tap();
 await blocked.locator("#aryAiStatus").filter({hasText:"membership aktif"}).waitFor();
 assert.equal(await blocked.locator("#aryAiPrompt").inputValue(),job);
 assert.deepEqual(denials,[]);
 await blocked.close();

 const {page,recorded}=await fixture(393,100,true,true);
 assert.equal(await page.getByRole("combobox",{name:/Mode ARYANZZ/}).count(),0);
 const draft=page.locator("#aryAiPrompt"),send=page.locator("#aryAiSend");
 await draft.fill("Draf penting yang belum dikirim");
 await page.locator("#aryAiComposerPlus").tap();
 await page.locator("#aryAiPlusPlugin").tap();
 await page.locator("#aryAiPluginSearch").fill("Voice over MP3");
 const nativeVoice=page.locator("#aryAiPlugins").getByRole("button",{name:/Voice over MP3/});
 const pReject=page.waitForEvent("dialog"), firstTemplate=nativeVoice.tap();
 const replace=await pReject;
 assert.match(replace.message(),/Ganti draf/);
 await replace.dismiss();await firstTemplate;
 assert.equal(await draft.inputValue(),"Draf penting yang belum dikirim");
 await draft.fill("");
 await nativeVoice.tap();
 assert.match(await draft.inputValue(),/^Bacakan teks berikut:/);
 assert.equal(await page.locator("#aryAiMode").inputValue(),"chat");
 assert.deepEqual(recorded,[]);
 for(const ordinary of ["Halo Shiro, apa kabar?", "Apa itu video AI?", "Jangan buatkan video AI", "“buatkan video AI lorong”", "Gimana cara bikin gambar?", "Hai Shiro, jelaskan apa itu avatar Shiro"]){
  await draft.fill(ordinary);
  const before=recorded.length;
  await send.tap();

  await page.waitForFunction(()=>!document.getElementById("aryAiSend").disabled);
  assert.equal(recorded.length,before+1);
  assert.equal(recorded.at(-1).path,"/api/ai/chat");
 }
 const renderCases=[
  ["buatkan gambar mercusuar","image",/gambar AI.*5 Credits/],
  [job,"video",/video AI.*20 Credits.*5 detik/],
  ["bacakan: Ombak di laut","voice",/voice-over MP3.*8 Credits/],
  ["buatkan musik instrumental jazz","music",/musik original MP3.*60 Credits/]
 ];
 for(const [text,kind,priced] of renderCases){
  await draft.fill(text);
  const starting=recorded.length;
  for(const approved of [false,true]){
   const appeared=page.waitForEvent("dialog");
   const tapped=send.tap();
   const dialog=await appeared;
   assert.equal(dialog.type(),"confirm");
   assert.match(dialog.message(),priced);
   assert.equal(recorded.length,starting);
   if(approved)await dialog.accept();else await dialog.dismiss();
   await tapped;
   if(!approved){
    await page.locator("#aryAiStatus").filter({hasText:/Dibatalkan/}).waitFor();
    assert.equal(await draft.inputValue(),text);
    assert.equal(recorded.length,starting);
   }
  }
  await page.waitForFunction(()=>!document.getElementById("aryAiSend").disabled);
  assert.equal(recorded.length,starting+2);
  assert.equal(recorded.at(-2).path,"/api/ai/creative/plan","creative preflight must happen after explicit price confirmation");
  assert.equal(recorded.at(-1).path,"/api/ai/"+kind,"only the selected media endpoint executes after preflight");
  assert.equal(await draft.inputValue(),"");
 }
 await draft.fill("Buatkan VFX hologram dan petir 1 detik");
 assert.equal(await page.locator("#aryAiCost").textContent(),"0 Credits · VFX lokal");
 const beforeVfx=recorded.length;
 await send.tap();
 const vfxPreview=page.locator('video[aria-label="Pratinjau klip efek visual"]');
 await vfxPreview.waitFor({state:"visible",timeout:15000});
 assert.match(await vfxPreview.getAttribute("src"),/^blob:/);
 const vfxDownload=page.locator(".ary-ai-download-link").filter({hasText:/Unduh (WEBM|MP4)/}).last();
 await vfxDownload.waitFor({state:"visible"});
 assert.match(await vfxDownload.getAttribute("href"),/^blob:/);
 assert.equal(recorded.length,beforeVfx+1);
 assert.equal(recorded.at(-1).path,"/api/ai/creative/plan","local VFX may preflight but must not call a paid media endpoint");
 assert.equal(await page.locator("#aryAiBalance").textContent(),"598");
 console.log("PASS single conversation: ordinary or quoted/negated requests remain chat, typed image/video/voice/music require price confirmation; denial preserves draft; no media POST before approval.");
}finally{
 await browser.close();
}
