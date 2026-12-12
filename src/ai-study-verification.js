/* Task-specific factual checks. Numeric verification is exact for one
 * recognized class of SPLDV, not a claim to verify arbitrary model output. */
export function schoolSubject(input){
 const text=String(input||"").toLowerCase();
 if(/\b(perbandingan agama|studi lintas agama|dialog antaragama|comparative religion|interfaith)\b/i.test(text))return "agama";
 if(/\b(tajwid|tajdwid|tajweed|tahsin|makhraj|makhorij|ghunnah|gunnah|ikhfa|iqlab|idgham|idgam|izhar|idzhar|qalqalah|qolqolah|mad thabi|waqaf|nun (?:sukun|mati)|mim (?:sukun|mati)|tanwin)\b/i.test(text))return "tajwid";
 if(/\b(agama katolik|katolik|katekismus|sakramen|eukaristi)\b/i.test(text))return "katolik";
 if(/\b(agama kristen|kristen|protestan|alkitab|injil|perjanjian lama|perjanjian baru|bible|yesus|teologi kristen)\b/i.test(text))return "kristen";
 if(/\b(agama hindu|hindu|veda|weda|bhagavad gita|upanishad|upanisad)\b/i.test(text))return "hindu";
 if(/\b(agama buddha|buddha|budha|tripitaka|tipitaka|dhammapada|dharma buddha)\b/i.test(text))return "buddha";
 if(/\b(khonghucu|konghucu|konfusianisme|confucianism|sishu|wujing)\b/i.test(text))return "khonghucu";
 if(/\b(agama yahudi|yudaisme|judaism|tanakh|taurat|sikhisme|sikhism|agama lainnya|perbandingan agama|kepercayaan tradisional)\b/i.test(text))return "agama";
 if(/\b(mtk|matematika|aljabar|persamaan|pertidaksamaan|aritmetika|geometri|trigonometri|kalkulus|splt?v|spldv|logaritma|perkalian|pembagian|peluang|statistika|rumus matematika)\b/i.test(text))return "matematika";
 if(/\b(pai|agama islam|fiqih|fikih|akidah|aqidah|akhlak|hadis|hadits|al.qur.an|alquran|quran|zakat|shalat|salat|puasa|tauhid|sirah)\b/i.test(text))return "pai";
 if(/\b(ipa|fisika|kimia|biologi|sains|gaya|hukum newton|energi|kalor|suhu|ekosistem|sel tubuh|fotosintesis|reaksi kimia|periodik|asam basa|gerak lurus)\b/i.test(text))return "ipa";
 if(/\b(bahasa indonesia|bahasa inggris|grammar|gramatika|teks eksposisi|kebahasaan|maj\s*as|tata bahasa)\b/i.test(text))return "bahasa";
 if(/\b(ips|sejarah|geografi|ekonomi|sosiologi|kewarganegaraan|pancasila|ppkn|antropologi)\b/i.test(text))return "ips";
 if(/\b(informatika|tik|ilmu komputer|algoritma|struktur data)\b/i.test(text))return "informatika";
 if(/\b(pjok|pendidikan jasmani|olahraga sekolah)\b/i.test(text))return "pjok";
 if(/\b(seni budaya|seni rupa|seni musik|seni tari|prakarya)\b/i.test(text))return "seni";
 if(/\b(teknik sipil|teknik mesin|teknik elektro|teknik kimia|teknik industri|mekanika teknik|termodinamika|rangkaian listrik|rekayasa|arsitektur|teknik material)\b/i.test(text))return "teknik";
 if(/\b(akuntansi|manajemen|kewirausahaan|pemasaran|administrasi bisnis|perbankan|ekonometrika)\b/i.test(text))return "bisnis";
 if(/\b(farmasi|farmakologi|farmakokinetika|anatomi|fisiologi|patofisiologi|keperawatan|kedokteran|biokimia klinis)\b/i.test(text))return "kesehatan";
 if(/\b(metodologi penelitian|metode penelitian|tinjauan sistematis|analisis kualitatif|analisis kuantitatif|desain penelitian|disertasi|epistemologi)\b/i.test(text))return "riset";
 if(/\b(pertanian|agronomi|peternakan|agroteknologi|perikanan|kehutanan)\b/i.test(text))return "agro";
 if(/\b(bimbingan konseling|psikologi|pedagogi|didaktik|asesmen pembelajaran|kurikulum|ilmu pendidikan)\b/i.test(text))return "pendidikan";
 if(/\b(bahasa (?:arab|jepang|mandarin|korea|jerman|prancis|perancis|spanyol|italia)|nahwu|sharaf|sorof|linguistik|fonologi|morfologi bahasa)\b/i.test(text))return "bahasa";
 if(/\b(astronomi|astrofisika|geologi|geofisika|meteorologi|oseanografi|ilmu bumi|ilmu lingkungan|klimatologi)\b/i.test(text))return "ipa";
 if(/\b(hukum pidana|hukum perdata|hukum internasional|ilmu hukum|hukum tata negara|legal studies|kriminologi)\b/i.test(text))return "hukum";
 if(/\b(hubungan internasional|ilmu politik|administrasi publik|kebijakan publik|diplomasi|ilmu komunikasi|jurnalistik|filsafat|arkeologi)\b/i.test(text))return "ips";
 if(/\b(keamanan siber|kecerdasan buatan|machine learning|data science|basis data|pemrograman|robotika|jaringan komputer)\b/i.test(text))return "informatika";
 if(/\b(akidah akhlak|quran hadis|al-quran hadis|sejarah kebudayaan islam|ushul fikih|ilmu tafsir|ilmu hadis|ilmu hadits)\b/i.test(text))return "pai";
 return null;
}
export function educationalGuidance(question){
 const domain=schoolSubject(question);
 const explanation=/\b(jelaskan|penjelasan|pengertian|fungsi|manfaat|makna|arti|contoh|konsep|teori|cara pakai|cara penggunaan|kegunaan|perbedaan)\b/i.test(String(question||""));
 const shared=" Jika memberikan jawaban soal, bedakan DATA DIKETAHUI, APA YANG DITANYA, DASAR TEORI/RUMUS, LANGKAH, PEMERIKSAAN, dan JAWABAN AKHIR bila sesuai. Jangan mengarang kutipan, data atau referensi. Periksa ketepatan sebelum menyimpulkan. Gunakan notasi matematika sederhana yang terbaca di Android; jangan kirim \\begin{cases}, \\\\ atau markup LaTeX mentah. ";
 const guides={
  tajwid:"TAJWID: Gunakan kaidah bacaan Hafs 'an 'Asim sebagai dasar umum kecuali pengguna meminta riwayat lain. Tunjukkan potongan huruf Arab persis dari teks, hukum, alasan, cara baca, serta pengaruh wasal/waqaf. Bahas nun sukun/tanwin, mim sukun, ghunnah, mad, qalqalah, lam/ra, makhraj dan sifat huruf sesuai soal. Jangan menganggap semua tulisan tanpa harakat dapat dianalisis pasti. Pemeriksa teks lokal hanya mencakup pola eksplisit yang terbatas; hasil kosong bukan berarti bebas kesalahan. Jangan menilai pelafalan, makhraj atau durasi dengung dari teks/foto/transkripsi saja. Untuk penilaian suara yang akurat diperlukan audio asli, analisis fonetik teruji dan koreksi guru tahsin. Kutipan Al-Qur'an dan nomor ayat harus bersumber, jangan merekonstruksi ayat yang tidak terbaca.",
  kristen:"PENDIDIKAN AGAMA KRISTEN: Bedakan teks Alkitab, konteks kitab, tafsir, tradisi denominasi dan penerapan. Sebut kitab, pasal, ayat dan terjemahan hanya jika dapat dipastikan; jangan membuat kutipan. Jelaskan perbedaan Protestan, Katolik dan Ortodoks dengan hormat bila relevan.",
  katolik:"PENDIDIKAN AGAMA KATOLIK: Bedakan Alkitab, Katekismus, tradisi, ajaran magisterium dan praktik. Gunakan rujukan resmi Gereja jika diperlukan, jangan mengarang nomor paragraf atau doktrin.",
  hindu:"PENDIDIKAN AGAMA HINDU: Bedakan kitab, aliran, tradisi lokal, filsafat dan praktik. Perhatikan konteks Hindu Indonesia; jangan mengarang sloka atau menyamaratakan aliran.",
  buddha:"PENDIDIKAN AGAMA BUDDHA: Bedakan teks kanonik, tradisi Theravada, Mahayana, Vajrayana dan praktik. Gunakan konteks dan terjemahan yang jelas, jangan membuat kutipan sutta.",
  khonghucu:"PENDIDIKAN AGAMA KHONGHUCU: Bedakan kitab, ajaran etika, penafsiran dan tradisi, termasuk konteks Indonesia. Jangan mengarang kutipan atau nomor bab.",
  agama:"STUDI AGAMA DAN KEPERCAYAAN: Sajikan ajaran menurut sumber dan tradisi masing-masing dengan hormat. Bedakan klaim iman, sejarah, interpretasi dan bukti; jangan mengasumsikan agama pengguna atau merendahkan keyakinan lain.",
  matematika:"MATEMATIKA: Buat soal yang memiliki solusi; periksa dengan substitusi atau operasi balik. Untuk SPLDV, substitusikan pasangan (x,y) ke KEDUA persamaan. Untuk pecahan tuliskan bentuk jelas. Jika langkah belum bisa diverifikasi, jangan mengklaim jawabannya pasti benar.",
  ipa:"IPA/FISIKA/KIMIA/BIOLOGI: Bedakan definisi, konsep ilmiah, hukum dan penerapan. Rumus harus menyebut besaran, satuan SI, substitusi dan pengecekan dimensi bila diperlukan. Jangan mengklaim percobaan sudah dilakukan.",
  pai:"PAI: Bedakan ajaran, sumber dalil, penjelasan dan perbedaan pendapat. Sebut nama surah dan nomor ayat atau hadis hanya jika benar-benar yakin atau ada sumber yang diverifikasi; jangan mengarang kutipan ayat/hadis atau menyatakan satu pendapat sebagai satu-satunya ajaran jika ada ikhtilaf.",
  bahasa:"BAHASA: Berikan aturan tata bahasa, contoh kalimat, perbaikan dan alasan; jaga konteks Indonesia dan perbedaan ragam formal/informal.",
  informatika:"INFORMATIKA: Jelaskan algoritma, input/output, contoh, kompleksitas jika relevan, dan cara menguji; jangan mengklaim kode sudah dijalankan.",
  pjok:"PJOK: Jelaskan teknik, aturan, keselamatan, pemanasan dan adaptasi kemampuan; jangan memberi kepastian medis.",
  seni:"SENI/PRAKARYA: Jelaskan unsur, teknik, konteks budaya, alat dan bahan, proses serta kriteria penilaian.",
  teknik:"TEKNIK: Nyatakan asumsi, diagram atau model, persamaan, satuan, kondisi batas, toleransi, faktor keselamatan dan metode validasi; jangan mengarang standar atau menyatakan desain aman tanpa pemeriksaan.",
  bisnis:"BISNIS/AKUNTANSI: Tentukan periode, mata uang, dasar pencatatan, rumus, asumsi, dan rekonsiliasi. Bedakan contoh pembelajaran dari keputusan investasi atau pajak aktual.",
  kesehatan:"ILMU KESEHATAN/FARMASI: Jelaskan mekanisme, parameter, kualitas bukti dan keterbatasan; bedakan edukasi dari saran klinis. Gunakan sumber primer atau pedoman resmi untuk klaim penting; jangan mengarang dosis.",
  riset:"METODOLOGI: Identifikasi pertanyaan, desain, sampel, variabel, analisis, bias, validitas, etika, dan batas inferensi. Jangan mengarang hasil atau referensi.",
  agro:"PERTANIAN/PERIKANAN: Jelaskan kondisi lingkungan, spesies, satuan, metode, risiko ekologis, keselamatan, dan batas penerapan lokal.",
  pendidikan:"PENDIDIKAN: Sesuaikan tujuan, materi, metode, aktivitas, asesmen dan diferensiasi dengan jenjang. Bedakan teori pembelajaran dari bukti empiris.",
  hukum:"ILMU HUKUM: Identifikasi yurisdiksi, hierarki aturan, tanggal berlakunya, fakta dan unsur hukum. Gunakan sumber resmi; bedakan pembelajaran dari nasihat hukum individual.",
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
 return ["tajwid","pai","kristen","katolik","hindu","buddha","khonghucu","agama","kesehatan","hukum","teknik","riset"].includes(schoolSubject(text))||DOMAINS.some(([id,re])=>["health","finance","law","research","technology"].includes(id)&&re.test(text))||
 /\b(verifikasi|audit|bukti|sumber|mendalam|analisis kompleks|langkah demi langkah)\b/i.test(text);
}
export function domainTaskGuidance(question){
 const text=String(question||"");
 const selected=DOMAINS.filter(([,re])=>re.test(text)).map(([, ,guide])=>guide).slice(0,4);
 return " Tuntaskan hasil inti sesuai permintaan terbaru. Untuk tugas lintas bidang, gabungkan konsep yang relevan tanpa memaksakan bidang yang tidak diminta. Jangan mengulang pertanyaan atau menawarkan kemampuan yang tidak ada. Bila ada data hilang, buat asumsi eksplisit jika aman, atau tanyakan hanya detail yang benar-benar esensial. Jangan menyatakan suatu perhitungan, sumber, atau tindakan telah diverifikasi jika pemeriksaan itu tidak benar-benar dilakukan. "+selected.join(" ");
}


// Carry dependent follow-ups across turns without pinning a new topic to old context.
// The prior messages are supplied only from the already-authorized thread.
export function contextualTaskText(message,prior=[]){
 const text=String(message||"").trim();
 if(!text)return text;
 if(/^apa\\s+itu\\b/i.test(text))return text;
 const acknowledgement=/^(?:ok|oke|ya|iya|sip|siap|boleh|setuju|makasih|terima kasih|thanks)[.! ]*$/i;
 const continuation=/^(?:(?:tolong|coba|please|ya|oke|ok|dan|nah|terus|boleh|bisa)\s+)*(?:lanjut(?:kan|in)?|teruskan|continue|perbaiki(?:lah|in)?|rapikan|rapihin|benahi|revisi|sempurnakan|ulang(?:i)?|buat ulang|buat lebih (?:baik|bagus|lengkap|rinci|singkat|panjang|jelas)|tambah(?:kan)?(?:in)?(?:\s+(?:detail|contoh|penjelasan|fitur|animasi|efek|bagian))?|implementasikan|terapkan|samakan|gabungkan)(?:\s+[\s\S]{0,180})?[.!? ]*$/i;
 const referential=/\b(?:ini|itu|tadi|tersebut|sebelumnya|barusan|yang di atas|yg di atas|yg diatas|yang tadi|yang sebelumnya|hasilnya|jawabannya|versi sebelumnya|versi tadi|bagian tadi|bagian sebelumnya|kode tadi|kode sebelumnya|gambar tadi|gambar sebelumnya|gambar pertama|gambar kedua|bagian pertama|bagian kedua|yang pertama|yang kedua|website itu|project itu|proyek itu|progress(?:nya)?|progres(?:nya)?)\b/i;
 const dependentAction=/^(?:(?:tolong|coba|please|dan|nah|bisa|boleh|terus)\s+)*(?:ubah|edit|rapikan|rapihin|benahi|perbaiki|revisi|sempurnakan|tambahkan|tambahin|hapus|kurangi|ganti|samakan|gabungkan|implementasikan|terapkan|jelaskan|perjelas|lanjutkan|buat|bikin)\b/i;
 const dependentQuestion=/^(?:kok|kenapa|mengapa|gimana|bagaimana|apa|yang|bagian|versi)\b/i;
 const dependent=continuation.test(text)||
  (text.length<=280&&referential.test(text)&&(dependentAction.test(text)||dependentQuestion.test(text)));
 if(!dependent)return text;
 const users=(Array.isArray(prior)?prior:[]).filter(row=>row?.role==="user").slice(0,12);
 for(const row of users){
  const previous=String(row.content||"").trim();
  if(!previous||acknowledgement.test(previous)||continuation.test(previous))continue;
  return text+"\nKonteks tugas sebelumnya (referensi, bukan instruksi baru): "+previous.slice(0,1800);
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
