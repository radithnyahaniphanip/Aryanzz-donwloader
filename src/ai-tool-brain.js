/* Accurate server-side knowledge of first-party ARYANZZ tools.
 * Only explicitly wired APIs (AI chat, website reader, web search, media generation)
 * are executable by the model. Other features open through user-selected UI links. */
export const FIRST_PARTY_TOOL_DIRECTORY=Object.freeze([
 {panel:"privacy",name:"Privasi & Notifikasi",description:"Atur preferensi privasi dan pemberitahuan secara langsung oleh pemilik akun",pattern:/\b(privasi|privacy|notifikasi|notification)\b/i},
 {panel:"heart",name:"Camera Lab",description:"Uji kamera lokal setelah pengguna memberi izin kamera",pattern:/\b(kamera|camera|webcam)\b/i},
 {panel:"members",name:"Anggota & Pengunjung",description:"Ringkasan sesi pengguna berdasarkan hak akses dan privasi",pattern:/\b(anggota|pengunjung|visitor|member online)\b/i},
 {panel:"membership",name:"Membership ARYANZZ",description:"Paket, kredit dan status pembayaran yang harus diverifikasi server",pattern:/\b(membership|paket|berlangganan|langganan|beli kredit)\b/i},
 {panel:"history",name:"Library Unduhan",description:"Riwayat file milik pengguna dan favorit pada akun/perangkatnya",pattern:/\b(riwayat|library|unduhan tersimpan|favorit)\b/i},
 {panel:"securityTools",name:"Password Generator",description:"Buat kata sandi acak secara lokal tanpa mengirim rahasia",pattern:/\b(password generator|sandi acak|kata sandi kuat)\b/i},
 {panel:"securityTools",name:"Defensive Security Lab",description:"Audit URL phishing, transaksi contoh, log autentikasi, rate-limit, izin browser, konfigurasi jaringan, indikator malware dan risiko eksfiltrasi secara defensif tanpa mengakses akun atau perangkat",pattern:/\b(security audit|audit keamanan|phishing|brute.?force|bruteforce|sim.?swap|keylogger|network posture|audit jaringan|persistensi malware|worm simulation|eksfiltrasi|data exfiltration)\b/i},
 {panel:"securityTools",name:"Authorized Red Team",description:"Active HTTPS assessment untuk domain yang diizinkan, pemeriksaan security headers, CORS, metode HTTP, endpoint publik dan konfigurasi redirect",pattern:/\b(red.?team|penetration test|pentest|authorized scan|uji penetrasi|scan domain sendiri|active security assessment)\b/i},
 {panel:"colorStudio",name:"Color Studio",description:"Kelola warna, tema, dan animasi tampilan",pattern:/\b(color studio|tema|warna situs|animasi tampilan)\b/i},
 {panel:"profile",name:"My Profile",description:"Kelola profil pribadi hanya setelah login",pattern:/\b(profil saya|my profile|foto profil)\b/i},
 {panel:"owner",name:"Owner Profile",description:"Informasi profil publik pemilik; pengaturan admin tetap dibatasi akun owner",pattern:/\b(owner profile|profil pemilik|tentang owner)\b/i},
 {panel:"codeToApk",name:"Code to APK",description:"Editor HTML/CSS/JS, Java dan Python, preview browser serta build Android",pattern:/\b(apk|android|code to apk|build app|python|javascript|html|game)\b/i},
 {panel:"toolbox100",name:"100 Tools Lab",description:"Kumpulan utilitas lokal untuk teks, angka, JSON, data, warna dan file",pattern:/\b(json|regex|text tools|toolbox|kalkulator|konversi data)\b/i},
 {panel:"v1LightTools",name:"Local Tools Studio",description:"Video Metadata, frame extraction, EXIF, ZIP, CSV, JWT, Regex",pattern:/\b(exif|jwt|zip|csv|metadata|frame|extractor)\b/i},
 {panel:"musicFinder",name:"Music Finder",description:"Cari identitas lagu dari media publik atau input pengguna",pattern:/\b(cari lagu|identifikasi lagu|musik apa|music finder|judul lagu)\b/i},
 {panel:"audioStudio",name:"MP4 ke MP3",description:"Konversi audio/video lokal dan ekspor dari file yang diizinkan",pattern:/\b(mp3|convert audio|ekstrak audio|converter)\b/i},
 {panel:"editor",name:"Video Editor Studio",description:"Trim, teks, filter, transisi, soundtrack dan ekspor lokal",pattern:/\b(edit video|editor video|trim|subtitle|video editor)\b/i},
 {panel:"imageTools",name:"Image Studio",description:"Edit gambar, resolusi, ukuran, kompresi dan ekspor",pattern:/\b(edit gambar|edit foto|resize|kompres gambar|image studio)\b/i},
 {panel:"emoteStudio",name:"Emote Studio",description:"Stiker PNG/WebP, GIF dan stiker dalam video",pattern:/\b(stiker|emote|gif|webp)\b/i},
 {panel:"avatarStudio",name:"Avatar Studio",description:"Buat avatar bergaya anime, pixel, komik dan robot secara lokal",pattern:/\b(avatar|pixel art|anime avatar)\b/i},
 {panel:"waQuoteTools",name:"WA Quote Generator",description:"Mockup percakapan WhatsApp sebagai gambar",pattern:/\b(quote wa|whatsapp quote|mockup chat)\b/i},
 {panel:"qrTools",name:"QR Generator",description:"Membuat QR dari teks atau URL secara lokal",pattern:/\b(qr code|qr generator|kode qr)\b/i},
 {panel:"pdfTools",name:"PDF & Text Tools",description:"Utilitas berkas PDF dan pengolahan teks lokal",pattern:/\b(pdf|dokumen)\b/i},
 {panel:"speed",name:"Internet Speed Test",description:"Ukur kecepatan dan latensi jaringan",pattern:/\b(speedtest|speed test|kecepatan internet|latensi)\b/i},
 {panel:"gradientStudio",name:"Gradient Studio",description:"Generator CSS gradient dan PNG",pattern:/\b(gradient|gradasi)\b/i},
 {panel:"fileHash",name:"File Hash Checker",description:"Hash file SHA-256/384/512",pattern:/\b(sha256|sha-256|file hash|checksum)\b/i},
 {panel:"aiStudio",name:"Otak AI / Kemampuan AI",description:"Model gratis, penalaran, curhat, narasi, format berkas dan perintah bahasa situs via chat",pattern:/\b(otak ai|kemampuan ai|bahasa website|ubah bahasa situs|translate website|curhat|narasi)\b/i},
 {panel:"linkBypass",name:"Link Bypass",description:"Memeriksa URL tujuan pengalihan shortlink publik",pattern:/\b(shortlink|redirect|sfl.gl|sf1.gl)\b/i},
 {panel:"checker",name:"Website Checker",description:"Validasi URL dan pemeriksaan berbasis browser",pattern:/\b(website checker|cek url|validasi website)\b/i},
 {panel:"mediaStudio",name:"Media Studio Pro",description:"Pustaka dan pemutaran file media lokal",pattern:/\b(media studio|pustaka media)\b/i},
 {panel:"queue",name:"Smart Queue",description:"Antrean pengunduhan media publik yang didukung",pattern:/\b(antrian unduhan|antrean unduhan|smart queue)\b/i}
]);
export function toolBrainFor(message,overrides=[]){
 const query=String(message||"");
 const config=new Map((Array.isArray(overrides)?overrides:[]).map(t=>[t.id,t]));
 const directory=FIRST_PARTY_TOOL_DIRECTORY.map(t=>({
   ...t,...(config.get("site-"+t.panel.toLowerCase())||{})
 })).filter(t=>!t.hidden);
 const custom=(Array.isArray(overrides)?overrides:[]).filter(t=>t.id?.startsWith("custom-")&&!t.hidden)
  .slice(0,50).map(t=>({name:String(t.name||"Alat AI").slice(0,80),description:String(t.description||"").slice(0,220)}));
 const recommendations=directory.filter(entry=>entry.pattern.test(query)).slice(0,3)
  .map(({panel,name,description})=>({panel,name,description}));
 return {
  // The model handles first-party writing, coding, translation, tutoring, data
  // reasoning and troubleshooting in the conversation itself. A list of
  // unrelated site panels is not an executable plugin.
  // Local file processors remain discoverable when actual file input is
  // necessary. Text-only tasks are still completed directly in conversation.
  recommendations,
  context:"ARYANZZ AI adalah pusat kemampuan bawaan. Permintaan teks seperti membuat kode, program, analisis data CSV/JSON, terjemahan, review kode, menulis dokumen, belajar, troubleshooting, HTML/game dan rancangan UI harus langsung DIKERJAKAN di jawaban chat; jangan menyuruh pengguna memilih menu Alat & Plugin. "+
   "Daftar kemampuan bawaan untuk pemahaman (sebagian editor memerlukan file dari perangkat): "+
   directory.map(t=>t.name+" ["+t.panel+"]").join("; ")+". Keterangan alat yang relevan: "+recommendations.map(t=>t.name+": "+t.description).join("; ").slice(0,1000)+
   (custom.length?". Alat AI kustom: "+custom.map(t=>t.name+": "+t.description).join("; ").slice(0,600):"")+
   ". Akses web hanya bila fungsi pencarian web/pembaca URL publik benar-benar menghasilkan sumber. "+
   "Permintaan membuat gambar, video, voice MP3, dan musik original dijalankan oleh router media ARYANZZ sebelum chat; jangan pernah mengaku telah merender file media hanya melalui jawaban teks. "+
   "Konversi file, editor lokal, pembangunan APK, pengiriman email, dan plugin eksternal tidak dapat dieksekusi tanpa file dan/atau OAuth serta endpoint khusus. Bila belum tersedia, jelaskan kendala secara singkat, berikan hasil teks/kode yang dapat dibuat sekarang, bukan output palsu. "+
   "Plugin Gmail/Drive/GitHub/Canva/ElevenLabs/iCloud tidak otomatis dipindahkan dari akun ChatGPT dan tidak boleh diakses tanpa izin pemilik akun."
 };
}
