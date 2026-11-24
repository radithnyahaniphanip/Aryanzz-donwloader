/* Accurate self-knowledge for ARYANZZ AI: model names are product profiles,
 * not independent proprietary foundation models. Only claim runtime readiness
 * from the actual provider status, never from catalog marketing.
 */
import {AI_PROFILES,AI_EFFORTS,BASIC_EFFORT,AI_PLAN_MODELS,publicAiCatalog,profileOf,effortOf} from "./ai-models.js";
import {buildAiProductCatalog,buildAiProductBrainContext,evaluateCapabilityAccess} from "./ai-product-catalog.js";
const periodLabel={free:"Gratis",weekly:"Mingguan",monthly:"Bulanan",yearly:"Tahunan"};
const tierLabel={free:"Gratis",starter:"Starter",pro:"Pro",ultra:"Ultra",max:"Max"};
export function asksAboutAryanzzModels(text){
 const s=String(text||"").toLowerCase();
 const product=/\b(aryanzz|model(?:-model)?|kemampuan|capabilit|fitur ai|membership|upgrade|paket|batas akses)\b/i.test(s);
 const intent=/\b(jelaskan|pengertian|apa itu|apa saja|apa aja|fungsi|manfaat|daftar|urutan|semua|seluruh|tertinggi|terendah|perbedaan|bedanya|kemampuan|model|bisa apa|siapa kamu|kenapa|mengapa|tidak bisa|gak bisa|nggak bisa|terkunci|upgrade|gratis)\b/i.test(s);
 return product&&intent;
}
export function aryanzzSelfKnowledge(question="",options={}){
 return buildAiProductBrainContext({...options,question})+
  "\nINSTRUKSI JAWABAN PRODUK: Terangkan model sebagai profil layanan yang diarahkan ke engine provider; bedakan profil, effort, membership, kredit, provider, dan integrasi. Untuk pertanyaan umum, rangkum dulu lalu berikan contoh. Untuk daftar lengkap, gunakan seluruh baris katalog yang tersedia. Jangan mengklaim konfigurasi sebagai uji live.";
}
export function publicAryanzzCapabilities(entitlement){
 return {identity:"ARYANZZ AI",definition:"Asisten digital ARYANZZ berbasis Cloudflare Worker dan penyedia AI yang dikonfigurasi",independentFoundationModels:false,
  modelCount:AI_PROFILES.length,effortCount:AI_EFFORTS.length,freeEffortCount:1,totalEffortCount:AI_EFFORTS.length+1,...publicAiCatalog(entitlement)};
}


