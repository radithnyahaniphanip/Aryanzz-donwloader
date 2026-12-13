(()=>{"use strict";
const root=document.getElementById("aiStudio");if(!root)return;
const $=id=>document.getElementById(id);
const status=$("aryAiStatus"),threadList=$("aryAiThreads"),messages=$("aryAiMessages");
const prompt=$("aryAiPrompt"),form=$("aryAiForm"),mode=$("aryAiMode");
const modelChoice=$("aryAiModel"),effortChoice=$("aryAiEffort");
const modelPicker=$("aryAiModelPicker"),modelTrigger=$("aryAiModelTrigger"),modelMenu=$("aryAiModelMenu"),modelLabel=$("aryAiModelLabel");
const MODEL_PERIOD_LABELS={free:"Berbasis Credits",weekly:"Mingguan",monthly:"Bulanan",yearly:"Tahunan"};
const MODEL_TIER_LABELS={starter:"Starter",pro:"Pro",ultra:"Ultra",max:"Max"};

const SHIRO_AVATAR_STORAGE_KEY="aryanzz-shiro-avatar-v1";
function readShiroAvatar(){
 try{
  const value=localStorage.getItem(SHIRO_AVATAR_STORAGE_KEY)||"";
  const prefix="data:image/jpeg;base64,";
  return value.startsWith(prefix)&&/^[A-Za-z0-9+/=]+$/.test(value.slice(prefix.length))?value:"";
 }catch{return "";}
}
function applyShiroAvatar(value=readShiroAvatar()){
 for(const mark of [$("aryAiHeaderAvatar"),$("aryAiProfileAvatar")]){
  if(!mark)continue;
  mark.classList.toggle("has-custom-avatar",!!value);
  mark.replaceChildren();
  if(value){
   const image=document.createElement("img");
   image.src=value;image.alt="";image.decoding="async";
   mark.append(image);
  }else mark.textContent="✦";
 }
}
async function encodeShiroAvatar(file){
 if(!file)return "";
 if(!["image/jpeg","image/png","image/webp"].includes(file.type))
  throw new Error("Gunakan foto JPG, PNG, atau WebP.");
 if(file.size>8*1024*1024)throw new Error("Ukuran foto maksimal 8 MB.");
 if(typeof createImageBitmap!=="function")throw new Error("Browser belum mendukung pemrosesan foto Shiro.");
 const bitmap=await createImageBitmap(file);
 try{
  if(!bitmap.width||!bitmap.height)throw new Error("Foto tidak dapat dibaca.");
  const side=256,crop=Math.min(bitmap.width,bitmap.height);
  const canvas=document.createElement("canvas");canvas.width=side;canvas.height=side;
  const context=canvas.getContext("2d",{alpha:false});
  if(!context)throw new Error("Pemrosesan foto tidak tersedia.");
  context.fillStyle="#10243d";context.fillRect(0,0,side,side);
  context.drawImage(bitmap,(bitmap.width-crop)/2,(bitmap.height-crop)/2,crop,crop,0,0,side,side);
  return canvas.toDataURL("image/jpeg",0.84);
 }finally{bitmap.close?.();}
}
if(modelChoice){modelChoice.classList.add("ary-ai-model-native");modelChoice.setAttribute("aria-hidden","true");modelChoice.tabIndex=-1;}
function closeModelPicker(){
 if(!modelMenu||!modelTrigger)return;
 modelMenu.hidden=true;modelTrigger.setAttribute("aria-expanded","false");
}
function renderModelPicker(){
 if(!modelChoice||!modelTrigger||!modelMenu)return;
 const fallback={id:"shiro",name:"Shiro ARYANZZ",minPeriod:"free",minTier:null,unlocked:false,creditOnly:true,
  description:"Chat Shiro memakai Credits dan tidak memerlukan membership aktif."};
 const models=Array.isArray(catalog.models)&&catalog.models.length?catalog.models:[fallback];
 const selected=models.find(item=>item.id===modelChoice.value)||models.find(item=>item.id==="shiro")||models[0];
 const selectedText=selected?selected.name:"Memeriksa akses Shiro…";
 if(modelLabel)modelLabel.textContent=selectedText;
 modelTrigger.setAttribute("aria-label","Asisten utama ARYANZZ. Saat ini "+selectedText);
 modelMenu.replaceChildren();
 const lockedModels=[];
 for(const [period,headingText] of Object.entries(MODEL_PERIOD_LABELS)){
  const entries=models.filter(item=>(item.minPeriod||"free")===period);
  if(!entries.length)continue;
  const section=document.createElement("section");section.className="ary-ai-model-group";
  const heading=document.createElement("strong");heading.className="ary-ai-model-group-title";heading.textContent=headingText;
  section.append(heading);
  for(const item of entries){
   const unlocked=item.unlocked===true&&window.ARYANZZAiWalletReady===true;
   const tier=MODEL_TIER_LABELS[item.minTier]||item.minTier||"Membership";
   const row=document.createElement("button");row.type="button";row.className="ary-ai-model-option"+(unlocked?"":" is-locked");
   row.setAttribute("role","option");row.setAttribute("aria-selected",String(item.id===modelChoice.value));
   if(!unlocked)row.setAttribute("aria-disabled","true");
   const name=document.createElement("strong");name.textContent=item.name;
   const detail=document.createElement("small");
   detail.textContent=unlocked?(item.creditOnly?"Credits · tanpa langganan · "+(item.description||""):(MODEL_PERIOD_LABELS[period]||period)+" · "+tier+" · "+(item.description||"")):
    "🔒 Terkunci · Membership "+(MODEL_PERIOD_LABELS[period]||period)+" "+tier+" · "+(item.description||"");
   row.append(name,detail);
   row.addEventListener("click",()=>{
    if(!unlocked){
     note(item.name+" memerlukan Membership "+(MODEL_PERIOD_LABELS[period]||period)+" "+tier+". Paket yang sesuai dapat dibuka melalui Membership.",true);
     return;
    }
    modelChoice.value=item.id;
    modelChoice.dispatchEvent(new Event("change",{bubbles:true}));
    closeModelPicker();
   });
   section.append(row);
   if(!unlocked)lockedModels.push(item);
  }
  modelMenu.append(section);
 }
 if(lockedModels.length){
  const footer=document.createElement("div");footer.className="ary-ai-model-upgrade";
  const hint=document.createElement("small");hint.textContent="Shiro adalah satu asisten utama. Tingkat akses dan fitur mengikuti paket Membership yang aktif.";
  const upgrade=document.createElement("button");upgrade.type="button";upgrade.textContent="Lihat paket membership";
  upgrade.addEventListener("click",()=>{closeModelPicker();window.aryanzzShowPanel?.("membership");});
  footer.append(hint,upgrade);modelMenu.append(footer);
}
}
function openModelPicker(open){
 if(!modelMenu||!modelTrigger)return;
 modelMenu.hidden=!open;modelTrigger.setAttribute("aria-expanded",String(!!open));
 if(open){renderModelPicker();modelMenu.querySelector('[aria-selected="true"]')?.scrollIntoView?.({block:"nearest"});}
}
const providerChoice=$("aryAiProvider"),settingsDialog=$("aryAiSettingsDialog");
let providers={auto:true,aryanzz:true,openai:false,anthropic:false,gemini:false,groq:false,xai:false,openrouter:false,dola:false,ensemble:false},accountProviders=["aryanzz"],ownerGatewayAccess=false,ownerExternalImages=false;
const videoDuration=$("aryAiVideoDuration"),videoRatio=$("aryAiVideoRatio"),videoStyle=$("aryAiVideoStyle"),videoControls=$("aryAiVideoOptions");
const hasCredits=()=>credits>0;
const videoPriceMap={low:20,medium:24,high:28,extreme:32,"hard-extreme":40,"ultra-extreme":44,"astra-max":60};
function videoRequestedDuration(text){
 const t=String(text||"");
 const minutes=t.match(/(?:^|\D)(\d{1,3})\s*(?:menit|minutes?|min)(?!\w)/i);
 if(minutes){
  const tail=t.slice(minutes.index+minutes[0].length);
  const extra=tail.match(/^\s*(?:dan\s+)?(\d{1,3})\s*(?:detik|seconds?|secs?)(?!\w)/i);
  return Number(minutes[1])*60+(extra?Number(extra[1]):0);
 }
 const clocks=[...t.matchAll(/\b(\d{1,2}):(\d{2})\b/g)].filter(x=>!["9:16","16:9"].includes(x[0]));
 if(clocks.length)return Number(clocks[0][1])*60+Number(clocks[0][2]);
 const seconds=t.match(/(?:^|\D)(\d{1,3})\s*(?:detik|seconds?|secs?)(?!\w)/i);
 return seconds?Number(seconds[1]):Number(videoDuration?.value||5);
}
const isLongVideoRequest=text=>videoRequestedDuration(text)>15;
const isVoiceIdea=text=>/^(?:tolong\s+|coba\s+|please\s+)?(?:aku\s+|saya\s+)?(?:mau\s+|pengen\s+|ingin\s+)?(?:buatkan|bikinin|bikin|buat|generate|tuliskan)\b/i.test(String(text||""))&&/\b(?:voice\s*over|narasi|mp3|audio|tentang|kisah|cerita)\b/i.test(String(text||""));
const freeMediaIntent=text=>/\b(?:gratis|free|tanpa\s+(?:kredit|premium)|non.?premium)\b/i.test(String(text||""));
const VIDEO_STYLE_GUIDES=Object.freeze({
 "2d":"2D animated film, hand-drawn line art, clean cel shading, expressive character poses, layered backgrounds, consistent character design and smooth frame-to-frame motion.",
 "3d":"High-quality 3D animated feature film, detailed modeled characters and environments, believable rigged body and facial motion, physically based materials, consistent character identity, expressive acting, cinematic camera movement and carefully controlled lighting.",
 "mythos":"Mythos fantasy animation in premium 3D: ancient celestial architecture, mysterious runes, monumental temples, ethereal skies, magical particles, richly layered environments and elegant cinematic camera movement. Keep the same characters and visual identity throughout the clip; no random scene changes.",
 "legends":"Legends epic 3D animation: heroic fantasy world, vast kingdoms, legendary creatures, dramatic landscapes, detailed armor and fabric, believable character motion, atmospheric scale, volumetric cinematic light and coherent visual storytelling. Preserve character proportions and continuity.",
 anime:"Original anime-inspired animation, expressive faces, dynamic composition, carefully painted backgrounds and consistent character design.",
 horror:"Cinematic horror animation, eerie atmosphere, suspenseful pacing, controlled shadows, unsettling environment details and deliberate camera movement; avoid gratuitous gore.",
 game:"Premium video-game cinematic trailer, detailed 3D environment, dramatic camera movement, real-time game-engine visual language and strong visual storytelling.",
 stopmotion:"Stop-motion clay and puppet animation, tactile handmade textures, miniature sets, deliberate frame-by-frame motion and consistent character proportions.",
 pixel:"Pixel-art animation, crisp sprite silhouettes, limited coherent color palette, readable movement and consistent pixel scale.",
 cinematic:"Cinematic live-action visual treatment, natural movement, detailed lighting, lens depth and polished film composition."
});
function videoStylePrompt(text){
 const style=String(videoStyle?.value||"auto");
 const guide=VIDEO_STYLE_GUIDES[style];
 return (guide?"Visual style direction: "+guide+" Preserve the user's subject, action and setting. ":"")+String(text||"").trim();
}
function isVideoReferenceRequest(text){return window.ARYANZZChatMediaIntent?.detect(text)?.kind==="video";}
function videoPromptFromReference(request,analysis){
 const value=String(analysis||"");
 const marked=value.match(/\[VIDEO_PROMPT_START\]([\s\S]*?)\[VIDEO_PROMPT_END\]/i)?.[1]?.trim();
 const base=marked||value.replace(/\[VIDEO_PROMPT_START\][\s\S]*$/i,"").trim();
 const original="Create a completely original animated short inspired only by the high-level visual mood, camera language, lighting, color palette, pacing and motion energy described here. Create a different theme, setting, characters, props and sequence. Do not recreate the reference shot-for-shot or use copyrighted characters, logos or existing music. User brief: "+String(request||"").slice(0,220)+". Visual direction: "+base;
 return videoStylePrompt(original).replace(/\s+/g," ").slice(0,1150);
}
const videoEffortNow=()=>effortChoice.value||"auto";
const videoCostNow=()=>Math.ceil((videoPriceMap[videoEffortNow()]||20)*videoRequestedDuration(prompt.value)/5);
let selectedThreadIds=new Set(),selectAllHistory=false,threadRows=[];
let localVisualOnly=true;
let threadId=null,busy=false,lastAnswer="",credits=0,lastImage="",preferencesLoaded=false,videoEnabled=false,voiceEnabled=false,musicEnabled=false,viewVersion=0,openingThread=false;
let membership={active:false,tier:null},catalog={models:[],efforts:[],costs:[]},moderation={warnings:0,blocked:false,disabledUntil:0},profileModeration={strikeCount:0,maxStrikes:6,muted:false,banned:false,blocked:false,mutedUntil:0};
let walletLoading=false,walletRefreshPending=false;
const COST={chat:1,image:5};
const LAST_THREAD_STORAGE="aryanzz:ai:last-thread:v1";
const rememberedThread=()=>{
 try{const id=localStorage.getItem(LAST_THREAD_STORAGE)||"";return /^[a-f0-9-]{36}$/i.test(id)?id:null;}catch{return null;}
};
const rememberThread=id=>{
 try{if(id)localStorage.setItem(LAST_THREAD_STORAGE,id);else localStorage.removeItem(LAST_THREAD_STORAGE);}catch{}
};
// Follow new content only while the reader is at the live edge.
let followReply=true,programmaticTop=null,lastTouchY=null;
messages.style.overflowAnchor="none";
const nearLiveEdge=()=>messages.scrollHeight-messages.clientHeight-messages.scrollTop<=56;
function followLiveEdge(force=false){
 if(force)followReply=true;
 if(!followReply)return;
 const top=Math.max(0,messages.scrollHeight-messages.clientHeight);
 if(Math.abs(messages.scrollTop-top)>1){programmaticTop=top;messages.scrollTop=top;programmaticTop=messages.scrollTop;}
}
messages.addEventListener("scroll",()=>{
 if(programmaticTop!==null&&Math.abs(messages.scrollTop-programmaticTop)<=2){programmaticTop=null;return;}
 programmaticTop=null;followReply=nearLiveEdge();
},{passive:true});
messages.addEventListener("wheel",e=>{if(e.deltaY<0){followReply=false;programmaticTop=null;}},{passive:true});
messages.addEventListener("touchstart",e=>{lastTouchY=e.touches[0]?.clientY??null;},{passive:true});
messages.addEventListener("touchmove",e=>{const y=e.touches[0]?.clientY;if(y!=null&&lastTouchY!=null&&y-lastTouchY>4){followReply=false;programmaticTop=null;}lastTouchY=y??null;},{passive:true});
messages.addEventListener("touchend",()=>{lastTouchY=null;},{passive:true});
const asText=v=>String(v??"");
function note(message,bad=false){status.textContent=message;status.dataset.error=bad?"true":"false";}
async function api(path,options={}){
 const res=await fetch("/api/ai/"+path,{credentials:"same-origin",cache:"no-store",...options,
  ...(options.body?{headers:{"content-type":"application/json",...options.headers}}:{})});
 const data=await res.json().catch(()=>({}));
 if(!res.ok||data.ok===false){
  const error=new Error(data.error||"Layanan AI tidak tersedia.");
  error.code=data.code||"AI_REQUEST_FAILED";
  error.status=res.status;
  error.category=data.category||"";
  error.diagnosticCode=typeof data.diagnosticCode==="string"?data.diagnosticCode:"";
  error.creditsRefunded=data.creditsRefunded===true;
  error.refundPending=data.refundPending===true;
  throw error;
 }
 return data;
}
const post=(path,data)=>api(path,{method:"POST",body:JSON.stringify(data)});
const chatStageLabels=Object.freeze({perceive:"Konteks siap",plan:"Strategi pemrosesan dipilih",generate:"Menyusun jawaban…",verify:"Memeriksa kelengkapan jawaban…",finalize:"Jawaban tersimpan · menyiapkan tampilan…"});
async function postLiveChat(data,onDelta,onRecover,onStatus){
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),120000);
 try{
 const res=await fetch("/api/ai/chat",{signal:controller.signal,method:"POST",credentials:"same-origin",cache:"no-store",headers:{"content-type":"application/json","accept":"application/x-ndjson, application/json"},body:JSON.stringify(data)});
 const fail=data=>{const error=new Error(data.error||"Layanan AI tidak tersedia.");Object.assign(error,{code:data.code||"AI_REQUEST_FAILED",category:data.category||"",creditsRefunded:data.creditsRefunded===true,refundPending:data.refundPending===true});throw error;};
 if(!res.ok||!res.headers.get("content-type")?.includes("application/x-ndjson")){
  const data=await res.json().catch(()=>({}));if(!res.ok||data.ok===false)fail(data);return data;
 }
 const reader=res.body.getReader(),decoder=new TextDecoder();
 let buffer="",final=null,artifact=null;
 const consume=line=>{
  if(!line.trim())return;
  const event=JSON.parse(line);
  if(event.type==="delta"&&typeof event.text==="string")onDelta(event.text);
  else if(event.type==="status"&&Object.hasOwn(chatStageLabels,event.stage))onStatus?.(chatStageLabels[event.stage]);
  else if(event.type==="artifact"&&["document","code","text"].includes(event.data?.kind))artifact=event.data;
  else if(event.type==="recovering")onRecover?.();
  else if(event.type==="done")final=event.data;
  else if(event.type==="error")fail(event.data||{});
 };
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   buffer+=decoder.decode(value,{stream:true});
   let split;while((split=buffer.indexOf("\n"))>=0){consume(buffer.slice(0,split));buffer=buffer.slice(split+1);}
   if(final?.ok)break;
  }
  buffer+=decoder.decode();if(buffer.trim()&&!final?.ok)consume(buffer);
  if(!final?.ok)throw Error("Aliran jawaban terputus. Periksa riwayat dan saldo sebelum mencoba lagi.");
  return artifact?{...final,artifact}:final;
 }finally{void reader.cancel().catch(()=>{});reader.releaseLock();}
 }catch(error){if(controller.signal.aborted)throw Object.assign(Error("Koneksi chat melewati 120 detik. Periksa riwayat dan saldo sebelum mengirim ulang."),{code:"AI_CLIENT_TIMEOUT"});throw error;}finally{clearTimeout(timer);}
}

