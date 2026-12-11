import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {chromium} from "playwright";
const root=new URL("../public/",import.meta.url);
const first=new Set(["/workspace-navigation.js","/workspace-tools.js","/ai-studio.js","/v15.js"]);
const style=new Set(["/desktop-workspace.css","/workspace-tools.css","/ai-studio.css","/ai-chat-modern.css","/shiro-workspace.css"]);
const shell=readFileSync(new URL("index.html",root),"utf8").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,tag=>{
 const src=/\bsrc="([^"?]+)/i.exec(tag)?.[1];return first.has(src)?tag:"";
});
const b=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:"chrome"}),args:["--no-sandbox"]});
try{
 for(const [width,height] of [[360,760],[390,844],[1440,900]]){
  const p=await b.newPage({viewport:{width,height},isMobile:width<900,hasTouch:width<900});
  const pageErrors=[],posts=[];
  p.on("pageerror",e=>pageErrors.push(e.message));
  await p.route("**/*",async r=>{
   const u=new URL(r.request().url()),name=u.pathname;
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
  await p.waitForURL(origin+"/shiro");
  const prompt=p.getByRole("textbox",{name:/Tulis pesan; Enter/});
  await prompt.waitFor({state:"visible"});
  await p.getByText("Ada yang bisa kubantu?",{exact:true}).waitFor();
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
  await p.getByText("Ada yang bisa kubantu?",{exact:true}).waitFor();
  assert.equal(await p.getByText("Jawaban contoh yang sudah tersimpan.",{exact:true}).count(),0);
  await p.getByRole("link",{name:"Kembali ke Katalog Aryanzz"}).click();
  await p.waitForURL(origin+"/katalog-alat");
  const gallery=p.locator(".ary-catalog-results"),work=p.locator("#aryDirectoryWork");
  assert.equal(await gallery.isVisible(),true);assert.equal(await p.locator("#aiStudio").isVisible(),false);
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
}finally{await b.close();}
