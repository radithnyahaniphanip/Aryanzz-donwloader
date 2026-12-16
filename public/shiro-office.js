(function(){
 "use strict";
 const $=id=>document.getElementById(id);
 const state={parsed:null,stats:null,answer:"",format:"",downloadUrl:null};
 function say(message,kind){const el=$("office-status");el.textContent=message||"";el.dataset.kind=kind||"info";}
 function fmt(value){if(value===null||value===undefined||!Number.isFinite(Number(value)))return "—";return Number(value).toLocaleString("id-ID",{maximumFractionDigits:4});}
 function detectDelimiter(line){const options=[",","\t",";"];let best=",",count=-1;for(const d of options){const n=String(line||"").split(d).length-1;if(n>count){best=d;count=n;}}return best;}
 function parseDelimited(text,delimiter){
  const rows=[];let row=[],field="",quoted=false;
  const s=String(text||"").replace(/^\uFEFF/,"");
  for(let i=0;i<s.length;i++){
   const ch=s[i];
   if(ch==='"'){if(quoted&&s[i+1]==='"'){field+='"';i++;}else quoted=!quoted;continue;}
   if(ch===delimiter&&!quoted){row.push(field);field="";continue;}
   if((ch==="\n"||ch==="\r")&&!quoted){if(ch==="\r"&&s[i+1]==="\n")i++;row.push(field);field="";if(row.some(v=>String(v).trim()!==""))rows.push(row);row=[];continue;}
   field+=ch;
  }
  row.push(field);if(row.some(v=>String(v).trim()!==""))rows.push(row);
  return rows;
 }
 function tablesFromText(content){
  const text=String(content||"");
  const chunks=text.split(/(?=^\[Sheet:|^\[FILE:)/m);
  const tables=[];
  for(const chunk of chunks){
   const lines=chunk.split(/\r?\n/);
   const title=(lines[0]||"").match(/^\[(?:Sheet|FILE):\s*([^\]]+)/i);
   const dataLines=lines.slice(title?1:0).filter(line=>line.includes("\t")||line.includes(",")||line.includes(";"));
   if(!dataLines.length)continue;
   const delimiter=detectDelimiter(dataLines[0]);
   const rows=parseDelimited(dataLines.join("\n"),delimiter);
   if(rows.length>1)tables.push({name:title?title[1]:"Data",rows});
  }
  if(!tables.length){
   const lines=text.split(/\r?\n/).filter(line=>line.trim()&&!/^\[.*\.xml\]$/.test(line));
   if(lines.length>1){const d=detectDelimiter(lines[0]);const rows=parseDelimited(lines.join("\n"),d);if(rows.length>1)tables.push({name:"Data",rows});}
  }
  return tables.slice(0,8);
 }
 function parseNumber(value){
  if(value===null||value===undefined)return null;
  let s=String(value).trim();
  if(!s||/^(?:-|—|n\/a|null|nan)$/i.test(s))return null;
  s=s.replace(/[\s\u00A0]/g,"").replace(/[^\d,.-]/g,"");
  if(!s||!/\d/.test(s))return null;
  if(s.includes(",")&&s.includes(".")){
   if(s.lastIndexOf(",")>s.lastIndexOf("."))s=s.replace(/\./g,"").replace(",",".");
   else s=s.replace(/,/g,"");
  }else if(s.includes(",")){
   if(/,\d{1,2}$/.test(s))s=s.replace(",",".");else s=s.replace(/,/g,"");
  }else if(/\.\d{3}$/.test(s))s=s.replace(/\./g,"");
  const n=Number(s);return Number.isFinite(n)?n:null;
 }
 function quantile(sorted,p){if(!sorted.length)return null;const pos=(sorted.length-1)*p,lo=Math.floor(pos),hi=Math.ceil(pos);return sorted[lo]+(sorted[hi]-sorted[lo])*(pos-lo);}
 function statsFor(values){
  const a=values.filter(Number.isFinite).sort((x,y)=>x-y),n=a.length;
  if(!n)return null;
  const sum=a.reduce((x,y)=>x+y,0),mean=sum/n,median=quantile(a,.5),min=a[0],max=a[n-1],q1=quantile(a,.25),q3=quantile(a,.75),iqr=q3-q1;
  const popVar=a.reduce((t,x)=>t+(x-mean)**2,0)/n;
  const sampleVar=n>1?a.reduce((t,x)=>t+(x-mean)**2,0)/(n-1):null;
  const sd=Math.sqrt(sampleVar===null?popVar:sampleVar),cv=mean===0?null:sd/Math.abs(mean)*100;
  const counts=new Map();for(const x of a)counts.set(x,(counts.get(x)||0)+1);
  const maxFreq=Math.max(...counts.values()),modes=[...counts.entries()].filter(x=>x[1]===maxFreq&&maxFreq>1).map(x=>x[0]);
  const m2=popVar,m3=a.reduce((t,x)=>t+(x-mean)**3,0)/n,m4=a.reduce((t,x)=>t+(x-mean)**4,0)/n;
  const skew=m2?m3/Math.pow(m2,1.5):null,kurt=m2?m4/(m2*m2)-3:null;
  const outliers=a.filter(x=>x<q1-1.5*iqr||x>q3+1.5*iqr);
  return {n,sum,mean,median,mode:modes.length?modes.join(", "):"No repeated mode",min,max,range:max-min,p10:quantile(a,.10),q1,q3,p90:quantile(a,.90),iqr,populationVariance:popVar,sampleVariance:sampleVar,standardDeviation:sd,coefficientVariation:cv,skewness:skew,excessKurtosis:kurt,outlierCount:outliers.length,outlierValues:outliers.slice(0,20)};
 }
 function correlation(a,b){
  const pairs=[];for(let i=0;i<Math.min(a.length,b.length);i++){if(Number.isFinite(a[i])&&Number.isFinite(b[i]))pairs.push([a[i],b[i]]);}
  if(pairs.length<3)return null;
  const mx=pairs.reduce((s,p)=>s+p[0],0)/pairs.length,my=pairs.reduce((s,p)=>s+p[1],0)/pairs.length;
  let cov=0,vx=0,vy=0;for(const p of pairs){const dx=p[0]-mx,dy=p[1]-my;cov+=dx*dy;vx+=dx*dx;vy+=dy*dy;}
  return vx&&vy?{n:pairs.length,r:cov/Math.sqrt(vx*vy)}:null;
 }
 function regression(a,b){
  const pairs=[];for(let i=0;i<Math.min(a.length,b.length);i++){if(Number.isFinite(a[i])&&Number.isFinite(b[i]))pairs.push([a[i],b[i]]);}
  if(pairs.length<3)return null;
  const mx=pairs.reduce((s,p)=>s+p[0],0)/pairs.length,my=pairs.reduce((s,p)=>s+p[1],0)/pairs.length;
  let cov=0,vx=0;for(const p of pairs){cov+=(p[0]-mx)*(p[1]-my);vx+=(p[0]-mx)**2;}
  if(!vx)return null;const slope=cov/vx,intercept=my-slope*mx,c=correlation(pairs.map(p=>p[0]),pairs.map(p=>p[1]));
  return {n:pairs.length,slope,intercept,rSquared:c?c.r*c.r:null};
 }
 function analyzeTable(table){
  const rows=table.rows.filter(r=>r.some(v=>String(v??"").trim()!==""));
  if(rows.length<2)return null;
  const headers=rows[0].map((v,i)=>String(v||("Column "+(i+1))).trim()||("Column "+(i+1)));
  const data=rows.slice(1),numeric=[],categorical=[],missing=[];
  headers.forEach((name,i)=>{
   const raw=data.map(row=>row[i]??"");
   const values=raw.map(parseNumber),valid=values.filter(v=>v!==null);
   missing.push({name,count:raw.length-valid.length});
   const identifier=/\b(?:id|kode|code|sku|barcode|nomor|no\.?|phone|telepon|nik|zip|postal|rekening|account)\b/i.test(name);
   if(!identifier&&valid.length>=3&&valid.length/raw.length>=.65){const all=values.map(v=>v===null?NaN:v);numeric.push({name,index:i,values:all,stats:statsFor(valid)});}
   else{const map=new Map();for(const v of raw){const key=String(v??"").trim();if(key)map.set(key,(map.get(key)||0)+1);}if(map.size&&map.size<=100)categorical.push({name,unique:map.size,top:[...map.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8)});}
  });
  const seen=new Set();let duplicates=0;for(const row of data){const k=JSON.stringify(row);if(seen.has(k))duplicates++;else seen.add(k);}
  const correlations=[];
  for(let i=0;i<numeric.length&&i<6;i++)for(let j=i+1;j<numeric.length&&j<6;j++){const c=correlation(numeric[i].values,numeric[j].values);if(c)correlations.push({x:numeric[i].name,y:numeric[j].name,...c});}
  const regressions=[];
  if(numeric.length>1)for(let j=1;j<Math.min(numeric.length,5);j++){const r=regression(numeric[0].values,numeric[j].values);if(r)regressions.push({x:numeric[0].name,y:numeric[j].name,...r});}
  return {name:table.name,rows:data.length,columns:headers.length,duplicates,missing,numeric,categorical,correlations,regressions};
 }
 function statsText(tables,partial=false){
  const reports=tables.map(analyzeTable).filter(Boolean);if(!reports.length)return "";
  const out=["DETERMINISTIC DATA AUDIT — calculated locally from the uploaded file.",partial?"WARNING: import cap reached; these statistics cover only the parsed portion and must not be treated as complete.":"Coverage: all parsed rows within the import limits are included (maximum 12 sheets, 500 rows per sheet, 50 columns per sheet, and 1 MB of extracted text)."];
  for(const r of reports){
   out.push("\nDATASET: "+r.name+" | Rows: "+r.rows+" | Columns: "+r.columns+" | Duplicate rows: "+r.duplicates);
   out.push("MISSING VALUES BY VARIABLE");for(const m of r.missing)out.push(m.name+": "+m.count+" missing ("+fmt(r.rows?m.count/r.rows*100:0)+"%).");
   if(r.numeric.length){
    out.push("NUMERIC VARIABLE SUMMARY");
    out.push("Variable | n | Sum | Mean | Median | Mode | Min | P10 | Q1 | Q3 | P90 | Max | Range | IQR | Sample SD | Sample variance | Population variance | CV% | Skewness | Excess kurtosis | Outliers");
    for(const c of r.numeric){const s=c.stats;out.push([c.name,s.n,fmt(s.sum),fmt(s.mean),fmt(s.median),s.mode,fmt(s.min),fmt(s.p10),fmt(s.q1),fmt(s.q3),fmt(s.p90),fmt(s.max),fmt(s.range),fmt(s.iqr),fmt(s.standardDeviation),fmt(s.sampleVariance),fmt(s.populationVariance),fmt(s.coefficientVariation),fmt(s.skewness),fmt(s.excessKurtosis),s.outlierCount+(s.outlierValues.length?": "+s.outlierValues.map(fmt).join(", "):"")].join(" | "));}
   }else out.push("No numeric columns with enough valid observations were detected.");
   if(r.correlations.length){out.push("PEARSON CORRELATIONS");for(const c of r.correlations)out.push(c.x+" vs "+c.y+": r="+fmt(c.r)+" (n="+c.n+").");}
   if(r.regressions.length){out.push("SIMPLE LINEAR REGRESSION (descriptive only)");for(const x of r.regressions)out.push(x.y+" = "+fmt(x.intercept)+" + "+fmt(x.slope)+" × "+x.x+"; R²="+fmt(x.rSquared)+"; n="+x.n+".");}
   if(r.categorical.length){out.push("CATEGORICAL FREQUENCIES");for(const c of r.categorical.slice(0,5))out.push(c.name+": "+c.top.map(x=>x[0]+" ("+x[1]+")").join(", "));}
  }
  out.push("\nMethod notes: sample variance and sample SD use n−1; quartiles use linear interpolation; outliers use 1.5×IQR fences; Pearson r and OLS are descriptive, not causal. Missing or non-numeric cells are excluded per variable. Date formats, currency separators, IDs, and measurement units must be reviewed before inference.");
  return out.join("\n").slice(0,6500);
 }
 function resolveFormat(selected,prompt){
  if(selected!=="auto")return selected;
  const t=String(prompt||"").toLowerCase();
  if(/powerpoint|pptx|presentasi|slide/.test(t))return "pptx";
  if(/\bpdf\b|portable document/.test(t))return "pdf";
  if(/portfolio|portofolio/.test(t))return "portfolio";
  if(/excel|xlsx|spreadsheet|statistik|statistika|formula|dashboard|analisis data/.test(t))return "xlsx";
  if(/word|docx|laporan|proposal|surat|dokumen|memo/.test(t))return "docx";
  return "docx";
 }
 function outputGuide(format){
  const common="Gunakan hanya data yang diberikan. Jangan mengarang angka, fakta, pengalaman, gelar, referensi, atau sumber. Jika informasi tidak tersedia, tulis [PERLU DIISI] atau jelaskan asumsi. Gunakan bahasa Indonesia profesional kecuali diminta lain. Jangan membungkus seluruh jawaban dalam satu code fence.";
  if(format==="xlsx")return common+" OUTPUT EXCEL: susun beberapa tabel Markdown terpisah, masing-masing di bawah heading persis seperti ## Sheet: Summary, ## Sheet: Data Analysis, ## Sheet: Variable Dictionary, ## Sheet: Formula Checks, ## Sheet: Dashboard, sesuai kebutuhan. Sertakan ringkasan eksekutif; aplikasi akan menambahkan sheet data sumber dari file unggahan. Untuk data numerik, analisis n, jumlah, mean, median, modus, min/max, range, P10/P25/P50/P75/P90, IQR, varians populasi dan sampel, standar deviasi, CV, skewness, kurtosis, outlier, missing values, duplikasi, distribusi kategori, korelasi Pearson, dan regresi OLS sederhana. Bila datanya mendukung, pertimbangkan interval kepercayaan, uji t, ANOVA, chi-square, uji nonparametrik, ukuran efek, tren deret waktu, moving average, forecast, serta metrik keuangan seperti laba, margin, ROI, break-even, arus kas dan deviasi anggaran. Untuk setiap uji inferensial, tulis hipotesis, asumsi, ukuran sampel, alpha, statistik uji, p-value, interval kepercayaan, dan effect size; jika tidak dapat dihitung dengan bukti yang tersedia, tandai tidak dihitung dan jangan menebak. Buat kamus variabel, satuan, definisi, catatan kualitas data, pivot-style summary, dan tabel data siap grafik jika relevan. Sertakan formula Excel yang valid dan dapat dihitung, gunakan nama fungsi Excel bahasa Inggris dan referensi sel standar. Jangan mengarang data atau menyimpulkan sebab-akibat dari korelasi. Hindari macro, external links, dan formula berbahaya.";
  if(format==="pdf")return common+" OUTPUT PDF: susun laporan yang rapi dengan judul, subjudul, paragraf pendek, daftar, dan tabel Markdown bila relevan. Pastikan struktur siap dicetak dan jangan mengarang fakta atau referensi.";
  if(format==="docx")return common+" OUTPUT WORD: susun dokumen lengkap dengan judul, ringkasan/pendahuluan, bagian dan subbagian, tabel Markdown bila relevan, daftar, kesimpulan, serta daftar referensi hanya jika sumbernya benar-benar tersedia. Format harus siap diedit di Microsoft Word.";
  if(format==="pptx")return common+" OUTPUT POWERPOINT: buat 8–12 slide kecuali pengguna menentukan jumlah lain. Setiap slide harus dimulai dengan heading '# Slide N: Judul', diikuti maksimal 5 bullet ringkas. Tambahkan 'Notes:' setelah bullet bila catatan pembicara diperlukan. Alur: tujuan, konteks, analisis, temuan, rekomendasi, penutup. Hindari slide penuh paragraf.";
  if(format==="portfolio")return common+" OUTPUT PORTFOLIO WEBSITE: susun konten untuk situs portofolio profesional dengan heading Markdown yang jelas: profil/hero, tentang saya/perusahaan, keahlian/layanan, proyek pilihan, studi kasus dengan masalah-proses-hasil, pencapaian, pengalaman/pendidikan bila relevan, dan kontak. Jangan membuat klaim atau pengalaman fiktif; gunakan placeholder untuk data yang belum diberikan.";
  return common+" OUTPUT: susun hasil dalam format yang paling sesuai dan mudah diedit.";
 }
 async function parseFiles(files){
  if(!window.ARYANZZDocumentImport||typeof window.ARYANZZDocumentImport.parseMany!=="function")throw Error("Modul pembaca dokumen belum dimuat.");
  const result=await window.ARYANZZDocumentImport.parseMany(files,{onProgress:e=>say(e.message||"Membaca file…","info")});
  state.parsed=result;
  const tables=tablesFromText(result.analysisContent||result.content||"");
  state.stats=statsText(tables,result.analysisTruncated===true);
  $("office-stats").textContent=state.stats||"Tidak ditemukan tabel numerik yang cukup untuk statistik otomatis.";
  $("office-stats-wrap").hidden=false;
  return result;
 }
 function safeName(text){
  const slug=String(text||"hasil-shiro-office").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,56);
  return slug||"hasil-shiro-office";
 }
 function extFor(format){return format==="portfolio"?"html":format;}
 function truncateUtf8(value,maxBytes){const text=String(value||""),bytes=new TextEncoder().encode(text);if(bytes.byteLength<=maxBytes)return text;return new TextDecoder().decode(bytes.slice(0,maxBytes))+"\n[Konten lampiran dipotong agar muat pada batas permintaan.]";}
 function showAnswer(data,format){
  state.answer=String(data.answer||"");state.format=format;
  $("office-answer").textContent=state.answer;
  $("office-result").hidden=false;
  $("office-meta").textContent="Model: "+(data.modelUsed||"otomatis")+" · Provider: "+(data.provider||"otomatis")+" · Output: "+format.toUpperCase();
  $("office-download").disabled=false;
  $("office-result").scrollIntoView({behavior:"smooth",block:"start"});
 }
 async function generate(event){
  if(event)event.preventDefault();
  const prompt=$("office-prompt").value.trim(),selected=$("office-format").value;
  if(!prompt){say("Isi instruksi terlebih dahulu.","error");return;}
  if(prompt.length>6000||new TextEncoder().encode(prompt).byteLength>8000){say("Instruksi maksimal 6.000 karakter dan 8 KB agar muat diproses AI.","error");return;}
  const files=Array.from($("office-files").files||[]);
  const format=resolveFormat(selected,prompt);
  $("office-run").disabled=true;$("office-download").disabled=true;$("office-result").hidden=true;
  try{
   let attachment="";
   if(files.length){
    if(files.length>5)throw Error("Maksimal 5 file sekali proses.");
    const parsed=await parseFiles(files);
    attachment="FILE SOURCE: "+(Array.isArray(parsed.sourceFiles)?parsed.sourceFiles.map(x=>x.name||String(x)).join(", "):files.map(f=>f.name))+"\n\n"+String(parsed.content||"").slice(0,9000);
    if(state.stats)attachment+="\n\n"+state.stats;
    attachment=truncateUtf8(attachment,20000);
   }else{$("office-stats-wrap").hidden=true;state.parsed=null;state.stats="";}
   const message=prompt+"\n\n[SHIRO OFFICE STUDIO — OUTPUT CONTRACT]\nFormat yang diminta: "+format.toUpperCase()+".\n"+outputGuide(format)+"\n\nJika data numerik tersedia, gunakan hasil perhitungan deterministik pada lampiran sebagai angka acuan. Jangan menghitung ulang dengan tebakan. Jelaskan batasan analisis dan jangan menyimpulkan sebab-akibat dari korelasi.";
   say("Mengirim tugas ke Shiro dan menyusun hasil…","info");
   const response=await fetch("/api/chat",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({message,history:[],attachment,mode:"chat",preferences:{profile:state.stats?"analyst":"super",tone:"formal",depth:"detailed",level:"professional",effort:"high",answerLang:"auto",useMemory:false}})});
   const data=await response.json().catch(()=>({}));
   if(!response.ok||data.ok!==true)throw Error(data.summary||data.error||("Shiro API returned HTTP "+response.status));
   showAnswer(data,format);say("Hasil selesai. Periksa isi sebelum mengunduh atau menggunakannya.","success");
  }catch(error){say(String(error&&error.message||error),"error");}
  finally{$("office-run").disabled=false;}
 }
 function download(){
  if(!state.answer||!state.format)return;
  if(!window.ARYANZZAutoArtifacts||typeof window.ARYANZZAutoArtifacts.create!=="function"){say("Modul pembuat Office belum dimuat.","error");return;}
  try{
   const blob=window.ARYANZZAutoArtifacts.create(state.answer,state.format,{source:state.format==="xlsx"&&state.parsed?(state.parsed.analysisContent||state.parsed.content):""});
   if(state.downloadUrl)URL.revokeObjectURL(state.downloadUrl);
   state.downloadUrl=URL.createObjectURL(blob);
   const link=document.createElement("a");
   link.href=state.downloadUrl;link.download=safeName($("office-prompt").value)+"."+extFor(state.format);
   document.body.appendChild(link);link.click();link.remove();
   say("File dibuat di perangkat ini. Periksa kembali format, rumus, angka, dan tata letaknya.","success");
  }catch(error){say("Gagal membuat file: "+String(error&&error.message||error),"error");}
 }
 $("office-files").addEventListener("change",async function(){
  const files=Array.from(this.files||[]);
  $("office-file-list").textContent=files.length?files.map(f=>f.name+" ("+(f.size/1024).toFixed(1)+" KB)").join(" · "):"Belum ada file.";
  if(!files.length){state.parsed=null;state.stats="";$("office-stats-wrap").hidden=true;return;}
  try{say("Membaca dan memeriksa file…","info");const parsed=await parseFiles(files);say(parsed.analysisTruncated?"File terbaca, tetapi batas impor membuat statistik hanya mencakup sebagian data.":"File terbaca. Statistik dihitung dari seluruh data yang berhasil diparse.","success");}
  catch(error){say(String(error&&error.message||error),"error");}
 });
 $("office-form").addEventListener("submit",generate);
 $("office-download").addEventListener("click",download);
 $("office-copy").addEventListener("click",async function(){try{await navigator.clipboard.writeText(state.answer);say("Jawaban disalin.","success");}catch{say("Clipboard tidak tersedia di browser ini.","error");}});
 $("office-clear").addEventListener("click",function(){state.answer="";state.format="";state.parsed=null;state.stats="";$("office-form").reset();$("office-result").hidden=true;$("office-stats-wrap").hidden=true;$("office-file-list").textContent="Belum ada file.";say("Form dibersihkan.","info");});
 $("office-file-list").textContent="Belum ada file.";
})();