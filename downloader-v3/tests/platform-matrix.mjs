import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {knownPlatforms} from "../public/known-platforms.mjs";
import {platformFor,permittedPostOriginal} from "../public/post-links.mjs";
import {start} from "../dev.mjs";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
const server=start(0);
await new Promise(r=>server.once("listening",r));
const base="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 const page=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,acceptDownloads:true});
 const foreign=[],downloads=[],errors=[];
 page.on("request",r=>{const u=new URL(r.url());if(u.protocol!=="blob:"&&u.origin!==base)foreign.push(u.hostname)});
 page.on("download",d=>downloads.push(d));page.on("pageerror",e=>errors.push(e.message));
 await page.goto(base);
 async function submit(url){
  await page.locator("#url").fill(url);await page.locator("#link").evaluate(form=>form.requestSubmit());
 }
 let samples=0;
 for(const [id,name,...domains] of knownPlatforms){
  assert.ok(domains.length>0,id);
  for(const d of new Set(domains)){
   const u=new URL("https://"+d+"/v3-check");
   const expected=platformFor(u);
   assert.ok(expected,id+":"+d);
   await submit(u.href);
   await page.getByText(expected.label+" terdeteksi",{exact:true}).waitFor({timeout:4000});
   assert.equal(await page.locator("#result video,#result audio,#result iframe,#result a.save").count(),0,id);
   samples++;
  }
 }
 for(const url of [
  "https://vt.tiktok.com/ZSG8EUDAW","https://vt.tiktok.com/ZSG6EQHD7",
  "https://www.youtube.com/watch?v=eRsGyueVLvQ",
  "https://www.instagram.com/reel/v3-check/","https://fb.watch/v3-check/",
  "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"
 ]){
  assert.equal(permittedPostOriginal(new URL(url)),null);
  await submit(url);
  await page.getByText(/Ini tautan postingan, bukan file/).waitFor();
 }
 assert.deepEqual(foreign,[]);assert.equal(downloads.length,0);
 console.log(JSON.stringify({kind:"detection-only",listedPlatforms:knownPlatforms.length,hostCases:samples,downloads:downloads.length,vimeoExcluded:true}));
 await submit("https://youtu.be/HOfdboHvshg?si=fixture");
 await page.getByText("Versi unduhan resmi dari Blender Foundation, bukan unduhan dari server YouTube.",{exact:true}).waitFor();
 const save=page.getByRole("link",{name:"Unduh file asli",exact:true});
 await save.waitFor({timeout:30000});
 const vid=page.locator("#result video");await vid.evaluate(v=>v.play());
 await page.waitForFunction(()=>document.querySelector("#result video").currentTime>.2,undefined,{timeout:30000});
 assert.equal(await vid.evaluate(v=>v.videoHeight),1080);
 const p=page.waitForEvent("download",{timeout:30000});await save.click();
 const download=await p;assert.equal(await download.failure(),null);
 const path=await download.path(), bytes=await readFile(path);
 assert.equal(createHash("sha256").update(bytes).digest("hex"),"34bbd52a4b89fdf63c8ace50b268da26653a59508288100cd3c23de276db7931");
 assert.deepEqual(foreign,[]);assert.deepEqual(errors,[]);
 assert.equal(page.context().pages().length,1);assert.equal(await page.locator("iframe").count(),0);
 console.log(JSON.stringify({kind:"publisher-original-download",post:"Blender's official Sintel trailer",source:"download.blender.org",height:1080,bytes:bytes.length}));
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