function updateCredits(value){
 if(Number.isFinite(Number(value))){credits=Number(value);$("aryAiProfileBalance").textContent=credits;}
 $("aryAiBalance").textContent=String(credits);
 $("aryAiCreditLabel").textContent="Credits";
}
function resetLabel(){
 return membership.active?"Saldo "+credits+" Credits. Shiro ARYANZZ siap digunakan.":
  "Tanpa membership aktif, Chat Shiro tetap bisa dipakai selama saldo Credits mencukupi. Saldo saat ini "+credits+" Credits.";
}
function buildChoices(){
 const models=Array.isArray(catalog.models)&&catalog.models.length?catalog.models:[{
  id:"shiro",name:"Shiro ARYANZZ",minPeriod:"free",minTier:null,unlocked:false,creditOnly:true,
  description:"Chat Shiro memakai Credits tanpa membership aktif."
 }];
 const previous=modelChoice.value||"shiro";
 modelChoice.replaceChildren();
 for(const model of models){
  const option=document.createElement("option");option.value=model.id;
  option.textContent=model.name+(model.unlocked?"":" 🔒 "+(({weekly:"Mingguan",monthly:"Bulanan",yearly:"Tahunan"})[model.minPeriod]||"Membership"));
  option.disabled=!model.unlocked;
  option.dataset.description=String(model.description||"");
  option.dataset.period=String(model.minPeriod||"weekly");
  option.dataset.tier=String(model.minTier||"starter");
  modelChoice.append(option);
 }
 const preferred=membership.active?(catalog.access?.featuredModelId||models.find(p=>p.unlocked)?.id||"shiro"):"shiro";
 const chosen=preferencesLoaded&&models.some(p=>p.id===previous&&p.unlocked)?previous:
  models.some(p=>p.id===preferred&&p.unlocked)?preferred:
  models.find(p=>p.unlocked)?.id||"shiro";
 modelChoice.value=chosen;
 updateCredits(credits);
 const video=mode.value==="video";
 const prevEffort=effortChoice.value;
 effortChoice.replaceChildren();
 const model=models.find(p=>p.id===modelChoice.value);
 for(const effort of catalog.efforts||[]){
  const option=document.createElement("option");option.value=effort.id;
  const allowed=effort.unlocked!==false;
  option.disabled=!allowed;
  const strength=Number(effort.levelPercent);
  option.textContent=effort.label+(Number.isFinite(strength)&&strength>0?" · "+strength+"%":"")+(allowed?"":" 🔒 Membership");
  option.dataset.detail=String(effort.detail||effort.guide?.use||"");
  effortChoice.append(option);
 }
 const oldOption=[...effortChoice.options].find(o=>o.value===prevEffort&&!o.disabled);
 effortChoice.value=oldOption?.value||[...effortChoice.options].find(o=>!o.disabled)?.value||"auto";
 if(videoControls)videoControls.hidden=!video;
 const imageOpt=mode.querySelector('option[value="image"]');
 if(imageOpt){imageOpt.disabled=false;imageOpt.textContent="🎨 Buat gambar · gunakan Credits";}
 const availableMediaModes=[
  ["video",videoEnabled&&!localVisualOnly,"🎬 Buat video AI","Dari prompt · Credits"],
  ["voice",voiceEnabled,"🎙️ Voice-over MP3","Dari naskah · Credits"],
  ["music",musicEnabled,"🎹 Musik original MP3","Dari deskripsi · Credits"]
 ];
 for(const [kind,ready,label,description] of availableMediaModes){
  const option=mode.querySelector('option[value="'+kind+'"]');
  if(option){option.disabled=!ready;option.textContent=ready?label:label+" · belum aktif";}
 }
 if(availableMediaModes.some(([kind,ready])=>mode.value===kind&&!ready))mode.value="chat";

 // Chat Shiro is credit-only; image, video, voice and music retain their own access rules.
 renderModelPicker();
 updateCost();
}
async function wallet(force=false){
 // Keep the wallet and Shiro moderation state fresh whenever AI Studio opens.
 // If initialization is already reading D1, queue one forced refresh after it.
 if(walletLoading){if(force)walletRefreshPending=true;return;}
 if(!force&&window.ARYANZZAiWalletReady===true)return;
 walletLoading=true;
 // Invalidate old premium UI privileges while account/session is refreshed.
 window.ARYANZZAiWalletReady=false;
 try{
  // Read-only account reconciliation: the MembershipStore, never the browser,
  // verifies invoices and grants the reward idempotently in Cloudflare D1.
  // Never let a slow optional reconciliation block the authoritative AI wallet.
  const membershipOptions={credentials:"same-origin",cache:"no-store"};
  if(typeof AbortSignal!=="undefined"&&typeof AbortSignal.timeout==="function")membershipOptions.signal=AbortSignal.timeout(3500);
  await fetch("/api/membership/me",membershipOptions).catch(()=>{});
  const data=await api("wallet");
  membership=data.membership||membership;catalog=data.catalog||catalog;moderation=data.moderation||moderation;
  profileModeration=data.profileModeration||profileModeration;
  updateCredits(data.balance);
  refreshProviderOptions();
  $("aryAiSend").disabled=busy||!!moderation.blocked||!!profileModeration.blocked;
  const warningPanel=$("aryAiModerationStatus");
  if(warningPanel)warningPanel.textContent=profileModeration.banned?
   "Shiro diblokir permanen setelah 6 pelanggaran profil. Obrolan Dunia tetap tersedia.":profileModeration.muted?
   "Shiro sedang mute hingga "+new Date(profileModeration.mutedUntil).toLocaleString("id-ID")+". Kamu tetap bisa memakai Obrolan Dunia.":
   "Peringatan profil Shiro: "+Number(profileModeration.strikeCount||0)+"/6. Profil berisi pornografi, ketelanjangan, atau konten seksual eksplisit ditolak. Peringatan chat umum: "+Number(moderation.warnings||0)+"/5.";buildChoices();
  // The verified wallet and entitlements are ready now. Do not keep video
  // effort buttons locked while the OPTIONAL preferences fetch is pending.
  window.ARYANZZAiWalletReady=true;
  window.dispatchEvent(new CustomEvent("aryanzz:ai-wallet-updated",{detail:{membershipActive:!!membership.active}}));
  await restoreAiSettings();
  const visionQuota=data.qaVision;
  const visionQuotaNote=membership.testOnly&&visionQuota?
   " · Analisis foto: "+Number(visionQuota.remaining||0)+"/"+Number(visionQuota.max||0)+" permintaan tersisa hari ini (batas terpisah dari kredit).":"";
  $("aryAiMemberStatus").textContent=membership.testOnly?
   "Starter (Uji Coba · akses MAX) · Total "+credits+" Credits ("+Number(data.trialCredits||0)+" uji sementara + "+Number(data.realCredits||0)+" saldo biasa). Kredit uji otomatis hilang pada "+new Date(Number(membership.expiresAt)-1).toLocaleString("id-ID",{timeZone:"Asia/Jakarta",dateStyle:"long",timeStyle:"short"})+"."+visionQuotaNote:membership.active?
   "Membership "+membership.tier.toUpperCase()+" aktif. Saldo "+credits+" kredit dari pembelian terverifikasi bisa digabung.":
   resetLabel();
 }catch(error){
  // Wallet was already verified; a later preferences error must not revoke
  // the wallet UI. Only errors before verification leave it in locked mode.
  if(window.ARYANZZAiWalletReady!==true)window.ARYANZZAiWalletReady=false;
  note(error.message,true);
 }finally{
  walletLoading=false;
  if(walletRefreshPending){walletRefreshPending=false;void wallet(true);}
 }
}
async function restoreAiSettings(){
 if(preferencesLoaded)return;
 try{
  const settings=await api("settings");
  const canUse=(catalog.models||[]).some(m=>m.id===settings.model&&m.unlocked);
  if(canUse)modelChoice.value=settings.model;
  if(settings.effort&&Array.from(effortChoice.options).some(o=>o.value===settings.effort&&!o.disabled))
   effortChoice.value=settings.effort;
  providers=settings.providers||providers;
  accountProviders=Array.isArray(settings.allowedProviders)?settings.allowedProviders:accountProviders;
  ownerGatewayAccess=!!settings.gatewayOwner;
  ownerExternalImages=!!settings.externalImageAvailable;
  refreshProviderOptions();
  if(settings.provider&&providerChoice.querySelector('option[value="'+settings.provider+'"]')?.disabled===false)
   providerChoice.value=settings.provider;
  preferencesLoaded=true;renderModelPicker();updateCost();
 }catch(error){note("Pilihan model belum tersinkron: "+error.message,true);}
}
async function saveAiSettings(){
 try{
  if(mode.value==="video"&&!membership.active)return;
  const saved=await post("settings",{model:modelChoice.value,effort:effortChoice.value,provider:"auto"});
  if(!saved.ok)return;
  note("Model dan penalaran tersimpan.");
 }catch(error){note(error.message,true);void wallet(true);}
}
function priceForChoice(){
 const match=(catalog.costs||[]).find(x=>x.model===modelChoice.value&&x.effort===effortChoice.value);
 return (mode.value==="image"?match?.image:match?.chat)??(mode.value==="image"?COST.image:COST.chat);
}
function nativeMediaMime(source){
 if(!source?.file||source.file.size>6*1024*1024||!providers.gemini)return "";
 const supplied=String(source.file.type||"").toLowerCase();
 const mimeByExtension={mp4:"video/mp4",m4v:"video/mp4",webm:source.kind==="audio"?"audio/webm":"video/webm",mov:"video/quicktime",mp3:"audio/mpeg",wav:"audio/wav",m4a:"audio/mp4",aac:"audio/aac",ogg:"audio/ogg",flac:"audio/flac"};
 const ext=source.file.name.split(".").at(-1).toLowerCase();
 const mime=supplied==="audio/x-wav"?"audio/wav":supplied==="audio/x-m4a"?"audio/mp4":supplied==="audio/mp3"?"audio/mpeg":supplied||mimeByExtension[ext]||"";
 return /^(?:video\/(?:mp4|webm|quicktime)|audio\/(?:mpeg|wav|mp4|aac|ogg|flac|webm))$/.test(mime)?mime:"";
}
function mediaBase64(file){
 return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]||"");reader.onerror=()=>reject(Error("Berkas media tidak dapat dibaca."));reader.readAsDataURL(file);});
}
// Resize references locally for FLUX.2's input limit. Do not persist the
// original attachment on the server or change the user's text prompt.
async function prepareImageReference(source){
 const image=new Image();
 await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error("Foto referensi tidak dapat dibaca."));image.src=source;});
 if(!image.naturalWidth||!image.naturalHeight)throw Error("Ukuran foto referensi tidak valid.");
 const scale=Math.min(1,512/Math.max(image.naturalWidth,image.naturalHeight));
 const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
 const ctx=canvas.getContext("2d");if(!ctx)throw Error("Pemrosesan foto tidak tersedia.");
 ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
 return canvas.toDataURL("image/jpeg",0.9);
}
function renderTierGuide(){
 const current=$("aryAiTierCurrent"),comparison=$("aryAiTierCompare"),upgrade=$("aryAiTierUpgrade");
 if(!current||!comparison||!upgrade)return;
 const model=(catalog.models||[]).find(p=>p.id===modelChoice.value);
 const rows=(catalog.guides||[]).filter(g=>g.model===modelChoice.value);
 const selected=rows.find(g=>g.effort===effortChoice.value);
 if(!selected||!model){current.textContent="Memuat batas kemampuan…";comparison.replaceChildren();upgrade.hidden=true;return;}
 const label=id=>{const e=(catalog.efforts||[]).find(item=>item.id===id);return e?e.label+(e.levelPercent?" · "+e.levelPercent+"%":""):id;};
 current.textContent=label(selected.effort)+(selected.allowed?"":" · Terkunci")+(selected.chatCredits===null?"":" · "+selected.chatCredits+" Credits");
 comparison.replaceChildren();
 for(const item of rows){
  const entry=document.createElement("section"),title=document.createElement("strong"),body=document.createElement("p"),limits=document.createElement("small");
  title.textContent=label(item.effort)+(item.allowed?" · Dapat dipilih":" · Terkunci");
  body.textContent=item.limit;
  limits.textContent="Anggaran "+item.outputBudget+" token · kode "+item.codeBudget+" · sumber "+item.researchPages+" halaman"+(item.chatCredits===null?"":" · tarif chat dasar "+item.chatCredits+" kredit");
  entry.append(title,body,limits);comparison.append(entry);
 }
 const foot=document.createElement("p");foot.textContent="Persentase menunjukkan intensitas kerja, bukan jaminan akurasi. Tarif media dan izin alat terpisah.";comparison.append(foot);
 upgrade.hidden=!(catalog.models||[]).some(p=>!p.unlocked);
 upgrade.textContent=membership.active?"Bandingkan paket lebih tinggi":"Lihat paket membership";
}
function avatarAction(text){
 const t=String(text||"").trim();
 const command=/^(?:(?:tolong|coba|mohon)\s+)?(?:buat(?:kan)?|bikin(?:kan)?|pasang|upgrade|ganti|perbarui|tingkatkan|perjelas|tajamkan|enhance|jadikan|terapkan)\s+(?:(?:foto\s+profil|avatar|logo)\s+(?:shiro|aryanzz)|(?:shiro|aryanzz)\s+(?:foto\s+profil|avatar|logo))\b/i.test(t);
 const negated=/\b(?:jangan|tidak|belum|tanpa)\s+(?:(?:langsung|usah|perlu)\s+)?(?:pasang|dipasang|terapkan|diterapkan|jadikan|ganti|diganti)/i.test(t);
 return {target:command,upgrade:command&&/\b(?:upgrade|perbarui|tingkatkan|perjelas|tajamkan|enhance)\b/i.test(t),apply:command&&!negated&&/^(?:(?:tolong|coba|mohon)\s+)?(?:pasang|jadikan|terapkan|ganti|upgrade|perbarui)\b/i.test(t)};
}
function updateCost(){
 // Calculate from the current composer text, not an undefined global variable.
 // The prompt may be incomplete while typing; validation belongs to send().
 const text=prompt.value.trim();
 const localMedia=window.ARYANZZLocalMedia?.current?.();
 const photoAttachment=window.ARYANZZComposerAttachment?.current?.();
 const vision=photoAttachment?.kind==="images";
 const file=!!window.ARYANZZFileWorkspace?.current?.();
 const motionIntent=!localMedia&&!photoAttachment&&!file&&window.ARYANZZShiroMotionBridge?.localPromptIntent?.(text);
 if(motionIntent){
  $("aryAiCost").textContent=motionIntent.supported?"0 Credits · animasi lokal":"Animasi lokal · periksa detail";
  $("aryAiSend").title=motionIntent.supported?"Buat animasi di perangkat":"Periksa permintaan animasi";
  return;
 }
 const enhanceLocal=vision&&window.ARYANZZPhotoEnhance?.intent?.(text)===true;
 const formulaPoster=!localMedia&&!photoAttachment&&window.ARYANZZFormulaPoster?.intent(text)===true;
 const automatic=!formulaPoster&&!localMedia&&!photoAttachment?window.ARYANZZChatMediaIntent?.detect(text):null;
 if(automatic?.kind==="sfx"){$("aryAiCost").textContent="0 Credits · SFX lokal";$("aryAiSend").title="Buat SFX WAV di perangkat";return;}
 if(automatic?.kind==="vfx"){$("aryAiCost").textContent="0 Credits · VFX lokal";$("aryAiSend").title="Buat klip efek visual di perangkat";return;}
 const documentIntent=window.ARYANZZAutoArtifacts?.intent?.(text);
 const {target:shiroAvatarIntent,upgrade:upgradeShiroAvatar}=!vision&&!file&&!localMedia?avatarAction(text):{};
 const videoReferenceIntent=localMedia?.kind==="video"&&isVideoReferenceRequest(text);
 const selectedMode=shiroAvatarIntent?"image":videoReferenceIntent?"video":formulaPoster||localMedia||photoAttachment||documentIntent?"chat":automatic?.kind||"chat";
 const referenceEdit=upgradeShiroAvatar||!enhanceLocal&&!localMedia&&!window.ARYANZZFileWorkspace?.current?.()&&window.ARYANZZChatMediaIntent?.referenceEdit?.(text,{attached:photoAttachment?.kind==="images",previous:!!lastImage})===true;
 const image=referenceEdit||selectedMode==="image",video=!referenceEdit&&selectedMode==="video",voice=!referenceEdit&&selectedMode==="voice",music=!referenceEdit&&selectedMode==="music";
 const voiceScript=voice?(automatic?.voiceText||""):"";
 const listed=(catalog.costs||[]).find(x=>x.model===modelChoice.value&&x.effort===effortChoice.value);
 const externalReady=ownerGatewayAccess||membership.active;
 const anyExternal=accountProviders.some(p=>["openai","anthropic","gemini","groq","openrouter"].includes(p));
 const autoMayUseExternal=externalReady&&anyExternal;
 const effortRank=["low","medium","high","extreme","hard-extreme","ultra-extreme","astra-max"].indexOf(effortChoice.value);
 const premiumPricing=(catalog.models||[]).findIndex(p=>p.id===modelChoice.value)>=(catalog.models||[]).findIndex(p=>p.id==="hxultra49");
 const deeper=premiumPricing&&effortRank>=2&&accountProviders.filter(p=>["groq","gemini","openrouter","openai","anthropic"].includes(p)).length>=2;
 const chatCost=premiumPricing?(deeper?24:autoMayUseExternal?12:(listed?.chat??COST.chat)):
  (listed?.chat??COST.chat);
 const exactMath=!image&&!video&&!voice&&!music&&
  !window.ARYANZZComposerAttachment?.current()?.kind&&
  !window.ARYANZZFileWorkspace?.current?.()&&(window.ARYANZZRichText?.isElementaryEquation?.(text)===true||!!window.ARYANZZRichText?.solveVerifiedArithmetic?.(text));
 const nativeMime=nativeMediaMime(localMedia);
 const cost=localMedia?(localMedia.kind==="video"?(videoReferenceIntent?15+videoCostNow():15):nativeMime?5:0):
  referenceEdit?(listed?.image??COST.image):photoAttachment?.kind==="images"?(enhanceLocal?0:5*photoAttachment.photos.length):
  video?videoCostNow():music?60:voice?(voiceScript?Math.max(8,Math.ceil(voiceScript.length/200)*8):24):
  image?(listed?.image??COST.image):exactMath?1:chatCost;
 const videoUnavailable=video&&(localVisualOnly||!videoEnabled);
 const freeVideoUnavailable=video&&!localMedia&&!photoAttachment&&freeMediaIntent(text);
 const voiceUnavailable=voice&&!voiceEnabled,musicUnavailable=music&&!musicEnabled;
 const freeSound=(music||voice)&&!localMedia&&!photoAttachment&&freeMediaIntent(text);
 const displayedCost=cost;
 if(video&&!membership.active){
  $("aryAiCost").textContent="Video AI generatif · perlu membership aktif";
  $("aryAiSend").title="Periksa akses video AI";
  return;
 }
 $("aryAiCost").textContent=videoUnavailable?"Generator video belum aktif":freeVideoUnavailable?"Mode video tanpa kredit belum tersedia":freeSound?"Mode audio tanpa kredit belum tersedia":musicUnavailable?"Generator musik belum aktif":voiceUnavailable?"Generator voice-over belum aktif":formulaPoster?"Gambar rumus PNG · "+displayedCost+" Credits":localMedia?(nativeMime?(localMedia.kind==="video"?"15 Credits · analisis video + audio Gemini":"5 Credits · analisis audio Gemini"):(localMedia.kind==="video"?"±15 Credits / 3 frame":"0 Credits · pratinjau audio")):enhanceLocal?"0 Credits · foto lokal":displayedCost+" Credits / "+(video?"video":music?"musik original":voice?"voice over":image?"gambar":"pesan");
 $("aryAiSend").title=videoUnavailable||freeVideoUnavailable||freeSound||musicUnavailable||voiceUnavailable?"Layanan media tidak tersedia":"Proses ("+displayedCost+" Credits)";
 const modelLabel=modelChoice.selectedOptions[0]?.textContent?.replace(/^ARYANZZ\s*/,"").replace(/\s*🔒.*$/,"")||"Shiro ARYANZZ";
 const effortLabel=effortChoice.selectedOptions[0]?.textContent||"Rendah";
 $("aryAiAdvancedSummary").textContent=modelLabel+" · "+effortLabel+" ⌄";
 renderTierGuide();
}
function toggleHistory(open){root.classList.toggle("ai-history-open",!!open);}
function setBusy(value){
 busy=value;root.classList.toggle("ai-generating",!!value);const lockNavigation=value&&mode.value!=="chat";
 $("aryAiSend").disabled=value||!!moderation.blocked||!!profileModeration.blocked;$("aryAiNew").disabled=lockNavigation;
 $("aryAiNewTop").disabled=lockNavigation;$("aryAiDelete").disabled=value;
 updateThreadSelection();
 mode.disabled=value;prompt.disabled=false;
 modelChoice.disabled=value;effortChoice.disabled=value;
 $("aryAiSend").textContent=value?"…":"➤";
 $("aryAiSend").setAttribute("aria-label",value?"AI sedang memproses. Riwayat tetap dapat dibuka.":"Kirim pesan");
}
function showEmpty(){
 messages.replaceChildren();
 const wrap=document.createElement("div");wrap.className="ary-ai-empty";
 const mark=document.createElement("div");mark.className="ary-ai-mark";mark.textContent="✦";mark.style.margin="0 auto";
 const heading=document.createElement("strong");heading.textContent="Ada yang bisa kubantu?";
 const body=document.createElement("p");body.textContent="Ngobrol, kembangkan ide, buat gambar, atau lanjutkan pembahasan sebelumnya.";
 const ideas=document.createElement("div");ideas.className="ary-ai-starters";
 for(const text of ["Bantu aku belajar","Buatkan ide kreatif","Jelaskan dengan mudah"]){
  const b=document.createElement("button");b.type="button";b.textContent=text;b.addEventListener("click",()=>{prompt.value=text;prompt.focus();});
  ideas.append(b);
 }
 wrap.append(mark,heading,body,ideas);messages.append(wrap);
}
function appendPublicLinks(target,value){
 const text=String(value||""),links=/https?:\/\/[^\s<>"'\x60]+/gi;
 let last=0;
 for(const match of text.matchAll(links)){
  if(match.index>last)target.append(document.createTextNode(text.slice(last,match.index)));
  const raw=match[0].replace(/[),.;!?]+$/,"");
  let parsed=null;try{parsed=new URL(raw)}catch{}
  if(parsed&&["https:","http:"].includes(parsed.protocol)&&!parsed.username&&!parsed.password){
   const anchor=document.createElement("a");anchor.href=parsed.href;anchor.target="_blank";
   anchor.rel="noopener noreferrer";anchor.textContent=raw;target.append(anchor);
  }else target.append(document.createTextNode(raw));
  const rest=match[0].slice(raw.length);
  if(rest)target.append(document.createTextNode(rest));
  last=match.index+match[0].length;
 }
 if(last<text.length)target.append(document.createTextNode(text.slice(last)));
}
function officialMediaPlayer(value){
 let url;try{url=new URL(String(value||""));}catch{return null;}
 const host=url.hostname.toLowerCase();
 let embed=null,label=null;
 if(host==="youtu.be"||host==="youtube.com"||host==="www.youtube.com"||host==="m.youtube.com"){
  const playlistId=url.searchParams.get("list")||"";
  if((url.pathname==="/playlist"||!url.searchParams.has("v"))&&/^[A-Za-z0-9_-]{10,80}$/.test(playlistId)){
   embed="https://www.youtube-nocookie.com/embed/videoseries?list="+encodeURIComponent(playlistId);
   label="YouTube · playlist resmi";
  }else{
  const id=host==="youtu.be"?url.pathname.split("/")[1]:
   url.pathname.startsWith("/shorts/")||url.pathname.startsWith("/live/")?url.pathname.split("/")[2]:
   url.searchParams.get("v");
  if(!/^[A-Za-z0-9_-]{11}$/.test(String(id||"")))return null;
  embed="https://www.youtube-nocookie.com/embed/"+id;label="YouTube · pemutar resmi";
  }
 }else if(host==="open.spotify.com"){
  const match=url.pathname.match(/\/(track|album|playlist)\/([a-zA-Z0-9]{22})(?:\/|$)/);
  if(!match)return null;embed="https://open.spotify.com/embed/"+match[1]+"/"+match[2];label="Spotify · pemutar resmi";
 }else if(["soundcloud.com","www.soundcloud.com","m.soundcloud.com"].includes(host)){
  if(url.pathname.split("/").filter(Boolean).length<2)return null;
  embed="https://w.soundcloud.com/player/?url="+encodeURIComponent(url.href)+"&auto_play=false";label="SoundCloud · pemutar resmi";
 }else if(["vimeo.com","www.vimeo.com","player.vimeo.com"].includes(host)){
  const id=url.pathname.match(/\/(?:video\/)?(\d+)(?:\/|$)/)?.[1];
  if(!id)return null;embed="https://player.vimeo.com/video/"+id;label="Vimeo · pemutar resmi";
 }else if(["dailymotion.com","www.dailymotion.com","dai.ly"].includes(host)){
  const id=(host==="dai.ly"?url.pathname.slice(1):url.pathname.match(/\/video\/([a-zA-Z0-9]+)/)?.[1])||"";
  if(!/^[A-Za-z0-9]{4,20}$/.test(id))return null;
  embed="https://www.dailymotion.com/embed/video/"+id;label="Dailymotion · pemutar resmi";
 }else if(["tiktok.com","www.tiktok.com","m.tiktok.com"].includes(host)){
  const id=url.pathname.match(/\/video\/(\d{12,24})(?:\/|$)/)?.[1];
  if(!id)return null;embed="https://www.tiktok.com/embed/v2/"+id;label="TikTok · pemutar publik";
 }else return null;
 const card=document.createElement("div");card.className="ary-ai-official-media";
 const title=document.createElement("small");title.textContent=label+" · Tersedia jika unggahan publik mendukung pemutaran sematan";
 const iframe=document.createElement("iframe");iframe.src=embed;iframe.loading="lazy";iframe.referrerPolicy="strict-origin-when-cross-origin";
 iframe.allow="autoplay; encrypted-media; picture-in-picture";iframe.title=label;
 iframe.setAttribute("allowfullscreen","");
 const anchor=document.createElement("a");anchor.href=url.href;anchor.target="_blank";
 anchor.rel="noopener noreferrer";anchor.textContent="Buka sumber resmi";
 card.append(title,iframe,anchor);
 if(["youtu.be","youtube.com","www.youtube.com","m.youtube.com","tiktok.com","www.tiktok.com",
  "vimeo.com","www.vimeo.com","dailymotion.com","www.dailymotion.com"].includes(host)){
  const download=document.createElement("button");download.type="button";
  download.textContent="↓ Periksa MP4 di Downloader";
  download.title="Hanya bila sumber publik menyediakan stream yang dapat diunduh; hasil tidak dijamin.";
  download.addEventListener("click",()=>{
   const input=document.getElementById("url"),check=document.getElementById("analyze");
   if(!input||!check){note("Alat unduhan belum siap.",true);return;}
   window.aryanzzShowPanel?.("home");
   input.value=url.href;input.dispatchEvent(new Event("input",{bubbles:true}));
   check.click();
  });
  card.append(download);
 }
 return card;
}
function firstOfficialMediaFromText(text){
 for(const link of String(text||"").match(/https?:\/\/[^\s<>"']+/ig)||[]){
  const card=officialMediaPlayer(link.replace(/[),.;!?]+$/,""));
  if(card)return card;
 }return null;
}
async function copyChatText(value){
 const valueToCopy=asText(value);
 try{
  if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(valueToCopy);
  else{
   const field=document.createElement("textarea");field.className="ary-copy-allowed";
   field.value=valueToCopy;field.style.position="fixed";field.style.opacity="0";
   root.append(field);field.focus();field.select();
   const copied=document.execCommand("copy");field.remove();
   if(!copied)throw Error("COPY_UNAVAILABLE");
  }
  note("Teks berhasil disalin.");
 }catch{note("Gagal menyalin. Tekan lama teks, pilih lalu Salin.",true);}
}
async function removeChatMessage(card){
 const id=card.dataset.messageId,owner=card.dataset.threadId;
 if(!id||!owner){note("Pesan yang sedang dikirim belum dapat dihapus. Selesaikan proses terlebih dahulu.",true);return;}
 if(!confirm("Hapus pesan ini dari riwayat percakapan?"))return;
 try{
  await post("delete-message",{threadId:owner,messageId:id});
  card.remove();
  const last=[...messages.querySelectorAll(".ary-ai-message.is-assistant")].at(-1);
  lastAnswer=last?asText(last._rawText):"";
  if(!messages.querySelector(".ary-ai-message"))showEmpty();
  note("Pesan terhapus dari riwayat akun.");
 }catch(error){note(error.message,true);}
}
function tidyProse(value){
 return asText(value)
  .replace(/\*\*([^*\n]+)\*\*/g,"$1")
  .replace(/(^|\n)#{1,5}\s+/g,"$1")
  .replace(/([^\s])\*{4,}([^\s])/g,"$1 $2")
  .replace(/\*{4,}/g," ")
  .replace(/\n{4,}/g,"\n\n\n");
}
function appendRichProse(target,value){
 if(window.ARYANZZRichText?.render)
  window.ARYANZZRichText.render(target,value,appendPublicLinks);
 else appendPublicLinks(target,tidyProse(value));
}
function thinkingIndicator(){
 const wrap=document.createElement("article");wrap.className="ary-ai-message is-assistant ary-ai-thinking";
 const label=document.createElement("small");label.textContent="✦ Shiro ARYANZZ";
 const bubble=document.createElement("div");bubble.className="ary-ai-bubble";bubble.setAttribute("role","status");
 const phrase=document.createElement("span");phrase.textContent="Sedang menjawab";
 const dots=document.createElement("span");dots.className="ary-ai-thinking-dots";dots.setAttribute("aria-hidden","true");
 for(let i=0;i<3;i++)dots.append(document.createElement("i"));
 const timerText=document.createElement("small");timerText.className="ary-ai-thinking-clock";timerText.textContent="0 dtk";
 const stageText=document.createElement("small");stageText.className="ary-ai-thinking-stage";stageText.textContent="Menyiapkan konteks…";
 const stageProgress=document.createElement("progress");stageProgress.className="ary-ai-thinking-progress";
 stageProgress.max=5;stageProgress.value=0;stageProgress.setAttribute("aria-label","Tahapan pemrosesan Shiro ARYANZZ");
 const stageCount=document.createElement("small");stageCount.className="ary-ai-thinking-count";stageCount.textContent="Menunggu tahap pertama";
 bubble.append(phrase,dots,timerText,stageText,stageProgress,stageCount);
 wrap.append(label,bubble);messages.append(wrap);followLiveEdge();
 const started=Date.now();
 const ticker=setInterval(()=>{if(wrap.isConnected)timerText.textContent=Math.floor((Date.now()-started)/1000)+" dtk";},1000);
 const stop=()=>{clearInterval(ticker);wrap.remove();};
 stop.stage=label=>{
  stageText.textContent=String(label||"Memproses…");
  const index=Object.values(chatStageLabels).indexOf(String(label||""));
  if(index<0)return;
  stageProgress.value=index+1;
  stageCount.textContent="Tahap "+(index+1)+" dari 5";
  followLiveEdge();
 };
 return stop;
}
// This shows real elapsed time, never fabricated private reasoning traces.
// Finished answer text is revealed smoothly, without delaying file outputs.
function revealReply(card){
 if(!card?.isConnected)return;
 if(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches){followLiveEdge();return;}
 const bubble=card.querySelector(".ary-ai-bubble");if(!bubble)return;
 const walker=document.createTreeWalker(bubble,NodeFilter.SHOW_TEXT),nodes=[];let node;
 while((node=walker.nextNode())){
  if(node.parentElement?.closest(".ary-ai-codeblock,.ary-ai-official-media,button,a,pre,code"))continue;
  if(node.textContent?.length)nodes.push({node,original:node.textContent});
 }
 const total=nodes.reduce((n,item)=>n+item.original.length,0);
 if(!total){followLiveEdge();return;}
 for(const item of nodes)item.node.textContent="";
 bubble.setAttribute("aria-busy","true");
 const duration=Math.min(14000,Math.max(650,total*5)),started=performance.now();
 let previous=-1;
 const frame=now=>{
  if(!card.isConnected){bubble.removeAttribute("aria-busy");return;}
  const shown=Math.min(total,Math.floor(total*(now-started)/duration));
  if(shown!==previous){
   let remaining=shown;
   for(const item of nodes){const count=Math.min(remaining,item.original.length);
    item.node.textContent=item.original.slice(0,count);remaining-=count;}
   previous=shown;followLiveEdge();
  }
  if(shown<total)requestAnimationFrame(frame);
  else bubble.removeAttribute("aria-busy");
 };
 followLiveEdge();requestAnimationFrame(frame);
}
const MEDIA_MARKER="ARYANZZ_MEDIA_V1:";
function parseSavedMedia(content){
 if(!String(content||"").startsWith(MEDIA_MARKER))return null;
 try{
  const value=JSON.parse(content.slice(MEDIA_MARKER.length));
  if(!["image","video","voice","music"].includes(value.kind))return null;
  const url=String(value.url||"");
  if(url){const parsed=new URL(url);if(parsed.protocol!=="https:")return null;}
  return {kind:value.kind,url,prompt:String(value.prompt||"").slice(0,1800),permanent:false};
 }catch{return null;}
}
function renderSavedMedia(bubble,media){
 bubble.replaceChildren();
 const name=document.createElement("p");
 name.textContent=({image:"Gambar AI",video:"Video MP4",voice:"Voice over MP3",music:"Musik original MP3"})[media.kind]+" · "+media.prompt;
 bubble.append(name);
 if(media.url){
  const player=document.createElement(media.kind==="video"?"video":"audio");
  player.src=media.url;player.controls=true;player.preload="metadata";
  player.style.maxWidth="100%";if(media.kind==="video")player.playsInline=true;
  const link=document.createElement("a");link.href=media.url;link.target="_blank";link.rel="noopener noreferrer";
  link.className="ary-ai-download-link";link.download="aryanzz-"+media.kind+"."+(media.kind==="video"?"mp4":"mp3");link.textContent="↓ Unduh "+(media.kind==="video"?"MP4":"MP3");
  bubble.append(player,link);
 }else{
  const description=document.createElement("small");
  description.textContent="Riwayat pembuatan tersimpan, tetapi gambar penuh tidak diarsipkan. Simpan gambar ke HP saat dihasilkan.";
  bubble.append(description);
 }
 const notice=document.createElement("small");notice.textContent="Tautan penyedia bisa kedaluwarsa. Simpan file ke perangkat agar tidak hilang.";
 bubble.append(notice);
}
function renderAssistantReply(body,content,{live=false}={}){
 const parts=window.ARYANZZRichText?.splitReply?.(content);
 if(!parts){appendRichProse(body,content);return;}
 for(const part of parts){
  if(part.kind==="prose"){appendRichProse(body,part.text);continue;}
  const section=document.createElement("div");section.className="ary-ai-codeblock";
  const header=document.createElement("div");header.className="ary-ai-codeblock-header";
  const lang=document.createElement("small");lang.textContent=part.language||"kode";
  header.append(lang);
  if(!part.complete){const state=document.createElement("small");state.textContent=live?"Sedang menulis kode…":"Kode belum lengkap";header.append(state);}
  else if(!live){
   const copy=document.createElement("button");copy.type="button";copy.textContent="Salin kode";
   copy.addEventListener("click",()=>void copyChatText(part.text));header.append(copy);
  }
  const pre=document.createElement("pre"),code=document.createElement("code");code.textContent=part.text;
  pre.append(code);section.append(header,pre);body.append(section);
 }
}
function addMessage(role,text,messageId="",ownerThreadId=threadId,animate=false,literal=false){
 const content=asText(text),media=role==="assistant"&&!literal?parseSavedMedia(content):null;
 const textToCopy=media?media.prompt+(media.url?"\n"+media.url:""):content;
 const wrap=document.createElement("article");
 wrap.className="ary-ai-message "+(role==="user"?"is-user":"is-assistant");
 wrap._rawText=textToCopy;
 if(messageId)wrap.dataset.messageId=messageId;
 if(ownerThreadId)wrap.dataset.threadId=ownerThreadId;
 const name=document.createElement("small");name.textContent=role==="user"?"Kamu":"✦ Shiro ARYANZZ";
 const body=document.createElement("div");body.className="ary-ai-bubble";
 if(literal)body.textContent=content;
 else if(media)renderSavedMedia(body,media);
 else if(role==="user")appendPublicLinks(body,content);
 else renderAssistantReply(body,content);
 wrap.append(name,body);
 if(content){
  const actions=document.createElement("div");actions.className="ary-ai-message-actions";
  const action=(label,handler)=>{
   const b=document.createElement("button");b.type="button";b.textContent=label;
   b.addEventListener("click",handler);actions.append(b);return b;
  };
  action("Salin",()=>void copyChatText(textToCopy));
  if(role==="assistant"&&!media&&!literal){
   const exportButton=action("Simpan file",()=>{
    if(wrap.querySelector(".ary-ai-message-export")){wrap.querySelector(".ary-ai-message-export").remove();exportButton.setAttribute("aria-expanded","false");return;}
    const panel=document.createElement("div");panel.className="ary-ai-message-export ary-ai-generated-file";
    const select=document.createElement("select");select.setAttribute("aria-label","Format ekspor pesan");
    for(const [value,label] of [["docx","Word (.docx)"],["pdf","PDF teks"],["xlsx","Excel (.xlsx)"],["pptx","PowerPoint (.pptx)"],["csv","CSV"],["md","Markdown"],["txt","Teks"]]){
     const option=document.createElement("option");option.value=value;option.textContent=label;select.append(option);
    }
    const save=document.createElement("button");save.type="button";save.textContent="Unduh";
    const status=document.createElement("small");status.setAttribute("role","status");
    save.onclick=()=>{
     try{
      const kind=select.value,blob=window.ARYANZZAutoArtifacts?.create?.(content,kind);
      if(!(blob instanceof Blob)||!blob.size)throw Error("File belum berhasil dibuat.");
      const objectUrl=URL.createObjectURL(blob),link=document.createElement("a");
      link.href=objectUrl;link.download="shiro-pesan-"+(messageId||Date.now())+"."+kind;
      document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);
      status.textContent="Berkas dibuat dari pesan ini. Periksa isinya.";
     }catch(error){status.textContent=String(error?.message||error);}
    };
    panel.append(select,save,status);wrap.append(panel);exportButton.setAttribute("aria-expanded","true");select.focus();
   });
   exportButton.setAttribute("aria-expanded","false");
  }

  if(role==="user")action("Edit & kirim ulang",()=>{
   prompt.value=content;prompt.focus();note("Teks disalin ke kolom ketik; pesan lama tetap tersimpan.");
  });
  const artifact=role==="assistant"&&!media&&!literal?codeArtifactFrom(content):null;
  if(artifact){
   action("✎ Edit file",()=>window.ARYANZZFileWorkspace?.applyAnswer(content));
   if(artifact.ext==="html")action("▶ Preview",()=>previewCode(content));
   if(artifact.ext==="py")action("Jalankan Python",()=>{try{if(!window.ShiroPythonConsole)throw Error("Modul Python belum dimuat.");window.ShiroPythonConsole.open(wrap,artifact.code);}catch(error){note(String(error?.message||error),true);}});
   action("↓ Kode",()=>downloadCode(content));
   action("⇢ Code to APK",()=>toCodeToApk(content));
  }
  const deleteButton=action("Hapus",()=>void removeChatMessage(wrap));
  deleteButton.disabled=!messageId;deleteButton.title=messageId?"Hapus pesan ini":"Aktif setelah pesan tersimpan";
  wrap.setMessageId=(id,thread)=>{wrap.dataset.messageId=id;wrap.dataset.threadId=thread;deleteButton.disabled=false;};
  wrap.append(actions);
 }
  // Do not turn links in an assistant answer into unsolicited media embeds.
 messages.append(wrap);if(!animate)followLiveEdge();
 return wrap;
}
function addVerifiedDataSummary(card,data,csvExport){
 if(!data?.ok||!Array.isArray(data.columns))return;
 const details=document.createElement("details");details.className="ary-ai-generated-file";
 const summary=document.createElement("summary");
 summary.textContent="Statistik terhitung · "+data.rowCount+" baris × "+data.columnCount+" kolom";
 details.append(summary);
 const table=document.createElement("table");
 const header=document.createElement("tr");
 const fields=[["Kolom","name"],["Isi","nonempty"],["Kosong","missing"],["Unik","unique"],["Jumlah","sum"],["Rata-rata","mean"],["Median","median"],["Min","min"],["Max","max"],["SD sampel","sampleStdDev"]];
 for(const [label] of fields){const th=document.createElement("th");th.textContent=label;header.append(th);}
 const head=document.createElement("thead");head.append(header);table.append(head);
 const body=document.createElement("tbody");
 for(const col of data.columns.slice(0,24)){const row=document.createElement("tr");for(const [,key] of fields){const td=document.createElement("td");td.textContent=String(col[key]??"—");row.append(td);}body.append(row);}
 table.append(body);
 const wrap=document.createElement("div");wrap.style.overflowX="auto";wrap.append(table);details.append(wrap);
 const numeric=data.columns.filter(col=>col.type==="numeric"&&Number.isFinite(col.mean)&&Number.isFinite(col.min)&&Number.isFinite(col.max));
 if(numeric.length){
  const label=document.createElement("label");label.textContent="Grafik statistik kolom";
  const select=document.createElement("select");select.setAttribute("aria-label","Pilih kolom statistik");
  numeric.forEach((col,i)=>{const option=document.createElement("option");option.value=String(i);option.textContent=col.name;select.append(option);});
  label.append(select);details.append(label);
  const chart=document.createElement("div");chart.className="ary-ai-stat-chart";chart.setAttribute("role","img");details.append(chart);
  const draw=()=>{
   const col=numeric[Number(select.value)]||numeric[0];
   const points=[["Minimum",col.min],["Median",col.median],["Rata-rata",col.mean],["Maksimum",col.max]].filter(([,v])=>Number.isFinite(v));
   const lo=Math.min(0,...points.map(x=>x[1])),hi=Math.max(0,...points.map(x=>x[1])),span=hi-lo||1,zero=(0-lo)/span*100;
   chart.replaceChildren();chart.setAttribute("aria-label",col.name+": "+points.map(([k,v])=>k+" "+v).join(", "));
   for(const [name,value] of points){
    const row=document.createElement("div");row.className="ary-ai-stat-row";
    const text=document.createElement("span");text.textContent=name+": "+value;
    const track=document.createElement("div");track.className="ary-ai-stat-track";
    const bar=document.createElement("div");bar.className="ary-ai-stat-bar";bar.style.left=Math.min(zero,(value-lo)/span*100)+"%";bar.style.width=Math.abs(value/span*100)+"%";
    track.append(bar);row.append(text,track);chart.append(row);
   }
  };
  select.addEventListener("change",draw);draw();
 }

 if(typeof csvExport==="string"&&csvExport.length&&csvExport.length<=50000){
  const download=document.createElement("button");download.type="button";download.className="ary-ai-agent-history";
  download.textContent="Unduh hasil statistik (.csv)";
  download.addEventListener("click",()=>{
   const url=URL.createObjectURL(new Blob(["\uFEFF",csvExport],{type:"text/csv;charset=utf-8"}));
   const link=document.createElement("a");link.href=url;link.download="shiro-statistik.csv";
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  });
  details.append(download);
 }
 const note=document.createElement("small");note.textContent="Angka dihitung oleh kode dari CSV yang dikirim, bukan tebakan model. Kolom campuran dianggap teks.";details.append(note);
 (card.querySelector(".ary-ai-bubble")||card).append(details);
}
function addAgentStatus(card,agent){
 if(!agent||!Array.isArray(agent.steps)||!agent.steps.length)return;
 const labels={
  sources_and_page_read:"Sumber ditemukan dan halaman dibaca",
  page_read:"Halaman publik dibaca",
  page_read_failed:"Halaman publik gagal dibaca",
  github_repository_read:"Repository GitHub publik berhasil diperiksa",
  github_repository_unavailable:"Repository GitHub tidak dapat dibaca",
  sources_found:"Sumber publik ditemukan",
  page_read_search_unavailable:"Halaman terbaca; pencarian tidak tersedia",
  unavailable:"Pencarian publik tidak tersedia",
  no_sources:"Tidak ada sumber publik ditemukan",
  csv_analyzed:"CSV dianalisis",
  csv_and_research:"CSV dianalisis dan riset publik dijalankan",
  csv_and_repository:"CSV dianalisis dan repository GitHub diperiksa",
  csv_invalid:"Format CSV perlu diperiksa"
 };
 const details=document.createElement("details");details.className="ary-ai-agent-status";
 const summary=document.createElement("summary");
 const completed=Math.max(0,Number(agent.completedSteps)||0),total=Math.max(0,Number(agent.totalSteps)||agent.steps.length);
 summary.textContent="Jejak kerja Shiro Agent · "+completed+"/"+total+" langkah · "+
  (labels[agent.outcome]|| (agent.status==="completed"?"Selesai":"Belum selesai"));
 const list=document.createElement("ol");
 const toolLabels={"web.research":"Mencari sumber publik dan membaca halaman yang relevan","data.inspect_csv":"Menghitung statistik deskriptif dari lampiran CSV","github.inspect_public_repository":"Memeriksa metadata dan file repository GitHub publik"};
 for(const step of agent.steps.slice(0,8)){
  const item=document.createElement("li");
  item.textContent=(toolLabels[step.tool]||"Menjalankan alat terdaftar")+
   (step.status==="completed"?" · selesai":step.status==="failed"?" · gagal":" · belum dijalankan");
  list.append(item);
 }
 details.append(summary,list);
 if(typeof agent.id==="string"&&/^agent-[a-f0-9-]{36}$/i.test(agent.id)){
  const inspect=document.createElement("button");inspect.type="button";
  inspect.className="ary-ai-agent-history";inspect.textContent="Periksa catatan tugas tersimpan";
  inspect.addEventListener("click",async()=>{
   if(inspect.disabled)return;
   inspect.disabled=true;inspect.textContent="Memuat catatan tugas…";
   try{
    const stored=await api("agent/task?id="+encodeURIComponent(agent.id));
    const audit=document.createElement("div");audit.className="ary-ai-agent-audit";
    const state=document.createElement("small");
    state.textContent="Status tersimpan: "+String(stored.task?.status||"—")+
     (stored.task?.outcome?" · "+String(stored.task.outcome):"");
    audit.append(state);
    const history=document.createElement("ol");
    for(const step of Array.isArray(stored.steps)?stored.steps.slice(0,8):[]){
     const item=document.createElement("li");
     item.textContent=String(step.tool||"Alat")+
      " · "+String(step.status||"—")+
      " · risiko "+String(step.risk||"—");
     history.append(item);
    }
    if(history.children.length)audit.append(history);
    details.append(audit);inspect.remove();
   }catch(error){
    inspect.disabled=false;inspect.textContent="Coba periksa catatan lagi";
    note("Catatan tugas tidak dapat dimuat: "+String(error?.message||error),true);
   }
  });
  details.append(inspect);
 }
 (card.querySelector(".ary-ai-bubble")||card).append(details);
}
function addResearchStatus(card,research){
 if(!research)return;
 const status=document.createElement("small");status.className="ary-ai-research-status";
 status.textContent="Riset publik · "+research.completed+"/"+research.requested+" pencarian selesai · "+research.found+" hasil · "+research.read+"/"+research.attempted+" halaman berhasil dibaca. Hasil pencarian bukan verifikasi semua klaim.";
 (card.querySelector(".ary-ai-bubble")||card).append(status);
}
function addSources(card,sources){
 if(!Array.isArray(sources)||!sources.length)return;
 const row=document.createElement("div");row.className="ary-ai-sources";
 for(const [i,s] of sources.entries()){
  let url;try{url=new URL(s.url);if(!["https:","http:"].includes(url.protocol))continue;}catch{continue;}
  const a=document.createElement("a");a.href=url.href;a.target="_blank";a.rel="noopener noreferrer";
  a.textContent=(i+1)+". "+asText(s.title).slice(0,35);row.append(a);
 }
 if(row.children.length)card.append(row);
  // Sources are clickable links, never automatic media players.
}
function addToolSuggestions(card,suggestions){
 if(!Array.isArray(suggestions)||!suggestions.length)return;
 const row=document.createElement("div");row.className="ary-ai-tool-recommendations";
 const title=document.createElement("small");title.textContent="Alat ARYANZZ yang sesuai";
 row.append(title);
 for(const suggestion of suggestions.slice(0,3)){
  const candidate=document.getElementById(String(suggestion.panel||""));
  if(!candidate||!candidate.classList.contains("panel"))continue;
  const btn=document.createElement("button");btn.type="button";
  btn.textContent="Buka "+String(suggestion.name||"Alat").slice(0,45);
  btn.title=String(suggestion.description||"");
  btn.addEventListener("click",()=>window.aryanzzShowPanel?.(suggestion.panel));
  row.append(btn);
 }
 if(row.querySelector("button"))card.append(row);
}
function appendShiroAvatarApplyButton(bubble,src,autoApply=false){
 const source=String(src||"");
 if(!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(source))return;
 const button=document.createElement("button");
 button.type="button";button.className="ary-ai-avatar-apply";
 button.textContent="Jadikan foto profil Shiro";
 button.addEventListener("click",async()=>{
  if(button.disabled)return;
  button.disabled=true;button.textContent="Memproses foto…";
  try{
   const response=await fetch(source);
   if(!response.ok)throw new Error("Gambar AI tidak dapat dibaca.");
   const blob=await response.blob();
   if(!["image/jpeg","image/png","image/webp"].includes(blob.type))throw new Error("Format gambar AI tidak didukung.");
   const extension=blob.type==="image/png"?"png":blob.type==="image/webp"?"webp":"jpg";
   const file=new File([blob],"shiro-ai-avatar."+extension,{type:blob.type});
   const encoded=await encodeShiroAvatar(file);
   await post("profile/avatar-check",{image:encoded});
   localStorage.setItem(SHIRO_AVATAR_STORAGE_KEY,encoded);
   applyShiroAvatar(encoded);
   button.textContent="Foto profil Shiro diperbarui";
   note("Foto AI diterapkan sebagai avatar Shiro. Foto diperkecil dan disimpan hanya di perangkat ini.");
  }catch(error){
   button.disabled=false;button.textContent="Jadikan foto profil Shiro";
   note(error.message||"Foto AI tidak dapat diterapkan.",true);void wallet(true);
  }
 });
 bubble.append(button);
 if(autoApply)queueMicrotask(()=>button.click());
}
function addImage(src,text,autoApplyAvatar=false){
 const card=addMessage("assistant","");
 const bubble=card.querySelector(".ary-ai-bubble");bubble.replaceChildren();
 const img=document.createElement("img");img.src=src;img.alt="Gambar AI: "+text.slice(0,120);
 const cap=document.createElement("p");cap.textContent=text;
 const a=document.createElement("a");a.href=src;a.download="aryanzz-ai-"+Date.now()+(src.startsWith("data:image/png")?".png":src.startsWith("data:image/webp")?".webp":".jpg");
 a.className="ary-ai-download-link";a.textContent="↓ Simpan gambar";
 bubble.append(img,cap,a);appendShiroAvatarApplyButton(bubble,src,autoApplyAvatar);followLiveEdge();
}
function codeArtifactFrom(answer){
 const raw=String(answer||"").trim();
 if(!raw)return null;
 const parsed=window.ARYANZZParseApkSource?.parse?.(raw);
 if(parsed&&!parsed.errors.length&&parsed.source){
  const ext=parsed.language==="java"?"java":parsed.language==="python"?"py":"html";
  return {code:parsed.source,source:raw,ext,language:parsed.language,
   mime:ext==="html"?"text/html":"text/plain"};
 }
 return null;
}
function codeArtifact(){return codeArtifactFrom(lastAnswer);}
function downloadCode(answer=lastAnswer){
 const artifact=codeArtifactFrom(answer);
 if(!artifact){note("Belum ada kode valid. Minta AI menulis blok HTML, CSS, JavaScript, Python, atau Java yang lengkap.",true);return;}
 const uri=URL.createObjectURL(new Blob([artifact.code],{type:artifact.mime+";charset=utf-8"}));
 const link=document.createElement("a");link.href=uri;link.download="aryanzz-code-"+Date.now()+"."+artifact.ext;
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(uri),30000);
 note("Kode "+artifact.ext.toUpperCase()+" lengkap siap diunduh.");
}
function previewCode(answer=lastAnswer){
 const artifact=codeArtifactFrom(answer);
 if(!artifact||artifact.ext!=="html"){note("Preview hanya untuk HTML/CSS/JavaScript. Kode Java dan Python perlu runtime APK.",true);return;}
 const dialog=$("aryAiCodePreview"),frame=$("aryAiPreviewFrame")||document.createElement("iframe");
 frame.id="aryAiPreviewFrame";
 frame.title="Preview kode HTML sandbox";
 frame.referrerPolicy="no-referrer";
 // Move above the SPA layout so a game uses the whole available screen.
 if(dialog.parentElement!==document.body)document.body.append(dialog);
 frame.setAttribute("sandbox","allow-scripts allow-pointer-lock allow-modals allow-forms");
 frame.setAttribute("allow","autoplay; gamepad; fullscreen");
 frame.srcdoc=window.ARYANZZPreviewRuntime?.prepare?.(artifact.code)||artifact.code;
 if(!frame.isConnected)dialog.querySelector("header").after(frame);
 dialog.hidden=false;
 document.documentElement.classList.add("ary-ai-preview-open");
 note("Preview HTML/game interaktif aktif. Gunakan Tutup untuk kembali ke chat.");
}
function closeCodePreview(){
 $("aryAiCodePreview").hidden=true;$("aryAiPreviewFrame")?.remove();
 document.documentElement.classList.remove("ary-ai-preview-open");
}
function toCodeToApk(answer=lastAnswer){
 const artifact=codeArtifactFrom(answer),editor=window.ARYANZZCodeToAPK;
 if(!artifact){note("Kode belum dikenali. Minta AI menggunakan blok kode yang lengkap.",true);return;}
 if(!editor?.importSource){note("Editor Code to APK belum siap. Muat ulang website.",true);return;}
 if(!editor.importSource(artifact.code))return;
 closeCodePreview();
 const opened=window.aryanzzShowPanel?.("codeToApk");
 if(opened!=="codeToApk"){note("Kode diimpor, tetapi panel Code to APK belum terbuka.",true);return;}
}
function initTools(){
 const list=$("aryAiToolsList");list.replaceChildren();
 const config=window.ARYANZZ_TOOL_CONFIG||[];
 const override=id=>config.find(x=>x.id===id)||{};
 const defaults=window.ARYANZZ_AI_TOOLS||[];
 const tools=[...defaults.map((item,i)=>({...item,...override(item.id),_index:i})),
   ...config.filter(x=>x.id.startsWith("custom-")).map((item,i)=>({...item,_index:defaults.length+i}))];
 tools.sort((a,b)=>(a.order??a._index)-(b.order??b._index));
 for(const item of tools.filter(x=>!x.hidden)){
  const b=document.createElement("button");b.type="button";
  const name=document.createElement("strong");name.textContent=item.icon+" "+item.name;
  const description=document.createElement("small");description.textContent=item.description;
  b.append(name,description);
  b.addEventListener("click",()=>{
   if(item.open&&["/download-video","/download-mp3"].includes(item.open)){
    toggleTools(false);window.location.assign(item.open);return;
   }
   if(item.mode==="video"&&(!videoEnabled||!hasCredits())){
    toggleTools(false);note(videoEnabled?"Saldo Credits video tidak cukup.":"Render MP4 belum diaktifkan. Gunakan storyboard video.",true);return;
   }
   if(item.mode==="music"&&(!musicEnabled||credits<60)){
    toggleTools(false);note(musicEnabled?"Musik original membutuhkan 60 Credits.":"Google Lyria 3 belum diaktifkan di Cloudflare.",true);return;
   }
   if(item.mode==="voice"&&(!voiceEnabled||!hasCredits())){
    toggleTools(false);note(voiceEnabled?"Voice over MP3 memerlukan Credits yang cukup.":"Voice over MP3 belum diaktifkan oleh pemilik melalui provider Cloudflare.",true);return;
   }
   // Native image actions use the same credits and rate limits as the chat composer.
   mode.value="chat";mode.dispatchEvent(new Event("change"));
   prompt.value=item.prompt||"";prompt.focus();
   $("aryAiPlugins").hidden=true;$("aryAiToolsToggle").setAttribute("aria-expanded","false");
   $("aryAiAdvanced").open=false;
  });
  list.append(b);
 }
 syncWebsiteTools();
}
window.addEventListener("aryanzz:tools-updated",initTools);
function syncWebsiteTools(){
 const list=$("aryAiToolsList");
 const overrides=window.ARYANZZ_TOOL_CONFIG||[];
 const siteConfig=panel=>overrides.find(t=>t.id==="site-"+String(panel).toLowerCase())||{};
 // All tools can be inserted dynamically after initial page load.
 // Refresh when the user opens this panel, without creating duplicate cards.
 for(const card of list.querySelectorAll(".ary-ai-site-tool,.ary-ai-unified-tools-heading"))card.remove();
 const seen=new Set();
 const websiteTools=[...document.querySelectorAll("#allTools .tool[data-panel]")]
  .filter(el=>{
   const panel=String(el.dataset.panel||"");
   if(!panel||panel==="aiStudio"||seen.has(panel))return false;
   seen.add(panel);return true;
  }).sort((a,b)=>(siteConfig(a.dataset.panel).order??1000)-(siteConfig(b.dataset.panel).order??1000));
 if(!websiteTools.length)return;
 const heading=document.createElement("div");heading.className="ary-ai-unified-tools-heading";
 heading.textContent="Semua alat website ("+websiteTools.length+" menu) · dibuka sesuai membership";
 list.append(heading);
 for(const original of websiteTools){
  const panel=original.dataset.panel;
  const config=siteConfig(panel);
  if(config.hidden)continue;
  const item=document.createElement("button");item.type="button";item.className="ary-ai-site-tool";
  const strong=document.createElement("strong");
  strong.textContent=(config.icon??original.querySelector(".ico")?.textContent?.trim()??"✦")+" "+(config.name??original.querySelector("b")?.textContent??"Alat");
  const desc=document.createElement("small");desc.textContent=config.description??original.querySelector("small")?.textContent??"Buka alat ARYANZZ";
  item.append(strong,desc);
  item.addEventListener("click",()=>{
   toggleTools(false);
   // Resolve the current tool element; original tiles may have been rebuilt.
   const current=[...document.querySelectorAll("#allTools .tool[data-panel]")]
    .find(el=>el.dataset.panel===panel);
   if(current)current.click();
   else window.aryanzzShowPanel?.(panel);
  });
  list.append(item);
 }
}
function toggleTools(open){
 if(open)syncWebsiteTools();
 $("aryAiPlugins").hidden=!open;$("aryAiToolsToggle").setAttribute("aria-expanded",String(!!open));
 if(open)$("aryAiAdvanced").open=false;
}
function addVideo(src,text){
 const card=addMessage("assistant",""),bubble=card.querySelector(".ary-ai-bubble");bubble.replaceChildren();
 const media=document.createElement("video");media.src=src;media.controls=true;media.preload="metadata";media.playsInline=true;media.style.maxWidth="100%";
 const a=document.createElement("a");a.href=src;a.target="_blank";a.rel="noopener noreferrer";a.className="ary-ai-download-link";a.textContent="↓ Unduh MP4";a.download="aryanzz-video.mp4";
 const p=document.createElement("p");p.textContent=text;bubble.append(media,p,a);followLiveEdge();
}
function addVoice(src,text){
 const card=addMessage("assistant",""),bubble=card.querySelector(".ary-ai-bubble");bubble.replaceChildren();
 const player=document.createElement("audio");player.controls=true;player.preload="none";player.src=src;player.style.width="100%";
 const description=document.createElement("p");description.textContent="Voice over MP3 ("+text.length+" karakter, bahasa Indonesia).";
 const a=document.createElement("a");a.href=src;a.target="_blank";a.rel="noopener noreferrer";a.download="aryanzz-audio.mp3";a.textContent="↓ Unduh MP3";a.className="ary-ai-download-link";
 bubble.append(player,description,a);followLiveEdge();
}
function showMediaOutput(data,kind,description,src,pending,requestedView,autoApplyAvatar=false){
 const history=data.history;
 if(requestedView!==viewVersion){note(history?.saved?"Media selesai dan tersimpan di riwayat percakapan.":"Media selesai tetapi kamu berpindah percakapan. Unduh media sebelum tautan kedaluwarsa.");return;}
 if(!history?.saved){
  if(kind==="image")addImage(src,description,autoApplyAvatar);
  else if(kind==="video")addVideo(src,description);
  else addVoice(src,description);
  note("Media berhasil dibuat, namun riwayat belum tersimpan. Segera simpan file ke perangkat.",true);
  return;
 }
 threadId=history.threadId;rememberThread(threadId);
 pending.setMessageId?.(history.userMessageId,history.threadId);
 const card=addMessage("assistant",history.message.content,history.message.id,history.threadId);
 if(kind==="image"){
  const bubble=card.querySelector(".ary-ai-bubble");
  const img=document.createElement("img");img.src=src;img.alt="Gambar AI "+description.slice(0,90);
  const a=document.createElement("a");a.href=src;a.download="aryanzz-ai-"+Date.now()+(src.startsWith("data:image/png")?".png":src.startsWith("data:image/webp")?".webp":".jpg");
  a.className="ary-ai-download-link";a.textContent="↓ Simpan gambar di HP sekarang";
  bubble.prepend(img,a);appendShiroAvatarApplyButton(bubble,src,autoApplyAvatar);
  img.addEventListener("load",()=>{if(!data.requestedDimensions)return;const {width,height}=data.requestedDimensions;const label=document.createElement("small");label.textContent="Ukuran hasil: "+img.naturalWidth+" × "+img.naturalHeight+" px"+(Math.abs(img.naturalWidth/img.naturalHeight-width/height)>.025?" · Rasio hasil berbeda dari permintaan.":"");bubble.append(label);},{once:true});
 }

 const engine=""; // Provider/model implementation names are not public chat UI.
 if(kind==="voice"&&data.script){
  const details=document.createElement("details");details.className="ary-ai-voice-script";
  const summary=document.createElement("summary");summary.textContent="Lihat naskah voice-over";
  const content=document.createElement("p");content.textContent=data.script;
  details.append(summary,content);card.querySelector(".ary-ai-bubble")?.append(details);
 }
 note("Hasil "+kind+" berhasil dibuat"+engine+
  (data.usingFallback?" · Mesin cadangan digunakan karena mesin pertama gagal.":"")+
  ". Simpan file sebelum tautan kedaluwarsa.");
 void listThreads();
}
async function listThreads(){
 const data=await api("threads");threadList.replaceChildren();
 threadRows=Array.isArray(data.threads)?data.threads:[];
 const visibleIds=new Set(threadRows.map(x=>x.id));
 selectedThreadIds=new Set([...selectedThreadIds].filter(id=>visibleIds.has(id)));
 for(const row of threadRows){
  const wrap=document.createElement("div");wrap.className="ary-ai-thread-choice";
  const checkbox=document.createElement("input");
  checkbox.type="checkbox";checkbox.className="ary-ai-thread-select";
  checkbox.checked=selectAllHistory||selectedThreadIds.has(row.id);
  checkbox.setAttribute("aria-label","Pilih percakapan "+asText(row.title).slice(0,60));
  checkbox.addEventListener("change",()=>{
   if(checkbox.checked)selectedThreadIds.add(row.id);
   else{selectedThreadIds.delete(row.id);selectAllHistory=false;}
   updateThreadSelection();
  });
  const button=document.createElement("button");button.type="button";button.title=row.title;
  button.textContent=asText(row.title).slice(0,75);
  button.classList.toggle("active",threadId===row.id);
  button.addEventListener("click",()=>openThread(row.id));
  wrap.append(checkbox,button);threadList.append(wrap);
 }
 if(!threadRows.length){
  const x=document.createElement("span");x.className="ary-ai-thread-empty";
  x.textContent="Belum ada riwayat percakapan.";threadList.append(x);
 }
 updateThreadSelection();
}
function updateThreadSelection(){
 const visible=threadList.querySelectorAll(".ary-ai-thread-select");
 const checked=[...visible].filter(el=>el.checked).length;
 const select=$("aryAiSelectAll");
 if(select){select.textContent=selectAllHistory?"✓ Semua dipilih":"✓ Pilih semua";select.disabled=!threadRows.length||busy;}
 const button=$("aryAiDeleteSelected");
 if(button){button.disabled=busy||!checked;button.textContent="Hapus terpilih ("+checked+")";}
}
async function deleteSelectedThreads(){
 if(busy)return;
 const ids=selectAllHistory?[]:[...selectedThreadIds];
 if(!selectAllHistory&&!ids.length){note("Centang percakapan atau tekan Pilih semua.");return;}
 const count=selectAllHistory?"seluruh riwayat akun ini, termasuk yang belum terlihat di daftar":ids.length+" percakapan yang dipilih";
 if(!confirm("Hapus permanen "+count+"? Tindakan ini tidak bisa dibatalkan."))return;
 const button=$("aryAiDeleteSelected");if(button)button.disabled=true;
 try{
  const result=await post("delete-bulk",{all:selectAllHistory,ids,confirm:"HAPUS CHAT"});
  selectedThreadIds.clear();selectAllHistory=false;
  if(result.deletedCount&&(!threadId||ids.includes(threadId)||!ids.length)){
   viewVersion++;window.ARYANZZShiroMotionBridge?.resetDraft();threadId=null;lastAnswer="";lastImage="";showEmpty();
  }
  await listThreads();
  note(result.deletedCount+" percakapan berhasil dihapus dari akun ini.");
 }catch(error){note(error.message,true);}
 finally{updateThreadSelection();}
}

