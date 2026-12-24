(()=>{"use strict";
const panel=document.getElementById("motionStudio");
const mount=panel?.querySelector("#amsMount");
if(!panel||!mount)return;
const status=(message,detail)=>{const a=document.getElementById("amsStatus"),b=document.getElementById("amsStatusDetail");if(a)a.textContent=message;if(b)b.textContent=detail||""};
fetch("/motion-studio.html",{cache:"no-cache"}).then(response=>{if(!response.ok)throw new Error("Motion Studio UI tidak dapat dimuat ("+response.status+").");return response.text()}).then(markup=>{if(!markup.includes('id="amsApp"'))throw new Error("Template Motion Studio tidak valid.");mount.innerHTML=markup;init()}).catch(error=>{mount.innerHTML='<div class="ams-loading">Motion Studio gagal dimuat. Muat ulang halaman untuk mencoba lagi.</div>';status("Studio belum siap",error.message)});

async function saveStudioFile(blob,name){
 if(typeof window.aryanzzSaveLocalFile==="function")return window.aryanzzSaveLocalFile(blob,name);
 const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
let mp3EncoderScript;
function loadMp3Encoder(){
 if(window.lamejs?.Mp3Encoder)return Promise.resolve();
 if(!mp3EncoderScript)mp3EncoderScript=new Promise((resolve,reject)=>{
  const el=document.createElement("script");el.src="/studio-lame.min.js?v=1.2.1";el.onload=()=>{if(window.lamejs?.Mp3Encoder){resolve();}else{mp3EncoderScript=null;reject(new Error("Mesin MP3 tidak tersedia."));}};el.onerror=()=>{el.remove();mp3EncoderScript=null;reject(new Error("Mesin MP3 belum bisa dimuat. Coba lagi atau pilih WAV."));};document.head.append(el);
 });
 return mp3EncoderScript;
}
function bindLocalAudio(){
 const byId=id=>mount.querySelector("#amsAudio"+id);
 const picker=byId("File"),pick=byId("Pick"),name=byId("FileName"),controls=byId("Controls"),format=byId("Format"),rate=byId("Rate"),rateLabel=byId("RateLabel"),convert=byId("Convert"),progress=byId("Progress"),notice=byId("Status"),result=byId("Result"),preview=byId("Preview"),save=byId("Save");
 if(!picker)return;
 let file,output,url,outputName,busy=false;
 const tell=message=>{notice.textContent=message;notice.hidden=!message;};
 const clear=()=>{if(url)URL.revokeObjectURL(url);url=null;output=null;preview.pause();preview.removeAttribute("src");result.hidden=true;};
 function sync(){rateLabel.hidden=format.value!=="mp3";convert.textContent="Buat "+format.value.toUpperCase();}
 pick.addEventListener("click",()=>picker.click());
 picker.addEventListener("change",()=>{
  const chosen=picker.files?.[0];picker.value="";if(!chosen||busy)return;clear();file=null;controls.hidden=true;name.hidden=true;progress.hidden=true;tell("");
  if(chosen.size>50*1024*1024){tell("File terlalu besar. Pilih file maksimal 50 MB.");return;}
  file=chosen;name.textContent=chosen.name;name.hidden=false;controls.hidden=false;sync();
 });
 format.addEventListener("change",sync);
 save.addEventListener("click",async()=>{if(!output||save.disabled)return;save.disabled=true;try{await saveStudioFile(output,outputName);}catch{tell("File belum tersimpan. Coba simpan lagi.");}finally{save.disabled=false;}});
 convert.addEventListener("click",async()=>{
  if(!file||busy)return;
  busy=true;clear();pick.disabled=convert.disabled=format.disabled=rate.disabled=true;progress.hidden=false;progress.removeAttribute("value");tell("Membaca audio…");
  let context;
  try{
   const AudioContextType=window.AudioContext||window.webkitAudioContext;
   if(!AudioContextType)throw new Error("Perangkat ini belum mendukung konversi audio.");
   context=new AudioContextType({sampleRate:44100});
   let buffer;
   try{buffer=await context.decodeAudioData(await file.arrayBuffer());}catch{throw new Error("Trek suara tidak terbaca. Coba video MP4 dengan audio AAC, atau file MP3/WAV.");}
   if(!buffer.length||buffer.duration>600)throw new Error("Pilih audio yang berdurasi maksimal 10 menit.");
   const channels=Math.min(2,buffer.numberOfChannels), left=buffer.getChannelData(0), right=channels===2?buffer.getChannelData(1):null;
   const pcm=n=>Math.round(Math.max(-1,Math.min(1,n))*(n<0?32768:32767));
   const kind=format.value;progress.value=0;tell("Membuat file "+kind.toUpperCase()+"…");
   if(kind==="mp3"){
    await loadMp3Encoder();const enc=new window.lamejs.Mp3Encoder(channels,buffer.sampleRate,Number(rate.value)),parts=[];
    const l=new Int16Array(1152),r=new Int16Array(1152);
    for(let cursor=0;cursor<buffer.length;cursor+=1152){
     const count=Math.min(1152,buffer.length-cursor);
     for(let i=0;i<count;i++){l[i]=pcm(left[cursor+i]);if(right)r[i]=pcm(right[cursor+i]);}
     const bytes=right?enc.encodeBuffer(l.subarray(0,count),r.subarray(0,count)):enc.encodeBuffer(l.subarray(0,count));if(bytes.length)parts.push(bytes);
     if(cursor%36864===0){progress.value=Math.round(cursor/buffer.length*99);await new Promise(resolve=>setTimeout(resolve,0));}
    }
    const end=enc.flush();if(end.length)parts.push(end);output=new Blob(parts,{type:"audio/mpeg"});
   }else{
    const size=buffer.length*channels*2,header=new DataView(new ArrayBuffer(44)),parts=[header.buffer];
    const word=(at,value)=>{for(let i=0;i<4;i++)header.setUint8(at+i,value.charCodeAt(i));};
    word(0,"RIFF");header.setUint32(4,36+size,true);word(8,"WAVE");word(12,"fmt ");header.setUint32(16,16,true);header.setUint16(20,1,true);header.setUint16(22,channels,true);header.setUint32(24,buffer.sampleRate,true);header.setUint32(28,buffer.sampleRate*channels*2,true);header.setUint16(32,channels*2,true);header.setUint16(34,16,true);word(36,"data");header.setUint32(40,size,true);
    for(let cursor=0;cursor<buffer.length;cursor+=16384){
     const count=Math.min(16384,buffer.length-cursor),slice=new DataView(new ArrayBuffer(count*channels*2));
     for(let i=0;i<count;i++){slice.setInt16(i*channels*2,pcm(left[cursor+i]),true);if(right)slice.setInt16(i*4+2,pcm(right[cursor+i]),true);}parts.push(slice.buffer);
     if(cursor%131072===0){progress.value=Math.round(cursor/buffer.length*99);await new Promise(resolve=>setTimeout(resolve,0));}
    }
    output=new Blob(parts,{type:"audio/wav"});
   }
   if(!output.size)throw new Error("Hasil audio kosong.");
   outputName=(file.name.replace(/\.[^.]+$/,"").slice(0,90)||"aryanzz-audio")+"."+kind;
   url=URL.createObjectURL(output);preview.src=url;result.hidden=false;progress.value=100;tell("Audio siap diputar dan disimpan.");
  }catch(error){clear();progress.hidden=true;tell(error?.message||"Konversi audio gagal.");}
  finally{if(context)context.close().catch(()=>{});busy=false;pick.disabled=convert.disabled=format.disabled=rate.disabled=false;}
 });
 mount.querySelectorAll("[data-ams-tab]").forEach(tab=>tab.addEventListener("click",()=>{if(tab.dataset.amsTab!=="audio")preview.pause();}));
 window.addEventListener("pagehide",clear,{once:true});
}
function init(){
 const $=id=>mount.querySelector("#"+id);
 const menuToggle=$("amsProjectMenuToggle"),projectTools=$("amsProjectTools");
 if(menuToggle&&projectTools){
  const toggleMenu=(open,restoreFocus=false)=>{
   menuToggle.setAttribute("aria-expanded",String(open));
   if(restoreFocus)menuToggle.focus();
  };
  const isMenuOpen=()=>menuToggle.getAttribute("aria-expanded")==="true";
  menuToggle.addEventListener("click",()=>toggleMenu(!isMenuOpen()));
  projectTools.addEventListener("click",event=>{
   if(isMenuOpen()&&event.target.closest("button:not(:disabled)"))toggleMenu(false,projectTools.contains(document.activeElement));
  });
  mount.addEventListener("focusout",event=>{
   if(isMenuOpen()&&event.relatedTarget&&!projectTools.contains(event.relatedTarget)&&event.relatedTarget!==menuToggle)toggleMenu(false);
  });
  document.addEventListener("pointerdown",event=>{
   if(isMenuOpen()&&!menuToggle.contains(event.target)&&!projectTools.contains(event.target))toggleMenu(false);
  });
  mount.addEventListener("keydown",event=>{
   if(event.key==="Escape"&&isMenuOpen()){event.preventDefault();toggleMenu(false,true);}
  });
 }
 const canvas=$("amsCanvas"),ctx=canvas.getContext("2d",{alpha:false});
 const state={assets:new Map(),clipMedia:new Map(),clips:[],markers:[],selected:null,selectedAsset:null,playhead:0,playing:false,raf:0,lastTick:0,scale:72,ratio:"16:9",history:[],future:[],projectId:null,exporting:false,preparingExport:false,audioContext:null,audioDestination:null,masterGain:null,db:null,drag:null};
 let timelineGutter=112;
 const trackDefs=[{id:"V3",label:"V3 · TOP LAYER"},{id:"V2",label:"V2 · OVERLAY"},{id:"V1",label:"V1 · MAIN VIDEO"},{id:"T2",label:"T2 · CAPTIONS"},{id:"T1",label:"T1 · TITLES"},{id:"FX1",label:"FX · EFFECTS"},{id:"A2",label:"A2 · SFX"},{id:"A1",label:"A1 · AUDIO MIX"}];
 
 const id=()=>crypto.randomUUID?crypto.randomUUID():"ams-"+Date.now()+"-"+Math.random().toString(36).slice(2);
 const safeName=value=>String(value||"aryanzz-motion").replace(/[\\/:*?"<>|\u0000-\u001f]/g,"_").replace(/\s+/g," ").trim().slice(0,100)||"aryanzz-motion";
 const fmt=value=>{const n=Math.max(0,Number(value)||0),m=Math.floor(n/60),s=n%60;return String(m).padStart(2,"0")+":"+s.toFixed(2).padStart(5,"0")};
 const frames=value=>{const fps=Number($("amsExportFps").value)||30;const n=Math.max(0,Number(value)||0);const f=Math.floor((n%1)*fps);const sec=Math.floor(n);return String(Math.floor(sec/3600)).padStart(2,"0")+":"+String(Math.floor(sec/60)%60).padStart(2,"0")+":"+String(sec%60).padStart(2,"0")+":"+String(f).padStart(2,"0")};
 function speedRange(clip){const a=Math.max(0,Math.min(1,Number(clip.curveFrom??0))),b=Math.max(a+.000001,Math.min(1,Number(clip.curveTo??1)));return [a,b]}
 function curveValue(clip,p){
  p=Math.max(0,Math.min(1,p));if(clip.speedMode!=="smooth")return p;
  const [a,b]=speedRange(clip),f=t=>t*t*(3-2*t),lo=f(a),hi=f(b);
  return (f(a+(b-a)*p)-lo)/Math.max(.000000000001,hi-lo);
 }
 function curveIntegral(clip,p){
  p=Math.max(0,Math.min(1,p));if(clip.speedMode!=="smooth")return .5*p*p;
  const [a,b]=speedRange(clip),f=t=>t*t*(3-2*t),F=t=>t*t*t-.5*t*t*t*t;
  return ((F(a+(b-a)*p)-F(a))/(b-a)-f(a)*p)/Math.max(.000000000001,f(b)-f(a));
 }
 function variableSpeed(clip){return clip.speedMode&&clip.speedMode!=="constant"&&["video","audio"].includes(clip.kind)}
 const clipDuration=clip=>{const length=Math.max(.001,Number(clip.sourceOut)-Number(clip.sourceIn));if(clip.kind==="text"||clip.kind==="effect")return length;const start=Number(clip.speed)||1,end=Number(clip.speedEnd)||start;const average=variableSpeed(clip)?start+(end-start)*curveIntegral(clip,1):start;return length/Math.max(.1,average)};
 function speedAt(clip,local){const start=Number(clip.speed)||1,end=Number(clip.speedEnd)||start;return variableSpeed(clip)?start+(end-start)*curveValue(clip,local/clipDuration(clip)):start}
 function sourceOffsetAt(clip,local){const duration=clipDuration(clip),p=Math.max(0,Math.min(1,local/duration)),start=Number(clip.speed)||1,end=Number(clip.speedEnd)||start;if(!variableSpeed(clip))return local*start;return Math.max(0,Math.min(Number(clip.sourceOut)-Number(clip.sourceIn),duration*(start*p+(end-start)*curveIntegral(clip,p))))}
 const clipEnd=clip=>clip.start+clipDuration(clip);
 const projectDuration=()=>state.clips.reduce((n,c)=>Math.max(n,clipEnd(c)),0);
 const selected=()=>state.clips.find(c=>c.id===state.selected)||null;
 const bytes=n=>n>=1048576?(n/1048576).toFixed(1)+" MB":Math.max(1,Math.round(n/1024))+" KB";
 const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 function setStatus(message,detail){status(message,detail)}
 function snapshot(){return JSON.parse(JSON.stringify(state.clips))}
 function recordUndo(){state.history.push(snapshot());if(state.history.length>40)state.history.shift();state.future=[];updateHistoryButtons()}
 function updateHistoryButtons(){$("amsUndo").disabled=!state.history.length||state.exporting;$("amsRedo").disabled=!state.future.length||state.exporting}
 function undo(){if(!state.history.length||state.exporting)return;state.future.push(snapshot());state.clips=state.history.pop();if(!state.clips.some(c=>c.id===state.selected))state.selected=state.clips[0]?.id||null;renderAll();setStatus("Undo diterapkan","Perubahan terakhir dibatalkan.")}
 function redo(){if(!state.future.length||state.exporting)return;state.history.push(snapshot());state.clips=state.future.pop();if(!state.clips.some(c=>c.id===state.selected))state.selected=state.clips[0]?.id||null;renderAll();setStatus("Redo diterapkan","Perubahan dipulihkan.")}
 function armUndo(el){let armed=false;const arm=()=>{if(!armed){recordUndo();armed=true}};el.addEventListener("pointerdown",arm);el.addEventListener("focus",arm);el.addEventListener("change",()=>{armed=false});el.addEventListener("blur",()=>{armed=false})}
 function endOnTrack(track){return state.clips.filter(c=>c.track===track).reduce((n,c)=>Math.max(n,clipEnd(c)),0)}
 function updateHistoryButtonsSafe(){updateHistoryButtons()}
 function setCanvasSize(resolution){const requested=Number(resolution)||720,width=Math.max(480,Math.min(2160,[720,1080,1440,2160].reduce((best,value)=>Math.abs(value-requested)<Math.abs(best-requested)?value:best,720)));let w=width,h=Math.round(width*9/16);if(state.ratio==="9:16"){w=width;h=Math.round(width*16/9)}else if(state.ratio==="1:1"){w=width;h=width}else if(state.ratio==="4:5"){w=width;h=Math.round(width*5/4)}else{w=Math.round(width*16/9);h=width}canvas.width=w;canvas.height=h;$("amsPreviewStage").dataset.ratio=state.ratio;$("amsPreviewTime").textContent=frames(state.playhead)}
 function setRatio(value){state.ratio=value;setCanvasSize($("amsPreviewQuality").value);drawFrame(state.playhead);renderTimeline()}
 function ensureAudioGraph(){
  if(state.audioContext)return state.audioContext;
  const AudioContextClass=window.AudioContext||window.webkitAudioContext;
  if(!AudioContextClass)return null;
  try{state.audioContext=new AudioContextClass();state.audioDestination=state.audioContext.createMediaStreamDestination();state.masterGain=state.audioContext.createGain();state.masterGain.gain.value=Number($("amsPreviewVolume").value)/100;state.masterGain.connect(state.audioContext.destination);return state.audioContext}catch(error){state.audioContext=null;state.audioDestination=null;return null}
 }
 function wireMedia(asset){
  if(!asset.el||asset.kind==="image"||asset.sourceNode)return;
  const ac=ensureAudioGraph();if(!ac)return;
  try{asset.sourceNode=ac.createMediaElementSource(asset.el);asset.gainNode=ac.createGain();asset.sourceNode.connect(asset.gainNode);asset.gainNode.connect(state.masterGain);asset.gainNode.connect(state.audioDestination);asset.el.volume=1;asset.el.muted=false}catch(error){asset.audioError=true}
 }
 async function makeAsset(file,existingId){
  if(!file)throw new Error("File tidak ditemukan.");
  const kind=file.type.startsWith("video/")?"video":file.type.startsWith("audio/")?"audio":file.type.startsWith("image/")?"image":(/\.(mp4|webm|mov|m4v|mkv)$/i.test(file.name)?"video":/\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(file.name)?"audio":/\.(png|jpe?g|webp|gif|avif)$/i.test(file.name)?"image":"");
  if(!kind)throw new Error("Format "+file.name+" tidak didukung.");
  if(file.size>250*1024*1024)throw new Error("File melebihi 250 MB.");
  const url=URL.createObjectURL(file),asset={id:existingId||id(),file,name:file.name,type:file.type||kind,kind,url,duration:kind==="image"?5:0,el:null,sourceNode:null,gainNode:null};
  if(kind==="image"){
   const img=new Image();img.src=url;try{await img.decode()}catch(error){URL.revokeObjectURL(url);throw new Error("Gambar "+file.name+" tidak dapat dibaca.")}asset.el=img;
  }else{
   const el=document.createElement(kind==="video"?"video":"audio");el.preload="auto";el.playsInline=true;el.crossOrigin="anonymous";
   try{await new Promise((resolve,reject)=>{let timer=setTimeout(()=>finish(new Error("Waktu baca metadata habis untuk "+file.name)),15000);function finish(error){clearTimeout(timer);el.removeEventListener("loadedmetadata",ready);el.removeEventListener("error",failed);error?reject(error):resolve()}function ready(){finish()}function failed(){finish(new Error("File media "+file.name+" rusak atau tidak didukung browser."))}el.addEventListener("loadedmetadata",ready,{once:true});el.addEventListener("error",failed,{once:true});el.src=url;el.load()});}catch(error){URL.revokeObjectURL(url);throw error;}
   asset.el=el;asset.duration=Number.isFinite(el.duration)?el.duration:0;if(!asset.duration){URL.revokeObjectURL(url);throw new Error("Durasi media tidak dapat dibaca: "+file.name)};watchMedia(asset);
  }
  state.assets.set(asset.id,asset);wireMedia(asset);return asset;
 }
 function watchMedia(media){
  const update=()=>{if(!state.playing&&!state.exporting)drawFrame(state.playhead)};
  media.el.addEventListener("seeked",()=>{if(!state.playing&&!state.exporting){syncMedia(state.playhead,false);update()}});media.el.addEventListener("loadeddata",update);
  media.el.addEventListener("loadedmetadata",()=>{if(!state.playing)syncMedia(state.playhead,false)});
 }
 function disposeMedia(media){
  if(media.el&&media.kind!=="image"){media.el.pause();media.el.removeAttribute("src");media.el.load()}
  try{media.sourceNode?.disconnect();media.gainNode?.disconnect()}catch{}
 }
 function mediaFor(clip){
  const asset=state.assets.get(clip.assetId);if(!asset||asset.kind==="image")return asset;
  if(!asset.ownerClip)asset.ownerClip=clip.id;
  if(asset.ownerClip===clip.id)return asset;
  if(state.clipMedia.has(clip.id))return state.clipMedia.get(clip.id);
  const el=document.createElement(asset.kind==="video"?"video":"audio");
  el.preload="auto";el.playsInline=true;
  const media={id:clip.id,kind:asset.kind,url:asset.url,duration:asset.duration,el,sourceNode:null,gainNode:null};
  state.clipMedia.set(clip.id,media);watchMedia(media);wireMedia(media);el.src=asset.url;el.load();return media;
 }
 function pruneClipMedia(){
  const live=new Set(state.clips.map(c=>c.id));
  for(const [id,media] of state.clipMedia)if(!live.has(id)){disposeMedia(media);state.clipMedia.delete(id)}
  for(const asset of state.assets.values())if(asset.ownerClip&&!live.has(asset.ownerClip)){asset.el.pause();asset.ownerClip=null}
 }
 function releaseAssets(){
  for(const media of state.clipMedia.values())disposeMedia(media);
  state.clipMedia.clear();
  for(const asset of state.assets.values()){
   disposeMedia(asset);try{URL.revokeObjectURL(asset.url)}catch{}
  }
  state.assets.clear();
 }
 function addClip(asset,track,start){
  const duration=asset.kind==="image"?5:asset.duration;
  const clip={id:id(),assetId:asset.id,name:asset.name,kind:asset.kind,track,start:Math.max(0,start),sourceIn:0,sourceOut:duration,speed:1,speedEnd:1,speedMode:"constant",volume:1,fadeIn:0,fadeOut:0,zoomStart:1,zoomEnd:1,panX:0,panY:0,rotation:0,opacity:100,blendMode:"source-over",fitMode:"cover",cropX:50,cropY:50,maskShape:"none",keyframes:[],easing:"smooth",filter:"none",brightness:100,contrast:100,saturation:100,text:"Judul baru",textColor:"#ffffff",textSize:64,textAlign:"center",textY:track==="T2"?.88:.76,textBackground:track==="T2",textAnimation:"fade",transitionIn:"none",transitionOut:"none"};
  recordUndo();state.clips.push(clip);state.selected=clip.id;state.playhead=clip.start;renderAll();setStatus("Clip ditambahkan",asset.name+" masuk ke track "+track+".");
 }
 async function importFiles(files){
  const chosen=[...files];if(!chosen.length||state.exporting)return;
  const wasEmpty=state.clips.length===0;
  let added=0;const failures=[];
  for(const file of chosen){
   try{const asset=await makeAsset(file);added++;const track=asset.kind==="audio"?"A1":"V1";addClip(asset,track,endOnTrack(track))}
   catch(error){failures.push(file.name+": "+error.message)}
  }
  if(added&&wasEmpty)revealPrimaryTimelineTrack();
  renderAssets();setStatus(added?added+" media berhasil diimpor":"Tidak ada media berhasil diimpor",failures.length?failures.join(" · "):"Video, gambar, dan audio diproses lokal di browser.");
 }
 function renderAssets(){
  const grid=$("amsAssetGrid");grid.replaceChildren();const assets=[...state.assets.values()];
  $("amsAssetCount").textContent=assets.length+" aset · "+bytes(assets.reduce((n,a)=>n+a.file.size,0));
  if(!assets.length){grid.innerHTML='<div class="ams-empty-assets">Your imported media will appear here.</div>';return}
  for(const asset of assets){
   const card=document.createElement("article");card.className="ams-asset-card";card.dataset.assetId=asset.id;card.classList.toggle("selected",state.selectedAsset===asset.id);
   const thumb=document.createElement("div");thumb.className="ams-asset-thumb";
   if(asset.kind==="image"){const img=document.createElement("img");img.src=asset.url;img.alt="";thumb.append(img)}else thumb.textContent=asset.kind==="video"?"▶":"♫";
   const name=document.createElement("b");name.textContent=asset.name;name.title=asset.name;
   const meta=document.createElement("small");meta.textContent=asset.kind.toUpperCase()+" · "+(asset.duration?fmt(asset.duration):bytes(asset.file.size));
   const actions=document.createElement("div");actions.className="ams-asset-actions";
   const main=document.createElement("button");main.type="button";main.textContent=asset.kind==="audio"?"Add audio":"Add main";main.addEventListener("click",()=>{const track=asset.kind==="audio"?"A1":"V1";addClip(asset,track,endOnTrack(track))});
   const overlay=document.createElement("button");overlay.type="button";overlay.textContent="Overlay";overlay.disabled=asset.kind==="audio";overlay.addEventListener("click",()=>addClip(asset,"V2",state.playhead));
   const audio=document.createElement("button");audio.type="button";audio.textContent="Audio";audio.disabled=asset.kind==="image";audio.addEventListener("click",()=>addClip(asset,"A1",endOnTrack("A1")));
   const sfx=document.createElement("button");sfx.type="button";sfx.textContent="SFX";sfx.disabled=asset.kind==="image";sfx.addEventListener("click",()=>addClip(asset,"A2",endOnTrack("A2")));
   actions.append(main,overlay,audio,sfx);card.append(thumb,name,meta,actions);
   card.addEventListener("click",event=>{if(event.target.closest("button"))return;state.selectedAsset=asset.id;renderAssets();$("amsAddOverlay").disabled=$("amsAddTopOverlay").disabled=asset.kind==="audio";});
   grid.append(card);
  }
 }
 function addEffect(){
  const clip={id:id(),assetId:null,name:"Cinematic vignette",kind:"effect",track:"FX1",start:state.playhead,sourceIn:0,sourceOut:6,speed:1,volume:1,fadeIn:.35,fadeOut:.35,effectType:"vignette",effectStrength:55,keyframes:[]};
  recordUndo();state.clips.push(clip);state.selected=clip.id;renderAll();setStatus("Effect layer dibuat","Pilih preset dan atur intensitas di Clip Inspector.");
 }
 function addKeyframe(){
  const clip=selected();if(!clip||!["video","image"].includes(clip.kind))return;
  const local=Math.max(0,Math.min(clipDuration(clip),state.playhead-clip.start));clip.keyframes=Array.isArray(clip.keyframes)?clip.keyframes:[];
  const point={time:local,...transformAt(clip,local)};
  const existing=clip.keyframes.findIndex(k=>Math.abs(k.time-local)<.04);recordUndo();if(existing>=0)clip.keyframes[existing]=point;else clip.keyframes.push(point);clip.keyframes.sort((a,b)=>a.time-b.time);renderInspector();drawFrame(state.playhead);setStatus("Keyframe ditambahkan",fmt(local)+" · "+clip.keyframes.length+" titik animasi.");
 }
 function importCaptions(file){
  if(!file)return;if(file.size>2*1024*1024){setStatus("Subtitle terlalu besar","Batas file subtitle 2 MB.");return}
  file.text().then(text=>{const matches=[...text.replace(/\r/g,"").matchAll(/(?:^|\n)(?:\uFEFF?\d+\s*\n)?(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})[^\n]*\n([\s\S]*?)(?=\n\s*\n|$)/g)];
   const toSeconds=value=>{const m=value.replace(",",".").split(/[:.]/).map(Number);return m[0]*3600+m[1]*60+m[2]+m[3]/1000};
   const parsed=matches.map(m=>({start:toSeconds(m[1]),end:toSeconds(m[2]),text:m[3].replace(/<[^>]*>/g,"").replace(/\{\\an\d+\}/g,"").trim()})).filter(x=>x.end>x.start&&x.text).slice(0,2000);
   if(!parsed.length){setStatus("Subtitle tidak terbaca","Gunakan file SRT standar dengan timestamp HH:MM:SS,mmm.");return}
   recordUndo();const clips=parsed.map((item,index)=>({id:id(),assetId:null,name:"Subtitle "+String(index+1).padStart(3,"0"),kind:"text",track:"T2",start:item.start,sourceIn:0,sourceOut:item.end-item.start,speed:1,volume:1,fadeIn:.08,fadeOut:.12,zoomStart:1,zoomEnd:1,panX:0,panY:0,rotation:0,opacity:100,blendMode:"source-over",keyframes:[],filter:"none",brightness:100,contrast:100,saturation:100,text:item.text,textColor:"#ffffff",textSize:Math.max(24,Math.min(64,Math.round(canvas.width*.035))),textAlign:"center",textY:.88,textBackground:true,textAnimation:"none"}));
   state.clips.push(...clips);state.selected=clips[0].id;renderAll();setStatus("Subtitle diimpor",parsed.length+" cue ditambahkan ke track captions.");
  }).catch(error=>setStatus("Gagal membaca subtitle",error.message));
 }
 function addTitle(){
  const clip={id:id(),assetId:null,name:"Title",kind:"text",track:"T1",start:state.playhead,sourceIn:0,sourceOut:4,speed:1,speedEnd:1,speedMode:"constant",volume:1,fadeIn:.4,fadeOut:.3,zoomStart:1,zoomEnd:1,panX:0,panY:0,rotation:0,opacity:100,blendMode:"source-over",keyframes:[],easing:"smooth",filter:"none",brightness:100,contrast:100,saturation:100,text:"Tulis judul di sini",textColor:"#ffffff",textSize:64,textAlign:"center",textY:.76,textBackground:false,textAnimation:"rise",transitionIn:"none",transitionOut:"none"};
  recordUndo();state.clips.push(clip);state.selected=clip.id;renderAll();setStatus("Title layer dibuat","Edit teks dan animasinya di Clip Inspector.");
 }
 function activeClips(time,track){const t=Math.max(0,Math.min(time,Math.max(0,projectDuration()-.001)));return state.clips.filter(c=>(!track||c.track===track)&&t>=c.start&&t<clipEnd(c))}
 function easingValue(t,mode){t=Math.max(0,Math.min(1,t));if(mode==="linear")return t;if(mode==="ease-in")return t*t;if(mode==="ease-out")return 1-(1-t)*(1-t);return t*t*(3-2*t)}
 function fadeAlpha(clip,time){const local=time-clip.start,duration=clipDuration(clip);let alpha=1;if(clip.fadeIn>0)alpha=Math.min(alpha,local/clip.fadeIn);if(clip.fadeOut>0)alpha=Math.min(alpha,(duration-local)/clip.fadeOut);return Math.max(0,Math.min(1,alpha))}
 function filterString(clip){const preset={cinema:"contrast(1.18) saturate(.82) sepia(.12)",vivid:"contrast(1.08) saturate(1.38)",warm:"sepia(.18) saturate(1.15)",cool:"hue-rotate(12deg) saturate(.9)",mono:"grayscale(1)",vintage:"sepia(.28) contrast(1.08) saturate(.82)"}[clip.filter]||"";return "brightness("+(Number(clip.brightness)||100)+"%) contrast("+(Number(clip.contrast)||100)+"%) saturate("+(Number(clip.saturation??100))+"%) "+preset}
 function transformAt(clip,local){
  const keys=Array.isArray(clip.keyframes)?clip.keyframes.slice().sort((a,b)=>a.time-b.time):[];
  const fallback={zoom:(Number(clip.zoomStart)||1)+((Number(clip.zoomEnd)||1)-(Number(clip.zoomStart)||1))*easingValue(local/Math.max(.1,clipDuration(clip)),clip.easing),panX:Number(clip.panX)||0,panY:Number(clip.panY)||0,rotation:Number(clip.rotation)||0,opacity:Number(clip.opacity??100)};
  if(!keys.length)return fallback;if(local<=keys[0].time)return keys[0];if(local>=keys[keys.length-1].time)return keys[keys.length-1];
  const right=keys.findIndex(k=>k.time>=local),a=keys[right-1],b=keys[right],t=easingValue((local-a.time)/Math.max(.001,b.time-a.time),clip.easing||"linear");
  return Object.fromEntries(["zoom","panX","panY","rotation","opacity"].map(key=>[key,(Number(a[key])||0)+((Number(b[key])||0)-(Number(a[key])||0))*t]));
 }
 function drawVisual(clip,time){
  const asset=state.assets.get(clip.assetId);if(!asset)return;const image=asset.kind==="image"?asset.el:mediaFor(clip)?.el;if(!image)return;if(asset.kind==="video"&&image.readyState<2)return;
  const local=Math.max(0,Math.min(clipDuration(clip)-.001,time-clip.start)),duration=clipDuration(clip),motion=transformAt(clip,local),zoom=motion.zoom||1,w=canvas.width,h=canvas.height,iw=image.videoWidth||image.naturalWidth,ih=image.videoHeight||image.naturalHeight;if(!iw||!ih)return;
  const transitionDuration=Math.min(.65,Math.max(.22,duration*.22)),enter=Math.max(0,Math.min(1,local/transitionDuration)),exit=Math.max(0,Math.min(1,(duration-local)/transitionDuration));
  let transitionZoom=zoom,transitionAlpha=1;
  if(clip.transitionIn==="zoom-in")transitionZoom*=.78+.22*enter;
  if(clip.transitionOut==="zoom-out")transitionZoom*=.78+.22*exit;
  if(clip.transitionIn==="dissolve")transitionAlpha=Math.min(transitionAlpha,enter);
  if(clip.transitionOut==="dissolve")transitionAlpha=Math.min(transitionAlpha,exit);
  const fitMode=clip.fitMode||"cover",baseScale=fitMode==="contain"?Math.min(w/iw,h/ih):Math.max(w/iw,h/ih);
  let sx=0,sy=0,sw=iw,sh=ih;
  if(fitMode==="cover"){
   const targetRatio=w/h,sourceRatio=iw/ih;
   if(sourceRatio>targetRatio){sw=ih*targetRatio;sx=(iw-sw)*Math.max(0,Math.min(100,Number(clip.cropX??50)))/100;}
   else if(sourceRatio<targetRatio){sh=iw/targetRatio;sy=(ih-sh)*Math.max(0,Math.min(100,Number(clip.cropY??50)))/100;}
  }
  const dw=(fitMode==="stretch"||fitMode==="cover"?w:iw*baseScale)*transitionZoom,dh=(fitMode==="stretch"||fitMode==="cover"?h:ih*baseScale)*transitionZoom;
  ctx.save();
  const mask=clip.maskShape||"none";
  if(mask!=="none"){
   ctx.beginPath();
   if(mask==="circle")ctx.arc(w/2,h/2,Math.min(w,h)*.5,0,Math.PI*2);
   else if(mask==="ellipse")ctx.ellipse(w/2,h/2,w*.5,h*.5,0,0,Math.PI*2);
   else if(mask==="rounded"){
    const radius=Math.min(w,h)*.075;
    if(typeof ctx.roundRect==="function")ctx.roundRect(0,0,w,h,radius);
    else{ctx.moveTo(radius,0);ctx.lineTo(w-radius,0);ctx.quadraticCurveTo(w,0,w,radius);ctx.lineTo(w,h-radius);ctx.quadraticCurveTo(w,h,w-radius,h);ctx.lineTo(radius,h);ctx.quadraticCurveTo(0,h,0,h-radius);ctx.lineTo(0,radius);ctx.quadraticCurveTo(0,0,radius,0)}
   }
   ctx.clip();
  }
  ctx.globalAlpha=fadeAlpha(clip,time)*Math.max(0,Math.min(1,motion.opacity/100))*transitionAlpha;ctx.globalCompositeOperation=clip.blendMode||"source-over";ctx.filter=filterString(clip);
  if(clip.transitionIn==="wipe-left"){ctx.beginPath();ctx.rect(0,0,w*enter,h);ctx.clip()}
  if(clip.transitionOut==="wipe-right"){ctx.beginPath();ctx.rect(0,0,w*exit,h);ctx.clip()}
  ctx.translate(w/2+(motion.panX||0)*w/200,h/2+(motion.panY||0)*h/200);ctx.rotate((motion.rotation||0)*Math.PI/180);ctx.drawImage(image,sx,sy,sw,sh,-dw/2,-dh/2,dw,dh);
  if(clip.transitionIn==="flash"&&enter<.5){ctx.globalCompositeOperation="screen";ctx.globalAlpha=(.5-enter)*1.5;ctx.fillStyle="#fff";ctx.fillRect(-w,-h,w*2,h*2)}
  if(clip.transitionOut==="flash"&&exit<.5){ctx.globalCompositeOperation="screen";ctx.globalAlpha=(.5-exit)*1.5;ctx.fillStyle="#fff";ctx.fillRect(-w,-h,w*2,h*2)}
  ctx.restore();
 }
 function drawEffect(clip,time){
  const strength=Math.max(0,Math.min(1,(Number(clip.effectStrength)||0)/100))*fadeAlpha(clip,time);if(!strength)return;const w=canvas.width,h=canvas.height;ctx.save();ctx.globalAlpha=strength;
  if(clip.effectType==="vignette"||clip.effectType==="cinematic"){const g=ctx.createRadialGradient(w/2,h/2,Math.min(w,h)*.18,w/2,h/2,Math.max(w,h)*.72);g.addColorStop(0,"#0000");g.addColorStop(.65,"#0000");g.addColorStop(1,"#000");ctx.fillStyle=g;ctx.fillRect(0,0,w,h)}
  else if(clip.effectType==="light-leak"){const g=ctx.createRadialGradient(w*.12,h*.15,0,w*.12,h*.15,Math.max(w,h)*.8);g.addColorStop(0,"rgba(255,180,88,.9)");g.addColorStop(.35,"rgba(245,95,80,.24)");g.addColorStop(1,"#0000");ctx.globalCompositeOperation="screen";ctx.fillStyle=g;ctx.fillRect(0,0,w,h)}
  else if(clip.effectType==="soft-glow"){const g=ctx.createRadialGradient(w/2,h*.42,0,w/2,h*.42,Math.max(w,h)*.72);g.addColorStop(0,"rgba(255,255,255,.35)");g.addColorStop(.45,"rgba(185,210,255,.12)");g.addColorStop(1,"#0000");ctx.globalCompositeOperation="screen";ctx.fillStyle=g;ctx.fillRect(0,0,w,h)}
  else if(clip.effectType==="glitch"){for(let i=0;i<9;i++){const y=Math.floor((i*137+Math.floor(time*13)*29)%h),height=Math.max(2,Math.floor(h*.008)),shift=(i%2?1:-1)*w*.025*strength;ctx.fillStyle=i%2?"rgba(0,235,255,.25)":"rgba(255,30,110,.22)";ctx.fillRect(Math.max(0,shift),y,w*.72,height);ctx.fillStyle="rgba(255,255,255,.12)";ctx.fillRect(0,y+height,w*.35,height*.5)}}
  else if(clip.effectType==="film-grain"){let seed=Math.floor(time*24)+71;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};ctx.fillStyle="#fff";for(let i=0;i<Math.floor(w*h/1800);i++){ctx.globalAlpha=strength*(.08+rnd()*.2);ctx.fillRect(rnd()*w,rnd()*h,1+rnd()*2,1+rnd()*2)}}
  ctx.restore();
 }
 function wrapText(text,maxWidth,fontSize){const words=String(text||"").split(/\s+/),lines=[];let line="";for(const word of words){const next=line?line+" "+word:word;if(ctx.measureText(next).width>maxWidth&&line){lines.push(line);line=word}else line=next}if(line)lines.push(line);return lines.slice(0,5)}
 function drawText(clip,time){
  if(!String(clip.text||"").trim())return;
  const local=time-clip.start,progress=Math.max(0,Math.min(1,local/.55));let alpha=fadeAlpha(clip,time),offset=0,scale=1;
  if(clip.textAnimation==="fade")alpha*=progress;else if(clip.textAnimation==="rise"){alpha*=progress;offset=(1-progress)*canvas.height*.035}else if(clip.textAnimation==="pop"){alpha*=progress;scale=.78+.22*progress}
  const size=Math.max(16,Math.min(180,Number(clip.textSize)||64)),margin=canvas.width*.08,maxWidth=canvas.width-margin*2;
  ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle=clip.textColor||"#fff";ctx.textAlign=clip.textAlign||"center";ctx.textBaseline="middle";ctx.font="800 "+size+"px Inter,Arial,sans-serif";ctx.shadowColor="#000b";ctx.shadowBlur=size*.2;ctx.shadowOffsetY=size*.06;
  const lines=wrapText(clip.text,maxWidth,size),lineHeight=size*1.18,total=lines.length*lineHeight;let y=canvas.height*(Number(clip.textY)||.76)-total/2+offset;
  const x=clip.textAlign==="left"?margin:clip.textAlign==="right"?canvas.width-margin:canvas.width/2;
  if(clip.textBackground){const boxY=y-lineHeight*.48,boxH=total+lineHeight*.1,boxW=Math.min(maxWidth,Math.max(...lines.map(line=>ctx.measureText(line).width))+size*.55);ctx.fillStyle="rgba(0,0,0,.62)";ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x-boxW/2,boxY,boxW,boxH,size*.12);else ctx.rect(x-boxW/2,boxY,boxW,boxH);ctx.fill();ctx.fillStyle=clip.textColor||"#fff";}
  lines.forEach(line=>{ctx.strokeStyle="#0008";ctx.lineWidth=Math.max(2,size*.055);ctx.strokeText(line,x,y,maxWidth);ctx.fillText(line,x,y,maxWidth);y+=lineHeight});ctx.restore();
 }
 function drawFrame(time){
  if(!ctx)return;const displayTime=Math.max(0,Math.min(time,Math.max(0,projectDuration()-.001)));const w=canvas.width,h=canvas.height;ctx.save();ctx.filter="none";ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";ctx.fillStyle="#080d14";ctx.fillRect(0,0,w,h);
  const order={V1:0,V2:1,V3:2};const visuals=activeClips(displayTime).filter(c=>Object.prototype.hasOwnProperty.call(order,c.track)).sort((a,b)=>order[a.track]-order[b.track]);
  visuals.forEach(c=>drawVisual(c,displayTime));activeClips(displayTime,"FX1").forEach(c=>drawEffect(c,displayTime));activeClips(displayTime,"T1").concat(activeClips(displayTime,"T2")).forEach(clip=>drawText(clip,displayTime));ctx.restore();
  $("amsPreviewEmpty").hidden=state.clips.some(c=>["V1","V2","V3","T1","T2","FX1"].includes(c.track));
  $("amsCurrentTime").textContent=fmt(time);$("amsTotalTime").textContent=fmt(projectDuration());$("amsPreviewTime").textContent=frames(time);$("amsPlayheadLabel").textContent=fmt(time);
  const ph=$("amsPlayhead");ph.style.left=(timelineGutter+time*state.scale)+"px";
  const clip=selected();$("amsSplit").disabled=!clip||time<=clip.start+.08||time>=clipEnd(clip)-.08||state.exporting;
 }
 function syncMedia(time,shouldPlay){
  const active=new Map();
  activeClips(time).forEach(clip=>{if(clip.kind==="video"||clip.kind==="audio"){const media=mediaFor(clip);if(media)active.set(media,clip)}});
  for(const media of [...state.assets.values(),...state.clipMedia.values()]){
   if(!media.el||media.kind==="image")continue;
   const clip=active.get(media),el=media.el;
   if(!clip){if(!el.paused)el.pause();continue}
   if(el.readyState<1)continue;
   const local=Math.max(0,Math.min(clipDuration(clip),time-clip.start)),target=Math.max(0,Math.min(media.duration-.002,clip.sourceIn+sourceOffsetAt(clip,local)));
   wireMedia(media);
   const tolerance=shouldPlay?.15:.005;
   if(Math.abs((el.currentTime||0)-target)>tolerance&&!el.seeking){try{el.currentTime=target}catch{}}
   el.playbackRate=Math.max(.25,Math.min(4,speedAt(clip,local)));
   if(media.gainNode&&state.audioContext)media.gainNode.gain.setTargetAtTime(Math.max(0,Math.min(1.5,(Number(clip.volume)||0)*fadeAlpha(clip,time))),state.audioContext.currentTime,.025);
   if(shouldPlay&&el.paused)el.play().catch(()=>{});
   if(!shouldPlay&&!el.paused)el.pause();
  }
 }
 function updatePlayState(){$("amsPlay").textContent=state.playing?"Ⅱ":"▶";$("amsPlay").setAttribute("aria-label",state.playing?"Pause":"Play");$("amsPlay").disabled=!state.clips.length||state.exporting}
 function pause(){
  state.playing=false;if(state.raf)cancelAnimationFrame(state.raf);state.raf=0;
  for(const asset of [...state.assets.values(),...state.clipMedia.values()])if(asset.el&&asset.kind!=="image"&&!asset.el.paused)asset.el.pause();
  updatePlayState();drawFrame(state.playhead);
 }
 async function play(){
  if(state.exporting)return;if(projectDuration()<=0){setStatus("Tambahkan media dulu","Timeline masih kosong.");return}
  if(state.playhead>=projectDuration())state.playhead=0;
  const ac=ensureAudioGraph();if(ac&&ac.state==="suspended")await ac.resume().catch(()=>{});
  state.playing=true;state.lastTick=performance.now();updatePlayState();syncMedia(state.playhead,true);
  const tick=now=>{if(!state.playing)return;const delta=Math.min(.12,Math.max(0,(now-state.lastTick)/1000));state.lastTick=now;state.playhead+=delta;if(state.playhead>=projectDuration()){state.playhead=projectDuration();pause();return}syncMedia(state.playhead,true);drawFrame(state.playhead);state.raf=requestAnimationFrame(tick)};
  state.raf=requestAnimationFrame(tick);
 }
 function seek(time){state.playhead=Math.max(0,Math.min(projectDuration(),Number(time)||0));syncMedia(state.playhead,state.playing);drawFrame(state.playhead);if(state.playing){state.lastTick=performance.now()}}
 function revealPrimaryTimelineTrack(){
  if(!matchMedia("(max-width: 760px)").matches)return;
  const first=state.clips.find(c=>c.track==="V1")||state.clips[0];
  const track=first&&$("amsTracks").querySelector('.ams-track-lane[data-track="'+first.track+'"]');
  const scroller=$("amsTimelineScroll");
  if(!track||!scroller.clientHeight)return;
  const ruler=$("amsRuler").parentElement;
  scroller.scrollTop+=track.getBoundingClientRect().top-scroller.getBoundingClientRect().top-ruler.offsetHeight-scroller.clientTop;
 }
 function renderTimeline(){
  const tracks=$("amsTracks"),ruler=$("amsRuler"),duration=Math.max(10,projectDuration()+3),width=Math.max(700,duration*state.scale);
  timelineGutter=$("amsRuler").previousElementSibling.getBoundingClientRect().width||timelineGutter;
  $("amsTimelineInner").style.width=(timelineGutter+width)+"px";$("amsTimelineInner").style.setProperty("--ams-scale",state.scale+"px");$("amsRuler").style.width=width+"px";$("amsTracksWrap").style.width=(timelineGutter+width)+"px";$("amsPlayhead").style.left=(timelineGutter+state.playhead*state.scale)+"px";
  ruler.replaceChildren();for(let t=0;t<=duration;t+=5){const tick=document.createElement("span");tick.className="ams-ruler-tick";tick.style.left=(t*state.scale)+"px";tick.textContent=fmt(t);ruler.append(tick)}
  state.markers.forEach((marker,index)=>{const m=document.createElement("button");m.type="button";m.className="ams-marker";m.style.left=(marker.time*state.scale)+"px";m.title=marker.label;m.textContent="◆";m.addEventListener("click",()=>seek(marker.time));ruler.append(m)});
  tracks.replaceChildren();
  for(const track of trackDefs){
   const row=document.createElement("div");row.className="ams-track-row";
   const label=document.createElement("div");label.className="ams-track-label";label.textContent=track.label;
   const lane=document.createElement("div");lane.className="ams-track-lane";lane.dataset.track=track.id;lane.style.width=width+"px";
   lane.addEventListener("click",event=>{const rect=lane.getBoundingClientRect();seek((event.clientX-rect.left)/state.scale)});
   state.clips.filter(c=>c.track===track.id).forEach(clip=>{
    const block=document.createElement("button");block.type="button";block.className="ams-clip";block.dataset.track=clip.track;block.classList.toggle("selected",clip.id===state.selected);block.style.left=(clip.start*state.scale)+"px";block.style.width=Math.max(28,clipDuration(clip)*state.scale)+"px";block.textContent=clip.kind==="text"?"T · "+clip.name:clip.name;block.title=clip.name+" · "+fmt(clipDuration(clip));
    const leftTrim=document.createElement("span");leftTrim.className="ams-clip-trim ams-clip-trim-left";leftTrim.setAttribute("aria-label","Trim clip start");leftTrim.title="Trim start";
    const rightTrim=document.createElement("span");rightTrim.className="ams-clip-trim ams-clip-trim-right";rightTrim.setAttribute("aria-label","Trim clip end");rightTrim.title="Trim end";
    const beginDrag=(event,mode)=>{if(event.button!==0)return;event.preventDefault();event.stopPropagation();state.selected=clip.id;recordUndo();state.drag={clipId:clip.id,mode,startX:event.clientX,start:clip.start,sourceIn:clip.sourceIn,sourceOut:clip.sourceOut,block};block.setPointerCapture?.(event.pointerId);renderInspector();block.classList.add("selected")};
    leftTrim.addEventListener("pointerdown",event=>beginDrag(event,"trim-start"));
    rightTrim.addEventListener("pointerdown",event=>beginDrag(event,"trim-end"));
    block.append(leftTrim,rightTrim);
    block.addEventListener("click",event=>{event.stopPropagation();state.selected=clip.id;renderInspector();renderTimeline();drawFrame(state.playhead);});
    block.addEventListener("pointerdown",event=>{if(event.button!==0)return;event.stopPropagation();state.selected=clip.id;recordUndo();state.drag={clipId:clip.id,mode:"move",startX:event.clientX,start:clip.start,sourceIn:clip.sourceIn,sourceOut:clip.sourceOut,block};block.setPointerCapture?.(event.pointerId);renderInspector();block.classList.add("selected")});
    block.addEventListener("pointermove",event=>{
     if(!state.drag||state.drag.clipId!==clip.id)return;const drag=state.drag,dx=(event.clientX-drag.startX)/state.scale,asset=state.assets.get(clip.assetId),speed=Math.max(.25,Number(clip.speed)||1);
     if(drag.mode==="trim-start"){const nextIn=Math.max(0,Math.min(drag.sourceOut-.1,drag.sourceIn+dx*speed));clip.sourceIn=nextIn;clip.start=Math.max(0,drag.start+(nextIn-drag.sourceIn)/speed);block.style.left=(clip.start*state.scale)+"px"}
     else if(drag.mode==="trim-end"){clip.sourceOut=Math.max(drag.sourceIn+.1,Math.min(asset?.duration||drag.sourceOut+dx*speed,drag.sourceOut+dx*speed))}
     else clip.start=Math.max(0,drag.start+dx);
     block.style.width=Math.max(28,clipDuration(clip)*state.scale)+"px";$("amsPlayhead").style.left=(timelineGutter+state.playhead*state.scale)+"px";
    });
    block.addEventListener("pointerup",()=>{if(state.drag?.clipId===clip.id){state.drag=null;renderTimeline();renderInspector();drawFrame(state.playhead)}});
    block.addEventListener("pointercancel",()=>{state.drag=null;renderTimeline();renderInspector()});
    lane.append(block);
   });
   row.append(label,lane);tracks.append(row);
  }
  $("amsTimelineSummary").textContent=trackDefs.length+" tracks · "+state.clips.length+" clips · "+fmt(projectDuration());
  $("amsSplit").disabled=!selected()||state.playhead<=selected().start+.08||state.playhead>=clipEnd(selected())-.08||state.exporting;
  $("amsAddOverlay").disabled=!state.selectedAsset||state.assets.get(state.selectedAsset)?.kind==="audio";$("amsAddTopOverlay").disabled=!state.selectedAsset||state.assets.get(state.selectedAsset)?.kind==="audio";
 }
 function renderInspector(){
  const clip=selected(),empty=$("amsInspectorEmpty"),body=$("amsInspectorBody");empty.hidden=!!clip;body.hidden=!clip;$("amsSelectedKind").textContent=clip?clip.kind.toUpperCase()+" · "+clip.track:"NO SELECTION";
  if(!clip)return;
  const asset=state.assets.get(clip.assetId);$("amsClipName").value=clip.name||"";$("amsTrimIn").value=clip.sourceIn;$("amsTrimOut").value=clip.sourceOut;$("amsTrimIn").max=asset&&asset.kind!=="image"?Math.max(0,asset.duration-.1):3600;$("amsTrimOut").max=asset&&asset.kind!=="image"?asset.duration:3600;
  for(const [id,value] of [["amsSpeed",clip.speed||1],["amsSpeedEnd",clip.speedEnd||clip.speed||1]]){const el=$(id);el.querySelectorAll("[data-split-speed]").forEach(o=>o.remove());if(![...el.options].some(o=>Number(o.value)===value)){const o=new Option(Number(value).toFixed(2)+"×",String(value));o.dataset.splitSpeed="true";el.add(o)}el.value=String(value)}$("amsSpeedMode").value=clip.speedMode||"constant";$("amsTransitionIn").value=clip.transitionIn||"none";$("amsTransitionOut").value=clip.transitionOut||"none";$("amsClipVolume").value=Math.round((clip.volume??1)*100);$("amsVolumeValue").textContent=Math.round((clip.volume??1)*100)+"%";$("amsFadeIn").value=clip.fadeIn||0;$("amsFadeOut").value=clip.fadeOut||0;
  $("amsZoomStart").value=Math.round((clip.zoomStart||1)*100);$("amsZoomEnd").value=Math.round((clip.zoomEnd||1)*100);$("amsZoomStartValue").textContent=$("amsZoomStart").value+"%";$("amsZoomEndValue").textContent=$("amsZoomEnd").value+"%";$("amsPanX").value=clip.panX||0;$("amsPanY").value=clip.panY||0;$("amsEasing").value=clip.easing||"smooth";
  $("amsFilter").value=clip.filter||"none";$("amsBrightness").value=clip.brightness||100;$("amsContrast").value=clip.contrast||100;$("amsSaturation").value=clip.saturation??100;
  $("amsBrightnessValue").textContent=$("amsBrightness").value+"%";$("amsContrastValue").textContent=$("amsContrast").value+"%";$("amsSaturationValue").textContent=$("amsSaturation").value+"%";
  $("amsTextSection").hidden=clip.kind!=="text";$("amsGradeSection").hidden=clip.kind==="text"||clip.kind==="effect";$("amsEffectSection").hidden=clip.kind!=="effect";$("amsKeyframeSection").hidden=!["video","image"].includes(clip.kind);$("amsKeyframeCount").textContent=String(clip.keyframes?.length||0);
  $("amsText").value=clip.text||"";$("amsTextColor").value=clip.textColor||"#ffffff";$("amsTextSize").value=clip.textSize||64;$("amsTextAlign").value=clip.textAlign||"center";$("amsTextAnimation").value=clip.textAnimation||"fade";$("amsEffectType").value=clip.effectType||"vignette";$("amsEffectStrength").value=clip.effectStrength??55;$("amsEffectStrengthValue").textContent=String(clip.effectStrength??55)+"%";$("amsRotation").value=clip.rotation||0;$("amsOpacity").value=clip.opacity??100;$("amsBlendMode").value=clip.blendMode||"source-over";$("amsFitMode").value=clip.fitMode||"cover";$("amsMaskShape").value=clip.maskShape||"none";$("amsCropX").value=clip.cropX??50;$("amsCropY").value=clip.cropY??50;$("amsCropXValue").textContent=$("amsCropX").value+"%";$("amsCropYValue").textContent=$("amsCropY").value+"%";$("amsCropX").disabled=clip.kind==="text"||clip.kind==="effect"||clip.fitMode!=="cover";$("amsCropY").disabled=clip.kind==="text"||clip.kind==="effect"||clip.fitMode!=="cover";
  const isText=clip.kind==="text";$("amsTrimIn").disabled=isText||clip.kind==="effect";$("amsTrimOut").disabled=false;$("amsSpeed").disabled=isText||clip.kind==="effect";$("amsSpeedMode").disabled=$("amsSpeedEnd").disabled=$("amsSpeed").disabled;$("amsClipVolume").disabled=clip.kind==="image"||isText||clip.kind==="effect";
 }
 function applyInspector(){
  const clip=selected();if(!clip)return;
  clip.name=$("amsClipName").value.trim()||"Clip";
  const asset=state.assets.get(clip.assetId),limit=asset&&asset.kind!=="image"?asset.duration:3600;
  const minLength=Math.min(.1,limit);
  if(clip.kind==="text"||clip.kind==="effect"){clip.sourceIn=0;clip.sourceOut=Math.min(limit,Math.max(minLength,Number($("amsTrimOut").value)||4))}
  else{clip.sourceIn=Math.min(Math.max(0,limit-minLength),Math.max(0,Number($("amsTrimIn").value)||0));clip.sourceOut=Math.min(limit,Math.max(clip.sourceIn+minLength,Number($("amsTrimOut").value)||clip.sourceIn+minLength))}
  if(document.activeElement!==$("amsTrimIn"))$("amsTrimIn").value=clip.sourceIn;
  if(document.activeElement!==$("amsTrimOut"))$("amsTrimOut").value=clip.sourceOut;
  const nextSpeed=Number($("amsSpeed").value)||1,nextEnd=Number($("amsSpeedEnd").value)||nextSpeed,nextMode=$("amsSpeedMode").value;if($("amsSpeed").value&&nextSpeed!==clip.speed||$("amsSpeedEnd").value&&nextEnd!==clip.speedEnd||nextMode!==clip.speedMode){clip.curveFrom=0;clip.curveTo=1;}if($("amsSpeed").value)clip.speed=nextSpeed;if($("amsSpeedEnd").value)clip.speedEnd=nextEnd;clip.speedMode=nextMode;clip.transitionIn=$("amsTransitionIn").value;clip.transitionOut=$("amsTransitionOut").value;clip.volume=Number($("amsClipVolume").value)/100;clip.fadeIn=Math.max(0,Number($("amsFadeIn").value)||0);clip.fadeOut=Math.max(0,Number($("amsFadeOut").value)||0);
  clip.zoomStart=Number($("amsZoomStart").value)/100;clip.zoomEnd=Number($("amsZoomEnd").value)/100;clip.panX=Number($("amsPanX").value)||0;clip.panY=Number($("amsPanY").value)||0;clip.rotation=Number($("amsRotation").value)||0;clip.opacity=Math.max(0,Math.min(100,Number($("amsOpacity").value)||0));clip.blendMode=$("amsBlendMode").value;clip.fitMode=$("amsFitMode").value;clip.cropX=Math.max(0,Math.min(100,Number($("amsCropX").value)||0));clip.cropY=Math.max(0,Math.min(100,Number($("amsCropY").value)||0));clip.maskShape=$("amsMaskShape").value;$("amsCropX").disabled=clip.kind==="text"||clip.kind==="effect"||clip.fitMode!=="cover";$("amsCropY").disabled=$("amsCropX").disabled;clip.easing=$("amsEasing").value;
  clip.filter=$("amsFilter").value;clip.brightness=Number($("amsBrightness").value);clip.contrast=Number($("amsContrast").value);clip.saturation=Number($("amsSaturation").value);
  clip.text=$("amsText").value;clip.textColor=$("amsTextColor").value;clip.textSize=Number($("amsTextSize").value)||64;clip.textAlign=$("amsTextAlign").value;clip.textAnimation=$("amsTextAnimation").value;clip.effectType=$("amsEffectType").value;clip.effectStrength=Number($("amsEffectStrength").value)||0;
  $("amsVolumeValue").textContent=Math.round(clip.volume*100)+"%";$("amsZoomStartValue").textContent=Math.round(clip.zoomStart*100)+"%";$("amsZoomEndValue").textContent=Math.round(clip.zoomEnd*100)+"%";$("amsBrightnessValue").textContent=clip.brightness+"%";$("amsContrastValue").textContent=clip.contrast+"%";$("amsSaturationValue").textContent=clip.saturation+"%";$("amsEffectStrengthValue").textContent=clip.effectStrength+"%";$("amsCropXValue").textContent=clip.cropX+"%";$("amsCropYValue").textContent=clip.cropY+"%";
  renderTimeline();drawFrame(state.playhead);syncMedia(state.playhead,state.playing);
 }
 function hasVideoOutput(){return state.clips.some(c=>["V1","V2","V3","T1","T2","FX1"].includes(c.track))}
 function setRenderLock(locked){
  for(const el of mount.querySelectorAll(".ams-commandbar,.ams-workspace,.ams-timeline-panel,.ams-export-settings,.ams-project-tools,.ams-app-tabs"))el.inert=locked;
 }
 function renderAll(){setRenderLock(state.exporting||state.preparingExport);pruneClipMedia();syncMedia(state.playhead,state.playing);renderAssets();renderTimeline();renderInspector();updateHistoryButtons();$("amsPlay").disabled=!state.clips.length;$("amsExport").disabled=!hasVideoOutput()||state.exporting;drawFrame(state.playhead)}
 function newProject(){
  if(state.exporting)return;
  if(state.clips.length&&!window.confirm("Mulai proyek baru? Perubahan yang belum disimpan akan hilang."))return;
  pause();releaseAssets();state.clips=[];state.markers=[];state.selected=null;state.selectedAsset=null;state.projectId=null;state.playhead=0;state.history=[];state.future=[];$("amsProjectName").value="Untitled project";$("amsRatio").value="16:9";setRatio("16:9");renderAll();setStatus("Proyek baru siap","Import media untuk mulai mengedit.");
 }
 function splitSelected(){
  const clip=selected();if(!clip)return;const cut=state.playhead;if(cut<=clip.start+.08||cut>=clipEnd(clip)-.08){setStatus("Posisi split tidak valid","Geser playhead ke dalam area klip.");return}
  recordUndo();
  const local=cut-clip.start,duration=clipDuration(clip),progress=local/duration,oldEnd=clip.sourceOut;
  const splitSource=clip.sourceIn+(["text","effect"].includes(clip.kind)?local:sourceOffsetAt(clip,local));
  const second=JSON.parse(JSON.stringify(clip));second.id=id();second.name=clip.name+" · 2";second.start=cut;second.sourceIn=splitSource;second.sourceOut=oldEnd;
  if(variableSpeed(clip)){
   const boundary=speedAt(clip,local),[a,b]=speedRange(clip),at=a+(b-a)*progress;
   clip.speedEnd=boundary;second.speed=boundary;clip.curveFrom=a;clip.curveTo=at;second.curveFrom=at;second.curveTo=b;
  }
  if(["video","image"].includes(clip.kind)){
   const start={...transformAt(clip,0),time:0},boundary={...transformAt(clip,local),time:local},end={...transformAt(clip,duration),time:duration};
   const keys=Array.isArray(clip.keyframes)?clip.keyframes:[];
   clip.keyframes=[start,...keys.filter(k=>k.time>0&&k.time<local),boundary];
   second.keyframes=[{...boundary,time:0},...keys.filter(k=>k.time>local&&k.time<duration).map(k=>({...k,time:k.time-local})),{...end,time:duration-local}];
  }
  if(["text","effect"].includes(clip.kind)){second.sourceIn=0;second.sourceOut=oldEnd-splitSource;}
  clip.sourceOut=splitSource;state.clips.push(second);state.selected=second.id;renderAll();setStatus("Clip berhasil di-split","Kedua bagian dapat diedit secara terpisah.");

 }
 function duplicateSelected(){const clip=selected();if(!clip)return;recordUndo();const copy={...JSON.parse(JSON.stringify(clip)),id:id(),name:clip.name+" copy",start:clipEnd(clip)};state.clips.push(copy);state.selected=copy.id;renderAll()}
 function deleteSelected(){const clip=selected();if(!clip)return;recordUndo();state.clips=state.clips.filter(c=>c.id!==clip.id);state.selected=null;renderAll();setStatus("Clip dihapus","Aset asli tetap ada di Media Bin.")}
 function addMarker(){state.markers.push({time:state.playhead,label:"Marker "+(state.markers.length+1)});renderTimeline();setStatus("Marker ditambahkan",fmt(state.playhead))}
 function request(db,store,method,value){return new Promise((resolve,reject)=>{const tx=db.transaction(store,method);const req=method==="readonly"?tx.objectStore(store).get(value):tx.objectStore(store).put(value);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
 function openDb(){if(state.db)return Promise.resolve(state.db);return new Promise((resolve,reject)=>{if(!("indexedDB" in window)){reject(new Error("Browser tidak menyediakan IndexedDB."));return}const req=indexedDB.open("aryanzz-motion-studio",1);req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains("projects"))db.createObjectStore("projects",{keyPath:"id"});if(!db.objectStoreNames.contains("assets"))db.createObjectStore("assets",{keyPath:"id"})};req.onsuccess=()=>{state.db=req.result;resolve(state.db)};req.onerror=()=>reject(req.error)})}
 async function saveProject(){
  if(!state.clips.length){setStatus("Proyek masih kosong","Tambahkan media sebelum menyimpan.");return}
  try{
   const db=await openDb(),name=safeName($("amsProjectName").value||"Untitled project"),projectId=state.projectId||id(),assetIds=[...state.assets.keys()];
   const project={id:projectId,name,updatedAt:Date.now(),ratio:state.ratio,clips:snapshot(),markers:state.markers,assetIds};
   await new Promise((resolve,reject)=>{const tx=db.transaction(["projects","assets"],"readwrite");tx.objectStore("projects").put(project);for(const asset of state.assets.values())tx.objectStore("assets").put({id:asset.id,blob:asset.file,name:asset.name,type:asset.type,lastModified:asset.file.lastModified||Date.now()});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error("Penyimpanan dibatalkan"))});
   state.projectId=projectId;setStatus("Project tersimpan",name+" · "+assetIds.length+" aset tersimpan di browser ini.");
  }catch(error){setStatus("Gagal menyimpan proyek",error.message||"Penyimpanan lokal tidak tersedia.")}
 }
 async function listProjects(){
  try{const db=await openDb(),projects=await new Promise((resolve,reject)=>{const req=db.transaction("projects","readonly").objectStore("projects").getAll();req.onsuccess=()=>resolve(req.result||[]);req.onerror=()=>reject(req.error)}),list=$("amsProjectList");list.replaceChildren();
   projects.sort((a,b)=>b.updatedAt-a.updatedAt);
   if(!projects.length){list.textContent="Belum ada proyek tersimpan.";return}
   projects.forEach(project=>{const row=document.createElement("div");row.className="ams-project-row";const info=document.createElement("div"),name=document.createElement("b"),meta=document.createElement("small");name.textContent=project.name;meta.textContent=new Date(project.updatedAt).toLocaleString()+" · "+project.assetIds.length+" aset";info.append(name,meta);const actions=document.createElement("div"),open=document.createElement("button"),del=document.createElement("button");open.type=del.type="button";open.textContent="Open";del.textContent="Delete";open.addEventListener("click",()=>loadProject(project.id));del.addEventListener("click",()=>deleteProject(project.id));actions.append(open,del);row.append(info,actions);list.append(row)});
  }catch(error){$("amsProjectList").textContent=error.message||"Tidak dapat membaca proyek."}
  const dialog=$("amsProjectDialog");if(typeof dialog.showModal==="function"&&!dialog.open)dialog.showModal();else dialog.setAttribute("open","");
 }
 async function loadProject(projectId){
  try{
   const db=await openDb(),project=await request(db,"projects","readonly",projectId);if(!project)throw new Error("Proyek tidak ditemukan.");
   const records=await Promise.all(project.assetIds.map(assetId=>request(db,"assets","readonly",assetId)));
   pause();releaseAssets();
   for(const record of records){if(!record)continue;const file=new File([record.blob],record.name,{type:record.type,lastModified:record.lastModified});await makeAsset(file,record.id)}
   state.clips=project.clips.filter(c=>c.kind==="text"||c.kind==="effect"||state.assets.has(c.assetId));state.markers=project.markers||[];state.history=[];state.future=[];state.selectedAsset=null;state.selected=state.clips[0]?.id||null;state.playhead=0;state.projectId=project.id;state.ratio=project.ratio||"16:9";$("amsProjectName").value=project.name;$("amsRatio").value=state.ratio;setRatio(state.ratio);renderAll();revealPrimaryTimelineTrack();$("amsProjectDialog").close?.();setStatus("Project dibuka",project.name+" · "+state.assets.size+" aset siap diedit.");
  }catch(error){setStatus("Gagal membuka proyek",error.message||"File media proyek tidak tersedia.")}
 }
 async function deleteProject(projectId){
  try{const db=await openDb(),project=await request(db,"projects","readonly",projectId);if(!project)return;
   const projects=await new Promise((resolve,reject)=>{const req=db.transaction("projects","readonly").objectStore("projects").getAll();req.onsuccess=()=>resolve(req.result||[]);req.onerror=()=>reject(req.error)});
   const stillUsed=new Set(projects.filter(item=>item.id!==projectId).flatMap(item=>item.assetIds||[]));
   await new Promise((resolve,reject)=>{const tx=db.transaction(["projects","assets"],"readwrite");tx.objectStore("projects").delete(projectId);for(const assetId of project.assetIds)if(!stillUsed.has(assetId))tx.objectStore("assets").delete(assetId);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});
   listProjects();setStatus("Project dihapus",project.name);
  }catch(error){setStatus("Tidak dapat menghapus proyek",error.message)}
 }
 function waitMediaEvent(el,event,timeout=12000){
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>finish(new Error("Media belum siap: "+event)),timeout);
   const ready=()=>finish(),failed=()=>finish(new Error("Media gagal didekode."));
   function finish(error){clearTimeout(timer);el.removeEventListener(event,ready);el.removeEventListener("error",failed);error?reject(error):resolve()}
   el.addEventListener(event,ready,{once:true});el.addEventListener("error",failed,{once:true});
  });
 }
 async function primeFirstFrame(){
  for(const clip of activeClips(0)){
   if(!["video","audio"].includes(clip.kind))continue;const media=mediaFor(clip),el=media?.el;
   if(!el)throw new Error("Aset awal tidak tersedia.");
   if(el.readyState<1)await waitMediaEvent(el,"loadedmetadata");
   if(el.seeking)await waitMediaEvent(el,"seeked");
   const target=Math.min(Math.max(0,media.duration-.002),Math.max(0,clip.sourceIn));
   if(Math.abs(el.currentTime-target)>.005){const ready=waitMediaEvent(el,"seeked");el.currentTime=target;await ready}
   if(el.readyState<2)await waitMediaEvent(el,"loadeddata");
  }
 }
 async function exportVideo(){
  if(state.preparingExport||state.exporting||!hasVideoOutput())return;
  if(!window.MediaRecorder||!canvas.captureStream){setStatus("Export tidak didukung","Browser ini belum menyediakan MediaRecorder/canvas captureStream.");return}
  const ac=ensureAudioGraph();if(ac&&ac.state==="suspended")await ac.resume().catch(()=>{});for(const asset of state.assets.values())wireMedia(asset);
  pause();const duration=projectDuration();if(duration<=0)return;
  state.preparingExport=true;setRenderLock(true);$("amsExport").disabled=true;
  setStatus("Menyiapkan frame awal…","Menunggu media didekode agar hasil tidak dimulai dengan frame yang salah.");
  try{state.playhead=0;await primeFirstFrame();}catch(error){state.preparingExport=false;renderAll();setStatus("Ekspor belum dapat dimulai",error.message);return}
  state.preparingExport=false;
  const previousWidth=canvas.width,previousHeight=canvas.height;setCanvasSize($("amsExportResolution").value);
  const fps=Number($("amsExportFps").value)||30,bitrate=(Number($("amsExportQuality").value)||8)*1000000;
  state.playhead=0;drawFrame(0);
  const videoStream=canvas.captureStream(fps),videoTrack=videoStream.getVideoTracks()[0],tracks=[...videoStream.getVideoTracks(),...(state.clips.some(c=>c.kind==="video"||c.kind==="audio")?(state.audioDestination?.stream?.getAudioTracks()||[]):[])],stream=new MediaStream(tracks);
  const format=$("amsExportFormat").value;const webm=["video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"],mp4=["video/mp4;codecs=avc1.42E01E,mp4a.40.2","video/mp4"];const candidates=format==="mp4"?mp4:format==="webm"?webm:[...webm,...mp4];const mime=candidates.find(type=>MediaRecorder.isTypeSupported(type))||"";if(format==="mp4"&&!mime){setStatus("MP4 tidak didukung browser","Pilih Auto atau WebM, atau gunakan Chrome/Edge yang mendukung MP4 MediaRecorder.");videoStream.getTracks().forEach(t=>t.stop());canvas.width=previousWidth;canvas.height=previousHeight;renderAll();return}
  let recorder;try{recorder=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:bitrate,audioBitsPerSecond:192000})}catch(error){setStatus("Export gagal dimulai",error.message);videoStream.getTracks().forEach(t=>t.stop());canvas.width=previousWidth;canvas.height=previousHeight;renderAll();return}
  let warmupFrame=0,warmupTimeout=0,failedToStart=false,encoderFailed=false;
  const cancelWarmup=()=>{cancelAnimationFrame(warmupFrame);clearTimeout(warmupTimeout);};
  const chunks=[];$("amsExportProgress").hidden=false;$("amsExportFill").style.width="0%";state.exporting=true;setRenderLock(true);state.playhead=0;state.playing=true;updatePlayState();$("amsExport").disabled=true;updateHistoryButtons();
  setStatus("Rendering video…","Resolusi "+$("amsExportResolution").value+"p · "+fps+" FPS. Resolusi tinggi membutuhkan waktu dan memori lebih besar; jangan tutup tab sampai selesai. Format keluaran "+((mime||"").includes("mp4")?"MP4":"WebM")+".");
  recorder.ondataavailable=event=>{if(event.data&&event.data.size)chunks.push(event.data)};
  recorder.onerror=event=>{encoderFailed=true;cancelWarmup();state.exporting=false;setRenderLock(false);pause();$("amsExportProgress").hidden=true;videoStream.getTracks().forEach(t=>t.stop());canvas.width=previousWidth;canvas.height=previousHeight;renderAll();setStatus("Render mengalami error",event.error?.message||"MediaRecorder berhenti.");};
  recorder.onstop=async()=>{
   cancelWarmup();state.exporting=false;setRenderLock(false);state.playing=false;videoStream.getTracks().forEach(t=>t.stop());canvas.width=previousWidth;canvas.height=previousHeight;
   if(encoderFailed)return;
   const outputMime=recorder.mimeType||"video/webm",extension=outputMime.includes("mp4")?"mp4":"webm";const blob=new Blob(chunks,{type:outputMime});if(failedToStart||!blob.size){$("amsExportProgress").hidden=true;setStatus(failedToStart?"Perekam tidak siap":"File hasil kosong","Coba ulangi dengan resolusi lebih rendah atau format lain.");renderAll();return}
   try{await saveStudioFile(blob,safeName($("amsProjectName").value)+"."+extension);}catch(error){$("amsExportProgress").hidden=true;renderAll();setStatus("File belum tersimpan",error?.message||"Coba ekspor lagi.");return}
   $("amsExportProgress").hidden=true;state.playhead=0;renderAll();setStatus("Export selesai",bytes(blob.size)+" · "+extension.toUpperCase()+" · "+fps+" FPS. Format dipilih sesuai dukungan browser.");
  };
  let last=0;
  const exportTick=now=>{
   if(!state.exporting)return;
   const delta=Math.max(0,(now-last)/1000);last=now;state.playhead=Math.min(duration,state.playhead+delta);syncMedia(state.playhead,true);drawFrame(state.playhead);
   $("amsExportFill").style.width=Math.min(100,state.playhead/duration*100)+"%";
   if(state.playhead>=duration){for(const asset of [...state.assets.values(),...state.clipMedia.values()])if(asset.el&&asset.kind!=="image")asset.el.pause();recorder.stop();return}
   requestAnimationFrame(exportTick);
  };
  recorder.onstart=()=>{
   if(failedToStart||!state.exporting)return;
   cancelWarmup();
   last=performance.now();
   syncMedia(0,true);
   requestAnimationFrame(exportTick);
  };
  try{recorder.start(500)}catch(error){state.exporting=false;state.playing=false;videoStream.getTracks().forEach(t=>t.stop());canvas.width=previousWidth;canvas.height=previousHeight;$("amsExportProgress").hidden=true;setStatus("Tidak dapat merekam",error.message);renderAll();return}
  // Keep a first frame available while the encoder initializes. A very short
  // timeline must not reach the stop condition before recording has started.
  const warmup=()=>{drawFrame(0);videoTrack?.requestFrame?.();warmupFrame=requestAnimationFrame(warmup);};
  warmupTimeout=setTimeout(()=>{failedToStart=true;cancelWarmup();if(recorder.state!=="inactive")recorder.stop();},15000);
  warmupFrame=requestAnimationFrame(warmup);
 }
 function bind(){
  ["amsImport","amsImportMore"].forEach(key=>$(key).addEventListener("change",event=>{importFiles(event.target.files);event.target.value=""}));
  $("amsEmptyImport").addEventListener("click",()=>$("amsImport").click());
  const dropzone=$("amsPreviewStage");dropzone.addEventListener("dragover",event=>{event.preventDefault();dropzone.classList.add("ams-drop-active")});dropzone.addEventListener("dragleave",()=>dropzone.classList.remove("ams-drop-active"));dropzone.addEventListener("drop",event=>{event.preventDefault();dropzone.classList.remove("ams-drop-active");importFiles(event.dataTransfer?.files||[])});
  $("amsAddTitle").addEventListener("click",addTitle);$("amsAddEffect").addEventListener("click",addEffect);$("amsAddMarker").addEventListener("click",addMarker);$("amsAddKeyframe").addEventListener("click",addKeyframe);$("amsImportCaptions").addEventListener("change",event=>{importCaptions(event.target.files?.[0]);event.target.value="";});
  $("amsAddOverlay").addEventListener("click",()=>{const asset=state.assets.get(state.selectedAsset);if(asset&&asset.kind!=="audio")addClip(asset,"V2",state.playhead)});$("amsAddTopOverlay").addEventListener("click",()=>{const asset=state.assets.get(state.selectedAsset);if(asset&&asset.kind!=="audio")addClip(asset,"V3",state.playhead)});
  $("amsPlay").addEventListener("click",()=>state.playing?pause():play());$("amsToStart").addEventListener("click",()=>seek(0));$("amsToEnd").addEventListener("click",()=>seek(projectDuration()));$("amsStepBack").addEventListener("click",()=>seek(state.playhead-1/(Number($("amsExportFps").value)||30)));$("amsStepForward").addEventListener("click",()=>seek(state.playhead+1/(Number($("amsExportFps").value)||30)));
  $("amsSplit").addEventListener("click",splitSelected);$("amsDuplicate").addEventListener("click",duplicateSelected);$("amsDelete").addEventListener("click",deleteSelected);
  $("amsUndo").addEventListener("click",undo);$("amsRedo").addEventListener("click",redo);$("amsNewProject").addEventListener("click",newProject);$("amsSave").addEventListener("click",saveProject);$("amsLoad").addEventListener("click",listProjects);$("amsExport").addEventListener("click",exportVideo);
  $("amsCloseProjects").addEventListener("click",()=>$("amsProjectDialog").close?.());
  $("amsTimelineZoom").addEventListener("input",event=>{state.scale=Number(event.target.value);renderTimeline()});$("amsZoomOut").addEventListener("click",()=>{$("amsTimelineZoom").value=Math.max(30,Number($("amsTimelineZoom").value)-10);state.scale=Number($("amsTimelineZoom").value);renderTimeline()});$("amsZoomIn").addEventListener("click",()=>{$("amsTimelineZoom").value=Math.min(180,Number($("amsTimelineZoom").value)+10);state.scale=Number($("amsTimelineZoom").value);renderTimeline()});
  $("amsRatio").addEventListener("change",event=>setRatio(event.target.value));$("amsPreviewQuality").addEventListener("change",event=>{setCanvasSize(event.target.value);drawFrame(state.playhead)});
  $("amsPreviewVolume").addEventListener("input",event=>{if(state.audioContext&&state.masterGain)state.masterGain.gain.setTargetAtTime(Number(event.target.value)/100,state.audioContext.currentTime,.03)});
  const inspectorIds=["amsClipName","amsTrimIn","amsTrimOut","amsSpeed","amsSpeedEnd","amsSpeedMode","amsTransitionIn","amsTransitionOut","amsClipVolume","amsFadeIn","amsFadeOut","amsZoomStart","amsZoomEnd","amsPanX","amsPanY","amsRotation","amsOpacity","amsBlendMode","amsFitMode","amsCropX","amsCropY","amsMaskShape","amsEasing","amsFilter","amsBrightness","amsContrast","amsSaturation","amsText","amsTextColor","amsTextSize","amsTextAlign","amsTextAnimation","amsEffectType","amsEffectStrength"];
  inspectorIds.forEach(key=>{const el=$(key);armUndo(el);el.addEventListener("input",applyInspector);el.addEventListener("change",applyInspector)});
  $("amsRuler").addEventListener("click",event=>{const rect=$("amsRuler").getBoundingClientRect();seek((event.clientX-rect.left)/state.scale)});
  $("amsTimelineScroll").addEventListener("wheel",event=>{if(event.shiftKey){event.preventDefault();$("amsTimelineScroll").scrollLeft+=event.deltaY}},{passive:false});
  document.addEventListener("keydown",event=>{
   if(!panel.classList.contains("active")||$("amsVideoWorkspace").hidden||state.exporting||state.preparingExport)return;const target=event.target,editing=target instanceof HTMLElement&&(target.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
   if(event.code==="Space"&&!editing&&!target?.closest?.("button,a[href],[role=button],[role=tab],summary")){event.preventDefault();state.playing?pause():play()}
   if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="z"&&!editing){event.preventDefault();event.shiftKey?redo():undo()}
   if(event.key==="Delete"&&!editing&&selected())deleteSelected();
   if(event.key.toLowerCase()==="s"&&!editing&&!(event.ctrlKey||event.metaKey||event.altKey))splitSelected();
  });
  bindLocalAudio();
  const localWorkspaces={
   photo:{id:"imageTools",css:"/image-studio.css",script:"/image-studio.js",template:"/creator-photo-editor.html",label:"Foto"},
   stickers:{id:"emoteStudio",css:"/emote-studio.css",script:"/emote-studio.js",label:"Stiker"}
  };
  const localLoads=new Map();
  function loadWorkspace(key){
   const spec=localWorkspaces[key],view=mount.querySelector('[data-ams-workspace="'+key+'"]');
   if(!spec||!view||localLoads.has(key))return;
   if(document.getElementById(spec.id)){
    const link=document.createElement("a");link.className="ams-local-link";link.href="/tools/aryanzz-creator-studio?tab="+key;link.textContent="Buka editor "+spec.label;
    view.replaceChildren(link);return;
   }
   const statusNode=document.createElement("p");statusNode.className="ams-local-loading";statusNode.setAttribute("role","status");statusNode.textContent="Menyiapkan editor "+spec.label.toLowerCase()+"…";view.replaceChildren(statusNode);
   const link=document.createElement("link");link.rel="stylesheet";link.href=spec.css;document.head.append(link);
   const root=document.createElement("div");root.id=spec.id;root.dataset.creatorLocal="true";
   const script=document.createElement("script");script.src=spec.script;
   const job=(async()=>{
    if(spec.template){
     const reply=await fetch(spec.template,{cache:"no-cache"});if(!reply.ok)throw new Error("Editor tidak tersedia.");
     const html=await reply.text();if(!html.includes('id="imageStudioFile"'))throw new Error("Editor tidak tersedia.");root.innerHTML=html;
    }else root.append(statusNode);
    view.replaceChildren(root);
    await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;document.head.append(script);});
   })().catch(()=>{
    localLoads.delete(key);link.remove();script.remove();
    const retry=document.createElement("button");retry.type="button";retry.className="ams-local-link";retry.textContent="Coba muat lagi";
    retry.addEventListener("click",()=>loadWorkspace(key));statusNode.textContent="Editor "+spec.label.toLowerCase()+" belum termuat.";view.replaceChildren(statusNode,retry);
   });
   localLoads.set(key,job);
  }
  const workspaceTabs=[...mount.querySelectorAll("[data-ams-tab]")];
  function selectCreatorWorkspace(key){
   const active=String(key||"video");if((state.exporting||state.preparingExport)&&active!=="video"){setStatus("Ekspor sedang berlangsung","Tunggu hingga file selesai disimpan sebelum berpindah alat.");return;}
   workspaceTabs.forEach(tab=>{const selected=tab.dataset.amsTab===active;tab.classList.toggle("active",selected);tab.setAttribute("aria-selected",String(selected));});
   mount.querySelectorAll("[data-ams-workspace]").forEach(view=>{view.hidden=view.dataset.amsWorkspace!==active;});
   if(active!=="video"&&!state.exporting)pause();
   loadWorkspace(active);
  }
  workspaceTabs.forEach(tab=>tab.addEventListener("click",()=>selectCreatorWorkspace(tab.dataset.amsTab)));
  const requested=new URLSearchParams(location.search).get("tab");
  selectCreatorWorkspace(workspaceTabs.some(tab=>tab.dataset.amsTab===requested)?requested:"video");
  document.addEventListener("aryanzz:panel-opened",event=>{if(event.detail?.panelId!=="motionStudio"&&!state.exporting)pause()});
  window.addEventListener("pagehide",()=>{pause();releaseAssets();if(state.db)state.db.close()},{once:true});
 }
 bind();setCanvasSize("720");renderAll();
 if(typeof ResizeObserver==="function"){
  const gutterLabel=$("amsRuler").previousElementSibling;
  new ResizeObserver(()=>{
   const width=gutterLabel.getBoundingClientRect().width;
   if(width&&Math.abs(width-timelineGutter)>0.5)renderTimeline();
  }).observe(gutterLabel);
 }
setStatus("Creator Studio ready","Video, photo, audio and sticker workspaces are available. Editing stays in this browser.");
}
})();