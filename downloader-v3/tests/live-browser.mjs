import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {start} from "../dev.mjs";

// No network stubs: the V3 Worker reads the official originals. The mobile-sized
// tab sees only the V3 host. Browser download paths are probed and decoded.
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
const server=start(0);
await new Promise(resolve=>server.once("listening",resolve));
const base="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
 headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
const sum=bytes=>createHash("sha256").update(bytes).digest("hex");
const info=path=>JSON.parse(execFileSync("ffprobe",["-v","error","-show_streams","-of","json",path],{timeout:15000})).streams;
const decode=path=>execFileSync("ffmpeg",["-nostdin","-v","error","-xerror","-i",path,"-f","null","-"],{timeout:85000});
const expected=[
 ["Sintel", "sintel-480p",480,"b670602fa00934ca27c4351bb0efe7ea7a07fae57284e44226025eeed7c51254"],
 ["Sintel", "sintel-720p",720,"cb0fe73fc0a7d543459996c0cdab730997e6eac1013d3ede18796f777cb7f273"],
 ["Sintel", "sintel-1080p",1080,"34bbd52a4b89fdf63c8ace50b268da26653a59508288100cd3c23de276db7931"],
 ["Earthrise", "earthrise-2160p",2160,"a6f601108a2170fcbc04b62a04566e6ae42536e3b8d78d09776c617e41397adb"]
];
try{
 const page=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,acceptDownloads:true});
 const foreign=[],errors=[];
 page.on("request",r=>{const url=new URL(r.url());if(url.protocol!=="blob:"&&url.origin!==base)foreign.push(url.hostname);});
 page.on("pageerror",e=>errors.push(e.message));
 await page.goto(base);
 const timeout={timeout:31000};
 async function choose(title,id){
  await page.getByRole("button",{name:"Cari judul",exact:true}).click();
  await page.locator("#query").fill(title);
  await page.locator("#search button.primary").click();
  const box=page.locator("#result article").filter({has:page.locator("option[value='"+id+"']")});
  await box.locator("select").selectOption(id);
  const start=box.getByRole("button",{name:"Periksa file",exact:true});
  if(await start.isVisible())await start.click();
  await box.getByRole("link",{name:"Unduh file asli",exact:true}).waitFor(timeout);
  return box;
 }
 async function saved(link){
  const d=page.waitForEvent("download",timeout);
  await link.click();
  const download=await d;assert.equal(await download.failure(),null);return download.path();
 }
 for(const [title,id,height,digest] of expected){
  const box=await choose(title,id);
  const path=await saved(box.getByRole("link",{name:"Unduh file asli",exact:true}));
  assert.equal(sum(await readFile(path)),digest);
  assert.equal(info(path).find(s=>s.codec_type==="video")?.height,height);
  decode(path);
  console.log("PASS live original → V3 → Chromium native save → exact "+height+"p full decode");
 }
 const knownId="sintel-480p", knownBytes=4372373;
 const header=await page.request.head(base+"/api/v3/file?id="+knownId);
 const etag=header.headers().etag;
 assert.match(etag,/^"sha256-[a-f0-9]{64}"$/);
 const resumed=await page.request.get(base+"/api/v3/file?id="+knownId,{headers:{range:"bytes=256-511","if-range":etag}});
 assert.equal(resumed.status(),206);
 assert.equal((await resumed.body()).length,256);
 const mismatch=await page.request.get(base+"/api/v3/file?id="+knownId,{headers:{range:"bytes=256-511","if-range":'"stale-copy"'}});
 assert.equal(mismatch.status(),200);
 assert.equal((await mismatch.body()).length,knownBytes);
 console.log("PASS browser resume: matching original returns exact range; stale identity gets a fresh full file");
 const audio=await choose("Audio trailer","sintel-audio-FLAC");
 const original=await saved(audio.getByRole("link",{name:"Unduh file asli",exact:true}));
 assert.equal(info(original)[0].codec_name,"flac");
 assert.equal(sum(await readFile(original)),"171d95acdb59882b4b8fb39cc1463920a859a78d3772bca532059c9ee02d48a6");
 const player=audio.locator("audio").first();await player.evaluate(v=>v.play());
 await page.waitForFunction(()=>document.querySelector("#result audio")?.currentTime>.25);
 await player.evaluate(v=>v.pause());
 await audio.getByText("Buat MP3",{exact:true}).click();
 await audio.getByLabel("Bitrate MP3").selectOption("320");
 await audio.getByRole("button",{name:"Proses MP3",exact:true}).click();
 const encoded=await saved(audio.getByRole("link",{name:"Unduh MP3 320 kbps",exact:true}));
 const track=info(encoded)[0];assert.equal(track.codec_name,"mp3");assert.equal(Number(track.bit_rate),320000);
 decode(encoded);
 console.log("PASS live Xiph FLAC → native playback → 320 kbps MP3 → full decode");
 await page.getByRole("button",{name:"Tautan",exact:true}).click();
 for(const [name,url] of [
  ["TikTok","https://vt.tiktok.com/example/"],["YouTube","https://www.youtube.com/watch?v=example0001"],
  ["Instagram","https://www.instagram.com/reel/Example/"],["Facebook","https://fb.watch/example"]
 ]){
  await page.locator("#url").fill(url);await page.locator("#link button").click();
  await page.getByText(name+" terdeteksi",{exact:true}).waitFor();
  assert.equal(await page.locator("#result iframe,#result video,#result audio,#result .save").count(),0);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);assert.equal(page.context().pages().length,1);
 console.log("PASS unsupported social pages remain in Aryanzz without foreign network or fake playback");
}finally{
 await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
}
