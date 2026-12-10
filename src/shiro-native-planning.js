// In-house, text-only patterns for explicit planning requests. These are
// static application guidance, not imported skills, connectors or tool grants.
const templates=Object.freeze({
 image:"Tentukan subjek, komposisi/rasio, cahaya dan gaya yang diminta. Beri satu prompt siap salin dengan detail tersebut; jika ada batasan, masukkan hanya yang relevan.",
 storyboard:"Bagi aksi ke adegan berurutan. Per adegan tulis aksi yang terlihat, arah kamera dan perkiraan durasi; jaga kesinambungan subjek antaradegan.",
 video:"Susun kebutuhan video: rasio, durasi, pembuka, aksi utama, penutup dan arahan audio bila relevan. Beri brief siap pakai; tandai asumsi yang belum diberikan.",
 voice:"Tulis naskah yang nyaman diucapkan. Bedakan teks yang dibaca dari arahan jeda/intonasi, dan sesuaikan panjang dengan durasi bila diberikan.",
 music:"Jelaskan mood, kisaran tempo, instrumen dan susunan bagian. Usulkan motif atau arah aransemen yang orisinal; jangan menyalin lirik atau rekaman yang tidak diberikan.",
 file:"Susun bagian dan isi awal yang mudah diedit. Pertahankan tabel/kolom yang diminta serta beri nama berkas yang masuk akal bila formatnya jelas."
});
const requestHead=/^(?:(?:tolong|coba|bantu(?: saya| aku)?)\s+)?(?:buat(?:kan)?|bikin(?:kan)?|susun|rancang|tulis(?:kan)?|beri(?:kan)?|siapkan)\s+/iu;
const formatGuard=/\b(?:json|jsonl|ndjson|xml|yaml|toml|csv|tsv|svg)\b|\b(?:kode|code|output|teks|prompt|file|berkas|jawaban)\s+(?:saja|only|mentah)\b|\b(?:raw output|structured output|tanpa penjelasan|satu blok kode|verbatim|persis seperti|jangan tambahkan)\b/iu;
const actionGuard=/\b(?:render|generate|unduh|download|unggah|upload|ekspor|export|jalankan|execute|publish|terbitkan|kirimkan)\b|\b(?:dan|lalu|terus|sekalian|kemudian)\s+(?:buat(?:kan)?|bikin(?:kan)?)\s+(?:video|audio|musik|gambar|file|berkas|mp[34])\b/iu;
const match=[
 ["storyboard",/^(?:storyboard\b|(?:konsep|rencana|rancangan|outline|brief|prompt)\s+(?:untuk\s+)?(?:animasi|storyboard)\b)/iu],
 ["image",/^(?:konsep|rencana|rancangan|brief|prompt)\s+(?:untuk\s+)?(?:gambar|ilustrasi|foto|poster|desain visual|gambar sampul)\b/iu],
 ["video",/^(?:konsep|rencana|rancangan|outline|brief|prompt|naskah|skrip)\s+(?:untuk\s+)?(?:video|film pendek|video pendek)\b/iu],
 ["voice",/^(?:konsep|naskah|skrip|script|brief|rancangan)\s+(?:untuk\s+)?(?:voice[- ]?over|narasi audio|sulih suara|naskah suara)\b/iu],
 ["music",/^(?:konsep|rencana|rancangan|struktur|brief)\s+(?:untuk\s+)?(?:musik|lagu|aransemen musik|iringan musik)\b/iu],
 ["file",/^(?:kerangka|outline|rancangan|struktur|template|draf|draft)\s+(?:untuk\s+)?(?:isi\s+)?(?:file|berkas|dokumen|laporan|proposal|surat|lembar kerja)\b/iu]
];

export function shiroNativePlanningHint(prompt,{restricted=false}={}){
 if(restricted||typeof prompt!=="string"||prompt.length>650)return "";
 const text=prompt.normalize("NFC").trim().replace(/\s+/gu," ");
 // Do not act on quoted instructions, URLs, command invocations, exact output
 // or combined execution asks. The current turn alone can select a pattern.
 if(/https?:\/\/|www\.|\/skill\b|\/security\b|\x60/iu.test(text)||formatGuard.test(text)||actionGuard.test(text))return "";
 const brief=text.replace(requestHead,"");
 if(brief===text)return "";
 const lane=match.find(([,pattern])=>pattern.test(brief))?.[0];
 if(!lane)return "";
 return "\nPanduan perencanaan bawaan Shiro (teks saja): "+templates[lane]+
  " Hormati isi brief pengguna dan jangan mengklaim media, file, atau unduhan sudah dibuat. Jangan menjalankan alat untuk panduan ini.\n";
}
