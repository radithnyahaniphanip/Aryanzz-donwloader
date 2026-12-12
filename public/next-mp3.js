import {verifyExactMp3Output} from "./next-exact-mp3.mjs";
export const NEXT_MP3_RATES=Object.freeze([128,192,256,320]);
const HZ=48000,LIMIT=180;
const sourceTag=Object.freeze({
  TIT2:"Sintel — Official Trailer Audio",
  TPE1:"Blender Foundation · music by Jan Morgenstern",
  TCOP:"CC BY 3.0 — https://creativecommons.org/licenses/by/3.0/",
  TENC:"Converted from the Xiph FLAC original. Source: https://media.xiph.org/video/derf/flac/Sintel/sintel_trailer-audio.flac"
});
function syncSize(n){return [(n>>21)&127,(n>>14)&127,(n>>7)&127,n&127];}
function tagged(bytes){
 const enc=new TextEncoder(),frames=Object.entries(sourceTag).map(([id,value])=>{
   const pt=enc.encode(value),f=new Uint8Array(11+pt.length);
   f.set(enc.encode(id));f.set(syncSize(pt.length+1),4);f[10]=3;f.set(pt,11);return f;
 });
 const size=frames.reduce((n,f)=>n+f.length,0),out=new Uint8Array(10+size+bytes.length);
 out.set([73,68,51,4,0,0,...syncSize(size)]);let i=10;
 for(const f of frames){out.set(f,i);i+=f.length;}out.set(bytes,i);return out;
}
async function encode(left,right,rate,signal,onProgress){
 signal?.throwIfAborted();
 const worker=new Worker(new URL("./next-mp3-worker.js",import.meta.url));
 try{return await new Promise((resolve,reject)=>{
   const stop=()=>reject(signal.reason);
   const done=fn=>x=>{signal?.removeEventListener("abort",stop);fn(x);};
   const ok=done(resolve),fail=done(reject);
   worker.onmessage=({data})=>{
    if(data?.bytes instanceof ArrayBuffer)ok(new Uint8Array(data.bytes));
    else if(data?.error)fail(new Error("Encoder MP3 belum berhasil."));
    else if(Number.isFinite(data?.progress))onProgress(Math.max(0,Math.min(.99,data.progress)));
   };
   worker.onerror=()=>fail(new Error("Encoder MP3 belum bisa dimuat."));
   signal?.addEventListener("abort",stop,{once:true});
   if(signal?.aborted)stop();
   else worker.postMessage({left,right,rate},[left.buffer,right.buffer]);
  });
 }finally{worker.terminate();}
}
export async function convertNextMp3(source,choice,rate,{signal,onPhase=()=>{},onProgress=()=>{}}={}){
 if(!NEXT_MP3_RATES.includes(rate)||choice.ext!=="flac"||choice.openAudioId!=="sintel-trailer-audio"||source.type!=="audio/flac")throw new Error("Konversi belum tersedia untuk sumber ini.");
 const stop=AbortSignal.any([signal,AbortSignal.timeout(85000)].filter(Boolean));
 stop.throwIfAborted();const AC=globalThis.AudioContext||globalThis.webkitAudioContext;
 if(!AC)throw Error("Browser tidak mendukung pembacaan audio.");
 const context=new AC({sampleRate:HZ});
 try{
   onPhase("Membaca audio asli…");
   const decoded=await context.decodeAudioData(await source.arrayBuffer());
   stop.throwIfAborted();
   if(decoded.sampleRate!==HZ||decoded.duration<=0||decoded.duration>LIMIT||decoded.numberOfChannels!==2)throw new Error("Audio sumber tidak memenuhi syarat konversi.");
   const duration=decoded.duration;
   onPhase("Mengonversi MP3 "+rate+" kbps…");
   const raw=await encode(decoded.getChannelData(0).slice(),decoded.getChannelData(1).slice(),rate,stop,onProgress);
   stop.throwIfAborted();
   onPhase("Memeriksa bitrate dan membaca MP3 utuh…");
   const result=tagged(raw);
   verifyExactMp3Output(result,{bitrate:rate,sampleRate:HZ,durationSeconds:duration,maxBytes:10*1024*1024});
   const playable=await context.decodeAudioData(result.slice().buffer);
   stop.throwIfAborted();
   if(Math.abs(playable.duration-duration)>.35)throw new Error("Durasi MP3 tidak sesuai sumber.");
   return new Blob([result],{type:"audio/mpeg"});
 }finally{await context.close().catch(()=>{});}
}