// Task records predate message-level associations. Show them as thread-level
// history instead of guessing which assistant message produced each task.
function addPublicJobPanel(id,requestedView){
 const panel=document.createElement("details");panel.className="ary-ai-agent-status";
 const title=document.createElement("summary");title.textContent="Tugas repository berkelanjutan";
 const desc=document.createElement("small");desc.textContent="Maksimal 3 tautan GitHub publik. Hasil cuplikan disimpan per akun. Jalankan langkah secara manual; belum ada scheduler otomatis.";
 const input=document.createElement("textarea");input.rows=3;input.placeholder="https://github.com/pemilik/repository";input.setAttribute("aria-label","Tautan repository publik, satu per baris");input.style.width="100%";
 const create=document.createElement("button");create.type="button";create.className="ary-ai-agent-history";create.textContent="Buat tugas";
 const refresh=document.createElement("button");refresh.type="button";refresh.className="ary-ai-agent-history";refresh.textContent="Muat tugas tersimpan";
 const body=document.createElement("div"),status=document.createElement("small");status.setAttribute("role","status");
 panel.append(title,desc,input,create,refresh,status,body);
 const current=()=>requestedView===viewVersion&&threadId===id&&panel.isConnected;
 let working=false;
 async function operation(action){
  if(working||!current())return;
  working=true;create.disabled=refresh.disabled=true;status.textContent="Memproses…";
  try{
   if(action)await post("agent/public-jobs",action);
   const response=await api("agent/public-jobs?threadId="+encodeURIComponent(id));
   if(!current())return;
   body.replaceChildren();
   for(const job of Array.isArray(response.jobs)?response.jobs:[]){
    if(job.threadId!==id)continue;
    const item=document.createElement("details");item.className="ary-ai-agent-status";
    const heading=document.createElement("summary");heading.textContent=job.state+" · "+job.nextStep+"/"+job.targets.length+" langkah";item.append(heading);
    const targets=document.createElement("p");targets.textContent=job.targets.join("\n");targets.style.whiteSpace="pre-wrap";targets.style.overflowWrap="anywhere";item.append(targets);
    if(["queued","running"].includes(job.state)){
     const next=document.createElement("button");next.type="button";next.textContent="Jalankan / lanjutkan";next.className="ary-ai-agent-history";next.onclick=()=>operation({action:"tick",id:job.id});
     const cancel=document.createElement("button");cancel.type="button";cancel.textContent="Batalkan";cancel.className="ary-ai-agent-history";cancel.onclick=()=>operation({action:"cancel",id:job.id});item.append(next,cancel);
    }
    if(job.lastError){const error=document.createElement("small");error.textContent="Status baca: "+job.lastError;item.append(error);}
    if(job.results?.length){
     const report=document.createElement("button");report.type="button";report.className="ary-ai-agent-history";report.textContent="Unduh laporan sumber (.json)";
     report.onclick=()=>{const objectUrl=URL.createObjectURL(new Blob([JSON.stringify(job.results,null,2)],{type:"application/json"}));const link=document.createElement("a");link.href=objectUrl;link.download="shiro-laporan-repository.json";document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);};item.append(report);
     for(const result of job.results){const evidence=document.createElement("pre");evidence.textContent=result.url+"\n"+result.excerpt+(result.truncated?"\n[Cuplikan dibatasi]":"");evidence.style.whiteSpace="pre-wrap";evidence.style.overflowWrap="anywhere";item.append(evidence);}
    }
    body.append(item);
   }
   status.textContent=response.jobs?.length?"Tugas tersimpan.":"Belum ada tugas.";
   if(action?.action==="create")input.value="";
  }catch(error){if(current())status.textContent="Gagal: "+String(error.message||"Coba lagi");}
  finally{working=false;create.disabled=refresh.disabled=false;}
 }
 refresh.onclick=()=>operation(null);
 create.onclick=()=>operation({action:"create",threadId:id,urls:input.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)});
 panel.addEventListener("toggle",()=>{if(panel.open&&!body.children.length&&!working)operation(null);});
 messages.append(panel);
}
function addThreadAgentHistory(id,requestedView){
 const panel=document.createElement("details");panel.className="ary-ai-agent-status ary-ai-thread-agent-history";
 const summary=document.createElement("summary");summary.textContent="Riwayat pekerjaan Shiro Agent";
 const body=document.createElement("div");body.className="ary-ai-agent-audit";
 const load=document.createElement("button");load.type="button";load.className="ary-ai-agent-history";
 load.textContent="Tampilkan catatan tugas";
 body.append(load);panel.append(summary,body);
 const current=()=>requestedView===viewVersion&&threadId===id&&panel.isConnected;
 load.addEventListener("click",async()=>{
  if(load.disabled||!current())return;
  load.disabled=true;load.textContent="Memuat catatan…";
  try{
   const result=await api("agent/tasks?threadId="+encodeURIComponent(id));
   if(!current())return;
   const tasks=Array.isArray(result.tasks)?result.tasks.slice(0,50):[];
   body.replaceChildren();
   const label=document.createElement("small");
   label.textContent=tasks.length?tasks.length+" tugas terakhir dalam percakapan ini.":"Belum ada tugas agent tersimpan.";
   body.append(label);
   for(const task of tasks){
    if(task.threadId!==id||typeof task.id!=="string"||!/^agent-[a-f0-9-]{36}$/i.test(task.id))continue;
    const item=document.createElement("details");item.className="ary-ai-agent-status";
    const title=document.createElement("summary");
    const date=new Date(Number(task.updatedAt));
    const timestamp=Number.isFinite(date.getTime())?date.toLocaleString("id-ID"):"";
    title.textContent=String(task.goal||"Tugas agent")+" · "+String(task.status||"—")+(timestamp?" · "+timestamp:"");
    item.append(title);body.append(item);
    const view=document.createElement("button");view.type="button";view.className="ary-ai-agent-history";
    view.textContent="Lihat langkah";item.append(view);
    view.addEventListener("click",async()=>{
     if(view.disabled||!current())return;
     view.disabled=true;view.textContent="Memuat langkah…";
     try{
      const stored=await api("agent/task?id="+encodeURIComponent(task.id));
      if(!current()||!item.isConnected)return;
      if(stored.task?.threadId!==id)throw Error("Catatan tugas tidak sesuai percakapan.");
      const steps=Array.isArray(stored.steps)?stored.steps:[];
      const host=document.createElement("div");
      addAgentStatus(host,{id:null,status:stored.task.status,outcome:stored.task.outcome,
       totalSteps:steps.length,completedSteps:steps.filter(step=>step.status==="completed").length,steps});
      if(!steps.length)host.textContent="Tidak ada langkah tersimpan.";
      item.append(host);view.remove();
     }catch(error){
      if(!current())return;
      view.disabled=false;view.textContent="Gagal memuat · coba lagi";
     }
    });
   }
  }catch(error){
   if(!current())return;
   load.disabled=false;load.textContent="Gagal memuat · coba lagi";
  }
 });
 messages.append(panel);
}
async function openThread(id){
 if(busy&&mode.value!=="chat")return;
 const requestedView=++viewVersion;openingThread=true;
 window.ARYANZZShiroMotionBridge?.resetDraft();
 try{
  const data=await api("thread?id="+encodeURIComponent(id));
  if(requestedView!==viewVersion)return;
  window.ARYANZZFileWorkspace?.clear();
  threadId=data.thread.id;rememberThread(threadId);followReply=true;messages.replaceChildren();lastAnswer="";lastImage="";
  for(const msg of data.messages||[]){
   addMessage(msg.role,msg.content,msg.id,threadId);
   if(msg.role==="assistant")lastAnswer=msg.content;
  }
  if(!data.messages?.length)showEmpty();
  else {addThreadAgentHistory(threadId,requestedView);addPublicJobPanel(threadId,requestedView);}
   // Reopening a thread must not restore an old music/video player.
  toggleHistory(false);await listThreads();
  note(busy?"Riwayat terbuka. Jawaban sebelumnya masih diproses.":"Percakapan sebelumnya tersambung.");
 }catch(e){if(requestedView===viewVersion)note(e.message,true);}
 finally{if(requestedView===viewVersion)openingThread=false;}
}
function newChat(){
 if(busy&&mode.value!=="chat")return;
 viewVersion++;openingThread=false;window.ARYANZZShiroMotionBridge?.resetDraft();
 window.ARYANZZFileWorkspace?.clear();
 threadId=null;rememberThread(null);followReply=true;lastAnswer="";lastImage="";prompt.value="";showEmpty();toggleHistory(false);
 threadList.querySelectorAll("button.active").forEach(b=>b.classList.remove("active"));
 note(busy?"Chat baru dibuka. Jawaban sebelumnya tetap diproses dan akan masuk riwayat.":"Percakapan baru.");
}
function createMediaProgress(kind){
 const labels={image:"Gambar AI",video:"Video MP4",voice:"Voice-over MP3",music:"Musik original MP3"};
 const card=addMessage("assistant","");
 const bubble=card.querySelector(".ary-ai-bubble");
 bubble.classList.add("ary-ai-progress");
 bubble.replaceChildren();
 const heading=document.createElement("strong");heading.textContent="Menyiapkan "+(labels[kind]||"media");
 const number=document.createElement("span");number.className="ary-ai-progress-percent";number.textContent="0%";
 const row=document.createElement("div");row.className="ary-ai-progress-head";row.append(heading,number);
 const bar=document.createElement("progress");bar.max=100;bar.value=0;
 bar.setAttribute("aria-label","Estimasi tahapan pembuatan "+(labels[kind]||"media"));
 const description=document.createElement("small");description.textContent="Mengirim permintaan ke penyedia…";
 bubble.append(row,bar,description);followLiveEdge();
 let finished=false;
 const set=(n,label)=>{
  if(finished&&n<100)return;
  const next=Math.max(Number(bar.value)||0,Math.min(100,Math.round(n)));
  bar.value=next;number.textContent=next+"%";
  if(label)description.textContent=label;
 };
 const timer=null; // Completion is verified by the server, never simulated with a clock.
 return {
  start(){set(5,"Memproses…");},
  stage(percent,description){set(Math.min(99,Math.max(0,Number(percent)||0)),description);},
  complete(){if(finished)return;window.clearInterval(timer);set(100,"Selesai · hasil telah diverifikasi");finished=true;},
  fail(message){if(finished)return;window.clearInterval(timer);finished=true;
   description.textContent="Gagal: "+String(message||"Penyedia tidak merespons.").slice(0,160);
   card.classList.add("is-error");
   const retry=document.createElement("button");retry.type="button";retry.className="ary-ai-download-link";
   retry.textContent="↻ Periksa prompt dan coba lagi";
   retry.addEventListener("click",()=>{prompt.focus();note("Periksa saldo dan pesan error sebelum mengirim ulang. Permintaan baru dapat menggunakan kredit lagi.");});
   bubble.append(retry);
  },
  cancel(){window.clearInterval(timer);finished=true;card.remove();}
 };
}
function offerDeviceSpeech(text){
 if(!("speechSynthesis" in window)||typeof SpeechSynthesisUtterance!=="function")return;
 const card=addMessage("assistant","");
 const bubble=card.querySelector(".ary-ai-bubble");bubble.replaceChildren();
 const explanation=document.createElement("p");
 explanation.textContent="Alternatif gratis: putar naskah dengan suara perangkat. Ini pemutaran lokal, bukan file MP3 dan hasilnya bergantung pada suara yang tersedia di HP.";
 const play=document.createElement("button");play.type="button";play.className="ary-ai-download-link";
 play.textContent="▶ Dengarkan lewat suara HP";
 play.addEventListener("click",()=>{
  window.speechSynthesis.cancel();
  const phrase=new SpeechSynthesisUtterance(text);
  phrase.lang="id-ID";phrase.rate=1;
  window.speechSynthesis.speak(phrase);
 });
 bubble.append(explanation,play);
}
function videoContinuityPrompt(text,index,total){
 const basic=String(text||"")
  .replace(/\b(?:durasi|selama|sepanjang|panjang)\s*\d{1,3}\s*(?:detik|menit|seconds?|minutes?)\b/gi," ")
  .replace(/\b\d{1,3}\s*(?:detik|menit|seconds?|minutes?)\b/gi," ")
  .replace(/\b(?:ukuran|rasio|format|aspect ratio)\s*(?:video\s*)?\d+\s*:\s*\d+\b/gi," ")
  .replace(/\b(?:buatkan|buat|bikinkan|bikin)\s+(?:aku\s+)?video\s*/i,"")
  .replace(/\s+/g," ").trim().slice(0,750);
 return (basic||"Pemandangan sinematik")+"; Cinematic continuous visual sequence. "+
  "Part "+(index+1)+" of "+total+". "+(index?
   "Maintain the same subjects, environment, lighting, weather, visual style and camera movement as the previous segment. ":
   "Introduce the scene naturally with smooth motion. ")+
  "Use realistic motion, no text, no transitions to unrelated scenes.";
}
async function generateLongVideo({text,requestedThread,requestedView,pending,progress,ratio,durationOverride}){
 const duration=Number.isInteger(durationOverride)?durationOverride:videoRequestedDuration(text);
 if(!Number.isInteger(duration)||duration<16||duration>120)
  throw Error("Video gabungan otomatis mendukung durasi 16–120 detik. Permintaan di atas 120 detik dihentikan sebelum klip dibuat atau Credits ditagih.");
 const count=Math.ceil(duration/15),styledText=videoStylePrompt(text);
 if(count<2||count>8)throw Error("Jumlah segmen video di luar batas aman. Tidak ada klip baru yang dibuat.");
 const segmentDurations=Array.from({length:count},(_,i)=>Math.min(15,duration-i*15));
 if(segmentDurations.reduce((sum,value)=>sum+value,0)!==duration)
  throw Error("Pembagian durasi video tidak valid. Tidak ada klip baru yang dibuat.");
 progress?.stage(2,"Memeriksa dan membangunkan server FFmpeg sebelum menggunakan Credits…");
 let stitchReady=false,lastHealthError=null;
 for(let attempt=0;attempt<2&&!stitchReady;attempt++){
  try{
   const health=await api("video/stitch?health=1");
   stitchReady=health.ready===true;
   if(!stitchReady)throw Error("Server FFmpeg belum melaporkan kesiapan.");
  }catch(error){
   lastHealthError=error;
   if(attempt===0){
    progress?.stage(3,"Server sedang dibangunkan atau memeriksa FFmpeg…");
    await new Promise(resolve=>window.setTimeout(resolve,2500));
   }
  }
 }
 if(!stitchReady)throw Error("Server FFmpeg belum siap. Tidak ada klip yang dibuat dan Credits belum digunakan. "+String(lastHealthError?.message||"Periksa koneksi server."));
 let targetThread=requestedThread;const clips=[];
 for(let i=0;i<count;i++){
  const seconds=segmentDurations[i];
  progress?.stage(5+Math.round(i/count*55),"Membuat klip "+(i+1)+"/"+count+" · "+seconds+" detik");
  const part=await post("video",{prompt:videoContinuityPrompt(styledText,i,count),
   threadId:targetThread,model:modelChoice.value,effort:videoEffortNow(),duration:seconds,aspectRatio:ratio,videoProvider:"auto"});
  if(!part.history?.saved||!part.history.message?.id)
   throw Error("Klip "+(i+1)+" berhasil diproses tetapi belum tersimpan di riwayat; penyatuan otomatis tidak aman. Simpan klip terpisah.");
  targetThread=part.history.threadId;
  clips.push({url:part.video,messageId:part.history.message.id,userMessageId:part.history.userMessageId});
  updateCredits(part.credits);
  progress?.stage(5+Math.round((i+1)/count*55),"Klip "+(i+1)+"/"+count+" selesai · seluruh klip siap: "+(i+1)+"/"+count);
 }
 progress?.stage(63,"Seluruh "+count+" klip selesai · menyiapkan satu MP4…");
 const stitchBody={threadId:targetThread,messageIds:clips.map(x=>x.messageId),ratio,duration,prompt:text};
 let joined=null,lastSubmitError=null;
 for(let attempt=0;attempt<80&&!joined;attempt++){
  try{joined=await post("video/stitch",stitchBody);}
  catch(error){
   lastSubmitError=error;
   if(error.status!==429||attempt===79)throw error;
   progress?.stage(63,"Antrean FFmpeg penuh. Klip sudah tersimpan; menunggu slot server…");
   await new Promise(resolve=>window.setTimeout(resolve,10000));
  }
 }
 if(!joined?.jobId)throw Error(lastSubmitError?.message||"Server penggabung belum mengembalikan ID pekerjaan.");
 progress?.stage(68,joined.status==="queued"?"Video masuk antrean FFmpeg…":"Menyatukan klip otomatis di server FFmpeg…");
 let ready=null;
 for(let attempt=0;attempt<1000;attempt++){
  const next=await api("video/stitch?job="+encodeURIComponent(joined.jobId));
  if(next.status==="failed")throw Error(next.error||"Penggabungan video tidak berhasil.");
  if(next.status==="queued"){
   const position=Number(next.queuePosition)>0?" · posisi antrean "+next.queuePosition:"";
   progress?.stage(68,(next.stage||"Menunggu giliran FFmpeg")+position);
  }else{
   const actual=Math.min(99,70+Math.round(Math.min(100,Number(next.progress)||0)*.29));
   progress?.stage(actual,next.stage||"Menggabungkan MP4…");
  }
  if(next.status==="ready"&&next.fileReady){ready=next;break;}
  await new Promise(resolve=>window.setTimeout(resolve,2200));
 }
 if(!ready)throw Error("Penggabungan video belum selesai. Periksa pekerjaan di server; MP4 belum siap.");
 if(ready.historySaved===false){
  for(let retry=0;retry<2&&ready.historySaved===false;retry++){
   await new Promise(resolve=>window.setTimeout(resolve,500));
   try{ready=await api("video/stitch?job="+encodeURIComponent(joined.jobId));}catch{}
  }
 }
 if(requestedView===viewVersion){
  threadId=targetThread;pending.setMessageId?.(clips[0].userMessageId,targetThread);
  const src="/api/ai/video/stitch?job="+encodeURIComponent(joined.jobId)+"&file=1&inline=1";
  addVideo(src,text+" — MP4 gabungan "+duration+" detik · "+ratio);
  const card=messages.lastElementChild,bubble=card?.querySelector(".ary-ai-bubble");
  const download=document.createElement("a");download.className="ary-ai-download-link";
  download.href="/api/ai/video/stitch?job="+encodeURIComponent(joined.jobId)+"&file=1";
  download.textContent="↓ Unduh MP4 gabungan ("+duration+" detik)";
  bubble?.append(download);
  note(ready.historySaved===false?"Video gabungan "+duration+" detik siap, tetapi riwayat belum tersimpan. Unduh MP4 sekarang sebelum tautan kedaluwarsa.":"Video gabungan "+duration+" detik siap dan sudah ditambahkan ke riwayat. Unduh sebelum tautan kedaluwarsa.");
  await listThreads();
 }else note("Video gabungan siap. Hasil sementara ada di server, unduh sebelum kedaluwarsa.");
 return {ready:true,threadId:targetThread,jobId:joined.jobId};
}
function namedTool(text){
 const normalize=value=>String(value||"").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
 const request=String(text||"").trim().match(/^(?:(?:tolong|coba|please|bisa)\s+)*(?:buka(?:kan)?|masuk(?:kan)?\s+ke|gunakan|pakai|jalankan|open|use)\s+(?:(?:menu|alat|tool)\s+)?(.+?)\s*[.!]?$/i);
 if(!request)return null;
 const name=normalize(request[1].replace(/\s+(?:dong|ya|aja|tolong)$/i,""));
 const config=window.ARYANZZ_TOOL_CONFIG||[];
 const tiles=[...document.querySelectorAll("#allTools .tool[data-panel]")];
 const matches=tiles.filter(tile=>{
  const panel=tile.dataset.panel;
  const override=config.find(t=>t.id==="site-"+String(panel).toLowerCase());
  if(override?.hidden||tile.disabled||tile.hidden)return false;
  const title=override?.name||tile.querySelector("b")?.textContent;
  return name===normalize(title)||name===normalize(panel);
 });
 const unique=[...new Map(matches.map(tile=>[tile.dataset.panel,tile])).values()];
 return unique.length===1?unique[0]:null;
}
async function send(explicit=false){
 if(openingThread){note("Sedang membuka percakapan. Kirim pesan setelah riwayat selesai dimuat.");return;}
 const attachment=window.ARYANZZComposerAttachment?.current();
 const file=window.ARYANZZFileWorkspace?.current();
 const localMedia=window.ARYANZZLocalMedia?.current?.()||null;
 const text=prompt.value.trim()||(attachment?.kind==="images"?"Jelaskan dan analisis foto-foto ini secara berurutan.":
  localMedia?.kind==="video"?"Analisis isi video dan suara yang dapat dikenali.":
  localMedia?.kind==="audio"?"Analisis isi audio dan transkripsikan ucapan jika ada.":
  file?"Analisis dan perbaiki file terlampir. Tulis isi file lengkap yang sudah direvisi.":"");
 const motionBridge=window.ARYANZZShiroMotionBridge;
 const sceneDraft=motionBridge?.matches(text)===true;
 const initialView=viewVersion;
 if(sceneDraft&&(!explicit||attachment||file||localMedia)){
  note("Kirim sendiri rencana animasi sebagai teks, tanpa lampiran.",true);return;
 }
 // Site language belongs to the local UI translator, not a billable AI call.
 // The catalog is loaded before interpreting commands (English, 日本語, normal).
 if(text&&!attachment&&!file&&!localMedia&&window.ARYANZZLanguageStudio){
  await window.ARYANZZLanguageStudio.whenReady?.();
  const languageCode=window.ARYANZZLanguageStudio.matchCommand(text);
  if(languageCode){
   const changed=await window.ARYANZZLanguageStudio.applyCommand(text);
   messages.querySelector(".ary-ai-empty")?.remove();
   addMessage("user",text);
   addMessage("assistant",changed?.available?
    "Tampilan ARYANZZ sedang menggunakan "+changed.language+
     ". Pengaturan berlaku di halaman-halaman situs ini dan tersimpan setelah refresh. Untuk kembali ke Bahasa Indonesia, ketik normal.":
    "Bahasa dikenali, tetapi layanan terjemahan belum dapat menerapkannya. Coba kembali saat layanan tersedia.");
   prompt.value="";note(changed?.available?"Bahasa antarmuka diperbarui tanpa memakai kredit.":"Penerjemahan belum dapat diaktifkan.",!changed?.available);
   return;
  }
 }
 if(profileModeration.blocked){note(profileModeration.banned?"Shiro diblokir permanen. Obrolan Dunia tetap bisa digunakan.":"Shiro sedang mute hingga "+new Date(profileModeration.mutedUntil).toLocaleString("id-ID")+". Gunakan Obrolan Dunia sementara.",true);return;}
 if(moderation.blocked){note("Akses AI ditangguhkan hingga "+new Date(moderation.disabledUntil).toLocaleString("id-ID")+". Hubungi admin untuk peninjauan.",true);return;}
 if(busy){note("Satu jawaban sedang diproses. Kamu tetap bisa mengetik atau membuka percakapan lain.");return;}if(!text)return;
 if(text.length>4500){note("Pesan maksimal 4.500 karakter.",true);return;}
 if(sceneDraft&&(initialView!==viewVersion||!motionBridge.matches(text)||prompt.value.trim()!==text))return;
 const motionIntent=!sceneDraft&&!attachment&&!file&&!localMedia&&motionBridge?.localPromptIntent?.(text);
 if(motionIntent){
  if(!explicit||initialView!==viewVersion||prompt.value.trim()!==text)return;
  if(!motionIntent.supported){
   if(motionIntent.durationInvalid){note("Draf belum dikirim. Animasi lokal bisa 2–60 detik per file. Buat beberapa klip untuk durasi lebih panjang.",true);return;}
   note("Draf belum dikirim dan Credits tidak dipotong. Animasi lokal hanya memakai bentuk sederhana, 16:9, dan tanpa suara. Untuk generator lain, awali dengan “buatkan video AI”, lalu periksa akses dan perkiraan biaya sebelum setuju.",true);
   return;
  }
  if(!motionBridge.openLocalPrompt(text)){note("Animasi lokal belum didukung di browser ini. Tidak ada Credits yang dipotong.",true);return;}
  messages.querySelector(".ary-ai-empty")?.remove();
  addMessage("user",text);
  addMessage("assistant",motionIntent.preset?"Lorong horor 3D siap. Kamera maju dan bayangan bergerak. Unduh MP4 jika didukung browser, atau WebM.":"Pola animasi lokal sudah siap. Pilih MP4 jika tersedia di browser, atau WebM.");
  prompt.value="";prompt.dispatchEvent(new Event("input",{bubbles:true}));
  note("Animasi dibuat di perangkat tanpa memakai Credits.");
  return;
 }
 if(!sceneDraft&&!attachment&&!file&&!localMedia){const tool=namedTool(text);if(tool){if(document.activeElement===prompt)prompt.blur();prompt.value="";prompt.dispatchEvent(new Event("input",{bubbles:true}));tool.click();return;}}
 const vision=attachment?.kind==="images";
 const enhancePhoto=vision&&window.ARYANZZPhotoEnhance?.intent?.(text)===true;
 const outputFormat=!sceneDraft&&!vision?window.ARYANZZAutoArtifacts?.intent?.(text):null;
 // A follow-up like "PDF" or "jadikan narasi tadi DOCX" exports the actual
 // previous answer locally, without invoking or billing the model again.
 const previousFormat=(text.match(/\b(pdf|docx|word|xlsx|excel|pptx|powerpoint|txt|markdown|md|csv)\b/i)||[])[1]?.toLowerCase();
 const formatAlias={word:"docx",excel:"xlsx",powerpoint:"pptx",markdown:"md"};
 const reusePrevious=!sceneDraft&&!!lastAnswer&&!vision&&!file&&!localMedia&&!!previousFormat&&
  (/^(?:pdf|docx|word|xlsx|excel|pptx|powerpoint|txt|markdown|md|csv)$/i.test(text)||
   /\b(?:narasi|hasil|jawaban|teks)\s+(?:tadi|sebelumnya)\b/i.test(text));
 if(reusePrevious){
  const exportFormat=formatAlias[previousFormat]||previousFormat;
  messages.querySelector(".ary-ai-empty")?.remove();
  const card=addMessage("assistant","Berkas "+exportFormat.toUpperCase()+" dari jawaban sebelumnya siap disimpan.");
  try{
   window.ARYANZZAutoArtifacts.render(card,lastAnswer,exportFormat,"hasil-narasi-aryanzz",true);
   prompt.value="";note("File "+exportFormat.toUpperCase()+" dibuat dari jawaban sebelumnya tanpa memotong kredit.");
  }catch(error){note("Gagal membuat berkas: "+String(error?.message||error),true);}
  return;
 }
 if((vision&&file)||(localMedia&&(vision||file))){note("Kirim satu jenis lampiran pada tiap permintaan untuk menghindari salah pemrosesan.",true);return;}
 if(file&&file.content.length>12000){note("Lampiran file maksimal 12.000 karakter. Pilih potongan sumber di Editor File.",true);return;}
 const formulaPoster=!sceneDraft&&!vision&&!file&&!localMedia&&window.ARYANZZFormulaPoster?.intent(text)===true;
 // Math graphics must show a real solution, not unverified text from a
 // diffusion image model. First solve as text, then render a PNG in-browser.
 const automatic=!sceneDraft&&!formulaPoster&&!vision&&!localMedia&&!file?window.ARYANZZChatMediaIntent?.detect(text):null;
 const videoReferenceIntent=localMedia?.kind==="video"&&isVideoReferenceRequest(text);
 const {target:shiroAvatarIntent,upgrade:upgradeShiroAvatar,apply:autoApplyShiroAvatar}=!sceneDraft&&!vision&&!file&&!localMedia?avatarAction(text):{};
 const selectedMode=sceneDraft?"chat":shiroAvatarIntent?"image":videoReferenceIntent?"video":formulaPoster||vision||localMedia||file||outputFormat?"chat":automatic?.kind||"chat";
 const referenceEdit=upgradeShiroAvatar||!sceneDraft&&!enhancePhoto&&!file&&!localMedia&&window.ARYANZZChatMediaIntent?.referenceEdit?.(text,{attached:vision,previous:!!lastImage})===true;
 const image=referenceEdit||(!vision&&selectedMode==="image"),video=!referenceEdit&&!vision&&selectedMode==="video",voice=!referenceEdit&&!vision&&selectedMode==="voice",music=!referenceEdit&&!vision&&selectedMode==="music";
 const voiceScript=voice?(automatic?.voiceText||""):"";
 const websiteCreation=/^(?:(?:(?:aku|saya|gue|gua|gw|kami|i)\s+(?:mau|ingin|pengen|butuh|want|need)(?:\s+to)?\s+)?(?:(?:tolong|coba|mohon|please|bisa|bisakah)\s+){0,3})(?:buatkan|buatin|buat|bikin(?:kan|in)?|hasilkan|ciptakan|generate|render|create|make|build|develop)\b[\s\S]{0,300}\b(?:website|web\s*app|landing\s*page|situs|aplikasi\s*web|dashboard\s*web)\b/i.test(text);
 const creativePlanRequested=!!automatic||websiteCreation||!!outputFormat||image||video||voice||music;
 let creativePlan=null;
 if(voice&&!voiceScript&&(!text||/^(?:bacakan|bacakan teks berikut)\s*[:：]?$/i.test(text))){note("Tulis naskah atau ide voice-over; ARYANZZ bisa membuat naskah sekaligus menghasilkan MP3.",true);return;}
 if((music||voice)&&freeMediaIntent(text)&&!attachment&&!file&&!localMedia){
  note(music?"Generator musik tanpa kredit belum tersedia. Gunakan penyedia musik AI aktif dan Credits.":"Voice-over MP3 tanpa kredit belum tersedia. Gunakan penyedia voice AI aktif dan Credits.",true);
  return;
 }
 if(music&&!musicEnabled){note("Generator musik original MP3 belum diaktifkan.",true);return;}
 if(music&&credits<60){note("Credits tidak cukup untuk membuat musik original MP3. Diperlukan 60 Credits.",true);return;}
 if(voice&&!voiceEnabled){note("Generator voice-over MP3 belum diaktifkan.",true);return;}
 if(voice&&credits<(voiceScript?Math.max(8,Math.ceil(voiceScript.length/200)*8):24)){
  note("Credits tidak cukup untuk membuat voice-over MP3. Periksa biaya pada composer.",true);return;
 }
 if(video&&!membership.active){note("Draf belum dikirim. Video AI generatif perlu membership aktif. Coba animasi lokal tanpa Credits: buatkan video animasi horror 3D.",true);return;}
 if(video&&(videoRequestedDuration(text)>120||videoRequestedDuration(text)<1||!Number.isInteger(videoRequestedDuration(text)))){note("Durasi otomatis maksimum 120 detik per permintaan. Pilih 1–120 detik.",true);return;}
 if(videoReferenceIntent&&(localVisualOnly||!videoEnabled||freeMediaIntent(text))){
  note("Video dari referensi membutuhkan generator video AI aktif dan Credits untuk analisis frame serta render MP4.",true);
  return;
 }
 if(video&&(localVisualOnly||!videoEnabled)){
  note("Generator video AI belum aktif. Tidak ada file yang dibuat dan tidak ada Credits yang dipotong.",true);
  return;
 }
 if(video&&freeMediaIntent(text)){
  note("Mode video tanpa kredit belum tersedia. Video animasi 2D/3D memerlukan generator AI aktif dan Credits. Tidak ada Credits yang dipotong.",true);
  return;
 }
 if(video&&credits<(videoReferenceIntent?15+videoCostNow():videoCostNow())){
  note(videoReferenceIntent?"Video referensi memerlukan 15 Credits untuk analisis frame ditambah "+videoCostNow()+" Credits untuk render MP4. Tambah saldo sebelum mengirim.":"Credits tidak cukup untuk generator video AI. Tambah saldo sebelum membuat video.",true);
  return;
 }
 if(image||video||voice||music){
  if(!explicit||initialView!==viewVersion||prompt.value.trim()!==text)return;
  const kind=image?"gambar AI":video?"video AI":voice?"voice-over MP3":"musik original MP3";
  const price=image?((catalog.costs||[]).find(x=>x.model===modelChoice.value&&x.effort===effortChoice.value)?.image??COST.image):
   video?(videoReferenceIntent?15+videoCostNow():videoCostNow()):voice?(voiceScript?Math.max(8,Math.ceil(voiceScript.length/200)*8):24):60;
  if(image&&credits<price){note("Draf belum dikirim. Credits tidak cukup untuk gambar AI.",true);return;}
  const detail=video?" Durasi "+videoRequestedDuration(text)+" detik.":autoApplyShiroAvatar?" Avatar Shiro juga akan diperbarui jika berhasil.":"";
  if(!window.confirm("Buat "+kind+"? Perkiraan biaya: "+price+" Credits."+detail+" Lanjutkan pemrosesan?")){
   note("Dibatalkan. Draf tetap ada dan Credits belum dipotong.");
   return;
  }
 }
 // Credits and model restrictions are validated on the server for all accounts.
 const requestedView=viewVersion,requestedThread=threadId;
 const motionClaim=sceneDraft?motionBridge.claim(text):null;
 if(sceneDraft&&!motionClaim)return;
 if(document.activeElement===prompt)prompt.blur();
 followLiveEdge(true);setBusy(true);
 note(image?"Menghasilkan gambar…":video?"Membuat video…":music?"Membuat musik original MP3…":voice?"Merekam voice over MP3…":"Menyiapkan jawaban · internet otomatis bila dibutuhkan…");
 messages.querySelector(".ary-ai-empty")?.remove();
 const pending=addMessage("user",text+(file?"\n▤ Lampiran: "+file.name:localMedia?"\n▤ Lampiran media: "+localMedia.file.name:""),"",requestedThread);
 if(vision){
  const bubble=pending.querySelector(".ary-ai-bubble");
  const grid=document.createElement("div");grid.className="ary-ai-photo-grid ary-ai-photo-sent";
  for(const photo of attachment.photos){
   const img=document.createElement("img");img.src=photo.dataUrl;img.alt=photo.name;
   grid.append(img);
  }
  bubble?.append(grid);
 }
 const progress=(image||video||music||voice)?createMediaProgress(image?"image":selectedMode):null;
 const stopThinking=progress?()=>{}:thinkingIndicator();
 progress?.start();
 prompt.value="";
 try{
  if(creativePlanRequested){
   try{creativePlan=await post("creative/plan",{prompt:text,duration:videoRequestedDuration(text)});}
   catch(error){creativePlan=null;console.warn("[SHIRO_CREATIVE] preflight_unavailable",error.code||"NETWORK");}
   if(creativePlan?.recognized&&["image","video","voice","music"].includes(creativePlan.intent)&&creativePlan.execution!=="ready"){
    const messages={
     AI_VIDEO_STITCH_UNAVAILABLE:"Durasi video ini membutuhkan penggabungan server-side yang belum tersedia. Tidak ada Credits yang dipotong.",
     AI_VIDEO_DURATION_LIMIT_EXCEEDED:"Durasi video gabungan maksimal 120 detik pada jalur saat ini. Tidak ada klip yang dibuat atau Credits yang dipotong.",
     AI_VIDEO_PROVIDER_MISSING:"Provider video belum siap. Tidak ada Credits yang dipotong.",
     AI_IMAGE_PROVIDER_MISSING:"Provider gambar belum siap. Tidak ada Credits yang dipotong.",
     AI_VOICE_PROVIDER_MISSING:"Provider voice belum siap. Tidak ada Credits yang dipotong.",
     AI_MUSIC_PROVIDER_MISSING:"Provider musik belum siap. Tidak ada Credits yang dipotong."
    };
    const reason=creativePlan.blockers?.map(code=>messages[code]).filter(Boolean)[0]||creativePlan.note||"Jalur produksi belum siap.";
    throw Object.assign(new Error(reason),{code:"AI_CREATIVE_ROUTE_BLOCKED"});
   }
   if(video&&videoRequestedDuration(text)>20&&!creativePlan)
    throw Object.assign(new Error("Penggabungan MP4 server-side belum tersedia. Tidak ada Credits yang dipotong."),{code:"AI_CREATIVE_ROUTE_BLOCKED"});
  }
  if(automatic?.kind==="sfx"){
   const engine=window.ARYANZZSfxEngine;
   if(!engine?.generate)throw Error("Generator SFX lokal belum tersedia di browser ini.");
   const generated=await engine.generate(text);
   if(requestedView===viewVersion){
    stopThinking();
    const card=addMessage("assistant","SFX prosedural berhasil dibuat secara lokal. File WAV siap diputar dan diunduh.");
    const bubble=card.querySelector(".ary-ai-bubble");
    const player=document.createElement("audio");player.controls=true;player.preload="metadata";player.src=generated.url;
    player.setAttribute("aria-label","Pratinjau sound effect");player.style.width="100%";
    const download=document.createElement("a");download.href=generated.url;download.download=generated.filename;
    download.className="ary-ai-download-link";download.textContent="↓ Unduh WAV";
    const details=document.createElement("small");details.textContent="WAV · PCM 16-bit stereo · 44,1 kHz · "+generated.duration+" detik · "+Math.ceil(generated.sizeBytes/1024)+" KB · "+generated.labels.join(" + ");
    bubble?.append(player,download,details);
    window.addEventListener("pagehide",()=>engine.dispose(generated.url),{once:true});
    note("SFX WAV berhasil dibuat di perangkat. Tidak memakai Credits; unduh sebelum menutup halaman.");
   }
   return;
  }
  if(automatic?.kind==="vfx"){
   const engine=window.ARYANZZVfxEngine;
   if(!engine?.generate)throw Error("Generator VFX lokal belum tersedia di browser ini.");
   const generated=await engine.generate(text);
   if(requestedView!==viewVersion){engine.dispose(generated.url);return;}
   {
    stopThinking();
    const card=addMessage("assistant","Klip efek visual prosedural berhasil dirender secara lokal. File video siap diputar dan diunduh.");
    const bubble=card.querySelector(".ary-ai-bubble");
    const player=document.createElement("video");player.controls=true;player.playsInline=true;player.preload="metadata";player.src=generated.url;
    player.setAttribute("aria-label","Pratinjau klip efek visual");player.style.width="100%";player.style.maxHeight="480px";
    const download=document.createElement("a");download.href=generated.url;download.download=generated.filename;
    download.className="ary-ai-download-link";download.textContent="↓ Unduh "+generated.format.toUpperCase();
    const details=document.createElement("small");details.textContent=generated.format.toUpperCase()+" · tanpa audio · "+generated.width+" × "+generated.height+" px · "+generated.fps+" fps · "+generated.duration+" detik · "+Math.ceil(generated.sizeBytes/1024)+" KB · "+generated.label;
    bubble?.append(player,download,details);
    window.addEventListener("pagehide",()=>engine.dispose(generated.url),{once:true});
    note("Klip VFX berhasil dirender di perangkat. Tidak memakai Credits; format mengikuti codec browser.");
   }
   return;
  }
  if(localMedia&&nativeMediaMime(localMedia)){
   const mimeType=nativeMediaMime(localMedia),data=await post("vision",{media:{mimeType,data:await mediaBase64(localMedia.file)},message:text,threadId:requestedThread});
   window.ARYANZZLocalMedia.clear();
   if(requestedView===viewVersion){threadId=data.threadId;rememberThread(threadId);lastAnswer=data.message.content;pending.setMessageId?.(data.userMessageId,data.threadId);stopThinking();const card=addMessage("assistant",lastAnswer,data.message.id,data.threadId,true);revealReply(card);updateCredits(data.credits);note("Analisis media Gemini selesai · file asli tidak disimpan dalam riwayat.");}
   await listThreads();
  }else if(localMedia?.kind==="video"){
   const samples=await window.ARYANZZLocalMedia.frames(localMedia);
   const times=samples.frames.map(x=>x.second+" dtk").join(", ");
   const referenceIntent=videoReferenceIntent;
   const selectedStyle=videoStyle?.selectedOptions?.[0]?.textContent||"Otomatis";
   const question=text+"\nVideo "+samples.duration.toFixed(1)+" detik, "+samples.width+"×"+samples.height+
    ". Ini hanya frame sampel pada "+times+". Jangan mengaku mendengar suara atau memeriksa seluruh video."+
    (referenceIntent?" Pengguna meminta render MP4 orisinal dari referensi ini. Gaya keluaran yang dipilih: "+selectedStyle+". Analisis mood, tempo, bahasa kamera, gerak, pencahayaan, palet warna, material, tekstur dan gaya animasi yang relevan. Rancang konsep yang BERBEDA: tema, karakter, properti, latar dan aksi baru, tetapi pertahankan rasa visual umum. Jangan menyalin adegan persis, karakter berhak cipta, logo, atau musik yang sudah ada. Berikan analisis ringkas lalu satu prompt produksi video baru dalam bahasa Inggris, maksimal 850 karakter, di antara penanda [VIDEO_PROMPT_START] dan [VIDEO_PROMPT_END].":"");
   const data=await post("vision",{images:samples.frames.map(x=>x.image),message:question,threadId:requestedThread});
   window.ARYANZZLocalMedia.clear();
   if(requestedView===viewVersion){
    threadId=data.threadId;rememberThread(threadId);lastAnswer=data.message.content;
    pending.setMessageId?.(data.userMessageId,data.threadId);
    stopThinking();const answerCard=addMessage("assistant",lastAnswer,data.message.id,data.threadId,true);
    revealReply(answerCard);updateCredits(data.credits);
    if(referenceIntent&&videoEnabled&&!localVisualOnly&&Number(data.credits||0)>=videoCostNow()){
     note("Referensi dianalisis · Shiro sedang merender konsep "+selectedStyle+" orisinal…");
     const renderPrompt=videoPromptFromReference(text,lastAnswer);
     const aspectRatio=/\b9\s*:\s*16\b/.test(text)?"9:16":/\b1\s*:\s*1\b/.test(text)?"1:1":/\b16\s*:\s*9\b/.test(text)?"16:9":videoRatio.value;
     const renderDuration=videoRequestedDuration(text);
     if(renderDuration>15){
      await generateLongVideo({text:renderPrompt,requestedThread:data.threadId,requestedView,pending,progress:null,ratio:aspectRatio,durationOverride:renderDuration});
     }else{
      const rendered=await post("video",{prompt:renderPrompt,threadId:data.threadId,model:modelChoice.value,effort:videoEffortNow(),duration:renderDuration,aspectRatio,videoProvider:"auto"});
      showMediaOutput(rendered,"video",text,rendered.video,pending,requestedView);
      updateCredits(rendered.credits);
     }
    }else if(referenceIntent){
     note(videoEnabled&&!localVisualOnly?"Konsep video sudah siap. Saldo belum cukup untuk render MP4; isi Credits lalu kirim ulang.":"Shiro sudah menganalisis frame dan menyiapkan prompt video orisinal. Renderer MP4 internal belum aktif; belum ada file video yang dibuat.");
    }else{
     note("Analisis "+samples.frames.length+" frame video selesai. Audio dan bagian di luar frame sampel belum dianalisis.");
    }
   }
   await listThreads();
  }else if(localMedia?.kind==="audio"){
   const resultCard=addMessage("assistant","Audio lokal diterima. Metadata dan pratinjau tersedia.");
   window.ARYANZZLocalMedia.showAudio(resultCard,localMedia);
   window.ARYANZZLocalMedia.detach();
   note("Pratinjau audio tersedia tanpa kredit AI. Analisis suara/transkrip belum terhubung.");
  }else if(enhancePhoto){
   const resultCard=addMessage("assistant","Foto disesuaikan kualitasnya secara lokal.");
   for(let i=0;i<attachment.photos.length;i++){
    if(requestedView!==viewVersion)break;
    const photo=attachment.photos[i],result=await window.ARYANZZPhotoEnhance.enhance(photo);
    window.ARYANZZPhotoEnhance.render(resultCard,result,photo.name,i===0);
   }
   window.ARYANZZComposerAttachment?.clear();
   note("Pemrosesan foto lokal selesai tanpa kredit AI. Simpan hasil di perangkat; gambar tidak diarsipkan pada server.");
  }else if(vision&&!referenceEdit){
   const data=await post("vision",{images:attachment.photos.map(x=>x.dataUrl),message:text,threadId:requestedThread});
   window.ARYANZZComposerAttachment?.clear();
   if(requestedView===viewVersion){
    threadId=data.threadId;rememberThread(threadId);lastAnswer=data.message.content;
    pending.setMessageId?.(data.userMessageId,data.threadId);
    stopThinking();const answerCard=addMessage("assistant",lastAnswer,data.message.id,data.threadId,true);
    revealReply(answerCard);
    updateCredits(data.credits);note("Analisis foto selesai · tersimpan pada percakapan.");
   }
   await listThreads();
  }else if(image){
   let currentShiroAvatar="";if(upgradeShiroAvatar){try{currentShiroAvatar=localStorage.getItem(SHIRO_AVATAR_STORAGE_KEY)||"";}catch{}}
   const sources=referenceEdit?(vision?attachment.photos.map(x=>x.dataUrl):upgradeShiroAvatar?(currentShiroAvatar?[currentShiroAvatar]:lastImage?[lastImage]:[]):[lastImage]):[];
   if(sources.length>4)throw Error("Maksimal 4 foto referensi dalam satu permintaan.");
   const referenceImages=await Promise.all(sources.map(prepareImageReference));
   const imagePrompt=upgradeShiroAvatar?text+"\nGunakan avatar atau logo Shiro yang terlampir sebagai referensi utama. Pertahankan identitas visual dan ciri logo ARYANZZ; tingkatkan resolusi, ketajaman, pencahayaan dan detail tanpa mengubah identitas. Hasil harus aman untuk semua umur dan tanpa unsur seksual.":text;
   const data=await post("image",{prompt:imagePrompt,threadId:requestedThread,model:modelChoice.value,effort:effortChoice.value,imageProvider:localVisualOnly?"cloudflare":providerChoice.value,referenceImages});
   if(requestedView===viewVersion){lastImage=data.image;if(referenceEdit&&vision)window.ARYANZZComposerAttachment?.clear();}
   showMediaOutput(data,"image",text,data.image,pending,requestedView,autoApplyShiroAvatar);
   updateCredits(data.credits);
  }else if(music){
   const data=await post("music",{prompt:text,threadId:requestedThread,model:modelChoice.value,effort:effortChoice.value});
   showMediaOutput(data,"music",text,data.audio,pending,requestedView);updateCredits(data.credits);
  }else if(voice){
   const data=await post("voice",{text:voiceScript,prompt:voiceScript?undefined:text,
    threadId:requestedThread,model:modelChoice.value,effort:effortChoice.value,language:"id",voice:"ara"});
   showMediaOutput(data,"voice",text,data.audio,pending,requestedView);updateCredits(data.credits);
  }else if(video&&isLongVideoRequest(text)){
   const aspectRatio=/\b9\s*:\s*16\b/.test(text)?"9:16":/\b16\s*:\s*9\b/.test(text)?"16:9":/\b1\s*:\s*1\b/.test(text)?"1:1":videoRatio.value;
   await generateLongVideo({text,requestedThread,requestedView,pending,progress,ratio:aspectRatio});
  }else if(video){
   const aspectRatio=/\b9\s*:\s*16\b/.test(text)?"9:16":/\b16\s*:\s*9\b/.test(text)?"16:9":/\b1\s*:\s*1\b/.test(text)?"1:1":videoRatio.value;
   const styledPrompt=videoStylePrompt(text);
   if(styledPrompt.length>1200){note("Deskripsi video maksimal 1.200 karakter termasuk arahan gaya visual.",true);return;}
   const data=await post("video",{prompt:styledPrompt,threadId:requestedThread,model:modelChoice.value,effort:videoEffortNow(),duration:videoRequestedDuration(text),aspectRatio,videoProvider:"auto"});
   showMediaOutput(data,"video",text,data.video,pending,requestedView);updateCredits(data.credits);
  }else{
   const planOnlyIntent=creativePlan?.route==="chat-production-plan"?creativePlan.intent:
    ["sfx","vfx","3d"].includes(automatic?.kind)?automatic.kind:null;
   const creativeGuidance=planOnlyIntent?
    "\n\nCreative Engine Shiro: kemampuan ini saat ini menghasilkan rencana produksi, bukan file media. Susun output teknis yang dapat dipakai: "+(creativePlan?.steps||[]).map(step=>step.label).join("; ")+". Jelaskan secara eksplisit blocker berikut: "+(creativePlan?.blockers||["generator khusus belum terhubung"]).join(", ")+". Jangan mengklaim file audio, video, VFX atau render 3D sudah dibuat. Untuk SFX buat cue sheet bertimestamp dan layer suara; untuk VFX buat shot list, compositing dan effect stack; untuk 3D buat scene specification, material, lighting, camera dan rig.":
    (creativePlan?.intent==="website"||websiteCreation)?
    "\n\nCreative Engine Shiro: hasilkan source code website lengkap dan dapat ditinjau, pisahkan file dengan jelas, sertakan cara menjalankan dan preview. Jangan mengklaim website sudah di-host atau di-deploy.":
    "";
   const modelText=(outputFormat&&!formulaPoster?text+"\nHasilkan isi berkas "+outputFormat.toUpperCase()+" yang lengkap dan siap diekspor. Jangan memberikan tutorial atau mengklaim file sudah dibuat; sistem akan mengonversi isi jawaban ke berkas. Untuk spreadsheet gunakan tabel berisi data dan header yang nyata. Untuk PPTX, buat setiap slide sebagai heading Markdown ## Judul slide dan isi berupa poin ringkas; jangan gunakan tabel lebar.":formulaPoster?text+"\nSusun materi visual sesuai TOPIK yang diminta, dengan rumus, definisi simbol, contoh relevan dan langkah penyelesaian jika ada soal. Jangan mengganti topik dengan contoh lain. Jika belum ada angka, gunakan contoh yang jelas dilabeli sebagai contoh. Periksa hasil dan jangan mengaku telah membuat gambar; PNG akan disusun lokal dari jawaban ini.":text)+creativeGuidance;
   let liveCard=null,liveText="",liveDelivered=false,liveTimer=null,liveStage="";
   const drawLive=()=>{
    liveTimer=null;
    if(requestedView!==viewVersion||!liveCard?.isConnected)return;
    const body=liveCard.querySelector(".ary-ai-bubble"),fragment=document.createDocumentFragment();
    if(motionClaim)fragment.append(document.createTextNode(liveText));
    else renderAssistantReply(fragment,liveText,{live:true});
    body.replaceChildren(fragment);
    if(liveStage){
     const stage=document.createElement("small");stage.className="ary-ai-live-stage";
     stage.textContent=liveStage;body.append(stage);
    }
    followLiveEdge();
   };
   let data;
   try{
    data=await postLiveChat({threadId:requestedThread,message:modelText,file:file||undefined,scenePlan:motionClaim?true:undefined,model:modelChoice.value,effort:effortChoice.value,provider:"auto",uiLanguage:window.ARYANZZLanguageStudio?.getCurrent?.()||"id"},delta=>{
     if(requestedView!==viewVersion)return;
     if(!liveCard){
      stopThinking();liveCard=addMessage("assistant","");liveCard.classList.add("ary-ai-live-reply");
      const body=liveCard.querySelector(".ary-ai-bubble");body.style.whiteSpace="pre-wrap";body.setAttribute("aria-busy","true");
      note("AI sedang menulis jawaban langsung…");
     }
     liveDelivered=true;liveText+=delta;
     if(liveTimer===null)liveTimer=setTimeout(drawLive,80);
    },()=>{
     if(requestedView!==viewVersion)return;
     note("Jawaban terpotong. AI sedang menyusun ulang jawaban lengkap…");
    },label=>{
     if(requestedView!==viewVersion)return;
     liveStage=label;
     stopThinking.stage?.(label);
     note(label);
     if(liveCard?.isConnected&&liveText)drawLive();
    });
   }catch(error){
    if(liveTimer!==null){clearTimeout(liveTimer);liveTimer=null;}
    if(liveCard?.isConnected&&requestedView===viewVersion&&liveText){
     drawLive();liveCard.querySelector(".ary-ai-bubble").removeAttribute("aria-busy");
     const notice=document.createElement("small");notice.className="ary-ai-stream-interrupted";
     notice.textContent="Jawaban sementara: aliran terputus. Periksa riwayat untuk memastikan apakah jawaban tersimpan.";
     liveCard.append(notice);
    }else liveCard?.remove();
    throw error;
   }
   if(liveTimer!==null)clearTimeout(liveTimer);
   liveCard?.remove();
   if(requestedView===viewVersion){
    threadId=data.threadId;rememberThread(threadId);lastAnswer=data.message.content;
    pending.setMessageId?.(data.userMessageId,data.threadId);
    stopThinking();const localReply=data.localReply===true;
    const response=addMessage("assistant",lastAnswer,data.message.id,data.threadId,!liveDelivered&&!localReply,!!motionClaim);
    if(motionClaim&&data.ok===true&&!data.partial&&!localReply&&!data.artifact&&!data.mediaAction&&!data.mediaLookup
      &&data.message.role==="assistant"&&typeof data.message.id==="string"&&data.message.id
      &&typeof data.userMessageId==="string"&&data.userMessageId&&data.userMessageId!==data.message.id
      &&typeof data.threadId==="string"&&data.threadId&&(!requestedThread||requestedThread===data.threadId)){
     motionBridge.offer(motionClaim,lastAnswer,response,()=>requestedView===viewVersion&&threadId===data.threadId&&response.isConnected);
    }
    if(file&&!data.partial)window.ARYANZZFileWorkspace?.fileResult(file,lastAnswer,response);
    if(!motionClaim&&data.artifact?.kind==="text"&&!data.partial&&!file){
     const savedText=data.message.content,edit=document.createElement("button");
     edit.type="button";edit.className="ary-ai-download-link";edit.textContent="✎ Buka di editor";
     edit.addEventListener("click",()=>window.ARYANZZFileWorkspace?.applyAnswer(savedText));
     response.querySelector(".ary-ai-bubble")?.append(edit);
    }
    if(data.partial){const warning=document.createElement("small");warning.className="ary-ai-stream-interrupted";warning.textContent="Jawaban belum lengkap; ekspor otomatis dinonaktifkan.";response.append(warning);}
    if(creativePlan?.route==="chat-production-plan"||["sfx","vfx","3d"].includes(automatic?.kind)){
     const planNote=document.createElement("small");planNote.className="ary-ai-stream-interrupted";
     planNote.textContent="Rencana produksi saja — file media belum dibuat. "+(creativePlan?.blockers||["Generator khusus belum terhubung."]).join(", ");
     response.querySelector(".ary-ai-bubble")?.append(planNote);
    }else if(creativePlan?.intent==="website"){
     const planNote=document.createElement("small");planNote.className="ary-ai-live-stage";
     planNote.textContent="Source code dan preview dapat ditinjau; hosting/deployment belum dijalankan.";
     response.querySelector(".ary-ai-bubble")?.append(planNote);
    }
    if(outputFormat&&!data.partial){
     try{window.ARYANZZAutoArtifacts?.render?.(response,lastAnswer,outputFormat,text,true);}
     catch(error){note("Jawaban tersedia, tetapi file "+outputFormat.toUpperCase()+" belum bisa dibuat: "+String(error?.message||error),true);}
    }
    if(formulaPoster&&!data.partial){
     try{
      await window.ARYANZZFormulaPoster?.render(response,lastAnswer,text);
     }catch(error){note("Jawaban rumus tersedia, tetapi PNG gagal dibuat: "+String(error?.message||error),true);}
    }
    // Code is transferred to the existing builder, never executed or compiled
    // automatically. Users can review, play and explicitly request an APK build.
    const generatedCode=data.partial||motionClaim?null:codeArtifactFrom(lastAnswer);
    if(generatedCode){
     const imported=window.ARYANZZCodeToAPK?.importSource?.(generatedCode.code);
     const controls=document.createElement("div");controls.className="ary-ai-code-actions";
     const inspect=document.createElement("button");inspect.type="button";
     inspect.textContent=generatedCode.ext==="html"?"▶ Preview / Mainkan":"⌘ Review kode";
     inspect.addEventListener("click",()=>generatedCode.ext==="html"?previewCode(lastAnswer):toCodeToApk(lastAnswer));
     const android=document.createElement("button");android.type="button";android.textContent="↗ Lanjutkan ke Code to APK";
     android.addEventListener("click",()=>toCodeToApk(lastAnswer));
     controls.append(inspect,android);
     response.querySelector(".ary-ai-bubble")?.append(controls);
     if(imported)response.dataset.codeTransferred="true";
    }
    addVerifiedDataSummary(response,data.dataAnalysis,data.dataAnalysisExport);addAgentStatus(response,data.agent);addResearchStatus(response,data.research);addSources(response,data.sources);addToolSuggestions(response,data.toolSuggestions);updateCredits(data.credits);
    if(!liveDelivered&&!localReply)revealReply(response);else followLiveEdge();
    if(!motionClaim){
     if(data.mediaAction)void window.ARYANZZMediaChat?.execute?.(response,data.mediaAction);
     else if(!file&&!vision)window.ARYANZZMediaChat?.attach?.(response,text,data.mediaLookup||null);
    }
    // Keep the explicitly attached local file available for follow-up turns.
    // It stays in browser memory only and the user can remove it from the attachment chip.
    note((creativePlan?.route==="chat-production-plan"||["sfx","vfx","3d"].includes(automatic?.kind))?"Rencana produksi tersimpan. File media belum dibuat karena generator khusus belum terhubung.":creativePlan?.intent==="website"?"Kode website tersedia untuk ditinjau; belum di-host atau di-deploy.":data.mediaAction?"Perintah unduh "+data.mediaAction.format.toUpperCase()+" diproses · tanpa kredit AI chat.":
     data.mediaLookup?"Pencarian media berjalan · tanpa kredit AI chat.":
     data.partial?"Sebagian jawaban tersedia; minta 'lanjutkan' untuk detail berikutnya.":
     data.usingFallback?"Percakapan tersimpan. Mesin cadangan digunakan karena mesin utama tidak tersedia.":
     data.webSearched?"Jawaban dengan sumber internet tersimpan.":
     data.webUnavailable?"Jawaban tersimpan; pencarian online sedang tidak tersedia.":"Percakapan tersimpan.");
   await listThreads();
  }
 }
  progress?.complete();
  void wallet(true);
 }catch(error){
  if(requestedView===viewVersion){
   pending.remove();
   const refund=error.creditsRefunded?" Kredit sudah dikembalikan.":error.refundPending?
    " Pengembalian kredit belum terkonfirmasi; periksa saldo sebelum mencoba lagi.":"";
   const diagnosis=(video||voice||music)&&error.diagnosticCode?
    " Kode pemeriksaan: "+error.diagnosticCode+".":"";
   progress?.fail(error.message+diagnosis+refund);
   if(!prompt.value)prompt.value=text;
   note(error.code==="AI_MODEL_UNAVAILABLE"?
    (error.message):
    error.message+diagnosis+refund,true);
   if(voice)offerDeviceSpeech(voiceScript);
  }else{progress?.cancel();note("Permintaan sebelumnya gagal: "+error.message,true);}
  void wallet(true);
 }finally{stopThinking();setBusy(false);}
}
const escapeHtml=s=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
function exportFile(){
 if(!lastAnswer){note("Belum ada jawaban teks untuk dijadikan file.",true);return;}
 const kind=$("aryAiFileFormat").value;
 if(["pdf","docx","xlsx","pptx"].includes(kind)){
  try{
   const blob=window.ARYANZZAutoArtifacts?.create?.(lastAnswer,kind);
   if(!blob)throw Error("Modul ekspor belum tersedia.");
   const url=URL.createObjectURL(blob),link=document.createElement("a");
   link.href=url;link.download="aryanzz-ai-"+Date.now()+"."+kind;
   document.body.append(link);link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(url),30000);
   note("File "+kind.toUpperCase()+" asli dibuat untuk diunduh melalui Chrome.");
  }catch(error){note(String(error?.message||error),true);}
  return;
 }
 const format={txt:"text/plain",md:"text/markdown",csv:"text/csv",json:"application/json",html:"text/html"}[kind];
 if(!format)return;
 let body=lastAnswer;
 if(kind==="json"){try{JSON.parse(body);}catch{note("Jawaban belum valid sebagai JSON. Pilih TXT atau minta JSON valid.",true);return;}}
 if(kind==="html")body='<!doctype html><html lang="id"><meta charset="utf-8"><title>Shiro ARYANZZ</title><body><pre>'+escapeHtml(body)+'</pre></body></html>';
 const objectUrl=URL.createObjectURL(new Blob(["\ufeff",body],{type:format+";charset=utf-8"}));
 const a=document.createElement("a");a.href=objectUrl;a.download="aryanzz-ai-"+Date.now()+"."+kind;document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);note("File disiapkan untuk diunduh.");
}
function printPDF(){
 if(!lastAnswer){note("Belum ada jawaban untuk dicetak.",true);return;}
 const win=window.open("","_blank");if(!win){note("Izinkan pop-up untuk menyimpan sebagai PDF.",true);return;}
 win.document.open();win.document.write('<!doctype html><html lang="id"><meta charset="utf-8"><title>ARYANZZ AI</title><style>body{font:15px/1.6 system-ui;margin:40px}pre{white-space:pre-wrap;font:inherit}</style><h1>Shiro ARYANZZ</h1><pre>'+escapeHtml(lastAnswer)+"</pre></html>");
 win.document.close();win.focus();win.print();
}
async function remove(){
 if(!threadId||busy)return;
 if(!confirm("Hapus seluruh pesan dalam percakapan ini?"))return;
 try{await post("delete",{threadId});newChat();await listThreads();note("Percakapan berhasil dihapus.");}
 catch(e){note(e.message,true);}
}
async function showProfile(){
 try{
  const data=await api("profile");
  $("aryAiProfileNickname").value=data.persona?.displayName||"";
  $("aryAiProfileStyle").value="adaptive";
  applyShiroAvatar();
  membership=data.membership||membership;profileModeration=data.profileModeration||profileModeration;updateCredits(data.balance);
  $("aryAiSend").disabled=busy||!!moderation.blocked||!!profileModeration.blocked;
 }catch(e){note(e.message,true);}
 $("aryAiProfileDialog").hidden=false;toggleHistory(false);
}
async function saveProfile(){
 try{
  await post("profile",{displayName:$("aryAiProfileNickname").value,style:"adaptive"});
  $("aryAiProfileDialog").hidden=true;note("Preferensi gaya AI disimpan di akun.");
 }catch(e){note(e.message,true);void wallet(true);}
}
function refreshProviderOptions(){
 // Keep the actual provider options. Entitlements are enforced by server
 // and each option's disabled state is updated from providerStatus.
 const only=providerChoice.querySelector('option[value="auto"]');
 if(only){only.disabled=false;only.textContent="Shiro ARYANZZ · Terpadu";providerChoice.value="auto";}
 const permitted=!!membership.active||ownerGatewayAccess;
 const names={auto:"Shiro ARYANZZ · pilih jalur terbaik",aryanzz:"Shiro ARYANZZ · mesin internal",
  openai:"ChatGPT · OpenAI API",anthropic:"Claude · Anthropic API",
  gemini:"Gemini · Google API",groq:"GroqCloud · Groq API",
  xai:"Grok · xAI Responses API",openrouter:"OpenRouter · model terkonfigurasi",
  dola:"Dola AI · belum ada API resmi terverifikasi",ensemble:"Gabungan AI · cek silang 2 model"};
 const actual=accountProviders.filter(x=>providers[x]===true);
 const ensembleAllowed=actual.filter(x=>x!=="aryanzz").length>=2;
 for(const opt of providerChoice.options){
  const configured=providers[opt.value]===true;
  const isExternal=!["auto","aryanzz"].includes(opt.value);
  const allowed=opt.value==="auto"?actual.length>0:
   opt.value==="ensemble"?ensembleAllowed:actual.includes(opt.value);
  const restrictedLabel=isExternal&&!permitted?" · tersambung, perlu Owner/Member":"";
  opt.disabled=!configured||!allowed;
  opt.textContent=(names[opt.value]||opt.value)+(!configured?" · API belum terhubung":
   !allowed?restrictedLabel:"");
 }
 if(providerChoice.selectedOptions[0]?.disabled)providerChoice.value=providers.auto?"auto":"aryanzz";
 const external=["openai","anthropic","gemini","groq","xai","openrouter"].filter(p=>providers[p]);
 const providerNames=external.map(p=>({openai:"ChatGPT API",anthropic:"Claude",gemini:"Gemini",groq:"GroqCloud",xai:"Grok / xAI",openrouter:"OpenRouter"}[p]));
 const availability=$("aryAiProviderAvailability");
 if(availability)availability.textContent=providerNames.length?
  "Penyedia dikonfigurasi: "+providerNames.join(", ")+". Aktif untuk akun ini: "+
   actual.filter(x=>x!=="aryanzz").join(", ")+". Mode gabungan memakai 2 model, bukan menggabungkan jaringan saraf.":
  "API eksternal belum terhubung. Tambahkan secret provider resmi di Cloudflare Worker.";
 const noteEl=$("aryAiProviderNote");
 if(noteEl)noteEl.textContent="Shiro memakai satu identitas dan memilih provider resmi yang benar-benar tersambung. ChatGPT/OpenAI, Claude, Gemini, GroqCloud, Grok/xAI dan OpenRouter memakai API serta tagihan masing-masing. Grok Web Search, X Search dan Code Interpreter hanya aktif setelah XAI_TOOLS_ENABLED diaktifkan pemilik. Pembuatan gambar Grok memerlukan XAI_IMAGE_ENABLED, sedangkan video Grok memerlukan XAI_VIDEO_ENABLED dan hanya tersedia untuk Owner. Dola belum dihubungkan karena dokumentasi developer API resminya belum terverifikasi.";
 const media=$("aryAiExternalImageStatus");
 if(media)media.textContent=ownerExternalImages?
  "Untuk Owner, gambar dapat memakai OpenAI Images atau Grok. Video, suara dan musik memakai generator media tersendiri.":
  "Gambar, video, voice MP3 dan musik memakai generator yang benar-benar aktif; penyedia teks tidak otomatis membuat MP4.";
}
const gatewayStatus=(text,error=false)=>{
 const el=$("aryAiGatewaySettingsStatus");el.textContent=String(text||"");el.dataset.error=error?"true":"false";
};
function closeGatewaySettings(){
 settingsDialog.hidden=true;
 $("aryAiKeyReveal").value="";$("aryAiKeyRevealWrap").hidden=true;
}
async function refreshGatewayKeys(){
 const data=await api("gateway/keys");
 providers=data.providers||providers;refreshProviderOptions();
 $("aryAiKeyOwnerArea").hidden=false;$("aryAiOwnerLoginInfo").hidden=true;
 const list=$("aryAiKeyList");list.replaceChildren();
 for(const item of data.keys||[]){
  const row=document.createElement("div");row.className="ary-ai-key-row";
  const desc=document.createElement("span");
  desc.textContent=item.name+" · "+item.prefix+"… · "+(item.revoked?"Dicabut":item.dailyUsed+"/"+item.dailyLimit+" permintaan hari ini");
  row.append(desc);
  if(!item.revoked){
   const revoke=document.createElement("button");revoke.type="button";revoke.className="ary-ai-key-revoke";
   revoke.textContent="Cabut kunci";revoke.setAttribute("aria-label","Cabut API key "+item.name);
   revoke.addEventListener("click",async()=>{
    if(!confirm("Cabut API key "+item.name+"? Aplikasi yang memakainya akan berhenti terhubung."))return;
    revoke.disabled=true;
    try{await post("gateway/keys",{action:"revoke",id:item.id});
     gatewayStatus("API key berhasil dicabut.");await refreshGatewayKeys();}
    catch(error){gatewayStatus(error.message,true);revoke.disabled=false;}
   });row.append(revoke);
  }
  list.append(row);
 }
 if(!(data.keys||[]).length)list.textContent="Belum ada API key ARYANZZ.";
}
async function openGatewaySettings(){
 settingsDialog.hidden=false;gatewayStatus("");
 try{
  const settings=await api("settings");
  ownerGatewayAccess=!!settings.gatewayOwner;ownerExternalImages=!!settings.externalImageAvailable;
  providers=settings.providers||providers;
  accountProviders=Array.isArray(settings.allowedProviders)?settings.allowedProviders:accountProviders;
  refreshProviderOptions();
  const registered=!!window.aryanzzAuthUser&&window.aryanzzAuthUser.role!=="guest"&&!window.aryanzzAuthUser.localOnly;
  $("aryAiOwnerLoginInfo").hidden=registered;
  if(registered)await refreshGatewayKeys();
  else{
   $("aryAiKeyOwnerArea").hidden=true;
   gatewayStatus("API key pribadi tersedia setelah pendaftaran atau login akun ARYANZZ.");
  }
 }catch(error){
  $("aryAiKeyOwnerArea").hidden=true;$("aryAiOwnerLoginInfo").hidden=false;
  gatewayStatus("Status akun/pengaturan belum bisa diperiksa: "+error.message,true);
 }
}
async function createGatewayKey(){
 const button=$("aryAiKeyCreate");button.disabled=true;
 try{
  const data=await api("gateway/keys",{method:"POST",body:JSON.stringify({name:$("aryAiKeyName").value||"Aplikasi ARYANZZ"})});
  $("aryAiKeyReveal").value=data.key;$("aryAiKeyRevealWrap").hidden=false;
  gatewayStatus("Kunci berhasil dibuat. Salin sekali lalu simpan di secret manager aplikasi, bukan JavaScript publik.");
  await refreshGatewayKeys();
 }catch(error){gatewayStatus(error.message,true);}finally{button.disabled=false;}
}
form.addEventListener("submit",event=>{event.preventDefault();void send(event.isTrusted);});
document.addEventListener("aryanzz:file-ready",()=>{
 if(busy){note("File siap, tetapi AI masih memproses permintaan sebelumnya. Kirim setelah selesai.",true);return;}
 note("File siap. Tekan Kirim untuk mulai.");
});
prompt.addEventListener("keydown",event=>{if(event.key==="Enter"&&(event.ctrlKey||event.metaKey)&&!event.isComposing){event.preventDefault();void send(event.isTrusted);}});
prompt.addEventListener("input",()=>{prompt.style.height="40px";prompt.style.height=Math.min(prompt.scrollHeight,105)+"px";updateCost();});
mode.addEventListener("change",()=>{mode.value="chat";buildChoices();});
videoDuration?.addEventListener("change",updateCost);
videoRatio?.addEventListener("change",updateCost);
modelChoice.addEventListener("change",()=>{preferencesLoaded=true;buildChoices();renderModelPicker();updateCredits(credits);updateCost();void saveAiSettings();});
window.addEventListener("aryanzz:ai-wallet-updated",renderModelPicker);
window.addEventListener("aryanzz:membership-updated",()=>setTimeout(renderModelPicker,100));
modelTrigger?.addEventListener("click",()=>openModelPicker(modelMenu?.hidden===true));
document.addEventListener("pointerdown",event=>{
 if(modelMenu&&!modelMenu.hidden&&!modelPicker?.contains(event.target))closeModelPicker();
});
document.addEventListener("keydown",event=>{
 if(event.key==="Escape"&&modelMenu&&!modelMenu.hidden){closeModelPicker();modelTrigger?.focus();}
});
providerChoice.addEventListener("change",()=>{updateCost();void saveAiSettings();});
$("aryAiProviderSave").addEventListener("click",()=>void saveAiSettings());
$("aryAiSettingsOpen").addEventListener("click",()=>void openGatewaySettings());
$("aryAiSettingsClose").addEventListener("click",closeGatewaySettings);
$("aryAiKeyCreate").addEventListener("click",()=>void createGatewayKey());
$("aryAiKeyCopy").addEventListener("click",()=>{const value=$("aryAiKeyReveal").value;
 if(value&&navigator.clipboard?.writeText)navigator.clipboard.writeText(value).then(()=>gatewayStatus("Kunci disalin."),()=>gatewayStatus("Salin manual dari kotak kunci.",true));});

