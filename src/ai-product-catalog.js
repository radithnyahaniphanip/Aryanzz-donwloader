/* Single source of truth for the ARYANZZ model, capability and upgrade guide.
 * Catalog status is descriptive; it never grants access or proves live inference.
 */
import {
 AI_PROFILES,AI_EFFORTS,BASIC_EFFORT,AI_PLAN_MODELS,publicAiCatalog,
 profileOf,canUseChatEffort,modelCapabilityGuide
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
 if(id==="search"||id==="realtime"){
  return typeof env?.AI?.websearch==="function"?
   {status:"configured",detail:"Pencarian web tersedia melalui binding yang terkonfigurasi; cakupan sumber tetap terbatas."}:
   {status:"unconfigured",detail:"Web Search binding belum tersedia; jangan mengklaim sudah melakukan pencarian."};
 }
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
function capabilityAccess(item,runtime){
 const id=item.id;
 if(["language","reasoning","adaptive","emotional","knowledge","study","coding","personality"].includes(id))
  return "Chat Dasar pada Rollz, Early dan 2.2; Rendah–Astra Max memerlukan membership aktif dan kredit.";
 if(id==="image")return "Kredit per gambar; model, provider, rasio dan referensi harus didukung. Dasar gratis bukan generator gambar tanpa biaya.";
 if(id==="vision")return "Lampiran foto yang didukung; provider, ukuran file dan kuota berlaku.";
 if(id==="search"||id==="realtime")return runtime.status==="configured"?"Pencarian publik saat binding tersedia; hasil dan jumlah halaman terbatas.":"Belum dapat dipakai sampai binding websearch dikonfigurasi.";
 if(id==="video"||id==="voice"||id==="music")return runtime.detail;
 if(id==="codex"||id==="work"||id==="computer"||id==="automations"||id==="always-on"||id==="plugins")
  return "Belum terhubung. Upgrade membership tidak membuat integrasi yang belum dibangun menjadi aktif.";
 if(["files","document","spreadsheet","presentation","skills","safety"].includes(id))
  return "Fitur lokal/akun yang dijelaskan pada batas modul; ekspor atau penyimpanan harus berhasil sebelum disebut selesai.";
 if(id==="memory")return "Riwayat dan catatan preferensi terbatas; bukan memori otomatis sempurna.";
 return item.description||"Ikuti status implementasi dan izin alat yang tersedia.";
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
export function buildAiProductCatalog(env={},entitlement={active:false,tier:"free",period:"free"}){
 const base=publicAiCatalog(entitlement);
 const capabilities=capabilityCatalog(env).map(item=>{
  const runtime=runtimeCapability(item.id,env,item.status);
  return {...item,status:runtime.status,runtimeDetail:runtime.detail,
   access:capabilityAccess(item,runtime),liveVerified:false};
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
 search:/\b(cari|pencarian|internet|web|berita|terkini|sumber|riset)\b/i,
 coding:/\b(kode|coding|program|debug|website|aplikasi|apk|script)\b/i,
 vision:/\b(foto|gambar|screenshot|image|analisis visual)\b/i,
 image:/\b(gambar|image|ilustrasi|poster|logo|edit foto|generate gambar)\b/i,
 video:/\b(video|mp4|animasi|klip)\b/i,
 voice:/\b(voice.?over|suara|narasi audio|tts|mp3 suara)\b/i,
 music:/\b(musik|lagu original|komposisi|audio musik|mp3 musik)\b/i,
 files:/\b(file|pdf|docx|xlsx|pptx|csv|dokumen|spreadsheet|presentasi)\b/i,
 data:/\b(data|dataset|statistik|regresi|dashboard|grafik)\b/i,
 memory:/\b(riwayat|memori|memory|ingat|percakapan sebelumnya)\b/i,
 plugins:/\b(plugin|connector|konektor|oauth|integrasi)\b/i,
 work:/\b(agent|otomatis|automasi|computer use|kendali komputer|kerjakan sendiri)\b/i
};
const PRODUCT_POLICY=
 "KEBIJAKAN PENJELASAN KEMAMPUAN ARYANZZ: Kamu memiliki katalog kemampuan dan status akses yang diberikan oleh server. Saat permintaan tidak dapat diselesaikan, jelaskan penyebab yang tepat: (1) model/tingkat penalaran terkunci oleh membership; (2) kredit/kuota tidak cukup; (3) provider atau secret belum dikonfigurasi/nonaktif; (4) integrasi/alat belum dibangun atau belum dihubungkan; (5) format/ukuran file atau tugas memang tidak didukung. Jangan menyamakan kelima sebab tersebut. Jangan menjanjikan upgrade akan mengaktifkan provider atau integrasi yang belum tersedia. Jika membership memang menjadi penghalang, sebut paket/periode minimum dan manfaat yang benar-benar tercatat, lalu tawarkan upgrade secara wajar tanpa memaksa. Jelaskan apa yang masih dapat dilakukan pada model Dasar gratis dan tawarkan alternatif yang benar-benar tersedia. Jangan mengarang fitur, harga, kuota, hasil generator atau status live. Upgrade tidak boleh mengubah pilihan, hak akses, atau memotong kredit otomatis.";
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
 const catalog=buildAiProductCatalog(env,membership);
 const relevant=catalog.capabilities.filter(item=>featureMatchers[item.id]?.test(q));
 const full=wantsFullMatrix(q);
 const asksModels=/\b(model|penalaran|reasoning|rollz|early|topux|arzrall|hour fix|astra|throls|zoux|throx)\b/i.test(q);
 const asksUpgrade=/\b(upgrade|membership|paket|berlangganan|terkunci|lock|gratis|batas|tidak bisa|gak bisa|nggak bisa|kenapa|mengapa)\b/i.test(q);
 const selectedGuide=profile&&effort?modelCapabilityGuide(profile,effort,membership):null;
 const complexFreeTask=effort?.id==="basic"&&/\b(website|aplikasi|game|full code|kode lengkap|proyek|arsitektur|debug|refactor|laporan lengkap|analisis mendalam|multi.?file|dashboard)\b/i.test(q);
 const featureUnavailable=relevant.some(item=>["planned","disabled","unconfigured","local-only"].includes(item.status));
 const shouldShowUpgrade=(asksUpgrade||selectedGuide?.allowed===false||complexFreeTask)&&!featureUnavailable;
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
   lines.push("- "+item.name+": "+item.status.toUpperCase()+". "+item.description+". "+item.access+(item.runtimeDetail?" "+item.runtimeDetail:""));
  }
  if(asksModels||full){
   lines.push("PROFIL MODEL (nama ARYANZZ adalah profil layanan yang diarahkan ke engine provider, bukan 15 model fondasi yang dilatih terpisah):");
   for(const model of catalog.models){
    const access=AI_EFFORTS.map(e=>({id:e.id,allowed:canUseChatEffort(profileOf(model.id),e,membership)}));
    lines.push("- "+model.name+" — minimum "+modelMinimum(model)+"; "+(model.unlocked?"profil terbuka":"profil terkunci")+
     "; Rendah/Medium/High/Extreme/Hard Extreme/Ultra Extreme/Astra Max: "+access.map(x=>x.allowed?x.id+" ✓":x.id+" 🔒").join(", ")+". "+model.description);
   }
   lines.push("TINGKAT PENALARAN: Dasar gratis hanya pada 1.7 Rollz, 2.0 Early dan 2.2; tujuh tingkat berbayar adalah Rendah, Medium, High, Extreme, Hard Extreme, Ultra Extreme dan Astra Max. Tingkat berbayar memerlukan membership aktif dan kredit sesuai operasi. Token adalah batas permintaan, bukan jaminan panjang atau akurasi.");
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
