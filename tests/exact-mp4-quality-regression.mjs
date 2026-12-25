import assert from "node:assert/strict";
import {readFileSync,mkdtempSync,rmSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {runInNewContext} from "node:vm";

const source=readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
const start=source.lastIndexOf("    async function downloadFile(");
const end=source.indexOf("  function addAudioDiscovery",start);
const origin="https://fixture.invalid";
const profiles=[[854,480],[1280,720],[1920,1080],[2560,1440],[3840,2160],[7680,4320]];
const temp=mkdtempSync(join(tmpdir(),"aryanzz-exact-mp4-"));
function run(program,args){
  const p=spawnSync(program,args,{encoding:"utf8",timeout:30000});
  assert.equal(p.status,0,p.error?.message||p.stderr||program+" failed");
  return p.stdout;
}
try {
  const measured=new Map();
  for(const [width,height] of profiles){
    const file=join(temp,height+".mp4");
    run("ffmpeg",["-v","error","-f","lavfi","-i","color=blue:s="+width+"x"+height+":r=4:d=0.25",
      "-f","lavfi","-i","sine=frequency=440:duration=0.25","-c:v","libx264","-threads","1","-preset","ultrafast",
      "-pix_fmt","yuv420p","-c:a","aac","-shortest","-y",file]);
    const streams=JSON.parse(run("ffprobe",["-v","error","-show_streams","-of","json",file])).streams;
    const video=streams.find(s=>s.codec_type==="video");
    assert.deepEqual([video?.width,video?.height],[width,height]);
    assert.equal(streams.find(s=>s.codec_type==="audio")?.codec_name,"aac");
    run("ffmpeg",["-v","error","-xerror","-threads","1","-i",file,"-f","null","-"]);
    const bytes=readFileSync(file);
    assert.equal(bytes.toString("ascii",4,8),"ftyp");
    measured.set(height,bytes.length);
  }
  const probes=[],handoffs=[],history=[];
  let refusedHeight=0;
  const download=runInNewContext(source.slice(start,end)+"\ndownloadFile",{
    URL, DOMException, activeDownloadController:null, canStageExactMp4:()=>false, location:{origin}, safeUrl:raw=>new URL(raw),safeFilename:String,
    downloadTimeoutSignal:()=>null,
    fetch:async input=>{
      const u=new URL(input);
      assert.equal(u.origin+u.pathname,origin+"/api/social-file");
      assert.equal(u.searchParams.get("probe"),"1");
      const height=Number(u.searchParams.get("fixtureHeight"));probes.push(height);
      return height===refusedHeight?Response.json({valid:false,error:"Source no longer serves this profile"},{status:404})
        :Response.json({valid:true,bytes:measured.get(height),extension:"mp4",mimeType:"video/mp4"});
    },
    handoffDownloadToChrome:(_container,href,name)=>handoffs.push([href,name]),
    remember:(_url,_filename,_mode,height)=>history.push(height)
  });
  const candidates=profiles.map(([,height])=>({mode:"video",ext:"mp4",height,downloadUrl:origin+"/api/social-file?fixtureHeight="+height}));
  const bar={parentElement:{}};
  for(const [,height] of profiles){
    probes.length=0;handoffs.length=0;
    const file=await download("https://example.test/owned","video",height,bar,{}, {formats:candidates,title:"Owned fixture"},"mp3",{});
    assert.equal(file,"Owned fixture.mp4");
    assert.deepEqual(probes,[height],"Probe only the selected source-confirmed height.");
    assert.equal(handoffs.length,1,"One native handoff for verified progressive MP4.");
    const handoff=new URL(handoffs[0][0]);
    assert.equal(handoff.searchParams.get("fixtureHeight"),String(height));
    assert.equal(handoff.searchParams.get("expected"),String(measured.get(height)));
    assert.equal(history.at(-1),height);
  }
  probes.length=0;handoffs.length=0;refusedHeight=4320;
  await assert.rejects(download("https://example.test/owned","video",4320,bar,{}, {formats:candidates,title:"Owned fixture"},"mp3",{}),/Tidak ada format yang lolos/);
  assert.deepEqual(probes,[4320],"8K failure must not probe or substitute any lower resolution.");
  assert.equal(handoffs.length,0);
  await assert.rejects(download("https://example.test/owned","video",180,bar,{}, {formats:candidates,title:"Owned fixture"},"mp3",{}),/180p tidak|tidak menyediakan video 180p/);
  assert.equal(handoffs.length,0);
  probes.length=0;handoffs.length=0;refusedHeight=0;
  const original={...candidates[0],height:undefined};
  assert.equal(await download("https://example.test/owned","video",0,bar,{}, {formats:[original],title:"Original"},"mp3",{}),"Original.mp4");
  assert.deepEqual(probes,[480],"Original mode may probe valid bytes without height metadata.");
  assert.equal(handoffs.length,1,"Original mode remains a native transfer without inventing a resolution.");
  assert.equal(history.at(-1),0);
  assert.match(source,/const hasVideoTransfer=directMedia&&info\.type==="video"\|\|heights\.length>0\|\|unknownOriginalVideo/);
  assert.match(source,/start\.disabled=mode\.value==="video"&&!hasVideoTransfer/);
  assert.match(source,/premiumResolutions\?4320:1080/);
  assert.match(source,/!browserYoutubeFormats\.some\(item=>Number\(item\.height\)===selectedHeight\)/);
  console.log("PASS owned progressive MP4 480/720/1080/1440/2160/4320p exact bytes and native handoff contract; no fallback on unavailable profile.");
}finally{rmSync(temp,{recursive:true,force:true});}
