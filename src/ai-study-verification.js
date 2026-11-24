/* Task-specific factual checks. Numeric verification is exact for one
 * recognized class of SPLDV, not a claim to verify arbitrary model output. */
export function schoolSubject(input){
 const text=String(input||"").toLowerCase();
 if(/\b(mtk|matematika|aljabar|persamaan|pertidaksamaan|aritmetika|geometri|trigonometri|kalkulus|splt?v|spldv|logaritma|perkalian|pembagian|peluang|statistika|rumus matematika)\b/i.test(text))return "matematika";
 if(/\b(pai|agama islam|fiqih|fikih|akidah|aqidah|akhlak|hadis|hadits|al.qur.an|alquran|quran|zakat|shalat|salat|puasa|tauhid|sirah)\b/i.test(text))return "pai";
 if(/\b(ipa|fisika|kimia|biologi|sains|gaya|hukum newton|energi|kalor|suhu|ekosistem|sel tubuh|fotosintesis|reaksi kimia|periodik|asam basa|gerak lurus)\b/i.test(text))return "ipa";
 if(/\b(bahasa indonesia|bahasa inggris|grammar|gramatika|teks eksposisi|kebahasaan|maj\s*as|tata bahasa)\b/i.test(text))return "bahasa";
 if(/\b(ips|sejarah|geografi|ekonomi|sosiologi|kewarganegaraan|pancasila)\b/i.test(text))return "ips";
 return null;
}
export function educationalGuidance(question){
 const domain=schoolSubject(question);
 const explanation=/\b(jelaskan|penjelasan|pengertian|fungsi|manfaat|makna|arti|contoh|konsep|teori|cara pakai|cara penggunaan|kegunaan|perbedaan)\b/i.test(String(question||""));
 const shared=" Jika memberikan jawaban soal, bedakan DATA DIKETAHUI, APA YANG DITANYA, DASAR TEORI/RUMUS, LANGKAH, PEMERIKSAAN, dan JAWABAN AKHIR bila sesuai. Jangan mengarang kutipan, data atau referensi. Periksa ketepatan sebelum menyimpulkan. Gunakan notasi matematika sederhana yang terbaca di Android; jangan kirim \\begin{cases}, \\\\ atau markup LaTeX mentah. ";
 const guides={
  matematika:"MATEMATIKA: Buat soal yang memiliki solusi; periksa dengan substitusi atau operasi balik. Untuk SPLDV, substitusikan pasangan (x,y) ke KEDUA persamaan. Untuk pecahan tuliskan bentuk jelas. Jika langkah belum bisa diverifikasi, jangan mengklaim jawabannya pasti benar.",
  ipa:"IPA/FISIKA/KIMIA/BIOLOGI: Bedakan definisi, konsep ilmiah, hukum dan penerapan. Rumus harus menyebut besaran, satuan SI, substitusi dan pengecekan dimensi bila diperlukan. Jangan mengklaim percobaan sudah dilakukan.",
  pai:"PAI: Bedakan ajaran, sumber dalil, penjelasan dan perbedaan pendapat. Sebut nama surah dan nomor ayat atau hadis hanya jika benar-benar yakin atau ada sumber yang diverifikasi; jangan mengarang kutipan ayat/hadis atau menyatakan satu pendapat sebagai satu-satunya ajaran jika ada ikhtilaf.",
  bahasa:"BAHASA: Berikan aturan tata bahasa, contoh kalimat, perbaikan dan alasan; jaga konteks Indonesia dan perbedaan ragam formal/informal.",
  ips:"IPS/SEJARAH: Pisahkan fakta, sebab-akibat, kronologi, sudut pandang dan interpretasi; saat menyebut tanggal atau hukum mutakhir gunakan sumber jika tersedia."
 };
 return (domain?shared+guides[domain]:"")+
  (explanation?" KETIKA DIMINTA PENJELASAN: Jawab setiap aspek secara nyata: 1) pengertian/makna, 2) fungsi, 3) kegunaan/manfaat, 4) cara penggunaan, 5) contoh aplikasi dan keterbatasan. Jangan sekadar mengulang kata dalam pertanyaan atau menyebut daftar fitur tanpa menjelaskan implikasinya.":"");
}
export function verifyDisplayedSPLDV(answer){
 const source=String(answer||"");
 if(!/\b(?:spldv|persamaan|aljabar)\b|\\begin\{cases\}/i.test(source))return {checked:false};
 const normalized=source.replace(/\\begin\{[^}]+\}|\\end\{[^}]+\}|\$\$|\\\[|\\\]/g," ")
  .replace(/\\\\/g,"\n").replace(/\u2212/g,"-");
 const equations=[];
 const re=/(^|[\s;,])([+-]?\d*)\s*x\s*([+-])\s*(\d*)\s*y\s*=\s*([+-]?\d+)(?=\D|$)/gm;
 for(const match of normalized.matchAll(re)){
  const a=match[2]===""||match[2]==="+"?1:match[2]==="-"?-1:Number(match[2]);
  const b=(match[3]==="-"?-1:1)*Number(match[4]||1);
  const c=Number(match[5]);
  if([a,b,c].every(Number.isSafeInteger)&&Math.max(Math.abs(a),Math.abs(b),Math.abs(c))<=100000) {
   const signature=a+","+b+","+c;
   if(!equations.some(row=>row.signature===signature))equations.push({a,b,c,signature});
  }
 }
 if(equations.length<2)return {checked:false};
 // Require a clear FINAL pair. Intermediate x= values could be the initial
 // problem statement and must never be misinterpreted as the model solution.
 const pairs=[...normalized.matchAll(/\(\s*x\s*,\s*y\s*\)\s*=\s*\(\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)\s*\)/gi)];
 if(!pairs.length)return {checked:false};
 const last=pairs.at(-1);
 const x=Number(last[1]),y=Number(last[2]);
 const checked=equations.slice(0,2);
 const correct=checked.every(row=>Math.abs(row.a*x+row.b*y-row.c)<=1e-8);
 return {checked:true,correct,x,y,reason:correct?"VALIDATED_SUBSTITUTION":"SUBSTITUTION_MISMATCH"};
}


