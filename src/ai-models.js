/*
 * ARYANZZ product profiles are server-side execution configurations backed by
 * actual provider models, not separately trained proprietary networks.
 * Public chat always uses one server-selected model and automatic reasoning;
 * membership and Credits do not change chat language, model or depth.
 * Paid access remains relevant to separately billed media and owner tools.
 */
export const BASIC_EFFORT=Object.freeze({id:"basic",label:"Dasar (Gratis)",factor:1,output:650,steps:4,detail:"Percakapan dasar, tanpa tingkat penalaran berbayar"});
export const AI_EFFORTS=Object.freeze([
 {id:"low",label:"Rendah",factor:1,output:950,steps:5,detail:"Cepat, ringkas dan hemat"},
 {id:"medium",label:"Medium",factor:2,output:1550,steps:6,detail:"Lebih lengkap dengan contoh"},
 {id:"high",label:"High",factor:3,output:2400,steps:7,detail:"Memeriksa solusi dan asumsi"},
 {id:"extreme",label:"Extreme",factor:5,output:3700,steps:8,detail:"Perencanaan dua tahap"},
 {id:"hard-extreme",label:"Hard Extreme",factor:8,output:5200,steps:8,detail:"Rancangan, kritik dan revisi jawaban"},
 {id:"ultra-extreme",label:"Ultra Extreme",factor:10,output:6500,steps:8,detail:"Analisis panjang dengan audit dan alternatif"},
 {id:"astra-max",label:"Astra Max",factor:12,output:7600,steps:8,detail:"Analisis mendalam dengan revisi dan verifikasi konsistensi"}
]);
// Internal media/owner execution profiles. These are not public chat tiers.
export const AI_PLAN_MODELS=Object.freeze({
 weekly:Object.freeze({starter:"topux",pro:"arzrall",ultra:"ox30",max:"tirl36"}),
 monthly:Object.freeze({starter:"throls37",pro:"astrail40",ultra:"ultra44",max:"hxultra49"}),
 yearly:Object.freeze({starter:"astrarail",pro:"zouxultra",ultra:"throxfolr",max:"hourfix"})
});
const tierForProfile=(id,period)=>{
 if(period==="free")return "free";
 return Object.keys(AI_PLAN_MODELS[period]||{}).find(t=>AI_PLAN_MODELS[period][t]===id)||"max";
};
const create=(id,name,minPeriod,chatBase,imageBase,engine,description,opts={})=>
 Object.freeze({id,name,minPeriod,minTier:tierForProfile(id,minPeriod),chatBase,imageBase,engine,description,...opts});
