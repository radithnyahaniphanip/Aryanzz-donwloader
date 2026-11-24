/* Accurate self-knowledge for ARYANZZ AI: model names are product profiles,
 * not independent proprietary foundation models. Only claim runtime readiness
 * from the actual provider status, never from catalog marketing.
 */
import {AI_PROFILES,AI_EFFORTS,AI_PLAN_MODELS,publicAiCatalog} from "./ai-models.js";
const periodLabel={free:"Gratis",weekly:"Mingguan",monthly:"Bulanan",yearly:"Tahunan"};
const tierLabel={free:"Gratis",starter:"Starter",pro:"Pro",ultra:"Ultra",max:"Max"};
export function asksAboutAryanzzModels(text){
 const s=String(text||"").toLowerCase();
 return /\b(aryanzz|model(?:-model)?|kemampuan|capabilit|fitur ai|tentang (?:kamu|dirimu|ai))\b/i.test(s)&&
  /\b(jelaskan|pengertian|apa itu|apa saja|fungsi|manfaat|daftar|urutan|semua|tertinggi|terendah|perbedaan|bedanya|kemampuan|model|bisa apa|siapa kamu)\b/i.test(s);
}
export function aryanzzSelfKnowledge(question=""){
 const query=String(question||"").toLowerCase();
 const asksFullList=!query||/\b(daftar|semua model|urutan model|satu per satu|tiap model|setiap model|masing.masing model|15 model|model apa saja)\b/i.test(query);
 if(!asksFullList){
  // A giant catalog in the system prompt produced repetitive explanations.
  return "FAKTA PRODUK ARYANZZ: Ada 15 profil model berjenjang menurut membership (gratis, mingguan, bulanan, tahunan) dan 7 tingkat penalaran (Rendah sampai Astra Max). Profil adalah nama produk yang terhubung ke model pihak lain, bukan 15 AI yang dilatih terpisah. Tingkat penalaran memengaruhi anggaran proses dan biaya kredit untuk model berbayar; tiga model gratis permanen tidak memotong kredit atau jatah 10/5 jam; tidak menjamin akurasi absolut. Fitur chat, foto, coding, media, dan web berfungsi hanya jika penyedia, kuota dan akses tersedia. JAWAB PERMINTAAN PENGGUNA, bukan ulangi daftar model. Bila ditanya pengertian/fungsi/manfaat/cara pakai, jelaskan keempatnya dengan contoh nyata. Contoh: Rendah untuk tanya cepat, High untuk latihan pelajaran, Astra Max untuk proyek sulit yang perlu pemeriksaan. Jika pilihan terkunci, terangkan itu karena membership, bukan karena saldo kredit. Jangan mengaku kemampuan yang belum diuji.";
 }
 const models=AI_PROFILES.map((p,i)=>
  `${i+1}. ${p.name} (${periodLabel[p.minPeriod]} ${tierLabel[p.minTier]||""}) — ${p.description}. ${p.twoPass?"Dapat memakai tahap perencanaan.":""}`
 ).join("\n");
 const efforts=AI_EFFORTS.map((e,i)=>
  `${i+1}. ${e.label}: ${e.detail}; alokasi output maksimum konfigurasi ${e.output} token.`
 ).join("\n");
 return "PENGETAHUAN RESMI ARYANZZ AI (kode katalog, bukan bukti runtime):\n"+
  "ARYANZZ AI adalah produk berbasis Cloudflare Worker; 15 nama model di bawah adalah profil/tingkat layanan yang memanggil model dasar pihak lain, bukan 15 model fondasi dilatih ARYANZZ sendiri. Mesin yang berhasil dipakai bisa berupa fallback.\n"+
  "Urutan profil yang dikonfigurasi:\n"+models+"\n"+
  "Tujuh tingkat kemampuan (pengaruh pada detail, langkah, biaya kredit, bukan jaminan kecerdasan absolut):\n"+efforts+"\n"+
  "Katalog paket: "+JSON.stringify(AI_PLAN_MODELS)+". Model premium tergantung masa dan tingkatan membership aktif. Model 1.7 Rollz, 2.0 Early, dan 2.2 punya jatah bersama 10 chat gratis per 5 jam pada tingkat Rendah; setelah habis, setiap pesan Rendah menggunakan 1 kredit, atau menunggu reset jatah. Penalaran Medium atau di atas memerlukan kredit langsung (Medium 2, High 3 dan seterusnya), bukan gratis tak terbatas. Topux 2.4 tetap berbayar kredit, dan jatah gratis 10/5 jam hanya dapat dipakai sesuai ketersediaan jatah yang sama. Anti-spam dan ketersediaan penyedia tetap berlaku.\n"+
  "Kemampuan tersedia di produk: chat & coding; pencarian web otomatis jika provider mendukung; pembaca halaman publik; katalog alat; mode gambar, video, suara MP3, musik original MP3 hanya bila penyedia, membership, kredit dan pengaturan server tersedia. Sebagian alat website dijalankan melalui klik pengguna, bukan AI dapat menjalankan semua plugin otomatis.\n"+
  "Integrasi provider: API OpenAI, Claude (Anthropic), Gemini adalah koneksi penyedia, bukan penggabungan permanen identitas ChatGPT/Claude. Status koneksi harus dicek dari /api/ai/status.\n"+
  "Jika ditanya, jelaskan definisi, fungsi, manfaat praktis, urutan seluruh model serta perbedaan tingkat kemampuan; sebut keterbatasan secara akurat. Jangan menjanjikan fungsi belum teruji, kapasitas model superior, atau render file tanpa bukti.";
}
export function publicAryanzzCapabilities(entitlement){
 return {identity:"ARYANZZ AI",definition:"Asisten digital ARYANZZ berbasis Cloudflare Worker dan penyedia AI yang dikonfigurasi",independentFoundationModels:false,
  modelCount:AI_PROFILES.length,effortCount:AI_EFFORTS.length,...publicAiCatalog(entitlement)};
}
