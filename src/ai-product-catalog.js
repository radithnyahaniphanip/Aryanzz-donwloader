/* Single source of truth for the ARYANZZ model, capability and upgrade guide.
 * Catalog status is descriptive; it never grants access or proves live inference.
 */
import {
 AI_PROFILES,AI_EFFORTS,BASIC_EFFORT,AI_PLAN_MODELS,publicAiCatalog,
 profileOf,effortOf,canUseProfile,canUseChatEffort,featuredAiProfile,modelCapabilityGuide
} from "./ai-models.js";
import {capabilityCatalog} from "./ai-capability-registry.js";
import {PLANS} from "./membership-store.js";

const PERIODS=["weekly","monthly","yearly"];
const PERIOD_LABEL={free:"Gratis",weekly:"Mingguan",monthly:"Bulanan",yearly:"Tahunan"};
const TIER_LABEL={free:"Gratis",starter:"Starter",pro:"Pro",ultra:"Ultra",max:"Max"};
const EFFORT_SHORT={basic:"D",low:"L",medium:"M",high:"H",extreme:"E","hard-extreme":"HE","ultra-extreme":"UE","astra-max":"AM"};

function externalConfigured(env){
 return env?.ARYANZZ_EXTERNAL_AI_ENABLED==="true"&&
  ["OPENAI_API_KEY","ANTHROPIC_API_KEY","GROQ_API_KEY","GEMINI_API_KEY","OPENROUTER_API_KEY"]
   .some(key=>!!String(env?.[key]||"").trim());
}
function runtimeCapability(id,env,baseStatus){
 const ai=typeof env?.AI?.run==="function";
 const external=externalConfigured(env);
 if(id==="video"){
  if(env?.ARYANZZ_LOCAL_VISUAL_ONLY==="true")return {status:"local-only",detail:"Generator video AI premium nonaktif; yang tersedia hanya jalur video lokal/prosedural jika modul lokal mendukung."};
  if(ai&&env?.ARYANZZ_VIDEO_ENABLED==="true")return {status:"configured",detail:"Generator MP4 dikonfigurasi; hasil tetap bergantung kuota, izin model dan verifikasi provider."};
  return {status:"disabled",detail:"Generator MP4 AI belum diaktifkan di server. Upgrade membership saja tidak mengaktifkannya."};
 }
 if(id==="voice"){
  if(ai&&env?.ARYANZZ_VOICE_ENABLED==="true")return {status:"configured",detail:"Generator voice-over dikonfigurasi; setiap hasil bergantung kuota dan verifikasi provider."};
  return {status:"disabled",detail:"Generator voice-over belum diaktifkan di server. Upgrade saja tidak mengaktifkan provider."};
 }
 if(id==="music"){
  if(ai&&env?.ARYANZZ_MUSIC_ENABLED==="true")return {status:"configured",detail:"Generator musik original dikonfigurasi; hasil MP3 harus lolos verifikasi provider."};
  return {status:"disabled",detail:"Generator musik original belum diaktifkan di server. Upgrade saja tidak mengaktifkan provider."};
 }
 if(id==="search"){
  return typeof env?.AI?.websearch==="function"?
   {status:"configured",detail:"Pencarian web tersedia melalui binding yang terkonfigurasi; cakupan sumber tetap terbatas."}:
   {status:"unconfigured",detail:"Web Search binding belum tersedia; jangan mengklaim sudah melakukan pencarian."};
 }
 if(id==="realtime")return {status:"partial",detail:"Pencarian web umum saja; feed cuaca, harga, reservasi dan olahraga khusus belum terhubung."};
 if(id==="speech")return {status:baseStatus,detail:"Dikte dan pembacaan suara berjalan di browser melalui Web Speech API jika tersedia; izin mikrofon dan paket suara perangkat diperlukan."};
 if(id==="image"){
  return ai||external?
   {status:"configured",detail:"Provider gambar terkonfigurasi; akses model, kredit, referensi dan hasil aktual tetap diperiksa saat permintaan."}:
   {status:"unconfigured",detail:"Belum ada provider gambar yang terkonfigurasi."};
 }
 if(id==="vision"){
  return ai||external?
   {status:"configured",detail:"Jalur analisis gambar terkonfigurasi; format, ukuran file dan provider membatasi input."}:
   {status:"unconfigured",detail:"Provider analisis gambar belum tersedia."};
 }
 return {status:baseStatus,detail:""};
}
const CAPABILITY_GATES=Object.freeze({
 language:{minModel:"ary22",minEffort:"basic",mode:"both"},
 reasoning:{minModel:"topux",minEffort:"medium",mode:"either"},
 adaptive:{minModel:"ary22",minEffort:"basic",mode:"both"},
 emotional:{minModel:"ary22",minEffort:"basic",mode:"both"},
 knowledge:{minModel:"ary22",minEffort:"basic",mode:"both"},
 study:{minModel:"ary22",minEffort:"basic",mode:"both"},
 search:{minModel:"topux",minEffort:"medium",mode:"either"},
 research:{minModel:"throls37",minEffort:"extreme",mode:"either"},
 realtime:{minModel:"ox30",minEffort:"high",mode:"either"},
 coding:{minModel:"topux",minEffort:"medium",mode:"either"},
 software:{minModel:"arzrall",minEffort:"high",mode:"either"},
 codex:{minModel:"hourfix",minEffort:"astra-max",mode:"either"},
 vision:{minModel:"topux",minEffort:"medium",mode:"either"},
 image:{minModel:"topux",minEffort:"medium",mode:"either"},
 design:{minModel:"topux",minEffort:"medium",mode:"either"},
 voice:{minModel:"arzrall",minEffort:"high",mode:"either"},
 speech:{minModel:"ary22",minEffort:"basic",mode:"both"},
 video:{minModel:"throls37",minEffort:"extreme",mode:"either"},
 music:{minModel:"throls37",minEffort:"extreme",mode:"either"},
 files:{minModel:"ary22",minEffort:"basic",mode:"both"},
 processing:{minModel:"topux",minEffort:"medium",mode:"either"},
 document:{minModel:"ary22",minEffort:"basic",mode:"both"},
 spreadsheet:{minModel:"topux",minEffort:"medium",mode:"either"},
 presentation:{minModel:"ary22",minEffort:"basic",mode:"both"},
 data:{minModel:"arzrall",minEffort:"high",mode:"either"},
 visualization:{minModel:"arzrall",minEffort:"high",mode:"either"},
 memory:{minModel:"ary22",minEffort:"basic",mode:"both"},
 personality:{minModel:"ary22",minEffort:"basic",mode:"both"},
 work:{minModel:"hourfix",minEffort:"astra-max",mode:"either"},
 computer:{minModel:"hourfix",minEffort:"astra-max",mode:"either"},
 automations:{minModel:"hourfix",minEffort:"astra-max",mode:"either"},
 "always-on":{minModel:"hourfix",minEffort:"astra-max",mode:"either"},
 orchestration:{minModel:"throls37",minEffort:"extreme",mode:"either"},
 plugins:{minModel:"hourfix",minEffort:"astra-max",mode:"either"},
 skills:{minModel:"ary22",minEffort:"basic",mode:"both"},
 custom:{minModel:"ary22",minEffort:"basic",mode:"both"},
 ux:{minModel:"ary22",minEffort:"basic",mode:"both"},
 safety:{minModel:"ary22",minEffort:"basic",mode:"both"},
 qa:{minModel:"topux",minEffort:"medium",mode:"either"}
});
const MODEL_RANK=new Map(AI_PROFILES.map((item,index)=>[item.id,index]));
const EFFORT_ORDER=[BASIC_EFFORT,...AI_EFFORTS];
const EFFORT_RANK=new Map(EFFORT_ORDER.map((item,index)=>[item.id,index]));
const TECHNICALLY_UNAVAILABLE=new Set(["planned","disabled","unconfigured","local-only"]);
export function evaluateCapabilityAccess(id,profile,effort,entitlement={},status="implemented"){
 const rule=CAPABILITY_GATES[id]||CAPABILITY_GATES.reasoning;
 const requiredModel=profileOf(rule.minModel),requiredEffort=effortOf(rule.minEffort);
 const selectedModel=typeof profile==="string"?profileOf(profile):profile;
 const selectedEffort=typeof effort==="string"?effortOf(effort):effort;
 const selectedModelRank=MODEL_RANK.get(selectedModel?.id)??-1;
 const selectedEffortRank=EFFORT_RANK.get(selectedEffort?.id)??-1;
 const modelEligible=!!selectedModel&&canUseProfile(selectedModel,entitlement)&&selectedModelRank>=(MODEL_RANK.get(rule.minModel)??0);
 const effortEligible=!!selectedModel&&!!selectedEffort&&canUseChatEffort(selectedModel,selectedEffort,entitlement)&&selectedEffortRank>=(EFFORT_RANK.get(rule.minEffort)??0);
 const thresholdUnlocked=rule.mode==="both"?modelEligible&&effortEligible:modelEligible||effortEligible;
 const technicalAvailable=!TECHNICALLY_UNAVAILABLE.has(status);
 const unlocked=thresholdUnlocked&&technicalAvailable;
 let reason="";
 if(!technicalAvailable)reason="Fitur belum tersedia secara teknis ("+status+"); upgrade saja tidak akan mengaktifkannya.";
 else if(!thresholdUnlocked)reason=rule.mode==="both"?"Perlu "+requiredModel.name+" DAN tingkat "+requiredEffort.label+" atau lebih tinggi.":"Perlu "+requiredModel.name+" atau model lebih tinggi, ATAU tingkat "+requiredEffort.label+" ke atas dengan membership aktif.";
 return {minModelId:rule.minModel,minModelName:requiredModel.name,minModelRank:MODEL_RANK.get(rule.minModel)??0,
  minEffortId:rule.minEffort,minEffortLabel:requiredEffort.label,minEffortRank:EFFORT_RANK.get(rule.minEffort)??0,
  mode:rule.mode,modelEligible,effortEligible,thresholdUnlocked,technicalAvailable,unlocked,reason,
  currentModelId:selectedModel?.id||null,currentEffortId:selectedEffort?.id||null};
}
function capabilityAccess(item,runtime,gate){
 const id=item.id;
 const base=gate?.mode==="both"&&gate.minEffortId==="basic"&&gate.minModelId==="ary22";
 const requirement=base?"Tersedia pada ARYANZZ 2.2 · Dasar dan tingkat/model yang lebih tinggi.":
  gate?.mode==="both"?
   "Syarat akses: "+gate.minModelName+" DAN tingkat "+gate.minEffortLabel+" atau lebih tinggi.":
   "Buka dengan "+gate.minModelName+" atau model lebih tinggi, ATAU tingkat "+gate.minEffortLabel+" ke atas. Tingkat berbayar memerlukan membership aktif dan kredit.";
 if(id==="speech")return requirement+" Dikte dan pembacaan memakai Web Speech API browser; dukungan bahasa dan suara bergantung perangkat.";
 if(id==="image")return requirement+" Kredit per gambar; provider, rasio dan referensi harus didukung. Dasar gratis bukan generator gambar tanpa biaya.";
 if(id==="vision")return requirement+" Analisis lampiran foto memerlukan provider aktif; ukuran file, format dan kuota berlaku.";
 if(id==="search"||id==="realtime")return requirement+" "+(runtime.detail||"Hasil pencarian dan cakupan sumber terbatas.");
 if(id==="video"||id==="voice"||id==="music")return requirement+" "+(runtime.detail||"Hasil bergantung provider yang diaktifkan.");
 if(id==="codex"||id==="work"||id==="computer"||id==="automations"||id==="always-on"||id==="plugins")
  return requirement+" Integrasi/alat belum terhubung; upgrade tidak otomatis mengaktifkannya.";
 if(["files","document","spreadsheet","presentation","skills","safety"].includes(id))
  return requirement+" Fitur lokal/akun mengikuti batas modul; ekspor atau penyimpanan harus berhasil sebelum disebut selesai.";
 if(id==="memory")return requirement+" Riwayat dan catatan preferensi terbatas; bukan memori otomatis sempurna.";
 return requirement+" "+(item.description||"Ikuti status implementasi dan izin alat yang tersedia.");
}
function modelMinimum(model){
 if(model.freeChat)return "Gratis · Dasar";
 return PERIOD_LABEL[model.minPeriod]+" "+(TIER_LABEL[model.minTier]||model.minTier)+" atau akses kumulatif yang lebih tinggi";
}
function upgradeRows(){
 return PLANS.flatMap(plan=>PERIODS.map(period=>{
  const modelId=AI_PLAN_MODELS[period]?.[plan.id];
  const model=profileOf(modelId);
  const duration=period==="weekly"?plan.weeklyDurationDays:period==="monthly"?plan.durationDays:plan.yearlyDurationDays;
  return {
   planId:plan.id,planName:plan.name,period,periodLabel:PERIOD_LABEL[period],
   durationDays:Number(duration)||0,credits:Number(plan.aiCredits?.[period]||0),
   featuredModelId:modelId,featuredModel:model?.name||modelId||"Tidak tersedia",
   summary:plan.summary,benefits:[...(plan.features||[])]
  };
 }));
}
export function buildAiProductCatalog(env={},entitlement={active:false,tier:"free",period:"free"},selectedProfile=null,selectedEffort=null){
 const base=publicAiCatalog(entitlement);
 const activeProfile=selectedProfile||profileOf(entitlement?.active?featuredAiProfile(entitlement):"ary22");
 const activeEffort=selectedEffort||effortOf(entitlement?.active?"low":"basic");
 const capabilities=capabilityCatalog(env).map(item=>{
  const runtime=runtimeCapability(item.id,env,item.status);
  const gate=evaluateCapabilityAccess(item.id,activeProfile,activeEffort,entitlement,runtime.status);
  return {...item,status:runtime.status,runtimeDetail:runtime.detail,accessGate:gate,
   access:capabilityAccess(item,runtime,gate),liveVerified:false};
 });
 return {
  ...base,
  capabilities,
  upgradePlans:upgradeRows(),
  matrix:{modelCount:AI_PROFILES.length,effortCount:AI_EFFORTS.length+1,capabilityCount:capabilities.length,
   effortShort:EFFORT_SHORT,effortOrder:[BASIC_EFFORT,...AI_EFFORTS].map(e=>e.id)}
 };
}
const featureMatchers={
 language:/\b(bahasa|terjemah|translate|slang|idiom)\b/i,
 reasoning:/\b(penalaran|reasoning|analisis|logika|matematika)\b/i,
 study:/\b(belajar|soal|ujian|kuis|tutor|pelajaran)\b/i,
 search:/\b(cari|pencarian|internet|web|berita|terkini|sumber)\b/i,
 research:/\b(riset mendalam|deep research|kajian|literatur|sintesis sumber)\b/i,
 realtime:/\b(real.?time|waktu nyata|harga terkini|jadwal terkini)\b/i,
 coding:/\b(kode|coding|program|website|aplikasi|apk|script)\b/i,
 software:/\b(debug|refactor|arsitektur|deploy|build|database|api|website lengkap|aplikasi lengkap|buat(?:kan)? website|buat(?:kan)? aplikasi)\b/i,
 vision:/\b(foto|gambar|screenshot|image|analisis visual)\b/i,
 image:/\b(gambar|image|ilustrasi|poster|logo|edit foto|generate gambar)\b/i,
 design:/\b(desain|poster|logo|storyboard|thumbnail|ilustrasi)\b/i,
 video:/\b(video|mp4|animasi|klip)\b/i,
 voice:/\b(voice.?over|suara|narasi audio|tts|mp3 suara)\b/i,
  speech:/\b(dikte|mic|mikrofon|microphone|speech recognition|bacakan|baca jawaban|bacakan suara|pembacaan suara|read aloud)\b/i,
 music:/\b(musik|lagu original|komposisi|audio musik|mp3 musik)\b/i,
 files:/\b(file|pdf|docx|xlsx|pptx|csv|dokumen|spreadsheet|presentasi)\b/i,
 processing:/\b(olah file|konversi file|edit file|baca file)\b/i,
 document:/\b(dokumen|pdf|docx|proposal|laporan|surat)\b/i,
 spreadsheet:/\b(xlsx|excel|spreadsheet|csv|anggaran)\b/i,
 presentation:/\b(pptx|powerpoint|presentasi|slide)\b/i,
 data:/\b(data|dataset|statistik|regresi|dashboard|grafik)\b/i,
 visualization:/\b(grafik|diagram|interaktif|dashboard)\b/i,
 memory:/\b(riwayat|memori|memory|ingat|percakapan sebelumnya)\b/i,
 plugins:/\b(plugin|connector|konektor|oauth|integrasi)\b/i,
 work:/\b(agent|otomatis|automasi|computer use|kendali komputer|kerjakan sendiri)\b/i
};
export function detectCapabilityRequest(question=""){
 const q=String(question||"");
 const rules=[
  ["music",/\b(buat(?:kan)?|generate|ciptakan|hasilkan|bikin)\b.{0,70}\b(musik|lagu original|instrumental|soundtrack)\b/i],
  ["video",/\b(buat(?:kan)?|generate|hasilkan|bikin)\b.{0,70}\b(video|mp4|animasi|klip)\b/i],
  ["voice",/\b(buat(?:kan)?|generate|hasilkan|bikin)\b.{0,70}\b(voice.?over|tts|narasi audio|suara)\b/i],
  ["image",/\b(buat(?:kan)?|generate|hasilkan|bikin|edit)\b.{0,70}\b(gambar|image|poster|logo|ilustrasi|foto)\b/i],
  ["vision",/\b(analisis|jelaskan|baca|identifikasi)\b.{0,70}\b(foto|gambar|screenshot|lampiran visual)\b/i],
  ["research",/\b(riset mendalam|deep research|kajian literatur|telaah sistematis|laporan riset)\b/i],
  ["search",/\b(cari(?:kan)?|telusuri|temukan)\b.{0,60}\b(berita|informasi|sumber|referensi|artikel|terkini|terbaru)\b/i],
  ["software",/\b(debug|refactor|arsitektur|deploy|build|database|buat(?:kan)?\s+(?:aplikasi|website)|(?:aplikasi|website)\s+(?:html\s+)?lengkap)\b/i],
  ["processing",/\b(analisis|baca|periksa|ringkas|rangkum|ekstrak|olah|konversi|audit|summarize|analyze|review|extract|convert)\b.{0,70}\b(file|dokumen|lampiran|kode|data|document|attachment)\b/i],
  ["data",/\b(analisis data|olah dataset|regresi|korelasi|statistik data|forecast)\b/i],
  ["visualization",/\b(buat grafik|buat diagram interaktif|buat dashboard|visualisasi data)\b/i],
  ["spreadsheet",/\b(buat(?:kan)?|hasilkan|olah)\b.{0,60}\b(xlsx|excel|spreadsheet|csv)\b/i],
  ["presentation",/\b(buat(?:kan)?|hasilkan)\b.{0,60}\b(pptx|powerpoint|presentasi|slide)\b/i],
  ["document",/\b(buat(?:kan)?|hasilkan|susun)\b.{0,60}\b(pdf|docx|dokumen|proposal|laporan|surat)\b/i]
 ];
 return rules.find(([,pattern])=>pattern.test(q))?.[0]||null;
}
export function capabilityRequestAnswer(question,env={},membership={},profile=null,effort=null){
 const id=detectCapabilityRequest(question);if(!id)return null;
 const catalog=buildAiProductCatalog(env,membership,profile,effort);
 const item=catalog.capabilities.find(entry=>entry.id===id);if(!item)return null;
 const gate=item.accessGate;
 if(!gate?.technicalAvailable)
  return item.name+" belum bisa dijalankan saat ini karena status teknisnya "+item.status+". "+(item.runtimeDetail||item.description)+" Upgrade membership/model atau penalaran tidak akan mengaktifkan provider atau integrasi yang belum tersedia.";
 if(!gate.unlocked){
  const upgradePath=gate.mode==="both"?"Penuhi kedua syarat: model "+gate.minModelName+" dan tingkat "+gate.minEffortLabel+" atau lebih tinggi.":"Pilih model "+gate.minModelName+" atau model lebih tinggi, ATAU gunakan tingkat "+gate.minEffortLabel+" ke atas dengan membership aktif.";
  return "Fitur "+item.name+" masih terkunci pada "+(profile?.name||"ARYANZZ 2.2")+" · "+(effort?.label||"Dasar")+". "+gate.reason+" "+upgradePath+" Tidak ada kredit yang dipotong untuk penjelasan ini.";
 }
 return null;
}
const PRODUCT_POLICY=
 "KEBIJAKAN PENJELASAN KEMAMPUAN ARYANZZ: Kamu memiliki katalog kemampuan dan status akses yang diberikan oleh server. Saat permintaan tidak dapat diselesaikan, jelaskan penyebab yang tepat: (1) model/tingkat penalaran terkunci oleh membership; (2) kredit/kuota tidak cukup; (3) provider atau secret belum dikonfigurasi/nonaktif; (4) integrasi/alat belum dibangun atau belum dihubungkan; (5) format/ukuran file atau tugas memang tidak didukung. Jangan menyamakan kelima sebab tersebut. Jangan menjanjikan upgrade akan mengaktifkan provider atau integrasi yang belum tersedia. Jika membership memang menjadi penghalang, sebut paket/periode minimum dan manfaat yang benar-benar tercatat, lalu tawarkan upgrade secara wajar tanpa memaksa. Jelaskan apa yang masih dapat dilakukan pada model Dasar gratis dan tawarkan alternatif yang benar-benar tersedia. Jangan mengarang fitur, harga, kuota, hasil generator atau status live. Untuk pertanyaan umum tentang model, jelaskan fungsi dan manfaatnya; bukan ulangi daftar model kecuali pengguna meminta daftar atau perbandingan. Upgrade tidak boleh mengubah pilihan, hak akses, atau memotong kredit otomatis.";
