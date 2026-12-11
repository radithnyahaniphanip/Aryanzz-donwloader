import {shiroEngineCatalog} from "../src/shiro-engine-catalog.js";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {chromium} from "playwright";
const root=new URL("../public/",import.meta.url);
const first=new Set(["/workspace-navigation.js","/workspace-tools.js","/shiro-subtitle.js","/ai-composer-plus.js","/ai-studio.js","/v15.js","/ai-registration-gate.js"]);
const style=new Set(["/desktop-workspace.css","/workspace-tools.css","/ai-studio.css","/ai-chat-modern.css","/shiro-workspace.css","/ai-registration-gate.css"]);
const shell=readFileSync(new URL("index.html",root),"utf8").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,tag=>{
 const src=/\bsrc="([^"?]+)/i.exec(tag)?.[1];return first.has(src)?tag:"";
});
const b=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:"chrome"}),args:["--no-sandbox"]});
try{
 for(const [width,height] of [[360,760],[390,844],[1440,900]]){
  const p=await b.newPage({viewport:{width,height},isMobile:width<900,hasTouch:width<900});
  await p.addInitScript(()=>{window.aryanzzAuthUser={id:"qa-member",role:"member"};});
  const pageErrors=[],posts=[];
  p.on("pageerror",e=>pageErrors.push(e.message));
  await p.route("**/*",async r=>{
   const u=new URL(r.request().url()),name=u.pathname;
   if(u.origin==="https://shiro-aryanzz.aryanz.workers.dev"&&u.pathname==="/"&&r.request().resourceType()==="document")
    return r.fulfill({body:readFileSync(new URL("../shiro-standalone/index.html",import.meta.url)),contentType:"text/html"});
   if(u.host!=="127.0.0.1:7998")return r.abort();
   if(r.request().method()==="POST")posts.push(name);
   if(r.request().resourceType()==="document"){
    const types={"/shiro":["shiro","Shiro Aryanzz"],"/katalog-alat":["catalog","Katalog Alat | Aryanzz"]};
    const alias=types[name]||(name.startsWith("/ruang-alat")?["tools","Ruang Kerja | Aryanzz"]:null);
    const h=alias?shell.replace('<html lang="id"','<html data-ary-workspace-page="'+alias[0]+'" lang="id"').replace(/<title>[^<]*<\/title>/i,"<title>"+alias[1]+"</title>"):shell;
    return r.fulfill({body:h,contentType:"text/html"});
   }
   if(first.has(name)||style.has(name))return r.fulfill({body:readFileSync(new URL(name.slice(1),root)),contentType:name.endsWith(".css")?"text/css":"application/javascript"});
   if(name.startsWith("/api/")){
    const row={id:"qa-thread",title:"Riwayat contoh"};
    const scenarios={"/api/ai/status":{ready:true},"/api/ai/threads":{threads:[row]},"/api/ai/thread":{thread:row,messages:[{role:"user",content:"Pertanyaan uji visual",id:"msg-a"},{role:"assistant",content:"Jawaban contoh yang sudah tersimpan.",id:"msg-b"}]},"/api/ai/wallet":{balance:0,membership:{active:false}}};
    return r.fulfill({json:{ok:true,...scenarios[name]}});
   }
   return r.fulfill({status:204});
  });
  const origin="http://127.0.0.1:7998";
  await p.goto(origin+"/");
  await p.getByRole("link",{name:/Shiro Aryanzz/}).first().click();
  await p.waitForURL("https://shiro-aryanzz.aryanz.workers.dev/");
  await p.getByRole("heading",{name:"Mau mulai dari mana?",exact:true}).waitFor();
  await p.goto(origin+"/shiro"); // Existing bookmarked internal route stays usable.
  const prompt=p.getByRole("textbox",{name:/Tulis pesan; Enter/});
  await prompt.waitFor({state:"visible"});
  await p.getByText("Mau mulai dari mana?",{exact:true}).waitFor();
  const size=await p.locator("#aiStudio").evaluate(e=>{const box=e.getBoundingClientRect();return [Math.round(box.width),Math.round(box.height),Math.round(box.left),Math.round(box.top)]});
  assert.deepEqual(size,[width,height,0,0]);
  assert.equal(await p.getByRole("navigation",{name:"Navigasi utama",exact:true}).isVisible(),false);
  assert.equal(await p.locator("#home").isVisible(),false);
  assert.equal(await p.locator("#allTools").isVisible(),false);
  if(width<900)await p.getByRole("button",{name:"Buka riwayat percakapan",exact:true}).click();
  await p.getByRole("button",{name:"Riwayat contoh",exact:true}).click();
  await p.getByText("Jawaban contoh yang sudah tersimpan.",{exact:true}).waitFor();
  assert.equal(await prompt.isVisible(),true);
  await p.getByRole("button",{name:"Percakapan baru",exact:true}).first().click();
  await p.getByText("Mau mulai dari mana?",{exact:true}).waitFor();
  assert.equal(await p.getByText("Jawaban contoh yang sudah tersimpan.",{exact:true}).count(),0);
  await p.locator("#aryAiComposerPlus").click();
  await p.getByRole("button",{name:/Buat subtitle/}).click();
  const subtitle=p.getByRole("dialog",{name:"Buat subtitle"});
  await subtitle.waitFor({state:"visible"});
  await subtitle.getByRole("button",{name:"Pakai contoh"}).click();
  await subtitle.getByRole("button",{name:"Lihat hasil"}).click();
  await subtitle.getByText("2 subtitle siap diunduh.").waitFor();
  const [srt]=await Promise.all([p.waitForEvent("download"),subtitle.getByRole("button",{name:"Unduh subtitle"}).click()]);
  assert.equal(srt.suggestedFilename(),"shiro-subtitle.srt");
  assert.equal(readFileSync(await srt.path(),"utf8"),"1\n00:00:00,000 --> 00:00:03,200\nHalo, selamat datang!\n\n2\n00:00:03,500 --> 00:00:06,000\nMari kita mulai.\n\n");
  await p.keyboard.press("Escape");
  await subtitle.waitFor({state:"hidden"});
  await p.waitForFunction(()=>document.activeElement?.id==="aryAiComposerPlus");
  await p.getByRole("link",{name:"Kembali ke Katalog Aryanzz"}).click();
  await p.waitForURL(origin+"/katalog-alat");
  const gallery=p.locator(".ary-catalog-results"),work=p.locator("#aryDirectoryWork");
  assert.equal(await gallery.isVisible(),true);assert.equal(await p.locator("#aiStudio").isVisible(),false);
  assert.equal(await p.getByRole("link",{name:"Buka halaman Shiro Aryanzz"}).getAttribute("href"),"https://shiro-aryanzz.aryanz.workers.dev/");
  await p.getByRole("button",{name:"Proses di Aryanzz: Ubah ukuran gambar",exact:true}).click();
  await p.waitForURL(origin+"/ruang-alat/ubah-ukuran");
  assert.equal(await gallery.isVisible(),false);assert.equal(await work.isVisible(),true);
  await p.reload();await p.getByRole("button",{name:"Ubah & unduh",exact:true}).waitFor();
  assert.equal(await gallery.isVisible(),false);
  await p.getByRole("button",{name:"← Kembali ke Katalog",exact:true}).click();
  await p.waitForURL(origin+"/katalog-alat");assert.equal(await gallery.isVisible(),true);
  assert.deepEqual(posts,[]);assert.deepEqual(pageErrors,[]);
  console.log(width+" px: full-page Shiro, restored fixture history, empty chat reset, clean catalog/tool URLs and direct reload.");
  await p.close();
 }
 const guest=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const origins=[]; const forbidden=[];
 await guest.route("**/*",r=>{
  const u=new URL(r.request().url()); if(u.host!=="127.0.0.1:7998"){origins.push(u.host);return r.abort();}
  const path=u.pathname;
  if(r.request().resourceType()==="document"){
   const page=path==="/shiro"?"shiro":"catalog";
   return r.fulfill({body:shell.replace('<html lang="id"','<html data-ary-workspace-page="'+page+'" lang="id"'),contentType:"text/html"});
  }
  if(first.has(path)||style.has(path))return r.fulfill({body:readFileSync(new URL(path.slice(1),root)),contentType:path.endsWith(".css")?"text/css":"application/javascript"});
  if(path==="/api/ai/chat")forbidden.push(path);
  if(path==="/api/ai/status")return r.fulfill({json:{ok:true,ready:false,engines:shiroEngineCatalog()}});
  return r.fulfill({status:204});
 });
 await guest.goto("http://127.0.0.1:7998/shiro");
 const gate=guest.getByRole("region",{name:"Akun ARYANZZ diperlukan"});
 await gate.waitFor({state:"visible"});
 assert.equal(await gate.evaluate(e=>getComputedStyle(e).position),"static");
 await guest.getByText("Mau mulai dari mana?",{exact:true}).waitFor({state:"visible"});
 const send=guest.getByRole("button",{name:"Kirim pesan",exact:true});
 assert.equal(await send.isEnabled(),false);
 await guest.evaluate(()=>document.getElementById("aryAiForm").requestSubmit());
 assert.equal(forbidden.length,0);
 await gate.getByRole("button",{name:"Buat subtitle",exact:true}).click();
 const dialog=guest.getByRole("dialog",{name:"Buat subtitle"});
 const input=dialog.getByRole("textbox",{name:"Waktu dan teks"});
 const start=dialog.getByRole("button",{name:"Lihat hasil"});
 const save=dialog.getByRole("button",{name:"Unduh subtitle"});
 await input.fill("00:04 - 00:03 | Waktu terbalik");
 await start.click();
 await dialog.getByText("Baris 1: waktu selesai harus setelah waktu mulai.").waitFor();
 assert.equal(await save.isEnabled(),false);
 await dialog.getByRole("combobox",{name:"Format"}).selectOption("vtt");
 await input.fill("00:00.010 - 00:02.250 | Bahasa: <halo> & sampai jumpa");
 await start.click();
 const [vtt]=await Promise.all([guest.waitForEvent("download"),save.click()]);
 assert.equal(vtt.suggestedFilename(),"shiro-subtitle.vtt");
 assert.equal(readFileSync(await vtt.path(),"utf8"),"WEBVTT\n\n00:00:00.010 --> 00:00:02.250\nBahasa: &lt;halo&gt; &amp; sampai jumpa\n\n");
 await input.fill("00:00 - 00:01 | Baru");
 assert.equal(await save.isEnabled(),false);
 await dialog.getByRole("button",{name:"Tutup subtitle"}).click();
 assert.equal(forbidden.length,0);
 await guest.locator(".ary-shiro-engine-list").waitFor({state:"attached"});
 assert.equal(await guest.locator(".ary-shiro-engine-list li").count(),10);
 assert.equal(await guest.locator(".ary-shiro-engine-list li small").filter({hasText:"Belum tersambung"}).count(),10);
 await guest.getByRole("link",{name:"Kembali ke Katalog Aryanzz"}).click();
 await guest.waitForURL("http://127.0.0.1:7998/katalog-alat");
 assert.equal(await guest.getByText("Belum tersedia",{exact:true}).count(),0);
 assert.equal(await guest.getByRole("checkbox",{name:"Hanya yang siap"}).count(),0);
 assert.deepEqual(origins,[]);
 console.log("Guest: inline account notice, send still locked, navigation usable, unfinished cards hidden.");
 await guest.close();
}finally{await b.close();}
