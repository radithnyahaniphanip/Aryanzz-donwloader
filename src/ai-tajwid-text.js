/* Conservative text-only tajwid pattern scanner for explicitly marked Arabic.
 * Reference: https://quran.tazkia.ac.id/panduan-tajwid
 * Not a Quran corpus, recitation assessment or complete tajwid engine.
 * Never infer a missing sukun or cross punctuation/verse boundaries. */
const letters="[ء-غف-يآأإؤئٱ]";
const marks="[\\u064B-\\u065F\\u0670]";
const letterRE=new RegExp("^"+letters+"$","u");
const tokenRE=new RegExp("("+letters+")("+marks+"*)","gu");
const halal="ءأإؤئآهحخعغ";
const ikhfa="تثجدذزسشصضطظفقك";
const ghunnah="ينمو";
const sukun="\u0652",shadda="\u0651";
export const TAJWID_REFERENCE="https://quran.tazkia.ac.id/panduan-tajwid";
export function isTajwidRequest(input){
 return /\b(tajwid|tajdwid|tajweed|tahsin|makhraj|ikhfa|iqlab|idgham|idgam|izhar|idzhar|qalqalah|tanwin|nun (?:mati|sukun)|mim (?:mati|sukun))\b/i.test(String(input||""));
}
export function scanTajwidText(input){
 const text=String(input||"").slice(0,4500);
 const tokens=[...text.matchAll(tokenRE)].map(m=>({letter:m[1],marks:m[2],start:m.index,end:m.index+m[0].length}));
 const findings=[];
 const add=(rule,first,last,reason)=>{if(findings.length<40)findings.push({rule,fragment:text.slice(first.start,last.end),reason});};
 for(let i=0;i<tokens.length;i++){
  const c=tokens[i],n=tokens[i+1];
  if("نم".includes(c.letter)&&c.marks.includes(shadda))add("Ghunnah musyaddadah",c,c,"Nun atau mim bertasydid; dibaca dengan dengung.");
  if(!n||!letterRE.test(n.letter))continue;
  const gap=text.slice(c.end,n.start);
  if(!/^[\t ]*$/.test(gap)||n.letter==="ٱ"||n.letter==="ا")continue;
  const joined=gap.length===0;
  const nun=c.letter==="ن"&&c.marks.includes(sukun);
  // Tanwin is considered only at an explicit word boundary, not across signs.
  const tanwin=/[\u064B-\u064D]/.test(c.marks)&&!joined;
  if(nun||tanwin){
   if(halal.includes(n.letter))add("Izhar halqi",c,n,"Nun sukun/tanwin bertemu huruf halqi; dibaca jelas.");
   else if(n.letter==="ب")add("Iqlab",c,n,"Bertemu ba; bunyi nun/tanwin berubah menjadi mim dengan dengung.");
   else if(ikhfa.includes(n.letter))add("Ikhfa haqiqi",c,n,"Bertemu huruf ikhfa; dibaca samar dengan dengung.");
   else if(!joined&&ghunnah.includes(n.letter))add("Idgham bighunnah",c,n,"Bertemu huruf idgham berdengung pada dua kata, jika dibaca sambung.");
   else if(!joined&&"لر".includes(n.letter))add("Idgham bilaghunnah",c,n,"Bertemu lam/ra pada dua kata, jika dibaca sambung.");
   else if(nun&&joined&&"يو".includes(n.letter)){
    // Only recognize the four documented Quran words, not arbitrary Arabic.
    const left=text.slice(0,c.start).match(/[\u0621-\u065F\u0670]*$/u)?.[0]||"";
    const right=text.slice(c.start).match(/^[\u0621-\u065F\u0670]*/u)?.[0]||"";
    const word=(left+right).replace(/[\u064B-\u065F\u0670]/gu,"");
    if(["الدنيا","بنيان","صنوان","قنوان"].includes(word))add("Izhar mutlak",c,n,"Nun sukun bertemu ya/wau dalam kata pengecualian.");
   }
  }
  if(c.letter==="م"&&c.marks.includes(sukun)){
   const rule=n.letter==="ب"?"Ikhfa syafawi":n.letter==="م"?"Idgham mimi":"Izhar syafawi";
   add(rule,c,n,n.letter==="ب"||n.letter==="م"?"Mim sukun dengan dengung sesuai hukum.":"Mim sukun dibaca jelas.");
  }
  // Avoid falsely labeling qalqalah on letters assimilated into the next letter.
  if("قطبجد".includes(c.letter)&&c.marks.includes(sukun)&&joined&&!n.marks.includes(shadda)&&c.letter!==n.letter)
   add("Qalqalah sughra (indikasi)",c,c,"Huruf qalqalah bertanda sukun di dalam rangkaian; periksa konteks idgham/waqaf.");
 }
 return {hasArabic:tokens.length>0,hasMarks:tokens.some(t=>t.marks.length>0),findings,scope:"Teks berharakat eksplisit; pola terbatas, asumsi wasal pada batas kata. Tidak mengukur suara atau memastikan identitas ayat."};
}
export function tajwidContext(input){
 if(!isTajwidRequest(input))return "";
 const result=scanTajwidText(input);
 if(!result.hasArabic)return "";
 return "\nHASIL PEMERIKSA LOKAL TAJWID (data pola, bukan penilaian bacaan lengkap): "+JSON.stringify(result)+
  "\nRujukan aturan: "+TAJWID_REFERENCE+". Jelaskan temuan yang relevan, verifikasi konteks dan jangan menyatakan hasil kosong sebagai bacaan benar. Jika harakat tidak cukup, minta teks berharakat. Jangan mengklaim audio telah dinilai.\n";
}
