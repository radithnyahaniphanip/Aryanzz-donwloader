import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath,pathToFileURL } from "node:url";

const publicPath=fileURLToPath(new URL("../public/",import.meta.url));
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:"playwright");
const dir=await mkdtemp(path.join(tmpdir(),"aryanzz-media-tool-test-"));
const video=path.join(dir,"two-colors.mp4"),image=path.join(dir,"red.png"),audio=path.join(dir,"silent.wav");
const ff=(args)=>execFileSync("ffmpeg",["-y","-hide_banner","-loglevel","error",...args],{stdio:"pipe"});
ff(["-f","lavfi","-i","color=c=red:s=320x240:r=30:d=1","-f","lavfi","-i","color=c=blue:s=320x240:r=30:d=1","-filter_complex","[0:v][1:v]concat=n=2:v=1:a=0","-c:v","libx264","-pix_fmt","yuv420p",video]);
ff(["-f","lavfi","-i","color=c=red:s=320x240","-frames:v","1",image]);
ff(["-f","lavfi","-i","anullsrc=r=16000:cl=mono","-t","1","-c:a","pcm_s16le",audio]);
const mime={".js":"text/javascript",".css":"text/css",".html":"text/html",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2"};
const server=createServer(async(req,res)=>{
  try{
    const pathname=new URL(req.url,"http://127.0.0.1").pathname;
    if(pathname.startsWith("/api/")){res.writeHead(200,{"content-type":"application/json"});res.end(JSON.stringify({ok:true,results:[],items:[],data:[]}));return}
    const name=pathname==="/tools/aryanzz-creator-studio"?"creator-studio.html":pathname==="/"||pathname.startsWith("/tools")?"index.html":pathname.slice(1);
    const file=path.resolve(publicPath,name);
    if(!file.startsWith(publicPath))throw new Error("invalid path");
    const body=await readFile(file);res.writeHead(200,{"content-type":mime[path.extname(file)]||"application/octet-stream"});res.end(body);
  }catch{res.writeHead(404);res.end("not found")}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port;
const launch={headless:true,args:["--no-sandbox","--disable-dev-shm-usage"],...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})};
let browser;
try{
  browser=await chromium.launch(launch);
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true,serviceWorkers:"block"});
  const page=await context.newPage();const errors=[];
  page.on("pageerror",error=>errors.push(String(error.message)));
  // Offline, stub external resources only; local implementation and files remain real.
  await page.route("**/*",route=>route.request().url().startsWith(base)||route.request().url().startsWith("blob:")?route.continue():route.abort());
  page.setDefaultTimeout(20000);
  const pixel=(id,x,y)=>page.locator("#"+id).evaluate((canvas,args)=>[...canvas.getContext("2d").getImageData(Math.round(canvas.width*args[0]),Math.round(canvas.height*args[1]),1,1).data],[x,y]);
  const waitColor=(id,color)=>page.waitForFunction(({id,color})=>{const c=document.getElementById(id),p=c&&c.getContext("2d").getImageData(c.width>>1,c.height>>1,1,1).data;return p&&(color==="red"?p[0]>180&&p[2]<70:p[2]>180&&p[0]<70)},{id,color});
  const waitStatus=(id,needle)=>page.waitForFunction(({id,needle})=>document.getElementById(id)?.textContent.includes(needle),{id,needle});
  const saveDownload=async(id,name)=>{
    const [download]=await Promise.all([page.waitForEvent("download"),page.locator("#"+id).click()]);
    const dest=path.join(dir,name||download.suggestedFilename());await download.saveAs(dest);assert.equal(await download.failure(),null);assert.ok((await readFile(dest)).length>0);return dest;
  };
  const loadTool=async(slug,input)=>{await page.goto(base+"/tools/"+slug,{waitUntil:"domcontentloaded"});await page.locator("#"+input).waitFor({state:"visible"});};
  // Dedicated tool entry points on the main shell.
  await loadTool("video-frame-extractor","v1ltFrameFile");
  await page.locator("#v1ltFrameFile").setInputFiles(video);
  await waitStatus("v1ltFrameStatus","Video siap");
  await page.locator("#v1ltFrameCapture").click();
  await waitStatus("v1ltFrameStatus","Frame berhasil");
  await waitColor("v1ltFrameCanvas","red");
  const frame=await saveDownload("v1ltFrameDownload","zero.png");
  assert.equal((await readFile(frame)).subarray(1,4).toString(),"PNG");
  await page.locator("#v1ltFrameTime").fill("1.35");await page.locator("#v1ltFrameCapture").click();
  await waitStatus("v1ltFrameStatus","1.35");await waitColor("v1ltFrameCanvas","blue");console.log("PASS frame at 0s and decoded frame at 1.35s");
  await loadTool("video-metadata-inspector","v1ltMetaFile");await page.locator("#v1ltMetaFile").setInputFiles(video);
  await waitStatus("v1ltMetaStatus","Metadata berhasil");
  assert.match(await page.locator("#v1ltMetaResult").innerText(),/320 × 240/);
  assert.match(await page.locator("#v1ltMetaResult").innerText(),/AVC1/);
  console.log("PASS video metadata actual MP4 dimensions and codec");
  await loadTool("video-contact-sheet","v1ltSheetFile");await page.locator("#v1ltSheetFile").setInputFiles(video);
  await waitStatus("v1ltSheetStatus","Video siap");await page.locator("#v1ltSheetCount").selectOption("8");await page.locator("#v1ltSheetGenerate").click();
  await waitStatus("v1ltSheetStatus","Contact sheet berhasil");const sheet=await saveDownload("v1ltSheetDownload","contact.jpg");
  assert.equal((await readFile(sheet)).readUInt16BE(0),0xffd8);
  console.log("PASS actual 8-frame contact sheet JPEG");
  await loadTool("sticker-maker","v1ltStickerFile");await page.locator("#v1ltStickerFile").setInputFiles(image);await waitStatus("v1ltStickerStatus","Gambar siap");
  const draw=async()=>{
    await page.locator("#v1ltStickerCanvas").scrollIntoViewIfNeeded();const b=await page.locator("#v1ltStickerCanvas").boundingBox();assert.ok(b);
    await page.mouse.move(b.x+b.width*.25,b.y+b.height*.5);await page.mouse.down();await page.mouse.move(b.x+b.width*.75,b.y+b.height*.5);await page.mouse.up();
  };
  await draw();assert.equal((await pixel("v1ltStickerCanvas",.5,.5))[3],0,"fast stroke must not leave holes");
  await page.locator("#v1ltStickerMode").selectOption("restore");await draw();assert.equal((await pixel("v1ltStickerCanvas",.5,.5))[3],255);
  await page.locator("#v1ltStickerMode").selectOption("erase");await draw();
  const sticker=await saveDownload("v1ltStickerExport","sticker.png");
  assert.equal((await readFile(sticker)).subarray(1,4).toString(),"PNG");console.log("PASS sticker continuous erase, restore, PNG output");
  await loadTool("exif-inspector","v1ltExifFile");await page.locator("#v1ltExifFile").setInputFiles(image);
  await waitStatus("v1ltExifStatus","Dimensi foto berhasil");assert.match(await page.locator("#v1ltExifResult").innerText(),/320 × 240/);
  await loadTool("color-palette-extractor","v1ltPaletteFile");await page.locator("#v1ltPaletteFile").setInputFiles(image);
  await waitStatus("v1ltPaletteStatus","Berhasil menemukan");const palette=await saveDownload("v1ltPaletteDownload","palette.css");assert.match(await readFile(palette,"utf8"),/--aryanzz-color-1: #F[0-9A-F]0000/);
  await loadTool("privacy-blur","v1ltBlurFile");await page.locator("#v1ltBlurFile").setInputFiles(image);
  await waitStatus("v1ltBlurStatus","Gambar siap");await page.locator("#v1ltBlurMode").selectOption("solid");await page.locator("#v1ltBlurColor").fill("#000000");
  await page.locator("#v1ltBlurCanvas").scrollIntoViewIfNeeded();const b=await page.locator("#v1ltBlurCanvas").boundingBox();
  await page.mouse.move(b.x+b.width*.2,b.y+b.height*.5);await page.mouse.down();await page.mouse.move(b.x+b.width*.8,b.y+b.height*.5);await page.mouse.up();
  await page.waitForFunction(()=>document.getElementById("v1ltBlurCanvas").getContext("2d").getImageData(160,120,1,1).data[0]<50);
  await saveDownload("v1ltBlurExport","censored.png");console.log("PASS EXIF dimensions, palette CSS, privacy mask output");

  // Standalone Creator tabs: actual preview/export, not just DOM navigation.
  await page.goto(base+"/tools/aryanzz-creator-studio",{waitUntil:"domcontentloaded"});
  await page.locator("#amsTracks .ams-track-row").first().waitFor({state:"visible"});
  await page.locator("#amsImport").setInputFiles(video);
  await waitStatus("amsStatus","1 media berhasil");
  await waitColor("amsCanvas","red");
  const ruler=page.locator("#amsRuler");
  await ruler.scrollIntoViewIfNeeded();
  await ruler.evaluate(el=>{const r=el.getBoundingClientRect();el.dispatchEvent(new MouseEvent("click",{bubbles:true,clientX:r.left+1.35*72}))});
  await waitColor("amsCanvas","blue");
  await page.locator("#amsToStart").click();await waitColor("amsCanvas","red");
  await page.locator("#amsToEnd").click();await waitColor("amsCanvas","blue");
  console.log("PASS Creator video preview scrubbing to distinct actual frames and final frame");
  await page.locator("#amsToStart").click();await page.locator("#amsExportFormat").selectOption("webm");
  const vid=await saveDownload("amsExport","creator.webm");
  const probe=JSON.parse(execFileSync("ffprobe",["-v","error","-show_streams","-show_format","-of","json",vid],{encoding:"utf8"}));
  assert.ok(probe.streams.some(s=>s.codec_type==="video"&&s.width===1280&&s.height===720));
  execFileSync("ffmpeg",["-v","error","-i",vid,"-f","null","-"],{stdio:"pipe"});
  const colorFrame=t=>execFileSync("ffmpeg",["-v","error","-ss",String(t),"-i",vid,"-frames:v","1","-vf","scale=1:1","-f","rawvideo","-pix_fmt","rgb24","-"],{maxBuffer:1024});
  const first=colorFrame(.2),later=colorFrame(1.55);assert.ok(first[0]>160&&first[2]<100,"export starts with the correct red frame");assert.ok(later[2]>160&&later[0]<100,"export contains the later blue frame");
  console.log("PASS Creator exported real playable 1280x720 WebM with correct initial and later frame");
  const seekTo=async(t)=>ruler.evaluate((el,value)=>{const r=el.getBoundingClientRect();el.dispatchEvent(new MouseEvent("click",{bubbles:true,clientX:r.left+value*72}))},t);
  await seekTo(.7);
  await page.locator("#amsAssetGrid .ams-asset-card").click({position:{x:5,y:5}});
  await page.locator("#amsAddOverlay").click();
  await seekTo(1.35);await waitColor("amsCanvas","red"); // base is blue; copied overlay starts at 0.7s and at this point is red.
  console.log("PASS independently decoded overlapping copy, not one shared video decoder");
  await page.locator("#amsDelete").click();
  const original=page.locator('.ams-track-lane[data-track=V1] .ams-clip').first();await original.click();
  await page.locator("#amsSpeedMode").selectOption("smooth");await page.locator("#amsSpeedEnd").selectOption("2");
  const before=await page.locator("#amsTimelineSummary").innerText();await seekTo(.6);await page.locator("#amsSplit").click();
  assert.equal(await page.locator('.ams-track-lane[data-track=V1] .ams-clip').count(),2);
  assert.equal((await page.locator("#amsTimelineSummary").innerText()).split(" · ").at(-1),before.split(" · ").at(-1));
  console.log("PASS smooth ramp split retains total timeline duration");
  await page.locator("[data-ams-tab=photo]").click();await page.locator("#imageStudioFile").setInputFiles(image);
  await waitStatus("imageEditorStatus","Gambar siap");await page.locator("#imageRatio").selectOption("1:1");await page.locator("#imageResolution").selectOption("low");await page.locator("#imageOutputFormat").selectOption("image/png");
  const photo=await saveDownload("imageExport","photo.png");
  const photoBytes=await readFile(photo);assert.equal(photoBytes.readUInt32BE(16),480);assert.equal(photoBytes.readUInt32BE(20),480);
  await page.locator("[data-ams-tab=audio]").click();await page.locator("#amsAudioFile").setInputFiles(audio);await page.locator("#amsAudioFormat").selectOption("wav");await page.locator("#amsAudioConvert").click();
  await waitStatus("amsAudioStatus","Audio siap");const wav=await saveDownload("amsAudioSave","export.wav");assert.equal((await readFile(wav)).subarray(0,4).toString(),"RIFF");
  await page.locator("[data-ams-tab=stickers]").click();await page.locator("#emoteCanvas").waitFor({state:"visible"});
  await page.locator("#emoteTextInput").fill("QA");await page.locator("#emoteAddText").click();const emote=await saveDownload("emoteExportPng","emote.png");
  const bytes=await readFile(emote);assert.equal(bytes.readUInt32BE(16),768);assert.equal(bytes.readUInt32BE(20),768);
  // The preview selection outline is blue; output must not include it.
  const raw=execFileSync("ffmpeg",["-v","error","-i",emote,"-f","rawvideo","-pix_fmt","rgba","-"],{maxBuffer:4*1024*1024});
  let selectionBlue=0;for(let i=0;i<raw.length;i+=4){if(raw[i+3]>100&&raw[i]>40&&raw[i]<120&&raw[i+1]>100&&raw[i+1]<190&&raw[i+2]>200)selectionBlue++}
  assert.equal(selectionBlue,0,"export includes editor-only selection handles");
  console.log("PASS Creator photo dimensions, silent WAV conversion, clean sticker PNG");
  // Ignore unrelated API stubs; fail on errors from the media workspaces themselves.
  assert.deepEqual(errors.filter(e=>/ams|imageEditor|v1lt|emoteCanvas|stage1|motion-studio/i.test(e)),[]);
  console.log("PASS mobile media-tool functional suite");
 }finally{await browser?.close();await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true})}
