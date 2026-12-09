"use strict";
import {scraprBridgeOrigin} from "./scrapr-bridge.js";

const VIDEO_HEIGHTS = new Set([144,180,240,360,480,720,1080,1440,2160,4320]);
const AUDIO_BITRATES = new Set([128,192,256,320]);
const JOB_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const YOUTUBE_HOSTS = new Set(["youtube.com","www.youtube.com","m.youtube.com","music.youtube.com","youtu.be","www.youtu.be","youtube-nocookie.com","www.youtube-nocookie.com"]);

function json(data,status=200,extraHeaders={}) {
  const headers = new Headers({"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"});
  for (const [key,value] of Object.entries(extraHeaders)) headers.set(key,value);
  return new Response(JSON.stringify(data),{status,headers});
}
function youtubeVideoId(raw) {
  try {
    const url = new URL(String(raw||""));
    if (!["https:","http:"].includes(url.protocol) || url.username || url.password || url.port) return "";
    const host = url.hostname.toLowerCase().replace(/\.$/,"");
    if (!YOUTUBE_HOSTS.has(host)) return "";
    let id = "";
    if (host === "youtu.be" || host === "www.youtu.be") id = url.pathname.split("/").filter(Boolean)[0] || "";
    else {
      id = url.searchParams.get("v") || "";
      if (!id) {
        const match = url.pathname.match(/^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})(?:\/|$)/);
        id = match?.[1] || "";
      }
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : "";
  } catch { return ""; }
}
function allowedBridgePath(pathname,method) {
  const verb = String(method||"GET").toUpperCase();
  if (pathname === "/youtube/mp4/qualities" || pathname === "/youtube/mp4/health" || pathname === "/youtube/audio/health") return verb === "GET";
  if (pathname === "/youtube/mp4/jobs" || pathname === "/youtube/audio/jobs") return verb === "POST";
  if (/^\/youtube\/mp4\/jobs\/[a-f0-9-]{36}(?:\/file)?$/i.test(pathname)) return verb === "GET";
  if (/^\/youtube\/audio\/jobs\/[a-f0-9-]{36}(?:\/file)?$/i.test(pathname)) return verb === "GET";
  return false;
}
async function bridgeFetch(env,path,options={}) {
  const origin = scraprBridgeOrigin(env);
  if (!origin) return {response:null,status:503,error:"URL Railway Scrapr Bridge belum dikonfigurasi."};
  const token = String(env?.SCRAPR_BRIDGE_TOKEN||"").trim();
  if (token.length < 24) return {response:null,status:503,error:"Autentikasi Railway Scrapr Bridge belum dikonfigurasi."};
  const method = String(options.method||"GET").toUpperCase();
  let target;
  try { target = new URL(path,origin); } catch { return {response:null,status:400,error:"Rute backend tidak valid."}; }
  if (target.origin !== origin || !allowedBridgePath(target.pathname,method)) return {response:null,status:400,error:"Rute backend tidak diizinkan."};
  const headers = new Headers({accept:options.binary?"*/*":"application/json"});
  headers.set("authorization","Bearer "+token);
  if (options.range) headers.set("range",String(options.range));
  const init = {method,headers,cache:"no-store",redirect:"manual"};
  if (method === "POST") {
    headers.set("content-type","application/json");
    init.body = JSON.stringify(options.body||{});
  }
  if (!options.noTimeout) init.signal = AbortSignal.timeout(Math.max(1000,Math.min(300000,Number(options.timeoutMs)||12000)));
  try {
    const response = await fetch(target.href,init);
    return {response,status:response.status,error:""};
  } catch (error) {
    return {response:null,status:502,error:error?.name === "TimeoutError" ? "Backend yt-dlp melewati batas waktu respons." : "Backend yt-dlp Railway tidak dapat dijangkau."};
  }
}
async function responseJson(result) {
  if (!result?.response) return {};
  return await result.response.json().catch(()=>({}));
}

