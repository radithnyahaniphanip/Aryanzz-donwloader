/* ARYANZZ MP3 only: one-click audio-only jobs on connected Railway service. */
(()=>{"use strict";
const API="/api/scrapr/youtube/audio";
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

const PUBLIC_AUDIO_HOSTS=["soundcloud.com","on.soundcloud.com","bandcamp.com","archive.org",
  "audiomack.com","mixcloud.com","spreaker.com","podbean.com","buzzsprout.com",
  "acast.com","simplecast.com","transistor.fm","captivate.fm","substack.com",
  "tiktok.com","instagram.com","vimeo.com","dailymotion.com","dai.ly"];
function publicAudioUrl(raw){
  let u;try{u=new URL(raw)}catch{return null}
  if(u.protocol!=="https:"||u.username||u.password||u.port||String(raw).length>850)return null;
  u.hash="";
  const host=u.hostname.toLowerCase();
  if(!PUBLIC_AUDIO_HOSTS.some(domain=>host===domain||host.endsWith("."+domain))||
    u.pathname==="/"||u.pathname.length<3||
    /\/(?:login|signin|oauth|account|settings)\b/i.test(u.pathname))return null;
  return u.href;
}
function canDownload(raw){return !!(videoId(raw)||publicAudioUrl(raw))}

function videoId(raw){
  let u;try{u=new URL(raw)}catch{return null}
  if(u.protocol!=="https:"||u.username||u.password||u.port)return null;
  const host=u.hostname.toLowerCase();
  let id="";
  if(host==="youtu.be")id=u.pathname.split("/")[1]||"";
  else if(host==="youtube.com"||host.endsWith(".youtube.com")||host==="youtube-nocookie.com"){
    id=u.searchParams.get("v")||u.pathname.match(/^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})(?:\/|$)/)?.[1]||"";
  }
  return /^[A-Za-z0-9_-]{11}$/.test(id)?id:null;
}
async function jsonRequest(path,options={}){
  const response=await fetch(path,{cache:"no-store",signal:AbortSignal.timeout(25000),...options});
  const data=await response.json().catch(()=>({ok:false,error:"Server mengembalikan data tidak valid."}));
  if(!response.ok||data.ok===false)throw Object.assign(Error(String(data.error||"Server MP3 HTTP "+response.status).slice(0,240)),{code:data.code,status:response.status,retryAfterSeconds:Number(data.retryAfterSeconds||response.headers.get("retry-after"))||0});
  return data;
}
function requireOnline(status,retry){
  const online=typeof navigator==="undefined"||navigator.onLine!==false;
  const mode=window.ARYANZZ_NETWORK_MODE||"online";
  if(online&&mode!=="offline")return true;
  if(status){
    status.replaceChildren?.();
    status.textContent=online
      ?"Mode Offline aktif. Aktifkan Online untuk memeriksa dan mengunduh MP3 baru."
      :"Koneksi internet tidak tersedia. MP3 baru hanya bisa diunduh saat Online.";
    status.classList?.remove?.("is-ready");
    if(online&&typeof window.ARYANZZOfflineMedia?.setMode==="function"&&typeof document!=="undefined"){
      const activate=document.createElement("button");
      activate.type="button";activate.className="tag ary-mp3-enable-online";
      activate.textContent="Aktifkan Online";
      activate.style.cssText="display:block;min-height:38px;margin-top:9px;padding:7px 12px;border-radius:9px";
      activate.addEventListener("click",async()=>{
        activate.disabled=true;
        try{
          await window.ARYANZZOfflineMedia.setMode("online");
          status.textContent="Online aktif. Memeriksa sumber audio…";
          void Promise.resolve(retry?.()).catch(error=>{
            status.textContent="Pemeriksaan gagal: "+String(error?.message||error).slice(0,110);
          });
        }catch{
          activate.disabled=false;
          status.textContent="Gagal mengaktifkan Online. Coba tombol Online pada menu Jaringan.";
          status.append(activate);
        }
      });
      status.append(activate);
    }
  }
  return false;
}

