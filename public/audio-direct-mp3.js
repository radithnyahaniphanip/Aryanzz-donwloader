/* ARYANZZ MP3 only: one-click audio-only jobs on connected Railway service. */
(()=>{"use strict";
const API="/api/scrapr/youtube/audio";
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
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
  const response=await fetch(path,{cache:"no-store",...options});
  const data=await response.json().catch(()=>({ok:false,error:"Server mengembalikan data tidak valid."}));
  if(!response.ok||data.ok===false)throw Error(String(data.error||"Server MP3 HTTP "+response.status).slice(0,240));
  return data;
}
function showLink(status,href,title){
  const a=document.createElement("a");
  a.className="primary ary-direct-mp3-save";
  a.href=href;a.download=(String(title||"aryanzz-audio").replace(/[\\/:*?"<>|\u0000-\u001f]/g," ").trim().slice(0,70)||"aryanzz-audio")+".mp3";
  a.textContent="⬇ Simpan MP3";
  status?.append(a);
  a.click();return a;
}
const running=new Set();
async function download(raw,button,status,bitrate=192){
  const id=videoId(raw);
  if(!id){if(status)status.textContent="Tautan ini bukan video YouTube yang valid. Gunakan pemeriksaan audio sumber.";return false}
  if(running.has(id)){if(status)status.textContent="Audio ini sedang diproses.";return false}
  running.add(id);
  const label=button?.textContent||"⬇ Unduh MP3";
  if(button){button.disabled=true;button.textContent="Menyiapkan MP3…"}
  if(status)status.textContent="Meminta audio-only ke server. Tidak mengunduh MP4.";
  try{
    const job=await jsonRequest(API+"/jobs",{method:"POST",
      headers:{"content-type":"application/json"},body:JSON.stringify({videoId:id,bitrate:Number(bitrate)||192})});
    if(!/^[a-f0-9-]{36}$/.test(String(job.id||"")))throw Error("Server tidak mengembalikan ID pekerjaan yang valid.");
    let complete=null;
    for(let n=0;n<75;n++){
      await sleep(2000);
      const state=await jsonRequest(API+"/jobs/"+job.id);
      if(state.status==="failed")throw Error(state.error||"Sumber audio tidak bisa diambil.");
      if(state.status==="ready"&&state.fileReady===true){complete=state;break}
      if(status)status.textContent="Mengolah audio MP3… "+Math.min(99,Math.round(Number(state.progress)||0))+"%";
    }
    if(!complete)throw Error("Pembuatan MP3 melewati waktu tunggu. Coba audio lain.");
    const href=API+"/jobs/"+job.id+"/file";
    if(status){status.replaceChildren();const message=document.createElement("small");message.className="muted";message.textContent="File MP3 siap · "+Math.max(0,Math.round(Number(complete.bytes)||0)/1048576*10)/10+" MB. Unduhan dikirim ke browser.";status.append(message,document.createElement("span"));}
    showLink(status,href,complete.title||"aryanzz-audio");
    if(button)button.textContent="⬇ Unduh MP3 lagi";
    return true;
  }catch(error){
    if(status){status.textContent="MP3 belum berhasil: "+String(error?.message||error).slice(0,200);status.classList.add("warning");}
    if(button)button.textContent=label;
    return false;
  }finally{
    running.delete(id);if(button)button.disabled=false;
  }
}
function addFallback(container,raw,title="⬇ Unduh MP3 · server audio"){
  if(!container||!videoId(raw)||container.querySelector(".ary-direct-mp3-panel"))return false;
  const panel=document.createElement("div");panel.className="ary-direct-mp3-panel";
  panel.style.cssText="display:flex;flex-direction:column;gap:8px;width:100%;min-width:0;margin:12px 0;padding:12px;border:1px solid #41658c;border-radius:12px;background:#112138";
  const button=document.createElement("button");button.type="button";button.className="primary";button.textContent=title;
  button.style.cssText="width:100%;min-height:45px;white-space:normal";
  const status=document.createElement("div");status.className="ary-direct-mp3-status muted";status.setAttribute("aria-live","polite");
  status.style.cssText="font-size:12px;line-height:1.5;overflow-wrap:anywhere;display:flex;flex-direction:column;gap:8px";
  const hint=document.createElement("small");hint.className="muted";
  hint.textContent="Mengambil audio saja dan membuat MP3 di server, jika sumber publik tersedia.";
  button.addEventListener("click",()=>download(raw,button,status));
  panel.append(button,hint,status);container.append(panel);return true;
}
window.ARYANZZAudioMP3={download,addFallback,videoId};
})();