/* First-party ARYANZZ AI tool registry.
 Tools route through the existing AI chat/image engine; they are not fake OAuth integrations. */
window.ARYANZZ_AI_TOOLS=Object.freeze([
 {id:"website",icon:"🌐",name:"Baca & analisis situs",description:"Baca HTML publik dari sebuah URL",mode:"chat",
  prompt:"Baca situs web berikut, jelaskan fungsi, fitur utama dan analisis berdasarkan konten yang tersedia:\nhttps://"},
 {id:"code",icon:"⌨️",name:"Developer AI",description:"HTML, CSS, JS, Java, Python, TypeScript, SQL",mode:"chat",
  prompt:"Buat kode lengkap yang siap dijalankan. Sertakan struktur file dan blok kode dengan nama bahasa pemrogramannya:\n"},
 {id:"game",icon:"🎮",name:"Game HTML5",description:"Game browser yang bisa dipreview",mode:"chat",
  prompt:"Buat game HTML5 satu berkas yang dapat dimainkan langsung. Gabungkan HTML, CSS, dan JavaScript dalam satu blok kode HTML, lengkap dengan kontrol sentuh HP, tampilan responsif dan aturan permainan. Konsep:\n"},
 {id:"java",icon:"☕",name:"Java / Android",description:"Kode Java dan struktur proyek Android",mode:"chat",
  prompt:"Buat proyek Java atau Android berikut dengan source code, dependensi dan cara build. Jangan mengaku APK sudah terkompilasi:\n"},
 {id:"python",icon:"🐍",name:"Python Developer",description:"Skrip, otomatisasi dan debugging",mode:"chat",
  prompt:"Tulis solusi Python lengkap dengan dependensi dan contoh input/output untuk:\n"},
 {id:"security",icon:"🛡️",name:"Keamanan akun",description:"Review login dan hak akses",mode:"chat",
  prompt:"Lakukan review keamanan defensif untuk autentikasi, sesi, password hashing, CSRF, rate limiting, hak akses dan audit transaksi. Beri kode perbaikan sesuai konteks:\n"},
 {id:"api",icon:"🔗",name:"Integrasi API",description:"Webhook, Cloudflare D1 dan REST",mode:"chat",
  prompt:"Rancang integrasi API aman untuk kebutuhan berikut dengan endpoint, validasi, rate limit, dan contoh kode Cloudflare Workers:\n"},
 {id:"image",icon:"🎨",name:"Generator gambar",description:"Gambar dari prompt teks untuk anggota",mode:"image",
  prompt:"Buat gambar detail: "},
 {id:"video-gen",icon:"📽️",name:"Generator MP4 · Beta",description:"Video 5 detik melalui provider berbayar jika diaktifkan",mode:"video",
  prompt:"Buat video sinematik berdurasi 5 detik: "},
 {id:"voice-over",icon:"🎙️",name:"Voice over MP3",description:"Suara bahasa Indonesia via provider jika aktif",mode:"voice",
  prompt:"Tulis teks narasi yang ingin diubah menjadi voice over MP3 di sini. "},
 {id:"social",icon:"📱",name:"Jelajah media sosial",description:"Cari unggahan publik, bukan akun privat",mode:"chat",
  prompt:"Cari informasi publik dari media sosial berikut. Cantumkan tautan sumber dan bedakan bukti terverifikasi dari dugaan. Platform atau topik:\n"},
 {id:"music-create",icon:"🎹",name:"Buat musik original · Beta",description:"Musik original MP3 30 detik via Google Lyria 3 (jika aktif)",mode:"music",
  prompt:"Musik original 30 detik dengan instrumen dan suasana: "},
 {id:"music",icon:"🎵",name:"Cari & putar musik legal",description:"Gunakan pemutar resmi YouTube atau Spotify",mode:"chat",
  prompt:"Carikan lagu atau video musik berikut dari platform resmi dan tautan pemutar legal. Jangan menyediakan file bajakan:\n"},
 {id:"aryanzz-tube",icon:"▶️",name:"ARYANZZ Tube",description:"Aplikasi Android · video, Shorts, Anime, dan Donghua",mode:"chat",open:"/youtube-app.html",prompt:"Buka halaman resmi ARYANZZ Tube untuk melihat fitur, versi APK terbaru, dan panduan pemasangan aplikasi Android.\n"},
 {id:"downloads",icon:"⬇️",name:"Unduh media berizin",description:"Buka downloader video ARYANZZ (konten berizin)",mode:"chat",open:"/download-video",
  prompt:"Bantu aku menggunakan ARYANZZ Downloader untuk mengunduh media yang kumiliki atau berhak kuunduh. Periksa platform, URL, format MP4/MP3 yang tersedia, serta batasan hak cipta. Tautan:\n"},
 {id:"mp3-download",icon:"🎧",name:"MP3 & Audio milikmu",description:"Buka alat konversi / unduhan audio yang diizinkan",mode:"chat",open:"/download-mp3",
  prompt:"Bantu aku membuka konversi audio milikku ke MP3 dengan sumber dan hak unduh yang sah.\n"},
 {id:"video",icon:"🎬",name:"Storyboard video",description:"Naskah dan shot list, bukan render MP4",mode:"chat",
  prompt:"Buat storyboard video dengan narasi, shot list, durasi, transisi, dan prompt visual tiap adegan. Ini rencana produksi, bukan MP4. Konsep:\n"},
 {id:"data",icon:"📊",name:"Analisis data",description:"Tabel, CSV, JSON, kesimpulan",mode:"chat",
  prompt:"Analisis data berikut; jelaskan pola dan temuan, hasilkan tabel atau CSV valid yang bisa diekspor:\n"},
 {id:"writing",icon:"📝",name:"Penulis dokumen",description:"Artikel, surat, laporan dan memo",mode:"chat",
  prompt:"Buat dokumen terstruktur rapi, siap diekspor ke Markdown atau PDF. Kebutuhan:\n"},
 {id:"brain",icon:"🧠",name:"Otak AI",description:"Bahasa situs, curhat, penalaran, narasi, dan file PDF/DOCX",mode:"chat",
  prompt:"Bantu aku dengan kemampuan ARYANZZ AI: "},
 {id:"learn",icon:"📚",name:"Tutor interaktif",description:"Penjelasan dan latihan soal",mode:"chat",
  prompt:"Jadilah tutor yang menjelaskan bertahap dan memberi latihan. Mata pelajaran dan materi:\n"},
 {id:"ui",icon:"🖥️",name:"UI / UX Studio",description:"HTML/CSS/JS responsif",mode:"chat",
  prompt:"Rancang komponen website yang modern, aksesibel dan responsif. Sertakan HTML/CSS/JS lengkap:\n"},
 {id:"review",icon:"🔍",name:"Review kode",description:"Cari bug, risiko dan solusinya",mode:"chat",
  prompt:"Review kode berikut untuk bug, keamanan defensif, performa, serta solusi dengan kode revisi. Jangan mengaku sudah menjalankannya jika belum diuji:\n"}
]);

(()=>{
 "use strict";
 function openTubeApp(){window.location.assign("/youtube-app.html");}
 window.ARYANZZOpenTubeApp=openTubeApp;
 if(typeof document!=="undefined")document.addEventListener("click",event=>{
  const trigger=event.target?.closest?.("[data-aryanzz-tube-app]");
  if(!trigger)return;
  event.preventDefault();openTubeApp();
 });
})();