// The public chat profile is unified; media execution profiles keep separate access rules.
export const UNMETERED_CHAT_MODELS=Object.freeze(["ary22"]);
export const isUnmeteredChatProfile=profile=>UNMETERED_CHAT_MODELS.includes(typeof profile==="string"?profile:profile?.id);
export const AI_PROFILES=Object.freeze([
 create("ary22","ARYANZZ 2.2","free",1,5,"@cf/openai/gpt-oss-20b",
  "Satu model terpadu untuk seluruh percakapan, bahasa, analisis, belajar, kode dan dokumen. Chat selalu gratis dengan penalaran otomatis; media memakai hak akses dan Credits tersendiri.",{freeChat:true}),
 create("topux","ARYANZZ 2.4 Topux","weekly",1,5,"@cf/zai-org/glm-4.7-flash",
  "Model cepat dan hemat untuk pertanyaan umum dan percakapan bahasa Indonesia"),
 create("arzrall","ARYANZZ 2.7 Arzrall","weekly",2,7,"@cf/google/gemma-4-26b-a4b-it",
  "Analisis umum, belajar dan perencanaan"),
 create("ox30","ARYANZZ 3.0 OX","weekly",3,9,"@cf/openai/gpt-oss-20b",
  "Pemrograman sehari-hari dan penjelasan bertahap"),
 create("tirl36","ARYANZZ 3.6 Tirl","weekly",4,11,"@cf/qwen/qwen3.8-27b",
  "Pemecahan masalah dan tugas kode yang lebih rumit"),
 create("throls37","ARYANZZ 3.7 Throls Pro","monthly",5,14,"@cf/openai/gpt-oss-120b",
  "Penalaran panjang, riset dan coding lanjutan",{twoPass:true}),
 create("astrail40","ARYANZZ 4.0 Astrail","monthly",6,17,"@cf/deepseek-ai/deepseek-v4.1-flash-1017",
  "Perencanaan proyek, analisis data dan penjelasan terstruktur",{twoPass:true}),
 create("ultra44","ARYANZZ 4.4 Ultra","monthly",7,20,"@cf/zai-org/glm-5.3",
  "Tugas multi-tahap dan pemrograman tingkat lanjut",{twoPass:true}),
 create("hxultra49","ARYANZZ 4.9 HX Ultra","monthly",9,24,"@cf/openai/gpt-oss-120b",
  "Audit solusi dan pemeriksaan konsistensi",{twoPass:true,review:true}),
 create("astrarail","ARYANZZ Astra Rail","yearly",15,34,"@cf/zai-org/glm-5.3",
  "Tingkat unggulan untuk sintesis riset, coding dan penalaran",{twoPass:true,review:true,
   specialty:"Gabungkan analisis teknis, pengujian asumsi, dan rencana aksi yang dapat diperiksa; utamakan akurasi daripada panjang."}),
 create("zouxultra","ARYANZZ Zoux Ultra","yearly",12,30,"@cf/openai/gpt-oss-120b",
  "Audit dan peningkatan keamanan sistem yang kamu miliki",{twoPass:true,review:true,
   specialty:"Fokus pertahanan siber berizin: threat modeling, hardening, kontrol akses, audit, logging, secure coding dan mitigasi. Jangan mengklaim sudah menjalankan pemindaian."}),
 create("throxfolr","ARYANZZ Throx Folr","yearly",13,32,"@cf/zai-org/glm-5.3",
  "Perancangan game, arsitektur dan kode tingkat lanjut",{twoPass:true,review:true,
   specialty:"Beri rancangan software/game lengkap: arsitektur, file, dependensi, pengujian, performa, aksesibilitas dan langkah build. Jangan mengklaim berkas telah dieksekusi bila belum."}),
 create("hourfix","ARYANZZ Hour Fix","yearly",14,33,"@cf/deepseek-ai/deepseek-v4.1-flash-1017",
  "Penalaran mendalam dan pemeriksaan alternatif",{twoPass:true,review:true,
   specialty:"Kerjakan masalah sulit dengan memeriksa bukti, menguji alternatif dan mengungkap ketidakpastian; jangan memberi kesan tahu sesuatu yang belum diverifikasi."})
]);
const MODEL_ALIASES=Object.freeze({
 topus:"topux",ox:"ox30",throls:"throls37",astrail:"astrail40","opus-extreme":"astrarail"
});
export const rankOf=tier=>({free:0,starter:1,pro:2,ultra:3,max:4})[tier]??0;
export const periodRankOf=period=>({free:0,weekly:1,monthly:2,yearly:3})[period]??0;
export const profileOf=id=>AI_PROFILES.find(p=>p.id===(MODEL_ALIASES[id]||id))||null;
export const effortOf=id=>id==="basic"?BASIC_EFFORT:AI_EFFORTS.find(e=>e.id===id)||null;
export function canUseChatEffort(profile,effort,entitlement={}){
 if(!canUseProfile(profile,entitlement)||!effort)return false;
 // Basic effort belongs to the free unified profile. Paid execution profiles
 // expose only their seven paid effort levels; media permissions are separate.
 if(isUnmeteredChatProfile(profile))return true;
 return effort.id!=="basic"&&entitlement.active===true;
}
export function canUseProfile(profile,entitlement={}){
 if(!profile)return false;
 if(profile.minPeriod==="free")return true;
 return entitlement?.active===true&&
  periodRankOf(entitlement.period)>=periodRankOf(profile.minPeriod)&&
  (periodRankOf(entitlement.period)>periodRankOf(profile.minPeriod)||
   rankOf(entitlement.tier)>=rankOf(profile.minTier));
}
// Access is cumulative across periods: yearly includes monthly & weekly, with
// the member's tier enforced within the current (highest) period only.
export function featuredAiProfile(entitlement={}){
 const period=entitlement?.active?entitlement.period:null;
 const tier=entitlement?.tier;
 return AI_PLAN_MODELS[period]?.[tier]||"ary22";
}
export const VIDEO_AI_CREDITS=Object.freeze({low:20,medium:24,high:28,extreme:32,"hard-extreme":40,"ultra-extreme":44,"astra-max":60});
export const videoCostForEffort=effort=>VIDEO_AI_CREDITS[typeof effort==="string"?effort:effort?.id]??null;
// Budget-friendly pricing for Topux through Ultra 4.4. From HX Ultra 4.9
// onward the previous credit schedule is preserved exactly.
const BUDGET_EFFORT_FACTORS=Object.freeze({
 low:1,medium:1.5,high:2,extreme:2.8,
 "hard-extreme":3.7,"ultra-extreme":4.5,"astra-max":5.5
});
export function priceForAI(profile,effort,kind){
 if(!profile||!effort)return null;
 if(effort.id==="basic"&&!isUnmeteredChatProfile(profile))return null;
 const base=kind==="image"?profile.imageBase:profile.chatBase;
 if(kind==="chat"&&isUnmeteredChatProfile(profile)){
  // One unified chat profile: every account and automatic depth is free.
  // Image/video/voice/music billing remains separate from text chat.
  return 0;
 }
 const index=AI_PROFILES.findIndex(item=>item.id===profile.id);
 const premiumStart=AI_PROFILES.findIndex(item=>item.id==="hxultra49");
 const affordable=index>=0&&index<premiumStart;
 const factor=affordable?BUDGET_EFFORT_FACTORS[effort.id]:effort.factor;
 const effortIndex=Math.max(0,AI_EFFORTS.findIndex(e=>e.id===effort.id));
 // Even a 1-credit base must rise by at least 1 between effort levels.
 return Math.max(1,Math.ceil(base*(factor??effort.factor)),affordable?base+effortIndex:0);
}
export function publicAiCatalog(entitlement={active:false,tier:"free",period:"free"}){
 const state=typeof entitlement==="string"?
  {tier:entitlement,active:entitlement!=="free",period:entitlement==="free"?"free":"weekly"}:entitlement;
 return {models:AI_PROFILES.map(({engine,twoPass,review,specialty,...p})=>({...p,
   unlocked:canUseProfile(profileOf(p.id),state)&&(state.active===true||p.freeChat===true),
   pipeline:review?"Perencanaan + pemeriksaan hasil":twoPass?"Dua tahap":"Satu tahap"})),
  efforts:[BASIC_EFFORT,...AI_EFFORTS].map(e=>({...e,guide:EFFORT_GUIDE[e.id],unlocked:e.id==="basic"||state.active===true})),guides:AI_PROFILES.flatMap(p=>[BASIC_EFFORT,...AI_EFFORTS].map(e=>modelCapabilityGuide(p,e,state))),costs:AI_PROFILES.flatMap(p=>(p.freeChat?[BASIC_EFFORT,...AI_EFFORTS]:AI_EFFORTS).map(e=>({model:p.id,effort:e.id,
   chat:priceForAI(p,e,"chat"),image:priceForAI(p,e,"image"),video:videoCostForEffort(e)}))),
  access:{period:state?.active?state.period:"free",tier:state?.tier||"free",
   featuredModelId:state.active?featuredAiProfile(state):"ary22",cumulative:true}};
}
// The public chat product exposes one consistent model. Internal media profiles
// remain server-side implementation details and are never offered as chat tiers.
export function publicUnifiedChatCatalog(){
 return {
  models:[{id:"ary22",name:"ARYANZZ AI",minPeriod:"free",minTier:"free",freeChat:true,unlocked:true,
   description:"Satu model terpadu untuk percakapan, bahasa, analisis, belajar, kode, dokumen, dan tugas kompleks."}],
  efforts:[{id:"high",label:"Otomatis",unlocked:true,detail:"Kedalaman pemrosesan menyesuaikan kebutuhan tugas secara otomatis."}],
  guides:[],costs:[],
  access:{period:"unified",tier:"unified",featuredModelId:"ary22",cumulative:true}
 };
}
// The branded tiers share the real provider models. These budgets are ceilings,
// not guarantees of output length, upstream quota, or successful verification.
export const TIER_OUTPUT_CAPS=Object.freeze({ary22:12000,throls37:6144,astrail40:8192,ultra44:9000,hxultra49:10000,astrarail:10500,zouxultra:11000,throxfolr:11500,hourfix:12000});
export function tierGenerationBudget(profile,effort,{quickTask=false,codeTask=false}={}){
 if(!profile||!effort)return 0;
 if(effort.id==="basic")return codeTask?1200:1000;
 if(quickTask&&!codeTask)return Math.min(1150,effort.output);
 const cap=TIER_OUTPUT_CAPS[profile.id],rank=AI_EFFORTS.findIndex(e=>e.id===effort.id);
 if(!cap||rank<2)return codeTask?(rank===0?4300:Math.max(5200,effort.output)):Math.min(6200,effort.output);
 const ratio=[0,0,.48,.60,.76,.9,1][rank]||0;
 return Math.min(cap,Math.max(effort.output,codeTask?5500:0,Math.round(cap*ratio)));
}
export function resolveTierExecutionPlan(profile,effort,entitlement,task={}){
 if(!canUseChatEffort(profile,effort,entitlement))return null;
 const rank=AI_EFFORTS.findIndex(e=>e.id===effort.id),advanced=!!TIER_OUTPUT_CAPS[profile.id];
 const thinking=task.quickTask?"minimal":rank>=4||advanced&&rank>=2?"high":rank>=2?"medium":task.fast?"minimal":"low";
 return {profileId:profile.id,maxTokens:tierGenerationBudget(profile,effort,task),thinking,advanced};
}
// Map branded levels to actual native provider settings where documented.
// Unsupported engines keep the existing prompt-based instructions.
export function nativeReasoningOptions(engine,effort,{quickTask=false}={}){
 const id=typeof effort==="string"?effort:effort?.id;
 const rank=AI_EFFORTS.findIndex(e=>e.id===id);
 if(engine==="@cf/deepseek-ai/deepseek-v4.1-flash-1017")
  return {reasoning_effort:quickTask||id==="basic"?"none":rank<2?"low":rank<5?"high":"max"};
 if(engine==="@cf/zai-org/glm-5.3")
  return {reasoning_effort:quickTask||rank<2?"low":rank<5?"high":"max"};
 return {};
}
export function modelRunOptions(profile,effort,system,messages){
 const intensity=Math.max(0,AI_EFFORTS.findIndex(v=>v.id===effort.id));
 const instruction=[
  "Jawab langsung dan ringkas.",
  "Beri contoh dan penjelasan praktis.",
  "Periksa konteks, asumsi, dan apakah jawaban benar.",
  "Tuliskan solusi, kemudian periksa keterbatasan dan alternatif.",
  "Prioritaskan akurasi. Periksa konsistensi, risiko dan pengujian yang disarankan.",
  "Bangun solusi mendalam dan periksa kualitas, asumsi, risiko, serta beberapa alternatif.",
  "Pecah masalah kompleks ke komponen, validasi solusi dan berikan rekomendasi implementasi teruji tanpa mengklaim langkah yang belum dikerjakan."
 ][intensity];
 return {messages:[{role:"system",content:system+" "+instruction+" "+(profile.specialty||"")},...messages],
  max_tokens:tierGenerationBudget(profile,effort),temperature:effort.id==="low"?.45:.50,...nativeReasoningOptions(profile.engine,effort)};
}


