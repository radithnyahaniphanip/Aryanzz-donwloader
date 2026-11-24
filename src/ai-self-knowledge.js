/* Accurate self-knowledge for ARYANZZ AI: model names are product profiles,
 * not independent proprietary foundation models. Only claim runtime readiness
 * from the actual provider status, never from catalog marketing.
 */
import {AI_PROFILES,AI_EFFORTS,BASIC_EFFORT,AI_PLAN_MODELS,publicAiCatalog} from "./ai-models.js";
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
  return "FAKTA PRODUK ARYANZZ: Ada 15 profil model berjenjang menurut membership (gratis, mingguan, bulanan, tahunan) dan 1 tingkat Dasar gratis plus 7 tingkat berbayar (Rendah sampai Astra Max). Profil adalah nama produk yang terhubung ke model pihak lain, bukan 15 AI yang dilatih terpisah. Tingkat penalaran memengaruhi anggaran proses dan biaya kredit untuk model berbayar; tiga model Dasar gratis tidak memotong kredit, tanpa jendela lima jam; batas anti-spam harian dan kapasitas tetap berlaku; tidak menjamin akurasi absolut. Fitur chat, foto, coding, media, dan web berfungsi hanya jika penyedia, kuota dan akses tersedia. JAWAB PERMINTAAN PENGGUNA, bukan ulangi daftar model. Bila ditanya pengertian/fungsi/manfaat/cara pakai, jelaskan keempatnya dengan contoh nyata. Contoh: Rendah untuk tanya cepat, High untuk latihan pelajaran, Astra Max untuk proyek sulit yang perlu pemeriksaan. Jika pilihan terkunci, terangkan itu karena membership, bukan karena saldo kredit. Jangan mengaku kemampuan yang belum diuji.";
 }
 const models=AI_PROFILES.map((p,i)=>
  `${i+1}. ${p.name} (${periodLabel[p.minPeriod]} ${tierLabel[p.minTier]||""}) — ${p.description}. ${p.twoPass?"Dapat memakai tahap perencanaan.":""}`
 ).join("\n");
 const efforts=[BASIC_EFFORT,...AI_EFFORTS].map((e,i)=>
  `${i+1}. ${e.label}: ${e.detail}; alokasi output maksimum konfigurasi ${e.output} token.`
 ).join("\n");
 return "PENGETAHUAN RESMI ARYANZZ AI (kode katalog, bukan bukti runtime):\n"+
  "ARYANZZ AI adalah produk berbasis Cloudflare Worker; 15 nama model di bawah adalah profil/tingkat layanan yang memanggil model dasar pihak lain, bukan 15 model fondasi dilatih ARYANZZ sendiri. Mesin yang berhasil dipakai bisa berupa fallback.\n"+
  "Urutan profil yang dikonfigurasi:\n"+models+"\n"+
  "Dasar gratis dan tujuh tingkat kemampuan berbayar (pengaruh pada detail, langkah, biaya kredit, bukan jaminan kecerdasan absolut):\n"+efforts+"\n"+
  "Katalog paket: "+JSON.stringify(AI_PLAN_MODELS)+". Model premium tergantung masa dan tingkatan membership aktif. Model 1.7 Rollz, 2.0 Early dan 2.2 menyediakan tingkat Dasar tanpa kredit dan tanpa jendela lima jam. Semua tingkat Rendah sampai Astra Max memerlukan membership aktif dan kredit yang cukup. Topux 2.4 mengikuti paket mingguan Starter ke atas. Anti-spam dan ketersediaan penyedia tetap berlaku.\n"+
  "Kemampuan tersedia di produk: chat & coding; pencarian web otomatis jika provider mendukung; pembaca halaman publik; katalog alat; mode gambar, video, suara MP3, musik original MP3 hanya bila penyedia, membership, kredit dan pengaturan server tersedia. Sebagian alat website dijalankan melalui klik pengguna, bukan AI dapat menjalankan semua plugin otomatis.\n"+
  "Integrasi provider: API OpenAI, Claude (Anthropic), Gemini adalah koneksi penyedia, bukan penggabungan permanen identitas ChatGPT/Claude. Status koneksi harus dicek dari /api/ai/status.\n"+
  "Jika ditanya, jelaskan definisi, fungsi, manfaat praktis, urutan seluruh model serta perbedaan tingkat kemampuan; sebut keterbatasan secara akurat. Jangan menjanjikan fungsi belum teruji, kapasitas model superior, atau render file tanpa bukti.";
}
export function publicAryanzzCapabilities(entitlement){
 return {identity:"ARYANZZ AI",definition:"Asisten digital ARYANZZ berbasis Cloudflare Worker dan penyedia AI yang dikonfigurasi",independentFoundationModels:false,
  modelCount:AI_PROFILES.length,effortCount:AI_EFFORTS.length,freeEffortCount:1,totalEffortCount:AI_EFFORTS.length+1,...publicAiCatalog(entitlement)};
}