// Answer explicit product capability questions from the actual product
// configuration rather than letting a foundation model describe itself.
export function directCapabilityAnswer(question,env={},membership={},profile=null,effort=null){
 const q=String(question||"").toLowerCase().trim().replace(/[?!.,]+$/,"").replace(/\s+/g," ");
 const identity=/^(?:(?:kamu|lu|lo|anda) (?:adalah )?(?:ai aryanzz|aryanzz(?: ai)?)(?: kan| ya| bukan)?|siapa (?:kamu|lu|lo|anda)|(?:kamu|lu|lo|anda) siapa)$/;
 if(identity.test(q))return "Iya, aku ARYANZZ AI, asisten digital untuk membantu belajar, bekerja, menganalisis, menulis, coding, dan membuat karya sesuai alat yang benar-benar tersedia.";
 const selectedProfile=profile||profileOf(membership?.active?AI_PLAN_MODELS[membership.period]?.[membership.tier]||"ary22":"ary22");
 const selectedEffort=effort||effortOf(membership?.active?"low":"basic");
 const catalog=buildAiProductCatalog(env,membership,selectedProfile,selectedEffort);
 const why=/\b(kenapa|mengapa|kok|gak bisa|nggak bisa|tidak bisa|belum bisa|terkunci|locked|upgrade|gratis|batas)\b/i.test(q);
 const featurePatterns=[
  ["video",/\b(video|mp4|animasi|klip)\b/i],
  ["voice",/\b(voice.?over|tts|suara|narasi audio)\b/i],
  ["speech",/\b(dikte|mic|mikrofon|microphone|speech recognition|bacakan|baca jawaban|bacakan suara|pembacaan suara|read aloud)\b/i],
  ["music",/\b(musik|lagu original|komposisi musik)\b/i],
  ["image",/\b(gambar|image|ilustrasi|poster|logo|edit foto)\b/i],
  ["vision",/\b(foto|screenshot|analisis gambar|analisis foto)\b/i],
  ["search",/\b(internet|web search|pencarian web|cari informasi terbaru)\b/i],
  ["plugins",/\b(plugin|connector|konektor|integrasi oauth)\b/i],
  ["work",/\b(agent|otomatis|automasi|computer use|kendali komputer)\b/i]
 ];
 const matched=featurePatterns.find(([id,pattern])=>pattern.test(q));
 if(why&&matched){
  const item=catalog.capabilities.find(x=>x.id===matched[0]);
  if(item){
   const status=({configured:"terkonfigurasi (belum berarti setiap permintaan pasti berhasil)",implemented:"tersedia secara lokal",partial:"tersedia sebagian",planned:"belum dibangun/terhubung",unconfigured:"belum dikonfigurasi",disabled:"nonaktif di server", "local-only":"hanya jalur lokal"}[item.status]||item.status);
   const gate=evaluateCapabilityAccess(item.id,selectedProfile,selectedEffort,membership,item.status);
   if(!gate.technicalAvailable)
    return "Untuk "+item.name+", masalahnya bukan tingkat membership: status teknis saat ini "+status+". "+item.description+". "+(item.runtimeDetail||"Fitur perlu diaktifkan dan diuji di server.")+" Upgrade model atau penalaran saja tidak akan mengaktifkannya.";
   if(!gate.unlocked)
    return "Untuk "+item.name+", akses saat ini masih terkunci. Pilihanmu "+(selectedProfile?.name||"ARYANZZ 2.2")+" · "+(selectedEffort?.label||"Dasar")+". "+gate.reason+" Setelah syarat itu terpenuhi, fitur tetap mengikuti kredit, kuota, format file dan kesiapan provider. "+item.description+".";
   return "Untuk "+item.name+", akses model/tingkat saat ini sudah terbuka pada "+(selectedProfile?.name||"ARYANZZ 2.2")+" · "+(selectedEffort?.label||"Dasar")+". "+item.description+". "+item.access+(item.runtimeDetail?" "+item.runtimeDetail:"")+" Jika masih gagal, periksa kredit atau status provider, bukan langsung mengasumsikan model terkunci.";
  }
 }
 const direct=/^(?:(?:hai|halo) )?(?:(?:kamu|lu|lo|anda|aryanzz(?: ai)?) (?:bisa (?:apa aja|apa saja|apa|ngapain)|punya kemampuan apa(?: saja| aja)?|punya fitur apa(?: saja| aja)?)|(?:apa(?: saja| aja)? (?:kemampuan|fitur) (?:kamu|lu|lo|anda|aryanzz(?: ai)?))|(?:(?:kemampuan|fitur) (?:kamu|lu|lo|anda|aryanzz(?: ai)?) (?:apa(?: saja| aja)?|ada apa aja))|(?:bisa apa(?: saja| aja)?|fitur apa(?: saja| aja)?|kemampuan apa(?: saja| aja)?))(?: (?:aryanzz(?: ai)?|kamu|lu|lo|dong|ya))?$/;
 const broad=direct.test(q)||(/\b(semua|seluruh|apa saja|apa aja)\b/i.test(q)&&/\b(fitur|kemampuan|model|bisa)\b/i.test(q));
 if(!broad)return null;
 const freeModels=catalog.models.filter(m=>m.freeChat).map(m=>m.name).join(", ");
 const active=catalog.capabilities.filter(x=>["implemented","configured"].includes(x.status)).map(x=>x.name);
 const partial=catalog.capabilities.filter(x=>x.status==="partial"||x.status==="local-only").map(x=>x.name);
 const planned=catalog.capabilities.filter(x=>["planned","disabled","unconfigured"].includes(x.status)).map(x=>x.name);
 const modelNames=catalog.models.map(m=>m.name).join(" → ");
 const current=profile&&effort?" Pilihan saat ini: "+profile.name+" · "+effort.label+".":"";
 const benefits=" Membership Starter, Pro, Ultra dan Max memberi kredit AI serta model unggulan yang berbeda menurut periode; paket juga membuka alat sesuai tingkatnya. Contohnya Pro membuka Media Studio dan Smart Queue, Ultra membuka Video Editor dan MP4 ke MP3 Converter, sedangkan Max membuka Emote Studio dan Image Studio.";
 return "Aku ARYANZZ AI. Aku bisa membantu percakapan dan curhat, terjemahan, belajar, soal, ringkasan, ide, penulisan, coding, review kode, analisis file yang didukung, dokumen PDF, DOCX, dan XLSX, spreadsheet CSV, presentasi PPTX, serta analisis foto dan pembuatan media jika provider tersedia.\n\n"+
  "Model gratis untuk chat Dasar: "+freeModels+". Dasar dapat dipakai untuk tanya jawab, curhat, terjemahan, belajar, ringkasan, ide, kode dan dokumen singkat tanpa biaya chat kredit. Ada pembatasan anti-spam/kuota harian; media dan generator bukan otomatis gratis.\n"+
  "Urutan "+catalog.models.length+" profil: "+modelNames+". Tingkat penalaran: Dasar, Rendah, Medium, High, Extreme, Hard Extreme, Ultra Extreme dan Astra Max. Tujuh tingkat setelah Dasar memerlukan membership aktif dan kredit; model berjenjang juga mengikuti masa dan tier paket.\n"+
  "Status katalog: terpasang/terkonfigurasi — "+active.slice(0,12).join(", ")+". Sebagian — "+partial.join(", ")+". Belum tersedia atau belum dikonfigurasi — "+planned.join(", ")+". Status terkonfigurasi bukan jaminan hasil live; tabel lengkap ada di menu Model & Kemampuan.\n"+
  benefits+current+" Upgrade tidak memperbaiki provider atau integrasi yang belum dikonfigurasi.";
}