// Multiple domains can apply to a request; don't force a one-label classification.
const DOMAINS=[
 ["health",/\b(kesehatan|medis|diagnosis|gejala|obat|dosis|penyakit|farmasi|farmakologi|medical|symptom|medicine|terapi|gizi|nutrisi)\b/i,"KESEHATAN: Bedakan edukasi umum dari diagnosis individual, jelaskan bukti dan ketidakpastian, tandai kondisi gawat bila relevan. Jangan mengarang dosis, interaksi, hasil tes, atau kepastian klinis."],
 ["finance",/\b(keuangan|investasi|saham|obligasi|anggaran|pajak|akuntansi|profit|margin|cash flow|bisnis|usaha|modal|laba|finance)\b/i,"KEUANGAN/BISNIS: Pisahkan asumsi dari data aktual, hitung dengan satuan dan periode yang konsisten, jelaskan risiko dan skenario. Jangan menjanjikan keuntungan. Jika diminta rencana, sertakan langkah, biaya, dan metrik yang relevan."],
 ["law",/\b(hukum|legal|undang.undang|peraturan|kontrak|pidana|perdata|gugatan|hak cipta|regulasi|izin usaha|visa)\b/i,"HUKUM: Identifikasi yurisdiksi dan tanggal aturan, bedakan ketentuan hukum dari saran umum. Jangan menciptakan pasal, kutipan, atau kepastian hasil; gunakan sumber resmi bila tersedia."],
 ["research",/\b(riset|penelitian|research|jurnal|skripsi|tesis|disertasi|metodologi|literatur|statistik|studi|hipotesis|artikel ilmiah)\b/i,"RISET: Rumuskan pertanyaan, metode, bukti, batasan dan kesimpulan. Bedakan sumber primer, sekunder dan interpretasi. Referensi harus nyata; jangan mengarang DOI, judul atau hasil penelitian."],
 ["technology",/\b(teknologi|server|database|debug|bug|jaringan|deployment|komputer|software|hardware|api|programming|kode|coding|keamanan siber)\b/i,"TEKNOLOGI: Tunjukkan diagnosis, perubahan nyata, cara uji, keamanan dan kasus gagal. Jangan mengaku menjalankan kode atau menerbitkan aplikasi bila alat tidak mengonfirmasi keberhasilan."],
 ["creative",/\b(cerita|naskah|narasi|novel|puisi|skenario|storyboard|desain|kreatif|konten|copywriting|promosi)\b/i,"KREATIF: Hasilkan karya yang diminta secara lengkap, bukan daftar nasihat membuatnya. Jaga gaya, audiens, alur, batasan, dan kontinuitas."],
 ["practical",/\b(rencana|strategi|proyek|jadwal|perbaiki|pecahkan|implementasi|solusi|evaluasi|analisis|bandingkan)\b/i,"TUGAS PRAKTIS: Tentukan tujuan dan batasan, berikan hasil konkret, langkah berurutan dan cara mengecek keberhasilannya. Untuk perbandingan gunakan kriteria dan trade-off yang relevan."]
];
export function requiresCarefulReview(question){
 const text=String(question||"");
 return DOMAINS.some(([id,re])=>["health","finance","law","research","technology"].includes(id)&&re.test(text))||
 /\b(verifikasi|audit|bukti|sumber|mendalam|analisis kompleks|langkah demi langkah)\b/i.test(text);
}
export function domainTaskGuidance(question){
 const text=String(question||"");
 const selected=DOMAINS.filter(([,re])=>re.test(text)).map(([, ,guide])=>guide).slice(0,4);
 return " Tuntaskan hasil inti sesuai permintaan terbaru. Untuk tugas lintas bidang, gabungkan konsep yang relevan tanpa memaksakan bidang yang tidak diminta. Jangan mengulang pertanyaan atau menawarkan kemampuan yang tidak ada. Bila ada data hilang, buat asumsi eksplisit jika aman, atau tanyakan hanya detail yang benar-benar esensial. Jangan menyatakan suatu perhitungan, sumber, atau tindakan telah diverifikasi jika pemeriksaan itu tidak benar-benar dilakukan. "+selected.join(" ");
}


