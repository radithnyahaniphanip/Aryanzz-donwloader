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
  ["qr-code","Buat atau baca kode QR"],["terbilang","Angka ke terbilang"],["penghitung-kata","Hitung kata dan waktu baca"],["ubah-huruf","Ubah kapitalisasi teks"],["srt-vtt","Konversi subtitle SRT dan VTT"],["thumbnail-youtube","Lihat thumbnail YouTube"],["unduh-tiktok","Unduh banyak video TikTok yang diizinkan"],["cek-hak-cipta","Cek hak cipta lagu"],["voiceover","Narasi suara dari teks"],["undangan-digital","Buat undangan digital"],["kalkulator-kreator","Perkiraan RPM dan CPM YouTube"],["kalkulator-diskon","Hitung diskon dan persen"],["kalkulator-ppn","Kalkulator PPN"],["kalkulator-cicilan","Hitung cicilan dan KPR"],["kalkulator-umur","Hitung umur dan ulang tahun"],["kalkulator-margin","Hitung margin dan laba"],["pengambil-warna","Ambil palet warna foto"],["crop-putar","Potong, putar, dan balik foto"],["gambar-base64","Konversi gambar dan Base64"],["favicon","Buat ikon situs (favicon)"],["konverter-satuan","Konversi satuan"],["konverter-bilangan","Konversi biner, oktal, desimal, dan hex"],["angka-romawi","Konversi angka Romawi"]]],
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
function convertSubtitle(raw,mode){
 const toVtt=mode==="SRT ke VTT";
 if(!toVtt&&mode!=="VTT ke SRT")throw Error("Pilih arah konversi.");
 let text=String(raw).replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").trim();
 if(!text||text.length>30000)throw Error("Masukkan subtitle hingga 30.000 karakter.");
 if(!toVtt){
  if(!/^WEBVTT(?:[ \t][^\n]*)?\n\n/.test(text))throw Error("Header WEBVTT tidak valid atau memiliki metadata yang belum didukung.");
  text=text.replace(/^WEBVTT(?:[ \t][^\n]*)?\n\n/,"");
 }
 const parseTime=(value)=>{
  const pattern=toVtt?/^(\d{2,}):([0-5]\d):([0-5]\d),(\d{3})$/:/^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)\.(\d{3})$/;
  const m=pattern.exec(value);
  if(!m)throw Error("Format waktu subtitle tidak valid: "+value);
  const ms=((Number(m[1]||0)*60+Number(m[2]))*60+Number(m[3]))*1000+Number(m[4]);
  if(!Number.isSafeInteger(ms))throw Error("Waktu subtitle terlalu besar.");
  return ms;
 };
 const stamp=(ms)=>{
  const h=Math.floor(ms/3600000),m=Math.floor(ms/60000)%60,s=Math.floor(ms/1000)%60;
  return [h,m,s].map(v=>String(v).padStart(2,"0")).join(":")+(toVtt?".":",")+String(ms%1000).padStart(3,"0");
 };
 const blocks=text.split(/\n[ \t]*\n+/);
 if(!blocks.length||blocks.length>3000)throw Error("Jumlah cue subtitle tidak didukung.");
 const output=blocks.map((block,index)=>{
  const lines=block.split("\n");
  if(!toVtt&&/^(NOTE(?:[ \t]|$)|STYLE$|REGION$)/.test(lines[0]))throw Error("Metadata atau gaya WebVTT belum didukung; tidak dihapus diam-diam.");
  if(toVtt){
   if(!/^\d+$/.test(lines.shift()||""))throw Error("Nomor cue SRT tidak valid pada blok "+(index+1)+".");
  }else if(!lines[0].includes("-->")){
   if(!lines[0]||lines.length<3)throw Error("Cue WebVTT tidak valid pada blok "+(index+1)+".");
   lines.shift();
  }
  const timing=/^(\S+)[ \t]+-->[ \t]+(\S+)$/.exec(lines.shift()||"");
  if(!timing||!lines.length||lines.some(line=>!line.trim()))throw Error("Cue "+(index+1)+" tidak valid atau memiliki pengaturan posisi yang belum didukung.");
  const start=parseTime(timing[1]),end=parseTime(timing[2]);
  if(end<=start)throw Error("Waktu akhir harus setelah waktu awal pada cue "+(index+1)+".");
  if(lines.some(line=>/-->|<[^>]*>/.test(line)))throw Error("Cue "+(index+1)+" berisi markup atau penanda yang belum didukung.");
  return (toVtt?"":(index+1)+"\n")+stamp(start)+" --> "+stamp(end)+"\n"+lines.join("\n");
 });
 return (toVtt?"WEBVTT\n\n":"")+output.join("\n\n")+"\n";
}
const localTools=Object.freeze({
 "srt-vtt":{fields:[["Isi subtitle",null,"textarea"],["Arah",["SRT ke VTT","VTT ke SRT"]]],note:"Konversi subtitle teks biasa di perangkat, tanpa unggahan. Waktu dan baris teks dipertahankan; ID cue VTT dinomori ulang untuk SRT. Markup, metadata dan posisi khusus ditolak agar tidak hilang diam-diam. Maksimal 30.000 karakter.",subtitle:true,run:([raw,mode])=>convertSubtitle(raw,mode)},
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
 const clearSearch=el("button","tag ary-catalog-search-clear","Bersihkan pencarian");clearSearch.type="button";clearSearch.hidden=true;
 const searchWrap=el("div","ary-catalog-search-wrap");searchWrap.append(search,clearSearch);
 const category=el("select","field");category.setAttribute("aria-label","Kategori katalog");
 ["Semua",...sections.map(([name])=>name)].forEach((name,i)=>{const option=el("option","",name);option.value=i?name:"";category.append(option);});
 const controls=el("div","ary-catalog-controls");controls.append(searchWrap,category);
 clearSearch.addEventListener("click",()=>{search.value="";draw();search.focus();});
 const readyOnly=el("input");readyOnly.type="checkbox";readyOnly.checked=true;
 const mode=el("label","ary-catalog-ready","Hanya yang siap");
 mode.prepend(readyOnly);
 const count=el("p","ary-tools-results-meta");count.setAttribute("role","status");
 const stats=el("div","ary-directory-status");stats.append(count,mode);
 const results=el("div","ary-catalog-results");
 const work=el("div","ary-catalog-work");work.hidden=true;
 let activeOutput=null, mountedToolCleanup=null, generation=0;
 const clearOutput=()=>{if(activeOutput){URL.revokeObjectURL(activeOutput);activeOutput=null;}};
 function hideWork(){
  generation++;clearOutput();if(mountedToolCleanup){mountedToolCleanup();mountedToolCleanup=null;}
  work.hidden=true;work.replaceChildren();
 }
 function openPDF(item){
  const pdf=window.ARYNativePDF;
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
 function isReady(item){return !!(item.slug==="papan-skor"||localTools[item.slug]||imageTools[item.slug]||window.ARYNativePDF?.supports(item.slug)||window.ARYRouteMotion?.supports(item.slug)||native[item.slug]);}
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
  const download=tool.subtitle?el("a","tag","Unduh subtitle"):null;
  if(download){
   download.hidden=true;
   const fileLabel=el("label","","Pilih file subtitle (opsional)");
   const file=el("input","field");file.type="file";file.accept=".srt,.vtt,text/plain,text/vtt";
   fileLabel.append(file);form.prepend(fileLabel);
   const own=generation;
   let readToken=0;
   const invalidate=()=>{clearOutput();download.hidden=true;out.textContent="";};
   for(const field of fields)field.addEventListener("input",()=>{readToken++;run.disabled=false;invalidate();});
   file.addEventListener("change",async()=>{
    const token=++readToken;invalidate();
    const selected=file.files?.[0];if(!selected){run.disabled=false;return;}
    fields[0].value="";run.disabled=true;
    try{
     if(selected.size>120000)throw Error("File subtitle terlalu besar.");
     const raw=await selected.text();
     if(own!==generation||token!==readToken)return;
     if(raw.length>30000)throw Error("Masukkan subtitle hingga 30.000 karakter.");
     fields[0].value=raw;
     fields[1].value=raw.replace(/^\uFEFF/,"").startsWith("WEBVTT")?"VTT ke SRT":"SRT ke VTT";
    }catch(error){if(own===generation&&token===readToken)out.textContent=error.message;}
    finally{if(own===generation&&token===readToken)run.disabled=false;}
   });
  }
  form.addEventListener("submit",event=>{
   event.preventDefault();
   if(run.disabled)return;
   if(download){clearOutput();download.hidden=true;}
   try{
    const result=tool.run(fields.map(field=>field.value));
    out.textContent=result;
    if(download){
     const vtt=fields[1].value==="SRT ke VTT";
     activeOutput=URL.createObjectURL(new Blob([result],{type:vtt?"text/vtt;charset=utf-8":"application/x-subrip;charset=utf-8"}));
     download.href=activeOutput;download.download=vtt?"subtitle.vtt":"subtitle.srt";download.hidden=false;
    }
   }
   catch(error){out.textContent=error instanceof Error?error.message:"Masukan tidak dapat dihitung.";}
  });
  form.append(run,out,...(download?[download]:[]),back);work.replaceChildren(title,...(tool.note?[el("p","muted",tool.note)]:[]),form);work.hidden=false;fields[0].focus();
 }
 const close=el("button","tag ary-directory-close","Tutup katalog");close.type="button";
 close.addEventListener("click",()=>{hideWork();box.hidden=true;entry.setAttribute("aria-expanded","false");entry.focus();});
 box.append(heading,note,controls,stats,work,results,close);
 grid.after(box);
 const normalize=value=>value.normalize("NFKD").replace(/\p{M}/gu,"").toLocaleLowerCase("id-ID").replace(/[^\p{L}\p{N}]+/gu," ").trim();
 function draw(){
  const terms=normalize(search.value).split(" ").filter(Boolean);
  clearSearch.hidden=search.value.length===0;
  const selected=category.value;
  const matches=groupItems.filter(item=>(!readyOnly.checked||isReady(item))&&(!selected||item.group===selected)&&terms.every(term=>normalize(item.title+" "+item.slug+" "+item.group).includes(term)));
  const list=el("ul","ary-catalog-list");
  for(const item of matches){
    const li=el("li","ary-catalog-card");
    li.dataset.catalogGroup=item.group;
    if(item.extra)li.dataset.catalogExtra="true";
    if(isReady(item))li.dataset.catalogReady="true";
    const title=el("strong","",item.title);
    const actions=el("div","ary-catalog-actions");
    const local=localTools[item.slug];
    if(local){
     const button=el("button","tag");
     button.type="button";
     button.setAttribute("aria-label","Gunakan di Aryanzz: "+item.title);
     button.addEventListener("click",()=>openLocal(item,local));
     actions.append(button);
    }
    if(item.slug==="papan-skor"){
     const button=el("button","tag");
     button.type="button";
     button.setAttribute("aria-label","Gunakan di Aryanzz: "+item.title);
     button.addEventListener("click",()=>openScoreboard(item));
     actions.append(button);
    }
    const image=imageTools[item.slug];
    if(!actions.children.length&&image){
     const button=el("button","tag");
     button.type="button";
     button.setAttribute("aria-label","Proses di Aryanzz: "+item.title);
     button.addEventListener("click",()=>openImage(item,image));
     actions.append(button);
    }
    if(!actions.children.length&&window.ARYNativePDF?.supports(item.slug)){
     const button=el("button","tag");
     button.type="button";
     button.setAttribute("aria-label","Proses PDF di Aryanzz: "+item.title);
     button.addEventListener("click",()=>openPDF(item));
     actions.append(button);
    }
    if(!actions.children.length&&window.ARYRouteMotion?.supports(item.slug)){
     const button=el("button","tag");
     button.type="button";
     button.setAttribute("aria-label","Buka animasi rute: "+item.title);
     button.addEventListener("click",()=>openRoute(item));
     actions.append(button);
    }
    const selector=native[item.slug];
    const original=selector?grid.querySelector(selector):null;
    if(!actions.children.length&&original){
     const button=el("button","tag");
     button.type="button";
     button.setAttribute("aria-label","Buka padanan Aryanzz: "+item.title);
     button.addEventListener("click",()=>{
      original.click();
      const id=toolboxItems[item.slug];
      if(id)document.querySelector('#toolbox100 [data-tool-id="'+id+'"]')?.click();
     });
     actions.append(button);
    }
    if(!isReady(item))actions.append(el("span","ary-catalog-pending","Belum tersedia"));
    li.append(title,actions);list.append(li);
  }
  results.replaceChildren(list);
  const ready=baselineItems.filter(isReady).length, extras=extraItems.filter(isReady).length;
  const summary=ready+" dari "+baselineItems.length+" alat siap"+(extras?" · "+extras+" tambahan":"");
  count.textContent=matches.length?(readyOnly.checked&&matches.length===ready+extras?summary:matches.length+" hasil · "+summary):"Tidak ada alat yang cocok.";
 }
 search.addEventListener("input",draw);category.addEventListener("change",draw);readyOnly.addEventListener("change",draw);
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
 const paletteButton=el("button","","Warna");paletteButton.type="button";paletteButton.setAttribute("aria-expanded","false");paletteButton.setAttribute("aria-controls","aryQuickPalette");
 for(const button of [catalogButton,studioButton,effectsButton]) button.type="button";
 catalogButton.setAttribute("aria-controls","aryToolCatalog");
 studioButton.setAttribute("aria-controls","toolGrid");
 effectsButton.setAttribute("aria-controls","aryaEffectsControl");
 effectsButton.setAttribute("aria-expanded","false");
 switcher.append(catalogButton,studioButton,effectsButton,paletteButton);
 const palette=el("section","ary-quick-palette");palette.id="aryQuickPalette";palette.hidden=true;palette.setAttribute("aria-label","Pengaturan warna situs");
 const themeSelect=el("select","field");themeSelect.setAttribute("aria-label","Preset warna situs");
 const choices=[["midnight","Midnight"],["ocean","Ocean"],["violet","Violet"],["emerald","Emerald"],["graphite","Graphite"],["rose","Rose"],["amber","Amber"],["custom","Warna sendiri"]];
 for(const [value,label] of choices){const option=el("option","",label);option.value=value;themeSelect.append(option);}
 const custom=el("div","ary-quick-palette-custom");
 const controls=[["accent","Aksen"],["background","Latar"],["surface","Panel"]].map(([key,label])=>{const wrap=el("label","",label),input=el("input");input.type="color";input.setAttribute("aria-label","Warna "+label);wrap.append(input);custom.append(wrap);return [key,input];});
 const apply=el("button","tag","Terapkan warna");apply.type="button";custom.append(apply);
 function syncPalette(){
  const api=window.ARYThemeStudio;if(!api)return;
  const value=api.read();const preset=Object.entries(api.presets).find(([,p])=>controls.every(([k])=>p[k]===value[k]));
  themeSelect.value=preset?.[0]||"custom";controls.forEach(([k,input])=>input.value=value[k]);custom.hidden=themeSelect.value!=="custom";
 }
 themeSelect.addEventListener("change",()=>{const api=window.ARYThemeStudio;if(themeSelect.value==="custom"){custom.hidden=false;return;}if(api?.presets[themeSelect.value]){api.apply(api.presets[themeSelect.value]);syncPalette();}});
 apply.addEventListener("click",()=>{window.ARYThemeStudio?.apply(Object.fromEntries(controls.map(([k,input])=>[k,input.value])));syncPalette();});
 paletteButton.addEventListener("click",()=>{palette.hidden=!palette.hidden;paletteButton.setAttribute("aria-expanded",String(!palette.hidden));if(!palette.hidden)syncPalette();});
 palette.append(themeSelect,custom);directoryHeading.after(switcher);switcher.after(palette);
 function setDirectory(next){
  const showingCatalog=next==="catalog";
  root.dataset.aryaDirectory=next;
  region.hidden=!showingCatalog;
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
const ns="http://www.w3.org/2000/svg";let coverId=0;
const scenes={
 cutout:[
 ["rect",{x:46,y:23,width:108,height:69,rx:9,fill:"#203243",stroke:"currentColor","stroke-width":1.5}],
 ["path",{d:"M50 39h100M50 55h100M50 71h100M65 26v64M83 26v64M101 26v64M119 26v64M137 26v64",stroke:"currentColor",opacity:".13"}],
 ["circle",{cx:99,cy:44,r:13,fill:"#e9bc92"}],["path",{d:"M73 85v-10q0-16 26-16t26 16v10",fill:"currentColor",opacity:".8"}],
 ["path",{d:"M53 35v-6h12m70 0h12v8M53 78v8h12m70 0h12v-8",stroke:"#ffdaa0","stroke-width":2,fill:"none"}]
 ],
 upscale:[
 ["rect",{x:32,y:45,width:48,height:42,rx:5,fill:"#24394d",stroke:"currentColor","stroke-width":1.5}],
 ["path",{d:"M35 80l15-17 10 9 9-12 9 20",fill:"currentColor",opacity:".6"}],
 ["rect",{x:102,y:20,width:66,height:65,rx:7,fill:"#1d314a",stroke:"currentColor","stroke-width":2}],
 ["path",{d:"M107 77l17-23 13 13 12-19 14 29",fill:"currentColor",opacity:".8"}],
 ["circle",{cx:151,cy:35,r:7,fill:"#ffda8e"}],
 ["path",{d:"M76 51l21-13m-12 0h12v12",fill:"none",stroke:"#ffda8e","stroke-width":3,"stroke-linecap":"round"}]
 ],
 portrait:[
 ["rect",{x:66,y:14,width:68,height:84,rx:5,fill:"#182c48",stroke:"currentColor","stroke-width":2}],
 ["rect",{x:73,y:21,width:54,height:70,rx:3,fill:"currentColor",opacity:".16"}],
 ["circle",{cx:100,cy:43,r:14,fill:"#efc59e"}],["path",{d:"M79 80v-9q0-15 21-15t21 15v9z",fill:"currentColor",opacity:".85"}],
 ["path",{d:"M58 31v-12h12m60 0h12v12m0 49v12h-12m-60 0H58V80",fill:"none",stroke:"#ffe2a5","stroke-width":2}]
 ],
 subtitle:[
 ["rect",{x:32,y:20,width:136,height:74,rx:9,fill:"#1e304b",stroke:"currentColor","stroke-width":2}],
 ["path",{d:"M36 66l28-30 25 20 22-12 25 23 28-35v40H36z",fill:"currentColor",opacity:".24"}],
 ["rect",{x:48,y:68,width:104,height:16,rx:4,fill:"#0c1425"}],
 ["path",{d:"M60 74h80M75 79h50",stroke:"currentColor","stroke-width":2,"stroke-linecap":"round"}],
 ["path",{d:"M42 25h116",stroke:"#ffdaa0","stroke-width":1.5,"stroke-linecap":"round"}]
 ],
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
 if(/animasi teks|transisi/.test(t))return "kinetic";
 if(/rute|motion|animasi/.test(t))return "motion";
 if(/hapus latar|remove background/.test(t))return "cutout";
 if(/perbesar resolusi|upscale/.test(t))return "upscale";
 if(/pas foto|pasfoto/.test(t))return "portrait";
 if(/subtitle/.test(t))return "subtitle";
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
function decorate(tile,title,category){
 if(tile.classList.contains("ary-cover-tile"))return;
 const kind=kindFor(title,category), cover=document.createElement("span");
 const seed=[...String(title||category)].reduce((sum,ch)=>((sum*31+ch.codePointAt(0))>>>0),0);
 cover.style.setProperty("--cover-angle",String(seed%90+25)+"deg");
 cover.dataset.coverTexture=["grain","mesh","ridges"][seed%3];
 cover.className="ary-tool-cover";cover.dataset.coverKind=kind;
 cover.setAttribute("aria-hidden","true");
 const svg=document.createElementNS(ns,"svg");
 svg.setAttribute("viewBox","0 0 200 112");svg.setAttribute("focusable","false");
 const id="ary-art-"+(++coverId),defs=document.createElementNS(ns,"defs");
 const grad=document.createElementNS(ns,"linearGradient");grad.setAttribute("id",id);grad.setAttribute("x1","0");grad.setAttribute("y1","0");grad.setAttribute("x2","1");grad.setAttribute("y2","1");
 for(const [offset,opacity] of [["0",".88"],[".5",".40"],["1",".12"]]){const stop=document.createElementNS(ns,"stop");stop.setAttribute("offset",offset);stop.setAttribute("stop-color","currentColor");stop.setAttribute("stop-opacity",opacity);grad.append(stop);}
 defs.append(grad);svg.append(defs);
 const shadow=document.createElementNS(ns,"ellipse");Object.entries({cx:100,cy:94,rx:66,ry:8,fill:"#000",opacity:".24"}).forEach(([k,v])=>shadow.setAttribute(k,v));svg.append(shadow);
 const art=document.createElementNS(ns,"g");art.setAttribute("class","ary-cover-model");
 for(const [tag,attrs] of scenes[kind]){
  const shape=document.createElementNS(ns,tag);
  for(const [key,value] of Object.entries(attrs))shape.setAttribute(key,value);
  if(attrs.fill==="currentColor"&&attrs.opacity)shape.setAttribute("fill","url(#"+id+")");
  art.append(shape);
 }
 svg.append(art);cover.append(svg);

 tile.classList.add("ary-cover-tile");
 tile.prepend(cover);
}
const names={image:"Gambar",media:"Media",video:"Video",file:"Dokumen",creative:"Kreatif",utility:"Alat",personal:"Akun",guide:"Panduan"};
function refresh(){
 for(const tile of grid.querySelectorAll(".tool:not(.ary-cover-tile)")){
  const category=tile.dataset.category||"utility";
  decorate(tile,tile.querySelector("b")?.textContent,category,names[category]);
 }
 for(const list of root.querySelectorAll(".ary-catalog-list")){
  const category=list.previousElementSibling?.textContent||"";
  for(const tile of list.querySelectorAll(".ary-catalog-card:not(.ary-cover-tile)")){
   const group=tile.dataset.catalogGroup||category;
   decorate(tile,tile.querySelector("strong")?.textContent,group,group);
  }
 }
}
// Animate only the activated card; no scroll/index/initial render animation.
const pending=new WeakMap(),replay=new WeakSet();
root.addEventListener("click",event=>{
 const button=event.target.closest?.("button");
 const tile=button?.closest(".ary-cover-tile");
 if(!tile||replay.has(button)||button.disabled)return;
 const svg=tile.querySelector(".ary-tool-cover>svg");
 if(!svg||window.matchMedia("(prefers-reduced-motion: reduce)").matches||document.documentElement.dataset.aryaEffects==="reduced"||document.body.dataset.motion==="off")return;
 const catalog=tile.matches(".ary-catalog-card");
 if(catalog&&pending.has(button)){event.preventDefault();event.stopImmediatePropagation();return;}
 if(catalog){event.preventDefault();event.stopImmediatePropagation();}
 const preset=root.dataset.aryaToolsMotion||"standard";
 const frames=preset==="mythos"?[{transform:"scale(1)"},{transform:"perspective(340px) rotateY(-14deg) scale(1.09)"},{transform:"scale(1)"}]:preset==="legends"?[{transform:"scale(1)"},{transform:"translateX(5px) rotate(4deg) scale(1.08)"},{transform:"scale(1)"}]:[{transform:"scale(1)"},{transform:"translateY(-4px) scale(1.10)"},{transform:"scale(1)"}];
 if(typeof svg.animate!=="function"){if(catalog){replay.add(button);try{button.click();}finally{replay.delete(button);}}return;}
 const animation=svg.animate(frames,{duration:260,easing:"cubic-bezier(.2,.7,.2,1)",iterations:1});
 if(!catalog)return;
 pending.set(button,animation);
 animation.finished.catch(()=>{}).then(()=>{pending.delete(button);if(!button.isConnected||!root.classList.contains("active")||root.dataset.aryaDirectory!=="catalog")return;replay.add(button);try{button.click();}finally{replay.delete(button);}});
},true);
const observer=new MutationObserver(refresh);
observer.observe(root,{subtree:true,childList:true});
refresh();
})();