// Adaptive response planning is separate from entitlement and billing.
// It cannot upgrade a model, select an unauthorized provider, or debit credits.
// Response formatting is a presentation policy, not an entitlement upgrade.
// Keep user-requested style and the actual tool result authoritative.
export function responseFormattingGuidance(profile,question=""){
 const q=String(question||"");
 const practical=/\b(?:hitung|rumus|matematika|fisika|kimia|analisis|bandingkan|perbandingan|audit|langkah|tutorial|laporan|kode|coding|program|algoritma)\b/i.test(q)||profile?.id==="deep";
 return "FORMAT JAWABAN: Mulai dari inti; ikuti bahasa dan format yang diminta pengguna. "+
 (practical?"Untuk materi teknis, gunakan judul seperlunya, langkah bernomor, poin penting tebal, dan tabel Markdown jika benar-benar membantu perbandingan. ":"Untuk percakapan biasa gunakan paragraf alami; jangan memaksakan judul, tabel atau penebalan. ")+
 "Gunakan notasi matematika konsisten: \\( ... \\) untuk rumus inline dan \\[ ... \\] untuk rumus blok. Jelaskan simbol dan satuan jika relevan. Blok kode harus diberi label bahasa, berisi kode utuh, dan ditutup. Bila pengguna meminta format mentah (JSON, CSV, kode saja), patuhi format tersebut. Jangan menyebut file, gambar, video atau audio selesai sebelum sistem alat benar-benar mengonfirmasi hasil. Jangan menyatakan sumber web terverifikasi hanya karena ada tautan. Jika tugas tidak didukung alat, jelaskan batas spesifik dan alternatif yang sesuai, bukan mengganti hasil diam-diam.";
}
export function classifyReasoningProfile(prompt="",{hasFile=false,codeTask=false,careful=false}={}){
 const text=String(prompt||"").trim();
 const deep=hasFile||codeTask||careful||text.length>750||/```[\s\S]*```/.test(text)||
  /\b(?:audit|arsitektur|refactor|debug|patch|diff|algoritma|analisis mendalam|buktikan|integral|diferensial|strategi|rencana bisnis|dokumen lengkap|hitung detail|buatkan aplikasi|full code)\b/i.test(text);
 if(deep)return {id:"deep",directive:"Tentukan hasil yang diminta dan batasannya. Pecah tugas menjadi bagian yang perlu dikerjakan. Periksa asumsi, konsistensi, sumber, kasus tepi dan keterbatasan. Berikan hasil konkret; jangan sekadar mengulang tugas. Jangan mengaku telah menjalankan pengujian atau alat tanpa bukti."};
 const fast=/^(?:halo|hai|hi|apa kabar|terima kasih|makasih|ok|oke)[!.? ]*$/i.test(text);
 if(fast)return {id:"fast",directive:"Balas secara alami, singkat, dan langsung."};
 return {id:"balanced",directive:"Jawab sesuai kebutuhan dengan hasil inti, penjelasan dan contoh praktis bila relevan. Jangan memberi tutorial jika pengguna meminta hasil jadi."};
}

