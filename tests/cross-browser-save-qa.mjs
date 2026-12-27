import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import{execFileSync}from"node:child_process";
import{readFileSync}from"node:fs";
import{createServer}from"node:http";
const engine=process.env.ARYANZZ_BROWSER_ENGINE||"chromium";
const browserType=(await import(process.env.ARYANZZ_TAP_PLAYWRIGHT||"playwright"))[engine];
assert.ok(browserType);
const down=readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
const title=readFileSync(new URL("../public/v674.js",import.meta.url),"utf8");
const playlist=readFileSync(new URL("../public/playlist-workspace.js",import.meta.url),"utf8");
const helper=down.slice(down.indexOf("  function addReadyDownloadLink("),down.indexOf("  async function holdSlideshowFrame("));
const titleHelper=title.slice(title.indexOf("function mediaAbortSignal("),title.indexOf("function initSearch()"));
assert.match(playlist,/window\.ARYANZZMediaIntent=\{url:dest,mode:requested\}/);
assert.match(playlist,/analyze\.click\(\)/);
const clips={
 png:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64"),
 mp4:execFileSync("ffmpeg",["-v","error","-f","lavfi","-i","color=s=320x240:r=8","-f","lavfi","-i","sine=frequency=440","-t","1","-c:v","libx264","-c:a","aac","-movflags","frag_keyframe+empty_moov","-f","mp4","pipe:1"]),
 mp3:execFileSync("ffmpeg",["-v","error","-f","lavfi","-i","sine=frequency=440:duration=1","-b:a","192k","-f","mp3","pipe:1"])
};
const sha=data=>createHash("sha256").update(data).digest("hex");
const server=createServer((req,res)=>{
 const route=new URL(req.url,"http://localhost").pathname;
 const ext=route.split(".").at(-1);
 if(route.startsWith("/fixture.")&&clips[ext]){
  const file=clips[ext];res.writeHead(200,{"content-type":ext==="mp4"?"video/mp4":ext==="png"?"image/png":"audio/mpeg","content-length":file.length,"content-disposition":"attachment; filename=fixture."+ext});return res.end(file);
 }
 res.writeHead(200,{"content-type":"text/html"});res.end('<!doctype html><body><div id="result"></div><button id="prepare">Prepare authorized fixture</button><script>'+helper+titleHelper+'</script></body>');
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port;
const browser=await browserType.launch({headless:true,...(engine==="chromium"?{executablePath:process.env.ARYANZZ_CHROMIUM_PATH||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]}:{})});
try{
 const ctx=await browser.newContext({acceptDownloads:true});
 try{
  for(const ext of ["mp4","mp3","png"]){
   for(const route of ["link","title","blob"]){
    const page=await ctx.newPage(),downloads=[];
    page.on("download",d=>downloads.push(d));
    await page.goto(origin+"/");
    await page.evaluate(({ext,route})=>{
      // Emulate browser settings that suppress synthetic automatic clicks;
      // no actual user gesture or browser policy is bypassed.
      const click=HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click=function(){if(this.dataset.aryanzzAutoDownload==="true")return;return click.call(this);};
      document.querySelector("#prepare").addEventListener("click",async()=>{
       const container=document.querySelector("#result"),href="/fixture."+ext,filename="fixture."+ext;
       if(route==="blob"){const response=await fetch(href);await saveBrowserBlob(await response.blob(),filename,container,"Simpan "+ext);}
       else if(route==="title")saveTitleFile(container,href,filename,"Simpan "+ext);
       else addReadyDownloadLink(container,href,filename,"Simpan "+ext);
      });
    },{ext,route});
    await page.locator("#prepare").click();
    const retry=page.getByRole("link",{name:"Simpan "+ext});
    await retry.waitFor();assert.equal(downloads.length,0,"No download should be claimed by preparation");
    const pending=page.waitForEvent("download",{timeout:12000});
    await retry.click();
    const artifact=await pending;assert.equal(await artifact.failure(),null);
    assert.match(artifact.suggestedFilename(),new RegExp("\\."+ext+"$"));
    assert.equal(sha(readFileSync(await artifact.path())),sha(clips[ext]));
    assert.equal(await retry.isVisible(),true,"Verified save remains available after browser rejection");
    await page.close();
    console.log("PASS",engine,route,ext,"manual gesture and exact bytes");
   }
  }
  const page=await ctx.newPage();await page.goto(origin+"/");
  const compatibility=await page.evaluate(async()=>{
   // No platform-specific AbortSignal.any/timeout needed, even on old WebKit/Gecko.
   const parent=new AbortController(),signal=mediaAbortSignal([parent.signal],1000);
   parent.abort();const timeout=mediaAbortSignal([],5);
   await new Promise(r=>setTimeout(r,40));
   return [signal.aborted,timeout.aborted,timeout.reason?.name];
  });
  assert.deepEqual(compatibility,[true,true,"TimeoutError"]);
  await page.close();
 }finally{await ctx.close();}
}finally{await browser.close();await new Promise(r=>server.close(r));}
