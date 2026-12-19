import assert from "node:assert/strict";
import {readFile,stat} from "node:fs/promises";
import {execFileSync} from "node:child_process";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {start} from "../dev.mjs";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
const originals=process.env.V3_ORIGINALS;
assert.ok(originals,"Set V3_ORIGINALS to verified original files from the public catalog.");
const http=start(0);
await new Promise(r=>http.once("listening",r));
const base="http://127.0.0.1:"+http.address().port;
const old=globalThis.fetch;
globalThis.fetch=async input=>{
 const u=new URL(input);
 assert.ok(["download.blender.org","assets.science.nasa.gov","media.xiph.org"].includes(u.hostname));
 const data=await readFile(join(originals,u.pathname.split("/").at(-1)));
 return new Response(data,{headers:{"content-length":String(data.length)}});
};
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const probe=path=>JSON.parse(execFileSync("ffprobe",["-v","error","-show_streams","-show_format","-of","json",path]));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 const page=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,acceptDownloads:true});
 const outside=[];page.on("request",r=>{if(!r.url().startsWith(base)&&!r.url().startsWith("blob:"))outside.push(new URL(r.url()).hostname)});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto(base);
 await page.locator("#url").fill("https://vt.tiktok.com/example/");
 await page.locator("#link button").click();
 await page.getByText("TikTok terdeteksi",{exact:true}).waitFor();
 assert.equal(await page.locator("#result iframe,#result video,#result .save").count(),0);
 assert.deepEqual(outside,[]);
 const live="https://download.blender.org/durian/trailer/sintel_trailer-480p.mp4";
 await page.locator("#url").fill(live);await page.locator("#link button").click();
 const video=page.locator("video");
 await video.waitFor();await video.evaluate(v=>v.play());
 await page.waitForFunction(()=>document.querySelector("video")?.currentTime>.25);
 assert.equal(await video.evaluate(v=>v.videoHeight),480);
 if(process.env.V3_SCREENSHOT){await video.evaluate(async v=>{v.pause();v.currentTime=8;await new Promise(r=>v.addEventListener("seeked",r,{once:true}));});await page.screenshot({path:process.env.V3_SCREENSHOT,fullPage:true});}
 let pending=page.waitForEvent("download");await page.getByRole("link",{name:"Unduh file asli"}).click();
 let file=await pending,path=await file.path();assert.equal(await file.failure(),null);
 assert.equal(hash(await readFile(path)),hash(await readFile(join(originals,"sintel_trailer-480p.mp4"))));
 const partial=await page.request.get(base+"/api/v3/file?id=sintel-480p&view=1",{headers:{range:"bytes=16-31"}});
 assert.equal(partial.status(),206);assert.equal(partial.headers()["accept-ranges"],"bytes");assert.equal((await partial.body()).length,16);
 console.log("PASS Safari-style inline flag, Chromium mobile video advancing, original MP4 attachment and byte ranges.");
 await page.getByRole("button",{name:"Cari judul",exact:true}).click();
 await page.locator("#query").fill("Earthrise");await page.locator("#search button.primary").click();
 await page.locator("select").selectOption("earthrise-2160p");await page.getByText("2160p",{exact:true}).last().waitFor();
 pending=page.waitForEvent("download");await page.getByRole("link",{name:"Unduh file asli"}).click();
 file=await pending;path=await file.path();assert.equal(await file.failure(),null);
 const v=probe(path).streams.find(x=>x.codec_type==="video");assert.equal(v.width,3840);assert.equal(v.height,2160);
 assert.equal(hash(await readFile(path)),hash(await readFile(join(originals,"refl_2160p30.mp4"))));
 console.log("PASS catalog title search: 4K original downloaded without fake upscale.");
 await page.getByRole("button",{name:"Playlist",exact:true}).click();
 await page.locator("#urls").fill(live+"\nhttps://vt.tiktok.com/example/");
 await page.locator("#playlist button").click();
 assert.equal(await page.locator("#result li").count(),2);
 await page.getByRole("button",{name:/TikTok/}).click();
 assert.equal(await page.locator("#result iframe,#result .save").count(),0);
 console.log("PASS playlist and TikTok fallback never open an embed, download or another tab.");
 const wave=execFileSync("ffmpeg",["-v","error","-f","lavfi","-i","sine=frequency=440:duration=2","-ac","2","-f","wav","-write_bext","0","pipe:1"]);
 // An in-memory WAV pipe writes placeholder sizes; use a real seekable file for browser access.
 const tmp=join(originals,"qa-wave.wav");
 execFileSync("ffmpeg",["-y","-v","error","-f","lavfi","-i","sine=frequency=440:duration=2","-ac","2",tmp]);
 assert.ok(wave.length>2000);
 for(const bitrate of [128,192,256,320]){
  await page.locator("#local").setInputFiles(tmp);
  await page.getByText("Buat MP3",{exact:true}).click();
  await page.getByLabel("Bitrate MP3").selectOption(String(bitrate));
  await page.getByRole("button",{name:"Proses MP3"}).click();
  const save=page.getByRole("link",{name:"Unduh MP3 "+bitrate+" kbps"});
  try{await save.waitFor({timeout:12000});}catch(e){console.error(await page.locator("#result").innerText(),errors);throw e;}
  pending=page.waitForEvent("download");await save.click();file=await pending;path=await file.path();
  assert.ok((await stat(path)).size>1000);const audio=probe(path).streams[0];
  assert.equal(audio.codec_name,"mp3");assert.equal(Number(audio.bit_rate),bitrate*1000);
  execFileSync("ffmpeg",["-v","error","-xerror","-i",path,"-f","null","-"]);
 }
 assert.equal(page.context().pages().length,1);assert.equal(await page.locator("iframe").count(),0);
 assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
 console.log("PASS local MP3 128/192/256/320 kbps, full FFmpeg decode, no external calls.");
}finally{globalThis.fetch=old;await browser.close();http.closeAllConnections();await new Promise(r=>http.close(r));}
