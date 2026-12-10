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
const scripts=["ai-rich-text.js","ai-document-import.js","ai-file-workspace.js","ai-composer-plus.js","shiro-animation.js","ai-studio.js"];
const origin="https://shiro-ui.invalid";
const browser=await chromium.launch({channel:"chrome"});
const opened=[];
try{
 async function fixture(width,scale,ready=false){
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
     :path==="/api/ai/wallet"?{balance:598,membership:{active:false}}
     :path==="/api/ai/threads"?{threads:[]}
     :path==="/api/ai/chat"?{threadId:"test-only",userMessageId:"file-send-1",message:{role:"assistant",id:"file-reply-1",content:"Fixture file received."},credits:598}:{};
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
   const trigger=page.locator("#aryAiModeTrigger"),menu=page.locator("#aryAiModeMenu");
   await trigger.tap();
   await menu.waitFor({state:"visible"});
   assert.equal(await menu.locator("p").count(),0,"no generic introductory paragraph");
   assert.equal(await menu.getByText(/anime|trailer game|Semua kemampuan/).count(),0);
   for(const name of ["video","voice","music"]){
    const option=menu.locator('[data-ai-mode="'+name+'"]');
    assert.ok(await option.isDisabled());
    assert.match(await option.textContent(),/Generator belum aktif/);
   }
   await menu.getByRole("button",{name:/Animasi lokal/}).tap();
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
 const {page,recorded}=await fixture(393,100,true);
 await page.locator("#aryAiModeTrigger").tap();
 const video=page.locator('#aryAiModeMenu [data-ai-mode="video"]');
 assert.ok(await video.isEnabled());
 assert.match(await video.textContent(),/Dari prompt · Credits/);
 assert.doesNotMatch(await video.textContent(),/2D\/3D|MP4/);
 await video.tap();
 assert.equal(await page.locator("#aryAiMode").inputValue(),"video");
 assert.deepEqual(recorded.filter(x=>x.path.startsWith("/api/ai/")),[]);
 console.log("PASS configured video mode selectable without promising format or sending a paid request");
}finally{
 await browser.close();
}
