/*
 * Shiro Creative Intelligence: deterministic intent routing, capability truth,
 * production plans and final-artifact checks. This module never runs a model,
 * spends credits, downloads remote URLs or executes model-authored tools.
 */
const CHAT_KEYS=["OPENAI_API_KEY","ANTHROPIC_API_KEY","GEMINI_API_KEY","GROQ_API_KEY","XAI_API_KEY","OPENROUTER_API_KEY"];
const safe=(value,max=180)=>String(value??"").replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,max);
const externalEnabled=env=>env?.ARYANZZ_EXTERNAL_AI_ENABLED==="true";
const chatReady=env=>typeof env?.AI?.run==="function"||
 (externalEnabled(env)&&CHAT_KEYS.some(key=>!!String(env[key]||"").trim()));
const imageReady=env=>typeof env?.AI?.run==="function"||
 (externalEnabled(env)&&env.ARYANZZ_EXTERNAL_IMAGE_ENABLED==="true"&&!!String(env.OPENAI_API_KEY||"").trim())||
 (externalEnabled(env)&&env.XAI_IMAGE_ENABLED==="true"&&!!String(env.XAI_API_KEY||"").trim());
const videoReady=env=>env?.ARYANZZ_LOCAL_VISUAL_ONLY!=="true"&&(
 (typeof env?.AI?.run==="function"&&env.ARYANZZ_VIDEO_ENABLED==="true")||
 (externalEnabled(env)&&env.XAI_VIDEO_ENABLED==="true"&&!!String(env.XAI_API_KEY||"").trim()));
const voiceReady=env=>typeof env?.AI?.run==="function"&&env.ARYANZZ_VOICE_ENABLED==="true";
const musicReady=env=>typeof env?.AI?.run==="function"&&env.ARYANZZ_MUSIC_ENABLED==="true";
const videoStitchReady=env=>{
 try{
  const url=new URL(String(env?.SCRAPR_BRIDGE_URL||"").trim());
  return url.protocol==="https:"&&!url.username&&!url.password&&!url.port&&url.pathname==="/"&&!url.search&&!url.hash&&
   String(env?.SCRAPR_BRIDGE_TOKEN||"").trim().length>=24;
 }catch{return false;}
};

export function creativeCapabilities(env={}){
 const entries=[
  {id:"image",name:"Image generation",status:imageReady(env)?"configured":"unconfigured",route:"/api/ai/image",output:"PNG/JPEG/WebP",description:"Generate or edit images; actual dimensions and file signature are checked."},
  {id:"video",name:"AI video generation",status:videoReady(env)?"configured":env.ARYANZZ_LOCAL_VISUAL_ONLY==="true"?"disabled":"unconfigured",route:"/api/ai/video",output:"MP4",longVideoStitchAvailable:videoStitchReady(env),description:"Provider clips up to 15 seconds per segment; long MP4 jobs use up to 8 segments and the authenticated Railway FFmpeg bridge when configured."},
  {id:"voice",name:"Voice-over TTS",status:voiceReady(env)?"configured":"unconfigured",route:"/api/ai/voice",output:"MP3",description:"Narration and TTS require the owner-enabled voice provider."},
  {id:"music",name:"Original music",status:musicReady(env)?"configured":"unconfigured",route:"/api/ai/music",output:"MP3",description:"Original 30-second composition; not a catalogue of existing songs."},
  {id:"animation",name:"Local animation",status:"partial",route:"browser-local",output:"MP4/WebM",description:"Limited browser-side motion patterns; not general AI animation."},
  {id:"sfx",name:"Procedural sound effects",status:"implemented",route:"browser-local-sfx",output:"WAV · PCM 16-bit stereo",description:"Generate layered procedural sound effects locally in the browser and validate the RIFF/WAVE output; this is synthesis, not recorded or neural sound."},
  {id:"vfx",name:"Procedural VFX clips",status:"implemented",route:"browser-local-vfx",output:"WebM/MP4 · silent effect clip",description:"Generate standalone procedural 2D effect clips locally; no footage tracking, compositing or film-grade VFX pipeline."},
  {id:"3d",name:"3D modeling and rendering",status:"partial",route:"chat-production-plan",output:"3D scene specification",description:"Can produce scene specifications and prototype code; no production 3D render service is connected to chat."},
  {id:"website",name:"Website and app builder",status:chatReady(env)?"configured":"unconfigured",route:"chat-code",output:"Source files/preview",description:"Generate and review source code; hosting and deployment remain separate."},
  {id:"code",name:"Programming",status:chatReady(env)?"configured":"unconfigured",route:"chat-code",output:"Source code",description:"Code generation and explanation; execution must use a separate sandbox."},
  {id:"document",name:"Document export",status:"implemented",route:"browser-export",output:"PDF/DOCX/TXT/MD",description:"Browser-side file export from completed text."},
  {id:"spreadsheet",name:"Spreadsheet export",status:"implemented",route:"browser-export",output:"XLSX/CSV",description:"Browser-side table export; formulas are not executed by the exporter."},
  {id:"presentation",name:"Presentation export",status:"implemented",route:"browser-export",output:"PPTX",description:"Editable slide export from structured slide content."},
  {id:"audio-edit",name:"Audio editing",status:"partial",route:"local-tools",output:"Audio file",description:"Local playback and selected conversion tools; no universal mastering engine."}
 ];
 return entries.map(item=>({...item,liveVerified:false}));
}