// Answer explicit product capability questions from the actual product
// configuration rather than letting a foundation model describe itself.
export function directCapabilityAnswer(question,env={}){
 const q=String(question||"").toLowerCase().trim().replace(/[?!.,]+$/,"").replace(/\s+/g," ");
 // Keep these tightly anchored: a real task mentioning capabilities still goes to the AI.
 const identity=/^(?:(?:kamu|lu|lo|anda) (?:adalah )?(?:ai aryanzz|aryanzz(?: ai)?)(?: kan| ya| bukan)?|siapa (?:kamu|lu|lo|anda)|(?:kamu|lu|lo|anda) siapa)$/;
 if(identity.test(q))return "Iya, aku ARYANZZ AI. Aku asisten digital untuk belajar, bekerja, membuat karya dan membantu menyelesaikan tugas.";
 const direct=/^(?:(?:hai|halo) )?(?:(?:kamu|lu|lo|anda|aryanzz(?: ai)?) (?:bisa (?:apa aja|apa saja|apa|ngapain)|punya kemampuan apa(?: saja| aja)?|punya fitur apa(?: saja| aja)?)|(?:apa(?: saja| aja)? (?:kemampuan|fitur) (?:kamu|lu|lo|anda|aryanzz(?: ai)?))|(?:(?:kemampuan|fitur) (?:kamu|lu|lo|anda|aryanzz(?: ai)?) (?:apa(?: saja| aja)?|ada apa aja))|(?:bisa apa(?: saja| aja)?|fitur apa(?: saja| aja)?|kemampuan apa(?: saja| aja)?))(?: (?:aryanzz(?: ai)?|kamu|lu|lo|dong|ya))?$/;
 if(!direct.test(q))return null;
 const local=env.ARYANZZ_LOCAL_VISUAL_ONLY==="true";
 const visual=local?"video ilustrasi lokal pemandangan atau bentuk 3D (bukan video fotorealistik bebas)":"video melalui penyedia yang tersedia";
 return "Aku ARYANZZ AI, asisten untuk belajar, bekerja, dan membuat karya digital.\n\n"+
  "**Yang bisa kamu minta:**\n"+
  "- **Belajar:** pembahasan soal, rumus, penjelasan materi SD hingga perguruan tinggi, dan latihan.\n"+
  "- **Menulis dan bekerja:** membuat naskah, laporan, surat, ide bisnis, serta membantu menyusun dokumen PDF, DOCX, dan XLSX, serta PPTX.\n"+
  "- **Coding:** menulis dan meninjau kode, membantu membuat website dan game, serta mencari penyebab error. Kode tetap perlu diuji.\n"+
  "- **Media:** membuat gambar dan "+visual+", serta voice-over dan musik MP3 sesuai ketersediaan generator.\n"+
  "- **Analisis:** membaca lampiran yang didukung dan mencari informasi web jika alat tersedia.\n"+
  "- **Personalisasi:** preferensi akun, skill personal dan konteks percakapan. Lihat 37 kelompok kemampuan beserta statusnya di Discover; tidak semua integrasi sudah aktif.\n\n"+
  "Percakapan Dasar gratis pada Rollz, Early dan 2.2: dapat belajar, curhat, menerjemahkan, menulis, membuat kode dan dokumen sederhana. Tingkat Rendah hingga Astra Max memerlukan membership dan kredit untuk chat, dengan anggaran dan pemeriksaan yang berbeda. Analisis foto, media dan generator punya tarif serta izin tersendiri, termasuk penggunaan kredit bonus bila didukung. Upgrade tidak otomatis mengaktifkan alat yang belum terhubung.\n\n"+
  "Coba langsung, misalnya: “Jelaskan hukum Newton dengan contoh”, “Buatkan laporan PDF tentang energi”, atau “Buat video pemandangan 16:9”.";
}