function showLink(status,href,title){
  const a=document.createElement("a");
  a.className="primary ary-direct-mp3-save";
  a.href=href;a.download=(String(title||"aryanzz-audio").replace(/[\\/:*?"<>|\u0000-\u001f]/g," ").trim().slice(0,70)||"aryanzz-audio")+".mp3";
  a.textContent="⬇ Simpan MP3";
  status?.append(a);
  a.click();return a;
}
// Some public Bandcamp pages challenge yt-dlp. Reuse the same-platform
// Scrapr file ONLY when the server has verified genuine MPEG audio bytes.
// Never switch recordings/platforms and never label M4A/AAC as an MP3.
async function verifiedBandcampMp3Fallback(source,status){
 let original;try{original=new URL(source);}catch{return false;}
 const host=original.hostname.toLowerCase();
 if(!(host==="bandcamp.com"||host.endsWith(".bandcamp.com")))return false;
 const data=await jsonRequest("/api/platform/info",{
  method:"POST",headers:{"content-type":"application/json"},
  body:JSON.stringify({url:source,expectedPlatform:"bandcamp",fast:false})
 });
 if(data.platform!=="bandcamp"||!Array.isArray(data.formats))return false;
 for(const file of data.formats){
  if(file.mode!=="audio"||file.verified!==true||file.ext!=="mp3"||file.mimeType!=="audio/mpeg"||!file.downloadUrl)continue;
  let url,sourceUrl;
  try{url=new URL(file.downloadUrl);sourceUrl=new URL(url.searchParams.get("source")||"");}catch{continue;}
  if(url.origin!==location.origin||url.pathname!=="/api/social-file"||
     sourceUrl.hostname.toLowerCase()!==host||url.searchParams.get("mode")!=="audio"||
     url.searchParams.get("ext")!=="mp3")continue;
  const probe=new URL(url.href);probe.searchParams.set("probe","1");
  const proof=await jsonRequest(probe.href);
  if(proof.valid!==true||proof.mimeType!=="audio/mpeg"||proof.extension!=="mp3")continue;
  if(status){
   status.replaceChildren();status.classList.add("is-ready");
   const preview=new URL(url.href);preview.searchParams.set("preview","1");
   mountPlayer(status,preview.href,{title:data.title||"Audio MP3 Bandcamp",platform:"Bandcamp"});
  }
  showLink(status,url.href,data.title||"Audio MP3 Bandcamp");
  return true;
 }
 return false;
}
const running=new Set();
async function download(raw,button,status,bitrate=192,onProgress=null){
  if(!requireOnline(status,()=>download(raw,button,status,bitrate)))return false;
  const id=videoId(raw),publicSource=id?null:publicAudioUrl(raw);
  if(!id&&!publicSource){if(status)status.textContent="Sumber ini tidak menyediakan jalur MP3 publik. Gunakan Cari audio alternatif.";return false}
  const key=id||publicSource;
  if(running.has(key)){if(status)status.textContent="Audio ini sedang diproses.";return false}
  running.add(key);
  const endpoint=id?API:"/api/scrapr/public/audio";
  const label=button?.textContent||"⬇ Unduh MP3";
  if(button){button.disabled=true;button.textContent="Menyiapkan MP3…"}
  if(status){status.classList?.remove?.("is-ready","warning");status.textContent="Menyiapkan MP3… 0%";}
  if(typeof onProgress==="function")onProgress({percent:0,stage:"queued"});
  try{
    const job=await jsonRequest(endpoint+"/jobs",{method:"POST",
      headers:{"content-type":"application/json"},
      body:JSON.stringify(id?{videoId:id,bitrate:Number(bitrate)||192}:{sourceUrl:publicSource,bitrate:Number(bitrate)||192})});
    if(!/^[a-f0-9-]{36}$/.test(String(job.id||"")))throw Error("Server tidak mengembalikan ID pekerjaan yang valid.");
    if(typeof onProgress==="function")onProgress({percent:0,stage:"queued"});
    let complete=null;
    for(let n=0;n<75;n++){
      await sleep(2000);
      const state=await jsonRequest(endpoint+"/jobs/"+job.id);
      if(state.status==="failed")throw Object.assign(Error(state.error||"Sumber audio tidak bisa diambil."),{code:state.code,retryAfterSeconds:state.retryAfterSeconds});
      if(state.status==="ready"&&state.fileReady===true){complete=state;break}
      const percent=Math.max(0,Math.min(99,Math.round(Number(state.progress)||0)));
      if(typeof onProgress==="function")onProgress({percent,stage:String(state.status||"processing")});
      if(status)status.textContent="Mengolah audio MP3… "+percent+"%";
    }
    if(!complete)throw Error("Pembuatan MP3 melewati waktu tunggu. Coba audio lain.");
    // 100% reflects a verified server-ready MP3, never an estimate or a spinner.
    if(typeof onProgress==="function")onProgress({percent:100,stage:"ready"});
    const href=endpoint+"/jobs/"+job.id+"/file";
    if(status){
      status.replaceChildren();
      status.classList?.add?.("is-ready");
      // The generated MP3 is now a real, same-origin full audio file.
      // Display duration/seek/speed only at this stage, never on metadata-only links.
      if(status.nodeType===1){
        const provider=id?"YouTube":new URL(publicSource).hostname.replace(/^www\./,"");
        mountPlayer(status,href+"?inline=1",{title:complete.title||"Audio MP3",platform:provider});
      }
    }
    showLink(status,href,complete.title||"aryanzz-audio");
    if(button)button.textContent="⬇ Unduh MP3 lagi";
    return true;
  }catch(error){
    // If yt-dlp encounters a public-site challenge, try an already-verified
    // MP3 from THIS Bandcamp track, not a different recording on YouTube.
    if(publicSource){
      try{
        if(await verifiedBandcampMp3Fallback(publicSource,status)){
          if(button)button.textContent="⬇ Unduh MP3 lagi";
          return true;
        }
      }catch(fallbackError){console.warn("[ARYANZZ_MP3] same_source_fallback_unavailable",String(fallbackError?.name||"Error"));}
    }
    if(status){
      const detail=String(error?.message||error);
      const blocked=/client challenge|impersonat|captcha|bot protection|cloudflare challenge/i.test(detail);
      const privateSource=/sign in|login required|private|subscription|access denied/i.test(detail);
      const busy=/antrean|busy|terlalu banyak|429/i.test(detail);
      status.textContent=error?.code==="YOUTUBE_SERVER_VERIFICATION_REQUIRED"
        ?"YouTube belum mengizinkan akses file dari server. Gunakan pemutar resmi atau unduhan yang diizinkan. Coba lagi setelah "+(Number(error.retryAfterSeconds)||90)+" detik bila akses sudah tersedia."
        :blocked
        ?"Sumber membatasi akses otomatis. Gunakan pemutar resmi di ARYANZZ atau sumber publik lain."
        :privateSource
          ?"Chrome belum menerima file MP3 karena sumber ini meminta login atau membatasi akses privat. Putar melalui pemutar resmi di ARYANZZ atau gunakan sumber publik yang dapat diunduh."
          :busy
            ?"Mesin MP3 sedang sibuk. Permintaan lain sedang diproses."
            :"MP3 belum tersedia dari sumber ini. "+detail.split("http")[0].slice(0,105);
      status.classList.add("warning");
    }
    if(button)button.textContent=label;
    return false;
  }finally{
    running.delete(key);if(button)button.disabled=false;
  }
}
function addFallback(container,raw,title="⬇ Unduh MP3 · server audio"){
  if(!container||!canDownload(raw)||container.querySelector(".ary-direct-mp3-panel"))return false;
  const panel=document.createElement("div");panel.className="ary-direct-mp3-panel";
  panel.style.cssText="display:flex;flex-direction:column;gap:8px;width:100%;min-width:0;margin:12px 0;padding:12px;border:1px solid #41658c;border-radius:12px;background:#112138";
  const button=document.createElement("button");button.type="button";button.className="primary";button.textContent=title;
  button.style.cssText="width:100%;min-height:45px;white-space:normal";
  const status=document.createElement("div");status.className="ary-direct-mp3-status muted";status.setAttribute("aria-live","polite");
  status.style.cssText="font-size:12px;line-height:1.5;overflow-wrap:anywhere;display:flex;flex-direction:column;gap:8px";
  button.addEventListener("click",()=>downloadSmart({url:raw},button,status));
  panel.append(button,status);container.append(panel);return true;
}

const NOISE_TOKENS=new Set(["official","video","audio","lyrics","lyric","visualizer","hd","4k","full","song","music","vevo","youtube","spotify","original","version"]);
const DIFFERENT_VERSIONS=new Set(["cover","karaoke","instrumental","reaction","tutorial","slowed","sped","nightcore","remix","live","acoustic","mashup","bootleg"]);
function meaningfulWords(value){
  return String(value||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").split(/\s+/).filter(Boolean).filter(word=>!NOISE_TOKENS.has(word));
}
function usefulTrackTitle(title){
  const value=String(title||"").trim();
  if(value.length<3||value.length>180||/^(?:track|album|playlist|episode|podcast|audio|music|media|lagu|spotify|apple music|deezer|tidal)(?:\s+(?:spotify|music|audio|track|file))?$/i.test(value))return false;
  return meaningfulWords(value).length>=2;
}
function candidateMatch(item,title,artist){
  if(!videoId(item?.url)||!usefulTrackTitle(title)||typeof item?.title!=="string")return null;
  const expected=meaningfulWords(title),candidate=meaningfulWords(item.title);
  const expectedPhrase=expected.join(" "),candidatePhrase=candidate.join(" ");
  if(!expectedPhrase||!candidatePhrase||!(" "+candidatePhrase+" ").includes(" "+expectedPhrase+" "))return null;
  for(const marker of DIFFERENT_VERSIONS)if(candidate.includes(marker)&&!expected.includes(marker))return null;
  const artistWords=meaningfulWords(artist).filter(w=>w.length>2&&w!=="various"&&w!=="artists");
  const artistKnown=artistWords.length>0;
  const published=meaningfulWords([item.title,item.channel,item.uploader].filter(Boolean).join(" "));
  if(artistKnown&&!artistWords.every(word=>published.includes(word)))return null;
  const extra=Math.max(0,candidate.length-expected.length);
  const exact=candidatePhrase===expectedPhrase;
  const official=/official|vevo|topic\b/i.test([item.title,item.channel,item.uploader].join(" "));
  const score=(exact?60:34)+Math.max(0,24-extra*3)+(artistKnown?22:0)+(official?11:0);
  return {item,id:videoId(item.url),score,exact,official,artistKnown};
}
function selectMatchingTrack(items,title,artist){
  const candidates=(Array.isArray(items)?items:[]).map(item=>candidateMatch(item,title,artist))
    .filter(Boolean).sort((a,b)=>b.score-a.score||Number(b.exact)-Number(a.exact));
  const best=candidates[0];
  if(!best)return {reason:"no_match",candidates:[]};
  const unique=[...new Map(candidates.map(candidate=>[candidate.id,candidate])).values()];
  const options=unique.slice(0,4).map(candidate=>({
    url:candidate.item.url,title:candidate.item.title,
    channel:candidate.item.channel||candidate.item.uploader||"",score:candidate.score
  }));
  const second=unique[1];
  // Never guess between similarly scored recordings when the artist is unknown.
  if(second&&!best.artistKnown&&best.score-second.score<8)return {reason:"ambiguous",candidates:options};
  return {...options[0],candidates:options};
}
async function searchMatchingSource(title,artist,status){
  const q=[title,String(artist||"").trim()].filter(Boolean).join(" ").slice(0,160);
  const endpoints=[
    ["/api/search",{query:q}],
    ["/api/social/search",{query:q,platform:"youtube",mediaType:"audio"}]
  ];
  let uncertain=false,alternativeMatches=[];
  for(const [endpoint,body] of endpoints){
    if(status)status.textContent="Mencari rekaman audio yang cocok…";
    try{
      const result=await jsonRequest(endpoint,{method:"POST",headers:{"content-type":"application/json"},
        body:JSON.stringify(body),signal:AbortSignal.timeout(24000)});
      const selected=selectMatchingTrack(result.results,title,artist);
      if(selected.url)return selected;
      if(selected.reason==="ambiguous"){
        uncertain=true;
        alternativeMatches.push(...(selected.candidates||[]));
      }
    }catch(error){if(status)status.textContent="Mencoba penyedia pencarian cadangan…";}
  }
  if(uncertain){
    const selected=selectMatchingTrack(alternativeMatches,title,artist);
    if(selected.url)return selected;
    const candidates=(selected.candidates||alternativeMatches)
      .filter(item=>videoId(item.url));
    const seen=new Set();
    return {reason:"ambiguous",candidates:candidates.filter(item=>{
      const id=videoId(item.url);if(!id||seen.has(id))return false;
      seen.add(id);return true;
    }).slice(0,4)};
  }
  return {reason:"no_match",candidates:[]};
}
const autoRunning=new Set();
async function downloadMatchingTrack(metadata={},button,status,bitrate=192){
  if(!requireOnline(status,()=>downloadMatchingTrack(metadata,button,status,bitrate)))return false;
  // Never re-label a YouTube recording as a Spotify, Deezer, or other platform track.
  if(metadata.platform!=="youtube"){
    if(status)status.textContent="Pencarian MP3 lintas platform dimatikan. Gunakan file audio dari platform asal.";
    return false;
  }
  const title=String(metadata.title||"").trim(),artist=String(metadata.artist||"").trim();
  if(!usefulTrackTitle(title)){
    if(status)status.textContent="Judul audio belum cukup jelas untuk memilih rekaman yang benar. Masukkan judul di Cari Judul.";
    return false;
  }
  const key=title.toLowerCase()+"|"+artist.toLowerCase();
  if(autoRunning.has(key))return false;
  autoRunning.add(key);
  const label=button?.textContent||"⬇ Unduh MP3";
  if(button){button.disabled=true;button.textContent="Mencari audio…";}
  try{
    const chosen=await searchMatchingSource(title,artist,status);
    if(!chosen.url){
      if(status){
        status.textContent=chosen.reason==="ambiguous"
          ?"Ada beberapa rekaman dengan judul serupa. Pilih yang tepat agar tidak mengunduh lagu yang salah."
          :"Belum ada rekaman audio publik yang cocok dan dapat dipilih otomatis.";
        const choices=Array.isArray(chosen.candidates)?chosen.candidates:[];
        if(chosen.reason==="ambiguous"&&choices.length){
          const list=document.createElement("div");
          list.className="ary-audio-inline-choices";
          const prompt=document.createElement("small");
          prompt.textContent="Pilih rekaman yang sesuai untuk membuat MP3:";
          list.append(prompt);
          for(const candidate of choices){
            const option=document.createElement("button");
            option.type="button";option.className="tag ary-audio-candidate";
            option.textContent=String(candidate.title||"Audio").slice(0,95)+
              (candidate.channel?" · "+String(candidate.channel).slice(0,55):"");
            option.addEventListener("click",()=>{
              status.replaceChildren();
              status.textContent="Rekaman dipilih. Membuat MP3 dari sumber audio publik…";
              void download(candidate.url,option,status,bitrate);
            });
            list.append(option);
          }
          status.append(list);
        }else{
          const see=document.createElement("button");see.type="button";see.className="tag";
          see.textContent="Cari manual";see.style.cssText="margin-top:8px;min-height:38px";
          see.addEventListener("click",()=>window.aryanzzFindAudioByTitle?.([title,artist].filter(Boolean).join(" ")));
          status.append(document.createTextNode(" "),see);
        }
      }
      return false;
    }
    if(status)status.textContent="Sumber cocok: "+String(chosen.title||title).slice(0,100)+". Membuat MP3…";
    if(button)button.textContent="Membuat MP3…";
    return await download(chosen.url,button,status,bitrate);
  }catch(error){
    if(status)status.textContent="Belum berhasil membuat MP3: "+String(error?.message||error).slice(0,110);
    return false;
  }finally{
    autoRunning.delete(key);
    if(button){button.disabled=false;button.textContent=label;}
  }
}
function sameAudioPlatform(raw,claimed){
 const expected=String(claimed||"").toLowerCase();
 if(!expected||expected==="all"||expected==="auto")return true;
 if(videoId(raw))return expected==="youtube";
 const source=publicAudioUrl(raw);
 if(!source)return false;
 const host=new URL(source).hostname.toLowerCase();
 const map=[
  ["soundcloud.com","soundcloud"],["bandcamp.com","bandcamp"],
  ["archive.org","internetarchive"],["audiomack.com","audiomack"],
  ["mixcloud.com","mixcloud"],["spreaker.com","spreaker"],
  ["podbean.com","podbean"],["buzzsprout.com","buzzsprout"],
  ["acast.com","acast"],["simplecast.com","simplecast"],
  ["transistor.fm","transistor"],["captivate.fm","captivate"],
  ["substack.com","substack"],["tiktok.com","tiktok"],
  ["instagram.com","instagram"],["vimeo.com","vimeo"],
  ["dailymotion.com","dailymotion"],["dai.ly","dailymotion"]
 ];
 const matched=map.find(([domain])=>host===domain||host.endsWith("."+domain));
 return !!matched&&(expected===matched[1]||(expected==="archive"&&matched[1]==="internetarchive"));
}
async function downloadSmart(metadata={},button,status,bitrate=192,onProgress=null){
  if(!requireOnline(status,()=>downloadSmart(metadata,button,status,bitrate)))return false;
  const raw=String(metadata.url||"");
  if(canDownload(raw)){
    if(!sameAudioPlatform(raw,metadata.platform)){
      if(status)status.textContent="🚫 Tautan audio tidak sesuai platform yang dipilih. Lagu dari platform lain tidak akan menggantikannya.";
      return false;
    }
    return download(raw,button,status,bitrate,onProgress);
  }
  // Respect the source identity: a Spotify share URL must never silently turn
  // into a YouTube/TikTok remix just because its title resembles another song.
  const name=String(metadata.platform||"platform asal").replace(/[^a-z0-9 -]/gi,"").slice(0,40)||"platform asal";
  if(status)status.textContent="MP3 belum tersedia dari "+name+". Sumber lain tidak akan menggantikan lagunya.";
  return false;
}
function clock(seconds){
  const n=Number(seconds);if(!Number.isFinite(n)||n<0)return "--:--";
  const value=Math.floor(n);
  return String(Math.floor(value/60)).padStart(2,"0")+":"+String(value%60).padStart(2,"0");
}
function mountPlayer(container,source,details={}){
  if(!container||!source)return false;
  let parsed;try{parsed=new URL(source,location.origin)}catch{return false}
  if(parsed.protocol!=="https:"&&parsed.origin!==location.origin)return false;
  const root=document.createElement("section");root.className="ary-native-audio-player";
  root.setAttribute("aria-label","Pemutar audio "+String(details.platform||""));
  const audio=document.createElement("audio");audio.preload="metadata";audio.src=parsed.href;
  const top=document.createElement("div");top.className="ary-native-audio-top";
  const cover=document.createElement("span");cover.className="ary-native-audio-icon";cover.textContent="♫";
  if(typeof details.thumbnail==="string"&&/^https:\/\//.test(details.thumbnail)){
    const image=document.createElement("img");image.src=details.thumbnail;
    image.alt="Sampul audio";image.loading="lazy";cover.replaceChildren(image);
  }
  const label=document.createElement("div");label.className="ary-native-audio-label";
  const name=document.createElement("b");name.textContent=String(details.title||"Audio").slice(0,105);
  const provider=document.createElement("small");provider.textContent=String(details.platform||"Audio asli").slice(0,35);
  label.append(name,provider);top.append(cover,label);
  const controls=document.createElement("div");controls.className="ary-native-audio-controls";
  const play=document.createElement("button");play.type="button";play.textContent="▶";
  play.className="ary-native-audio-play";play.setAttribute("aria-label","Putar audio");
  const position=document.createElement("span");position.className="ary-native-audio-clock";position.textContent="00:00";
  const seek=document.createElement("input");seek.type="range";seek.min="0";seek.max="1000";seek.step="1";seek.value="0";
  seek.setAttribute("aria-label","Geser posisi audio");
  const length=document.createElement("span");length.className="ary-native-audio-clock";length.textContent="--:--";
  const speed=document.createElement("select");speed.setAttribute("aria-label","Kecepatan pemutaran audio");
  for(const factor of [0.75,1,1.25,1.5,2]){
    const item=document.createElement("option");item.value=String(factor);
    item.textContent=factor+"×";if(factor===1)item.selected=true;
    speed.append(item);
  }
  const status=document.createElement("small");status.className="ary-native-audio-message";status.hidden=true;
  const render=()=>{
    position.textContent=clock(audio.currentTime||0);
    if(Number.isFinite(audio.duration)&&audio.duration>0){
      length.textContent=clock(audio.duration);
      seek.value=String(Math.min(1000,Math.round((audio.currentTime/audio.duration)*1000)));
    }else length.textContent="--:--";
    play.textContent=audio.paused?"▶":"❚❚";
    play.setAttribute("aria-label",audio.paused?"Putar audio":"Jeda audio");
  };
  play.addEventListener("click",()=>{
    if(audio.paused)audio.play().catch(()=>{status.hidden=false;status.textContent="Sumber tidak mengizinkan pemutaran audio di browser."});
    else audio.pause();
  });
  audio.addEventListener("loadedmetadata",render);
  audio.addEventListener("durationchange",render);
  audio.addEventListener("timeupdate",render);
  audio.addEventListener("play",render);audio.addEventListener("pause",render);
  audio.addEventListener("ended",render);
  audio.addEventListener("error",()=>{
    status.hidden=false;status.textContent="File audio tidak dapat diputar dari sumber ini.";
    play.disabled=true;
  });
  seek.addEventListener("input",()=>{
    if(Number.isFinite(audio.duration)&&audio.duration>0)audio.currentTime=(Number(seek.value)/1000)*audio.duration;
  });
  speed.addEventListener("change",()=>{audio.playbackRate=Number(speed.value)||1});
  controls.append(play,position,seek,length,speed);
  root.append(top,controls,status,audio);
  container.append(root);return true;
}


function trustedPreviewUrl(raw){
 let url;try{url=new URL(String(raw||""),location.origin)}catch{return null}
 if(url.origin!==location.origin)return null;
 if(url.pathname==="/api/social-file")return url.href;
 if(/^\/api\/scrapr\/(?:youtube|public)\/audio\/jobs\/[a-f0-9-]{36}\/file$/.test(url.pathname))return url.href;
 return null;
}
function officialEmbedUrl(raw){
 let url;try{url=new URL(String(raw||""))}catch{return null}
 if(url.protocol!=="https:"||url.username||url.password||url.port)return null;
 const host=url.hostname.toLowerCase();
 const youtube=videoId(url.href);
 if(youtube)return {url:"https://www.youtube-nocookie.com/embed/"+youtube+"?autoplay=1&controls=1&playsinline=1&rel=0",height:225,label:"YouTube"};
 if(host==="open.spotify.com"||host==="www.open.spotify.com"){
  const match=url.pathname.match(/^\/(track|album|playlist|episode|show)\/([a-zA-Z0-9]{22})(?:\/|$)/);
  if(!match)return null;
  const collection=["album","playlist","show"].includes(match[1]);
  return {url:"https://open.spotify.com/embed/"+match[1]+"/"+match[2]+"?utm_source=generator",height:collection?352:152,label:"Spotify"};
 }
 if(host==="soundcloud.com"||host.endsWith(".soundcloud.com")){
  if(url.pathname.split("/").filter(Boolean).length<2)return null;
  return {url:"https://w.soundcloud.com/player/?url="+encodeURIComponent(url.href)+"&auto_play=true&hide_related=true&show_comments=false&show_user=true&show_reposts=false&visual=true",height:220,label:"SoundCloud"};
 }
 if(host==="vimeo.com"||host==="www.vimeo.com"||host==="player.vimeo.com"){
  const id=url.pathname.match(/^\/(?:video\/)?(\d+)(?:\/|$)/)?.[1];
  return id?{url:"https://player.vimeo.com/video/"+id+"?autoplay=1&title=0&byline=0&portrait=0",height:240,label:"Vimeo"}:null;
 }
 if(host==="dailymotion.com"||host==="www.dailymotion.com"||host==="dai.ly"){
  const id=host==="dai.ly"?url.pathname.slice(1):url.pathname.match(/^\/video\/([a-zA-Z0-9]+)/)?.[1];
  return /^[a-zA-Z0-9]{4,20}$/.test(String(id||""))?{url:"https://www.dailymotion.com/embed/video/"+id+"?autoplay=1",height:240,label:"Dailymotion"}:null;
 }
 if(host==="tiktok.com"||host.endsWith(".tiktok.com")){
  const id=url.pathname.match(/\/video\/(\d{12,24})(?:\/|$)/)?.[1];
  return id?{url:"https://www.tiktok.com/player/v1/"+id+"?controls=1&timestamp=1&description=1&music_info=1&rel=0",height:560,label:"TikTok"}:null;
 }
 if(host==="instagram.com"||host.endsWith(".instagram.com")){
  const match=url.pathname.match(/^\/(p|reel|tv)\/([a-zA-Z0-9_-]+)(?:\/|$)/);
  return match?{url:"https://www.instagram.com/"+match[1]+"/"+match[2]+"/embed/",height:430,label:"Instagram"}:null;
 }
 if(host==="facebook.com"||host.endsWith(".facebook.com")||host==="fb.watch"){
  return {url:"https://www.facebook.com/plugins/video.php?href="+encodeURIComponent(url.href)+"&show_text=false&width=500",height:280,label:"Facebook"};
 }
 if(host==="x.com"||host==="www.x.com"||host==="twitter.com"||host==="www.twitter.com"){
  const id=url.pathname.match(/\/status\/(\d+)/)?.[1];
  return id?{url:"https://platform.twitter.com/embed/Tweet.html?id="+id+"&theme=dark",height:360,label:"X"}:null;
 }
 return null;
}
function mountInlinePlayer(container,source,details={}){
 if(!container||!source)return false;
 let original;try{original=new URL(String(source))}catch{return false}
 if(original.protocol!=="https:"||original.username||original.password)return false;
 const root=document.createElement("section");root.className="ary-inline-official-player";
 const button=document.createElement("button");button.type="button";
 const buttonClass=details.buttonClass==="ary-audio-v2-play"?" ary-audio-v2-play":"";
 button.className="ary-inline-official-play"+buttonClass;
 button.textContent="▶ Putar di sini";
 button.setAttribute("aria-label","Putar audio di ARYANZZ");
 const stage=document.createElement("div");stage.className="ary-inline-official-stage";stage.hidden=true;
 const message=document.createElement("small");message.className="ary-inline-official-note";message.hidden=true;
 button.addEventListener("click",()=>{
  if(button.disabled)return;
  const preview=details.verified===true?trustedPreviewUrl(details.previewUrl):null;
  if(preview&&mountPlayer(stage,preview,{...details,platform:details.platform||"Audio asli"})){
   stage.hidden=false;button.hidden=true;message.hidden=false;
   message.textContent="Audio asli terverifikasi · tombol putar, jeda, durasi, dan progress aktif.";
   return;
  }
  const embed=officialEmbedUrl(source);
  if(embed){
   stage.hidden=false;
   const frame=document.createElement("iframe");
   frame.src=embed.url;frame.loading="lazy";
   frame.referrerPolicy="strict-origin-when-cross-origin";
   frame.allow="autoplay; encrypted-media; picture-in-picture; fullscreen";
   frame.title="Pemutar resmi "+embed.label+" · "+String(details.title||"audio").slice(0,90);
   frame.setAttribute("allowfullscreen","");
   frame.style.cssText="display:block;width:100%;max-width:100%;height:"+embed.height+"px;border:0;border-radius:12px;background:#000";
   stage.append(frame);button.hidden=true;message.hidden=false;
   message.textContent=embed.label==="Spotify"
    ?"Pemutar resmi Spotify · akses penuh dan durasi mengikuti akun serta ketersediaan wilayah."
    :"Pemutar resmi "+embed.label+" · kontrol play dan progress tersedia di dalam pemutar.";
   return;
  }
  message.hidden=false;
  message.textContent="Pemutar langsung belum tersedia di ARYANZZ untuk sumber ini. Tidak ada pengalihan ke situs atau aplikasi lain.";
 });
 root.append(button,stage,message);container.append(root);return true;
}
window.ARYANZZAudioMP3={download,downloadSmart,downloadMatchingTrack,selectMatchingTrack,usefulTrackTitle,mountPlayer,mountInlinePlayer,officialEmbedUrl,trustedPreviewUrl,addFallback,videoId,publicAudioUrl,canDownload,sameAudioPlatform,PUBLIC_AUDIO_HOSTS};
})();