/* ARYANZZ names are product-level routing profiles, not separately trained proprietary LLMs.
   The underlying open models run on Cloudflare Workers AI; capabilities are not guaranteed. */
export const AI_EFFORTS=Object.freeze([
 {id:"low",label:"Rendah",factor:1,output:650,steps:4,detail:"Cepat untuk tugas sederhana"},
 {id:"medium",label:"Medium",factor:2,output:1050,steps:5,detail:"Jawaban lebih lengkap"},
 {id:"high",label:"High",factor:3,output:1650,steps:6,detail:"Analisis lebih mendalam"},
 {id:"extreme",label:"Extreme",factor:5,output:2500,steps:7,detail:"Tahap perencanaan tambahan"},
 {id:"hard-extreme",label:"Hard Extreme",factor:8,output:3200,steps:8,detail:"Pemrosesan paling intensif"}
]);
export const AI_PROFILES=Object.freeze([
 {id:"topus",name:"ARYANZZ 2.4 Topus",minTier:"free",chatBase:1,imageBase:5,engine:"@cf/meta/llama-3.1-8b-instruct-fp8",
  description:"Ringan: pertanyaan sehari-hari, ide, dan ilustrasi cepat"},
 {id:"ox",name:"ARYANZZ 2.9 OX",minTier:"starter",chatBase:2,imageBase:8,engine:"@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  description:"Percakapan lebih panjang dan penyusunan jawaban yang rinci"},
 {id:"throls",name:"ARYANZZ 3.4 Throls",minTier:"pro",chatBase:3,imageBase:12,engine:"@cf/openai/gpt-oss-20b",
  description:"Pemrosesan bernalar, coding dan penjelasan langkah demi langkah"},
 {id:"astrail",name:"ARYANZZ Astrail 4.0",minTier:"ultra",chatBase:5,imageBase:18,engine:"@cf/openai/gpt-oss-120b",
  description:"Analisis tugas sulit dengan konteks dan pemrosesan lebih luas"},
 {id:"opus-extreme",name:"ARYANZZ Opus Extreme",minTier:"max",chatBase:8,imageBase:25,engine:"@cf/openai/gpt-oss-120b",twoPass:true,
  description:"Perencanaan dan pemeriksaan jawaban bertahap untuk tugas kompleks"}
]);
export const rankOf=tier=>({free:0,starter:1,pro:2,ultra:3,max:4})[tier]??0;
export const profileOf=id=>AI_PROFILES.find(p=>p.id===id)||null;
export const effortOf=id=>AI_EFFORTS.find(e=>e.id===id)||null;
export function priceForAI(profile,effort,kind,web=false){
 if(!profile||!effort)return null;
 const base=kind==="image"?profile.imageBase:profile.chatBase;
 const extra=kind==="chat"&&web?2:0;
 return base*effort.factor+extra;
}
export function publicAiCatalog(tier="free"){
 const rank=rankOf(tier);
 return {models:AI_PROFILES.map(({engine,twoPass,...p})=>({...p,unlocked:rank>=rankOf(p.minTier),
  pipeline:twoPass?"Dua tahap: rancangan lalu jawaban":"Model tunggal"})),
  efforts:AI_EFFORTS,costs:AI_PROFILES.flatMap(p=>AI_EFFORTS.map(e=>({model:p.id,effort:e.id,
   chat:priceForAI(p,e,"chat"),image:priceForAI(p,e,"image")})))};
}
export function modelRunOptions(profile,effort,system,messages){
 const intensity=AI_EFFORTS.findIndex(v=>v.id===effort.id);
 const instruction=[
  "Jawab langsung dan ringkas.",
  "Tinjau konteks sebelum memberi saran.",
  "Beri alasan dan contoh tanpa mengarang bukti.",
  "Periksa asumsi dan tawarkan alternatif bila relevan.",
  "Periksa konsistensi, keterbatasan, dan risiko sebelum menyimpulkan."
 ][Math.max(0,intensity)];
 return {messages:[{role:"system",content:system+" "+instruction},...messages],
  max_tokens:effort.output,temperature:effort.id==="low"?.55:.62};
}
