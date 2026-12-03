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
assert.ok(ui.includes("downloadServerMp4")&&ui.includes("/api/scrapr/youtube/mp4/qualities?id=")&&
 ui.includes('const root="/api/scrapr/youtube/mp4"')&&ui.includes('state.status==="ready"&&state.fileReady===true')&&
 ui.includes('headers:{range:"bytes=0-0",accept:"video/mp4"}')&&ui.includes("fileProbe.status!==206"),
 "The public downloader must use the server MP4 fallback only after quality discovery and file validation");
assert.ok(!ui.includes("Railway"),"Backend vendor names must remain hidden from the public UI");
assert.ok(ui.includes("downloadYoutubeProgressiveCandidate")&&ui.includes("muxYoutubeMp4")&&
 ui.includes("async function inspectMp4Blob")&&ui.includes("Math.abs(dimensions.height-expectedHeight)>3"),
 "The browser path validates progressive MP4 or locally muxed tracks and checks final file dimensions before download");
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
console.log("ARYANZZ MP4 backend remains isolated; public UI uses verified local sources only");
