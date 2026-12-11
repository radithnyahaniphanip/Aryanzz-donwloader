(()=>{"use strict";
const root=document.getElementById("toolsArea");
const input=root?.querySelector("#toolSearch");
const grid=root?.querySelector("#toolGrid");
const filters=root?.querySelector("#toolFilters");
const empty=root?.querySelector("#toolEmpty");
const meta=root?.querySelector("#toolResultsMeta");
if(!root||!input||!grid||!filters)return;
root.dataset.workspace="tools";
let category="all";
function cards(){return [...grid.querySelectorAll(".tool")]}
function updateFilterCounts(items){
 filters.querySelectorAll("[data-tool-filter]").forEach(button=>{
  const key=button.dataset.toolFilter||"all";
  const count=key==="all"?items.length:items.filter(card=>card.dataset.category===key).length;
  let badge=button.querySelector(".ary-tools-filter-count");
  if(!badge){badge=document.createElement("span");badge.className="ary-tools-filter-count";badge.setAttribute("aria-hidden","true");button.append(badge)}
  badge.textContent=String(count);
 });
}
function apply(){
 const items=cards(),query=input.value.toLowerCase().trim();
 let visible=0;
 items.forEach(card=>{
  const categoryMatch=category==="all"||card.dataset.category===category;
  const searchMatch=!query||card.textContent.toLowerCase().includes(query);
  const show=categoryMatch&&searchMatch;
  card.hidden=!show;
  if(show){
   card.style.setProperty("--i",String(Math.min(visible,14)));
   card.classList.add("ary-tool-visible");
   visible++;
  }else card.classList.remove("ary-tool-visible");
 });
 updateFilterCounts(items);
 if(empty){empty.hidden=visible>0;empty.textContent=query?"Tidak ada alat yang cocok. Coba kata kunci lain.":"Belum ada alat pada kategori ini."}
 if(meta)meta.textContent=query?visible+" alat ditemukan":category==="all"?visible+" alat tersedia":visible+" alat dalam kategori ini";
}
filters.addEventListener("click",event=>{
 const button=event.target.closest("[data-tool-filter]");
 if(!button||!filters.contains(button))return;
 category=button.dataset.toolFilter||"all";
 filters.querySelectorAll("[data-tool-filter]").forEach(item=>{
  const active=item===button;
  item.classList.toggle("active",active);
  item.setAttribute("aria-pressed",String(active));
 });
 apply();
});
input.addEventListener("input",apply);

// Keyboard shortcuts: / focuses tool search; Escape clears search or resets category.
document.addEventListener("keydown",event=>{
 if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey)return;
 const target=event.target;
 const editing=target instanceof HTMLElement&&(target.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
 if(event.key==="/"&&!editing){event.preventDefault();input.focus();input.select();return;}
 if(event.key==="Escape"&&document.activeElement===input){
  if(input.value){input.value="";apply();}
  else if(category!=="all"){
   category="all";
   filters.querySelectorAll("[data-tool-filter]").forEach(item=>{
    const active=item.dataset.toolFilter==="all";
    item.classList.toggle("active",active);item.setAttribute("aria-pressed",String(active));
   });
   apply();
  }
 }
});

/* Sits outside panels so lazy-loaded modules cannot replace the return path. */
const backbar=document.createElement("div");
backbar.className="ary-tools-backbar";backbar.hidden=true;
const crumb=document.createElement("div");crumb.className="ary-tools-crumb";
const brand=document.createElement("span");brand.textContent="ARYANZZ";
const slash=document.createElement("span");slash.textContent="/";
const current=document.createElement("strong");current.textContent="RUANG ALAT";
crumb.append(brand,slash,current);
const back=document.createElement("button");
back.type="button";back.className="ary-tools-back";back.dataset.panel="allTools";
back.setAttribute("aria-label","Kembali ke daftar semua alat");
const arrow=document.createElement("span");arrow.setAttribute("aria-hidden","true");arrow.textContent="←";
const label=document.createElement("span");label.textContent="Semua alat";
back.append(arrow,label);backbar.append(crumb,back);root.insertBefore(backbar,root.firstChild);
function syncBackbar(){
 const active=root.querySelector(":scope > .panel.active:not(.all-tools-panel)");
 const excluded=active&&(active.classList.contains("v25-profile-panel")||active.classList.contains("owner-panel")||active.classList.contains("ary-library-panel"));
 backbar.hidden=!active||!!excluded;
}
const panelObserver=new MutationObserver(syncBackbar);
panelObserver.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:["class"]});
syncBackbar();
const gridObserver=new MutationObserver(apply);
gridObserver.observe(grid,{childList:true,subtree:true});
window.ARYANZZToolsWorkspace=Object.freeze({apply,syncBackbar});
apply();
})();
/* Independently implemented Aryanzz tools. No external tool links or processing. */
(()=>{
"use strict";
const root=document.getElementById("allTools");
const grid=root?.querySelector("#toolGrid");
if(!root||!grid)return;
const sections=[
 ["Gambar",[
  ["hapus-background","Hapus latar gambar"],["kompres-gambar","Kompres gambar"],["kompres-kb","Atur ukuran gambar dalam KB"],["ubah-ukuran","Ubah ukuran gambar"],["upscale-image","Perbesar resolusi"],["konversi-gambar","Konversi format gambar"],["pas-foto","Pas foto siap cetak"],["ganti-background","Ganti latar foto"],["hapus-objek","Hapus objek foto"],["gambar-ke-teks","Ekstrak teks dari foto (OCR)"],["watermark-gambar","Tanda air gambar"],["sensor-gambar","Blur dan sensor foto"],["trace-vektor","Gambar ke vektor"],["svg-ke-xml","Konversi SVG ke XML"],["foto-produk","Foto produk marketplace"]]],
 ["Video",[
  ["kompres-video","Kompres video"],["video-ke-mp3","Video ke MP3"],["konversi-video","Konversi format video"],["video-clipper","Potong klip video"],["subtitle-otomatis","Buat subtitle otomatis"],["hapus-bg-video","Hapus latar video"],["video-ke-gif","Video ke GIF"]]],
 ["PDF",[
  ["gabung-pdf","Gabung beberapa PDF"],["pisah-pdf","Pisah PDF"],["kompres-pdf","Kompres PDF"],["pdf-ke-word","PDF ke Word"],["word-ke-pdf","Word ke PDF"],["jpg-ke-pdf","Gambar JPG ke PDF"],["pdf-ke-jpg","Halaman PDF ke JPG"],["excel-ke-pdf","Excel ke PDF"],["pdf-ke-excel","Ekstrak tabel PDF ke Excel"],["ppt-ke-pdf","PowerPoint ke PDF"],["pdf-ke-ppt","PDF ke PowerPoint"],["hapus-halaman","Hapus halaman PDF"],["ekstrak-halaman","Ambil halaman PDF"],["susun-halaman","Susun ulang halaman PDF"],["putar-pdf","Putar halaman PDF"],["perbaiki-pdf","Perbaiki PDF rusak"],["ocr-pdf","OCR PDF pindaian"],["pdf-ke-pdfa","PDF ke PDF/A"],["pdf-ke-markdown","PDF ke Markdown"],["nomor-halaman","Nomori halaman PDF"],["tanda-air","Tanda air PDF"],["tanda-tangan","Tanda tangani PDF"],["edit-pdf","Sunting PDF"],["potong-pdf","Potong tepi halaman PDF"],["formulir-pdf","Buat formulir PDF"],["bandingkan-pdf","Bandingkan dua PDF"],["kunci-pdf","Lindungi PDF dengan sandi"],["buka-kunci-pdf","Buka PDF milik sendiri dengan sandi"],["samarkan-pdf","Redaksi data dalam PDF"],["terjemahkan-pdf","Terjemahkan PDF"],["ringkas-pdf","Ringkas isi PDF"]]],
 ["Sekolah",[
  ["cover-makalah","Sampul makalah"],["laporan-pkl","Templat laporan PKL"],["template-ppt","Templat presentasi sekolah"],["pengacak-kelompok","Undi kelompok"],["parafrase","Parafrase kalimat"],["bandingkan-teks","Bandingkan dua teks"],["rapikan-teks","Bersihkan spasi dan baris teks"],["lorem-ipsum","Teks contoh Lorem Ipsum"]]],
 ["Guru",[
  ["rekap-nilai","Rekap nilai siswa"],["analisis-soal","Analisis butir soal"],["rekap-kehadiran","Rekap kehadiran"],["rubrik","Buat rubrik penilaian"],["papan-skor","Papan skor kuis kelas"]]],
 ["Serbaguna",[
  ["qr-code","Buat kode QR"],["terbilang","Angka ke terbilang"],["penghitung-kata","Hitung kata dan waktu baca"],["ubah-huruf","Ubah kapitalisasi teks"],["srt-vtt","Konversi subtitle SRT dan VTT"],["thumbnail-youtube","Lihat thumbnail YouTube"],["unduh-tiktok","Unduh banyak video TikTok yang diizinkan"],["cek-hak-cipta","Cek hak cipta lagu"],["voiceover","Narasi suara dari teks"],["undangan-digital","Buat undangan digital"],["kalkulator-kreator","Perkiraan RPM dan CPM YouTube"],["kalkulator-diskon","Hitung diskon dan persen"],["kalkulator-ppn","Kalkulator PPN"],["kalkulator-cicilan","Hitung cicilan dan KPR"],["kalkulator-umur","Hitung umur dan ulang tahun"],["kalkulator-margin","Hitung margin dan laba"],["pengambil-warna","Ambil palet warna foto"],["crop-putar","Potong, putar, dan balik foto"],["gambar-base64","Konversi gambar dan Base64"],["favicon","Buat ikon situs (favicon)"],["konverter-satuan","Konversi satuan"],["konverter-bilangan","Konversi biner, oktal, desimal, dan hex"],["angka-romawi","Konversi angka Romawi"]]],
 ["Motion",[
  ["animasi-teks","Animasi teks"],["animasi","Adegan animasi"],["transisi","Transisi animasi"],["aset-transparan","Efek animasi transparan"],["rute-perjalanan","Animasi rute perjalanan"]]],
 ["Ebook",[["ebook-flipbook","Ebook Flipbook 3D"]]],
 ["Khusus",[
  ["cv","Buat CV"],["surat","Buat surat lamaran"],["lamaran","Lacak lamaran kerja"],["lowongan","Cari lowongan"],["mockup","Mockup produk 3D"],["studio","Atur adegan produk 3D"],["dieline","Buat pola kemasan"]]],
];
/* Project extras are not part of the original 102 directory targets. */
const extraTools=[
 ["hitung-karakter","Hitung karakter dan kata"],
 ["format-json","Rapikan dan validasi JSON"],
 ["base64-teks","Konversi teks dan Base64"],
 ["url-encoder","Encode dan decode URL"],
 ["generator-slug","Buat slug URL"],
 ["csv-ke-json","Konversi CSV ke JSON"],
 ["generator-password","Buat kata sandi aman"]
];
/* Open the existing menu button, never bypass its routing or membership checks.
   These are equivalent workspaces, not a promise of feature-for-feature parity. */
const imgTypes=["JPEG","PNG","WebP"];
const imageTools=Object.freeze({
 "kompres-gambar":{fields:[["Kualitas (10–100)","75"],["Format hasil",["JPEG","WebP"]]]},
 "kompres-kb":{fields:[["Batas ukuran (KB)","150"]]},
 "ubah-ukuran":{fields:[["Lebar (px)","1080"],["Tinggi (px)","1080"],["Isi area",["Pas tanpa potong","Isi dengan potongan"]]]},
 "konversi-gambar":{fields:[["Format hasil",imgTypes]]},
 "watermark-gambar":{fields:[["Teks tanda air","", "text"]]},
 "crop-putar":{fields:[["X awal (px)","0"],["Y awal (px)","0"],["Lebar (0 = sisa gambar)","0"],["Tinggi (0 = sisa gambar)","0"],["Putar",["0","90","180","270"]],["Balik",["Tidak","Horizontal","Vertikal"]]]},
 "gambar-base64":{fields:[["Arah",["Gambar ke Base64","Base64 ke gambar"]],["Tempel Base64 bila dikonversi balik","","textarea"]]},
 "favicon":{fields:[["Ukuran (px)",["32","16","48","64"]]]}
});
function intField(value,min,max){
 if(!/^[0-9]+$/.test(String(value).trim()))throw Error("Gunakan angka bulat pada kolom ukuran.");
 const n=Number(value);
 if(!Number.isSafeInteger(n)||n<min||n>max)throw Error("Ukuran harus antara "+min+" dan "+max+".");
 return n;
}
function canvasFor(w,h){
 if(w*h>16000000)throw Error("Ukuran hasil terlalu besar.");
 const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext("2d");
 if(!ctx)throw Error("Browser ini belum mendukung pemrosesan gambar.");
 return [canvas,ctx];
}
function saveCanvas(canvas,type,quality){
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>{
  if(!blob||blob.type!==type){reject(Error("Format keluaran ini tidak tersedia di browser."));return;}
  resolve(blob);
 },type,quality));
}
const formatToMime={JPEG:"image/jpeg",PNG:"image/png",WebP:"image/webp"};
const mediaNames={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"};
function contentMime(data){
 const view=new Uint8Array(data);
 if(view[0]===137&&view[1]===80&&view[2]===78&&view[3]===71)return "image/png";
 if(view[0]===255&&view[1]===216&&view[2]===255)return "image/jpeg";
 let head="";for(const b of view.subarray(0,12))head+=String.fromCharCode(b);
 if(head.startsWith("GIF87a")||head.startsWith("GIF89a"))return "image/gif";
 if(head.startsWith("RIFF")&&head.slice(8)==="WEBP")return "image/webp";
 return "";
}
function resizeSource(bitmap,w,h,mode,type){
 const [canvas,ctx]=canvasFor(w,h);
 if(type==="image/jpeg"){ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);}
 const ratio=(mode==="fill"?Math.max:Math.min)(w/bitmap.width,h/bitmap.height);
 const dw=Math.round(bitmap.width*ratio),dh=Math.round(bitmap.height*ratio);
 ctx.drawImage(bitmap,(w-dw)/2,(h-dh)/2,dw,dh);
 return [canvas,ctx];
}
async function bitmapBytesToDataUrl(file){
 const safe=contentMime(await file.slice(0,12).arrayBuffer());
 if(!safe)throw Error("Gunakan gambar JPG, PNG, WebP, atau GIF.");
 const reader=new FileReader();
 return new Promise((resolve,reject)=>{
  reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error("Gagal membaca gambar."));
  reader.readAsDataURL(new Blob([file],{type:safe}));
 });
}
async function renderImageTool(slug,file,values){
 if(slug==="gambar-base64"&&values[0]==="Base64 ke gambar"){
  const raw=String(values[1]||"").trim();
  if(!raw||raw.length>14000000)throw Error("Tempel Base64 gambar dengan ukuran wajar.");
  const encoded=raw.replace(/^data:image\/(?:jpeg|png|gif|webp);base64,/i,"").replace(/\s/g,"");
  if(!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))throw Error("Kode Base64 tidak valid.");
  let decoded;try{decoded=atob(encoded);}catch{throw Error("Kode Base64 tidak valid.");}
  const bytes=Uint8Array.from(decoded,c=>c.charCodeAt(0)),type=contentMime(bytes);
  if(!type)throw Error("Kode tidak berisi JPG, PNG, WebP, atau GIF.");
  const out=new Blob([bytes],{type});
  const check=await createImageBitmap(out);check.close();
  return {blob:out,name:"aryanzz-gambar."+mediaNames[type]};
 }
 if(!file||!file.size)throw Error("Pilih gambar dulu.");
 if(file.size>25*1024*1024)throw Error("Maksimal 25 MB per gambar.");
 if(!contentMime(await file.slice(0,12).arrayBuffer()))throw Error("Gunakan JPG, PNG, WebP, atau GIF.");
 if(slug==="gambar-base64"){
  if(file.size>8*1024*1024)throw Error("Maksimal 8 MB untuk hasil Base64.");
  const text=await bitmapBytesToDataUrl(file);
  return {blob:new Blob([text],{type:"text/plain;charset=utf-8"}),name:"aryanzz-base64.txt"};
 }
 let bitmap;
 try{bitmap=await createImageBitmap(file);}catch{throw Error("File tidak dapat dibuka sebagai gambar.");}
 try{
  let type="image/png",canvas,ctx,quality;
  const w=bitmap.width,h=bitmap.height;
  if(w*h>40000000)throw Error("Batasi gambar masukan hingga 40 megapiksel.");
  const limit=Math.min(1,4096/Math.max(w,h),Math.sqrt(16000000/(w*h)));
  if(slug==="kompres-kb"){
   const target=intField(values[0],1,16384)*1024;
   let scale=limit;
   for(let step=0;step<12;step++){
    const [sample]=resizeSource(bitmap,Math.max(1,Math.floor(w*scale)),Math.max(1,Math.floor(h*scale)),"fit","image/jpeg");
    for(const q of [.9,.7,.5,.32,.15]){
     const blob=await saveCanvas(sample,"image/jpeg",q);
     if(blob.size<=target)return {blob,name:"aryanzz-kompres.jpg"};
    }
    scale*=.72;
   }
   throw Error("Tidak dapat mencapai batas KB yang dipilih.");
  }
  if(slug==="crop-putar"){
   const x=intField(values[0],0,w-1),y=intField(values[1],0,h-1);
   const cw=intField(values[2],0,w-x)||w-x,ch=intField(values[3],0,h-y)||h-y;
   const rotation=Number(values[4]), swap=rotation===90||rotation===270;
   const scale=Math.min(1,4096/Math.max(cw,ch),Math.sqrt(16000000/(cw*ch)));
   const pw=Math.max(1,Math.floor(cw*scale)),ph=Math.max(1,Math.floor(ch*scale));
   [canvas,ctx]=canvasFor(swap?ph:pw,swap?pw:ph);
   ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(rotation*Math.PI/180);
   ctx.scale(values[5]==="Horizontal"?-1:1,values[5]==="Vertikal"?-1:1);
   ctx.drawImage(bitmap,x,y,cw,ch,-pw/2,-ph/2,pw,ph);
  }else if(slug==="ubah-ukuran"){
   [canvas,ctx]=resizeSource(bitmap,intField(values[0],1,4096),intField(values[1],1,4096),values[2]==="Isi dengan potongan"?"fill":"fit",type);
  }else if(slug==="favicon"){
   const size=intField(values[0],16,64);
   [canvas]=resizeSource(bitmap,size,size,"fit",type);
   const png=await saveCanvas(canvas,type);
   const header=new ArrayBuffer(22),v=new DataView(header);
   v.setUint16(2,1,true);v.setUint16(4,1,true);v.setUint8(6,size);v.setUint8(7,size);
   v.setUint16(10,1,true);v.setUint16(12,32,true);
   v.setUint32(14,png.size,true);v.setUint32(18,22,true);
   return {blob:new Blob([header,png],{type:"image/x-icon"}),name:"favicon.ico"};
  }else{
   type=slug==="kompres-gambar"?formatToMime[values[1]]:slug==="konversi-gambar"?formatToMime[values[0]]:"image/png";
   if(slug==="kompres-gambar")quality=intField(values[0],10,100)/100;
   [canvas,ctx]=resizeSource(bitmap,Math.max(1,Math.floor(w*limit)),Math.max(1,Math.floor(h*limit)),"fit",type);
   if(slug==="watermark-gambar"){
    const text=String(values[0]||"").trim().slice(0,80);
    if(!text)throw Error("Isi teks tanda air.");
    const font=Math.max(10,Math.round(canvas.width/22)), pad=Math.max(3,Math.floor(font*.55));
    ctx.font="600 "+font+"px system-ui";ctx.textAlign="right";ctx.textBaseline="bottom";
    const tw=Math.min(canvas.width-pad*2,ctx.measureText(text).width);
    if(tw<1)throw Error("Gambar terlalu kecil untuk tanda air.");
    ctx.fillStyle="#111a";ctx.fillRect(canvas.width-tw-pad*2,canvas.height-font-pad*2,tw+pad*2,font+pad*2);
    ctx.fillStyle="#fff";ctx.fillText(text,canvas.width-pad,canvas.height-pad,tw);
   }
  }
  const blob=await saveCanvas(canvas,type,quality);
  return {blob,name:"aryanzz-gambar."+mediaNames[type]};
 }finally{bitmap.close();}
}

