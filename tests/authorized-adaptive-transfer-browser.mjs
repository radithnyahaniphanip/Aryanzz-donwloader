import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createHash} from "node:crypto";
const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT);
const src=readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
const slice=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const production=slice("  function addReadyDownloadLink(","  async function holdSlideshowFrame")+
  slice("  async function readBrowserChunk(","  function exactRangeTotal")+
  slice("  async function fetchWithHeaderTimeout(","  async function fetchYoutubeTrackRanges")+
  slice("  function youtubeMuxMemoryBudget(","  async function probeYoutubeTrack")+
  slice("  async function fetchYoutubeTrack(item","  async function waitForServiceWorkerController");
const temp=mkdtempSync(join(tmpdir(),"aryanzz-adaptive-owned-"));
const sha=b=>createHash("sha256").update(b).digest("hex");
const ff=(args)=>execFileSync("ffmpeg",["-v","error","-y",...args]);
let browser;
try{
  const video=join(temp,"video.mp4"),audio=join(temp,"audio.m4a"),merged=join(temp,"merged.mp4");
  ff(["-f","lavfi","-i","color=c=blue:s=320x240:r=6:d=2","-an","-c:v","libx264","-threads","1","-preset","ultrafast","-pix_fmt","yuv420p",video]);
  ff(["-f","lavfi","-i","anullsrc=r=44100:cl=stereo","-t","2","-c:a","aac",audio]);
  ff(["-i",video,"-i",audio,"-map","0:v:0","-map","1:a:0","-c","copy","-movflags","+faststart","-shortest",merged]);
  const vb=readFileSync(video),ab=readFileSync(audio),mb=readFileSync(merged);
  browser=await chromium.launch({headless:true,executablePath:process.env.ARYANZZ_CHROMIUM_PATH||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
  const ctx=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,acceptDownloads:true});
  await ctx.route("**/*",route=>route.abort());
  const page=await ctx.newPage(),downloads=[];
  page.on("download",d=>downloads.push(d));
  for(const kind of ["valid","missing-audio","truncated"]){
    await page.setContent('<main id="fixture"><div id="track" role="progressbar"><i id="bar"></i></div><p id="text"></p><p id="meta"></p></main>');
    const result=await page.evaluate(async({production,video,audio,merged,kind})=>{
      const v=Uint8Array.from(video),a=Uint8Array.from(audio),m=Uint8Array.from(merged);
      let fileCommitted=false,engineCalls=0;const loaded={};
      const factory=new Function("activeDownloadController","fetch","browserHybridMediaUrl","formatDownloadSize","formatDownloadRate","updateDownloadProgress","downloadResumePrefix","probeYoutubeTrack","fetchYoutubeTrackRanges","loadBrowserFfmpeg","safeFilename","remember","clearDownloadChunks","directMediaSignatureMatches",production+"\nreturn muxYoutubeMp4;");
      const ctrl=new AbortController(),read=(_url)=> {
        const track=new URL(_url,location.href).pathname.endsWith("audio.m4a")?a:v;
        return Promise.resolve(new Response(track,{headers:{"content-type":"application/octet-stream","content-length":String(track.length)}}));
      };
      // Real native FFmpeg mux result is precomputed outside Chromium from the
      // two actual synthetic input files. This adapter tests the production
      // handoff/validation pipeline, not a network or WASM provider.
      const engine={async writeFile(name,bytes){loaded[name]=bytes;},async deleteFile(){},async exec(){engineCalls++;if(!loaded["aryanzz-video.mp4"]||!loaded["aryanzz-audio.m4a"])return 1;return 0;},async readFile(){return kind==="missing-audio"?v:kind==="truncated"?m.subarray(0,m.length-10):m;},on(){},off(){}};
      const mux=factory(ctrl,read,url=>new URL(url),String,String,
        (_b,_p,_m,data)=>{document.getElementById("meta").textContent=String(data.received);},()=>"",
        async item=>({totalBytes:item.mode==="video"?v.length:a.length}),
        async()=>{throw Error("No range path in this fixture");},
        async()=>engine,String,()=>{fileCommitted=true},async()=>{},
        bytes=>bytes&&String.fromCharCode(...bytes.subarray(4,8))==="ftyp");
      try{
        const output=await mux({mode:"video",ext:"mp4",height:240,url:"https://fixture.invalid/owned-video.mp4"},{mode:"audio",ext:"m4a",url:"https://fixture.invalid/audio.m4a"},{title:"Owned synthetic clip",duration:2,url:"https://fixture.invalid/owned"},document.getElementById("bar"),document.getElementById("text"),document.getElementById("meta"),1);
        return {output,fileCommitted,engineCalls,label:document.getElementById("text").textContent};
      }catch(error){return {error:String(error.message),engineCalls,fileCommitted};}
    },{production,video:[...vb],audio:[...ab],merged:[...mb],kind});
    if(kind==="valid"){
      assert.equal(result.fileCommitted,true);
      assert.match(result.label,/terverifikasi.*browser/i);
      await page.waitForFunction(()=>document.querySelector("[data-aryanzz-retry-download]")!==null);
      const wait=Date.now()+10000;while(!downloads.length&&Date.now()<wait)await new Promise(r=>setTimeout(r,25));
      assert.equal(downloads.length,1);assert.equal(await downloads[0].failure(),null);
      assert.equal(sha(readFileSync(await downloads[0].path())),sha(mb),"Chrome saves only the verified native MP4 bytes.");
    }else{
      assert.equal(result.fileCommitted,false);
      assert.match(result.error,/belum bisa dikonversi/i);
      assert.equal(downloads.length,1,"Invalid output must not start a second download.");
    }
  }
  console.log("PASS Android-sized Chromium adaptive video+silent audio: native verified MP4 handoff, no-audio and truncated outputs refused.");
  await ctx.close();
}finally{await browser?.close();rmSync(temp,{recursive:true,force:true})}