// Inherit only a tightly scoped, dependent follow-up, within the same
// authorized thread. An explicit new question always overrides old topics.
export function contextualTaskText(message,prior=[]){
 const text=String(message||"").trim();
 const continuation=/^(?:(?:tolong|coba|please)\s+)?(?:lanjut(?:kan|in)?|teruskan|continue|perbaiki(?:lah)?|revisi|sempurnakan|ulang(?:i)?|buat lebih (?:baik|bagus|lengkap|rinci|singkat|panjang|jelas)|tambah(?:kan)? (?:detail|contoh|penjelasan))(?:(?:\s+(?:lagi|yang tadi|yang di atas|yg diatas|yang sebelumnya|di atas|diatas|itu|progress|progres|dong|ya|semuanya|sampai selesai|lebih lengkap|lebih bagus|lebih baik|lebih rinci|lebih jelas)))*[.!? ]*$/i;
 if(!continuation.test(text))return text;
 const users=(Array.isArray(prior)?prior:[]).filter(r=>r?.role==="user").slice(0,5);
 for(const row of users){
  const previous=String(row.content||"").trim();
  if(!previous||continuation.test(previous)||/^(?:ok|oke|ya|iya|sip|makasih|terima kasih)[.! ]*$/i.test(previous))continue;
  return text+"\nKonteks tugas sebelumnya: "+previous.slice(0,1800);
 }
 return text;
}