export async function scraprYoutubeInfo(rawUrl,env) {
  const videoId = youtubeVideoId(rawUrl);
  if (!videoId) return null;
  const [mp4,audio] = await Promise.all([
    bridgeFetch(env,"/youtube/mp4/qualities?id="+encodeURIComponent(videoId),{timeoutMs:25000}),
    bridgeFetch(env,"/youtube/audio/health",{timeoutMs:8000})
  ]);
  const [mp4Data,audioData] = await Promise.all([responseJson(mp4),responseJson(audio)]);
  const audioAvailable = audio.response?.ok === true && audioData.ok === true;
  const audioBitrates = audioAvailable
    ? [...new Set((Array.isArray(audioData.bitrates) && audioData.bitrates.length ? audioData.bitrates : [128,192,256])
      .map(Number).filter(rate=>[128,192,256,320].includes(rate)))].sort((a,b)=>a-b)
    : [];
  const heights = mp4.response?.ok === true && mp4Data.ok === true && Array.isArray(mp4Data.heights)
    ? [...new Set(mp4Data.heights.map(Number).filter(height=>VIDEO_HEIGHTS.has(height)))].sort((a,b)=>a-b)
    : [];
  const recognizableYoutubeError = /^YOUTUBE_/.test(String(mp4Data.code||""));
  // A provider error is useful diagnostic information, not proof that media
  // can be downloaded. Keep the diagnostic card visible without advertising
  // the provider as ready or exposing unavailable quality choices.
  const providerReady = audioAvailable || heights.length > 0;
  if (!providerReady && !recognizableYoutubeError && mp4.response?.ok !== true) return null;
  const formats = [
    ...heights.map(height=>({mode:"video",ext:"mp4",mimeType:"video/mp4",height,label:height+"p MP4",videoOnly:false,verified:true})),
    ...(audioAvailable?[{mode:"audio",ext:"mp3",mimeType:"audio/mpeg",label:"MP3",verified:true}]:[])
  ];
  const mp4Error = heights.length ? "" : String(mp4Data.error||mp4.error||"Server belum menemukan kualitas MP4 yang dapat dibuat untuk video ini.").slice(0,350);
  return {
    ok:true,videoId,title:String(mp4Data.title||"Video YouTube").slice(0,300),
    thumbnail:typeof mp4Data.thumbnail==="string"?mp4Data.thumbnail:null,
    duration:Number(mp4Data.duration)||null,type:"video",mediaMode:"video",
    providerName:"Self-hosted yt-dlp",provider:"Railway yt-dlp + FFmpeg",
    providerReady,backend:"railway-ytdlp-scrapr-bridge",
    formats,serverMp4Heights:heights,serverMp3Available:audioAvailable,serverMp3Bitrates:audioBitrates,
    audioAvailable,serverMp4Error:mp4Error,
    serverMp4Code:String(mp4Data.code||"").slice(0,80),
    serverMp3Error:audioAvailable?"":String(audioData.error||audio.error||"Layanan MP3 belum siap.").slice(0,250),
    serverMp4MaximumHeight:Number(mp4Data.maximumHeight)||Math.max(0,...heights),
    serverMp4MaxFileMB:380,serverMp3MaxFileMB:65,
    serverMaxDurationMinutes:30,
    message:providerReady
      ?"YouTube diproses melalui yt-dlp + FFmpeg di Railway. Kualitas hanya ditampilkan jika server benar-benar mendeteksinya; file diperiksa sebelum dikirim."
      :"Backend terdeteksi, tetapi YouTube belum memberikan akses media yang dapat diverifikasi. Pilihan unduhan dinonaktifkan sampai sumber dapat diakses."
  };
}

async function forwardJson(result) {
  if (!result.response) return json({ok:false,error:result.error||"Backend tidak dapat dijangkau."},result.status||502);
  const data = await responseJson(result);
  return json(data,result.response.status);
}
function fileResponse(result,expectedType) {
  if (!result.response) return json({ok:false,error:result.error||"Backend file tidak dapat dijangkau."},result.status||502);
  const response = result.response;
  if (![200,206].includes(response.status)) return forwardJson(result);
  const upstreamType = String(response.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
  if (upstreamType !== expectedType) {
    response.body?.cancel().catch(()=>{});
    return json({ok:false,error:"Backend tidak mengirim file "+expectedType+" yang valid."},502);
  }
  const headers = new Headers({
    "content-type":expectedType,
    "cache-control":"private, no-store",
    "x-content-type-options":"nosniff",
    "accept-ranges":response.headers.get("accept-ranges")||"bytes"
  });
  for (const name of ["content-disposition","content-length","content-range","etag","last-modified"]) {
    const value = response.headers.get(name);
    if (value) headers.set(name,value);
  }
  return new Response(response.body,{status:response.status,headers});
}

export async function handleScraprYoutubeRoute(request,env,pathname=new URL(request.url).pathname) {
  const match = String(pathname||"").match(/^\/api\/youtube\/server\/(mp4|audio)\/jobs(?:\/([a-f0-9-]{36})(?:\/(file))?)?$/i);
  if (!match) return null;
  const mode = match[1].toLowerCase();
  const id = match[2] || "";
  const isFile = match[3] === "file";
  const base = mode === "mp4" ? "/youtube/mp4/jobs" : "/youtube/audio/jobs";
  if (!id) {
    if (request.method !== "POST") return json({ok:false,error:"Metode pembuatan job harus POST."},405,{"allow":"POST"});
    const length = Number(request.headers.get("content-length")||0);
    if (length > 3000) return json({ok:false,error:"Permintaan terlalu besar."},413);
    let body;
    try { body = await request.json(); } catch { return json({ok:false,error:"Body JSON tidak valid."},400); }
    const videoId = youtubeVideoId(body?.url) || (/^[A-Za-z0-9_-]{11}$/.test(String(body?.videoId||""))?String(body.videoId):"");
    if (!videoId) return json({ok:false,error:"Tautan YouTube publik atau ID video tidak valid."},400);
    let payload;
    if (mode === "mp4") {
      const height = Number(body?.height);
      if (!VIDEO_HEIGHTS.has(height)) return json({ok:false,error:"Kualitas MP4 tidak valid atau tidak didukung."},400);
      payload = {videoId,height};
    } else {
      const bitrate = Number(body?.bitrate||192);
      if (!AUDIO_BITRATES.has(bitrate)) return json({ok:false,error:"Bitrate MP3 tidak valid."},400);
      payload = {videoId,bitrate};
    }
    return forwardJson(await bridgeFetch(env,base,{method:"POST",body:payload,timeoutMs:30000}));
  }
  if (request.method !== "GET") return json({ok:false,error:"Metode pemeriksaan job harus GET."},405,{"allow":"GET"});
  if (!JOB_ID.test(id)) return json({ok:false,error:"ID pekerjaan tidak valid."},400);
  const path = base+"/"+id+(isFile?"/file":"");
  const result = await bridgeFetch(env,path,{
    method:"GET",binary:isFile,
    range:isFile?request.headers.get("range")||"":null,
    noTimeout:isFile,
    timeoutMs:12000
  });
  return isFile?fileResponse(result,mode==="mp4"?"video/mp4":"audio/mpeg"):forwardJson(result);
}

export {youtubeVideoId};
