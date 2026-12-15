/*
 * Shiro ARYANZZ is the single public assistant identity. Paid membership plans
 * select an internal execution profile; users do not select separate branded AIs.
 * All inference and media access remains subject to configured providers,
 * verified entitlements, quotas and ARYANZZ Credits.
 */
export const BASIC_EFFORT=null;
export const AI_EFFORTS=Object.freeze([
 {id:"low",label:"Ringan",levelPercent:80,factor:1,output:950,steps:5,detail:"Respons cepat untuk tugas sederhana"},
 {id:"medium",label:"Standar",levelPercent:100,factor:2,output:1550,steps:6,detail:"Penjelasan lengkap dengan contoh"},
 {id:"high",label:"Cermat",levelPercent:150,factor:3,output:2400,steps:7,detail:"Memeriksa solusi, asumsi dan langkah penting"},
 {id:"extreme",label:"Mendalam",levelPercent:200,factor:5,output:3700,steps:8,detail:"Perencanaan bertahap untuk tugas kompleks"},
 {id:"hard-extreme",label:"Lanjutan",levelPercent:250,factor:8,output:5200,steps:8,detail:"Rancangan, kritik dan revisi jawaban"},
 {id:"ultra-extreme",label:"Intensif",levelPercent:300,factor:10,output:6500,steps:8,detail:"Analisis panjang dengan audit dan alternatif"},
 {id:"astra-max",label:"Maksimal",levelPercent:400,factor:12,output:7600,steps:8,detail:"Penalaran paling intensif dengan revisi dan pemeriksaan konsistensi"}
]);
// One internal execution profile is routed behind the single public Shiro identity.
// The active weekly, monthly or yearly membership tier selects the internal execution profile.
export const AI_PLAN_MODELS=Object.freeze({
 weekly:Object.freeze({starter:"topux",pro:"arzrall",ultra:"ox30",max:"tirl36"}),
 monthly:Object.freeze({starter:"throls37",pro:"astrail40",ultra:"ultra44",max:"hxultra49"}),
 yearly:Object.freeze({starter:"astrarail",pro:"zouxultra",ultra:"throxfolr",max:"hourfix"})
});
const tierForProfile=(id,period)=>Object.keys(AI_PLAN_MODELS[period]||{}).find(t=>AI_PLAN_MODELS[period][t]===id)||"max";
const create=(id,name,minPeriod,chatBase,imageBase,engine,description,opts={})=>
 Object.freeze({id,name,minPeriod,minTier:tierForProfile(id,minPeriod),chatBase,imageBase,engine,description,...opts});
