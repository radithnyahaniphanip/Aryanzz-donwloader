import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { Readable } from "node:stream";
import { runInNewContext } from "node:vm";
import { createYoutubeMp4Service } from "../integrations/scrapr-bridge/youtube-mp4.cjs";

const temp = mkdtempSync(join(tmpdir(),"aryanzz-owned-output-"));
function run(program,args){
  const p=spawnSync(program,args,{encoding:"utf8",timeout:20000});
  assert.equal(p.status,0,p.error?.message||p.stderr||program+" failed");
  return p.stdout;
}
function probe(file){
  const data=JSON.parse(run("ffprobe",["-v","error","-show_streams","-of","json",file]));
  run("ffmpeg",["-v","error","-xerror","-i",file,"-f","null","-"]); // Full decode.
  return data.streams;
}
const source=readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
const mp3Logic=source.slice(source.indexOf("  async function convertYoutubeAudioStreamToMp3("),source.indexOf("  async function downloadYoutubeProgressiveCandidate("));
const scratchJobs=new Set();
let service;
try{
  const nativeSource=join(temp,"source.mp3");
  run("ffmpeg",["-v","error","-f","lavfi","-i","sine=frequency=440:duration=2","-c:a","libmp3lame","-b:a","128k","-y",nativeSource]);
  assert.equal(Number(probe(nativeSource)[0].bit_rate),128000);
  let saved;
  // Native FFmpeg stands in for WASM transport; run the actual browser handler and its encoder arguments.
  const engine={writeFile:async(name,data)=>writeFileSync(join(temp,name),data),
    exec:async(args)=>spawnSync("ffmpeg",args,{cwd:temp,timeout:20000}).status,
    readFile:async(name)=>readFileSync(join(temp,name)),
    deleteFile:async(name)=>rmSync(join(temp,name),{force:true})};
  const convert=runInNewContext(mp3Logic+"\nconvertYoutubeAudioStreamToMp3",{
    navigator:{deviceMemory:4}, activeDownloadController:null, Blob,
    formatDownloadSize:String, safeFilename:String,
    loadBrowserFfmpeg:async()=>engine,
    saveBrowserBlob:async(blob)=>{saved=Buffer.from(await blob.arrayBuffer());}
  });
  for (const rate of [192,256,320]){
    await convert(readFileSync(nativeSource),"mp3",{title:"owned"}, {style:{}},{},{},rate);
    const output=join(temp,"verified-"+rate+".mp3");writeFileSync(output,saved);
    const streams=probe(output);
    assert.equal(streams.length,1);
    assert.equal(streams[0].codec_name,"mp3");
    assert.equal(Number(streams[0].sample_rate),44100);
    assert.equal(Number(streams[0].bit_rate),rate*1000);
  }

  const videoId="qaFixture01", profiles=[180,360,480];
  let time=0, forceWrongHeight=false;
  const fileByHeight=new Map();
  service=createYoutubeMp4Service({now:()=>time,spawn:(program,args,options)=>{
    if(program==="ffprobe")return spawn(program,args,options);
    assert.equal(program,"yt-dlp");
    if(args.includes("--dump-single-json")){
      const info={id:videoId,title:"Owned synthetic fixture",duration:1,formats:profiles.map(height=>({height,ext:"mp4",vcodec:"h264",acodec:"aac"}))};
      return spawn(process.execPath,["-e","process.stdout.write(process.argv[1])",JSON.stringify(info)],options);
    }
    // No yt-dlp or external provider runs: inject deterministic owned A/V where the service expects its file.
    const selector=args[args.indexOf("-f")+1];
    const heights=[...selector.matchAll(/\[height=(\d+)\]/g)].map(m=>Number(m[1]));
    const height=heights[0];assert.ok(profiles.includes(height)&&heights.every(h=>h===height));
    const output=args[args.indexOf("-o")+1].replace("%(ext)s","mp4");
    scratchJobs.add(dirname(output));fileByHeight.set(height,output);
    const realHeight=forceWrongHeight?180:height;
    return spawn("ffmpeg",["-v","error","-f","lavfi","-i","color=c=blue:s=320x"+realHeight+":r=10:d=1","-f","lavfi","-i","sine=frequency=440:duration=1","-c:v","libx264","-pix_fmt","yuv420p","-c:a","aac","-shortest","-y",output],options);
  }});
  async function request(path,body){
    const req=Readable.from(body?[Buffer.from(JSON.stringify(body))]:[]);req.method=body?"POST":"GET";req.socket={remoteAddress:"fixture"};
    let status,payload;
    await service.handle(req,{writeHead:code=>{status=code;},end:data=>{payload=JSON.parse(data);}},new URL(path,"https://fixture.invalid"));
    return {status,...payload};
  }
  const choices=await request("/youtube/mp4/qualities?id="+videoId);
  assert.deepEqual(choices.heights,profiles);
  assert.equal((await request("/youtube/mp4/jobs",{videoId,height:720})).code,"QUALITY_UNAVAILABLE");
  async function resultFor(height){
    time+=61_000; // Let the service's ordinary per-client quota window reset.
    const job=await request("/youtube/mp4/jobs",{videoId,height});
    assert.equal(job.status,"processing",job.error);
    for(let i=0;i<120;i++){
      const result=await request("/youtube/mp4/jobs/"+job.id);
      if(result.status!=="processing")return result;
      await new Promise(resolve=>setTimeout(resolve,25));
    }
    assert.fail("Synthetic MP4 job timed out");
  }
  for(const height of profiles){
    const result=await resultFor(height);
    assert.equal(result.status,"ready",result.error);
    assert.equal(result.actualHeight,height);
    const streams=probe(fileByHeight.get(height));
    assert.equal(streams.find(s=>s.codec_type==="video")?.height,height);
    assert.equal(streams.find(s=>s.codec_type==="audio")?.codec_name,"aac");
  }
  forceWrongHeight=true;
  assert.equal((await resultFor(480)).status,"failed","Do not serve synthetic 180p bytes as requested 480p");
  console.log("PASS owned media: MP4 180/360/480p with audio, wrong-height rejected; MP3 192/256/320 kbps fully decode.");
}finally{
  service?.close();
  for(const path of scratchJobs)rmSync(path,{recursive:true,force:true});
  rmSync(temp,{recursive:true,force:true});
}
