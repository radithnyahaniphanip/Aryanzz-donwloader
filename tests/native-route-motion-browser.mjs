import assert from "node:assert/strict";
import {readFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,extname} from "node:path";
import {execFileSync} from "node:child_process";
import {chromium} from "playwright";
const origin="http://127.0.0.1:8266", assets=new URL("../public/",import.meta.url);
const types={".html":"text/html",".js":"application/javascript",".mjs":"application/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml"};
const tmp=mkdtempSync(join(tmpdir(),"ary-route-"));
const browser=await chromium.launch({channel:"chrome",args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 for(const forceWebM of [false,true]){
  const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:"reduce",serviceWorkers:"block",acceptDownloads:true});
  try{
   await ctx.route("**/*",async route=>{
    const u=new URL(route.request().url());
    if(u.origin!==origin)return route.abort();
    if(u.pathname.startsWith("/api/"))return route.fulfill({json:{ok:true,results:[]}});
    const path=u.pathname==="/"?"index.html":u.pathname.slice(1);
    try{return await route.fulfill({body:readFileSync(new URL(path,assets)),contentType:types[extname(path)]||"application/octet-stream"});}
    catch{return route.fulfill({status:404});}
   });
   const page=await ctx.newPage();page.setDefaultTimeout(10000);
   await page.addInitScript(blockMP4=>{
    if(!blockMP4)return;
    const check=MediaRecorder.isTypeSupported.bind(MediaRecorder);
    MediaRecorder.isTypeSupported=mime=>!mime.startsWith("video/mp4")&&check(mime);
   },forceWebM);
   await page.goto(origin+"/");
   await page.evaluate(()=>window.aryanzzAuthReady);
   const auth=page.locator("#aryAuthClose");if(await auth.isVisible())await auth.tap();
   await page.locator(".nav [data-nav='allTools']").tap();
   const catalog=page.locator("#aryToolCatalog");
   await catalog.getByRole("combobox",{name:"Kategori katalog"}).selectOption("Motion");
   await catalog.getByRole("searchbox",{name:"Cari di katalog alat"}).fill("Animasi rute perjalanan");
   const card=catalog.locator(".ary-catalog-card[data-catalog-ready]");
   assert.equal(await card.count(),1,"The actual ready-only catalogue finds this route tool");
   await card.getByRole("button").first().tap();
   const form=catalog.locator(".ary-catalog-work");
   const canvas=form.locator("canvas");await canvas.waitFor({state:"visible"});
   const screenshot=()=>canvas.evaluate(el=>el.toDataURL());
   const play=form.getByRole("button",{name:"Putar pratinjau"}),pause=form.getByRole("button",{name:"Jeda"}),again=form.getByRole("button",{name:"Ulangi"});
   const from=form.getByRole("combobox",{name:"Kota asal"}),to=form.getByRole("combobox",{name:"Kota tujuan"});
   assert.match(await form.innerText(),/Bukan peta satelit/i);
   assert.equal(await from.inputValue(),"0");assert.equal(await to.inputValue(),"1");
   await to.selectOption("0");assert.equal(await play.isEnabled(),false);
   await to.selectOption("1");assert.equal(await play.isEnabled(),true);
   await page.waitForTimeout(200);
   const still=await screenshot();await page.waitForTimeout(200);assert.equal(await screenshot(),still,"No automatic motion");
   await play.tap();await page.waitForTimeout(740);
   assert.notEqual(await screenshot(),still,"Route marker visibly changes the rendered frame");
   await pause.tap();const frozen=await screenshot();await page.waitForTimeout(250);assert.equal(await screenshot(),frozen);
   await again.tap();await page.waitForTimeout(160);assert.notEqual(await screenshot(),frozen);await pause.tap();
   const size=form.getByRole("combobox",{name:"Ukuran video"});
   const seconds=form.getByRole("combobox",{name:"Durasi video"});
   const mapStyle=form.getByRole("combobox",{name:"Gaya peta"});
   assert.equal(await seconds.inputValue(),"6");
   await seconds.selectOption("10");assert.equal(await seconds.inputValue(),"10");
   if(forceWebM){await size.selectOption("portrait");await seconds.selectOption("3");}
   else{await seconds.selectOption("6");}
   const beforeStyle=await screenshot();
   await mapStyle.selectOption("Senja");
   assert.notEqual(await screenshot(),beforeStyle,"Map styles must redraw the actual pixels");
   await mapStyle.selectOption("Atlas");
   const chosenSize=forceWebM?[540,960]:[960,540];
   assert.deepEqual(await canvas.evaluate(c=>[c.width,c.height]),chosenSize);
   const select=form.getByRole("combobox",{name:"Format video"});
   const choices=await select.locator("option").evaluateAll(options=>options.map(o=>o.value));
   const expected=forceWebM?"webm":choices[0];assert.ok(["mp4","webm"].includes(expected));
   if(forceWebM)assert.deepEqual(choices,["webm"]);
   const make=form.getByRole("button",{name:"Buat video"});
   await select.selectOption(expected);
   await make.tap();await form.getByRole("button",{name:"Batalkan rekaman"}).tap();
   await page.waitForTimeout(350);assert.equal(await form.getByRole("link",{name:/Unduh video/}).count(),0);
   await make.tap();
   const link=form.getByRole("link",{name:/Unduh video/});await link.waitFor({timeout:9000});
   const dlPromise=page.waitForEvent("download");await link.tap();const dl=await dlPromise;
   assert.equal(dl.suggestedFilename(),"aryanzz-rute."+expected);
   const path=join(tmp,"route-"+forceWebM+"."+expected);await dl.saveAs(path);
   const raw=readFileSync(path);assert.ok(raw.length>2500);
   const header=expected==="mp4"?raw.toString("ascii",4,8):raw.subarray(0,4).toString("hex");
   assert.equal(header,expected==="mp4"?"ftyp":"1a45dfa3");
   const probe=JSON.parse(execFileSync("ffprobe",["-v","error","-show_streams","-show_format","-of","json",path],{encoding:"utf8"}));
   assert.match(probe.format.format_name,expected==="mp4"?/mp4/:/webm/);
   assert.equal(probe.streams.length,1,"Only one silent video stream");
   const video=probe.streams[0];assert.equal(video.codec_type,"video");assert.deepEqual([video.width,video.height],chosenSize);
   const duration=Number(probe.format.duration);
   if(Number.isFinite(duration))assert.ok(duration>=(forceWebM?2.5:5.5)&&duration<(forceWebM?4.7:7.5),"Unexpected duration "+duration);
   const decode=execFileSync("ffmpeg",["-v","error","-xerror","-i",path,"-map","0:v:0","-f","framemd5","-"],{encoding:"utf8"});
   assert.ok(new Set(decode.split("\n").filter(x=>!x.startsWith("#")&&x.trim()).map(x=>x.split(",").at(-1).trim())).size>20,"Export contains moving frames, not a still");
   await form.getByRole("button",{name:"Tutup alat"}).tap();assert.equal(await form.isVisible(),false);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   console.log("PASS Menu Alat route mobile:",expected,raw.length,video.codec_name,video.width,video.height,Number.isFinite(duration)?duration:"stream duration omitted");
  }finally{await ctx.close();}
 }
}finally{await browser.close();rmSync(tmp,{recursive:true,force:true});}
