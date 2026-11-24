/* Small, exact arithmetic lane. This never guesses at a general symbolic
 * solution and never replaces the language model on advanced mathematics. */
const gcd=(a,b)=>{a=Math.abs(a);b=Math.abs(b);while(b){const t=b;b=a%b;a=t;}return a||1;};
const pretty=n=>n<0?"−"+Math.abs(n):String(n);
export function solveVerifiedElementaryMath(question){
 const text=String(question||"").trim();
 if(!text||text.length>220)return null;
 // Only an explicit single linear equation ax+b=c with integer constants.
 // Word problems, inequalities, systems and exponents go to the full model.
 if((text.match(/=/g)||[]).length!==1||/[<>^√²³]|\\(?:frac|sqrt|begin)/.test(text))return null;
 const match=text.match(/(^|[^\w])([+\-]?\s*\d{0,5}\s*[xX]\s*(?:[+\-]\s*\d{1,6})?\s*=\s*[+\-]?\s*\d{1,6})(?![\w])/);
 if(!match)return null;
 const expression=match[2].replace(/\s+/g,"").toLowerCase();
 const linear=expression.match(/^([+\-]?\d*)x([+\-]\d+)?=([+\-]?\d+)$/);
 if(!linear)return null;
 const coefficient=linear[1]===""||linear[1]==="+"?1:linear[1]==="-"?-1:Number(linear[1]);
 const constant=Number(linear[2]||0),right=Number(linear[3]);
 if(!coefficient||![coefficient,constant,right].every(Number.isSafeInteger)||
  [coefficient,constant,right].some(n=>Math.abs(n)>1000000))return null;
 const numerator=right-constant,denominator=coefficient;
 const sign=denominator<0?-1:1,top=numerator*sign,base=denominator*sign;
 const divisor=gcd(top,base),n=top/divisor,d=base/divisor;
 const answer=d===1?pretty(n):pretty(n)+"/"+d;
 const value=n/d;
 if(Math.abs(coefficient*value+constant-right)>1e-9)return null;
 const original=expression.replace(/-/g,"−");
 const moved=constant===0?pretty(right):pretty(right)+" "+(constant>0?"−":"+")+" "+Math.abs(constant);
 const verify=pretty(coefficient)+" × ("+answer+") "+
  (constant<0?"− "+Math.abs(constant):"+ "+constant)+" = "+pretty(right);
 return [
  "Persamaan: "+original,
  "",
  "Langkah penyelesaian",
  "1. Pindahkan konstanta ke ruas kanan:",
  "   "+pretty(coefficient)+"x = "+moved+" = "+pretty(numerator),
  "2. Bagi kedua ruas dengan "+pretty(coefficient)+":",
  "   x = "+pretty(numerator)+"/"+pretty(coefficient)+" = "+answer,
  "3. Periksa dengan substitusi:",
  "   "+verify+" ✓",
  "",
  "Jawaban akhir: x = "+answer
 ].join("\n");
}
// Exact rational calculator for explicit arithmetic, no eval, no arbitrary code.
export function solveVerifiedArithmetic(question){
 let expression=String(question||"").trim();
 if(!expression||expression.length>180)return null;
 if(/^\d{1,4}[-/]\d{1,2}[-/]\d{1,4}$/.test(expression)||/^\+\d{7,}$/.test(expression))return null;
 expression=expression.replace(/^(?:(?:tolong|coba)\s+)?(?:hitung(?:kan)?|berapa(?:\s+hasil(?:nya)?)?|calculate|what is)\s*:?\s*/i,"")
  .replace(/\s*(?:=\s*\?|[?=])\s*$/,"").replace(/[×·]/g,"*").replace(/[÷]/g,"/").replace(/−/g,"-").replace(/\s+/g,"");
 if(!/^[\d.+*/()%-]+$/.test(expression)||!/[+*/%-]/.test(expression)||expression.length>120)return null;
 const tokens=expression.match(/\d+(?:\.\d+)?|[+*/()%\-]/g)||[];
 if(tokens.join("")!==expression||tokens.length>80)return null;
 let pos=0,depth=0;
 const abs=x=>x<0n?-x:x;
 const gcd=(a,b)=>{a=abs(a);b=abs(b);while(b){[a,b]=[b,a%b];}return a||1n;};
 const rational=(n,d=1n)=>{if(!d)throw Error("zero denominator");if(d<0n){n=-n;d=-d;}const g=gcd(n,d);n/=g;d/=g;if(abs(n).toString().length>80||d.toString().length>80)throw Error("bound");return [n,d];};
 const combine=(a,op,b)=>op==="+"?rational(a[0]*b[1]+b[0]*a[1],a[1]*b[1]):op==="-"?rational(a[0]*b[1]-b[0]*a[1],a[1]*b[1]):op==="*"?rational(a[0]*b[0],a[1]*b[1]):rational(a[0]*b[1],a[1]*b[0]);
 function primary(){
  if(++depth>24)throw Error("depth");
  try{
   const t=tokens[pos++];let v;
   if(t==="+"||t==="-"){v=primary();if(t==="-")v=rational(-v[0],v[1]);}
   else if(t==="("){v=sum();if(tokens[pos++]!==")")throw Error("paren");}
   else if(/^\d+(?:\.\d+)?$/.test(t||"")){const [whole,frac=""]=t.split(".");if(whole.length+frac.length>24)throw Error("digits");v=rational(BigInt(whole+frac),10n**BigInt(frac.length));}
   else throw Error("number");
   if(tokens[pos]==="%"){pos++;v=rational(v[0],v[1]*100n);}
   return v;
  }finally{depth--;}
 }
 function product(){let a=primary();while(tokens[pos]==="*"||tokens[pos]==="/"){const op=tokens[pos++];a=combine(a,op,primary());}return a;}
 function sum(){let a=product();while(tokens[pos]==="+"||tokens[pos]==="-"){const op=tokens[pos++];a=combine(a,op,product());}return a;}
 try{
  const [n,d]=sum();if(pos!==tokens.length)return null;
  const exact=d===1n?String(n):String(n)+"/"+String(d);
  let extra="";
  if(d!==1n){
   let rest=d;while(rest%2n===0n)rest/=2n;while(rest%5n===0n)rest/=5n;
   if(rest===1n){const sign=n<0n?"-":"",mag=abs(n);let rem=mag%d,decimal="";while(rem&&decimal.length<80){rem*=10n;decimal+=String(rem/d);rem%=d;}if(!rem)extra=" = "+sign+String(mag/d)+(decimal?"."+decimal:"");}
  }
  return "Hasil: "+expression+" = "+exact+extra+"\n\nDihitung dengan urutan operasi matematika dan aritmetika pecahan eksak (bukan tebakan model).";
 }catch{return null;}
}
export function isQuickChatQuestion(message,{codeTask=false,hasFile=false}={}){
 const input=String(message||"").trim();
 if(codeTask||hasFile||!input||input.length>165)return false;
 // A single short school-math example should not trigger three Astra Max
 // inference passes merely because the user asked for complete steps.
 const schoolMath=/\b(mtk|matematika|aljabar|persamaan|rumus|soal hitungan)\b/i.test(input);
 const batch=/\b(?:[4-9]|[1-9]\d+)\s*(?:soal|nomor|contoh|pertanyaan)\b/i.test(input);
 const advanced=/\b(integral|kalkulus|turunan|limit|trigonometri|matriks|pembuktian|sistem persamaan|statistika|probabilitas)\b/i.test(input);
 if(schoolMath&&!batch&&!advanced&&input.length<=125)return true;
 if(/\b(buatkan|hasilkan|tuliskan|rancang|makalah|laporan|artikel|presentasi|lengkap|mendalam|ulasan|riset|bandingkan|kritik|tinjauan|analisis|tugas|program|game|website|aplikasi|koding|coding|script|skrip)\b/i.test(input))return false;
 if(/\b(terbaru|hari ini|sekarang|tahun ini|berita|update|terkini|jadwal|harga saat ini|cek web|internet|cari di web|sumber)\b/i.test(input))return false;
 if(/https?:\/\//.test(input))return false;
 return (input.match(/[.!?]/g)||[]).length<=3;
}
export function isCodeMergeRequest(message){
 return /\b(gabungkan|gabung|satukan|satukanlah|jadikan satu|combine|merge|integrasikan|satukan semua)\b/i.test(String(message||""))&&
  /\b(kode|code|coding|source|file|berkas|script|skrip|html|css|javascript|js|game|proyek|project|yang tadi|sebelumnya)\b/i.test(String(message||""));
}
export function isSeparateCodeRequest(message){
 return /\b(pisahkan|dipisah|terpisah|per file|file masing.masing|masing.masing file|separate files)\b/i.test(String(message||""))&&
  /\b(kode|code|html|css|js|javascript|file|berkas|game|website|project|proyek)\b/i.test(String(message||""));
}
