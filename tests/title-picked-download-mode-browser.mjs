import assert from 'node:assert/strict';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT || 'playwright');
const root=resolve('public'),origin='https://aryanzz-title-fixture.example',q='Independent catalog fixture';
const mime={'.js':'application/javascript','.mjs':'application/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const browser=await chromium.launch({executablePath:process.env.ARYANZZ_CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 page.setDefaultTimeout(12000);
 let sourceReady=false,sourceChecks=0;
 const source="https://www.youtube.com/watch?v=abcdefghijk";
 const item={title:q,platform:"youtube",url:source,searchOnly:true};
 await page.route("**/*",async route=>{
   const u=new URL(route.request().url());
   if(u.origin!==origin)return route.abort();
   if(["/api/search","/api/social/search"].includes(u.pathname))return route.fulfill({json:{ok:true,results:[item]}});
   if(u.pathname==="/api/youtube/hybrid/info")return route.fulfill({json:{ok:true,providerName:"Hybrid",providerReady:true,title:"Video YouTube",formats:[{mode:"audio",ext:"m4a",url:"https://audio.example/fixture.m4a"}]}});
   if(u.pathname==="/api/info"){
     sourceChecks++;
     const ready={ok:true,title:q,providerName:"Self-hosted yt-dlp",providerReady:true,backend:"self-hosted-yt-dlp-ffmpeg",audioAvailable:true,formats:[{mode:"video",ext:"mp4",height:480},{mode:"video",ext:"mp4",height:1080}]};
     return route.fulfill({json:sourceReady?ready:{ok:true,providerName:"Hybrid",formats:[]}});
   }
   if(u.pathname.startsWith("/api/"))return route.fulfill({json:{ok:true,results:[]}});
   const file=resolve(root,u.pathname==="/"?"index.html":"."+u.pathname);
   if(!file.startsWith(root+sep)||!existsSync(file)||!statSync(file).isFile())return route.fulfill({status:404,body:""});
   return route.fulfill({contentType:mime[extname(file)]||"application/octet-stream",body:readFileSync(file)});
 });
 await page.goto(origin+"/",{waitUntil:"domcontentloaded"});
 const auth=page.locator("#aryAuthClose");if(await auth.isVisible())await auth.click();
 const search=async kind=>{
   await page.locator("#downloadTitleMode").click();
   await page.evaluate(()=>window.aryanzzAutoSelectPlatform("all"));
   await page.locator("#titleSearchType").selectOption(kind);
   await page.locator("#titleSearch").fill(q);
   await page.locator("#titleSearchBtn").click();
   await page.locator("#titleSearchResults").getByText(q,{exact:true}).first().waitFor();
 };
 await search("video");
 await page.locator("#titleSearchResults").getByRole("button",{name:/Periksa tautan|Lihat & unduh/}).first().click();
 const mode=page.locator("#aryMode"),quality=page.locator("#aryQuality"),start=page.locator(".youtube-start");
 await mode.waitFor();
 assert.equal(await mode.inputValue(),"video","An audio-only candidate must not hijack a Video search");
 assert.equal(await start.isDisabled(),true,"No MP4 may be offered without a Video source");
 assert.equal(await page.locator(".youtube-title").filter({hasText:q}).count(),1);
 sourceReady=true;
 await page.getByRole("button",{name:"Periksa lagi kualitas MP4"}).click();
 await quality.locator("option[value='1080']").waitFor({state:"attached"});
 assert.equal(await mode.inputValue(),"video");
 assert.deepEqual(await quality.locator("option").evaluateAll(opts=>opts.map(o=>o.value)),["480","1080"]);
 assert.equal(await start.isEnabled(),true);
 assert.ok(sourceChecks>=2);
 await search("audio");
 await page.locator("#titleSearchResults").getByRole("button",{name:/Periksa MP3 asli|Periksa sumber|Periksa MP3/}).first().click();
 await mode.waitFor();
 assert.equal(await mode.inputValue(),"audio");
 assert.equal(await quality.isVisible(),false);
 assert.match(await start.textContent(),/MP3/i);
 console.log("PASS mobile Chromium: title, Video intent, real source quality choices after retry, Audio intent and MP3 action.");
}finally{await browser.close();}