const rupiahValue=value=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:2}).format(value);
const numeric=(value,{signed=false}={})=>{
 if(!String(value).trim())throw Error("Isi semua angka yang diperlukan.");
 const result=Number(value);
 if(!Number.isFinite(result)||Math.abs(result)>1e15||(!signed&&result<0))throw Error("Angka tidak valid atau terlalu besar.");
 return result;
};
function spellIndonesia(raw){
 const n=numeric(raw,{signed:true});
 if(!Number.isSafeInteger(n)||Math.abs(n)>999999999999999)throw Error("Masukkan angka bulat sampai 999 triliun.");
 if(n===0)return "nol";
 const digit=["","satu","dua","tiga","empat","lima","enam","tujuh","delapan","sembilan","sepuluh","sebelas"];
 function spell(v){
  if(v<12)return digit[v];
  if(v<20)return spell(v-10)+" belas";
  if(v<100)return spell(Math.floor(v/10))+" puluh"+(v%10?" "+spell(v%10):"");
  if(v<200)return "seratus"+(v%100?" "+spell(v%100):"");
  if(v<1000)return spell(Math.floor(v/100))+" ratus"+(v%100?" "+spell(v%100):"");
  if(v<2000)return "seribu"+(v%1000?" "+spell(v%1000):"");
  for(const [size,word] of [[1e12,"triliun"],[1e9,"miliar"],[1e6,"juta"],[1000,"ribu"]]){
   if(v>=size)return spell(Math.floor(v/size))+" "+word+(v%size?" "+spell(v%size):"");
  }
  return "";
 }
 return (n<0?"minus ":"")+spell(Math.abs(n));
}
const measures=Object.freeze({
 "mm":["length",.001],"cm":["length",.01],"m":["length",1],"km":["length",1000],
 "inci":["length",.0254],"kaki":["length",.3048],"mil":["length",1609.344],
 "mg":["mass",.000001],"g":["mass",.001],"kg":["mass",1],"pon (lb)":["mass",.45359237],
 "mL":["volume",.001],"L":["volume",1],"gal AS":["volume",3.785411784],
 "B":["data",1],"kB":["data",1000],"MB":["data",1000000],"KiB":["data",1024],"MiB":["data",1048576],
 "°C":["temperature",1],"°F":["temperature",1],"K":["temperature",1]
});
const convertNumber=n=>new Intl.NumberFormat("id-ID",{maximumSignificantDigits:12}).format(n);
function convertUnit(value,from,to){
 const input=numeric(value,{signed:true}), a=measures[from], b=measures[to];
 if(!a||!b||a[0]!==b[0])throw Error("Pilih dua satuan dari jenis yang sama.");
 let result=input*a[1]/b[1];
 if(a[0]==="temperature"){
  const c=from==="°F"?(input-32)*5/9:from==="K"?input-273.15:input;
  result=to==="°F"?c*9/5+32:to==="K"?c+273.15:c;
 }
 return convertNumber(input)+" "+from+" = "+convertNumber(result)+" "+to;
}
function localShuffle(names,g){
 const list=String(names).split(/\r?\n/).map(n=>n.trim()).filter(Boolean);
 if(list.length<2||list.length>200)throw Error("Masukkan 2–200 nama, satu nama per baris.");
 const groups=intField(g,1,list.length),arr=Array.from({length:groups},()=>[]);
 const cryptoBuffer=new Uint32Array(1);
 for(let i=list.length-1;i>0;i--){
  const bound=i+1, top=2**32-(2**32%bound);
  do{crypto.getRandomValues(cryptoBuffer);}while(cryptoBuffer[0]>=top);
  const j=cryptoBuffer[0]%bound;
  [list[i],list[j]]=[list[j],list[i]];
 }
 list.forEach((name,i)=>arr[i%groups].push(name));
 return arr.map((group,i)=>"Kelompok "+(i+1)+": "+group.join(", ")).join("\n");
}
function compareLines(before,after){
 if(before.length+after.length>30000)throw Error("Maksimal 30.000 karakter untuk kedua teks.");
 const a=before.split(/\r?\n/),b=after.split(/\r?\n/);
 if(a.length>200||b.length>200)throw Error("Maksimal 200 baris per teks.");
 const len=Array.from({length:a.length+1},()=>new Uint16Array(b.length+1));
 for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)len[i][j]=a[i]===b[j]?1+len[i+1][j+1]:Math.max(len[i+1][j],len[i][j+1]);
 let i=0,j=0,changes=false;const out=[];
 while(i<a.length||j<b.length){
  if(i<a.length&&j<b.length&&a[i]===b[j]){out.push("  "+a[i++]);j++;}
  else if(i<a.length&&(j===b.length||len[i+1][j]>=len[i][j+1])){out.push("− "+a[i++]);changes=true;}
  else{out.push("+ "+b[j++]);changes=true;}
 }
 return changes?out.join("\n"):"Kedua teks sama.";
}
function attendanceSummary(input){
 const rows=String(input).split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
 if(!rows.length||rows.length>200)throw Error("Masukkan 1–200 siswa.");
 return rows.map((line,row)=>{
  const parts=line.split(";").map(x=>x.trim());
  if(parts.length!==5||!parts[0])throw Error("Baris "+(row+1)+": gunakan Nama;Hadir;Izin;Sakit;Alpa.");
  const [name,...counts]=parts,[hadir,izin,sakit,alpa]=counts.map(x=>intField(x,0,1000));
  const total=hadir+izin+sakit+alpa;
  return name+": "+hadir+"/"+total+" hadir ("+(total?convertNumber(hadir*100/total)+"%":"belum ada pertemuan")+")";
 }).join("\n");
}

const schoolNumber=new Intl.NumberFormat("id-ID",{maximumFractionDigits:2});
function schoolRows(input,limit){
 const raw=String(input);
 if(raw.length>30000)throw Error("Masukan maksimal 30.000 karakter.");
 const rows=raw.split(/\r\n?|\n/).map((value,index)=>({value:value.trim(),line:index+1})).filter(row=>row.value);
 if(!rows.length||rows.length>limit)throw Error("Masukkan 1 sampai "+limit+" baris.");
 return rows;
}
function score100(input){
 const raw=String(input).trim();
 if(!/^\d+(?:[.,]\d{1,4})?$/.test(raw))return NaN;
 const number=Number(raw.replace(",","."));
 return number<=100?number:NaN;
}
function gradeRecap(input,minimum){
 const cutoff=score100(minimum);
 if(!Number.isFinite(cutoff))throw Error("Nilai ketuntasan harus 0 sampai 100.");
 const rows=schoolRows(input,300);
 const seen=new Set();
 const scores=rows.map(({value,line})=>{
  const cells=value.split(";").map(s=>s.trim());
  const [name,...columns]=cells;
  if(!name||name.length>80||!columns.length||columns.length>20)throw Error("Baris "+line+": isi nama dan 1–20 nilai, dipisahkan titik koma.");
  const identity=name.normalize("NFKC").toLocaleLowerCase("id-ID");
  if(seen.has(identity))throw Error("Baris "+line+": gunakan nama atau kode siswa yang berbeda.");
  seen.add(identity);
  const numbers=columns.filter(s=>s!=="-").map(score100);
  if(numbers.some(n=>!Number.isFinite(n)))throw Error("Baris "+line+": nilai harus 0 sampai 100; gunakan - jika belum ada.");
  const sum=numbers.reduce((total,value)=>total+Math.round(value*10000),0);
  const mean=numbers.length?sum/numbers.length/10000:null;
  return {name,mean,passed:numbers.length>0&&sum>=Math.round(cutoff*10000)*numbers.length,missing:columns.length-numbers.length};
 });
 const assessed=scores.filter(({mean})=>mean!==null);
 const complete=assessed.filter(({passed})=>passed);
 const summary=assessed.length?"Rata-rata kelas: "+schoolNumber.format(assessed.reduce((sum,{mean})=>sum+mean,0)/assessed.length)
  +" · Tuntas: "+complete.length+"/"+assessed.length:"Belum ada nilai untuk dihitung.";
 return [summary,...scores.map(({name,mean,passed,missing})=>name+": "+(mean===null?"belum dinilai":
  schoolNumber.format(mean)+" ("+(passed?"tuntas":"belum tuntas")+")")+(missing?" · "+missing+" nilai kosong":""))].join("\n");
}
function itemAnalysis(rawKey,input){
 const parse=value=>value.toUpperCase().replace(/[\s,;]+/g,"");
 const key=parse(String(rawKey));
 if(!/^[A-E]{1,60}$/.test(key))throw Error("Isi 1–60 kunci jawaban (A sampai E).");
 const rows=schoolRows(input,300);
 const tallies=Array.from(key,()=>Object.fromEntries(Array.from("ABCDE-",letter=>[letter,0])));
 for(const {value,line} of rows){
  const answers=parse(value);
  if(!/^[A-E-]+$/.test(answers)||answers.length!==key.length)
   throw Error("Baris jawaban "+line+": isi tepat "+key.length+" pilihan A–E atau - untuk kosong.");
  for(let i=0;i<key.length;i++)tallies[i][answers[i]]++;
 }
 const n=rows.length, fmt=schoolNumber.format.bind(schoolNumber);
 return [n+" peserta · "+key.length+" soal. Persentase benar dihitung dari semua peserta, termasuk yang tidak menjawab.",
  ...tallies.map((counts,i)=>(i+1)+". Kunci "+key[i]+" · Benar "+counts[key[i]]+"/"+n+" ("+fmt(100*counts[key[i]]/n)+
  "%) · "+Array.from("ABCDE",letter=>letter+": "+counts[letter]).join(" · ")+" · Kosong: "+counts["-"])].join("\n");
}


