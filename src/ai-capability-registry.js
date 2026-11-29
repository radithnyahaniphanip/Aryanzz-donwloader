/* Shared capability registry for all 15 ARYANZZ profiles.
 * Availability describes implementation/configuration, not proof of live provider success.
 * This registry cannot grant permissions or execute arbitrary tools.
 */
const definitions=[
 [
  "language",
  "Natural Language Intelligence",
  "chat",
  "Bahasa, konteks, slang, terjemahan, idiom, humor",
  "Jelaskan topik ini dengan bahasa sederhana",
  "Ikuti bahasa, gaya dan maksud pengguna; tangani salah ketik tanpa mengubah makna."
 ],
 [
  "reasoning",
  "Reasoning Intelligence",
  "chat",
  "Logika, matematika, risiko, alternatif, konsistensi",
  "Analisis masalah ini dan bandingkan solusinya",
  "Pisahkan fakta, asumsi dan kesimpulan; periksa perhitungan dan batas ketidakpastian."
 ],
 [
  "adaptive",
  "Adaptive Intelligence",
  "chat",
  "Pemilihan kedalaman, format dan pendekatan",
  "Sesuaikan jawaban dengan tingkat pemahamanku",
  "Sesuaikan kompleksitas dan bentuk hasil, jangan memaksakan daftar atau tutorial."
 ],
 [
  "emotional",
  "Emotional & Social Intelligence",
  "chat",
  "Curhat, komunikasi, refleksi, negosiasi",
  "Aku ingin curhat",
  "Tanggapi dengan empati tanpa mengaku punya perasaan, membaca pikiran atau mendiagnosis."
 ],
 [
  "knowledge",
  "Universal Knowledge Intelligence",
  "chat",
  "Sains, sejarah, ekonomi, hukum, kesehatan, teknik, agama",
  "Jelaskan konsep, fungsi, manfaat dan contoh",
  "Gunakan istilah bidang yang tepat; untuk keputusan berisiko jelaskan ketidakpastian dan sumber."
 ],
 [
  "study",
  "Study Mode",
  "chat",
  "Tutor, latihan, kuis teks, koreksi, materi",
  "Ajari aku matematika langkah demi langkah",
  "Gunakan contoh, latihan bertahap dan umpan balik; jangan hanya memberikan jawaban jika pengguna ingin belajar."
 ],
 [
  "search",
  "Web Search Intelligence",
  "web",
  "Pencarian dan sumber publik",
  "Cari informasi terbaru dan sertakan sumber",
  "Klaim hasil pencarian hanya berdasarkan hasil alat yang tersedia."
 ],
 [
  "research",
  "Deep Research",
  "partial",
  "Riset sinkron 1–3 pencarian dan pembacaan 1–4 halaman, sintesis sumber; belum ada agent riset mandiri",
  "Susun rencana riset dan bandingkan bukti",
  "Bedakan rencana penelitian dari riset yang benar-benar selesai."
 ],
 [
  "realtime",
  "Real-Time Information",
  "partial",
  "Pencarian publik; feed cuaca, harga, reservasi dan olahraga khusus belum terhubung",
  "Cari informasi terkini",
  "Tanggal, harga, jadwal dan ketersediaan perlu sumber aktual; jangan mengarang."
 ],
 [
  "coding",
  "Universal Coding Intelligence",
  "chat",
  "HTML, CSS, JS, Python, Java, SQL dan bahasa lain",
  "Buat kode HTML lengkap",
  "Berikan kode lengkap, dependensi, batasan dan pengujian yang dapat dilakukan."
 ],
 [
  "software",
  "Software Development",
  "partial",
  "Desain, debug, review, preview lokal dan Code to APK; runtime lain terbatas",
  "Bantu debug kode ini",
  "Jangan mengklaim build, tes atau deploy berhasil tanpa bukti eksekusi."
 ],
 [
  "codex",
  "Repository Coding Agent",
  "planned",
  "Agent repository dengan izin, sandbox dan CI belum terhubung",
  "",
  ""
 ],
 [
  "vision",
  "Computer Vision",
  "vision",
  "Analisis lampiran foto dan screenshot",
  "Jelaskan foto yang aku unggah",
  "Gunakan bukti visual yang benar-benar tersedia, nyatakan bagian yang tidak terbaca."
 ],
 [
  "image",
  "AI Image Generator",
  "image",
  "Text-to-image, referensi, edit, variasi, rasio; identitas tidak dijamin",
  "Buat gambar pemandangan 16:9",
  "Jangan menyatakan gambar dibuat sebelum generator mengembalikan hasil."
 ],
 [
  "design",
  "Visual Design Intelligence",
  "partial",
  "Konsep logo, poster, desain, storyboard; rendering mengikuti generator",
  "Buat poster promosi",
  "Pertahankan subjek, gaya, komposisi dan batasan prompt asli."
 ],
 [
  "voice",
  "Voice Intelligence",
  "partial",
  "Voice-over MP3 jika aktif, analisis audio terbatas; live duplex belum ada",
  "Buat voice over MP3 tentang semangat belajar",
  "Bedakan transkripsi, naskah, pemutaran lokal dan file audio yang benar-benar dibuat."
 ],
 [
  "video",
  "Video Intelligence",
  "partial",
  "Konsep, frame analysis, video generator atau animasi lokal; bukan semua jenis video",
  "Buat video pemandangan pantai 10 detik",
  "Jangan mengganti video yang diminta dengan naskah tanpa menyebut keterbatasan."
 ],
 [
  "files",
  "Universal File Intelligence",
  "local",
  "Ekspor PDF, DOCX, XLSX, PPTX, CSV, teks, kode dan SVG",
  "Buat dokumen PDF tentang energi",
  "Berikan isi yang dapat diproses exporter, bukan klaim file sudah tersedia."
 ],
 [
  "processing",
  "File Processing",
  "partial",
  "Analisis dan editor file didukung; konversi lossless tidak dijamin",
  "Analisis file terlampir",
  "Jaga isi dan batasan lampiran; jangan mengarang bagian file yang belum dibaca."
 ],
 [
  "document",
  "Document Intelligence",
  "local",
  "Surat, proposal, laporan, artikel, PDF/DOCX",
  "Buat laporan DOCX tentang pendidikan",
  "Susun dokumen siap pakai dengan bagian yang relevan."
 ],
 [
  "spreadsheet",
  "Spreadsheet Intelligence",
  "local",
  "Tabel XLSX/CSV; rumus eksekutabel dan dashboard lanjutan belum tersedia",
  "Buat tabel XLSX anggaran bulanan",
  "Gunakan tabel nyata; jangan mengklaim rumus dieksekusi jika hanya berupa teks."
 ],
 [
  "presentation",
  "Presentation Intelligence",
  "local",
  "Presentasi PPTX berbasis judul dan poin editable",
  "Buat presentasi PPTX tentang energi",
  "Susun slide dengan heading Markdown ##, poin ringkas, dan alur logis."
 ],
 [
  "data",
  "Advanced Data Analysis",
  "partial",
  "Statistik CSV terhitung (mean, median, min/max, simpangan baku, missing); Python sandbox dan regresi belum ada",
  "Analisis data ini dan jelaskan pola",
  "Periksa angka, satuan, ukuran sampel; jangan mengaku menjalankan Python atau statistik yang belum dihitung."
 ],
 [
  "visualization",
  "Interactive Visualization",
  "partial",
  "HTML preview sandbox, grafik statistik CSV dengan pilihan kolom; diagram dan widget native lain terbatas",
  "Buat kode HTML grafik interaktif",
  "Pisahkan visual konseptual dari data aktual dan kode dari eksekusi."
 ],
 [
  "memory",
  "Memory Intelligence",
  "partial",
  "Riwayat, preferensi akun, dan hingga 12 catatan lintas chat opt-in dengan pencocokan kata; memori otomatis belum ada",
  "Lanjutkan pembahasan sebelumnya",
  "Gunakan riwayat yang benar-benar diberikan; jangan mengarang ingatan."
 ],
 [
  "personality",
  "Personality Intelligence",
  "chat",
  "Gaya formal, santai, akademik, kreatif",
  "Jawab dengan gaya santai",
  "Ikuti preferensi terbaru pengguna, tanpa stereotip."
 ],
 [
  "work",
  "Agentic Work",
  "planned",
  "Eksekusi tugas multilangkah mandiri dengan alat terotorisasi belum ada",
  "",
  ""
 ],
 [
  "computer",
  "Computer Use",
  "planned",
  "Kontrol browser/desktop agent belum tersedia",
  "",
  ""
 ],
 [
  "automations",
  "Automations",
  "planned",
  "Scheduler, pemantauan dan pengingat berulang belum terhubung",
  "",
  ""
 ],
 [
  "always-on",
  "Always-on Agent",
  "planned",
  "Agent latar belakang persisten belum tersedia",
  "",
  ""
 ],
 [
  "orchestration",
  "Tool Orchestration",
  "partial",
  "Unified chat, media router, rekomendasi alat; bukan eksekusi plugin sewenang-wenang",
  "Bantu rencanakan proyek dan alat yang diperlukan",
  "Gunakan alat hanya melalui jalur yang diizinkan; jangan mengklaim aksi yang belum dilakukan."
 ],
 [
  "plugins",
  "Plugin Intelligence",
  "planned",
  "Katalog connector ada; OAuth dan eksekusi akun pihak ketiga belum terhubung",
  "",
  ""
 ],
 [
  "skills",
  "Skills Intelligence",
  "local",
  "Skill personal dan instruksi custom tersimpan",
  "Bantu buat rencana kerja terstruktur",
  "Gunakan preferensi yang relevan tanpa memberikan izin tambahan."
 ],
 [
  "custom",
  "Custom Assistants",
  "partial",
  "Persona, skill personal dan pemilihan asisten kustom aktif; publikasi asisten belum ada",
  "Bertindak sebagai tutor bahasa",
  "Persona adalah gaya dan tugas, bukan model baru atau akses tambahan."
 ],
 [
  "ux",
  "User Experience Intelligence",
  "partial",
  "Streaming, Markdown, kode, editor, history, tema; tidak semua fitur antarmuka referensi",
  "Buat jawaban dengan tabel yang mudah dibaca",
  "Gunakan format yang sesuai dan nyatakan keterbatasan hasil."
 ],
 [
  "safety",
  "AI Safety Intelligence",
  "local",
  "Auth, izin, moderasi, kredit, privasi dan pembatasan alat",
  "",
  "Jaga rahasia, izin dan keselamatan; tidak mengubah hak akses."
 ],
 [
  "qa",
  "Quality Assurance Intelligence",
  "partial",
  "Validasi matematika, kelengkapan kode, fallback, refund; tidak menjamin semua fakta",
  "Periksa ulang konsistensi jawaban ini",
  "Periksa hasil, akui ketidakpastian dan jangan menyebut verifikasi yang tidak dilakukan."
 ]
];
export function capabilityCatalog(env={}){
 const ai=typeof env.AI?.run==="function",external=env.ARYANZZ_EXTERNAL_AI_ENABLED==="true"&&["OPENAI_API_KEY","ANTHROPIC_API_KEY","GROQ_API_KEY","GEMINI_API_KEY","XAI_API_KEY","OPENROUTER_API_KEY"].some(k=>!!String(env[k]||"").trim());
 const chat=ai||external;
 const web=typeof env.AI?.websearch==="function"||
  (env.ARYANZZ_EXTERNAL_AI_ENABLED==="true"&&env.XAI_TOOLS_ENABLED==="true"&&!!String(env.XAI_API_KEY||"").trim());
 const image=ai||
  (env.ARYANZZ_EXTERNAL_AI_ENABLED==="true"&&env.XAI_IMAGE_ENABLED==="true"&&!!String(env.XAI_API_KEY||"").trim())||
  (env.ARYANZZ_EXTERNAL_AI_ENABLED==="true"&&env.ARYANZZ_EXTERNAL_IMAGE_ENABLED==="true"&&!!String(env.OPENAI_API_KEY||"").trim());
 const video=env.ARYANZZ_LOCAL_VISUAL_ONLY!=="true"&&(
  (ai&&env.ARYANZZ_VIDEO_ENABLED==="true")||
  (env.ARYANZZ_EXTERNAL_AI_ENABLED==="true"&&env.XAI_VIDEO_ENABLED==="true"&&!!String(env.XAI_API_KEY||"").trim()));
 return definitions.map(([id,name,kind,description,prompt])=>{
  let status=id==="video"?(video?"configured":"partial"):kind==="planned"?"planned":kind==="partial"?"partial":kind==="local"?"implemented":
   kind==="chat"?(chat?"configured":"unconfigured"):kind==="web"?(web?"configured":"unconfigured"):
   kind==="vision"?(ai?"configured":"unconfigured"):kind==="image"?(image?"configured":"unconfigured"):"unconfigured";
  return {id,name,kind,description,prompt,status,requiresAccess:kind==="chat"||kind==="image"||kind==="vision"||kind==="web"||id==="video",liveVerified:false};
 });
}
const matchers={
 language:/\b(translate|terjemah|bahasa|slang|gaul)\b/i,
 reasoning:/\b(analisis|strategi|logika|bandingkan|risiko|hitung|matematika)\b/i,
 emotional:/\b(curhat|perasaan|sedih|hubungan|pacar|konflik)\b/i,
 study:/\b(soal|belajar|ujian|kuis|tutor|pelajaran)\b/i,
 search:/\b(terbaru|terkini|sumber|berita|riset)\b/i,
 coding:/\b(kode|coding|html|javascript|python|java|sql|debug|program)\b/i,
 software:/\b(arsitektur|bug|deploy|refactor|build|api|database)\b/i,
 design:/\b(desain|poster|logo|storyboard|thumbnail|ilustrasi)\b/i,
 document:/\b(dokumen|pdf|docx|proposal|laporan|surat)\b/i,
 spreadsheet:/\b(xlsx|excel|spreadsheet|csv|anggaran)\b/i,
 presentation:/\b(pptx|powerpoint|presentasi|slide)\b/i,
 data:/\b(dataset|statistik|regresi|korelasi|forecast)\b/i,
 visualization:/\b(grafik|diagram|interaktif|dashboard)\b/i,
 memory:/\b(sebelumnya|tadi|lanjutkan|ingat)\b/i,
 qa:/\b(verifikasi|validasi|periksa|audit)\b/i,
 adaptive:/\b(ringkas|detail|langkah demi langkah|pemula|tingkat pemahaman|gaya jawaban)\b/i,
 knowledge:/\b(sejarah|sains|ekonomi|hukum|kesehatan|teknik|agama|filsafat)\b/i,
 research:/\b(riset mendalam|deep research|literatur|jurnal|paper akademik|tinjauan pustaka)\b/i,
 realtime:/\b(hari ini|sekarang|terkini|terbaru|harga live|cuaca|jadwal|ketersediaan)\b/i,
 codex:/\b(repository|repo|commit|pull request|branch|github|kodebase)\b/i,
 vision:/\b(foto|gambar|screenshot|image|visual|analisis gambar|lihat foto)\b/i,
 image:/\b(buat gambar|generate image|edit foto|ubah gambar|image generator|avatar)\b/i,
 voice:/\b(audio|suara|voice over|tts|transkripsi|dikte|speech)\b/i,
 video:/\b(video|mp4|animasi|shorts|frame video|video generator)\b/i,
 files:/\b(file|lampiran|pdf|docx|xlsx|pptx|csv|zip)\b/i,
 processing:/\b(ekstrak|konversi|kompres|gabung pdf|ocr|parse|convert|pecah file)\b/i,
 personality:/\b(persona|karakter asisten|gaya bicara|tone|formal|santai)\b/i,
 work:/\b(proyek|project|rencana kerja|tugas bertahap|multi.?step)\b/i,
 computer:/\b(buka situs|klik|browser|navigasi situs|desktop|isi formulir)\b/i,
 automations:/\b(pengingat|jadwalkan|otomatisasi|otomatis setiap|pantau|monitor)\b/i,
 "always-on":/\b(pantau terus|selalu pantau|berjalan di latar|antara percakapan|always.?on)\b/i,
 orchestration:/\b(gabungkan ai|multi.?model|ensemble|cross.?review|bandingkan model)\b/i,
 plugins:/\b(plugin|connector|integrasi akun|hubungkan akun)\b/i,
 skills:/\b(skill|kemampuan khusus|workflow|prosedur)\b/i,
 custom:/\b(asisten khusus|custom assistant|buat persona|asisten kustom)\b/i,
 ux:/\b(tampilan|antarmuka|ui|ux|layout|responsif|mobile)\b/i,
 safety:/\b(keamanan|privasi|izin|permission|moderasi|risiko keamanan)\b/i
};
export function capabilityTaskGuidance(prompt){
 const text=String(prompt||"");
 const ids=Object.keys(matchers).filter(id=>matchers[id].test(text)).slice(0,4);
 if(!ids.length)return "";
 return "\nPanduan kemampuan yang relevan (bukan izin alat): "+definitions.filter(row=>ids.includes(row[0])).map(row=>row[5]).filter(Boolean).join(" ")+"\n";
}
