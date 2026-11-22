(()=>{"use strict";
const $=id=>document.getElementById(id);
if(!$("musicLyricsInput"))return;
const HISTORY="aryanzz.music.lyricHistory.v2";
let file=null,busy=false,modelWorker=null,serial=0,currentMediaUrl=null,currentDuration=Infinity;
const timeTools=window.ARYANZZMusicTime;
const timeStatus=$("musicTimeStatus");
const videoPreview=$("musicVideoPreview"),audioPreview=$("musicAudioPreview");
function timeMessage(value,error=false){
 if(!timeStatus)return;
 timeStatus.textContent=value;
 timeStatus.classList.toggle("is-error",error);
}
function selection(){
 if(!timeTools)throw Error("Pengaturan waktu audio belum dimuat. Muat ulang website.");
 return timeTools.parseSegment($("musicFileOffset").value,currentDuration,11);
}
function updateTime(){
 if(!file){timeMessage("Pilih video atau audio lebih dahulu.");return false}
 try{
  const selected=selection();
  timeMessage("Bagian dipilih: "+selected.label+". Audio tetap di perangkat.");
  return true;
 }catch(error){timeMessage(error.message,true);return false}
}
function resetMediaUrl(){
 try{videoPreview?.pause();audioPreview?.pause()}catch{}
 if(currentMediaUrl){URL.revokeObjectURL(currentMediaUrl);currentMediaUrl=null}
 for(const element of [videoPreview,audioPreview]){
  if(!element)continue;
  element.removeAttribute("src");element.load();element.hidden=true;
 }
}

const status=(value,error=false)=>{const e=$("musicApiStatus");e.textContent=value;e.className="music-status "+(error?"is-warning":"is-ready")};
function busySet(value){busy=value;$("musicLocalAnalyze").disabled=value||!file||!updateTime();$("musicLyricSearch").disabled=value}
function outbound(text){
 const q=encodeURIComponent(text),container=document.createElement("div");
 container.className="music-result-links";
 for(const [label,url] of [
  ["Cari lirik di Google","https://www.google.com/search?q="+encodeURIComponent('"'+text.slice(0,90)+'" lyrics')],
  ["YouTube","https://www.youtube.com/results?search_query="+q],
  ["Spotify","https://open.spotify.com/search/"+q],
  ["SoundCloud","https://soundcloud.com/search/sounds?q="+q],
  ["Apple Music","https://music.apple.com/us/search?term="+q]
 ]){
  const a=document.createElement("a");a.href=url;a.rel="noopener noreferrer";a.target="_blank";
  a.className="music-result-link";a.textContent=label+" ↗";container.append(a);
 }return container;
}
function render(text,data){
 const root=$("musicResult");root.replaceChildren();root.hidden=false;
 const p=document.createElement("p");p.className="music-result-note";
 p.textContent=data.message||"Hasil belum dapat dipastikan.";root.append(p);
 for(const song of data.matches||[]){
  const card=document.createElement("article");card.className="music-match music-lyrics-candidate";
  const body=document.createElement("div");body.className="music-match-details";
  const flag=document.createElement("span");flag.className="music-match-badge";flag.textContent=song.confidence+" · "+song.provider+" · kandidat";
  const title=document.createElement("h3");title.textContent=song.title;
  const artist=document.createElement("p");artist.className="music-artist";artist.textContent=song.artist;
  body.append(flag,title,artist,outbound(song.title+" "+song.artist));
  card.append(body);root.append(card);
 }
 const note=document.createElement("p");note.className="music-result-note";
 note.textContent="Hasil katalog lirik tidak membuktikan video yang dipilih merupakan audio yang sama. Dengarkan lewat pemutar di bawah untuk memeriksa versi DJ/remix. Instrumental tanpa vokal tidak bisa dipastikan dari transkripsi lirik.";
 root.append(note,outbound(text));
 const first=data.matches?.[0];
 if(first)try{
  const all=JSON.parse(localStorage.getItem(HISTORY)||"[]");
  localStorage.setItem(HISTORY,JSON.stringify([{title:first.title,artist:first.artist},...all.filter(x=>x.title!==first.title||x.artist!==first.artist)].slice(0,15)));
 }catch{}
 renderHistory();
}
function renderHistory(){
 const root=$("musicHistory");root.replaceChildren();
 let rows=[];try{rows=JSON.parse(localStorage.getItem(HISTORY)||"[]")}catch{}
 if(!Array.isArray(rows)||!rows.length){root.textContent="Belum ada hasil tersimpan.";return}
 for(const row of rows){const item=document.createElement("div");item.className="music-history-row";
 const label=document.createElement("b");label.textContent=row.title+" — "+row.artist;
 item.append(label,outbound(row.title+" "+row.artist));root.append(item)}
}
async function find(){
 if(busy)return;
 const text=$("musicLyricsInput").value.trim();
 const mode=$("musicSearchMode")?.value==="title"?"title":"lyrics";
 if(text.length<(mode==="title"?4:12)){status(mode==="title"?"Masukkan judul/artis yang ingin dicari.":"Isi minimal tiga kata lirik terlebih dahulu.",true);return}
 busySet(true);status(mode==="title"?"Mencari judul dan artis dalam katalog…":"Memeriksa kemungkinan lagu dari lirik…");
 try{
  const response=await fetch("/api/music/lyrics-search",{method:"POST",headers:{"content-type":"application/json"},
   body:JSON.stringify({text:text.slice(0,280),mode}),credentials:"same-origin",cache:"no-store",signal:AbortSignal.timeout(18000)});
  const result=await response.json().catch(()=>({}));
  if(!response.ok||!result.ok)throw Error(result.error||"Katalog belum tersedia.");
  render(text,result);
  status(result.matches?.length?"Ada kandidat, bukan kepastian lagu dari audio. Periksa dan putar hasil video.":"Belum teridentifikasi. Coba pencarian video atau bagian vokal lain.");
  const best=result.matches?.[0];
  const baseQuery=best?best.title+" "+best.artist:mode==="title"?text:text.slice(0,95);
  const youtubeQuery=baseQuery+($("musicPreferRemix")?.checked?" DJ remix":"");
  // Auto-load in-page candidate videos; no media autoplay and no automatic download.
  void window.ARYANZZMusicPlayers?.search(youtubeQuery);
 }catch(error){render(text,{matches:[],message:String(error.message||error)});status(String(error.message||error),true)}
 finally{busySet(false)}
}
function wait(target,event,timeout=20000){
 return new Promise((resolve,reject)=>{
  const t=setTimeout(()=>{clean();reject(Error("Gagal membaca file media."))},timeout);
  function clean(){clearTimeout(t);target.removeEventListener(event,ok);target.removeEventListener("error",bad)}
  function ok(){clean();resolve()}function bad(){clean();reject(Error("Format media belum didukung browser."))}
  target.addEventListener(event,ok,{once:true});target.addEventListener("error",bad,{once:true});
 });
}
async function pcmFromFile(input,start,seconds=11){
 const Audio=window.AudioContext||window.webkitAudioContext;
 if(!Audio)throw Error("Browser tidak mendukung analisis audio lokal.");
 const video=/^video\//.test(input.type)||/\.(mp4|mov|webm|m4v)$/i.test(input.name);
 const media=document.createElement(video?"video":"audio"),url=URL.createObjectURL(input);
 let ctx,source,processor,silent;
 media.playsInline=true;media.muted=false;media.volume=1;media.src=url;media.preload="auto";
 media.style.cssText="position:fixed;left:-10000px;width:1px;height:1px";
 document.body.append(media);
 try{
  media.load();if(media.readyState<1)await wait(media,"loadedmetadata");
  if(Number.isFinite(media.duration)&&start>=media.duration)throw Error("Detik mulai melebihi durasi file.");
  if(start>.1){const seek=wait(media,"seeked",15000);media.currentTime=start;await seek}
  ctx=new Audio();await ctx.resume();
  source=ctx.createMediaElementSource(media);
  processor=ctx.createScriptProcessor(4096,2,1);silent=ctx.createGain();silent.gain.value=0;
  const chunks=[];let count=0;
  processor.onaudioprocess=e=>{
   const a=e.inputBuffer.getChannelData(0);
   const b=e.inputBuffer.numberOfChannels>1?e.inputBuffer.getChannelData(1):null;
   const n=Math.max(0,Math.min(a.length,Math.ceil(ctx.sampleRate*seconds-count)));
   if(!n)return;
   const c=new Float32Array(n);
   for(let i=0;i<n;i++)c[i]=b?.5*(a[i]+b[i]):a[i];
   chunks.push(c);count+=n;
  };
  source.connect(processor);processor.connect(silent);silent.connect(ctx.destination);
  await media.play();let elapsed=0;
  for(;elapsed<seconds+1&&count<ctx.sampleRate*seconds&&!media.ended;elapsed++){
   status("Membaca audio video lokal… "+Math.min(seconds,elapsed+1)+"/"+seconds+" detik");
   await new Promise(r=>setTimeout(r,1000));
  }
  if(count<ctx.sampleRate*2)throw Error("Tidak ada suara yang cukup. Coba video lain.");
  const whole=new Float32Array(count);let pos=0;
  for(const chunk of chunks){whole.set(chunk,pos);pos+=chunk.length}
  const ratio=ctx.sampleRate/16000,len=Math.floor(count/ratio),output=new Float32Array(len);
  for(let i=0;i<len;i++){const x=i*ratio,left=Math.floor(x),rest=x-left;output[i]=whole[left]*(1-rest)+(whole[Math.min(count-1,left+1)]||0)*rest}
  return output;
 }finally{
  try{media.pause();source?.disconnect();processor?.disconnect();silent?.disconnect()}catch{}
  try{await ctx?.close()}catch{}
  media.remove();URL.revokeObjectURL(url);
 }
}
function makeWorker(){
 const code=[
  'let transcriber=null,loadedModel="";',
  'self.onmessage=async event=>{const {id,audio,model}=event.data||{};try{',
  'const want=model==="base"?"Xenova/whisper-base":"Xenova/whisper-tiny";',
  'if(!transcriber||loadedModel!==want){transcriber=null;self.postMessage({id,type:"progress",text:"Menyiapkan model "+want+" di browser…"});',
  'const mod=await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1");',
  'mod.env.allowLocalModels=false;',
  'transcriber=await mod.pipeline("automatic-speech-recognition",want,{device:"wasm",dtype:"q8",',
  'progress_callback:p=>{if(p.status==="progress")self.postMessage({id,type:"progress",text:"Model AI "+Math.floor(p.progress||0)+"%"})}});loadedModel=want;}',
  'self.postMessage({id,type:"progress",text:"Mengenali kata dari vokal…"});',
  'const result=await transcriber(new Float32Array(audio),{task:"transcribe"});',
  'self.postMessage({id,type:"result",text:String(result?.text||"")});',
  '}catch(error){self.postMessage({id,type:"error",text:String(error?.message||error)})}}'
 ].join("\n");
 const url=URL.createObjectURL(new Blob([code],{type:"text/javascript"}));
 try{return new Worker(url,{type:"module"})}finally{setTimeout(()=>URL.revokeObjectURL(url),5000)}
}
function transcribe(pcm){
 if(!modelWorker)modelWorker=makeWorker();
 const id=++serial;
 return new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>{modelWorker?.terminate();modelWorker=null;reject(Error("Model terlalu berat untuk perangkat ini. Gunakan lirik manual."))},210000);
  const handler=e=>{
   if(e.data?.id!==id)return;
   if(e.data.type==="progress"){status(e.data.text);return}
   clearTimeout(timeout);modelWorker.removeEventListener("message",handler);
   if(e.data.type==="error")reject(Error(e.data.text));else resolve(e.data.text);
  };
  modelWorker.addEventListener("message",handler);
  const model=$("musicSpeechQuality")?.value==="base"?"base":"tiny";
  modelWorker.postMessage({id,audio:pcm.buffer,model},[pcm.buffer]);
 });
}
async function analyze(){
 if(busy||!file)return;
 const large=$("musicSpeechQuality")?.value==="base";
 if(!confirm("AI lokal "+(large?"Whisper Base lebih akurat tetapi jauh lebih berat untuk HP dan kuota.":"Whisper Tiny ringan, namun tebakan lirik DJ bisa keliru.")+" Model diunduh saat pertama digunakan. Proses bisa lama. Lanjutkan?"))return;
 busySet(true);status("Menganalisis audio tanpa mengunggah file ke server…");
 try{
  const selected=selection();
  timeMessage("Memproses "+selected.label);
  const pcm=await pcmFromFile(file,selected.start,selected.seconds);
  let energy=0;for(let i=0;i<pcm.length;i++)energy+=pcm[i]*pcm[i];
  const rms=Math.sqrt(energy/Math.max(1,pcm.length));
  if(rms<0.0015)throw Error("Sampel hampir tidak bersuara. Periksa audio, lalu pilih rentang dengan vokal lebih jelas.");
  const words=String(await transcribe(pcm)).trim().replace(/\s+/g," ");
  if(words.split(" ").length<3)throw Error("Vokal tidak cukup jelas untuk mendapatkan lirik. Pilih rentang lain atau masukkan lirik manual.");
  $("musicLyricsInput").value=words.slice(0,280);
  if($("musicSearchMode"))$("musicSearchMode").value="lyrics";
  if(timeTools.unreliableTranscript(words)){
   status("Hasil transkripsi mungkin keliru atau mengulang-ulang kata. Periksa/koreksi lirik sebelum mencari lagu agar tidak mendapat kandidat palsu.",true);
  }else{
   status("Lirik sementara terdeteksi. Memeriksa kemungkinan judul lagu…");
   busySet(false);await find();
  }
 }catch(error){status(String(error.message||error),true)}
 finally{busySet(false)}
}
$("musicFile").addEventListener("change",e=>{
 file=e.target.files?.[0]||null;
 currentDuration=Infinity;
 resetMediaUrl();
 $("musicFileName").textContent=file?file.name+" · "+(file.size/1048576).toFixed(1)+" MB":"Belum ada file dipilih";
 if(file){
  currentMediaUrl=URL.createObjectURL(file);
  const isVideo=/^video\//.test(file.type)||/\.(?:mp4|mov|webm|m4v)$/i.test(file.name);
  const media=isVideo?videoPreview:audioPreview;
  if(media){
   media.hidden=false;media.src=currentMediaUrl;media.load();
   media.addEventListener("loadedmetadata",()=>{
    if(media.src!==currentMediaUrl)return;
    currentDuration=Number.isFinite(media.duration)&&media.duration>0?media.duration:Infinity;
    updateTime();busySet(false);
   },{once:true});
  }
 }
 updateTime();busySet(false);
});
$("musicFileOffset").addEventListener("input",()=>{updateTime();busySet(false)});
window.addEventListener("pagehide",resetMediaUrl);
$("musicLocalAnalyze").addEventListener("click",analyze);
$("musicLyricSearch").addEventListener("click",find);
$("musicLyricsInput").addEventListener("keydown",e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey))find()});
$("musicClearHistory").addEventListener("click",()=>{try{localStorage.removeItem(HISTORY)}catch{}renderHistory()});
renderHistory();status("Siap. Analisis vokal lokal tanpa AudD/Shazam; pencarian katalog publik tanpa kredit API.");
})();