function estimateInstallment(rawPrincipal,rawRate,rawMonths){
 const principal=numeric(rawPrincipal), rate=numeric(rawRate), months=numeric(rawMonths);
 if(!principal)throw Error("Pokok pinjaman harus lebih dari nol.");
 if(rate>100)throw Error("Bunga tahunan harus antara 0% dan 100%.");
 if(!Number.isInteger(months)||months<1||months>600)throw Error("Lama cicilan harus 1–600 bulan bulat.");
 const monthlyRate=rate/1200;
 const monthly=monthlyRate===0?principal/months:principal/(-Math.expm1(-months*Math.log1p(monthlyRate))/monthlyRate);
 const total=monthly*months;
 const interest=Math.max(0,total-principal);
 return "Perkiraan per bulan: "+rupiahValue(monthly)+"\nTotal bunga: "+rupiahValue(interest)+"\nTotal pembayaran: "+rupiahValue(total);
}
function estimateCreator(mode,rawVolume,rawRate){
 const volume=numeric(rawVolume), rate=numeric(rawRate);
 if(!Number.isInteger(volume)||volume>1e12)throw Error("Masukkan jumlah bulat sampai satu triliun.");
 if(rate>1e9)throw Error("Nilai per 1.000 harus paling banyak Rp1 miliar.");
 if(!["Pendapatan kreator (RPM)","Biaya iklan (CPM)"].includes(mode))throw Error("Pilih RPM atau CPM.");
 const value=rupiahValue(volume/1000*rate);
 return mode==="Pendapatan kreator (RPM)"?"Perkiraan pendapatan kreator: "+value:"Perkiraan biaya iklan: "+value+" (bukan pendapatan kreator)";
}

