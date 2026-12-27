import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFileSync} from "node:fs";
import {readFile} from "node:fs/promises";
import {fileURLToPath,pathToFileURL} from "node:url";
import path from "node:path";
import {inlineReleaseTheme} from "../scripts/inline-release-theme.mjs";
const root=fileURLToPath(new URL("../public/",import.meta.url));
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:"playwright");
const MIME={".js":"text/javascript",".css":"text/css",".html":"text/html",".json":"application/json",".svg":"image/svg+xml",".webp":"image/webp",".woff2":"font/woff2"};
const guides=["/panduan","/download-video","/download-mp3","/download-gambar"];
const guest={id:"ARY-SUPPORTQA",role:"guest",guest:true,fullName:"Fixture",age:24};
let documentLoads=0;
const server=createServer(async(req,res)=>{try{
 const pathname=new URL(req.url,"http://fixture.invalid").pathname;
 if(pathname.startsWith("/api/")){
  let d={ok:true,items:[],results:[],data:[]};
  if(pathname==="/api/auth/config")d={ok:true,ready:true,registrationReady:true};
  if(pathname==="/api/auth/me"||pathname==="/api/auth/guest/bootstrap")d={ok:true,user:guest};
  if(pathname==="/api/membership/catalog")d={ok:true,plans:[]};
  if(pathname==="/api/membership/me")d={ok:true,user:guest,membership:{tier:"free",status:"free"},orders:[]};
  if(pathname==="/api/membership/payment-config")d={ok:true,identityReady:true,checkoutEnabled:false};
  res.writeHead(200,{"content-type":"application/json"}).end(JSON.stringify(d));return;
 }
 const name=pathname==="/"||pathname.startsWith("/tools")?"index.html":guides.includes(pathname)?pathname.slice(1)+".html":pathname.slice(1);
 const file=path.resolve(root,name);if(!file.startsWith(root))throw Error("bad path");
 let bytes=await readFile(file);if(file.endsWith(".html")){documentLoads++;bytes=inlineReleaseTheme(bytes.toString(),root);}
 res.writeHead(200,{"content-type":MIME[path.extname(file)]||"application/octet-stream"}).end(bytes);
}catch{res.writeHead(404).end("fixture not found")}});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const origin="http://127.0.0.1:"+server.address().port;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
 for(const width of [320,393,1366])for(const weak of [false,true]){
  const context=await browser.newContext({viewport:{width,height:width<768?844:900},isMobile:width<768,hasTouch:width<768,serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   const aborted=new Set();
   await context.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin&&!r.request().url().startsWith("blob:"))return r.abort();if(weak&&["/workspace-home.css","/workspace-identities.css"].includes(u.pathname)){aborted.add(u.pathname);return r.abort();}return r.continue();});
   const p=await context.newPage();
   await p.goto(origin,{waitUntil:"load"});
   await p.locator("#home .ary-home-helpzone").waitFor();
   const assertNoOverflow=async(name)=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),width+" "+name+" horizontal overflow");
   const geom=await p.evaluate(()=>{
    const pick=s=>[...document.querySelectorAll(s)].map(e=>{const c=getComputedStyle(e),r=e.getBoundingClientRect();return {w:r.width,h:r.height,x:r.left,y:r.top,right:r.right,bottom:r.bottom,bg:c.backgroundImage,font:getComputedStyle(e.querySelector("b")||e).fontSize,color:getComputedStyle(e.querySelector("b")||e).color};});
    return {support:pick(".ary-support-card"),guide:pick(".ary-home-download-guides .ary-seo-guide-card"),icons:pick(".ary-home-helpzone svg")};
   });
   assert.equal(geom.support.length,3);assert.equal(geom.guide.length,3);assert.equal(geom.icons.length,6);
   for(const row of [...geom.support,...geom.guide]){assert.ok(row.w>=120&&row.h>=60&&row.h<=140,JSON.stringify(row));assert.ok(row.x>=0&&row.right<=width+1,JSON.stringify(row));assert.equal(row.color,"rgb(250, 244, 237)");assert.ok(parseFloat(row.font)>=13);}
   for(const icon of geom.icons)assert.ok(icon.w>=20&&icon.w<=25&&icon.h>=20&&icon.h<=25,JSON.stringify(icon));
   assertNoOverflow("Beranda support and guide");
   assert.equal(await p.locator("#aryanzzMusicShortcut").getAttribute("href"),"/youtube-app.html");
   assert.match(await p.locator("#aryanzzMusicShortcut").getAttribute("aria-label"),/sedang dalam perbaikan/i);
   await p.locator('#home [data-panel="about"]').click();await p.locator("#about.active").waitFor();
   assert.equal(await p.locator("#about h2").textContent(),"Tentang ARYANZZ");
   assert.equal(await p.locator("#about .ary-feature-item").count(),4);
   assert.match(await p.locator("#about .ary-editorial-hero").evaluate(e=>getComputedStyle(e).backgroundImage),/rgb\(85, 70, 80\)/);
   const aboutLink=p.locator('#about [data-panel="help"]');await aboutLink.click();await p.locator("#help.active").waitFor();
   assert.equal(await p.locator("#help h2").textContent(),"Pusat Bantuan");
   await p.locator("#help details summary").nth(1).click();
   assert.match(await p.locator("#help details").nth(1).innerText(),/pemutar bawaan browser/);
   assert.equal(await p.locator("#help details").nth(1).getAttribute("open"),"");
   await p.locator("#help .ary-editorial-legal summary").click();
   assert.match(await p.locator("#help .ary-editorial-legal").innerText(),/Hak cipta/);
   await assertNoOverflow("help expanded legal");
   await p.locator('#help [data-panel="owner"]').click();await p.locator("#owner.active").waitFor();
   await p.locator('nav [data-nav="home"]').click();await p.locator("#home").waitFor();
   for(const slug of guides){
     const card=slug==="/panduan"?p.locator('#home .ary-home-support a[href="/panduan"]'):p.locator('#home .ary-seo-guide-card[href="'+slug+'"]');
     await Promise.all([p.waitForNavigation({waitUntil:"load"}),card.click()]);
     assert.equal(new URL(p.url()).pathname,slug);
     assert.ok(await p.locator("body.ary-guide-page h1").isVisible());
     assert.ok(await p.locator(".ary-guide-emblem svg").isVisible());
     const sectionText=await p.locator(".content-section").allTextContents();assert.match(sectionText.join(" "),/daftar Unduhan/i);
     assert.equal(await p.locator(".hero .cta").getAttribute("href"),"/#home");
     assert.match(await p.locator(".hero").evaluate(e=>getComputedStyle(e).backgroundImage),/rgb\(85, 70, 80\)/);
     await p.locator(".faq summary").first().click();assert.equal(await p.locator(".faq details").first().getAttribute("open"),"");
     await assertNoOverflow(slug);
     await p.locator(".hero .cta").click();await p.locator("#home .ary-home-helpzone").waitFor();
   }
   if(weak)assert.ok(aborted.has("/workspace-home.css")||aborted.has("/workspace-identities.css"),"Weak mode must actually fail one ancillary sheet");
   console.log("PASS",width,weak?"stylesheet failed":"normal",JSON.stringify({support:geom.support.map(x=>[Math.round(x.w),Math.round(x.h)]),media:geom.guide.map(x=>[Math.round(x.w),Math.round(x.h)]),icons:geom.icons.map(x=>[x.w,x.h]),blocked:[...aborted]}));
  }finally{await context.close();}
 }
 console.log("PASS Home support, About, Help, owner navigation, all four guide pages, return actions, native FAQ, weak CSS, no data/download changes");
}finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