const question=/^(?:(?:tolong|coba|please)\s+)?(?:apa|apakah|bagaimana|gimana|kenapa|mengapa|jelaskan|terangkan|cara|tutorial|panduan|contoh|ide|rencana|analisis|bandingkan|what|why|how|explain|show\s+me)\b/i;
const negative=/^(?:(?:tolong|coba|please)\s+)?(?:jangan|tidak|bukan|tanpa|don't|do\s+not)\b/i;
const quoted=/^[\x60"'“‘>]/;
const action=/^(?:(?:(?:aku|saya|gue|gua|gw|kami|i)\s+(?:mau|ingin|pengen|pingin|pengin|butuh|minta|want|need)(?:\s+to)?\s+)?(?:(?:tolong|coba|mohon|please|bisa|bisakah)\s+){0,3})(?:buatkan|buatin|buat|bikin(?:kan|in)?|hasilkan|ciptakan|generate|render|desainkan|desain|edit|ubah|jadikan|create|make|draw|build|develop|produce)\b/i;
const actionlessVoice=/^(?:(?:tolong|coba|please)\s+)?(?:bacakan|ucapkan|narasikan|suarakan|read\s+aloud)\b/i;
function requestedDuration(text){
 const t=String(text||"");
 const m=t.match(/(?:^|\D)(\d{1,3})\s*(?:menit|minutes?|min)(?!\w)/i);
 if(m){const tail=t.slice(m.index+m[0].length).match(/^\s*(?:dan\s+)?(\d{1,3})\s*(?:detik|seconds?|secs?)(?!\w)/i);return Number(m[1])*60+(tail?Number(tail[1]):0);}
 const clocks=[...t.matchAll(/\b(\d{1,2}):(\d{2})\b/g)].filter(x=>!["9:16","16:9"].includes(x[0]));
 if(clocks.length)return Number(clocks[0][1])*60+Number(clocks[0][2]);
 const s=t.match(/(?:^|\D)(\d{1,3})\s*(?:detik|seconds?|secs?)(?!\w)/i);
 return s?Number(s[1]):null;
}
export function classifyCreativeIntent(prompt){
 const text=safe(prompt,4500);
 if(!text||question.test(text)||negative.test(text)||quoted.test(text))return null;
 const voiceRead=actionlessVoice.test(text);
 const match=action.exec(text);
 if(!voiceRead&&!match)return null;
 const request=voiceRead?text:text.slice(match[0].length).trim();
 const value=(request||text).toLowerCase();
 const pick=(id,output)=>({id,output,request:safe(request||text,1200),durationSeconds:id==="video"?requestedDuration(text):null});
 if(/\b(?:sound\s*effects?|sfx|efek\s+suara|suara\s+efek|foley|ambience|audio\s+effect)\b/i.test(value))return pick("sfx","Audio file");
 if(/\b(?:visual\s*effects?|vfx|efek\s+visual|compositing|composite|green\s*screen)\b/i.test(value))return pick("vfx","Effect plan/code");
 if(/\b(?:model\s*3d|3d\s+model|objek\s+3d|scene\s*3d|karakter\s*3d|render\s*3d|mesh|rigging|textur(?:e|ing))\b/i.test(value))return pick("3d","3D scene specification");
 if(/\b(?:voice[\s-]*over|tts|text.to.speech|narasi\s*(?:mp3|audio)|suara\s*narasi|audio\s*narasi|bacakan|ucapkan|narasikan|suarakan)\b/i.test(value))return pick("voice","MP3");
 if(/\b(?:musik|lagu|music|song|jingle|backsound|instrumental|komposisi\s*musik)\b/i.test(value))return pick("music","MP3");
 if(/\b(?:video|mp4|film\s*pendek|shorts|reels|klip|animasi|animation)\b/i.test(value))return pick("video","MP4");
 if(/\b(?:gambar|foto|potret|ilustrasi|poster|logo|stiker|avatar|image|picture|drawing|lukisan|wallpaper|thumbnail|cover|banner|infografis|diagram|flowchart)\b/i.test(value))return pick("image","PNG/JPEG/WebP");
 if(/\b(?:website|web\s*app|landing\s*page|situs|aplikasi\s*web|dashboard\s*web|mobile\s*app|aplikasi\s*android)\b/i.test(value))return pick("website","Source files/preview");
 if(/\b(?:presentasi|slide|powerpoint|pptx|deck)\b/i.test(value))return pick("presentation","PPTX");
 if(/\b(?:spreadsheet|excel|xlsx|csv|tabel\s*data)\b/i.test(value))return pick("spreadsheet","XLSX/CSV");
 if(/\b(?:dokumen|document|laporan|proposal|surat|pdf|docx)\b/i.test(value))return pick("document","PDF/DOCX");
 if(/\b(?:program|kode|coding|script|game|aplikasi|software|api)\b/i.test(value))return pick("code","Source code");
 if(/\b(?:mixing|mastering|edit\s*audio|potong\s*audio|gabung\s*audio|noise\s*reduction|equalizer)\b/i.test(value))return pick("audio-edit","Audio file");
 return null;
}

const step=(id,label,status="ready",blocker=null)=>({id,label,status,...(blocker?{blocker}:{})});
export function buildCreativePlan(prompt,env={},options={}){
 const intent=classifyCreativeIntent(prompt);
 if(intent?.id==="video"&&intent.durationSeconds===null&&Number.isInteger(options.duration)&&options.duration>0)intent.durationSeconds=Math.min(7200,options.duration);
 if(!intent)return {recognized:false,route:"chat",status:"not_creative",execution:"not_started",steps:[],blockers:[]};
 const catalog=creativeCapabilities(env),cap=catalog.find(item=>item.id===intent.id);
 const ready=cap?.status==="configured"||cap?.status==="implemented";
 let route=cap?.route||"chat-production-plan",execution=ready?"ready":"plan_only",status=cap?.status||"planned";
 const steps=[],blockers=[];
 const addBlock=(code,label)=>{blockers.push(code);steps.push(step(code.toLowerCase(),label,"blocked",code));};
 if(intent.id==="image"){
  steps.push(step("prepare-image","Siapkan prompt, rasio dan referensi"));
  if(ready)steps.push(step("render-image","Render gambar melalui provider yang aktif"));
  else addBlock("AI_IMAGE_PROVIDER_MISSING","Generator gambar belum dikonfigurasi");
  steps.push(step("verify-image","Verifikasi signature dan dimensi gambar",ready?"ready":"blocked",ready?null:"AI_IMAGE_PROVIDER_MISSING"));
  steps.push(step("save-image","Simpan hasil ke percakapan dan sediakan unduhan",ready?"ready":"blocked",ready?null:"AI_IMAGE_PROVIDER_MISSING"));
 }else if(intent.id==="video"){
  const seconds=intent.durationSeconds;
  const segments=seconds?Math.ceil(seconds/15):1;
  const durationAllowed=!seconds||seconds<=120;
  const videoReady=ready&&durationAllowed;
  steps.push(step("storyboard","Susun alur adegan dan kontinuitas"));
  if(!durationAllowed){
   addBlock("AI_VIDEO_DURATION_LIMIT_EXCEEDED","Durasi video gabungan maksimal 120 detik pada jalur FFmpeg saat ini");
   status="blocked";execution="blocked";
  }else if(videoReady)steps.push(step("render-video","Render klip melalui provider yang aktif"));
  else addBlock("AI_VIDEO_PROVIDER_MISSING","Generator video belum dikonfigurasi atau dinonaktifkan");
  if(durationAllowed&&seconds&&seconds>15){
   steps.push(step("split-scenes","Bagi durasi menjadi "+segments+" segmen maksimal 15 detik",videoReady?"ready":"blocked",videoReady?null:"AI_VIDEO_PROVIDER_MISSING"));
   if(videoReady&&cap?.longVideoStitchAvailable){
    steps.push(step("stitch-video","Gabungkan "+segments+" segmen dengan FFmpeg bridge","ready"));
   }else{
    addBlock("AI_VIDEO_STITCH_UNAVAILABLE","Authenticated FFmpeg bridge belum terhubung atau belum dikonfigurasi");
    status=videoReady?"partial":status;execution=videoReady?"partial":execution;
   }
  }
  const verifyBlocker=!durationAllowed?"AI_VIDEO_DURATION_LIMIT_EXCEEDED":!ready?"AI_VIDEO_PROVIDER_MISSING":null;
  steps.push(step("verify-video","Periksa tautan HTTPS dan respons media",videoReady?"ready":"blocked",videoReady?null:verifyBlocker));
  const canExport=videoReady&&(!seconds||seconds<=15||cap?.longVideoStitchAvailable);
  const exportBlocker=!durationAllowed?"AI_VIDEO_DURATION_LIMIT_EXCEEDED":!ready?"AI_VIDEO_PROVIDER_MISSING":"AI_VIDEO_STITCH_UNAVAILABLE";
  steps.push(step("export-mp4","Sediakan MP4 hasil akhir",canExport?"ready":"blocked",canExport?null:exportBlocker));
 }else if(intent.id==="voice"){
  steps.push(step("write-narration","Susun naskah voice-over"));
  if(ready)steps.push(step("synthesize-voice","Sintesis suara dan MP3"));
  else addBlock("AI_VOICE_PROVIDER_MISSING","Provider TTS belum diaktifkan");
  steps.push(step("verify-audio","Verifikasi URL HTTPS dan respons audio",ready?"ready":"blocked",ready?null:"AI_VOICE_PROVIDER_MISSING"));
 }else if(intent.id==="music"){
  if(ready)steps.push(step("compose-music","Buat komposisi musik original"));
  else addBlock("AI_MUSIC_PROVIDER_MISSING","Provider musik original belum diaktifkan");
  steps.push(step("verify-audio","Verifikasi URL HTTPS dan respons audio",ready?"ready":"blocked",ready?null:"AI_MUSIC_PROVIDER_MISSING"));
 }else if(intent.id==="sfx"){
  route="browser-local-sfx";status="implemented";execution="ready";
  steps.push(step("select-sfx-layers","Pilih layer efek suara berdasarkan prompt"));
  steps.push(step("synthesize-sfx","Sintesis efek suara secara lokal dengan Web Audio"));
  steps.push(step("encode-wav","Encode PCM 16-bit stereo menjadi WAV"));
  steps.push(step("verify-wav","Periksa RIFF/WAVE header dan ukuran file"));
  steps.push(step("download-wav","Sediakan audio player dan unduhan WAV"));
 }else if(intent.id==="vfx"){
  route="browser-local-vfx";status="implemented";execution="ready";
  steps.push(step("select-vfx","Pilih preset efek visual prosedural"));
  steps.push(step("render-vfx","Render frame efek pada canvas lokal"));
  steps.push(step("record-vfx","Rekam canvas menjadi WebM/MP4 tanpa audio"));
  steps.push(step("verify-vfx","Validasi signature container video"));
  steps.push(step("download-vfx","Sediakan player dan unduhan klip efek"));
 }else if(intent.id==="3d"){
  route="chat-production-plan";status="partial";execution="plan_only";
  steps.push(step("specify-3d-scene","Susun mesh, material, rig, lighting, camera dan animation spec","planned"));
  addBlock("AI_3D_RENDERER_NOT_INTEGRATED","Renderer 3D prototipe belum terintegrasi ke chat produksi");
 }else if(intent.id==="animation"){
  route="browser-local";status="partial";execution="plan_only";
  steps.push(step("plan-motion","Susun gerak, durasi dan kamera","planned"));
  addBlock("AI_ANIMATION_GENERAL_NOT_AVAILABLE","Animasi lokal hanya mendukung pola terbatas; bukan generator animasi umum");
 }else if(["website","code"].includes(intent.id)){
  route="chat-code";status=chatReady(env)?"configured":"unconfigured";execution=chatReady(env)?"ready":"unavailable";
  steps.push(step("plan-project","Susun struktur proyek dan kebutuhan"));
  if(chatReady(env))steps.push(step("generate-source","Hasilkan source code untuk ditinjau"));
  else addBlock("AI_CHAT_PROVIDER_MISSING","Provider chat belum tersedia");
  steps.push(step("preview-build","Preview/build membutuhkan runtime terpisah","planned"));
  steps.push(step("deploy","Hosting dan deployment tidak dilakukan oleh chat","blocked","DEPLOYMENT_NOT_REQUESTED"));
 }else if(["document","spreadsheet","presentation"].includes(intent.id)){
  route="chat-local-export";status="implemented";execution="ready";
  steps.push(step("generate-content","Susun konten terstruktur"));
  steps.push(step("export-file","Ekspor berkas di browser"));
  if(intent.id==="spreadsheet")steps.push(step("validate-formulas","Formula tidak dieksekusi oleh exporter","planned"));
 }else if(intent.id==="audio-edit"){
  route="local-tools";status="partial";execution="plan_only";
  steps.push(step("inspect-audio","Periksa metadata dan format audio","planned"));
  addBlock("AI_AUDIO_MASTERING_NOT_AVAILABLE","Pipeline mastering universal belum terhubung");
 }
 return {
  recognized:true,intent:intent.id,requestedOutput:intent.output,route,status,execution,
  planOnly:execution!=="ready",durationSeconds:intent.durationSeconds,
  steps,blockers:[...new Set(blockers)],liveVerified:false,
  note:execution==="ready"?"Jalur eksekusi terkonfigurasi; hasil tetap harus diverifikasi setelah proses.":"Ini rencana kemampuan, bukan file yang sudah dibuat."
 };
}

function decodePrefix(base64,count=16){
 if(typeof base64!=="string"||base64.length<8||base64.length>12*1024*1024||base64.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))
  throw Error("AI_CREATIVE_ARTIFACT_INVALID");
 const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
 const bytes=[];let buffer=0,bits=0;
 for(let i=0;i<base64.length&&bytes.length<count;i++){
  const char=base64[i];if(char==="=")break;
  const value=alphabet.indexOf(char);if(value<0)throw Error("AI_CREATIVE_ARTIFACT_INVALID");
  buffer=(buffer<<6)|value;bits+=6;
  if(bits>=8){bits-=8;bytes.push((buffer>>bits)&255);}
 }
 return Uint8Array.from(bytes);
}
export function verifyCreativeArtifact(kind,artifact={}){
 const fail=()=>{throw Object.assign(new Error("AI_CREATIVE_ARTIFACT_INVALID"),{code:"AI_CREATIVE_ARTIFACT_INVALID"});};
 if(kind==="image"){
  let bytes;try{bytes=decodePrefix(artifact.base64);}catch{fail();}
  const png=bytes.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
  const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
  const webp=bytes.length>=12&&String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP";
  const actual=png?"image/png":jpeg?"image/jpeg":webp?"image/webp":null;
  if(!actual||actual!==String(artifact.mimeType||"").toLowerCase())fail();
  if(artifact.dimensionsVerified===true&&(!Number.isInteger(artifact.actualDimensions?.width)||!Number.isInteger(artifact.actualDimensions?.height)||artifact.actualDimensions.width<1||artifact.actualDimensions.height<1))fail();
  return {verified:true,kind,format:artifact.format||actual.split("/")[1],mimeType:actual,verificationLevel:"file-signature"+(artifact.dimensionsVerified?"-and-dimensions":"")};
 }
 if(kind==="audio"||kind==="video"){
  let url;try{url=new URL(String(artifact.url||""));}catch{fail();}
  if(url.protocol!=="https:"||url.username||url.password||artifact.probeOk!==true)fail();
  const format=kind==="video"?"mp4":"mp3";
  return {verified:true,kind,format,contentType:safe(artifact.contentType||"unknown",80),verificationLevel:"https-media-response-probe"};
 }
 fail();
}