function formatJson(raw,mode){
 const text=String(raw);if(text.length>100000)throw Error("JSON maksimal 100.000 karakter.");
 let value;try{value=JSON.parse(text);}catch(error){throw Error("JSON tidak valid: "+String(error?.message||"periksa tanda kutip dan koma.").slice(0,180));}
 if(mode==="Validasi")return "JSON valid.";return JSON.stringify(value,null,mode==="Minifikasi"?undefined:2);
}
function encodeTextBase64(value){
 const bytes=new TextEncoder().encode(String(value));let binary="";
 for(let offset=0;offset<bytes.length;offset+=0x8000)binary+=String.fromCharCode(...bytes.subarray(offset,offset+0x8000));
 return btoa(binary);
}
function decodeTextBase64(value){
 const raw=String(value).replace(/\s/g,"");
 if(!raw||raw.length%4!==0||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(raw))throw Error("Base64 tidak valid atau belum lengkap.");
 let binary;try{binary=atob(raw);}catch(_){throw Error("Base64 tidak dapat dibaca.");}
 try{return new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(binary,ch=>ch.charCodeAt(0)));}
 catch(_){throw Error("Base64 tersebut bukan teks UTF-8 yang valid.");}
}
function urlTransform(raw,mode){
 const value=String(raw);if(value.length>30000)throw Error("Teks maksimal 30.000 karakter.");
 try{if(mode==="Encode")return encodeURIComponent(value);if(mode==="Decode")return decodeURIComponent(value);throw Error("Pilih Encode atau Decode.");}
 catch(error){if(error instanceof URIError)throw Error("Format URL-encoded tidak valid.");throw error;}
}
function textStatistics(raw){
 const value=String(raw);if(value.length>30000)throw Error("Teks maksimal 30.000 karakter.");
 const characters=Array.from(value).length,words=(value.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)||[]).length;
 const lines=value?value.split(/\r\n|\r|\n/).length:0,bytes=new TextEncoder().encode(value).length;
 return "Karakter Unicode: "+convertNumber(characters)+" · Kata: "+convertNumber(words)+" · Baris: "+convertNumber(lines)+" · UTF-8: "+convertNumber(bytes)+" byte";
}
function makeSlug(raw){
 const value=String(raw);if(value.length>500)throw Error("Judul maksimal 500 karakter.");
 const slug=value.normalize("NFKD").replace(/\p{M}/gu,"").toLocaleLowerCase("id-ID").replace(/[^\p{L}\p{N}]+/gu,"-").replace(/^-+|-+$/g,"").slice(0,120).replace(/-+$/g,"");
 if(!slug)throw Error("Masukkan judul yang berisi huruf atau angka.");return slug;
}
function parseCsvRows(raw){
 const text=String(raw);if(text.length>100000)throw Error("CSV maksimal 100.000 karakter.");
 const rows=[];let row=[],field="",quoted=false,afterQuote=false;
 for(let i=0;i<text.length;i++){
  const ch=text[i];
  if(quoted){if(ch==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;afterQuote=true;}}else field+=ch;continue;}
  if(afterQuote){
   if(ch===","){row.push(field);field="";afterQuote=false;continue;}
   if(ch==="\r"||ch==="\n"){row.push(field);rows.push(row);row=[];field="";afterQuote=false;if(ch==="\r"&&text[i+1]==="\n")i++;continue;}
   if(ch===" "||ch==="\t")continue;throw Error("Setelah tanda kutip CSV, gunakan koma atau baris baru.");
  }
  if(ch==='"'){if(field.length)throw Error("Tanda kutip CSV harus berada di awal kolom.");quoted=true;}
  else if(ch===","){row.push(field);field="";}
  else if(ch==="\r"||ch==="\n"){row.push(field);rows.push(row);row=[];field="";if(ch==="\r"&&text[i+1]==="\n")i++;}
  else field+=ch;
 }
 if(quoted)throw Error("Ada tanda kutip CSV yang belum ditutup.");
 if(afterQuote||field.length||row.length){row.push(field);rows.push(row);}
 return rows.filter(cells=>cells.some(cell=>cell.trim()!==""));
}
function csvToJson(raw){
 const rows=parseCsvRows(raw);if(!rows.length)throw Error("Masukkan CSV dengan baris header.");
 const headers=rows[0].map(value=>value.trim());
 if(headers.length<1||headers.length>100||headers.some(value=>!value||value.length>120))throw Error("Header harus berisi 1–100 nama kolom yang tidak kosong.");
 const identities=headers.map(value=>value.normalize("NFKC").toLocaleLowerCase("id-ID"));
 if(new Set(identities).size!==identities.length)throw Error("Nama header CSV tidak boleh berulang.");
 const data=rows.slice(1);if(data.length>2000)throw Error("CSV maksimal 2.000 baris data.");
 const objects=data.map((cells,index)=>{if(cells.length!==headers.length)throw Error("Baris "+(index+2)+" memiliki "+cells.length+" kolom; seharusnya "+headers.length+".");return Object.fromEntries(headers.map((header,column)=>[header,cells[column]]));});
 return JSON.stringify(objects,null,2);
}
function secureRandomIndex(max){
 if(!crypto||typeof crypto.getRandomValues!=="function")throw Error("Generator aman memerlukan Web Crypto di browser.");
 const buffer=new Uint8Array(1),limit=Math.floor(256/max)*max;do{crypto.getRandomValues(buffer);}while(buffer[0]>=limit);return buffer[0]%max;
}
function generatePassword(rawLength,mode){
 const length=intField(rawLength,8,64),lower="abcdefghijkmnopqrstuvwxyz",upper="ABCDEFGHJKLMNPQRSTUVWXYZ",digits="23456789",symbols="!@#$%^&*()-_=+[]{}:,.?";
 if(mode!=="Huruf & angka"&&mode!=="Huruf, angka & simbol")throw Error("Pilih jenis karakter kata sandi.");
 const groups=[lower,upper,digits];if(mode==="Huruf, angka & simbol")groups.push(symbols);
 const pool=groups.join(""),output=groups.map(group=>group[secureRandomIndex(group.length)]);
 while(output.length<length)output.push(pool[secureRandomIndex(pool.length)]);
 for(let i=output.length-1;i>0;i--){const j=secureRandomIndex(i+1);[output[i],output[j]]=[output[j],output[i]];}
 return output.join("");
}
const rubricLevels=["4 · Sangat baik","3 · Baik","2 · Cukup","1 · Perlu bimbingan"];
function makeRubric(data){
 if(data.length<1||data.length>8)throw Error("Isi 1–8 kriteria.");
 const seen=new Set();
 let total=0;
 const rows=data.map(([criterion,weight,...levels],i)=>{
  const title=criterion.trim(),key=title.normalize("NFKC").toLocaleLowerCase("id-ID");
  if(!title||title.length>90||levels.length!==4||levels.some(t=>!t.trim()||t.length>240))throw Error("Lengkapi nama dan empat deskripsi pada kriteria "+(i+1)+".");
  if(seen.has(key))throw Error("Nama kriteria harus berbeda.");
  seen.add(key);
  const value=weight.trim();
  if(!/^\d{1,3}(?:[.,]\d{1,2})?$/.test(value))throw Error("Bobot harus angka dengan maksimal dua desimal.");
  const [integer,fraction=""]=value.replace(",",".").split(".");
  const points=Number(integer)*100+Number(fraction.padEnd(2,"0"));
  if(points<1||points>10000)throw Error("Bobot setiap kriteria harus lebih dari 0% dan maksimal 100%.");
  total+=points;
  return [title,(points/100).toFixed(2).replace(/\.?0+$/,""),...levels.map(t=>t.trim())];
 });
 if(total!==10000)throw Error("Total bobot harus 100%. Saat ini "+(total/100).toLocaleString("id-ID")+"%.");
 return rows;
}
const rubricCsv=rows=>{
 const escape=value=>{
  const cell=String(value);
  // Spreadsheet apps can execute formula-like user text in CSV cells.
  const safe=/^[\s]*[=+@-]/u.test(cell)?"'"+cell:cell;
  return '"'+safe.replace(/"/g,'""')+'"';
 };
 return "\uFEFF"+[["Kriteria","Bobot (%)",...rubricLevels],...rows].map(row=>row.map(escape).join(",")).join("\r\n")+"\r\n";
};
const localTools=Object.freeze({
  "hitung-karakter":{fields:[["Teks yang akan dihitung",null,"textarea"]],note:"Menghitung karakter Unicode, kata, baris, dan ukuran teks UTF-8. Pemrosesan berlangsung di browser.",run:([raw])=>textStatistics(raw)},
  "format-json":{fields:[["JSON",null,"textarea"],["Tindakan",["Rapikan","Minifikasi","Validasi"]]],note:"Memvalidasi JSON lalu merapikan atau meminifikasi struktur. Data tidak dikirim ke server.",run:([raw,mode])=>formatJson(raw,mode)},
  "base64-teks":{fields:[["Teks atau Base64",null,"textarea"],["Arah",["Teks ke Base64","Base64 ke teks"]]],note:"Mengonversi teks UTF-8 ke Base64 atau sebaliknya. Data tetap di perangkat.",run:([raw,mode])=>mode==="Teks ke Base64"?encodeTextBase64(raw):decodeTextBase64(raw)},
  "url-encoder":{fields:[["Teks atau URL component",null,"textarea"],["Arah",["Encode","Decode"]]],note:"Menggunakan encodeURIComponent/decodeURIComponent untuk satu komponen URL, bukan seluruh URL.",run:([raw,mode])=>urlTransform(raw,mode)},
  "generator-slug":{fields:[["Judul atau frasa",null,"textarea"]],note:"Menghasilkan slug URL dari judul, menghapus aksen dan mengganti spasi/tanda baca dengan tanda hubung.",run:([raw])=>makeSlug(raw)},
  "csv-ke-json":{fields:[["CSV (baris pertama sebagai header)",null,"textarea"]],note:"Membaca CSV berkolom koma, termasuk tanda kutip dan koma di dalam nilai. Seluruh konversi berlangsung lokal.",run:([raw])=>csvToJson(raw)},
  "generator-password":{fields:[["Panjang (8–64)","16"],["Karakter",["Huruf & angka","Huruf, angka & simbol"]]],note:"Kata sandi dibuat dengan Web Crypto di perangkat ini, tidak dikirim atau disimpan oleh Aryanzz.",run:([length,mode])=>generatePassword(length,mode)},
 "kalkulator-cicilan":{fields:[["Pokok pinjaman (rupiah)"],["Bunga nominal tetap per tahun (%)"],["Lama cicilan (bulan)"]],note:"Perkiraan angsuran tetap dengan bunga atas sisa pokok. Tidak termasuk biaya administrasi, asuransi, denda, atau perubahan suku bunga.",run:([p,r,m])=>estimateInstallment(p,r,m)},
 "kalkulator-kreator":{fields:[["Jenis perkiraan",["Pendapatan kreator (RPM)","Biaya iklan (CPM)"]],["Jumlah tayangan video (RPM) atau tayangan iklan (CPM)"],["RPM atau CPM per 1.000 (rupiah)"]],note:"Isi RPM/CPM dari data milikmu. RPM memperkirakan pendapatan per 1.000 tayangan video; CPM di sini memperkirakan biaya pengiklan per 1.000 tayangan iklan. Bukan jaminan pendapatan.",run:([mode,v,r])=>estimateCreator(mode,v,r)},

 "rekap-nilai":{fields:[["Satu siswa per baris: nama atau kode;nilai;nilai (gunakan - jika kosong)",null,"textarea"],["Nilai ketuntasan (0–100)"]],note:"Setiap nilai berbobot sama. Nilai kosong tidak dihitung. Masukan diproses di browser ini tanpa unggahan.",run:([r,m])=>gradeRecap(r,m)},
 "analisis-soal":{fields:[["Kunci jawaban (contoh: A B C)",null,"textarea"],["Satu peserta per baris (contoh: A - C, tanda - berarti kosong)",null,"textarea"]],note:"Masukkan jawaban tanpa nama. Hasil adalah ringkasan kelas ini, bukan penilaian mutu soal.",run:([key,r])=>itemAnalysis(key,r)},

 "konverter-satuan":{fields:[["Nilai awal"],["Satuan awal",Object.keys(measures)],["Satuan hasil",Object.keys(measures)]],run:([v,a,b])=>convertUnit(v,a,b)},
 "pengacak-kelompok":{fields:[["Nama siswa (satu per baris)",null,"textarea"],["Jumlah kelompok"]],run:([n,g])=>localShuffle(n,g)},
 "bandingkan-teks":{fields:[["Teks awal",null,"textarea"],["Teks baru",null,"textarea"]],run:([a,b])=>compareLines(a,b)},
 "rekap-kehadiran":{fields:[["Isi tiap baris: Nama;Hadir;Izin;Sakit;Alpa",null,"textarea"]],run:([value])=>attendanceSummary(value)},
 "terbilang":{fields:[["Angka bulat"]],run:([n])=>spellIndonesia(n)},
 "kalkulator-diskon":{fields:[["Harga awal"],["Diskon (%)"]],run:([a,b])=>{
  const price=numeric(a), rate=numeric(b);if(rate>100)throw Error("Diskon harus antara 0% dan 100%.");
  return "Potongan: "+rupiahValue(price*rate/100)+" · Bayar: "+rupiahValue(price*(1-rate/100));
 }},
 "kalkulator-ppn":{fields:[["Harga"],["Tarif PPN (%)"],["Jenis harga",["Belum termasuk PPN","Sudah termasuk PPN"]]],run:([a,b,mode])=>{
  const price=numeric(a), rate=numeric(b);if(rate>100)throw Error("Masukkan tarif antara 0% dan 100%.");
  const base=mode==="Sudah termasuk PPN"?price/(1+rate/100):price;
  const tax=base*rate/100;
  return "Dasar: "+rupiahValue(base)+" · PPN: "+rupiahValue(tax)+" · Total: "+rupiahValue(base+tax);
 }},
 "kalkulator-margin":{fields:[["Modal"],["Harga jual"]],run:([a,b])=>{
  const cost=numeric(a), revenue=numeric(b);if(!revenue)throw Error("Harga jual harus lebih dari nol.");
  const profit=revenue-cost;
  return "Laba: "+rupiahValue(profit)+" · Margin: "+new Intl.NumberFormat("id-ID",{maximumFractionDigits:2}).format(100*profit/revenue)+"%";
 }}
});
const toolbox='[data-panel="toolbox100"]';

const toolboxItems=Object.freeze({"penghitung-kata":"word-count","ubah-huruf":"uppercase","rapikan-teks":"trim-lines","lorem-ipsum":"lorem-generator","kalkulator-umur":"age-calculator","konverter-bilangan":"base-converter","angka-romawi":"roman-numeral"});
const native=Object.freeze({
 "sensor-gambar":('[data-v1lt-open="image-blur"]'),
 "video-ke-mp3":('[data-panel="audioStudio"]'),"video-clipper":('[data-panel="editor"]'),
 "qr-code":('[data-panel="qrTools"]'),
 "pengambil-warna":('[data-v1lt-open="image-palette"]'),
 ...Object.fromEntries(Object.keys(toolboxItems).map(slug=>[slug,toolbox]))
});
const baselineItems=sections.flatMap(([group,items])=>items.map(([slug,title])=>({group,slug,title})));
const extraItems=extraTools.map(([slug,title])=>({group:"Serbaguna",slug,title,extra:true}));
const groupItems=[...baselineItems,...extraItems];
/* Card descriptions describe the available route, not a parity claim. */
const cardDetails=Object.freeze({
 "rute-perjalanan":[window.ARYRouteMotion?.canExport()?"Peta skematis|Video lokal":"Peta skematis","Gerakkan penanda antara dua kota."],
 "pas-foto":["2×3 · 3×4 · 4×6 cm","Atur fokus foto dan unduh JPG, PNG, atau lembar A4."],
 "kompres-gambar":["JPEG|WebP","Kecilkan ukuran file."],
 "kompres-kb":["Target KB","Atur batas ukuran file."],
 "ubah-ukuran":["Piksel","Atur lebar dan tinggi gambar."],
 "konversi-gambar":["3 format","Ubah format gambar."],
 "watermark-gambar":["Teks","Tambahkan tanda air pada foto."],
 "sensor-gambar":["Blur","Samarkan bagian foto."],
 "video-ke-mp3":["Studio audio","Buka pengolahan audio."],
 "video-clipper":["Studio video","Atur awal dan akhir klip."],
 "gabung-pdf":["PDF","Satukan beberapa dokumen."],
 "pisah-pdf":["PDF","Pisahkan dokumen per halaman."],
 "jpg-ke-pdf":["JPEG|A4","Urutkan foto jadi PDF A4."],
 "hapus-halaman":["PDF","Buang halaman yang dipilih."],
 "ekstrak-halaman":["PDF","Simpan halaman pilihan."],
 "susun-halaman":["PDF","Atur urutan halaman."],
 "putar-pdf":["PDF","Putar halaman pilihan."],
 "nomor-halaman":["PDF","Beri nomor pada halaman."],
 "tanda-air":["PDF|Teks","Tambahkan tanda air teks."],
 "tanda-tangan":["PNG|JPEG","Tempel gambar tanda tangan."],
 "potong-pdf":["PDF","Pangkas tepi tanpa redaksi."],
 "formulir-pdf":["PDF|Isian","Buat kolom dan kotak centang."],
 "pengacak-kelompok":["Acak","Bagi daftar nama secara acak."],
 "bandingkan-teks":["Teks","Lihat baris yang berbeda."],
 "rapikan-teks":["Teks","Bersihkan spasi dan baris."],
 "lorem-ipsum":["Teks","Buat teks pengisi desain."],
 "rekap-nilai":["Nilai","Hitung rata-rata dan ketuntasan."],
 "analisis-soal":["Pilihan ganda","Periksa sebaran jawaban siswa."],
 "rekap-kehadiran":["Kelas","Ringkas kehadiran siswa."],
 "papan-skor":["2–8 tim","Ubah dan urungkan skor."],
 "cover-makalah":["A4 · PDF","Buat sampul A4 dengan logo sekolah opsional."],
 "rubrik":["4 tingkat · CSV","Susun kriteria dan bobot, lalu unduh tabel penilaian."],
 "qr-code":["QR","Buat QR dari teks atau tautan."],
 "terbilang":["Angka","Eja angka dalam bahasa Indonesia."],
 "penghitung-kata":["Teks","Hitung kata dan waktu baca."],
 "ubah-huruf":["Teks","Ubah teks ke huruf besar."],
 "kalkulator-kreator":["RPM|CPM","Perkirakan pendapatan atau biaya."],
 "kalkulator-diskon":["Rupiah","Hitung harga setelah diskon."],
 "kalkulator-ppn":["Persen","Hitung PPN dari tarif masukan."],
 "kalkulator-cicilan":["Bulanan","Perkirakan angsuran tetap."],
 "kalkulator-umur":["Tanggal","Hitung umur dari tanggal lahir."],
 "kalkulator-margin":["Persen","Hitung laba dan margin."],
 "pengambil-warna":["Palet","Ambil warna utama dari foto."],
 "crop-putar":["Foto","Potong, putar, atau balik gambar."],
 "gambar-base64":["Base64","Ubah gambar dan kode Base64."],
 "favicon":["ICO","Buat ikon kecil untuk situs."],
 "konverter-satuan":["Satuan","Ubah nilai ke satuan lain."],
 "konverter-bilangan":["Biner|Hex","Konversi basis bilangan."],
 "angka-romawi":["Angka","Ubah bilangan ke angka Romawi."],
 "hitung-karakter":["Teks","Hitung karakter dan kata."],
 "format-json":["JSON","Format dan validasi JSON."],
 "base64-teks":["Base64","Konversi teks UTF-8."],
 "url-encoder":["URL","Enkode atau dekode teks URL."],
 "generator-slug":["URL","Buat nama pendek untuk URL."],
 "csv-ke-json":["CSV|JSON","Ubah isi tabel menjadi JSON."],
 "generator-password":["Lokal","Buat kata sandi acak."]
});
const el=(tag,cls,label)=>{const node=document.createElement(tag); if(cls)node.className=cls;if(label)node.textContent=label;return node;};
const entry=el("button","tool ary-catalog-entry");
entry.type="button";
entry.dataset.category="utility";
entry.setAttribute("aria-controls","aryToolCatalog");
entry.setAttribute("aria-expanded","false");
entry.append(el("div","ico","☷"),el("b","","Katalog "+baselineItems.length+" Alat"),el("small","","Gambar, video, PDF, sekolah, guru, animasi, dan lainnya."),el("span","v674-tool-category","ALAT ARYANZZ"));
grid.prepend(entry);
let region;
entry.addEventListener("click",()=>{
 if(!region)region=build();
 region.hidden=!region.hidden;
 entry.setAttribute("aria-expanded",String(!region.hidden));
 if(!region.hidden)region.querySelector("input").focus();
});
function build(){
 const box=el("section","ary-catalog-panel");
 box.id="aryToolCatalog";box.hidden=true;
 box.setAttribute("aria-labelledby","aryToolCatalogTitle");
 const heading=el("h3","","Katalog Alat");heading.id="aryToolCatalogTitle";
 const note=el("p","muted ary-directory-catalog-note","Gunakan alat yang siap langsung di Aryanzz. Alat yang belum tersedia tidak membuka situs lain.");
 const search=el("input","field");search.type="search";search.placeholder="Cari alat…";search.setAttribute("aria-label","Cari di katalog alat");
 const category=el("select","field");category.setAttribute("aria-label","Kategori katalog");
 ["Semua",...sections.map(([name])=>name)].forEach((name,i)=>{const option=el("option","",name);option.value=i?name:"";category.append(option);});
 const controls=el("div","ary-catalog-controls");
 const searchField=el("div","ary-catalog-search-field"), clearSearch=el("button","ary-catalog-search-clear","×");
 clearSearch.type="button";clearSearch.hidden=true;
 clearSearch.setAttribute("aria-label","Bersihkan pencarian");
 clearSearch.addEventListener("click",()=>{search.value="";draw();search.focus();});
 searchField.append(search,clearSearch);controls.append(searchField,category);
 const readyOnly=el("input");readyOnly.type="checkbox";readyOnly.checked=true;
 const mode=el("label","ary-catalog-ready","Hanya yang siap");
 mode.prepend(readyOnly);
 const count=el("p","ary-tools-results-meta");count.setAttribute("role","status");
 const stats=el("div","ary-directory-status");stats.append(count,mode);
 const results=el("div","ary-catalog-results");
 const work=el("div","ary-catalog-work");work.hidden=true;work.id="aryDirectoryWork";
 let activeOutput=null, mountedToolCleanup=null, generation=0;
 let activeSlug="", paintedCards=new Map();
 function selectTool(slug){
  activeSlug=slug;
  // Prefer the live DOM so duplicate slugs and rerendered cards are all reset.
  // Small DOM fixtures fall back to the current card map.
  if(typeof results.querySelectorAll==="function"){
   for(const card of results.querySelectorAll(".ary-catalog-card")){
    const active=!!slug&&card.dataset.catalogSlug===slug;
    card.dataset.catalogSelected=String(active);
    const button=card.querySelector("button[aria-controls]");
    if(button)button.setAttribute("aria-expanded",String(active));
   }
   return;
  }
  for(const [id,{card,button}] of paintedCards){
   const active=!!slug&&id===slug;
   card.dataset.catalogSelected=String(active);
   button.setAttribute("aria-expanded",String(active));
  }
 }
 const clearOutput=()=>{if(activeOutput){URL.revokeObjectURL(activeOutput);activeOutput=null;}};
 function hideWork(){
  generation++;clearOutput();if(mountedToolCleanup){mountedToolCleanup();mountedToolCleanup=null;}
  work.hidden=true;work.replaceChildren();selectTool("");
 }
 function openNativeFile(item,pdf){
  if(!pdf?.supports(item.slug))return;
  hideWork();
  const back=el("button","tag","Tutup alat");back.type="button";
  back.addEventListener("click",()=>{hideWork();search.focus();});
  mountedToolCleanup=pdf.mount(work,item.slug);
  work.append(back);work.hidden=false;
  work.querySelector('input[type=file]')?.focus();
 }
 function openRoute(item){
  const tool=window.ARYRouteMotion;if(!tool?.supports(item.slug))return;
  hideWork();
  const back=el("button","tag","Tutup alat");back.type="button";
  back.addEventListener("click",()=>{hideWork();search.focus();});
  mountedToolCleanup=tool.mount(work);
  work.append(back);work.hidden=false;
  work.querySelector("select")?.focus();
 }
 function openImage(item,tool){
  hideWork();
  const own=generation;
  const form=el("form");
  const title=el("h4","",item.title),fileLabel=el("label","","Pilih gambar");
  const file=el("input","field");file.type="file";file.accept="image/jpeg,image/png,image/webp,image/gif";
  fileLabel.append(file);form.append(fileLabel);
  const fields=tool.fields.map(([label,option,kind])=>{
   const wrap=el("label","",label),input=el(Array.isArray(option)?"select":kind==="textarea"?"textarea":"input","field");
   input.setAttribute("aria-label",label);
   if(Array.isArray(option)){for(const val of option){const o=el("option","",val);o.value=val;input.append(o);}}
   else if(kind==="textarea"){input.rows=3;input.maxLength=14000000;}
   else{input.type=kind||"number";input.value=option;if(input.type==="text")input.maxLength=80;}
   wrap.append(input);form.append(wrap);return input;
  });
  const run=el("button","tag","Proses gambar");run.type="submit";
  const out=el("p");out.setAttribute("role","status");
  const download=el("a","tag","Unduh hasil");download.hidden=true;
  const back=el("button","tag","Tutup alat");back.type="button";
  back.addEventListener("click",()=>{hideWork();search.focus();});
  form.addEventListener("submit",async event=>{
   event.preventDefault();if(run.disabled)return;
   run.disabled=true;clearOutput();download.hidden=true;out.textContent="Memproses di perangkat…";
   try{
    const result=await renderImageTool(item.slug,file.files[0],fields.map(input=>input.value));
    if(own!==generation)return;
    activeOutput=URL.createObjectURL(result.blob);download.href=activeOutput;download.download=result.name;
    download.hidden=false;out.textContent="Hasil siap · "+(result.blob.size/1024).toFixed(1)+" KB";
   }catch(error){if(own===generation)out.textContent=error instanceof Error?error.message:"Gambar tidak bisa diproses.";}
   finally{run.disabled=false;}
  });
  form.append(run,download,out,back);work.replaceChildren(title,form);work.hidden=false;file.focus();
 }
 function openScoreboard(item){
  hideWork();
  const teams=[], history=[];
  const title=el("h4","",item.title);
  const note=el("p","muted","Untuk 2–8 tim. Skor minimal 0. Nama dan skor hilang saat alat ditutup atau halaman dimuat ulang.");
  const controls=el("div","ary-score-controls"), rows=el("div","ary-score-teams");
  const stepLabel=el("label","","Poin per ketukan");
  const step=el("select","field");
  step.setAttribute("aria-label","Poin per ketukan");
  for(const n of [1,2,5,10]){
   const choice=el("option","",String(n));choice.value=String(n);step.append(choice);
  }
  step.value="1";stepLabel.append(step);
  const status=el("p","muted");status.setAttribute("role","status");status.setAttribute("aria-atomic","true");
  const button=(label,onClick)=>{
   const result=el("button","tag",label);result.type="button";result.addEventListener("click",onClick);return result;
  };
  const add=button("Tambah tim",()=>{if(teams.length<8){const team=addTeam();paint();status.textContent=teamName(team)+" ditambahkan.";team.input.focus();}});
  const undo=button("Urungkan skor",()=>{
   const prior=history.pop();if(!prior)return;
   prior.forEach((score,i)=>{teams[i].score=score;});
   paint();status.textContent="Perubahan skor terakhir diurungkan.";
  });
  const reset=button("Nolkan skor",()=>{
   if(!teams.some(team=>team.score))return;
   remember();teams.forEach(team=>{team.score=0;});paint();status.textContent="Semua skor kembali ke nol.";
  });
  const close=button("Tutup alat",()=>{hideWork();search.focus();});
  function remember(){
   history.push(teams.map(team=>team.score));if(history.length>100)history.shift();
  }
  function teamName(team){return team.input.value.trim().slice(0,40)||team.fallback;}
  function points(){const n=Number(step.value);return [1,2,5,10].includes(n)?n:1;}
  function paint(){
   const n=points();
   teams.forEach(({number,score,input,value,plus,minus,fallback})=>{
    const name=teamName({input,fallback});
    value.textContent=String(score);
    value.setAttribute("aria-label","Skor tim "+number+", "+name+": "+score);
    plus.textContent="+"+n;plus.setAttribute("aria-label","Tambah "+n+" poin untuk tim "+number+", "+name);
    minus.textContent="−"+n;minus.setAttribute("aria-label","Kurangi hingga "+n+" poin untuk tim "+number+", "+name);
    plus.disabled=score>=99999;minus.disabled=score===0;
   });
   add.disabled=teams.length>=8;undo.disabled=!history.length;reset.disabled=!teams.some(team=>team.score);
  }
  function addTeam(){
   const number=teams.length+1, fallback="Tim "+number;
   const card=el("fieldset","ary-score-team");
   const heading=el("legend","",fallback);
   const nameLabel=el("label","","Nama tim");
   const input=el("input","field");input.type="text";input.maxLength=40;input.value=fallback;
   input.setAttribute("aria-label","Nama tim "+number);
   input.addEventListener("input",paint);nameLabel.append(input);
   const value=el("strong","ary-score-value","0");
   const team={number,fallback,input,value,score:0};
   const adjust=direction=>{
    const score=Math.max(0,Math.min(99999,team.score+direction*points()));if(score===team.score)return;
    remember();team.score=score;paint();status.textContent=teamName(team)+": "+score+" poin.";
   };
   const actions=el("div","ary-score-controls");
   team.minus=button("−1",()=>adjust(-1));team.plus=button("+1",()=>adjust(1));
   actions.append(team.minus,team.plus);
   card.append(heading,nameLabel,value,actions);rows.append(card);teams.push(team);return team;
  }
  addTeam();addTeam();step.addEventListener("change",paint);
  controls.append(stepLabel,add,undo,reset);
  work.replaceChildren(title,note,controls,rows,status,close);work.hidden=false;paint();teams[0].input.focus();
 }
 function isReady(item){return !!((item.slug==="cover-makalah"&&window.ARYNativePDF?.createSchoolCover)||(item.slug==="papan-skor"||item.slug==="rubrik")||localTools[item.slug]||imageTools[item.slug]||window.ARYNativePDF?.supports(item.slug)||window.ARYNativePassPhoto?.supports(item.slug)||window.ARYRouteMotion?.supports(item.slug)||native[item.slug]);}
 function openSchoolCover(item){
  hideWork();
  const job=generation,form=el("form"),line=el("p");line.setAttribute("role","status");
  const entries=[["title","Judul makalah",160,true],["subject","Mata pelajaran",75,false],["author","Nama penyusun",95,true],["group","Kelas",45,false],["school","Nama sekolah",115,true],["year","Tahun ajaran",24,true]];
  const fields=entries.map(([key,label,max,required])=>{
   const wrap=el("label","",label),input=el("input","field");
   input.type="text";input.maxLength=max;input.required=required;
   wrap.append(input);form.append(wrap);return [key,input];
  });
  const stamp=el("label","","Logo sekolah (opsional)"),logo=el("input","field");
  logo.type="file";logo.accept="image/png,image/jpeg";stamp.append(logo);
  const make=el("button","tag","Buat sampul A4");make.type="submit";
  const save=el("a","tag","Unduh sampul PDF");save.hidden=true;
  const back=el("button","tag","Tutup alat");back.type="button";
  back.addEventListener("click",()=>{hideWork();search.focus();});
  let revision=0;
  const reset=()=>{revision++;clearOutput();save.removeAttribute("href");save.hidden=true;line.textContent="";};
  form.addEventListener("input",reset);logo.addEventListener("change",reset);
  form.addEventListener("submit",async event=>{
   event.preventDefault();reset();const active=revision;
   make.disabled=true;line.textContent="Membuat PDF di perangkat…";
   try{
    const bytes=await window.ARYNativePDF.createSchoolCover(Object.fromEntries(fields.map(([key,input])=>[key,input.value])),logo.files[0]);
    if(job!==generation||active!==revision)return;
    activeOutput=URL.createObjectURL(new Blob([bytes],{type:"application/pdf"}));
    save.href=activeOutput;save.download="aryanzz-sampul-makalah.pdf";save.hidden=false;
    line.textContent="Sampul A4 (1 halaman) siap diunduh.";
   }catch(error){if(job===generation&&active===revision)line.textContent=error.message||"Sampul belum bisa dibuat.";}
   finally{make.disabled=false;}
  });
  form.append(stamp,make,save,line,back);
  work.replaceChildren(el("h4","",item.title),el("p","muted","Buat halaman judul makalah ukuran A4. Data dan logo tidak diunggah."),form);
  work.hidden=false;fields[0][1].focus();
 }
 function openRubric(item){
  hideWork();
  const heading=el("h4","",item.title),help=el("p","muted","Tetapkan bobot hingga total 100%. Semua data tetap di perangkat.");
  const form=el("form","ary-rubric-form"),rows=el("div","ary-rubric-rows");
  const add=el("button","tag","Tambah kriteria");add.type="button";
  const run=el("button","tag","Buat tabel rubrik");run.type="submit";
  const download=el("a","tag","Unduh rubrik CSV");download.hidden=true;
  const status=el("p");status.setAttribute("role","status");
  const preview=el("div","ary-rubric-preview");
  const back=el("button","tag","Tutup alat");back.type="button";
  const state=[];
  const reset=()=>{clearOutput();download.hidden=true;download.removeAttribute("href");status.textContent="";preview.replaceChildren();};
  function numberRows(){
   state.forEach((row,i)=>{
    row.legend.textContent="Kriteria "+(i+1);
    row.remove.hidden=state.length===1;
    row.remove.setAttribute("aria-label","Hapus kriteria "+(i+1));
   });
   add.disabled=state.length>=8;
  }
  function addRow(focus=true){
   if(state.length>=8)return;
   const group=el("fieldset","ary-rubric-row"),legend=el("legend");
   group.append(legend);
   const fields=["Nama kriteria","Bobot (%)",...rubricLevels].map((name,i)=>{
    const label=el("label","",name),field=el(i<2?"input":"textarea","field");
    field.maxLength=i===0?90:i===1?6:240;
    if(i===1)field.inputMode="decimal";
    if(i>=2)field.rows=2;
    label.append(field);group.append(label);return field;
   });
   const remove=el("button","tag","Hapus");remove.type="button";group.append(remove);
   const entry={group,legend,fields,remove};state.push(entry);rows.append(group);
   remove.addEventListener("click",()=>{if(state.length<2)return;state.splice(state.indexOf(entry),1);group.remove();numberRows();reset();add.focus();});
   numberRows();reset();if(focus)fields[0].focus();
  }
  add.addEventListener("click",()=>addRow());
  rows.addEventListener("input",reset);
  back.addEventListener("click",()=>{hideWork();search.focus();});
  form.addEventListener("submit",event=>{
   event.preventDefault();reset();
   try{
    const results=makeRubric(state.map(row=>row.fields.map(field=>field.value)));
    const table=el("table"),head=el("thead"),header=el("tr"),tbody=el("tbody");
    table.setAttribute("aria-label","Pratinjau rubrik");
    for(const label of ["Kriteria","Bobot (%)",...rubricLevels]){
     const cell=el("th","",label);cell.scope="col";header.append(cell);
    }
    head.append(header);table.append(head,tbody);
    for(const values of results){const tr=el("tr");values.forEach(value=>tr.append(el("td","",value)));tbody.append(tr);}
    preview.append(table);
    activeOutput=URL.createObjectURL(new Blob([rubricCsv(results)],{type:"text/csv;charset=utf-8"}));
    download.href=activeOutput;download.download="aryanzz-rubrik.csv";download.hidden=false;
    status.textContent=results.length+" kriteria · total bobot 100%.";
   }catch(error){status.textContent=error instanceof Error?error.message:"Rubrik tidak dapat dibuat.";}
  });
  form.append(rows,add,run,download,status,preview,back);
  work.replaceChildren(heading,help,form);work.hidden=false;addRow(false);state[0].fields[0].focus();
 }
 function openLocal(item,tool){
  hideWork();
  const form=el("form");
  const title=el("h4","",item.title);
  const fields=tool.fields.map(([label,options,kind])=>{
   const wrap=el("label","",label);
   const input=el(options?"select":kind==="textarea"?"textarea":"input","field");
   input.setAttribute("aria-label",label);
   if(options){for(const value of options){const option=el("option","",value);option.value=value;input.append(option);}}
   else if(kind==="textarea"){input.rows=4;input.maxLength=30000;}
   else{input.type="number";input.step="any";input.required=true;}
   wrap.append(input);form.append(wrap);return input;
  });
  const run=el("button","tag","Jalankan alat");run.type="submit";
  const out=el("p");out.setAttribute("role","status");
  const back=el("button","tag","Tutup alat");back.type="button";
  const closeWork=()=>{hideWork();search.focus();};
  back.addEventListener("click",closeWork);
  form.addEventListener("submit",event=>{
   event.preventDefault();
   try{out.textContent=tool.run(fields.map(field=>field.value));}
   catch(error){out.textContent=error instanceof Error?error.message:"Masukan tidak dapat dihitung.";}
  });
  form.append(run,out,back);work.replaceChildren(title,...(tool.note?[el("p","muted",tool.note)]:[]),form);work.hidden=false;fields[0].focus();
 }
 const close=el("button","tag ary-directory-close","Tutup katalog");close.type="button";
 close.addEventListener("click",()=>{hideWork();box.hidden=true;entry.setAttribute("aria-expanded","false");entry.focus();});
 box.append(heading,note,controls,stats,work,results,close);
 grid.after(box);
 const normalize=value=>value.normalize("NFKD").replace(/\p{M}/gu,"").toLocaleLowerCase("id-ID").replace(/[^\p{L}\p{N}]+/gu," ").trim();
 function draw(){
  clearSearch.hidden=!search.value;
  const terms=normalize(search.value).split(" ").filter(Boolean);
  const selected=category.value;
  const matches=groupItems.filter(item=>(!readyOnly.checked||isReady(item))&&(!selected||item.group===selected)&&terms.every(term=>normalize(item.title+" "+item.slug+" "+item.group).includes(term)));
  const list=el("ul","ary-catalog-list");
  paintedCards=new Map();
  for(const item of matches){
    const li=el("li","ary-catalog-card");
    li.dataset.catalogGroup=item.group;
    li.dataset.catalogSlug=item.slug;
    if(item.extra)li.dataset.catalogExtra="true";
    const ready=isReady(item), detail=ready?cardDetails[item.slug]:null;
    if(ready)li.dataset.catalogReady="true";
    if(detail)li.dataset.catalogPills=detail[0];
    const title=el("strong","",item.title);
    const actions=el("div","ary-catalog-actions");
    const wireAction=(button,open,inlineTool=false)=>{
     button.className+=" ary-catalog-activate";
     if(inlineTool){
      paintedCards.set(item.slug,{card:li,button});
      button.setAttribute("aria-controls",work.id);
     }
     button.addEventListener("click",()=>{
      const activate=()=>{open();if(inlineTool&&!work.hidden)selectTool(item.slug);};
      // Effects may take over the activation long enough to show the pressed
      // cover before the tool's first field takes focus. The fallback is instant.
      if(typeof CustomEvent==="undefined"||typeof li.dispatchEvent!=="function"||
        li.dispatchEvent(new CustomEvent("ary:tool-cover-activate",{bubbles:true,cancelable:true,detail:{activate}})))activate();
     });
     actions.append(button);
    };
    const inline=(button,open)=>wireAction(button,open,true);
    const local=localTools[item.slug];
    if(local){
     const button=el("button","tag");
     button.type="button";
     button.setAttribute("aria-label","Gunakan di Aryanzz: "+item.title);
     inline(button,()=>openLocal(item,local));
    }
    if(item.slug==="cover-makalah"&&window.ARYNativePDF?.createSchoolCover){
     const button=el("button","tag");button.type="button";
     button.setAttribute("aria-label","Buat sampul makalah di Aryanzz");
     inline(button,()=>openSchoolCover(item));
    }
    if(item.slug==="rubrik"){
     const button=el("button","tag");button.type="button";
     button.setAttribute("aria-label","Gunakan di Aryanzz: "+item.title);
     inline(button,()=>openRubric(item));
    }
    if(item.slug==="papan-skor"){
     const button=el("button","tag");
     button.type="button";
     button.setAttribute("aria-label","Gunakan di Aryanzz: "+item.title);
     inline(button,()=>openScoreboard(item));
    }
    const image=imageTools[item.slug];
    if(!actions.children.length&&image){
     const button=el("button","tag");
     button.type="button";
     button.setAttribute("aria-label","Proses di Aryanzz: "+item.title);
     inline(button,()=>openImage(item,image));
    }
    if(!actions.children.length&&window.ARYNativePassPhoto?.supports(item.slug)){
     const button=el("button","tag");
     button.type="button";
     button.setAttribute("aria-label","Buka alat: "+item.title);
     inline(button,()=>openNativeFile(item,window.ARYNativePassPhoto));
    }
    if(!actions.children.length&&window.ARYNativePDF?.supports(item.slug)){
     const button=el("button","tag");
     button.type="button";
     button.setAttribute("aria-label","Proses PDF di Aryanzz: "+item.title);
     inline(button,()=>openNativeFile(item,window.ARYNativePDF));
    }
    if(!actions.children.length&&window.ARYRouteMotion?.supports(item.slug)){
     const button=el("button","tag");
     button.type="button";
     button.setAttribute("aria-label","Buka animasi rute: "+item.title);
     inline(button,()=>openRoute(item));
    }
    const selector=native[item.slug];
    const original=selector?grid.querySelector(selector):null;
    if(!actions.children.length&&original){
     const button=el("button","tag");
     button.type="button";
     button.setAttribute("aria-label","Buka padanan Aryanzz: "+item.title);
     wireAction(button,()=>{
      original.click();
      const id=toolboxItems[item.slug];
      if(id)document.querySelector('#toolbox100 [data-tool-id="'+id+'"]')?.click();
     });
    }
    if(!ready)actions.append(el("span","ary-catalog-pending","Belum tersedia"));
    li.append(title);if(detail)li.append(el("small","ary-catalog-blurb",detail[1]));
    li.append(actions);list.append(li);
  }
  results.replaceChildren(list);
  selectTool(activeSlug);
  const ready=baselineItems.filter(isReady).length, extras=extraItems.filter(isReady).length;
  const summary=ready+" dari "+baselineItems.length+" alat siap"+(extras?" · "+extras+" tambahan":"");
  count.textContent=matches.length?(readyOnly.checked&&matches.length===ready+extras?summary:matches.length+" hasil · "+summary):"Tidak ada alat yang cocok.";
 }
 search.addEventListener("input",draw);search.addEventListener("search",draw);category.addEventListener("change",draw);readyOnly.addEventListener("change",draw);
 draw();return box;
}

/* The menu opens the ready catalog directly; legacy workspace controls are
   kept intact for routed assistants, account tools and shortcuts. */
const directoryHeading=root.querySelector(".v674-tools-head");
if(directoryHeading){
 region=build();
 const switcher=el("div","ary-directory-switcher");
 switcher.setAttribute("role","group");
 switcher.setAttribute("aria-label","Tampilan Pusat Alat");
 const catalogButton=el("button","","Katalog");
 const studioButton=el("button","","Ruang kerja");
 const effectsButton=el("button","","Efek");
 for(const button of [catalogButton,studioButton,effectsButton]) button.type="button";
 catalogButton.setAttribute("aria-controls","aryToolCatalog");
 studioButton.setAttribute("aria-controls","aryToolCatalog");
 effectsButton.setAttribute("aria-controls","aryaEffectsControl");
 effectsButton.setAttribute("aria-expanded","false");
 switcher.append(catalogButton,studioButton,effectsButton);
 directoryHeading.after(switcher);
 function setDirectory(next){
  const showingCatalog=next==="catalog";
  root.dataset.aryaDirectory=showingCatalog?"catalog":"workspace";
  region.hidden=false;
  const readyOnly=region.querySelector(".ary-catalog-ready input");
  if(readyOnly&&readyOnly.checked!==showingCatalog){
   readyOnly.checked=showingCatalog;
   readyOnly.dispatchEvent(new Event("change",{bubbles:true}));
  }
  const heading=region.querySelector("#aryToolCatalogTitle");
  if(heading)heading.textContent=showingCatalog?"Katalog Alat":"Ruang Kerja";
  const note=region.querySelector(".ary-directory-catalog-note");
  if(note)note.textContent=showingCatalog
   ?"Gunakan alat yang siap langsung di Aryanzz. Alat yang belum tersedia tidak membuka situs lain."
   :"Semua 102 alat utama dan 7 alat tambahan tercantum di sini. Pilih alat yang siap; alat lain ditandai belum tersedia sampai fungsinya selesai.";
  catalogButton.setAttribute("aria-pressed",String(showingCatalog));
  studioButton.setAttribute("aria-pressed",String(!showingCatalog));
 }
 catalogButton.addEventListener("click",()=>setDirectory("catalog"));
 studioButton.addEventListener("click",()=>setDirectory("workspace"));
 effectsButton.addEventListener("click",()=>{
  const show=root.dataset.aryaDirectoryEffects!=="open";
  root.dataset.aryaDirectoryEffects=show?"open":"closed";
  const effectsPanel=root.querySelector("#aryaEffectsControl");
  if(show&&effectsPanel)switcher.after(effectsPanel);
  effectsButton.setAttribute("aria-expanded",String(show));
 });
 root.dataset.aryaDirectoryEffects="closed";
 setDirectory("catalog");
}
})();

