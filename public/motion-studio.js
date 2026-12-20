(()=>{"use strict";
const panel=document.getElementById("motionStudio");
const mount=panel?.querySelector("#amsMount");
if(!panel||!mount)return;
const status=(message,detail)=>{const a=document.getElementById("amsStatus"),b=document.getElementById("amsStatusDetail");if(a)a.textContent=message;if(b)b.textContent=detail||""};
fetch("/motion-studio.html",{cache:"no-cache"}).then(response=>{if(!response.ok)throw new Error("Motion Studio UI tidak dapat dimuat ("+response.status+").");return response.text()}).then(markup=>{if(!markup.includes('id="amsApp"'))throw new Error("Template Motion Studio tidak valid.");mount.innerHTML=markup;init()}).catch(error=>{mount.innerHTML='<div class="ams-loading">Motion Studio gagal dimuat. Muat ulang halaman untuk mencoba lagi.</div>';status("Studio belum siap",error.message)});

function init(){
 const $=id=>mount.querySelector("#"+id);
 const canvas=$("amsCanvas"),ctx=canvas.getContext("2d",{alpha:false});
 const state={assets:new Map(),clips:[],markers:[],selected:null,selectedAsset:null,playhead:0,playing:false,raf:0,lastTick:0,scale:72,ratio:"16:9",history:[],future:[],projectId:null,exporting:false,audioContext:null,audioDestination:null,masterGain:null,db:null,drag:null};
 const trackDefs=[{id:"V2",label:"V2 · OVERLAY"},{id:"V1",label:"V1 · MAIN VIDEO"},{id:"T1",label:"T1 · TITLES"},{id:"A1",label:"A1 · AUDIO MIX"}];
 const maxFile=300*1024*1024,maxTotal=700*1024*1024,maxAssets=30;
 const id=()=>crypto.randomUUID?crypto.randomUUID():"ams-"+Date.now()+"-"+Math.random().toString(36).slice(2);
 const safeName=value=>String(value||"aryanzz-motion").replace(/[\\/:*?"<>|\u0000-\u001f]/g,"_").replace(/\s+/g," ").trim().slice(0,100)||"aryanzz-motion";
 const fmt=value=>{const n=Math.max(0,Number(value)||0),m=Math.floor(n/60),s=n%60;return String(m).padStart(2,"0")+":"+s.toFixed(2).padStart(5,"0")};
 const frames=value=>{const fps=Number($("amsExportFps").value)||30;const n=Math.max(0,Number(value)||0);const f=Math.floor((n%1)*fps);const sec=Math.floor(n);return String(Math.floor(sec/3600)).padStart(2,"0")+":"+String(Math.floor(sec/60)%60).padStart(2,"0")+":"+String(sec%60).padStart(2,"0")+":"+String(f).padStart(2,"0")};
 const clipDuration=clip=>clip.kind==="text"?Math.max(.1,Number(clip.sourceOut)-Number(clip.sourceIn)):Math.max(.1,(Number(clip.sourceOut)-Number(clip.sourceIn))/(Number(clip.speed)||1));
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
 function setCanvasSize(resolution){const width=Number(resolution)>=1080?1080:720;let w=width,h=Math.round(width*9/16);if(state.ratio==="9:16"){w=width;h=Math.round(width*16/9)}else if(state.ratio==="1:1"){w=width;h=width}else if(state.ratio==="4:5"){w=width;h=Math.round(width*5/4)}else{w=Math.round(width*16/9);h=width}canvas.width=w;canvas.height=h;$("amsPreviewStage").dataset.ratio=state.ratio;$("amsPreviewTime").textContent=frames(state.playhead)}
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
  if(file.size>maxFile)throw new Error(file.name+" melebihi batas 300 MB.");
  const kind=file.type.startsWith("video/")?"video":file.type.startsWith("audio/")?"audio":file.type.startsWith("image/")?"image":(/\.(mp4|webm|mov|m4v|mkv)$/i.test(file.name)?"video":/\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(file.name)?"audio":/\.(png|jpe?g|webp|gif|avif)$/i.test(file.name)?"image":"");
  if(!kind)throw new Error("Format "+file.name+" tidak didukung.");
  const url=URL.createObjectURL(file),asset={id:existingId||id(),file,name:file.name,type:file.type||kind,kind,url,duration:kind==="image"?5:0,el:null,sourceNode:null,gainNode:null};
  if(kind==="image"){
   const img=new Image();img.src=url;try{await img.decode()}catch(error){URL.revokeObjectURL(url);throw new Error("Gambar "+file.name+" tidak dapat dibaca.")}asset.el=img;
  }else{
   const el=document.createElement(kind==="video"?"video":"audio");el.preload="auto";el.playsInline=true;el.crossOrigin="anonymous";
   await new Promise((resolve,reject)=>{let timer=setTimeout(()=>finish(new Error("Waktu baca metadata habis untuk "+file.name)),15000);function finish(error){clearTimeout(timer);el.removeEventListener("loadedmetadata",ready);el.removeEventListener("error",failed);error?reject(error):resolve()}function ready(){finish()}function failed(){finish(new Error("File media "+file.name+" rusak atau tidak didukung browser."))}el.addEventListener("loadedmetadata",ready,{once:true});el.addEventListener("error",failed,{once:true});el.src=url;el.load()});
   asset.el=el;asset.duration=Number.isFinite(el.duration)?el.duration:0;if(!asset.duration)throw new Error("Durasi media tidak dapat dibaca: "+file.name);el.addEventListener("seeked",()=>{if(!state.playing)drawFrame(state.playhead)});
  }
  state.assets.set(asset.id,asset);wireMedia(asset);return asset;
 }
 function releaseAssets(){
  for(const asset of state.assets.values()){
   if(asset.el&&asset.kind!=="image")try{asset.el.pause()}catch(error){}
   try{asset.sourceNode?.disconnect()}catch(error){}
   try{asset.gainNode?.disconnect()}catch(error){}
   try{URL.revokeObjectURL(asset.url)}catch(error){}
  }
  state.assets.clear();
 }
 function addClip(asset,track,start){
  const duration=asset.kind==="image"?5:asset.duration;
  const clip={id:id(),assetId:asset.id,name:asset.name,kind:asset.kind,track,start:Math.max(0,start),sourceIn:0,sourceOut:duration,speed:1,volume:1,fadeIn:0,fadeOut:0,zoomStart:1,zoomEnd:1,panX:0,panY:0,easing:"smooth",filter:"none",brightness:100,contrast:100,saturation:100,text:"Judul baru",textColor:"#ffffff",textSize:64,textAlign:"center",textAnimation:"fade"};
  recordUndo();state.clips.push(clip);state.selected=clip.id;state.playhead=clip.start;renderAll();setStatus("Clip ditambahkan",asset.name+" masuk ke track "+track+".");
 }
 async function importFiles(files){
  const chosen=[...files];if(!chosen.length)return;
  if(state.assets.size+chosen.length>maxAssets){setStatus("Batas media tercapai","Maksimal "+maxAssets+" aset per proyek.");return}
  const total=[...state.assets.values()].reduce((n,a)=>n+a.file.size,0)+chosen.reduce((n,f)=>n+f.size,0);
  if(total>maxTotal){setStatus("Ukuran proyek terlalu besar","Total media dibatasi 700 MB per proyek.");return}
  let added=0;
  for(const file of chosen){
   try{const asset=await makeAsset(file);added++;const track=asset.kind==="audio"?"A1":"V1";addClip(asset,track,endOnTrack(track))}
   catch(error){setStatus("Sebagian media dilewati",error.message)}
  }
  renderAssets();setStatus(added+" media berhasil diimpor", "Video, gambar, dan audio diproses lokal di browser.");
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
   const main=document.createElement("button");main.type="button";main.textContent=asset.kind==="audio"?"Add audio":"Add main";main.disabled=asset.kind==="audio";main.addEventListener("click",()=>addClip(asset,"V1",endOnTrack("V1")));
   const overlay=document.createElement("button");overlay.type="button";overlay.textContent="Overlay";overlay.disabled=asset.kind==="audio";overlay.addEventListener("click",()=>addClip(asset,"V2",state.playhead));
   const audio=document.createElement("button");audio.type="button";audio.textContent="Audio";audio.disabled=asset.kind==="image";audio.addEventListener("click",()=>addClip(asset,"A1",endOnTrack("A1")));
   actions.append(main,overlay,audio);card.append(thumb,name,meta,actions);
   card.addEventListener("click",event=>{if(event.target.closest("button"))return;state.selectedAsset=asset.id;renderAssets();$("amsAddOverlay").disabled=asset.kind==="audio";});
   grid.append(card);
  }
 }
 function addTitle(){
  const clip={id:id(),assetId:null,name:"Title",kind:"text",track:"T1",start:state.playhead,sourceIn:0,sourceOut:4,speed:1,volume:1,fadeIn:.4,fadeOut:.3,zoomStart:1,zoomEnd:1,panX:0,panY:0,easing:"smooth",filter:"none",brightness:100,contrast:100,saturation:100,text:"Tulis judul di sini",textColor:"#ffffff",textSize:64,textAlign:"center",textAnimation:"rise"};
  recordUndo();state.clips.push(clip);state.selected=clip.id;renderAll();setStatus("Title layer dibuat","Edit teks dan animasinya di Clip Inspector.");
 }
 function activeClips(time,track){return state.clips.filter(c=>(!track||c.track===track)&&time>=c.start&&time<clipEnd(c))}
 function easingValue(t,mode){t=Math.max(0,Math.min(1,t));if(mode==="linear")return t;if(mode==="ease-in")return t*t;if(mode==="ease-out")return 1-(1-t)*(1-t);return t*t*(3-2*t)}
 function fadeAlpha(clip,time){const local=time-clip.start,duration=clipDuration(clip);let alpha=1;if(clip.fadeIn>0)alpha=Math.min(alpha,local/clip.fadeIn);if(clip.fadeOut>0)alpha=Math.min(alpha,(duration-local)/clip.fadeOut);return Math.max(0,Math.min(1,alpha))}
 function filterString(clip){const preset={cinema:"contrast(1.18) saturate(.82) sepia(.12)",vivid:"contrast(1.08) saturate(1.38)",warm:"sepia(.18) saturate(1.15)",cool:"hue-rotate(12deg) saturate(.9)",mono:"grayscale(1)",vintage:"sepia(.28) contrast(1.08) saturate(.82)"}[clip.filter]||"";return "brightness("+(Number(clip.brightness)||100)+"%) contrast("+(Number(clip.contrast)||100)+"%) saturate("+(Number(clip.saturation)||100)+"%) "+preset}
 function drawVisual(clip,time){
  const asset=state.assets.get(clip.assetId);if(!asset)return;
  const image=asset.el;if(!image)return;
  if(asset.kind==="video"&&image.readyState<2)return;
  const progress=Math.max(0,Math.min(1,(time-clip.start)/Math.max(.1,clipDuration(clip))));
  const zoom=(Number(clip.zoomStart)||1)+((Number(clip.zoomEnd)||1)-(Number(clip.zoomStart)||1))*easingValue(progress,clip.easing);
  const w=canvas.width,h=canvas.height,iw=image.videoWidth||image.naturalWidth,ih=image.videoHeight||image.naturalHeight;if(!iw||!ih)return;
  const scale=Math.max(w/iw,h/ih)*zoom,dw=iw*scale,dh=ih*scale;
  ctx.save();ctx.globalAlpha=fadeAlpha(clip,time);ctx.filter=filterString(clip);ctx.translate(w/2+(Number(clip.panX)||0)*w/200,h/2+(Number(clip.panY)||0)*h/200);ctx.drawImage(image,-dw/2,-dh/2,dw,dh);ctx.restore();
 }
 function wrapText(text,maxWidth,fontSize){const words=String(text||"").split(/\s+/),lines=[];let line="";for(const word of words){const next=line?line+" "+word:word;if(ctx.measureText(next).width>maxWidth&&line){lines.push(line);line=word}else line=next}if(line)lines.push(line);return lines.slice(0,5)}
 function drawText(clip,time){
  const local=time-clip.start,progress=Math.max(0,Math.min(1,local/.55));let alpha=fadeAlpha(clip,time),offset=0,scale=1;
  if(clip.textAnimation==="fade")alpha*=progress;else if(clip.textAnimation==="rise"){alpha*=progress;offset=(1-progress)*canvas.height*.035}else if(clip.textAnimation==="pop"){alpha*=progress;scale=.78+.22*progress}
  const size=Math.max(16,Math.min(180,Number(clip.textSize)||64)),margin=canvas.width*.08,maxWidth=canvas.width-margin*2;
  ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle=clip.textColor||"#fff";ctx.textAlign=clip.textAlign||"center";ctx.textBaseline="middle";ctx.font="800 "+size+"px Inter,Arial,sans-serif";ctx.shadowColor="#000b";ctx.shadowBlur=size*.2;ctx.shadowOffsetY=size*.06;
  const lines=wrapText(clip.text,maxWidth,size),lineHeight=size*1.18,total=lines.length*lineHeight;let y=canvas.height*.76-total/2+offset;
  const x=clip.textAlign==="left"?margin:clip.textAlign==="right"?canvas.width-margin:canvas.width/2;
  lines.forEach(line=>{ctx.strokeStyle="#0008";ctx.lineWidth=Math.max(2,size*.055);ctx.strokeText(line,x,y,maxWidth);ctx.fillText(line,x,y,maxWidth);y+=lineHeight});ctx.restore();
 }
 function drawFrame(time){
  if(!ctx)return;const w=canvas.width,h=canvas.height;ctx.save();ctx.filter="none";ctx.globalAlpha=1;ctx.fillStyle="#080d14";ctx.fillRect(0,0,w,h);
  const visuals=activeClips(time).filter(c=>c.track==="V1"||c.track==="V2").sort((a,b)=>(a.track==="V1"?0:1)-(b.track==="V1"?0:1));
  visuals.forEach(c=>drawVisual(c,time));activeClips(time,"T1").forEach(clip=>drawText(clip,time));ctx.restore();
  $("amsPreviewEmpty").hidden=state.clips.some(c=>c.track==="V1"||c.track==="V2"||c.track==="T1");
  $("amsCurrentTime").textContent=fmt(time);$("amsTotalTime").textContent=fmt(projectDuration());$("amsPreviewTime").textContent=frames(time);$("amsPlayheadLabel").textContent=fmt(time);
  const ph=$("amsPlayhead");ph.style.left=(112+time*state.scale)+"px";
 }
 function syncMedia(time,shouldPlay){
  const active=new Map();activeClips(time).forEach(clip=>{if(clip.kind==="video"||clip.kind==="audio"){const asset=state.assets.get(clip.assetId);if(asset)active.set(asset.id,{asset,clip})}});
  for(const asset of state.assets.values()){
   if(!asset.el||asset.kind==="image")continue;
   const entry=active.get(asset.id),el=asset.el;
   if(!entry){if(!el.paused)el.pause();continue}
   const clip=entry.clip,target=Math.max(0,Math.min(asset.duration-.02,clip.sourceIn+(time-clip.start)*(Number(clip.speed)||1)));
   wireMedia(asset);
   if(Math.abs((el.currentTime||0)-target)>.45){try{el.currentTime=target}catch(error){}}
   el.playbackRate=Number(clip.speed)||1;
   if(asset.gainNode&&state.audioContext){asset.gainNode.gain.setTargetAtTime(Math.max(0,Math.min(1.5,Number(clip.volume)||0)),state.audioContext.currentTime,.025)}
   if(shouldPlay&&el.paused)el.play().catch(()=>{});
   if(!shouldPlay&&!el.paused)el.pause();
  }
 }
 function updatePlayState(){$("amsPlay").textContent=state.playing?"Ⅱ":"▶";$("amsPlay").setAttribute("aria-label",state.playing?"Pause":"Play");$("amsPlay").disabled=!state.clips.length||state.exporting}
 function pause(){
  state.playing=false;if(state.raf)cancelAnimationFrame(state.raf);state.raf=0;
  for(const asset of state.assets.values())if(asset.el&&asset.kind!=="image"&&!asset.el.paused)asset.el.pause();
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
 function renderTimeline(){
  const tracks=$("amsTracks"),ruler=$("amsRuler"),duration=Math.max(10,projectDuration()+3),width=Math.max(700,duration*state.scale);
  $("amsTimelineInner").style.width=(112+width)+"px";$("amsTimelineInner").style.setProperty("--ams-scale",state.scale+"px");$("amsRuler").style.width=width+"px";$("amsTracksWrap").style.width=(112+width)+"px";$("amsPlayhead").style.left=(112+state.playhead*state.scale)+"px";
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
    block.addEventListener("click",event=>{event.stopPropagation();state.selected=clip.id;renderInspector();renderTimeline();drawFrame(state.playhead);});
    block.addEventListener("pointerdown",event=>{if(event.button!==0)return;event.stopPropagation();state.selected=clip.id;recordUndo();state.drag={clipId:clip.id,startX:event.clientX,start:clip.start,block};block.setPointerCapture?.(event.pointerId);renderInspector();block.classList.add("selected")});
    block.addEventListener("pointermove",event=>{if(!state.drag||state.drag.clipId!==clip.id)return;const dx=event.clientX-state.drag.startX;clip.start=Math.max(0,state.drag.start+dx/state.scale);block.style.left=(clip.start*state.scale)+"px";$("amsPlayhead").style.left=(112+state.playhead*state.scale)+"px"});
    block.addEventListener("pointerup",()=>{if(state.drag?.clipId===clip.id){state.drag=null;renderTimeline();drawFrame(state.playhead)}});
    block.addEventListener("pointercancel",()=>{state.drag=null;renderTimeline()});
    lane.append(block);
   });
   row.append(label,lane);tracks.append(row);
  }
  $("amsTimelineSummary").textContent=trackDefs.length+" tracks · "+state.clips.length+" clips · "+fmt(projectDuration());
  $("amsSplit").disabled=!selected()||state.playhead<=selected().start+.08||state.playhead>=clipEnd(selected())-.08||state.exporting;
  $("amsAddOverlay").disabled=!state.selectedAsset||state.assets.get(state.selectedAsset)?.kind==="audio";
 }
 function renderInspector(){
  const clip=selected(),empty=$("amsInspectorEmpty"),body=$("amsInspectorBody");empty.hidden=!!clip;body.hidden=!clip;$("amsSelectedKind").textContent=clip?clip.kind.toUpperCase()+" · "+clip.track:"NO SELECTION";
  if(!clip)return;
  const asset=state.assets.get(clip.assetId);$("amsClipName").value=clip.name||"";$("amsTrimIn").value=clip.sourceIn;$("amsTrimOut").value=clip.sourceOut;$("amsTrimIn").max=asset?.duration||clip.sourceOut;$("amsTrimOut").max=asset?.duration||clip.sourceOut;
  $("amsSpeed").value=String(clip.speed||1);$("amsClipVolume").value=Math.round((clip.volume??1)*100);$("amsVolumeValue").textContent=Math.round((clip.volume??1)*100)+"%";$("amsFadeIn").value=clip.fadeIn||0;$("amsFadeOut").value=clip.fadeOut||0;
  $("amsZoomStart").value=Math.round((clip.zoomStart||1)*100);$("amsZoomEnd").value=Math.round((clip.zoomEnd||1)*100);$("amsZoomStartValue").textContent=$("amsZoomStart").value+"%";$("amsZoomEndValue").textContent=$("amsZoomEnd").value+"%";$("amsPanX").value=clip.panX||0;$("amsPanY").value=clip.panY||0;$("amsEasing").value=clip.easing||"smooth";
  $("amsFilter").value=clip.filter||"none";$("amsBrightness").value=clip.brightness||100;$("amsContrast").value=clip.contrast||100;$("amsSaturation").value=clip.saturation||100;
  $("amsBrightnessValue").textContent=$("amsBrightness").value+"%";$("amsContrastValue").textContent=$("amsContrast").value+"%";$("amsSaturationValue").textContent=$("amsSaturation").value+"%";
  $("amsTextSection").hidden=clip.kind!=="text";$("amsGradeSection").hidden=clip.kind==="text";
  $("amsText").value=clip.text||"";$("amsTextColor").value=clip.textColor||"#ffffff";$("amsTextSize").value=clip.textSize||64;$("amsTextAlign").value=clip.textAlign||"center";$("amsTextAnimation").value=clip.textAnimation||"fade";
  const isText=clip.kind==="text";$("amsTrimIn").disabled=isText;$("amsTrimOut").disabled=isText;$("amsSpeed").disabled=isText;$("amsClipVolume").disabled=clip.kind==="image"||isText;
 }
 function applyInspector(){
  const clip=selected();if(!clip)return;
  clip.name=$("amsClipName").value.trim()||"Clip";
  if(clip.kind!=="text"){
   clip.sourceIn=Math.max(0,Number($("amsTrimIn").value)||0);
   clip.sourceOut=Math.max(clip.sourceIn+.1,Number($("amsTrimOut").value)||clip.sourceIn+.1);
  }else{clip.sourceOut=Math.max(.1,Number($("amsTrimOut").value)||4)}
  clip.speed=Number($("amsSpeed").value)||1;clip.volume=Number($("amsClipVolume").value)/100;clip.fadeIn=Math.max(0,Number($("amsFadeIn").value)||0);clip.fadeOut=Math.max(0,Number($("amsFadeOut").value)||0);
  clip.zoomStart=Number($("amsZoomStart").value)/100;clip.zoomEnd=Number($("amsZoomEnd").value)/100;clip.panX=Number($("amsPanX").value)||0;clip.panY=Number($("amsPanY").value)||0;clip.easing=$("amsEasing").value;
  clip.filter=$("amsFilter").value;clip.brightness=Number($("amsBrightness").value);clip.contrast=Number($("amsContrast").value);clip.saturation=Number($("amsSaturation").value);
  clip.text=$("amsText").value;clip.textColor=$("amsTextColor").value;clip.textSize=Number($("amsTextSize").value)||64;clip.textAlign=$("amsTextAlign").value;clip.textAnimation=$("amsTextAnimation").value;
  $("amsVolumeValue").textContent=Math.round(clip.volume*100)+"%";$("amsZoomStartValue").textContent=Math.round(clip.zoomStart*100)+"%";$("amsZoomEndValue").textContent=Math.round(clip.zoomEnd*100)+"%";$("amsBrightnessValue").textContent=clip.brightness+"%";$("amsContrastValue").textContent=clip.contrast+"%";$("amsSaturationValue").textContent=clip.saturation+"%";
  renderTimeline();drawFrame(state.playhead);syncMedia(state.playhead,state.playing);
 }
 function renderAll(){renderAssets();renderTimeline();renderInspector();updateHistoryButtons();$("amsPlay").disabled=!state.clips.length;$("amsExport").disabled=!state.clips.some(c=>c.track==="V1"||c.track==="V2")||state.exporting;drawFrame(state.playhead)}
 function newProject(){
  if(state.clips.length&&!window.confirm("Mulai proyek baru? Perubahan yang belum disimpan akan hilang."))return;
  pause();releaseAssets();state.clips=[];state.markers=[];state.selected=null;state.selectedAsset=null;state.projectId=null;state.playhead=0;state.history=[];state.future=[];$("amsProjectName").value="Untitled project";$("amsRatio").value="16:9";setRatio("16:9");renderAll();setStatus("Proyek baru siap","Import media untuk mulai mengedit.");
 }
 function splitSelected(){
  const clip=selected();if(!clip)return;const cut=state.playhead;if(cut<=clip.start+.08||cut>=clipEnd(clip)-.08){setStatus("Posisi split tidak valid","Geser playhead ke dalam area klip.");return}
  recordUndo();const oldEnd=clip.sourceOut,splitSource=clip.sourceIn+(cut-clip.start)*(Number(clip.speed)||1);const second={...clip,id:id(),name:clip.name+" · 2",start:cut,sourceIn:splitSource,sourceOut:oldEnd};clip.sourceOut=splitSource;state.clips.push(second);state.selected=second.id;renderAll();setStatus("Clip berhasil di-split","Kedua bagian dapat diedit secara terpisah.");
 }
 function duplicateSelected(){const clip=selected();if(!clip)return;recordUndo();const copy={...clip,id:id(),name:clip.name+" copy",start:clipEnd(clip)+.05};state.clips.push(copy);state.selected=copy.id;renderAll()}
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
   state.clips=project.clips.filter(c=>c.kind==="text"||state.assets.has(c.assetId));state.markers=project.markers||[];state.history=[];state.future=[];state.selectedAsset=null;state.selected=state.clips[0]?.id||null;state.playhead=0;state.projectId=project.id;state.ratio=project.ratio||"16:9";$("amsProjectName").value=project.name;$("amsRatio").value=state.ratio;setRatio(state.ratio);renderAll();$("amsProjectDialog").close?.();setStatus("Project dibuka",project.name+" · "+state.assets.size+" aset siap diedit.");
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
 async function exportVideo(){
  if(state.exporting||!state.clips.some(c=>c.track==="V1"||c.track==="V2"))return;
  if(!window.MediaRecorder||!canvas.captureStream){setStatus("Export tidak didukung","Browser ini belum menyediakan MediaRecorder/canvas captureStream.");return}
  const ac=ensureAudioGraph();if(ac&&ac.state==="suspended")await ac.resume().catch(()=>{});for(const asset of state.assets.values())wireMedia(asset);
  pause();const duration=projectDuration();if(duration<=0)return;
  const previousWidth=canvas.width,previousHeight=canvas.height;setCanvasSize($("amsExportResolution").value);
  const fps=Number($("amsExportFps").value)||30,bitrate=(Number($("amsExportQuality").value)||8)*1000000;
  const videoStream=canvas.captureStream(fps),tracks=[...videoStream.getVideoTracks(),...(state.audioDestination?.stream?.getAudioTracks()||[])],stream=new MediaStream(tracks);
  const format=$("amsExportFormat").value;const webm=["video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"],mp4=["video/mp4;codecs=avc1.42E01E,mp4a.40.2","video/mp4"];const candidates=format==="mp4"?mp4:format==="webm"?webm:[...webm,...mp4];const mime=candidates.find(type=>MediaRecorder.isTypeSupported(type))||"";if(format==="mp4"&&!mime){setStatus("MP4 tidak didukung browser","Pilih Auto atau WebM, atau gunakan Chrome/Edge yang mendukung MP4 MediaRecorder.");videoStream.getTracks().forEach(t=>t.stop());canvas.width=previousWidth;canvas.height=previousHeight;return}
  let recorder;try{recorder=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:bitrate,audioBitsPerSecond:192000})}catch(error){setStatus("Export gagal dimulai",error.message);videoStream.getTracks().forEach(t=>t.stop());canvas.width=previousWidth;canvas.height=previousHeight;return}
  const chunks=[];$("amsExportProgress").hidden=false;$("amsExportFill").style.width="0%";state.exporting=true;state.playhead=0;state.playing=true;updatePlayState();$("amsExport").disabled=true;updateHistoryButtons();
  setStatus("Rendering video…","Jangan tutup tab sampai proses ekspor selesai. Format keluaran WebM.");
  recorder.ondataavailable=event=>{if(event.data&&event.data.size)chunks.push(event.data)};
  recorder.onerror=event=>{state.exporting=false;pause();setStatus("Render mengalami error",event.error?.message||"MediaRecorder berhenti.");};
  recorder.onstop=()=>{
   state.exporting=false;state.playing=false;videoStream.getTracks().forEach(t=>t.stop());canvas.width=previousWidth;canvas.height=previousHeight;
   const outputMime=recorder.mimeType||"video/webm",extension=outputMime.includes("mp4")?"mp4":"webm";const blob=new Blob(chunks,{type:outputMime});if(!blob.size){setStatus("File hasil kosong","Coba ulangi dengan resolusi atau durasi lebih rendah.");renderAll();return}
   const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=safeName($("amsProjectName").value)+"."+extension;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
   $("amsExportProgress").hidden=true;state.playhead=0;renderAll();setStatus("Export selesai",bytes(blob.size)+" · "+extension.toUpperCase()+" · "+fps+" FPS. Format dipilih sesuai dukungan browser.");
  };
  try{recorder.start(500)}catch(error){state.exporting=false;videoStream.getTracks().forEach(t=>t.stop());canvas.width=previousWidth;canvas.height=previousHeight;setStatus("Tidak dapat merekam",error.message);renderAll();return}
  let last=performance.now();
  const exportTick=now=>{
   if(!state.exporting)return;
   const delta=Math.min(.12,Math.max(0,(now-last)/1000));last=now;state.playhead=Math.min(duration,state.playhead+delta);syncMedia(state.playhead,true);drawFrame(state.playhead);
   $("amsExportFill").style.width=Math.min(100,state.playhead/duration*100)+"%";
   if(state.playhead>=duration){state.exporting=false;for(const asset of state.assets.values())if(asset.el&&asset.kind!=="image")asset.el.pause();recorder.stop();return}
   requestAnimationFrame(exportTick);
  };
  syncMedia(0,true);drawFrame(0);requestAnimationFrame(exportTick);
 }
 function bind(){
  ["amsImport","amsImportMore"].forEach(key=>$(key).addEventListener("change",event=>{importFiles(event.target.files);event.target.value=""}));
  const dropzone=$("amsPreviewStage");dropzone.addEventListener("dragover",event=>{event.preventDefault();dropzone.classList.add("ams-drop-active")});dropzone.addEventListener("dragleave",()=>dropzone.classList.remove("ams-drop-active"));dropzone.addEventListener("drop",event=>{event.preventDefault();dropzone.classList.remove("ams-drop-active");importFiles(event.dataTransfer?.files||[])});
  $("amsAddTitle").addEventListener("click",addTitle);$("amsAddMarker").addEventListener("click",addMarker);
  $("amsAddOverlay").addEventListener("click",()=>{const asset=state.assets.get(state.selectedAsset);if(asset&&asset.kind!=="audio")addClip(asset,"V2",state.playhead)});
  $("amsPlay").addEventListener("click",()=>state.playing?pause():play());$("amsToStart").addEventListener("click",()=>seek(0));$("amsToEnd").addEventListener("click",()=>seek(projectDuration()));$("amsStepBack").addEventListener("click",()=>seek(state.playhead-1/(Number($("amsExportFps").value)||30)));$("amsStepForward").addEventListener("click",()=>seek(state.playhead+1/(Number($("amsExportFps").value)||30)));
  $("amsSplit").addEventListener("click",splitSelected);$("amsDuplicate").addEventListener("click",duplicateSelected);$("amsDelete").addEventListener("click",deleteSelected);
  $("amsUndo").addEventListener("click",undo);$("amsRedo").addEventListener("click",redo);$("amsNewProject").addEventListener("click",newProject);$("amsSave").addEventListener("click",saveProject);$("amsLoad").addEventListener("click",listProjects);$("amsExport").addEventListener("click",exportVideo);
  $("amsCloseProjects").addEventListener("click",()=>$("amsProjectDialog").close?.());
  $("amsTimelineZoom").addEventListener("input",event=>{state.scale=Number(event.target.value);renderTimeline()});$("amsZoomOut").addEventListener("click",()=>{$("amsTimelineZoom").value=Math.max(30,Number($("amsTimelineZoom").value)-10);state.scale=Number($("amsTimelineZoom").value);renderTimeline()});$("amsZoomIn").addEventListener("click",()=>{$("amsTimelineZoom").value=Math.min(180,Number($("amsTimelineZoom").value)+10);state.scale=Number($("amsTimelineZoom").value);renderTimeline()});
  $("amsRatio").addEventListener("change",event=>setRatio(event.target.value));$("amsPreviewQuality").addEventListener("change",event=>{setCanvasSize(event.target.value);drawFrame(state.playhead)});
  $("amsPreviewVolume").addEventListener("input",event=>{if(state.audioContext&&state.masterGain)state.masterGain.gain.setTargetAtTime(Number(event.target.value)/100,state.audioContext.currentTime,.03)});
  const inspectorIds=["amsClipName","amsTrimIn","amsTrimOut","amsSpeed","amsClipVolume","amsFadeIn","amsFadeOut","amsZoomStart","amsZoomEnd","amsPanX","amsPanY","amsEasing","amsFilter","amsBrightness","amsContrast","amsSaturation","amsText","amsTextColor","amsTextSize","amsTextAlign","amsTextAnimation"];
  inspectorIds.forEach(key=>{const el=$(key);armUndo(el);el.addEventListener("input",applyInspector);el.addEventListener("change",applyInspector)});
  $("amsRuler").addEventListener("click",event=>{const rect=$("amsRuler").getBoundingClientRect();seek((event.clientX-rect.left)/state.scale)});
  $("amsTimelineScroll").addEventListener("wheel",event=>{if(event.shiftKey){event.preventDefault();$("amsTimelineScroll").scrollLeft+=event.deltaY}},{passive:false});
  document.addEventListener("keydown",event=>{
   if(!panel.classList.contains("active"))return;const target=event.target,editing=target instanceof HTMLElement&&(target.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
   if(event.code==="Space"&&!editing){event.preventDefault();state.playing?pause():play()}
   if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="z"&&!editing){event.preventDefault();event.shiftKey?redo():undo()}
   if(event.key==="Delete"&&!editing&&selected())deleteSelected();
   if(event.key.toLowerCase()==="s"&&!editing)splitSelected();
  });
  document.addEventListener("aryanzz:panel-opened",event=>{if(event.detail?.panelId!=="motionStudio")pause()});
  window.addEventListener("pagehide",()=>{pause();releaseAssets();if(state.db)state.db.close()},{once:true});
 }
 bind();setCanvasSize("720");renderAll();setStatus("Motion Studio ready","Import video, image, or audio. Start building your timeline.");
}
})();