// Compatibility exports are intentionally empty: there is no public free AI profile.
export const UNMETERED_CHAT_MODELS=Object.freeze([]);
export const isUnmeteredChatProfile=()=>false;
export const AI_PROFILES=Object.freeze([
 create("topux","ARYANZZ 2.4 Topux","weekly",1,5,"@cf/zai-org/glm-4.7-flash","Internal execution profile for fast everyday tasks"),
 create("arzrall","ARYANZZ 2.7 Arzrall","weekly",2,7,"@cf/google/gemma-4-26b-a4b-it","Internal execution profile for analysis, learning and planning"),
 create("ox30","ARYANZZ 3.0 OX","weekly",3,9,"@cf/openai/gpt-oss-20b","Internal execution profile for everyday programming and explanations"),
 create("tirl36","ARYANZZ 3.6 Tirl","weekly",4,11,"@cf/qwen/qwen3.8-27b","Internal execution profile for harder problem solving and code"),
 create("throls37","ARYANZZ 3.7 Throls Pro","monthly",5,14,"@cf/openai/gpt-oss-120b","Internal execution profile for long reasoning, research and advanced coding",{twoPass:true}),
 create("astrail40","ARYANZZ 4.0 Astrail","monthly",6,17,"@cf/deepseek-ai/deepseek-v4.1-flash-1017","Internal execution profile for project planning and data analysis",{twoPass:true}),
 create("ultra44","ARYANZZ 4.4 Ultra","monthly",7,20,"@cf/zai-org/glm-5.3","Internal execution profile for multi-stage tasks and advanced programming",{twoPass:true}),
 create("hxultra49","ARYANZZ 4.9 HX Ultra","monthly",9,24,"@cf/openai/gpt-oss-120b","Internal execution profile for audits and consistency checks",{twoPass:true,review:true}),
 create("astrarail","ARYANZZ Astra Rail","yearly",15,34,"@cf/zai-org/glm-5.3","Internal execution profile for research synthesis and advanced reasoning",{twoPass:true,review:true,specialty:"Gabungkan analisis teknis, pengujian asumsi, dan rencana aksi yang dapat diperiksa; utamakan akurasi daripada panjang."}),
 create("zouxultra","ARYANZZ Zoux Ultra","yearly",12,30,"@cf/openai/gpt-oss-120b","Internal execution profile for authorized security review",{twoPass:true,review:true,specialty:"Fokus pertahanan siber berizin: threat modeling, hardening, kontrol akses, audit, logging, secure coding dan mitigasi. Jangan mengklaim sudah menjalankan pemindaian."}),
 create("throxfolr","ARYANZZ Throx Folr","yearly",13,32,"@cf/zai-org/glm-5.3","Internal execution profile for game architecture and advanced code",{twoPass:true,review:true,specialty:"Beri rancangan software/game lengkap: arsitektur, file, dependensi, pengujian, performa, aksesibilitas dan langkah build. Jangan mengklaim berkas telah dieksekusi bila belum."}),
 create("hourfix","ARYANZZ Hour Fix","yearly",14,33,"@cf/deepseek-ai/deepseek-v4.1-flash-1017","Internal execution profile for deep reasoning and alternative checks",{twoPass:true,review:true,specialty:"Kerjakan masalah sulit dengan memeriksa bukti, menguji alternatif dan mengungkap ketidakpastian; jangan memberi kesan tahu sesuatu yang belum diverifikasi."})
]);
const MODEL_ALIASES=Object.freeze({
 topus:"topux",ox:"ox30",throls:"throls37",astrail:"astrail40","opus-extreme":"astrarail"
});
export const rankOf=tier=>({starter:1,pro:2,ultra:3,max:4})[tier]??0;
export const periodRankOf=period=>({weekly:1,monthly:2,yearly:3})[period]??0;
export const profileOf=id=>AI_PROFILES.find(p=>p.id===(MODEL_ALIASES[id]||id))||null;
export const effortOf=id=>AI_EFFORTS.find(e=>e.id===id)||null;
export function canUseChatEffort(profile,effort,entitlement={}){
 const creditOnlyBase=entitlement?.creditOnly===true&&profile?.id==="topux";
 return !!profile&&!!effort&&effort.id!=="basic"&&
  (canUseProfile(profile,entitlement)||creditOnlyBase);
}
export function canUseProfile(profile,entitlement={}){
 if(!profile||entitlement?.active!==true)return false;
 return periodRankOf(entitlement.period)>=periodRankOf(profile.minPeriod)&&
  (periodRankOf(entitlement.period)>periodRankOf(profile.minPeriod)||
   rankOf(entitlement.tier)>=rankOf(profile.minTier));
}
export function featuredAiProfile(entitlement={}){
 if(entitlement?.active!==true)return null;
 return AI_PLAN_MODELS[entitlement.period]?.[entitlement.tier]||null;
}
export function autoEffortForTask(text,{hasFile=false,codeTask=false,quickTask=false,deep=false}={}){
 const q=String(text||"");
 if(quickTask)return effortOf("low");
 if(codeTask||hasFile||/\b(?:proyek penuh|full project|arsitektur|refactor total|audit menyeluruh|analisis mendalam|deep research|tesis|disertasi|debugging kompleks|gabungkan seluruh kode)\b/i.test(q))return effortOf("astra-max");
 if(deep||/\b(?:riset mendalam|research|bandingkan secara mendalam|analisis komprehensif|kajian literatur|evaluasi menyeluruh)\b/i.test(q))return effortOf("ultra-extreme");
 if(/\b(?:analisis|analisa|perbandingan|debug|pemrograman|coding|hitung bertahap|buktikan|evaluasi|sumber akademik)\b/i.test(q))return effortOf("extreme");
 if(/\b(?:jelaskan|uraikan|rangkuman|ringkas|belajar|tugas|contoh|terjemahkan)\b/i.test(q))return effortOf("high");
 return effortOf("medium");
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
 if(!profile||!effort||effort.id==="basic"||effort.id==="auto")return null;
 const base=kind==="image"?profile.imageBase:profile.chatBase;
 const index=AI_PROFILES.findIndex(item=>item.id===profile.id);
 const premiumStart=AI_PROFILES.findIndex(item=>item.id==="hxultra49");
 const affordable=index>=0&&index<premiumStart;
 const factor=affordable?BUDGET_EFFORT_FACTORS[effort.id]:effort.factor;
 const effortIndex=Math.max(0,AI_EFFORTS.findIndex(e=>e.id===effort.id));
 return Math.max(1,Math.ceil(base*(factor??effort.factor)),affordable?base+effortIndex:0);
}
export function publicAiCatalog(entitlement={active:false,tier:null,period:null}){
 const state=typeof entitlement==="string"?{tier:null,active:false,period:null}:entitlement;
 const creditOnly=!state?.active&&!state?.testOnly;
 const featured=state?.active?profileOf(featuredAiProfile(state)):creditOnly?profileOf("topux"):null;
 const effective=creditOnly?{...state,creditOnly:true}:state;
 const publicModel={
  id:"shiro",name:"Shiro ARYANZZ",
  minPeriod:creditOnly?"free":featured?(state.period||"weekly"):"weekly",
  minTier:creditOnly?null:featured?(state.tier||"starter"):"starter",
  description:creditOnly?
   "Shiro dapat digunakan tanpa langganan selama saldo ARYANZZ Credits mencukupi.":
   "Satu asisten AI terpadu. Shiro memilih jalur penalaran dan layanan yang tersedia secara otomatis berdasarkan tugas dan hak akses.",
  unlocked:!!featured,creditOnly,
  pipeline:creditOnly?"Akses berbasis Credits · tanpa membership":
   featured?"Pemrosesan otomatis melalui layanan yang tersedia":"Membership Shiro diperlukan"
 };
 const safeGuide=effort=>{
  const guide=modelCapabilityGuide(featured,effort,effective);
  if(!guide)return null;
  return {...guide,model:"shiro",minimumPlan:creditOnly?null:{period:state.period,tier:state.tier}};
 };
 return {
  models:[publicModel],
  efforts:[
   {id:"auto",label:"Otomatis",factor:1,output:0,detail:"Shiro memilih tingkat penalaran berdasarkan tugas.",unlocked:!!featured},
   ...AI_EFFORTS.map(e=>({...e,unlocked:!!featured}))
  ],
  guides:featured?AI_EFFORTS.map(safeGuide).filter(Boolean):[],
  costs:featured?AI_EFFORTS.map(e=>({model:"shiro",effort:e.id,
   chat:priceForAI(featured,e,"chat"),image:priceForAI(featured,e,"image"),video:videoCostForEffort(e)})):[],
  access:{period:state?.active?state.period:null,tier:state?.tier||null,
   featuredModelId:featured?"shiro":null,cumulative:true,requiresMembership:!featured&&!creditOnly,
   creditOnly,identity:"Shiro ARYANZZ"}
 };
}
// The branded tiers share the real provider models. These budgets are ceilings,
// not guarantees of output length, upstream quota, or successful verification.
export const TIER_OUTPUT_CAPS=Object.freeze({throls37:6000,astrail40:6000,ultra44:6000,hxultra49:6000,astrarail:6000,zouxultra:6000,throxfolr:6000,hourfix:6000});
export function tierGenerationBudget(profile,effort,{quickTask=false,codeTask=false}={}){
 if(!profile||!effort)return 0;
 if(quickTask&&!codeTask)return Math.min(1150,effort.output,6000);
 const cap=Math.min(6000,TIER_OUTPUT_CAPS[profile.id]||6000),rank=AI_EFFORTS.findIndex(e=>e.id===effort.id);
 if(rank<2)return codeTask?Math.min(6000,rank===0?4300:Math.max(5200,effort.output)):Math.min(6000,effort.output);
 const ratio=[0,0,.48,.60,.76,.9,1][rank]||0;
 return Math.min(6000,cap,Math.max(effort.output,codeTask?5500:0,Math.round(cap*ratio)));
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
  return {reasoning_effort:quickTask?"none":rank<2?"low":rank<5?"high":"max"};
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
 low:{use:"Tanya jawab praktis, penjelasan ringkas, kode kecil dan perbaikan sederhana.",limit:"Anggaran rendah; tidak cocok untuk laporan panjang atau audit kompleks.",next:"medium"},
 medium:{use:"Materi dengan contoh, tulisan terstruktur, tabel data, kode menengah.",limit:"Penalaran dan pemeriksaan mendalam masih terbatas.",next:"high"},
 high:{use:"Analisis asumsi, soal bertahap, debugging dan perbandingan solusi.",limit:"Audit lintas provider hanya jika profil, izin dan konfigurasi mendukung.",next:"extreme"},
 extreme:{use:"Rencana proyek, studi kasus, evaluasi alternatif dan kode lebih kompleks.",limit:"Tidak menjamin eksekusi kode, akses web atau kebenaran semua fakta.",next:"hard-extreme"},
 "hard-extreme":{use:"Arsitektur, kritik solusi, revisi dan investigasi bug sulit.",limit:"Perencanaan tambahan mengikuti jenis tugas; batas provider tetap berlaku.",next:"ultra-extreme"},
 "ultra-extreme":{use:"Analisis panjang, audit asumsi, sintesis dan pemeriksaan tambahan.",limit:"Pemeriksaan tambahan dapat gagal; fallback memiliki anggaran lebih kecil.",next:"astra-max"},
 "astra-max":{use:"Anggaran tertinggi profil terpilih untuk sintesis, penalaran dan proyek sulit.",limit:"Bukan akses tanpa batas; alat yang belum terhubung tetap tidak tersedia.",next:null}
});
export function researchPageBudget(effort){
 return ({low:1,medium:2,high:2,extreme:3,"hard-extreme":3,"ultra-extreme":4,"astra-max":4})[effort?.id]||1;
}
export function modelCapabilityGuide(profile,effort,entitlement={}){
 if(!profile||!effort)return null;
 const guide=EFFORT_GUIDE[effort.id];if(!guide)return null;
 const allowed=canUseChatEffort(profile,effort,entitlement);
 const requested=tierGenerationBudget(profile,effort);
 return {model:"shiro",effort:effort.id,allowed,use:guide.use,limit:guide.limit,
  nextEffort:guide.next,chatCredits:priceForAI(profile,effort,"chat"),
  outputBudget:requested,codeBudget:tierGenerationBudget(profile,effort,{codeTask:true}),
  researchPages:researchPageBudget(effort),requiresMembership:entitlement?.creditOnly!==true,
  minimumPlan:entitlement?.creditOnly===true?null:{period:profile.minPeriod,tier:profile.minTier},
  mediaSeparate:true,providerDependent:true};
}
export function tierUpgradeHint(profile,effort,entitlement){
 if(!profile||!effort)return null;
 if(!canUseProfile(profile,entitlement))return {kind:"membership",period:profile.minPeriod,tier:profile.minTier,model:"shiro",effort:effort.id};
 if(!canUseChatEffort(profile,effort,entitlement))return {kind:"membership",period:"weekly",tier:"starter",model:"shiro",effort:effort.id};
 return null;
}