function isProductQuestion(q){
 return /\b(aryanzz|model|fitur|kemampuan|batas|membership|upgrade|gratis|terkunci|tidak bisa|gak bisa|nggak bisa|kenapa|mengapa|apa saja|apa aja)\b/i.test(q);
}
function wantsFullMatrix(q){
 return /\b(semua|seluruh|daftar|tabel|diagram|matriks|bandingkan|satu per satu|apa saja|apa aja)\b/i.test(q)&&
  /\b(model|fitur|kemampuan|akses|batas|membership|upgrade)\b/i.test(q);
}
export function buildAiProductBrainContext({question="",env={},membership={},profile=null,effort=null}={}){
 const q=String(question||"").trim();
 if(!q)return PRODUCT_POLICY;
 const catalog=buildAiProductCatalog(env,membership,profile,effort);
 const relevant=catalog.capabilities.filter(item=>featureMatchers[item.id]?.test(q));
 const full=wantsFullMatrix(q);
  const asksModels=/\b(daftar|semua|seluruh|urutan|bandingkan|perbedaan|bedanya|nama|profil|spesifikasi|matrix|matriks)\b.{0,55}\b(model|profil)\b|\b(model|profil)\b.{0,55}\b(daftar|semua|seluruh|urutan|bandingkan|perbedaan|bedanya|nama|spesifikasi|matrix|matriks)\b|\b(penalaran|reasoning|topux|arzrall|hour fix|astra|throls|zoux|throx)\b/i.test(q);
 const asksUpgrade=/\b(upgrade|membership|paket|berlangganan|terkunci|lock|gratis|batas|tidak bisa|gak bisa|nggak bisa|kenapa|mengapa)\b/i.test(q);
 const selectedGuide=profile&&effort?modelCapabilityGuide(profile,effort,membership):null;
 const complexFreeTask=effort?.id==="basic"&&/\b(website|aplikasi|game|full code|kode lengkap|proyek|arsitektur|debug|refactor|laporan lengkap|analisis mendalam|multi.?file|dashboard)\b/i.test(q);
 const allRequestedUnavailable=relevant.length>0&&relevant.every(item=>["planned","disabled","unconfigured","local-only"].includes(item.status));
 const gateLocked=relevant.some(item=>item.accessGate&&!item.accessGate.unlocked&&item.accessGate.technicalAvailable);
 const shouldShowUpgrade=(asksUpgrade||selectedGuide?.allowed===false||complexFreeTask||gateLocked)&&!allRequestedUnavailable;
 const lines=[PRODUCT_POLICY];
 if(isProductQuestion(q)||relevant.length){
  lines.push("STATUS AKSES AKTUAL UNTUK PERCAKAPAN INI:");
  lines.push("Membership: "+(membership?.active?String(membership.tier||"aktif").toUpperCase()+" "+(PERIOD_LABEL[membership.period]||""):"Gratis/tanpa membership")+". Kredit adalah saldo terpisah dari hak akses model.");
  if(profile&&effort){
   const guide=modelCapabilityGuide(profile,effort,membership)||{};
   lines.push("Pilihan saat ini: "+profile.name+" · "+effort.label+". Akses chat: "+(guide.allowed?"tersedia":"tidak tersedia")+". Batas: "+(guide.limit||"ikuti katalog model")+".");
  }
  const selectedCapabilities=full?catalog.capabilities:relevant;
  for(const item of selectedCapabilities){
   const gate=item.accessGate;
   const accessState=gate?.unlocked?"AKSES TERBUKA":gate?.technicalAvailable?"TERKUNCI MODEL/TINGKAT":"BELUM TERSEDIA TEKNIS";
   lines.push("- "+item.name+": "+item.status.toUpperCase()+"; "+accessState+". "+item.description+". "+item.access+
    (gate?.reason?" "+gate.reason:"")+(item.runtimeDetail?" "+item.runtimeDetail:""));
  }
  if(asksModels||full){
   lines.push("PROFIL MODEL (ARYANZZ 2.2 adalah model dasar gratis; profil yang lebih tinggi merupakan opsi upgrade berbayar yang diarahkan ke engine provider, bukan model fondasi yang dilatih sendiri):");
   for(const model of catalog.models){
    const access=AI_EFFORTS.map(e=>({id:e.id,allowed:canUseChatEffort(profileOf(model.id),e,membership)}));
    lines.push("- "+model.name+" — minimum "+modelMinimum(model)+"; "+(model.unlocked?"profil terbuka":"profil terkunci")+
     "; Rendah/Medium/High/Extreme/Hard Extreme/Ultra Extreme/Astra Max: "+access.map(x=>x.allowed?x.id+" ✓":x.id+" 🔒").join(", ")+". "+model.description);
   }
   lines.push("TINGKAT PENALARAN: Dasar gratis hanya pada ARYANZZ 2.2. Tujuh tingkat berbayar adalah Rendah, Medium, High, Extreme, Hard Extreme, Ultra Extreme dan Astra Max. Tingkat berbayar memerlukan membership aktif dan kredit sesuai operasi. Sebagian kemampuan terbuka jika pengguna memilih model minimum ATAU tingkat penalaran minimum yang tercantum; provider/integrasi yang belum aktif tetap tidak tersedia. Token adalah batas permintaan, bukan jaminan panjang atau akurasi.");
  }
  if(shouldShowUpgrade){
   lines.push("PILIHAN MEMBERSHIP DAN MANFAAT RESMI:");
   for(const plan of catalog.upgradePlans){
    lines.push("- "+plan.planName+" "+plan.periodLabel+" ("+plan.durationDays+" hari): "+plan.credits+" AI Credits; model unggulan "+plan.featuredModel+". Manfaat: "+plan.benefits.join("; ")+".");
   }
   lines.push("Jangan merekomendasikan membership sebagai solusi bila runtimeDetail menyatakan provider/fitur nonaktif atau belum terhubung. Dalam kasus itu, sebut bahwa upgrade saja tidak menyelesaikan kendala teknis.");
  }
 }
 return lines.join("\n");
}
export function productEffortShort(id){return EFFORT_SHORT[id]||String(id||"").toUpperCase();}
