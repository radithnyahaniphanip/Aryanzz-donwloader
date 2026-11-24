import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {EventEmitter} from "node:events";
import {PassThrough} from "node:stream";
import http from "node:http";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const {createYoutubeMp4Service}=require("../integrations/scrapr-bridge/youtube-mp4.cjs");
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const ui=read("public/downloader.js"),worker=read("src/scrapr-integration.js");
assert.ok(worker.includes('code:"MP4_UPSTREAM_NON_JSON"'));
assert.ok(worker.includes('upstreamStatus:response.status'));
assert.ok(worker.includes('const payload=(await response.text()).slice(0,12000)'));
assert.ok(!worker.includes('error:"Respons MP4 server tidak valid."'));
assert.ok(ui.includes('function addRailwayYoutubeMp4Panel(box,videoUrl,runIsCurrent,controls=null)'));
assert.ok(ui.includes('select.hidden=!!controls'),"HD must not show a duplicate empty picker");
assert.ok(ui.includes('download.hidden=!!controls'),"HD should use the existing download button");
assert.ok(ui.includes('option.dataset.railway="true"'),"Actual confirmed HD height becomes a quality option");
assert.ok(ui.includes('controls.start.addEventListener("click",event=>'));
assert.ok(ui.includes('event.preventDefault();event.stopImmediatePropagation()'));
assert.ok(ui.includes('if(runIsCurrent()&&panel.isConnected)check.click()'),"Quality probing should be automatic");
assert.ok(ui.includes('option.disabled=false'),"An adaptive quality only becomes enabled upon metadata confirmation");
assert.ok(ui.includes('HTML')&&ui.includes('HTTP "+response.status'),"Non-JSON 502 must show actionable HTTP diagnosis");
assert.ok(ui.includes('controls.refreshStart?.()'));
assert.ok(ui.includes("addRailwayYoutubeMp4Panel(box,url.href,()=>runId===analysisRunId"),"Railway MP4 fallback must be mounted on pasted YouTube links");
function spawnMock(successfulFallback=false){
  return (_command,args)=>{
    const child=new EventEmitter();
    child.stdout=new PassThrough();child.stderr=new PassThrough();child.kill=()=>{};
    const fallback=args.includes("--extractor-args");
    queueMicrotask(()=>{
      if(fallback&&successfulFallback){
        child.stdout.write(JSON.stringify({
          id:"dQw4w9WgXcQ",title:"Test Public Video",duration:125,
          formats:[{ext:"mp4",height:720,vcodec:"avc1",acodec:"none"},
            {ext:"m4a",vcodec:"none",acodec:"mp4a"}]
        }));
        child.emit("close",0);
      }else{
        child.stderr.write("ERROR: temporary public metadata source connection failed\n");
        child.emit("close",1);
      }
    });
    return child;
  };
}
async function exercise(fallbackWorks){
  const app=createYoutubeMp4Service({spawn:spawnMock(fallbackWorks)});
  const server=http.createServer((req,res)=>void app.handle(req,res,new URL(req.url,"http://localhost")));
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  try{
    const response=await fetch("http://127.0.0.1:"+server.address().port+"/youtube/mp4/qualities?id=dQw4w9WgXcQ");
    assert.equal(response.headers.get("content-type")?.includes("json"),true);
    const body=await response.json();
    if(fallbackWorks){
      assert.equal(response.status,200);
      assert.deepEqual(body.heights,[720]);
    }else{
      assert.equal(response.status,502);
      assert.equal(body.code,"YOUTUBE_METADATA_UNAVAILABLE");
      assert.match(body.error,/Server belum mendapatkan format MP4 yang valid/);
       assert.equal(body.retryable,true,"Temporary server-source failures should be retriable without leaking upstream URLs");
    }
  }finally{app.close();await new Promise(resolve=>server.close(resolve))}
}
await exercise(false);
await exercise(true);
console.log("ARYANZZ HD: real 502 JSON, bounded yt-dlp retry and restored in-page Railway fallback passed");
