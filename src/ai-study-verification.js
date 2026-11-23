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