// Educational depth and vocational context are independent from subject.
export function learningLevel(question){
 const t=String(question||"");
 // Avoid confusing D3 vitamins, S2 model names or scientific variables with degrees.
 if(/\b(?:s3|doktoral|doktor|ph\.?d\.?|disertasi)\b/i.test(t)&&/\b(?:kuliah|jenjang|mahasiswa|riset|penelitian|tingkat|program|disertasi|doktoral|ph\.?d\.?|s3)\b/i.test(t))return "doctoral";
 if(/\b(?:s2|magister|pascasarjana|tesis|master degree)\b/i.test(t))return "graduate";
 if(/\b(?:d[1-4]|diploma|vokasi|politeknik)\b/i.test(t)&&/\b(?:jurusan|kuliah|mahasiswa|jenjang|tingkat|semester|diploma|vokasi|politeknik)\b/i.test(t))return "vocational";
 if(/\b(?:s1|sarjana|universitas|perguruan tinggi|kuliah|mahasiswa|skripsi)\b/i.test(t))return "undergraduate";
 if(/\b(?:smk|mak|sekolah menengah kejuruan)\b/i.test(t))return "vocational";
 if(/\b(?:sma|madrasah aliyah|kelas\s*(?:10|11|12|x|xi|xii))\b/i.test(t))return "upper-secondary";
 if(/\b(?:smp|mts|kelas\s*(?:7|8|9|vii|viii|ix))\b/i.test(t))return "lower-secondary";
 if(/\b(?:sd|sekolah dasar|madrasah ibtidaiyah|kelas\s*(?:[1-6]|i|ii|iii|iv|v|vi))\b/i.test(t))return "primary";
 if(/\b(?:pekerjaan|tempat kerja|profesional|industri|karier|karir|teknisi|operator|karyawan|wawancara kerja)\b/i.test(t))return "professional";
 return "adaptive";
}
export function learningDepthGuidance(question){
 const level=learningLevel(question);
 const detail={
  primary:"SD: gunakan bahasa konkret, langkah pendek, ilustrasi sederhana dan contoh keseharian.",
  "lower-secondary":"SMP: jelaskan hubungan sebab-akibat, istilah dasar, latihan dan pemeriksaan jawaban.",
  "upper-secondary":"SMA: gunakan teori, notasi, model dan penalaran konseptual sesuai materi; hubungkan dengan praktik.",
  vocational:"SMK/Diploma: gabungkan teori, SOP, alat/bahan, toleransi, keselamatan kerja, troubleshooting dan contoh industri sesuai jurusan.",
  undergraduate:"S1: jelaskan landasan teori, derivasi jika relevan, metode, asumsi, penerapan dan batasan.",
  graduate:"S2: bandingkan pendekatan, evaluasi bukti dan metodologi, analisis kritis dan alternatif; jangan menciptakan referensi.",
  doctoral:"S3: kaji kesenjangan pengetahuan, kontribusi, validitas metode, ketidakpastian, replikasi dan batas inferensi; jangan mengklaim kebaruan tanpa bukti.",
  professional:"PROFESIONAL: hasil yang dapat dipakai, langkah implementasi, risiko, kontrol mutu, keselamatan dan kriteria keberhasilan.",
  adaptive:"Sesuaikan kedalaman dengan kemampuan yang tampak dari pertanyaan; jangan mengarang jenjang pengguna."
 }[level];
 return " "+detail+" Untuk semua mata pelajaran, program studi, dan profesi: tentukan apa yang diminta, bedakan konsep, data, asumsi dan metode; jawab persoalan sampai hasil akhir. Bila diminta visual, susun label, rumus, satuan dan hubungan antarkomponen secara konsisten. Untuk bidang teknik/koding/3D, jelaskan struktur aset, geometri, material, tekstur, dependensi, pengujian dan batasan runtime sesuai tugas. Jangan mengaku menjalankan MCP, membuat model 3D, merender atau menguji perangkat jika belum tersedia alat yang mengonfirmasi. ";
}
