import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {fileURLToPath,pathToFileURL} from "node:url";
import path from "node:path";
import {inlineReleaseTheme} from "../scripts/inline-release-theme.mjs";
const root=fileURLToPath(new URL("../public/",import.meta.url));
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:"playwright");
const MIME={".js":"text/javascript",".css":"text/css",".html":"text/html",".json":"application/json",".svg":"image/svg+xml",".webp":"image/webp",".woff2":"font/woff2",".wav":"audio/wav"};
const html=inlineReleaseTheme(await readFile(path.join(root,"index.html"),"utf8"),root);
const embedded=["owner.css","workspace-library.css"].every(name=>html.includes('data-ary-release-theme="'+name+'"'));
assert.match(html,/data-ary-release-theme="ary-neutral-surfaces.css"/);
const guest={id:"ARY-LOCALQA0001",role:"guest",guest:true,fullName:"Fixture",age:24};
const server=createServer(async(req,res)=>{try{
 const pathname=new URL(req.url,"http://fixture.invalid").pathname;
 if(pathname.startsWith("/api/")){
  let data={ok:true,items:[],results:[],data:[]};
  if(pathname==="/api/auth/config")data={ok:true,ready:true,registrationReady:true};
  if(pathname==="/api/auth/me"||pathname==="/api/auth/guest/bootstrap")data={ok:true,user:guest};
  if(pathname==="/api/membership/catalog")data={ok:true,plans:[]};
  if(pathname==="/api/membership/me")data={ok:true,user:guest,membership:{tier:"free",status:"free"},orders:[]};
  if(pathname==="/api/membership/payment-config")data={ok:true,identityReady:true,checkoutEnabled:false};
  res.writeHead(200,{"content-type":"application/json"}).end(JSON.stringify(data));return;
 }
 const name=pathname==="/"||pathname.startsWith("/tools/")?"index.html":pathname.slice(1);
 const file=path.resolve(root,name);if(!file.startsWith(root))throw Error("bad path");
 const bytes=name==="index.html"?html:await readFile(file);
 res.writeHead(200,{"content-type":MIME[path.extname(file)]||"application/octet-stream"}).end(bytes);
}catch{res.writeHead(404).end("fixture not found")}});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const origin="http://127.0.0.1:"+server.address().port;
let browser,errors=[];
function check(condition,message){if(!condition)errors.push(message);}
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
 for(const width of [320,360,390])for(const mode of ["normal","css-failure","js-failure"]){
  const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   const failed=new Set();let block=mode!=="normal";
   await context.route("**/*",r=>{const u=new URL(r.request().url());
     if(u.origin!==origin&&!r.request().url().startsWith("blob:"))return r.abort();
     const filename=u.pathname.slice(1);
     if(block&&(mode==="css-failure"?["workspace-library.css","owner.css","workspace-identities.css"]:["workspace-library.js","owner.js"]).includes(filename)){failed.add(filename);return r.abort();}
     return r.continue();});
   await context.addInitScript(()=>{if(window.top!==window)return;
     if(!sessionStorage.getItem("qa-seeded")){sessionStorage.setItem("qa-seeded","1");
       localStorage.setItem("aryanzz.history.v2",JSON.stringify([{url:"https://example.com/fixture.mp4",name:"Authorized local test fixture with intentionally long title for narrow screens",mode:"video",at:1}]));
       localStorage.setItem("aryanzz.favorites.v2","[]");}
   });
   const p=await context.newPage();await p.goto(origin+"/tools/library",{waitUntil:"load"});
   await p.locator("#history.active").waitFor();
   const lib=await p.evaluate(()=>{
     const pick=s=>{const e=document.querySelector(s);if(!e)return null;const c=getComputedStyle(e),r=e.getBoundingClientRect();return {w:r.width,h:r.height,x:r.left,y:r.top,right:r.right,bottom:r.bottom,display:c.display,color:c.color,bg:c.backgroundColor,bgi:c.backgroundImage};};
     return {vw:innerWidth,scrollWidth:document.documentElement.scrollWidth,title:pick("#history h2"),mark:pick(".ary-library-mark svg"),hero:pick(".ary-library-hero"),search:pick("#aryLibrarySearch"),tabs:pick(".ary-library-switch"),row:pick(".ary-library-item"),action:pick(".ary-library-item-action"),fallback:pick("#aryLibraryLoadState"),historyCount:document.querySelector("#aryLibraryHistoryCount")?.textContent,historyVisible:!document.querySelector("#aryLibraryHistoryView").hidden,store:localStorage.getItem("aryanzz.history.v2")};});
   console.log("LIB",width,mode,JSON.stringify({vw:lib.vw,scroll:lib.scrollWidth,titleY:lib.title.y,mark:lib.mark,hero:lib.hero,search:lib.search,tabs:lib.tabs,row:lib.row,action:lib.action,fallback:lib.fallback,hist:lib.historyCount}));
   check(lib.scrollWidth<=lib.vw+2,width+" "+mode+" library horizontal overflow");
   check(lib.title.y<180,width+" "+mode+" library title displaced below top");
   check(lib.mark.w<=48&&lib.mark.h<=48&&lib.mark.w>=20,width+" "+mode+" library mark not bounded");
   check(lib.hero.bg!=="rgb(19, 42, 67)"&&!/rgb\(19, 42, 67\)|rgb\(16, 32, 54\)/.test(lib.hero.bgi),width+" "+mode+" legacy blue library hero");
   if(mode==="js-failure"){
     check(lib.fallback&&lib.fallback.display!=="none",width+" library failed script no truthful status");
     check(lib.tabs.display==="none",width+" library failed script exposes inert tabs");
   }else{
     check(lib.historyCount==="1",width+" "+mode+" genuine local count incorrect");
     check(lib.search.w>=100&&lib.tabs.w>240,width+" "+mode+" library search/tabs collapsed");
     check(lib.row&&lib.action&&lib.action.right<=lib.row.right+1&&lib.action.right<=lib.vw+1,width+" "+mode+" library row overlaps");
     await p.locator("#aryLibraryFavoriteTab").click();await p.locator("#aryLibraryFavoriteView").waitFor();
     check(await p.locator("#favoriteList").innerText().then(s=>s.includes("Belum ada favorit")),width+" "+mode+" favorite empty state missing");
     await p.locator("#aryLibraryHistoryTab").click();await p.locator("#aryLibrarySearch").fill("unmatched query");
     check(await p.locator("#historyList").innerText().then(s=>s.includes("Tidak ada")||s.includes("tidak ditemukan")),width+" "+mode+" filtered empty state missing");
     await p.locator("#aryLibraryClearSearch").click();check(await p.locator(".ary-library-item").count()===1,width+" "+mode+" reset did not restore fixture");
   }
   check(lib.store===await p.evaluate(()=>localStorage.getItem("aryanzz.history.v2")),width+" "+mode+" unexpected data change");
   await p.locator('[data-nav="owner"]').click();await p.locator("#owner.active").waitFor();
   const own=await p.evaluate(()=>{
     const pick=s=>{const e=document.querySelector(s);if(!e)return null;const c=getComputedStyle(e),r=e.getBoundingClientRect();return {w:r.width,h:r.height,x:r.left,y:r.top,right:r.right,bottom:r.bottom,display:c.display,bg:c.backgroundColor,bgi:c.backgroundImage};};
     return {vw:innerWidth,scrollWidth:document.documentElement.scrollWidth,cover:pick("#ownerCover"),mark:pick(".ary-owner-glass-model"),identity:pick(".ary-owner2-identity"),name:pick("#ownerName"),titles:pick(".ary-owner2-titles"),handle:pick("#ownerHandle"),card:pick(".ary-owner2-social-card"),cardIcon:pick(".ary-owner2-social-card .ary-owner2-social-icon"),admin:pick("#ownerLinkEditor"),security:pick("#securityCenter"),fallback:pick("#aryOwnerLoadState")};});
   console.log("OWNER",width,mode,JSON.stringify(own));
   check(own.scrollWidth<=own.vw+2,width+" "+mode+" owner horizontal overflow");
   check(own.cover.y<120&&own.cover.h>=120&&own.cover.h<=250,width+" "+mode+" owner cover displaced or oversized");
   check(own.mark.w<=own.cover.w+1&&own.mark.h<=own.cover.h+1,width+" "+mode+" owner illustration exceeds cover");
   check(own.name.y>=own.cover.bottom-1,width+" "+mode+" owner name overlaps cover");
   check(own.titles.display==="none"&&own.handle.display==="none",width+" "+mode+" hidden legacy text leaked");
   check(own.card.w>=240&&own.cardIcon.w<=60&&own.cardIcon.right<=own.card.right,width+" "+mode+" owner channel card collapsed");
   check(own.admin.display==="none"&&own.security.display==="none",width+" "+mode+" admin panel visible to guest");
   if(mode==="js-failure")check(own.fallback&&own.fallback.display!=="none",width+" owner failed script no truthful status");
   if(mode==="css-failure")check(embedded?failed.size===1&&failed.has("workspace-identities.css"):failed.size===3,width+" CSS route did not exercise exact expected assets");
   if(mode==="js-failure")check(failed.size===2,width+" both JS requests not actually blocked");
   if(mode!=="normal"){
     block=false;
     await p.reload({waitUntil:"load"});await p.locator("#owner.active").waitFor();
     check(await p.locator("#ownerName").isVisible(),width+" "+mode+" owner did not recover");
     await p.locator('[data-nav="history"]').click();
     await p.locator("#history.active").waitFor();
     check(await p.locator("#aryLibraryHistoryCount").textContent()==="1",width+" "+mode+" library did not recover without data loss");
   }
  }finally{await context.close();}
 }
 assert.ok(embedded,"Production must embed both exact dedicated stylesheets");
 assert.deepEqual(errors,[],errors.join("\n"));
 console.log("PASS library/owner normal, unreachable dedicated CSS (embedded production), JS failure and recovery at 320/360/390; no user data mutation");
}finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
