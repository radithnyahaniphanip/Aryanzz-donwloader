/* ARYANZZ Music Finder V5 — in-app MP3 generation, playback and direct save.
   Search results are candidates, not fingerprint matches; the user chooses the recording.
   Spotify/DRM streams are not extracted or substituted with an unrelated recording. */
(()=>{"use strict";
 const $=id=>document.getElementById(id);
 const results=$("musicYoutubeResults"),status=$("musicYoutubeStatus");
 if(!results||!status)return;
 let requestSerial=0;
 function note(message,warning=false){status.textContent=message;status.classList.toggle("is-warning",warning)}
 function youtubeId(url){
  try{
   const u=new URL(String(url)),host=u.hostname.toLowerCase();let id="";
   if(["www.youtube.com","youtube.com","m.youtube.com","music.youtube.com","www.youtube-nocookie.com"].includes(host))
    id=u.pathname==="/watch"?u.searchParams.get("v")||"":u.pathname.startsWith("/shorts/")||u.pathname.startsWith("/embed/")?u.pathname.split("/")[2]||"":"";
   else if(["youtu.be","www.youtu.be"].includes(host))id=u.pathname.slice(1).split("/")[0];
   return /^[A-Za-z0-9_-]{11}$/.test(id)?id:null;
  }catch{return null}
 }
 function textButton(label,action,cls="music-inline-button"){
  const b=document.createElement("button");b.type="button";b.className=cls;b.textContent=label;b.addEventListener("click",action);return b;
 }
 function prepare(item,button,feedback,autoSave){
  const engine=window.ARYANZZAudioMP3;
  if(!engine?.downloadSmart){feedback.textContent="Mesin MP3 ARYANZZ belum siap. Muat ulang halaman dan coba lagi.";return}
  const id=youtubeId(item?.url||"");
  if(!id){feedback.textContent="Tautan video tidak valid.";return}
  const source="https://www.youtube.com/watch?v="+id;
  void engine.downloadSmart({
   url:source,platform:"youtube",title:item.title||"Audio",artist:item.channel||""
  },button,feedback,192,null,autoSave);
 }
 function itemRow(item){
  const id=youtubeId(item?.url||"");if(!id)return null;
  const row=document.createElement("article");row.className="music-video-result";
  const thumb=document.createElement("img");thumb.loading="lazy";thumb.decoding="async";
  thumb.src="https://i.ytimg.com/vi/"+id+"/mqdefault.jpg";
  thumb.alt="Thumbnail hasil audio";thumb.width=120;thumb.height=68;
  const body=document.createElement("div");body.className="music-video-result-body";
  const title=document.createElement("b");title.textContent=String(item.title||"Audio").slice(0,180);
  const channel=document.createElement("small");channel.textContent=(item.channel?String(item.channel).slice(0,80)+" · ":"")+"Sumber publik · kandidat pencarian, belum diverifikasi";
  const actions=document.createElement("div");actions.className="music-result-links";
  const feedback=document.createElement("div");feedback.className="music-result-note";feedback.setAttribute("aria-live","polite");
  const play=textButton("▶ Putar di ARYANZZ",()=>prepare(item,play,feedback,false));
  const download=textButton("⬇ Unduh MP3",()=>prepare(item,download,feedback,true),"music-inline-button primary");
  actions.append(play,download);
  body.append(title,channel,actions,feedback);row.append(thumb,body);return row;
 }
 function normalize(value){return String(value||"").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^\p{L}\p{N}]+/gu," ").trim()}
 function prioritize(query,items){
  const keys=normalize(query).split(/\s+/).filter(value=>value.length>2);
  return items.map((item,index)=>{
   const text=normalize(item.title+" "+(item.channel||""));
   return {item,index,score:keys.length?keys.filter(key=>text.includes(key)).length/keys.length:0};
  }).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,5).map(value=>value.item);
 }
 async function search(query){
  const term=String(query||"").trim().replace(/\s+/g," ").slice(0,150);
  if(term.length<3){note("Isi judul, artis, atau potongan lirik untuk mencari audio.",true);return}
  const id=++requestSerial;results.replaceChildren();note("Mencari sumber audio publik…");
  try{
   const response=await fetch("/api/search",{
    method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({query:term}),credentials:"same-origin",cache:"no-store",
    signal:AbortSignal.timeout(30000)
   });
   const data=await response.json().catch(()=>({}));
   if(id!==requestSerial)return;
   if(!response.ok||data.ok===false)throw Error(data.error||"Pencarian audio sedang tidak tersedia.");
   const entries=prioritize(term,Array.isArray(data.results)?data.results:[]);
   const distinct=new Set(),valid=[];
   for(const item of entries){const key=youtubeId(item.url);if(key&&!distinct.has(key)){distinct.add(key);valid.push(item)}}
   if(!valid.length){note("Belum ada sumber audio publik yang cocok. Coba judul atau nama artis yang lebih lengkap.",true);return}
   for(const item of valid){const row=itemRow(item);if(row)results.append(row)}
   note(valid.length+" kandidat audio ditemukan. Putar dan unduh MP3 langsung di ARYANZZ; pastikan rekamannya sesuai.");
  }catch(error){if(id!==requestSerial)return;note(String(error?.message||error),true)}
 }
 $("musicYoutubeSearch")?.addEventListener("click",()=>{
  const text=$("musicLyricsInput")?.value||"";
  search(text+($("musicPreferRemix")?.checked?" DJ remix":""));
 });
 window.ARYANZZMusicPlayers=Object.freeze({search,youtubeId});
})();