// Shared plan guidance is descriptive. Never reject an ordinary question by
// subject or guessed difficulty; enforce only actual entitlement and quotas.
export const EFFORT_GUIDE=Object.freeze({
 basic:{use:"Chat, curhat, terjemahan, belajar, soal sederhana, ide, ringkasan, kode dan dokumen singkat.",limit:"Keluaran pendek, mesin internal, tanpa peninjauan multi-model berbayar; media tidak otomatis gratis.",next:"low"},
 low:{use:"Tanya jawab praktis, penjelasan ringkas, kode kecil dan perbaikan sederhana.",limit:"Anggaran rendah; tidak cocok untuk laporan panjang atau audit kompleks.",next:"medium"},
 medium:{use:"Materi dengan contoh, tulisan terstruktur, tabel data, kode menengah.",limit:"Penalaran dan pemeriksaan mendalam masih terbatas.",next:"high"},
 high:{use:"Analisis asumsi, soal bertahap, debugging dan perbandingan solusi.",limit:"Audit lintas provider hanya jika profil, izin dan konfigurasi mendukung.",next:"extreme"},
 extreme:{use:"Rencana proyek, studi kasus, evaluasi alternatif dan kode lebih kompleks.",limit:"Tidak menjamin eksekusi kode, akses web atau kebenaran semua fakta.",next:"hard-extreme"},
 "hard-extreme":{use:"Arsitektur, kritik solusi, revisi dan investigasi bug sulit.",limit:"Perencanaan tambahan mengikuti jenis tugas; batas provider tetap berlaku.",next:"ultra-extreme"},
 "ultra-extreme":{use:"Analisis panjang, audit asumsi, sintesis dan pemeriksaan tambahan.",limit:"Pemeriksaan tambahan dapat gagal; fallback memiliki anggaran lebih kecil.",next:"astra-max"},
 "astra-max":{use:"Anggaran tertinggi profil terpilih untuk sintesis, penalaran dan proyek sulit.",limit:"Bukan akses tanpa batas; alat yang belum terhubung tetap tidak tersedia.",next:null}
});
export function researchPageBudget(effort){
 return ({basic:1,low:1,medium:2,high:2,extreme:3,"hard-extreme":3,"ultra-extreme":4,"astra-max":4})[effort?.id]||1;
}
export function modelCapabilityGuide(profile,effort,entitlement={}){
 if(!profile||!effort)return null;
 const guide=EFFORT_GUIDE[effort.id];if(!guide)return null;
 const allowed=canUseChatEffort(profile,effort,entitlement);
 const requested=tierGenerationBudget(profile,effort);
 return {model:profile.id,effort:effort.id,allowed,use:guide.use,limit:guide.limit,
  nextEffort:guide.next,chatCredits:priceForAI(profile,effort,"chat"),
  outputBudget:requested,codeBudget:tierGenerationBudget(profile,effort,{codeTask:true}),
  researchPages:researchPageBudget(effort),requiresMembership:!isUnmeteredChatProfile(profile),
  minimumPlan:{period:profile.minPeriod,tier:profile.minTier},
  mediaSeparate:true,providerDependent:true};
}
export function tierUpgradeHint(profile,effort,entitlement){
 if(!profile||!effort)return null;
 if(!canUseProfile(profile,entitlement))return {kind:"membership",period:profile.minPeriod,tier:profile.minTier,model:profile.id,effort:effort.id};
 if(effort.id==="basic"&&!isUnmeteredChatProfile(profile))return {kind:"selection",model:profile.id,effort:"low"};
 if(!canUseChatEffort(profile,effort,entitlement))return {kind:"membership",period:"weekly",tier:"starter",model:profile.id,effort:effort.id};
 return null;
}