effortChoice.addEventListener("change",()=>{updateCost();void saveAiSettings();});
window.addEventListener("aryanzz:membership-updated",()=>{void wallet(true);});
// A long-open tab must not keep displaying an expired temporary MAX entitlement.
const trialExpiredInView=()=>membership.testOnly&&Date.now()>=Number(membership.expiresAt||0);
setInterval(()=>{
 if(!root.classList.contains("active"))return;
 if(trialExpiredInView()){void wallet(true);return;}
 if(!busy&&!membership.active)updateCost();
},30000);
document.addEventListener("visibilitychange",()=>{
 if(!document.hidden&&root.classList.contains("active")&&trialExpiredInView())void wallet(true);
});
$("aryAiHistoryToggle").addEventListener("click",()=>toggleHistory(!root.classList.contains("ai-history-open")));
$("aryAiShade").addEventListener("click",()=>toggleHistory(false));
$("aryAiNew").addEventListener("click",newChat);$("aryAiNewTop").addEventListener("click",newChat);
$("aryAiDelete").addEventListener("click",()=>void remove());
$("aryAiSelectAll")?.addEventListener("click",()=>{
 selectAllHistory=!selectAllHistory;
 selectedThreadIds=selectAllHistory?new Set(threadRows.map(x=>x.id)):new Set();
 threadList.querySelectorAll(".ary-ai-thread-select").forEach(x=>{x.checked=selectAllHistory;});
 updateThreadSelection();
});
$("aryAiDeleteSelected")?.addEventListener("click",()=>void deleteSelectedThreads());
const openMembership=()=>{if(typeof window.aryanzzShowPanel==="function")window.aryanzzShowPanel("membership");};
$("aryAiBuyCredits").addEventListener("click",openMembership);
$("aryAiTierUpgrade")?.addEventListener("click",openMembership);
$("aryAiProfileTopUp").addEventListener("click",openMembership);
$("aryAiProfileOpen").addEventListener("click",()=>void showProfile());
$("aryAiProfileClose").addEventListener("click",()=>{$("aryAiProfileDialog").hidden=true;});
$("aryAiProfileSave").addEventListener("click",()=>void saveProfile());
$("aryAiAvatarFile").addEventListener("change",async event=>{
 const file=event.currentTarget.files?.[0];if(!file)return;
 try{const encoded=await encodeShiroAvatar(file);await post("profile/avatar-check",{image:encoded});localStorage.setItem(SHIRO_AVATAR_STORAGE_KEY,encoded);applyShiroAvatar(encoded);note("Foto profil Shiro lolos pemeriksaan dan disimpan di perangkat ini.");}
 catch(error){note(error.message||"Foto Shiro tidak dapat diperbarui.",true);void wallet(true);}
 finally{event.currentTarget.value="";}
});
$("aryAiAvatarReset").addEventListener("click",()=>{try{localStorage.removeItem(SHIRO_AVATAR_STORAGE_KEY);applyShiroAvatar("");note("Avatar awal Shiro dipulihkan.");}catch{note("Avatar tidak dapat diubah pada penyimpanan browser ini.",true);}});
window.addEventListener("aryanzz:shiro-avatar-selected",async event=>{
 const value=String(event.detail?.dataUrl||"");
 const prefix="data:image/jpeg;base64,";
 if(!value.startsWith(prefix)||value.length>600000||!/^[A-Za-z0-9+/=]+$/.test(value.slice(prefix.length))){
  note("Avatar Shiro tidak valid atau terlalu besar.",true);return;
 }
 try{
  await post("profile/avatar-check",{image:value});
  localStorage.setItem(SHIRO_AVATAR_STORAGE_KEY,value);
  applyShiroAvatar(value);
  note("Avatar Shiro lolos pemeriksaan dan diterapkan pada perangkat ini.");
 }catch{note("Avatar Shiro gagal melewati pemeriksaan atau penyimpanan penuh; foto tidak diterapkan.",true);void wallet(true);}
});
$("aryAiExport").addEventListener("click",exportFile);$("aryAiPrint").addEventListener("click",printPDF);
$("aryAiSaveCode").addEventListener("click",()=>downloadCode());
$("aryAiRunCode").addEventListener("click",()=>previewCode());
$("aryAiToApk").addEventListener("click",()=>toCodeToApk());
$("aryAiPreviewClose").addEventListener("click",closeCodePreview);
$("aryAiToolsToggle").addEventListener("click",()=>toggleTools($("aryAiPlugins").hidden));
$("aryAiToolsClose").addEventListener("click",()=>toggleTools(false));
$("aryAiAdvanced").addEventListener("toggle",()=>{if($("aryAiAdvanced").open)toggleTools(false);});
document.addEventListener("aryanzz:panel-opened",event=>{
 if(event.detail?.panelId==="aiStudio"){void listThreads().catch(e=>note(e.message,true));void wallet(true);}
 else{toggleHistory(false);toggleTools(false);closeModelPicker();$("aryAiAdvanced").open=false;closeCodePreview();$("aryAiProfileDialog").hidden=true;closeGatewaySettings();}
});
async function init(){
 applyShiroAvatar();initTools();showEmpty();updateCost();
 try{
  if(!window.aryanzzAuthUser){
   await fetch("/api/auth/guest/bootstrap",{credentials:"same-origin",cache:"no-store"}).catch(()=>null);
  }
  const info=await api("status");if(!info.ready){note("Layanan AI belum terhubung.",true);return;}
  providers=info.providers||providers;refreshProviderOptions();
  localVisualOnly=info.localVisualOnly!==false;videoEnabled=info.videoEnabled===true;voiceEnabled=info.voiceEnabled===true;musicEnabled=info.musicEnabled===true;
  await Promise.all([listThreads(),wallet(true),window.ARYANZZ_loadToolConfig?.().catch(()=>null)]);
  const previous=rememberedThread();
  if(previous&&threadRows.some(row=>row.id===previous))await openThread(previous);
  note(moderation.blocked?"AI ditangguhkan sementara. Periksa detail peringatan melalui profil.":"Siap membantu.",!!moderation.blocked);
 }catch(e){note(e.message,true);}
}
const startStudio=async()=>{
 try{await Promise.allSettled([window.aryanzzAuthReady,window.aryanzzGuestReady].filter(Boolean));}
 catch{}
 await init();
};
if(document.readyState==="complete")void startStudio();
else document.addEventListener("DOMContentLoaded",()=>void startStudio(),{once:true});
})();