/* Original vector covers for the Menu Alat. No borrowed artwork or requests. */
(()=>{
"use strict";
const root=document.getElementById("allTools"), grid=root?.querySelector("#toolGrid");
if(!grid)return;
grid.classList.add("ary-cover-grid");
const ns="http://www.w3.org/2000/svg";
const scenes={
 catalog:[
  ["rect",{x:48,y:22,width:104,height:72,rx:10,fill:"#283347",stroke:"currentColor","stroke-width":2}],
  ["rect",{x:59,y:32,width:35,height:20,rx:5,fill:"currentColor",opacity:".7"}],
  ["rect",{x:107,y:32,width:35,height:20,rx:5,fill:"#ffbd79"}],
  ["rect",{x:59,y:62,width:35,height:20,rx:5,fill:"#88d0c5"}],
  ["rect",{x:107,y:62,width:35,height:20,rx:5,fill:"currentColor",opacity:".55"}]
 ],
 avatar:[
  ["circle",{cx:100,cy:57,r:41,fill:"#462d56",stroke:"currentColor","stroke-width":2}],
  ["circle",{cx:100,cy:47,r:13,fill:"currentColor"}],
  ["path",{d:"M77 78a23 19 0 0 1 46 0",fill:"currentColor"}]
 ],
 kinetic:[
  ["rect",{x:37,y:25,width:126,height:67,rx:10,fill:"#422740"}],
  ["path",{d:"M59 47h78M59 61h63m-63 14h39",fill:"none",stroke:"currentColor","stroke-width":6,"stroke-linecap":"round"}],
  ["path",{d:"M146 41v16m-8-8h16M130 70l12 8 12-8",fill:"none",stroke:"#ffd081","stroke-width":3,"stroke-linecap":"round"}]
 ],

 compress:[
   ["rect",{x:72,y:34,width:56,height:44,rx:8,fill:"currentColor",opacity:".30"}],
   ["path",{d:"M39 33h22v20m100-20h-22v20M39 79h22V59m100 20h-22V59M43 37l18 16m96-16-18 16M43 75l18-16m96 16-18-16",fill:"none",stroke:"currentColor","stroke-width":4,"stroke-linecap":"round","stroke-linejoin":"round"}]
 ],
 size:[
   ["rect",{x:46,y:23,width:108,height:66,rx:9,fill:"none",stroke:"currentColor","stroke-dasharray":"5 4","stroke-width":3}],
   ["rect",{x:60,y:36,width:72,height:45,rx:6,fill:"currentColor",opacity:".28"}],
   ["path",{d:"m99 63 29-17m-8 1 8-1-3 8M95 69 70 83m6-8-6 8 9-1",fill:"none",stroke:"currentColor","stroke-width":3,"stroke-linecap":"round","stroke-linejoin":"round"}]
 ],
 resize:[
   ["rect",{x:70,y:34,width:62,height:45,rx:6,fill:"currentColor",opacity:".24"}],
   ["path",{d:"M73 49V35h15m43 14V35h-15M73 64v13h15m43-13v13h-15m-42-29L57 33m-2 10V31h12m62 18 18-17m-1 12V31h-11M75 64 57 79m-2-10v12h12m62-17 18 17m-1-12v13h-11",fill:"none",stroke:"currentColor","stroke-width":3,"stroke-linecap":"round","stroke-linejoin":"round"}]
 ],
 convert:[
   ["rect",{x:35,y:26,width:51,height:53,rx:6,fill:"currentColor",opacity:".2"}],
   ["rect",{x:114,y:32,width:51,height:53,rx:6,fill:"currentColor",opacity:".32"}],
   ["path",{d:"m44 69 12-15 9 8 10-11",fill:"none",stroke:"currentColor","stroke-width":3}],
   ["path",{d:"M79 42h32m-7-7 7 7-7 7m17 25H88m7 7-7-7 7-7",fill:"none",stroke:"currentColor","stroke-width":4,"stroke-linecap":"round","stroke-linejoin":"round"}]
 ],
 watermark:[
   ["rect",{x:42,y:26,width:116,height:60,rx:9,fill:"currentColor",opacity:".22"}],
   ["path",{d:"M48 79 88 51l25 18 14-11 24 21",fill:"none",stroke:"currentColor","stroke-width":3}],
   ["path",{d:"m74 65 54-19",stroke:"#ffcf9f","stroke-width":7,"stroke-linecap":"round"}],
   ["circle",{cx:126,cy:41,r:5,fill:"#ffcf9f"}]
 ],
 redact:[
   ["rect",{x:42,y:26,width:116,height:60,rx:9,fill:"currentColor",opacity:".21"}],
   ["path",{d:"M48 79 83 55l24 17 17-12 26 19",fill:"none",stroke:"currentColor","stroke-width":3}],
   ["rect",{x:83,y:39,width:39,height:34,rx:6,fill:"currentColor",opacity:".74"}],
   ["path",{d:"M91 47h23m-23 8h23m-23 8h23m-16-18v20m8-20v20",stroke:"#26394c","stroke-width":2}]
 ],
 photo:[
  ["rect",{x:39,y:25,width:122,height:68,rx:10,fill:"#16283d"}],
  ["path",{d:"M45 84 83 52l24 20 16-13 33 25z",fill:"currentColor",opacity:".68"}],
  ["circle",{cx:125,cy:46,r:8,fill:"#ffe3a0"}]
 ],
 video:[
  ["rect",{x:38,y:24,width:124,height:70,rx:12,fill:"#241d3c"}],
  ["circle",{cx:101,cy:54,r:24,fill:"currentColor",opacity:".22"}],
  ["path",{d:"m95 41 20 13-20 13z",fill:"currentColor"}],
  ["path",{d:"M50 84h92m-72 0h37",stroke:"currentColor","stroke-width":4,"stroke-linecap":"round"}]
 ],
 audio:[
  ["rect",{x:30,y:29,width:140,height:56,rx:12,fill:"#102939"}],
  ["path",{d:"M45 58h10l7-14 8 27 9-42 11 52 9-38 9 30 10-21 8 9h26",fill:"none",stroke:"currentColor","stroke-width":4,"stroke-linecap":"round","stroke-linejoin":"round"}]
 ],
 pdf:[
  ["path",{d:"M67 17h49l20 20v59H67z",fill:"#31304c",stroke:"currentColor","stroke-width":2}],
  ["path",{d:"M115 18v21h21M80 57h42M80 67h42M80 77h28",fill:"none",stroke:"currentColor","stroke-width":3,"stroke-linecap":"round"}]
 ],
 archive:[
  ["path",{d:"M45 42h110v52H45zM40 27h120v19H40z",fill:"#293733",stroke:"currentColor","stroke-width":3,"stroke-linejoin":"round"}],
  ["path",{d:"M88 59h24m-19 15h14",stroke:"currentColor","stroke-width":4,"stroke-linecap":"round"}]
 ],
 motion:[
  ["circle",{cx:100,cy:58,r:41,fill:"#23365a",stroke:"currentColor","stroke-width":2}],
  ["path",{d:"M59 58h82M70 36c13 11 47 11 60 0M70 80c13-11 47-11 60 0M100 18c-24 22-24 58 0 80 24-22 24-58 0-80z",fill:"none",stroke:"currentColor",opacity:".6","stroke-width":2}],
  ["path",{d:"M57 80q29-68 97-43",fill:"none",stroke:"#ffd081","stroke-width":3,"stroke-dasharray":"6 4","stroke-linecap":"round"}],
  ["circle",{cx:57,cy:80,r:5,fill:"#ffd081"}],["circle",{cx:154,cy:37,r:5,fill:"#ffd081"}]
 ],
 route:[
  ["circle",{cx:98,cy:55,r:39,fill:"#142c57",stroke:"currentColor","stroke-width":2}],
  ["path",{d:"M60 55h77m-66-23c14 11 37 11 53 0M71 77c14-11 37-11 53 0m-26-61c-21 24-21 54 0 78 21-24 21-54 0-78",fill:"none",stroke:"currentColor","stroke-width":2,opacity:".50"}],
  ["path",{d:"M54 68c20 15 31-9 48-7 17 2 18-20 46-21",fill:"none",stroke:"#ffd08c","stroke-width":4,"stroke-linecap":"round"}],
  ["circle",{cx:54,cy:68,r:5,fill:"#ffa460"}],["circle",{cx:148,cy:40,r:5,fill:"#ffd08c"}]
 ],
 transition:[
  ["rect",{x:45,y:31,width:65,height:48,rx:8,fill:"currentColor",opacity:".35"}],
  ["rect",{x:92,y:21,width:65,height:48,rx:8,fill:"none",stroke:"currentColor","stroke-width":2}],
  ["path",{d:"M71 64h60m-11-10 11 10-11 10",fill:"none",stroke:"#ffd08c","stroke-width":4,"stroke-linecap":"round","stroke-linejoin":"round"}]
 ],
 alpha:[
  ["rect",{x:53,y:24,width:94,height:63,rx:8,fill:"#283449",stroke:"currentColor","stroke-width":2}],
  ["path",{d:"M60 31h26v16H60zm26 16h26v16H86zm26 16h27v17h-27zm0-32h27v16h-27zM60 63h26v17H60z",fill:"currentColor",opacity:".26"}],
  ["circle",{cx:100,cy:56,r:22,fill:"#e2c8fe",opacity:".62"}]
 ],
 text:[
  ["rect",{x:43,y:27,width:114,height:66,rx:10,fill:"#302440"}],
  ["path",{d:"m66 74 16-35 16 35m-26-11h20m19-13h25m-25 12h25m-25 12h16",fill:"none",stroke:"currentColor","stroke-width":4,"stroke-linecap":"round","stroke-linejoin":"round"}]
 ],
 school:[
  ["path",{d:"M47 36q28-9 53 9 25-18 53-9v51q-27-8-53 7-26-15-53-7z",fill:"#223b35",stroke:"currentColor","stroke-width":3,"stroke-linejoin":"round"}],
  ["path",{d:"M100 45v48M58 48q18-3 31 5m-31 8q17-3 31 5m22-13q14-8 31-5m-31 18q14-8 31-5",fill:"none",stroke:"currentColor","stroke-width":3,"stroke-linecap":"round"}]
 ],
 calc:[
  ["rect",{x:74,y:19,width:52,height:82,rx:10,fill:"#273148",stroke:"currentColor","stroke-width":3}],
  ["rect",{x:84,y:28,width:32,height:13,rx:3,fill:"currentColor",opacity:".6"}],
  ["path",{d:"M85 55h6m8 0h5m8 0h4M85 68h6m8 0h5m8 0h4M85 81h6m8 0h5m8 0h4",stroke:"currentColor","stroke-width":4,"stroke-linecap":"round"}]
 ],
 code:[
  ["rect",{x:40,y:26,width:120,height:67,rx:11,fill:"#23303f"}],
  ["path",{d:"M78 47 64 59l14 13m44-25 14 12-14 13m-15-25-14 24",fill:"none",stroke:"currentColor","stroke-width":4,"stroke-linecap":"round","stroke-linejoin":"round"}]
 ],
 sparkle:[
  ["circle",{cx:100,cy:56,r:40,fill:"#3a254d"}],
  ["path",{d:"M100 20q5 29 34 36-29 7-34 36-6-29-34-36 28-7 34-36zm39 46q2 13 15 16-13 3-15 16-3-13-16-16 13-3 16-16z",fill:"currentColor"}]
 ],
};
const fromCategory={image:"photo",video:"video",media:"audio",file:"archive",guide:"school",creative:"sparkle",utility:"code",personal:"school",
 Gambar:"photo",Video:"video",PDF:"pdf",Sekolah:"school",Guru:"school",Serbaguna:"code",Motion:"motion",Ebook:"school",Khusus:"sparkle"};
function kindFor(title,category){
 const t=(title||"").toLowerCase();
 if(/katalog/.test(t))return "catalog";
 if(/avatar|profil|anggota/.test(t))return "avatar";
 if(/rute perjalanan/.test(t))return "route";
 if(/transisi/.test(t))return "transition";
 if(/animasi transparan/.test(t))return "alpha";
 if(/animasi teks/.test(t))return "kinetic";
 if(/rute|motion|animasi/.test(t))return "motion";
 if(/mp3|narasi|audio|musik|lagu/.test(t))return "audio";
 if(/pdf|ocr|tanda tangan/.test(t))return "pdf";
 if(/arsip|zip|rename|file|duplikat/.test(t))return "archive";
 if(/harga|ppn|kalkulator|diskon|konversi satuan|margin|terbilang|hitung/.test(t))return "calc";
 if(/ukuran gambar dalam kb/.test(t))return "size";
 if(/kompres gambar/.test(t))return "compress";
 if(/ubah ukuran/.test(t))return "resize";
 if(/konversi format gambar/.test(t))return "convert";
 if(/tanda air gambar/.test(t))return "watermark";
 if(/sensor|privacy blur/.test(t))return "redact";
 if(/foto|gambar|stiker|warna|svg/.test(t))return "photo";
 if(/\bkata\b|kapitalisasi|subtitle|teks|parafrase/.test(t))return "text";
 return fromCategory[category]||"code";
}

/* Original semantic artwork per ready catalog slug. The subject and detail are
   separate SVG groups so reduced-motion and animation can be applied safely. */
const artInk="currentColor", artWarm="#ffd18d", artPaper="#17273e", artAccent="#abdcd0";
const aPath=(d,stroke=artInk,w=3,fill="none")=>["path",{d,fill,stroke,"stroke-width":w,"stroke-linecap":"round","stroke-linejoin":"round"}];
const aRect=(x,y,width,height,fill=artPaper,stroke=artInk,rx=7)=>["rect",{x,y,width,height,rx,fill,stroke,"stroke-width":2}];
const aRound=(cx,cy,r,fill=artPaper,stroke=artInk)=>["circle",{cx,cy,r,fill,stroke,"stroke-width":2}];
// Turn former cover lettering into small nonverbal engraved marks. Titles
// stay in the card markup, not inside decorative artwork.
function aText(x,y,label,size=19,ink=artInk){
 const half=Math.max(3,size*.29),top=y-size*.62,mid=y-size*.30;
 if(label==="{"||label==="}"){
  const dir=label==="{"?-1:1;
  return aPath("M"+(x-half*dir)+" "+top+"q"+(half*dir)+" 0 "+(half*dir)+" "+(size*.19)+"t"+(half*dir)+" "+(size*.16)+"q"+(-half*dir)+" 0 "+(-half*dir)+" "+(size*.17)+"t"+(-half*dir)+" "+(size*.13),ink,2.3);
 }
 const w=Math.max(8,Math.min(27,size*(label.length>2?1.13:.83)));
 if(label.includes("%")||label.includes("≠"))return aPath("M"+(x-half)+" "+y+"l"+(2*half)+" "+(top-y)+"m"+(-half*1.7)+" 0h.2m"+(half*1.44)+" "+(y-top)+"h.2",ink,3);
 if(label==="***")return aPath("M"+(x-w/2)+" "+mid+"h.1m"+(w*.45)+" 0h.1m"+(w*.45)+" 0h.1",ink,4);
 if(/^\d+$/u.test(label))return aPath("M"+(x-w/2)+" "+mid+"h"+w+"m"+(-w)+" "+(size*.22)+"h"+w*.64,ink,2.6);
 return aPath("M"+(x-w/2)+" "+top+"h"+w+"m"+(-w)+" "+(size*.25)+"h"+(w*.78)+"m"+(-w*.78)+" "+(size*.25)+"h"+(w*.52),ink,2.3);
}
const aPage=(x=65,y=17,w=68,h=76)=>[
 aPath("M"+x+" "+y+"h"+(w-16)+"l16 16v"+(h-16)+"h-"+w+"z",artInk,2,artPaper),
 aPath("M"+(x+w-16)+" "+y+"v16h16",artInk,2)
];
const aPhoto=(x=42,y=24)=>[aRect(x,y,110,62),aPath("M"+(x+8)+" "+(y+52)+"l31-24 18 13 15-13 29 24",artInk,3),aRound(x+84,y+17,5,artWarm,artWarm)];
const aLines=(x,y,lengths,color=artInk)=>lengths.map((w,i)=>aPath("M"+x+" "+(y+10*i)+"h"+w,color,2));
const aRouteArc="M54 68c20 15 31-9 48-7 17 2 18-20 46-21";
const toolArt=Object.freeze({
 "cover-makalah":[[aRect(65,13,70,85,"#293f55"),aPath("M98 13h37v31z",artInk,2),aPath("M75 48h50m-44 31h38m-32 7h26",artInk,3)],[aRound(100,62,9,"#6c4e43",artWarm),aPath("m95 62 4 4 6-7",artWarm,2)]],
 "rubrik":[[aRect(43,22,114,63,"#3e324e"),aPath("M51 39h98m-98 15h98m-98 15h98M77 31v46m23-46v46m23-46v46",artInk,2),aRect(101,55,20,13,"#765034")],[aPath("m104 62 5 4 8-8",artWarm,3),aRound(143,80,12,"#5c4057",artWarm),aText(143,85,"%",10,artWarm)]],
 "pas-foto":[[aRect(64,13,72,86,"#193547"),aRect(77,24,46,60,"#405576"),aRound(100,44,10,artWarm),aPath("M83 73c1-18 33-18 34 0z",artAccent,2,artAccent)],[aPath("M78 34v-9h9m26 0h9v9m0 41v9h-9m-26 0h-9v-9",artWarm,2),aText(100,94,"3×4",9,artWarm)]],
 "rute-perjalanan":[[aRound(99,55,39,"#142c57"),aPath("M60 55h78m-67-23c14 11 37 11 53 0M71 77c14-11 37-11 53 0m-25-61c-21 24-21 54 0 78 21-24 21-54 0-78",artInk,2),aPath(aRouteArc,artWarm,4),aRound(148,40,4,artWarm,artWarm)],[aRound(54,68,5,"#ff955d",artWarm)],"route-marker"],
 "kompres-gambar":[[aPhoto(45,24)[0],aRect(76,37,47,35,"#2a6572")],[aPath("M49 37l23 12m-10 3 10-3-4-9m83-3-24 12m9 3-9-3 4-9M49 77l23-12m-10-3 10 3-4 9m83 3-24-12m9-3-9 3 4 9",artWarm)]],
 "kompres-kb":[[aRound(100,55,34),aPath("M74 66a28 28 0 0 1 52 0m-48-5 5 2m4-18 3 5m20-5-3 5m15 13-5 1",artInk,2),aText(100,82,"KB",13)],[aPath("M100 66l15-17",artWarm,4),aRound(100,66,3,artWarm,artWarm)]],
 "ubah-ukuran":[[aRect(72,34,58,45,"#3b3757"),aPath("M88 57h25m-12-10v20",artInk,2)],[aPath("M79 41 62 25m0 11V25h11m50 16 17-16m-11 0h11v11m-61 36L62 88m0-11v11h11m50-16 17 16m-11 0h11V77",artWarm)],"resize-arrow"],
 "konversi-gambar":[[aRect(39,31,44,49),aRect(117,31,44,49,"#534539"),aText(61,62,"JPG",12),aText(139,62,"PNG",12)],[aPath("M79 40h38m-8-7 8 7-8 7m13 24H84m8-7-8 7 8 7",artWarm)]],
 "watermark-gambar":[[...aPhoto()],[aPath("m63 70 67-23",artWarm,7),aPath("m78 57 18 5",artInk,2)]],
 "sensor-gambar":[[...aPhoto()],[...Array.from({length:9},(_,i)=>aRect(80+(i%3)*14,36+Math.floor(i/3)*14,12,12,["#314d64","#6599a5","#263a50"][i%3],"none",1))]],
 "video-ke-mp3":[[aRect(30,30,67,51),aPath("M52 41l25 15-25 15z",artInk,2,artInk),aRect(113,30,57,51)],[aPath("M121 57h6l4-12 7 22 6-19 4 9h13",artWarm),aText(141,78,"MP3",10,artWarm)]],
 "video-clipper":[[aRect(37,37,126,40),aPath("M47 44h106m-106 24h106m-93-16v8m20-8v8m20-8v8m20-8v8m20-8v8",artInk,2)],[aPath("M62 26H51v11m87-11h11v11M62 88H51V77m87 11h11V77M81 34v45m39-45v45",artWarm)]],
 "gabung-pdf":[[...aPage(45,28,53,58),...aPage(82,20,55,65)],[aRound(138,70,15,"#4b3d5a"),aPath("M130 70h16m-8-8v16",artWarm,3)],"pdf-page"],
 "pisah-pdf":[[...aPage(47,25,47,65),...aPage(108,25,47,65)],[aPath("M95 55H77m6-6-6 6 6 6m22-6h18m-6-6 6 6-6 6",artWarm)]],
 "jpg-ke-pdf":[[aRect(44,35,50,42),aPath("M49 70l13-12 8 8 14-15 6 19",artInk,2)],[...aPage(112,23,46,63),aText(135,63,"A4",13,artWarm),aPath("M92 68h18m-7-6 7 6-7 6",artWarm)],"pdf-page"],
 "hapus-halaman":[[...aPage(57,21),...aLines(70,49,[39,33,23])],[aRound(130,71,19,"#602f4c"),aPath("M119 71h22",artWarm,4)]],
 "ekstrak-halaman":[[...aPage(48,22,53,63),aPath("M65 53h22m-22 10h18",artInk,2)],[aRect(118,40,36,45,"#32496a",artWarm),aPath("M91 57h24m-7-7 7 7-7 7",artWarm)]],
 "susun-halaman":[[aRect(43,28,40,57),aRect(80,25,40,57),aText(62,65,"2",19)],[aRect(116,29,41,57,"#404d71"),aText(136,65,"1",19,artWarm),aPath("M77 92h49m-8-6 8 6-8 6",artWarm)],"pdf-page"],
 "putar-pdf":[[...aPage(77,22,46,64),aPath("M87 51h25m-25 10h25",artInk,2)],[aPath("M142 76c23-48-36-72-61-50m50 50 11 0 2-12",artWarm,4)]],
 "nomor-halaman":[[aRect(43,28,39,56),aRect(80,22,39,56),aRect(117,27,39,56)],[aText(62,75,"01",14,artWarm),aText(99,68,"02",14,artWarm),aText(136,75,"03",14,artWarm)]],
 "tanda-air":[[...aPage(60,17),...aLines(75,49,[35,34,22])],[aPath("m61 75 79-31",artWarm,7),aPath("m84 66 19-8",artInk,2)]],
 "tanda-tangan":[[...aPage(58,21),aPath("M68 78h46",artInk,2)],[aPath("M70 68q11-16 13-7t8 3 12 2 14-5m8-9 20-20 5 5-20 20-8 3z",artWarm,3)]],
 "potong-pdf":[[...aPage(70,17,59,76)],[aPath("M85 29v47h54m-47-55v64m-44-48h91m-91 46h91",artWarm,2),aRound(85,37,4,artWarm,artWarm),aRound(130,76,4,artWarm,artWarm)]],
 "formulir-pdf":[[...aPage(57,18,79,75),aRect(71,44,47,10,"#2c4862",artInk,3),aRect(71,60,12,12,"#2c4862",artInk,2)],[aPath("m73 65 4 4 8-10m5 9h30",artWarm,2)]],
 "pengacak-kelompok":[[...Array.from({length:3},(_,i)=>aRound(47,33+i*20,6,"#2b5862")),...Array.from({length:3},(_,i)=>aRound(151,33+i*20,6,"#364f77"))],[aPath("M55 33c28 0 28 40 53 40h34m-87-20c26 0 31 0 53-20h34M55 73c28 0 35-20 55-20h32",artWarm,2)]],
 "bandingkan-teks":[[aRect(39,24,55,66),aRect(106,24,55,66),...aLines(49,38,[31,27,32,19]),...aLines(115,38,[32,22,30,19])],[aPath("M46 60h39m30 0h40",artWarm,3),aText(102,92,"≠",17,artWarm)]],
 "rapikan-teks":[[...aLines(51,30,[72,88,62,82,52]),aPath("M49 27v58",artInk,2)],[aPath("M62 79h67m-10-7 10 7-10 7",artWarm)]],
 "lorem-ipsum":[[aRect(47,24,106,64),aText(75,62,"Aa",24),...aLines(91,38,[43,37,44,34])],[aPath("M59 76h77",artWarm)]],
 "rekap-nilai":[[aRect(49,22,106,67),aPath("M51 42h100m-100 19h100m-68-34v57m35-57v57",artInk,2)],[aPath("m88 54 4 4 7-8m23 26 4 4 7-8",artWarm),aText(65,78,"Σ",15,artWarm)]],
 "analisis-soal":[[aRect(48,21,102,70),...aLines(63,38,[42,37,47,33])],[aPath("m117 42 4 4 8-9m-12 25 4 4 8-9",artWarm),aRound(123,78,5,"none",artWarm)]],
 "rekap-kehadiran":[[aRect(54,25,88,59),aPath("M55 43h85m-66-22v11m45-11v11M62 57h72m-72 13h72m-57-24v33m17-33v33m17-33v33",artInk,2)],[aPath("m81 60 4 4 7-8m18 8 4 4 7-8",artWarm)]],
 "papan-skor":[[aRect(31,29,138,54),aPath("M100 30v51",artInk,2),aText(65,64,"12",25),aText(136,64,"09",25)],[aPath("M56 75h20m50 0h20",artWarm),aRound(100,29,4,artWarm,artWarm)]],
 "qr-code":[[aRect(65,20,70,70,"#223752"),...[[73,28],[109,28],[73,64]].map(([x,y])=>aRect(x,y,17,17,"none",artInk,2))],[...[[81,36],[117,36],[81,72],[111,60],[124,70],[107,79]].map(([x,y])=>aRect(x,y,5,5,artWarm,"none",0))]],
 "terbilang":[[aText(56,61,"32",25),aRect(102,32,58,45)],[aText(131,61,"Tiga",15,artWarm),aPath("M78 55h19m-6-5 6 5-6 5",artWarm)]],
 "penghitung-kata":[[aRect(48,25,104,63),...aLines(59,38,[32,47,37,31])],[aRound(128,65,18,"#4a465a"),aText(128,70,"123",13,artWarm)]],
 "ubah-huruf":[[aText(61,65,"a",38),aText(137,65,"A",41)],[aPath("M84 54h27m-7-7 7 7-7 7",artWarm)]],
 "kalkulator-kreator":[[aPath("M46 75 77 62l20 3 34-24 23-8",artInk,4),aPath("M46 30v49h110",artInk,2)],[aText(65,48,"RPM",12,artWarm),aText(126,80,"CPM",12)]],
 "kalkulator-diskon":[[aPath("M52 33h77l24 22-24 22H52z",artInk,2,"#493e4a"),aRound(136,55,4,artPaper,artInk)],[aText(90,65,"%",28,artWarm)]],
 "kalkulator-ppn":[[aPath("M67 22h65v65l-8-5-8 5-8-5-8 5-8-5-8 5-8-5-9 5z",artInk,2,artPaper),...aLines(78,61,[38,28])],[aText(99,52,"PPN",18,artWarm)]],
 "kalkulator-cicilan":[[aRect(42,33,115,53),aPath("M53 72h91",artInk,2)],[aPath("M62 71v-8m22 8V56m22 15V48m22 23V40",artWarm,5)]],
 "kalkulator-umur":[[aRound(95,55,32),aPath("M95 34v22l18 11",artInk,4)],[aRect(119,63,39,24,"#4b3d5a",artWarm),aText(139,80,"Thn",12,artWarm)]],
 "kalkulator-margin":[[aPath("M42 77V56h19v21m24 0V45h19v32m23 0V29h19v48",artInk,3),aPath("M38 77h116",artInk,2)],[aPath("M55 48l31-15 27-11m-8-2 8 2-3 7",artWarm,3)]],
 "pengambil-warna":[[aRound(74,45,18,"#6aaeaf","none"),aRound(106,45,18,"#8468a1","none"),aRound(90,70,18,"#df9773","none")],[aPath("m115 74 20-20 4 4-20 20-7 2z",artWarm,3)]],
 "crop-putar":[[aPath("M66 22v57h76M49 39h76v55m-42-69h26",artInk,4)],[aPath("M141 56a17 17 0 0 0-17-19m9 0-9 0 1 9",artWarm,3)]],
 "gambar-base64":[[aRect(40,30,54,53),aPath("M47 75l12-13 10 7 12-14 8 20",artInk,2),aRect(119,33,50,47)],[aText(145,62,"64",19,artWarm),aPath("M93 56h22m-6-6 6 6-6 6",artWarm)]],
 "favicon":[[aRect(39,29,121,55),aPath("M41 45h117",artInk,2),aRound(50,37,2,artInk,artInk),aRound(58,37,2,artInk,artInk)],[aRect(86,51,31,27,"#344d65",artWarm,4),aPath("m100 56 4 6 6 1-5 4 1 6-6-4-6 4 1-6-5-4 6-1z",artWarm,1,artWarm)]],
 "konverter-satuan":[[aRect(37,42,126,27,"#243f5a"),aPath("M49 44v12m11-12v7m11-7v12m11-12v7m11-7v12m11-12v7m11-7v12m11-12v7m11-7v12m11-12v7",artInk,2)],[aText(56,84,"cm",13),aText(141,84,"m",13),aPath("M77 79h42m-7-6 7 6-7 6",artWarm,2)]],
 "konverter-bilangan":[[aRect(31,32,66,49),aRect(108,32,61,49),aText(64,62,"1010",17),aText(138,62,"A/F",18)],[aPath("M96 48h13m-5-5 5 5-5 5m5 11H96m5-5-5 5 5 5",artWarm,2)]],
 "angka-romawi":[[aRect(40,31,51,52,"#483c61"),aRect(108,31,51,52,"#483c61"),aText(65,66,"IV",26),aText(134,65,"XII",23)],[aPath("M48 39h33m34 36h35",artWarm,2)]],
 "hitung-karakter":[[aText(63,62,"Aa",29),aPath("M36 70h55",artInk,2),aRect(107,34,52,42,"#31425e",artWarm)],[aText(133,61,"#12",15,artWarm),aPath("M78 63l13 13",artInk,2)]],
 "format-json":[[aText(46,67,"{",36),aText(154,67,"}",36)],[aPath("M69 35h20m-13 13h40m-40 12h54m-61 13h34",artWarm,3),aRect(104,31,20,6,artInk,"none",2)],"code-lines"],
 "base64-teks":[[aText(52,66,"T",34),aRect(102,33,58,46)],[aText(132,63,"64",24,artWarm),aPath("M75 55h24m-7-6 7 6-7 6",artWarm)]],
 "url-encoder":[[aPath("M70 40l8-8a14 14 0 0 1 20 20l-11 11m-6 8-8 8a14 14 0 0 1-20-20l11-11m4 16 17-17",artInk,4),aRect(106,34,54,47)],[aText(134,64,"%20",16,artWarm)]],
 "generator-slug":[[aText(76,47,"Judul",16),aPath("M49 55h60",artInk,2),aRect(67,61,79,24)],[aText(107,77,"judul-1",13,artWarm),aPath("M119 41l22 11m-3-7 3 7-9 1",artWarm,2)]],
 "csv-ke-json":[[aRect(30,32,63,50),aPath("M31 47h60m-60 17h60m-39-29v45m19-45v45",artInk,2),aText(132,64,"{ }",27)],[aPath("M92 56h18m-6-6 6 6-6 6",artWarm,2)]],
 "generator-password":[[aRect(60,47,80,35,"#32485d"),aPath("M80 46V37a20 20 0 0 1 40 0v9",artInk,4)],[aText(100,72,"***",22,artWarm)]],
});
/* Original stylized miniature scenes: each catalog entry has an operation
   prop, material and layered stage; no remote assets or continuous effects. */
const coverMaterials={
 photo:"paper",compress:"paper",size:"paper",resize:"paper",convert:"paper",watermark:"paper",redact:"paper",avatar:"paper",
 pdf:"paper",school:"paper",archive:"paper",text:"paper",kinetic:"paper",
 audio:"mesh",video:"screen",transition:"screen",alpha:"mesh",motion:"grid",route:"grid",
 calc:"plastic",code:"screen",catalog:"plastic",sparkle:"plastic"
};
const extraProps=Object.freeze({
 "hapus-background":"mask","upscale-image":"expand","ganti-background":"palette","hapus-objek":"eraser","gambar-ke-teks":"scan","trace-vektor":"nodes","svg-ke-xml":"braces","foto-produk":"box",
 "kompres-video":"compress","konversi-video":"exchange","subtitle-otomatis":"captions","hapus-bg-video":"mask","video-ke-gif":"frames",
 "kompres-pdf":"compress","pdf-ke-word":"lines","word-ke-pdf":"exchange","pdf-ke-jpg":"photo","excel-ke-pdf":"table","pdf-ke-excel":"table","ppt-ke-pdf":"slides","pdf-ke-ppt":"slides","perbaiki-pdf":"repair","ocr-pdf":"scan","pdf-ke-pdfa":"archive","pdf-ke-markdown":"braces","edit-pdf":"pen","bandingkan-pdf":"compare","kunci-pdf":"lock","buka-kunci-pdf":"unlock","samarkan-pdf":"redact","terjemahkan-pdf":"exchange","ringkas-pdf":"lines",
 "laporan-pkl":"folder","template-ppt":"slides","parafrase":"exchange","srt-vtt":"captions","thumbnail-youtube":"photo","unduh-tiktok":"download","cek-hak-cipta":"shield","voiceover":"mic","undangan-digital":"envelope",
 "animasi-teks":"captions","animasi":"nodes","transisi":"exchange","aset-transparan":"mask","ebook-flipbook":"book","cv":"profile","surat":"envelope","lamaran":"checklist","lowongan":"search","mockup":"box","studio":"stage","dieline":"unfold"
});
const props={
 mask:[aRect(0,0,25,24,"#293d5b",artWarm,4),aPath("M3 3h9v9H3zm10 10h9v8h-9z",artWarm,1.5,artWarm)],
 expand:[aPath("M3 11V3h8m9 0h8v8m0 9v8h-8M11 28H3v-8",artWarm,2.5)],
 palette:[aRound(8,9,6,"#e6a788","none"),aRound(20,9,6,"#8fc9c1","none"),aRound(14,20,6,"#bbabe7","none")],
 eraser:[aPath("M2 16 16 2l13 12-12 14H12z",artWarm,2,"#af789e"),aPath("m8 10 13 13",artInk,2)],
 scan:[aPath("M1 9V1h8m12 0h8v8m0 12v8h-8M9 29H1v-8M5 15h20",artWarm,2)],
 nodes:[aPath("M3 24Q4 0 26 5L22 24",artWarm,2),aRound(3,24,3,artWarm),aRound(26,5,3,artWarm),aRound(22,24,3,artWarm)],
 braces:[aPath("M9 1Q3 1 3 8v3l-3 4 3 4v3q0 7 6 7m12-28q6 0 6 7v3l3 4-3 4v3q0 7-6 7",artWarm,2)],
 box:[aPath("M15 1 29 8v15l-14 7L1 23V8zM1 8l14 8 14-8M15 16v14",artWarm,2,"#654b71")],
 compress:[aRect(9,9,12,12,"#4b617e",artWarm,3),aPath("M1 1l8 8m-8-2V1h6m22 28-8-8m8 2v6h-6",artWarm,2)],
 exchange:[aPath("M1 9h27l-7-7M28 21H1l7 7",artWarm,3)],
 captions:[aRect(0,5,30,20,"#3b4466",artWarm,4),aPath("M5 12h8m4 0h8M5 18h20",artWarm,2)],
 frames:[aRect(1,4,19,21,"#293c5d",artWarm,3),aRect(10,1,19,21,"#4b5676",artWarm,3),aPath("m16 7 8 5-8 5z",artWarm,1.5,artWarm)],
 lines:[aRect(3,1,23,28,"#384969",artWarm,3),aPath("M8 8h13M8 14h13m-13 6h9",artWarm,2)],
 photo:[aRect(1,3,28,24,"#3c5073",artWarm,3),aRound(22,10,3,artWarm),aPath("m3 23 9-10 7 7 4-4 5 7",artWarm,2)],
 table:[aRect(1,3,28,24,"#315b57",artWarm,3),aPath("M1 11h28M1 19h28M10 3v24M20 3v24",artWarm,1.5)],
 slides:[aRect(1,3,28,19,"#6b4864",artWarm,3),aPath("M15 22v6m-7 0h14M6 16l6-6 5 4 7-6",artWarm,2)],
 repair:[aPath("M20 2a8 8 0 0 0-8 12L2 24l4 4 11-11A8 8 0 0 0 29 9l-7 5-5-5z",artWarm,2,"#425d71")],
 archive:[aRect(2,5,26,22,"#4a5868",artWarm,3),aPath("M2 11h26M12 15h6",artWarm,2)],
 pen:[aPath("m3 21 19-19 6 6L9 27l-8 2zM19 5l6 6",artWarm,2,"#4b687e")],
 compare:[aRect(1,3,12,24,"#445777",artWarm,2),aRect(17,3,12,24,"#625879",artWarm,2),aPath("M5 10h4m-4 5h4m12 5h4",artWarm,2)],
 lock:[aRect(3,13,24,15,"#425670",artWarm,3),aPath("M8 13V8a7 7 0 0 1 14 0v5M15 18v5",artWarm,2.5)],
 unlock:[aRect(3,13,24,15,"#425670",artWarm,3),aPath("M8 13V8a7 7 0 0 1 14 0M15 18v5",artWarm,2.5)],
 redact:[aRect(3,1,24,28,"#425670",artWarm,3),aPath("M7 9h16M7 15h16",artWarm,4)],
 folder:[aPath("M1 6h12l3 4h13v17H1z",artWarm,2,"#66533c")],
 download:[aPath("M15 1v18m-8-8 8 8 8-8M2 20v8h26v-8",artWarm,3)],
 shield:[aPath("M15 1 27 6v12L15 29 3 18V6z",artWarm,2,"#3b6563"),aPath("m8 14 5 5 9-9",artWarm,2)],
 mic:[aRect(10,1,10,19,"#715770",artWarm,5),aPath("M5 13v4a10 10 0 0 0 20 0v-4M15 27v3",artWarm,2)],
 envelope:[aRect(1,5,28,22,"#62536f",artWarm,3),aPath("m2 7 13 11L28 7",artWarm,2)],
 book:[aPath("M1 4q7-3 14 3 7-6 14-3v22q-7-3-14 3-7-6-14-3zM15 7v22",artWarm,2,"#465775")],
 profile:[aRect(3,1,24,28,"#425670",artWarm,3),aRound(15,10,4,artWarm),aPath("M8 20q7-9 14 0M8 25h14",artWarm,2)],
 checklist:[aRect(3,1,24,28,"#425670",artWarm,3),aPath("m6 8 3 3 4-5m2 3h8M6 19l3 3 4-5m2 3h8",artWarm,2)],
 search:[aRound(12,12,9,"#43597a",artWarm),aPath("m19 19 9 9",artWarm,4)],
 stage:[aPath("M1 22 15 14l14 8-14 7zM15 1l8 5v11l-8 5-8-5V6z",artWarm,2,"#625879")],
 unfold:[aPath("M10 1h10v9h9v10h-9v9H10v-9H1V10h9zM10 10h10v10H10z",artWarm,2,"#485e78")]
};
const defaultProp={photo:"photo",compress:"compress",size:"compress",resize:"expand",convert:"exchange",watermark:"pen",redact:"redact",avatar:"profile",pdf:"lines",school:"book",archive:"folder",text:"lines",kinetic:"captions",audio:"mic",video:"frames",transition:"exchange",alpha:"mask",motion:"nodes",route:"nodes",calc:"table",code:"braces",catalog:"table",sparkle:"stage"};
let artSerial=0;
function buildStage(svg,cover,kind,slug,appendShapes){
 const id="aryCoverPaint"+(++artSerial);
 const make=(tag,attrs,parent)=>{const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);parent.append(e);return e;};
 const defs=make("defs",{},svg);
 const gradient=make("linearGradient",{id,x1:"0",y1:"0",x2:"0",y2:"1"},defs);
 make("stop",{offset:"0%","stop-color":"currentColor","stop-opacity":".55"},gradient);
 make("stop",{offset:"100%","stop-color":"#101726","stop-opacity":".95"},gradient);
 const stage=make("g",{"class":"ary-cover-stage","data-cover-layer":"stage"},svg);
 make("ellipse",{cx:100,cy:96,rx:74,ry:9,fill:"#050b18",opacity:".65"},stage);
 make("path",{d:"M22 83 100 65 178 83 178 91 100 108 22 91Z",fill:"#172239",stroke:"currentColor","stroke-opacity":".26","stroke-width":"1"},stage);
 make("path",{d:"M22 83 100 65 178 83 100 101Z",fill:"url(#"+id+")",stroke:"currentColor","stroke-opacity":".35"},stage);
 make("path",{d:"M30 84 100 69 170 84",fill:"none",stroke:"currentColor","stroke-opacity":".25"},stage);
 const prop=extraProps[slug]||defaultProp[kind]||"stage";
 cover.dataset.coverMaterial=coverMaterials[kind]||"plastic";
 cover.dataset.coverProp=prop;
 const support=make("g",{"class":"ary-cover-support","data-cover-layer":"support"},svg);
 const module=make("g",{transform:"translate(156 12) scale(.78)"},support);
 appendShapes(module,[aRect(-5,-5,40,40,"#202e46",artInk,8),...props[prop]]);
 appendShapes(support,[aPath("M16 22h12m-6-6v12",artAccent,1.5),aRound(30,69,3,artWarm,"none"),aPath("M171 72h12m-9-5h6",artAccent,1.6)]);
}
function decorate(tile,title,category,slug){
 if(tile.classList.contains("ary-cover-tile"))return;
 const kind=kindFor(title,category), cover=document.createElement("span");
 cover.className="ary-tool-cover";cover.dataset.coverKind=kind;
 const scene=Object.prototype.hasOwnProperty.call(toolArt,slug)?toolArt[slug]:null;
 cover.dataset.coverScene=slug||kind;
 cover.setAttribute("aria-hidden","true");
 const material=document.createElement("span");
 material.className="ary-cover-material";
 cover.append(material);
 const svg=document.createElementNS(ns,"svg");
 svg.setAttribute("viewBox","0 0 200 112");svg.setAttribute("focusable","false");
 const appendShapes=(parent,shapes)=>{
  for(const item of shapes){
   const [baseTag,baseAttrs,label]=item;
   const [tag,attrs]=baseTag==="text"
    ?aText(Number(baseAttrs.x)||100,Number(baseAttrs.y)||60,String(label||""),Number(baseAttrs["font-size"])||18,baseAttrs.fill||artInk)
    :item;
   const shape=document.createElementNS(ns,tag);
   for(const [key,value] of Object.entries(attrs))shape.setAttribute(key,value);
   if((tag==="rect"||tag==="circle")&&attrs.fill&&attrs.fill!=="none")shape.classList.add("ary-cover-solid");
   parent.append(shape);
  }
 };
 buildStage(svg,cover,kind,slug,appendShapes);
 if(scene){
  const subject=document.createElementNS(ns,"g"),detail=document.createElementNS(ns,"g");
  subject.setAttribute("class","ary-cover-subject");subject.setAttribute("data-cover-part","subject");
  detail.setAttribute("class","ary-cover-detail");detail.setAttribute("data-cover-part",scene[2]||"detail");
  appendShapes(subject,scene[0]);appendShapes(detail,scene[1]);svg.append(subject,detail);
 }else{
  const subject=document.createElementNS(ns,"g"),detail=document.createElementNS(ns,"g");
  subject.setAttribute("class","ary-cover-subject");subject.setAttribute("data-cover-part","subject");
  detail.setAttribute("class","ary-cover-detail");detail.setAttribute("data-cover-part","detail");
  const shapes=scenes[kind]||scenes.code;
  appendShapes(subject,shapes.slice(0,-1));appendShapes(detail,shapes.slice(-1));svg.append(subject,detail);
 }
 cover.append(svg);

 tile.classList.add("ary-cover-tile");
 tile.prepend(cover);
}
function refresh(){
 for(const tile of grid.querySelectorAll(".tool:not(.ary-cover-tile)")){
  const category=tile.dataset.category||"utility";
  decorate(tile,tile.querySelector("b")?.textContent,category);
 }
 for(const list of root.querySelectorAll(".ary-catalog-list")){
  const category=list.previousElementSibling?.textContent||"";
  for(const tile of list.querySelectorAll(".ary-catalog-card:not(.ary-cover-tile)")){
   const group=tile.dataset.catalogGroup||category;
   decorate(tile,tile.querySelector("strong")?.textContent,group,tile.dataset.catalogSlug);
  }
 }
}
const observer=new MutationObserver(refresh);
observer.observe(root,{subtree:true,childList:true});
refresh();
})();
