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
const notice=text=>window.aryToolNotice(text);
 function showShiro(){notice("Sedang dalam tahap pengerjaan dan perbaikan")}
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
 ["baris-unik","Hapus baris duplikat"],["daftar-tugas","Buat daftar centang"],["json-csv","JSON ke CSV"],["shiro-status","Shiro ARYANZZ"],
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


function exportSheet(title,lines,filename,invite=false){
 const escape=x=>x.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
 const body='<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+escape(title)+'</title><style>body{font:18px/1.6 system-ui;background:#f4f2ec;color:#142f3c;margin:6vw auto;padding:5vw;max-width:760px}main{border-top:6px solid #127269;padding:6%;background:white;text-align:'+(invite?"center":"left")+';overflow-wrap:anywhere}h1{font: bold 2em Georgia;color:#12625d}p{white-space:pre-wrap}h2{font-size:1em;color:#84622e}@media print{body{margin:0;padding:0}}</style><main><h1>'+escape(title)+'</h1>'+lines.map(([k,v])=>'<h2>'+escape(k)+'</h2><p>'+escape(v)+'</p>').join("")+'</main></html>';
 return {body,filename,mime:"text/html;charset=utf-8",summary:"Dokumen siap diunduh atau dicetak dari browser.",preview:title+"\n"+lines.map(x=>x.join(" · ")).join("\n")};
}
function rows(raw){const v=raw.trim().split(/\r?\n/).map(x=>x.trim()).filter(Boolean);if(v.length<3)throw Error("Isi minimal tiga baris sesuai petunjuk.");return v}
function textResult(body,filename,summary){return {body,filename,summary,preview:body.slice(0,4000),mime:filename.endsWith(".csv")?"text/csv;charset=utf-8":"text/plain;charset=utf-8"}}
function cleanRows(raw){const rows=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);if(!rows.length)throw Error("Isi minimal satu baris.");return rows}
const nativeTextTools=Object.freeze({
 "baris-unik":{note:"Baris kosong diabaikan. Urutan pertama dipertahankan.",accept:".txt",label:"Daftar baris",button:"Hapus duplikat",run(raw){const rows=cleanRows(raw),v=[...new Set(rows)];return textResult(v.join("\n"),"unik.txt",(rows.length-v.length)+" duplikat dihapus.")}},
 "daftar-tugas":{note:"Masukkan satu tugas per baris.",accept:".txt,.md",label:"Tugas",button:"Susun daftar",run(raw){const rows=cleanRows(raw);return textResult(rows.map(x=>"- [ ] "+x).join("\n"),"tugas.md",rows.length+" tugas")}},
 "json-csv":{note:'Masukkan daftar objek JSON, misalnya [{"nama":"Ayu","nilai":90}].',accept:".txt,.json",label:"Data JSON",button:"Buat CSV",run(raw){const rows=JSON.parse(raw);if(!Array.isArray(rows)||!rows.length||rows.length>10000||rows.some(r=>!r||typeof r!=="object"||Array.isArray(r)))throw Error("Gunakan 1–10.000 objek JSON.");const keys=[...new Set(rows.flatMap(Object.keys))];if(!keys.length||keys.length*rows.length>200000)throw Error("Periksa jumlah kolom.");const quote=x=>{let v=typeof x==="object"&&x!==null?JSON.stringify(x):String(x??"");if(typeof x==="string"&&/^\s*[=+@-]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"'};return textResult([keys,...rows.map(r=>keys.map(k=>Object.hasOwn(r,k)?r[k]:""))].map(r=>r.map(quote).join(",")).join("\r\n"),"hasil.csv",rows.length+" baris data")}},
 "laporan-pkl":{label:"Nama, sekolah, tempat PKL, lalu kegiatan per baris",accept:".txt",note:"Tulis nama di baris pertama, sekolah di baris kedua, tempat PKL di baris ketiga. Tambahkan kegiatan di bawahnya.",button:"Buat laporan",run(raw){const [name,school,office,...tasks]=rows(raw);return exportSheet("Laporan Praktik Kerja Lapangan",[["Penyusun",name+" · "+school],["Lokasi PKL",office],["Pendahuluan","Tujuan kegiatan dan waktu pelaksanaan\n.........................................."],["Catatan kegiatan",tasks.map((x,i)=>(i+1)+". "+x).join("\n")||".........................................."],["Kesimpulan dan saran",".........................................."],["Pengesahan","Pembimbing sekolah                         Pembimbing lapangan"]],"laporan-pkl.html")}},
 "undangan-digital":{label:"Acara, waktu, lokasi, lalu pesan per baris",accept:".txt",note:"Baris pertama nama acara, kedua tanggal dan jam, ketiga lokasi. Tambahkan pesan jika perlu.",button:"Buat undangan",run(raw){const [title,time,place,...msg]=rows(raw);return exportSheet(title,[["Waktu",time],["Tempat",place],["Pesan",msg.join("\n")||"Kami menantikan kehadiran Anda."]],"undangan.html",true)}},
 "lamaran":{label:"Perusahaan; Posisi; Status; Tanggal",accept:".txt,.csv",note:"Satu lamaran per baris. Contoh Bumi; Desainer; Wawancara; 2026-12-21. Impor kembali CSV hasil untuk memperbarui status.",button:"Rekap lamaran",run(raw){
 const header="Perusahaan;Posisi;Status;Tanggal",counts=new Map();
 const list=raw.trim().replace(/^\uFEFF/,"").split(/\r?\n/).filter(x=>x.trim()&&x.trim()!==header).map((x,i)=>{
 const a=x.split(";").map(v=>v.trim());if(a.length!==4||a.some(v=>!v||/^[=+@-]|["\x00-\x1f]/.test(v))||!/^\d{4}-\d\d-\d\d$/.test(a[3])||isNaN(Date.parse(a[3]))||new Date(a[3]).toISOString().slice(0,10)!==a[3])throw Error("Periksa format baris "+(i+1));
 counts.set(a[2],(counts.get(a[2])||0)+1);return a});
 if(!list.length)throw Error("Masukkan lamaran.");list.sort((a,b)=>a[3].localeCompare(b[3]));
 const preview=list.map(a=>a.join(";")).join("\r\n");return {preview,body:"\uFEFF"+header+"\r\n"+preview,filename:"lamaran.csv",mime:"text/csv;charset=utf-8",summary:[...counts].map(x=>x.join(" · ")).join(" / ")}}},

 "rekap-kehadiran":{
  note:"Satu baris per siswa. Contoh: Hana;H;I;S;A;–. H hadir, I izin, S sakit, A alpa, tanda – belum dicatat. Kolom hari harus sama untuk semua siswa. Tidak diunggah.",
  label:"Catatan kehadiran",accept:".txt,.csv,.tsv",button:"Hitung kehadiran",
  run:reportAttendance
 },
 "srt-vtt":{
  note:"Tempel subtitle UTF-8 atau pilih file. Teks dan waktu dipertahankan; metadata gaya khusus WebVTT tidak dibawa ke SRT. Tidak diunggah.",
  label:"Isi subtitle",accept:".srt,.vtt,.txt",button:"Konversi subtitle",
  options:["SRT → VTT","VTT → SRT"],run:convertCaptions
 }
});
function reportAttendance(raw){
 const lines=raw.replace(/^\uFEFF/,"").split(/\r?\n/).map((text,i)=>({text:text.trim(),line:i+1})).filter(r=>r.text);
 const totals=[0,0,0,0,0],result=[];
 const splitRow=(text,line)=>{
  // Allow semicolon/tab notes and regular comma-delimited CSV with quoted names.
  const outside=text.replace(/"(?:[^"]|"")*"/g,"");
  const sep=outside.includes("\t")?"\t":outside.includes(";")?";":",";
  const values=[];let part="",quoted=false,closed=false;
  for(let idx=0;idx<text.length;idx++){
   const c=text[idx];
   if(quoted){
    if(c==='"'&&text[idx+1]==='"'){part+='"';idx++;}
    else if(c==='"'){quoted=false;closed=true;}
    else part+=c;
   }else if(c===sep){values.push(part.trim());part="";closed=false;}
   else if(c==='"'&&!part.trim()&&!closed){part="";quoted=true;}
   else if(closed&&c.trim())throw Error("Baris "+line+": kutipan CSV tidak valid.");
   else if(!closed)part+=c;
  }
  if(quoted)throw Error("Baris "+line+": kutipan CSV belum ditutup.");
  values.push(part.trim());return values;
 };
 const labels=new Map([["H",0],["HADIR",0],["I",1],["IZIN",1],["S",2],["SAKIT",2],["A",3],["ALPA",3],["ALFA",3],["-",4],["–",4],["—",4]]);
 let days=0;
 if(lines.length<1||lines.length>2000)throw Error("Isi 1–2.000 baris siswa.");
 const names=new Set();
 for(const row of lines){
  const parts=splitRow(row.text,row.line);
  const [name,...values]=parts,key=name.toLocaleLowerCase("id-ID");
  if(!name||name.length>100||values.length<1||values.length>62)throw Error("Baris "+row.line+": isi nama dan 1–62 status hari.");
  if(names.has(key))throw Error("Baris "+row.line+": nama ganda. Pakai nama yang berbeda, misalnya tambahkan inisial.");
  names.add(key);
  if(!days)days=values.length;
  if(values.length!==days)throw Error("Baris "+row.line+": isi "+days+" status hari. Pakai – untuk yang belum dicatat.");
  const counts=[0,0,0,0,0];
  for(let i=0;i<values.length;i++){
   const v=labels.get(values[i].toUpperCase());
   if(v===undefined)throw Error("Baris "+row.line+", hari "+(i+1)+": gunakan H, I, S, A, atau –.");
   counts[v]++;totals[v]++;
  }
  const recorded=days-counts[4],pct=recorded?Math.round(counts[0]/recorded*10000)/100:null;
  result.push([name,...counts,pct]);
 }
 const csvCell=value=>{
  const raw=String(value??"");
  const text=/^[\s\u0000-\u001F]*[=+\-@]/.test(raw)?"'"+raw:raw;
  return '"'+text.replace(/"/g,'""')+'"';
 };
 const header=["Nama","Hadir","Izin","Sakit","Alpa","Belum dicatat","% hadir"];
 const csv="\uFEFF"+[header,...result].map(row=>row.map(csvCell).join(",")).join("\r\n")+"\r\n";
 const [h,i,s,a,missing]=totals;
 const summary=result.length+" siswa · "+days+" hari · "+h+" hadir, "+i+" izin, "+s+" sakit, "+a+" alpa"+(missing?", "+missing+" belum dicatat":"")+".";
 const first=result.slice(0,25).map(([n,h,i,s,a,b,pct])=>n+" · H "+h+" / I "+i+" / S "+s+" / A "+a+(b?" / belum "+b:"")+" · "+(pct===null?"–":pct.toLocaleString("id-ID")+"%"));
 return {body:csv,filename:"rekap-kehadiran.csv",mime:"text/csv;charset=utf-8",summary,preview:first.join("\n")+(result.length>25?"\n… Lihat seluruh siswa di CSV.":"")};
}
function convertCaptions(raw,mode){
 const toVtt=mode==="SRT → VTT";
 const text=raw.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").trim();
 if(!text)throw Error("Isi subtitle dulu.");
 const vtt=/^WEBVTT(?:[ \t]|$)/.test(text.split("\n")[0]);
 if(vtt===toVtt)throw Error(toVtt?"Masukan terdeteksi sebagai VTT. Pilih VTT → SRT.":"Masukan bukan WebVTT dengan header WEBVTT.");
 let chunks=text.split(/\n[ \t]*\n+/);
 if(vtt){
  if(chunks[0].includes("-->"))throw Error("Pisahkan header WEBVTT dan cue dengan baris kosong.");
  chunks=chunks.slice(1).filter(block=>!/^(?:NOTE(?:[ \t]|$)|STYLE(?:[ \t]*$)|REGION(?:[ \t]*$))/.test(block.split("\n")[0]));
 }
 if(!chunks.length||chunks.length>20000)throw Error("File harus berisi 1–20.000 cue subtitle.");
 const stamp=(str,cue)=>{
  const m=(vtt?/^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)\.(\d{3})$/:/^(\d{2,}):([0-5]\d):([0-5]\d),(\d{3})$/).exec(str);
  if(!m||Number(m[1])>9999)throw Error("Cue "+cue+": format waktu tidak valid.");
  const h=Number(m[1]||0),min=Number(m[2]),sec=Number(m[3]),ms=Number(m[4]);
  return {value:((h*60+min)*60+sec)*1000+ms,label:String(h).padStart(2,"0")+":"+m[2]+":"+m[3]+(toVtt?".":",")+m[4]};
 };
 const output=chunks.map((block,i)=>{
  const cue=i+1,lines=block.split("\n");
  const at=lines[0]?.includes("-->")?0:1;
  const pair=/^\s*(\S+)\s+-->\s+(\S+)(?:[ \t]+(.*))?$/.exec(lines[at]||"");
  if(!pair||(!vtt&&pair[3]?.trim())||lines.length<=at+1)throw Error("Cue "+cue+": perlu waktu mulai, waktu selesai, dan teks.");
  const start=stamp(pair[1],cue),end=stamp(pair[2],cue);
  if(end.value<=start.value)throw Error("Cue "+cue+": waktu selesai harus sesudah waktu mulai.");
  const body=lines.slice(at+1).join("\n");
  return (toVtt?"":cue+"\n")+start.label+" --> "+end.label+"\n"+body;
 });
 const body=(toVtt?"WEBVTT\n\n":"")+output.join("\n\n")+"\n";
 const ext=toVtt?"vtt":"srt";
 return {body,filename:"subtitle."+ext,mime:toVtt?"text/vtt;charset=utf-8":"application/x-subrip",summary:output.length+" cue siap · "+ext.toUpperCase()+".",preview:body.slice(0,3000)+(body.length>3000?"\n… Lihat seluruhnya di unduhan.":"")};
}

const careerForms=Object.freeze({
 cv:[
  ["nama_lengkap","Nama lengkap",92,true],["judul_profesional","Judul profesional (opsional)",112],
  ["kontak","Kontak (opsional)",160],["profil","Profil singkat",950,false,true],
  ["pengalaman","Pengalaman",3100,false,true],["pendidikan","Pendidikan",1600,false,true],
  ["keahlian","Keahlian",1250,false,true]
 ],
 surat:[
  ["nama_lengkap","Nama lengkap",92,true],["kontak","Kontak (opsional)",160],
  ["kota_dan_tanggal","Kota dan tanggal",100,true],["perusahaan","Perusahaan tujuan",140,true],
  ["posisi","Posisi yang dilamar",120,true],["isi_surat","Isi surat (opsional)",4000,false,true]
 ]
});
const cardDetails=Object.freeze({
 "baris-unik":["TXT","Bersihkan daftar tanpa mengubah urutan."],"daftar-tugas":["MD","Ubah catatan menjadi checklist."],"json-csv":["CSV","Ekspor data JSON ke tabel."],"shiro-status":["AI","Dalam perbaikan"],
 "cv":["A4 · PDF","Isi profil, pengalaman, pendidikan, dan keahlian."],
 "surat":["A4 · PDF","Susun surat lamaran dan unduh PDF."],
 "rekap-kehadiran":["CSV","Hitung hadir, izin, sakit, dan alpa. Unduh rekap CSV."],
 "srt-vtt":["SRT|VTT","Ubah format subtitle tanpa mengunggah file."],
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
let region, setDirectoryView=()=>{}, openToolAddress=()=>false, returnToCatalog=()=>{},resumeWorkspace=()=>{};
const externalPage=()=>/^\/(?:katalog-alat\/?$|ruang-alat(?:\/|$))/.test(location.pathname);
const toolAddress=()=>/^\/ruang-alat\/([a-z0-9-]+)\/?$/.exec(location.pathname)?.[1]||
 /^#alat\/([a-z0-9-]+)$/.exec(location.hash)?.[1]||"";
const navigateWork=(value,replace=false)=>{
 if((value.startsWith("/")?location.pathname+location.hash:location.hash)!==value)
  history[replace?"replaceState":"pushState"](null,"",value);
};
const address=(slug,replace=false)=>{
 const value=externalPage()?(slug?"/ruang-alat/"+slug:"/katalog-alat"):(slug?"#alat/"+slug:"#katalog-alat");
 navigateWork(value,replace);
};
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
 const count=el("p","ary-tools-results-meta");count.setAttribute("role","status");
 const stats=el("div","ary-directory-status");stats.append(count);const showAll=el("input");showAll.type="checkbox";const check=el("label","ary-catalog-ready");check.append(showAll,"Tampilkan yang belum siap");stats.append(check);showAll.onchange=()=>draw();
 const results=el("div","ary-catalog-results");
 const work=el("div","ary-catalog-work");work.hidden=true;work.id="aryDirectoryWork";
 const workspaceBar=el("div","ary-solo-bar");
 const backToList=el("button","tag","← Kembali ke Katalog");backToList.type="button";
 const workCaption=el("p","ary-solo-caption","Pilih alat di Katalog untuk membuka ruang kerjanya.");
 workspaceBar.append(backToList,workCaption);
 backToList.addEventListener("click",()=>returnToCatalog(true));
 let runnerBySlug=new Map(), activeGuide=null, guideObserver=null;
 const guideByGroup={
  Gambar:["Pilih gambar","Olah gambar","Simpan hasil"],
  Video:["Pilih media","Proses media","Unduh hasil"],
  PDF:["Pilih PDF","Olah halaman","Simpan PDF"],
  Sekolah:["Isi data","Susun dokumen","Simpan hasil"],
  Guru:["Isi data","Hitung rekap","Lihat hasil"],
  Motion:["Atur adegan","Buat animasi","Simpan video"],
  Khusus:["Isi data","Buat hasil","Simpan hasil"]
 };
 const guideLabels=item=>item.slug==="ubah-ukuran"?["Pilih gambar","Ubah ukuran","Unduh gambar"]:
  item.slug==="generator-password"?["Atur panjang","Buat kata sandi","Salin hasil"]:
  item.slug==="srt-vtt"?["Pilih subtitle","Konversi","Unduh subtitle"]:guideByGroup[item.group]||["Isi data","Jalankan alat","Lihat hasil"];
 function guide(item){
  const g=el("ol","ary-process-guide");g.setAttribute("aria-label","Langkah penggunaan");
  for(const [i,name] of guideLabels(item).entries()){
   const li=el("li");li.append(el("span","ary-process-number",String(i+1)),el("span","",name));g.append(li);
  }
  activeGuide=g;g.dataset.step="1";work.prepend(g);
  if(typeof MutationObserver!=="undefined"){
   guideObserver=new MutationObserver(()=>{
    if(g.dataset.step==="2"&&[...work.querySelectorAll("a[download]")].some(a=>!a.hidden&&a.getAttribute("href")?.startsWith("blob:")))g.dataset.step="3";
   });
   guideObserver.observe(work,{subtree:true,childList:true,attributes:true,attributeFilter:["hidden","href"]});
  }
 }
 work.addEventListener("submit",()=>{
  if(activeGuide)activeGuide.dataset.step="2";
 },true);
 const parkedWork=el("div","ary-work-parked");parkedWork.hidden=true;
 const parkedName=el("span","ary-work-parked-name");
 const restoreWork=el("button","tag","Kembali ke alat");restoreWork.type="button";
 const dismissWork=el("button","tag","Tutup alat");dismissWork.type="button";
 parkedWork.append(parkedName,restoreWork,dismissWork);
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
  guideObserver?.disconnect();guideObserver=null;activeGuide=null;
  work.hidden=true;parkedWork.hidden=true;work.replaceChildren();selectTool("");
 }
 function openNativeFile(item,pdf){
  if(!pdf?.supports(item.slug))return;
  hideWork();
  const back=el("button","tag","Tutup alat");back.type="button";
  back.addEventListener("click",()=>returnToCatalog(true,true));
  mountedToolCleanup=pdf.mount(work,item.slug);
  work.append(back);work.hidden=false;
  work.querySelector('input[type=file]')?.focus();
 }
 function openRoute(item){
  const tool=window.ARYRouteMotion;if(!tool?.supports(item.slug))return;
  hideWork();
  const back=el("button","tag","Tutup alat");back.type="button";
  back.addEventListener("click",()=>returnToCatalog(true,true));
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
  const resize=item.slug==="ubah-ukuran";
  const run=el("button","tag",resize?"Ubah & unduh":"Proses gambar");run.type="submit";
  const demo=el("div","ary-resize-demo");demo.hidden=true;
  const source=el("figure"),before=el("img"),oldSize=el("figcaption","","Asli");
  const target=el("figure"),after=el("img"),newSize=el("figcaption","","Hasil");
  before.alt="Gambar asli";after.alt="Hasil ubah ukuran";after.hidden=true;
  source.append(before,oldSize);target.append(after,newSize);demo.append(source,target);
  let inputURL="",version=0;
  const releaseInput=()=>{if(inputURL)URL.revokeObjectURL(inputURL);inputURL="";};
  if(resize){
   mountedToolCleanup=releaseInput;
   file.addEventListener("change",()=>{
    if(own!==generation)return;
    releaseInput();version++;clearOutput();after.hidden=true;download.hidden=true;delete demo.dataset.resized;delete demo.dataset.sourceReady;
    const f=file.files?.[0];
    demo.hidden=!f||f.size>20*1024*1024;
    if(!demo.hidden){
     inputURL=URL.createObjectURL(f);before.src=inputURL;
     oldSize.textContent="Asli";newSize.textContent="Hasil";
     before.onload=()=>{if(own===generation&&before.getAttribute("src")===inputURL){oldSize.textContent="Asli · "+before.naturalWidth+" × "+before.naturalHeight;demo.dataset.sourceReady="true";}};
    }else before.removeAttribute("src");
    if(activeGuide)activeGuide.dataset.step="1";
   });
   for(const field of fields)field.addEventListener("input",()=>{
    version++;clearOutput();after.hidden=true;download.hidden=true;delete demo.dataset.resized;
    newSize.textContent="Hasil";
    if(activeGuide)activeGuide.dataset.step="1";
   });
  }
  const out=el("p");out.setAttribute("role","status");
  const download=el("a","tag","Unduh hasil");download.hidden=true;
  const back=el("button","tag","Tutup alat");back.type="button";
  back.addEventListener("click",()=>returnToCatalog(true,true));
  form.addEventListener("submit",async event=>{
   event.preventDefault();if(run.disabled)return;
   const job=++version;
   run.disabled=true;clearOutput();download.hidden=true;after.hidden=true;delete demo.dataset.resized;
   out.textContent="Memproses di perangkat…";
   try{
    const result=await renderImageTool(item.slug,file.files[0],fields.map(input=>input.value));
    if(own!==generation||job!==version)return;
    activeOutput=URL.createObjectURL(result.blob);download.href=activeOutput;download.download=result.name;
    download.hidden=false;out.textContent="Hasil siap · "+(result.blob.size/1024).toFixed(1)+" KB";
    if(resize){
     after.src=activeOutput;after.hidden=false;demo.hidden=false;demo.dataset.resized="true";
     newSize.textContent="Hasil · "+fields[0].value+" × "+fields[1].value;
     download.click();
    }
   }catch(error){if(own===generation)out.textContent=error instanceof Error?error.message:"Gambar tidak bisa diproses.";}
   finally{run.disabled=false;}
  });
  form.append(run,download,out,back);work.replaceChildren(title,...(resize?[demo]:[]),form);work.hidden=false;file.focus();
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
  const close=button("Tutup alat",()=>returnToCatalog(true,true));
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
 function isReady(item){return item.slug==="shiro-status"||!!((item.slug==="cover-makalah"&&window.ARYNativePDF?.createSchoolCover)||(item.slug==="papan-skor"||item.slug==="rubrik")||(careerForms[item.slug]&&window.ARYNativePDF?.createCareerDocument)||nativeTextTools[item.slug]||localTools[item.slug]||imageTools[item.slug]||window.ARYNativePDF?.supports(item.slug)||window.ARYNativePassPhoto?.supports(item.slug)||window.ARYRouteMotion?.supports(item.slug)||native[item.slug]);}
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
  back.addEventListener("click",()=>returnToCatalog(true,true));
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
  back.addEventListener("click",()=>returnToCatalog(true,true));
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
 function openCareer(item){
  hideWork();
  const own=generation,form=el("form"),title=el("h4","",item.title);
  const note=el("p","muted",item.slug==="cv"?
   "Isi bagian yang relevan. PDF A4 dibuat di perangkat dan tidak diunggah.":
   "Tulis isi sendiri, atau kosongkan untuk memakai kalimat pengantar dasar. PDF tidak dikirim ke perusahaan.");
  const inputs=careerForms[item.slug].map(([key,caption,max,required,area])=>{
   const label=el("label","",caption),input=el(area?"textarea":"input","field");
   input.maxLength=max;input.required=!!required;
   if(area)input.rows=4;
   if(key==="kontak")input.placeholder="Email · nomor telepon · kota";
   label.append(input);form.append(label);
   return [key,input];
  });
  const submit=el("button","tag","Buat PDF"),status=el("p"),download=el("a","tag","Unduh PDF"),back=el("button","tag","Tutup alat");
  submit.type="submit";back.type="button";download.hidden=true;status.setAttribute("role","status");
  let revision=0;
  const reset=()=>{clearOutput();download.hidden=true;download.removeAttribute("href");status.textContent="";};
  form.addEventListener("input",()=>{if(own===generation){revision++;reset();}});
  back.addEventListener("click",()=>returnToCatalog(true,true));
  form.addEventListener("submit",async event=>{
   event.preventDefault();if(own!==generation||submit.disabled)return;
   reset();submit.disabled=true;status.textContent="Membuat PDF di perangkat…";
   const key=++revision;
   try{
    const bytes=await window.ARYNativePDF.createCareerDocument(item.slug,Object.fromEntries(inputs.map(([k,input])=>[k,input.value])));
    if(own!==generation||key!==revision)return;
    activeOutput=URL.createObjectURL(new Blob([bytes],{type:"application/pdf"}));
    download.href=activeOutput;download.download=item.slug==="cv"?"cv.pdf":"surat-lamaran.pdf";download.hidden=false;
    status.textContent="PDF A4 siap diunduh.";
   }catch(error){if(own===generation&&key===revision)status.textContent=error.message||"PDF tidak bisa dibuat.";}
   finally{if(own===generation)submit.disabled=false;}
  });
  form.append(submit,status,download,back);
  work.replaceChildren(title,note,form);work.hidden=false;inputs[0][1].focus();
 }
 function openNativeText(item,tool){
  hideWork();
  const own=generation,form=el("form"),title=el("h4","",item.title),note=el("p","muted",tool.note);
  const fileLabel=el("label","","Pilih file (opsional)"),file=el("input","field");
  file.type="file";file.accept=tool.accept;fileLabel.append(file);
  const label=el("label","",tool.label),input=el("textarea","field");input.setAttribute("aria-label",tool.label);
  input.maxLength=2097152;input.rows=6;input.spellcheck=false;
  if(item.slug==="rekap-kehadiran")input.placeholder="Hana;H;I;S;A;–";
  label.append(input);let direction=null,importSerial=0;
  if(tool.options){
   const dirLabel=el("label","","Arah konversi");direction=el("select","field");direction.setAttribute("aria-label","Arah konversi");
   for(const v of tool.options){const o=el("option","",v);o.value=v;direction.append(o);}
   dirLabel.append(direction);form.append(dirLabel);
  }
  const run=el("button","tag",tool.button);run.type="submit";
  const status=el("p");status.setAttribute("role","status");
  const preview=el("pre","muted");preview.hidden=true;
  preview.style.cssText="max-height:13rem;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere";
  const result=el("a","tag","Unduh hasil");result.hidden=true;
  const close=el("button","tag","Tutup alat");close.type="button";
  const reset=()=>{if(own!==generation)return;clearOutput();result.hidden=true;result.removeAttribute("href");preview.hidden=true;preview.textContent="";status.textContent="";};
  close.addEventListener("click",()=>returnToCatalog(true,true));
  input.addEventListener("input",()=>{importSerial++;run.disabled=false;reset();});
  direction?.addEventListener("change",reset);
  file.addEventListener("change",async()=>{
   const selected=file.files?.[0];if(!selected||own!==generation)return;
   const token=++importSerial;reset();run.disabled=true;
   try{
    if(selected.size>2097152)throw Error("Ukuran file maksimal 2 MB.");
    const raw=await selected.text();
    if(own!==generation||token!==importSerial)return;
    if(raw.includes("�")||raw.includes("\u0000"))throw Error("Gunakan file teks UTF-8.");
    input.value=raw;if(direction&&raw.trimStart().startsWith("WEBVTT"))direction.value=tool.options[1];
    else if(direction)direction.value=tool.options[0];
    status.textContent="File dimuat di perangkat.";
   }catch(error){if(own===generation&&token===importSerial)status.textContent=error.message;}
   finally{if(own===generation&&token===importSerial){run.disabled=false;file.value="";}}
  });
  form.addEventListener("submit",event=>{
   event.preventDefault();if(run.disabled||own!==generation)return;reset();
   try{
    if(input.value.length>2097152)throw Error("Isi terlalu panjang.");
    const out=tool.run(input.value,direction?.value);
    activeOutput=URL.createObjectURL(new Blob([out.body],{type:out.mime}));
    result.href=activeOutput;result.download=out.filename;result.hidden=false;
    status.textContent=out.summary;preview.textContent=out.preview;preview.hidden=false;
   }catch(error){status.textContent=error.message||"File tidak dapat diproses.";}
  });
  form.append(fileLabel,label,run,status,preview,result,close);
  work.replaceChildren(title,note,form);work.hidden=false;input.focus();
 }
 function openLocal(item,tool){
  hideWork();
  const form=el("form");
  const title=el("h4","",item.title);
  const fields=tool.fields.map(([label,options,kind])=>{
   const wrap=el("label","",label);
   const input=el(Array.isArray(options)?"select":kind==="textarea"?"textarea":"input","field");
   input.setAttribute("aria-label",label);
   if(Array.isArray(options)){for(const value of options){const option=el("option","",value);option.value=value;input.append(option);}}
   else if(kind==="textarea"){input.rows=4;input.maxLength=30000;}
   else{input.type="number";input.step="any";input.required=true;if(options!=null)input.value=String(options);}
   if(item.slug==="generator-password"&&label==="Panjang (8–64)"){input.min=8;input.max=64;input.step=1;}
   wrap.append(input);form.append(wrap);return input;
  });
  const run=el("button","tag","Jalankan alat");run.type="submit";
  const out=el("p");out.setAttribute("role","status");
  const back=el("button","tag","Tutup alat");back.type="button";
  const closeWork=()=>returnToCatalog(true,true);
  back.addEventListener("click",closeWork);
  form.addEventListener("submit",event=>{
   event.preventDefault();
   try{out.textContent=tool.run(fields.map(field=>field.value));if(activeGuide)activeGuide.dataset.step="3";}
   catch(error){out.textContent=error instanceof Error?error.message:"Masukan tidak dapat dihitung.";}
  });
  form.append(run,out,back);work.replaceChildren(title,...(tool.note?[el("p","muted",tool.note)]:[]),form);work.hidden=false;fields[0].focus();
 }
 const close=el("button","tag ary-directory-close","Tutup katalog");close.type="button";
 close.addEventListener("click",()=>{hideWork();box.hidden=true;entry.setAttribute("aria-expanded","false");entry.focus();});
 restoreWork.addEventListener("click",()=>{
  const item=groupItems.find(x=>x.slug===activeSlug);if(!item)return;
  if(category.value&&category.value!==item.group)category.value=item.group;
  if(!matchesCurrent(item))search.value="";
  draw();
  work.querySelector("h4")?.scrollIntoView?.({block:"nearest"});
  (work.querySelector("input, select, textarea, button")||search).focus();
 });
 dismissWork.addEventListener("click",()=>returnToCatalog(true,true));
 box.append(heading,note,controls,stats,workspaceBar,parkedWork,work,results,close);
 grid.after(box);
 const normalize=value=>value.normalize("NFKD").replace(/\p{M}/gu,"").toLocaleLowerCase("id-ID").replace(/[^\p{L}\p{N}]+/gu," ").trim();

 const matchesCurrent=(item,terms=normalize(search.value).split(" ").filter(Boolean))=>
  (showAll.checked||isReady(item))&&(!category.value||item.group===category.value)&&
  terms.every(term=>normalize(item.title+" "+item.slug+" "+item.group).includes(term));
 function draw(){
  runnerBySlug=new Map();
  clearSearch.hidden=!search.value;
  const terms=normalize(search.value).split(" ").filter(Boolean);
  const matches=groupItems.filter(item=>matchesCurrent(item,terms));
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
     const activate=(write=true)=>{
      if(!inlineTool){
        const required=original?.dataset.membershipMin;
        if(required&&!window.ARYANZZMembership?.canAccess?.(required)){notice(item.title+" tersedia di paket "+required.toUpperCase()+".");return}
        open();return
      }
      if(write)address(item.slug);
      setDirectoryView("workspace");
      workCaption.textContent="";
      if(activeSlug!==item.slug||!work.childElementCount||!inlineTool){
       if(!inlineTool)hideWork();
       open();
       if(inlineTool&&!work.hidden)guide(item);
      }else work.hidden=false;
      selectTool(item.slug);
      if(inlineTool)work.scrollIntoView?.({block:"nearest"});
     };
     runnerBySlug.set(item.slug,activate);
     button.addEventListener("click",()=>{
       if(!li.isConnected)return;
       const signal=new CustomEvent("ary:tool-cover-activate",{bubbles:true,cancelable:true,detail:{activate}});
       if(li.dispatchEvent(signal))activate();
     });
     actions.append(button);
    };
    if(item.slug==="shiro-status"){
 const b=el("button","tag");b.type="button";b.setAttribute("aria-label","Shiro ARYANZZ");b.onclick=showShiro;actions.append(b)}
 const inline=(button,open)=>wireAction(button,open,true);
    if(careerForms[item.slug]&&window.ARYNativePDF?.createCareerDocument){
     const button=el("button","tag");button.type="button";
     button.setAttribute("aria-label","Gunakan di Aryanzz: "+item.title);
     inline(button,()=>openCareer(item));
    }
    const textTool=nativeTextTools[item.slug];
    if(textTool){
     const button=el("button","tag");button.type="button";
     button.setAttribute("aria-label","Gunakan di Aryanzz: "+item.title);
     inline(button,()=>openNativeText(item,textTool));
    }
    const local=localTools[item.slug];
    if(local&&!actions.children.length){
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
    if(original?.dataset.membershipMin)title.append(el("span","ary-plan"," · "+original.dataset.membershipMin.toUpperCase()));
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
  // Filters can hide a work form, but must never revoke a result or restart an export.
  const activeItem=activeSlug?groupItems.find(x=>x.slug===activeSlug):null;
  const inView=!!activeItem&&matches.some(x=>x.slug===activeSlug);
  if(activeItem&&root.dataset.aryaDirectory!=="workspace"){
   work.hidden=!inView;
   parkedWork.hidden=inView;
   parkedName.textContent=activeItem.title+" masih terbuka";
  }else parkedWork.hidden=true;
  const ready=baselineItems.filter(isReady).length, extras=extraItems.filter(isReady).length;
  const summary=(ready+extras)+" dari "+groupItems.length+" alat tersedia";
  count.textContent=matches.length?(matches.length===ready+extras?summary:matches.length+" hasil · "+summary):"Tidak ada alat yang cocok.";
 }
 search.addEventListener("input",draw);search.addEventListener("search",draw);category.addEventListener("change",draw);
 openToolAddress=(slug)=>{
  if(activeSlug===slug&&work.childElementCount){setDirectoryView("workspace");work.hidden=false;return true;}
  if(!runnerBySlug.has(slug)){
   search.value="";category.value="";draw();
  }
  const activate=runnerBySlug.get(slug);
  if(!activate){hideWork();setDirectoryView("catalog");workCaption.textContent="Alat belum tersedia. Kembali ke Katalog untuk memilih alat lain.";return false;}
  activate(false);return true;
 };
 resumeWorkspace=()=>{if(activeSlug){address(activeSlug);openToolAddress(activeSlug);}else{navigateWork(externalPage()?"/ruang-alat":"#ruang-alat");setDirectoryView("workspace");}};
 returnToCatalog=(write=false,dispose=false)=>{
  if(dispose){hideWork();workCaption.textContent="Pilih alat di Katalog untuk membuka ruang kerjanya.";}
  if(write)address("");
  setDirectoryView("catalog");
 };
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
 const shiro=el("a","ary-shiro-jump","✦ Shiro");shiro.href="https://shiro-aryanzz.aryanz.workers.dev/";shiro.setAttribute("aria-label","Buka halaman Shiro Aryanzz");
 const homeLink=el("a","ary-workspace-home","← Beranda");homeLink.href="/";
 window.aryToolNotice=text=>{
 const d=document.createElement("dialog");d.className="ary-notice";d.append(el("p","",text));const close=el("button","tag","Tutup");close.onclick=()=>d.close();d.append(close);d.onclose=()=>d.remove();document.body.append(d);d.showModal()};
 
 window.addEventListener("click",e=>{
 if(e.target.closest?.('[data-panel="aiStudio"],[data-nav="aiStudio"],.ary-shiro-jump')){e.preventDefault();e.stopImmediatePropagation();showShiro()}
 if(e.target.closest?.('[data-nav="allTools"]')){returnToCatalog(false);if(location.hash.startsWith("#alat/"))address("",true)}
 },true);
 
 setDirectoryView=(next)=>{
  const showing=next==="catalog";
  root.dataset.aryaDirectory=showing?"catalog":"workspace";
  if(externalPage())document.documentElement.dataset.aryWorkspacePage=showing?"catalog":"tools";
  region.hidden=false;
  catalogButton.setAttribute("aria-pressed",String(showing));
  studioButton.setAttribute("aria-pressed",String(!showing));
 };
 const showCatalog=()=>returnToCatalog(true);
 catalogButton.addEventListener("click",showCatalog);
 studioButton.addEventListener("click",()=>resumeWorkspace());
 const revealTools=()=>{
  const outer=root.closest("#toolsArea");
  if(outer?.hidden)document.querySelector('nav[aria-label="Navigasi utama"] [data-nav="allTools"]')?.click();
 };
 const restoreAddress=()=>{
  const slug=toolAddress();
  if(slug){revealTools();openToolAddress(slug);}
  else if(location.hash==="#ruang-alat"||/^\/ruang-alat\/?$/.test(location.pathname)){revealTools();returnToCatalog();}
  else if(location.hash==="#katalog-alat"||/^\/katalog-alat\/?$/.test(location.pathname)||root.dataset.aryaDirectory==="workspace"){if(location.hash||externalPage())revealTools();returnToCatalog();}
 };
 document.addEventListener("aryanzz:catalog-requested",showCatalog);
 window.addEventListener("hashchange",restoreAddress);
 window.addEventListener("popstate",restoreAddress);
 document.querySelector("#toolsArea .ary-tools-back")?.addEventListener("click",showCatalog);
 if(document.readyState==="complete")queueMicrotask(restoreAddress);
 else window.addEventListener("load",restoreAddress,{once:true});
 effectsButton.addEventListener("click",()=>{
  const show=root.dataset.aryaDirectoryEffects!=="open";
  root.dataset.aryaDirectoryEffects=show?"open":"closed";
  const effectsPanel=root.querySelector("#aryaEffectsControl");
  if(show&&effectsPanel)switcher.after(effectsPanel);
  effectsButton.setAttribute("aria-expanded",String(show));
 });
 root.dataset.aryaDirectoryEffects="closed";
 setDirectoryView("catalog");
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

const clay="#405975",steel="#83aab8",melon="#bd796d",mint="#739f84",lav="#75679d",gold="#c69a62",slate="#26364d";
const path=(d,fill="none",ink=artInk,w=2)=>aPath(d,ink,w,fill);
const tile=(x,y,w,h,c=clay)=>[path(`M${x+4} ${y+h}h${w-3}l3-5V${y+8}l-4 5z`,slate,"none",0),aRect(x,y,w,h,c,steel,5),path(`M${x+6} ${y+2}h${w-13}`,"none","#e6ffff88",1)];
const page=(x,y,w=49,h=66,c=clay)=>[...aPage(x,y,w,h),path(`M${x+3} ${y+h-9}h${w-6}v6h-${w-6}z`,c,"none",0)];
const lines=(x,y,w=26,n=3)=>Array.from({length:n},(_,i)=>path(`M${x} ${y+i*7}h${w-(i%2)*6}`,"none",artAccent,2));
const arrow=(x,y,c=artWarm)=>path(`M${x} ${y}h19m-6-6 6 6-6 6`,"none",c,2.7);
const wave=(x,y)=>path(`M${x} ${y}h5l3-8 4 16 4-13 5 7h8`,"none",artWarm,2.3);
const imagePlate=(x,y,w=63,h=49,c=clay)=>[...tile(x,y,w,h,c),path(`M${x+5} ${y+h-7}l15-14 9 8 9-12 16 18z`,mint,artAccent,1.3),aRound(x+w-14,y+12,4,gold,artWarm)];
const screen=(x=42,y=21,w=115,h=63,c=clay)=>[...tile(x,y,w,h,c),path(`M${x+w*.42} ${y+h*.32}l${w*.22} ${h*.17}-${w*.22} ${h*.17}z`,artAccent,artInk,1)];
const sheet=(x,y,w=46,h=55)=>[...page(x,y,w,h,mint),path(`M${x+7} ${y+21}h${w-14}v24h-${w-14}zm0 8h${w-14}m-${w-14} 8h${w-14}m-${Math.round((w-14)*.62)}-16v24m11-24v24`,"none",artAccent,1.5)];
const shield=(x,y,c=mint)=>path(`M${x} ${y}l17-7 17 7v14c0 10-7 17-17 22-10-5-17-12-17-22z`,c,artAccent,2);
const lock=(x,y,open=false)=>[path(`M${x+6} ${y}${open?"v-12c0-11 19-11 19-2v4":"v-7c0-13 19-13 19 0v7"}`,"none",artWarm,3),aRect(x,y,32,24,gold,artWarm,4),aRound(x+16,y+10,3,slate,slate),path(`M${x+16} ${y+11}v6`,"none",slate,2)];
const envelope=(x,y,w=65,h=41,c=clay)=>[...tile(x,y,w,h,c),path(`M${x+3} ${y+5}l${w*.46} ${h*.47} ${w*.46}-${h*.47}M${x+3} ${y+h-4}l${w*.3}-${h*.31}m${w*.33} 0 ${w*.27} ${h*.31}`,"none",artAccent,1.8)];
const check=(x,y)=>path(`M${x} ${y}l5 5 11-13`,"none",artWarm,3);
const search=(x,y)=>[aRound(x,y,11,slate,artWarm),path(`M${x+8} ${y+8}l12 12`,"none",artWarm,4)];
const clampArt=(x,y)=>path(`M${x-18} ${y-11}h36m-33-7v14m30-14v14M${x-12} ${y+11}h24m-18-6-6 6 6 6m12-12 6 6-6 6`,"none",artWarm,2.3);
const frameGuide=path("M47 33v-10h12m82 0h12v10m0 43v10h-12m-82 0H47V76","none",artWarm,2.5);
const stage=(front,detail,motion,material)=>[front,detail,motion,material];
const extraArt=Object.freeze({
 "hapus-background":stage([...imagePlate(35,37),...tile(109,26,58,58,lav),path("M112 39h52m-52 12h52m-52 12h52m-52 12h52m-39-46v51m13-51v51m13-51v51","none",steel,1)], [aRound(139,46,8,melon,artWarm),path("M124 72q4-22 16-22 11 0 15 22z",gold,artWarm),arrow(89,52)],"cover-lift","grid"),
 "upscale-image":stage([...imagePlate(35,48,44,34),...imagePlate(92,21,72,61)], [path("M97 35V24h13m37 50h13V63m-80-26 9-10m-9 2h8v8","none",artWarm,2.5)],"resize-arrow","glass"),
 "ganti-background":stage([...imagePlate(36,29,60,55,clay),...imagePlate(103,26,62,55,lav),aRound(117,44,7,melon,artWarm)], [path("M79 90q21 11 48-2m-6-3 6 3-4 7","none",artWarm,2.8),path("M108 73q0-16 10-19 10 3 11 19z",gold,artWarm)],"cover-shift","glass"),
 "hapus-objek":stage([...imagePlate(47,27,103,61),aRect(83,41,33,23,slate,artAccent,2)], [path("M88 52l14-14 12 12-14 14z",melon,artWarm),path("M107 59h25m-8-12 4 3m3 16 4 2","none",artWarm,2)],"cover-wipe","grid"),
 "gambar-ke-teks":stage([...imagePlate(37,29,68,59),...page(120,21,38,65),...lines(126,48,22,4)], [path("M34 55h74","none",artWarm,3),arrow(95,74)],"cover-scan","glass"),
 "trace-vektor":stage([...imagePlate(35,40,55,43),path("M112 73q4-46 22-42 15 0 30 35z",mint,artAccent,2.1)], [aRound(112,73,3,gold,artWarm),aRound(134,31,3,gold,artWarm),aRound(164,66,3,gold,artWarm),path("M117 58l9-16m18-4 12 15","none",artWarm,1.5)],"cover-lift","grid"),
 "svg-ke-xml":stage([...tile(38,32,56,53),path("M49 65q13-26 35-9","none",artAccent,3),aRound(49,65,3,melon,artWarm),aRound(84,56,3,melon,artWarm),...page(121,19,39,73)], [path("M133 42l-6 5 6 5m13-10 6 5-6 5m-17 11h20m-20 8h13","none",artWarm,2),arrow(96,64)],"code-lines","grid"),
 "foto-produk":stage([path("M42 80l58-19 58 19-58 16z",slate,artAccent),...tile(80,34,40,43,lav),path("M87 35v-9h25v9m-24 17h23v17H88z",gold,artWarm)], [path("M49 30v12m-6-6h12m90-14v15m-7-8h14","none",artWarm,2.5),path("M61 67l6-17m72 13-5-15","none",steel,2)],"cover-glow","glass"),
 "kompres-video":stage([...screen(43,29,114,50),path("M53 85h94m-83 4h65","none",steel,2)], [clampArt(100,54)],"resize-arrow","screen"),
 "konversi-video":stage([...screen(31,34,65,41),...screen(111,25,55,61,lav)], [path("M83 24q23-13 44-1m-7-7 7 7-10 1M120 90q-25 13-47 0m8-2-8 2 5 7","none",artWarm,2)],"cover-shift","screen"),
 "subtitle-otomatis":stage([...screen(35,24,129,67),aRect(49,63,100,18,slate,artAccent,3)], [path("M56 70h34m9 0h41M61 76h63","none",artWarm,2)],"code-lines","screen"),
 "hapus-bg-video":stage([...screen(35,26,77,59),...tile(117,39,46,49,lav),path("M118 50h44m-44 10h44m-44 10h44m-30-28v44m13-44v44","none",steel,1)], [aRound(141,56,7,melon,artWarm),path("M129 77q3-16 12-16 7 0 11 16z",mint,artWarm)],"cover-wipe","screen"),
 "video-ke-gif":stage([...screen(36,24,68,53),...imagePlate(117,44,52,33),aRect(123,39,46,7,lav,steel,2)], [path("M165 31q-25-16-51 2m6-9-6 9 10-1m-8 56q24 16 48-1m-8 0 8 0-4 7","none",artWarm,2.4)],"cover-flip","screen"),
 "kompres-pdf":stage([...page(76,15,49,70,melon),...lines(85,44),path("M60 78h78v10H60z",slate,steel)], [clampArt(100,53)],"resize-arrow","paper"),
 "pdf-ke-word":stage([...page(36,19,52,70,melon),...page(111,29,52,58,clay),...lines(120,54,32,4)], [arrow(89,49),path("M123 41h19","none",artWarm,2.8)],"pdf-page","paper"),
 "word-ke-pdf":stage([...page(30,28,54,56,clay),...lines(37,52,31,4),...page(116,16,53,76,melon)], [arrow(92,66),path("M126 43h31m-28 7h17","none",artWarm,2)],"pdf-page","paper"),
 "pdf-ke-jpg":stage([...page(35,18,52,67,melon),...lines(43,46,23,3),...imagePlate(103,34,63,50,mint)], [arrow(85,71),path("M113 86h44","none",artWarm,2)],"cover-lift","paper"),
 "excel-ke-pdf":stage([...sheet(34,22,49,59),...page(116,28,48,57,melon),...lines(124,53,23,3)], [arrow(88,65),path("M43 48h30","none",artWarm,2)],"pdf-page","paper"),
 "pdf-ke-excel":stage([...page(36,30,46,57,melon),...sheet(116,17,50,66)], [arrow(86,49),path("M91 65l3 3m4 4 3 3m4 4 3 3","none",artWarm,2)],"pdf-page","paper"),
 "ppt-ke-pdf":stage([...screen(30,27,65,42,melon),path("M48 75h31m-16-7v14","none",steel,2),...page(115,20,52,68,melon),...lines(124,51,31,3)], [arrow(93,56)],"pdf-page","paper"),
 "pdf-ke-ppt":stage([...page(32,16,48,70,melon),...lines(41,43,24,4),...screen(106,38,67,44,lav)], [arrow(79,62),path("M126 88h29m-14-5v12","none",artWarm,2)],"cover-lift","screen"),
 "perbaiki-pdf":stage([...page(65,16,58,76,melon),path("M89 25l-8 23 20 8-12 23","none",artAccent,2.6)], [path("M110 76l26-29m-3-8 1 8 8 0m-29 18 7 7","none",artWarm,4),check(130,79)],"cover-glow","paper"),
 "ocr-pdf":stage([...page(68,17,64,76,mint),...lines(79,44,35,5),frameGuide], [path("M42 56h115","none",artWarm,3),aRound(143,56,3,melon,artWarm)],"cover-scan","paper"),
 "pdf-ke-pdfa":stage([...page(62,18,59,70,melon),aRect(109,53,50,36,gold,artAccent,3)], [path("M112 62h43m-32 8h22","none",artWarm,2),check(126,80)],"pdf-page","paper"),
 "pdf-ke-markdown":stage([...page(39,24,48,68,melon),...tile(104,31,60,48,slate)], [path("M115 45h34m-28-6-3 14m10-14-3 14m-8 10h27m-27 7h17","none",artWarm,2),arrow(80,65)],"code-lines","grid"),
 "edit-pdf":stage([...page(67,16,61,74,melon),...lines(76,43,36,5)], [path("M111 68l27-31 8 7-28 31-10 3z",gold,artWarm),path("M129 46l8 7","none",slate,2)],"cover-shift","paper"),
 "bandingkan-pdf":stage([...page(39,20,47,67,melon),...page(114,20,48,67,lav),...lines(47,43,26,4),...lines(123,45,28,4)], [path("M86 62h28m-11-10-8 20M49 74h23m51-18h25","none",artWarm,2.5)],"cover-wipe","paper"),
 "kunci-pdf":stage([...page(61,14,61,76,melon),...lines(70,43)],lock(106,55),"cover-lift","paper"),
 "buka-kunci-pdf":stage([...page(55,22,58,68,lav),...lines(64,44,25,4),path("M130 84h19","none",steel,2)], lock(117,49,true),"cover-lift","paper"),
 "samarkan-pdf":stage([...page(68,15,63,77,melon),...lines(76,44,41,6),aRect(76,60,43,7,slate,slate,1)], [aRect(80,46,37,7,slate,artWarm,1),path("M134 69l13-13","none",artWarm,3.5)],"cover-wipe","paper"),
 "terjemahkan-pdf":stage([...page(45,20,54,68,mint),...lines(53,49,28,4),aRect(105,36,54,33,lav,artAccent,4),path("M112 66v12l12-12","none",artAccent,2)], [path("M114 46q6 10 17 3m-7-7 4 15m9 4 6-14 6 14m-10-5h8","none",artWarm,2)],"cover-shift","paper"),
 "ringkas-pdf":stage([...page(35,17,50,68,melon),...lines(42,44,30,5),...page(120,38,42,44,mint),...lines(126,58,21,2)], [path("M82 43l17 11v10l13 8V55l11-12z",gold,artWarm),path("M89 44h26","none",artInk,1.5)],"resize-arrow","paper"),
 "laporan-pkl":stage([...page(55,19,60,70,mint),...lines(64,50,36,4),aRect(113,53,42,27,gold,artAccent,4)], [path("M125 53v-8h17v8m-28 11h39","none",artWarm,2),check(71,76)],"cover-lift","paper"),
 "template-ppt":stage([...screen(70,20,82,52,lav),...tile(43,61,51,28,mint),...tile(101,64,56,24,melon)], [path("M109 76l10-7 13 9m-81-9h23m-23 7h16","none",artWarm,2.4)],"cover-flip","screen"),
 "parafrase":stage([...page(43,21,57,69,lav),...lines(51,46,32,4),...page(109,34,53,53,mint)], [path("M118 56h21m-21 8h30m-25 8h24","none",artWarm,2),arrow(88,56)],"code-lines","paper"),
 "srt-vtt":stage([...tile(35,43,57,31,clay),...tile(108,26,57,56,lav),...lines(43,54,34,2),...lines(116,39,34,4)], [arrow(86,68),path("M114 66h41","none",artWarm,3)],"code-lines","screen"),
 "thumbnail-youtube":stage([...screen(35,23,128,66,melon),...imagePlate(72,39,62,41,clay)], [frameGuide,path("M139 31l13 3","none",artWarm,3)],"cover-lift","screen"),
 "unduh-tiktok":stage([...screen(52,19,43,60,lav),...screen(93,30,42,60,clay),aRect(121,69,37,22,mint,artAccent,4)], [path("M139 46v28m-9-9 9 9 9-9M127 83h24","none",artWarm,2.5)],"cover-drop","screen"),
 "cek-hak-cipta":stage([aRound(74,52,33,slate,steel),aRound(74,52,20,clay,artAccent),aRound(74,52,5,gold,artWarm),shield(112,44)], [check(121,60),path("M44 41c5-11 15-17 28-18","none",artWarm,2)],"cover-glow","mesh"),
 "voiceover":stage([...tile(40,34,119,47,lav),aRect(84,21,28,42,clay,artAccent,14),path("M77 55q0 22 21 22 20 0 20-22m-20 23v10m-13 1h26","none",steel,2)], [wave(46,59),wave(121,47),path("M92 34h12m-12 7h12","none",artWarm,2)],"cover-glow","mesh"),
 "undangan-digital":stage([...page(77,15,56,61,lav),...envelope(54,49,92,41,melon)], [path("M98 51l5-8 5 8-5 8z",gold,artWarm),path("M63 31h12m-6-6v12m71-8h12m-6-6v12","none",artWarm,2)],"cover-lift","paper"),
 "animasi-teks":stage([...tile(39,30,123,54,lav),path("M73 68l19-28 19 28m-30-9h23m12-12h22","none",artAccent,3)], [path("M51 40h14m-17 11h14m-12 12h15m62 4h24","none",artWarm,2)],"cover-shift","screen"),
 "animasi":stage([path("M43 79l58-23 56 23-56 17z",slate,steel),path("M78 63V39l22-12 23 12v24l-23 12z",lav,artAccent),path("M100 51l23-12m-45 0 22 12v24","none",artAccent,1.6)], [path("M61 53a39 22 0 0 1 75-4m-7-7 7 7-8 1","none",artWarm,2.5),aRound(138,64,5,gold,artWarm)],"cover-flip","mesh"),
 "transisi":stage([...imagePlate(40,28,72,53,clay),...imagePlate(88,34,72,53,lav)], [path("M70 54h60m-9-8 9 8-9 8m-23-26v35","none",artWarm,2.5)],"cover-wipe","glass"),
 "aset-transparan":stage([...tile(52,24,95,62,slate),path("M55 39h89m-89 13h89m-89 13h89m-71-38v54m18-54v54m18-54v54m18-54v54","none",steel,1)], [path("M75 65q16-35 37-29t17 28q-26 12-54 1z","#76d7d470",artWarm,2)],"cover-glow","grid"),
 "ebook-flipbook":stage([path("M43 33q30-16 57 2 29-18 57-2v50q-31-11-57 7-25-18-57-7z",lav,artAccent,2),path("M100 37v50m-48-38q21-6 40 3m-40 9q21-6 40 3","none",artAccent,2)], [path("M102 37q19 0 32-19 3 26 22 40-29-9-54 29z",gold,artWarm,2)],"pdf-page","paper"),
 "cv":stage([...page(66,15,70,77,lav),aRound(88,44,9,clay,artAccent),path("M77 64q0-10 11-11 10 1 11 11z",mint,artAccent),...lines(105,40,22,4)], [path("M79 76h45","none",artWarm,2),check(115,75)],"pdf-page","paper"),
 "surat":stage([...page(91,16,58,59,lav),...lines(100,40,33,3),...envelope(47,47,77,43,clay)], [path("M70 74h27m-15-8h12","none",artWarm,2.5)],"cover-lift","paper"),
 "lamaran":stage([...tile(39,27,122,58,clay),path("M52 58h94","none",artAccent,2),aRound(64,58,7,mint,artAccent),aRound(100,58,7,mint,artAccent),aRound(136,58,7,slate,artAccent)], [check(57,57),path("M89 74h23m15 0h18","none",artWarm,2.2)],"cover-shift","grid"),
 "lowongan":stage([...page(49,16,66,76,lav),...lines(61,42,39,5),aRect(118,52,36,29,mint,artAccent,4)], [...search(121,51),path("M134 50v-5h9v5","none",artWarm,2)],"cover-scan","glass"),
 "mockup":stage([path("M44 79l57-18 55 18-55 17z",slate,artAccent),path("M72 30l26-13 30 14v41l-29 14-27-14z",lav,artAccent),path("M72 31l27 13 29-13m-29 13v42","none",artAccent,2)], [path("M79 42l13 7v18l-13-6zm27 8 14-8v11l-14 8z",gold,artWarm,1.6)],"cover-flip","glass"),
 "studio":stage([path("M34 81l66-21 65 21-65 15z",slate,artAccent),...tile(82,42,36,36,lav),path("M53 25l18 11-8 12-18-11zm94 0-18 11 8 12 18-11z",clay,artAccent)], [path("M61 44l24 13m53-13-22 13M52 70h13m71 0h12","none",artWarm,2.6)],"cover-glow","screen"),
 "dieline":stage([path("M77 19h47v19h27v31h-27v20H77V69H49V38h28z",mint,artAccent),path("M77 38h47v31H77z","none",slate,1.5),path("M78 31h44m15 9v27M77 77h47M64 39v28","none",steel,1)], [path("M100 24v59m-38-29h76","none",artWarm,2),aRound(99,54,4,gold,artWarm)],"cover-fold","grid")
});

const toolArt=Object.freeze({
 "shiro-status":[[aRect(56,24,88,62,"#55409d"),aRound(100,55,23,"#886edc")],[aPath("M100 31Q104 51 124 55Q104 59 100 79Q96 59 76 55Q96 51 100 31Z",artInk,2,"#ffffff")]],
 "json-csv":[[aRect(37,30,50,54,"#3e4775"),aRect(108,25,60,62,"#256050")],[aPath("M58 41l-12 15 12 15m8-30 12 15-12 15M110 42h56m-56 15h56m-56 15h56M128 26v60m20-60v60",artInk,3)]],
 "baris-unik":[[aRect(49,20,90,72,"#235966"),aRect(60,12,90,72,"#504577")],[aPath("M71 30h63M71 45h48M71 60h33m12 5 8 8 22-24",artInk,4)]],
 "daftar-tugas":[[aRect(62,18,76,81,"#4d384a"),aRect(83,11,34,14,"#d69c55")],[aPath("M70 40l5 5 10-10m-15 23 5 5 10-10m-15 23 5 5 10-10M94 41h34M94 59h34M94 77h34",artInk,3)]],
 ...extraArt,
 "cover-makalah":[[aRect(65,13,70,85,"#293f55"),aPath("M98 13h37v31z",artInk,2),aPath("M75 48h50m-44 31h38m-32 7h26",artInk,3)],[aRound(100,62,9,"#6c4e43",artWarm),aPath("m95 62 4 4 6-7",artWarm,2)]],
 "rubrik":[[aRect(43,22,114,63,"#3e324e"),aPath("M51 39h98m-98 15h98m-98 15h98M77 31v46m23-46v46m23-46v46",artInk,2),aRect(101,55,20,13,"#765034")],[aPath("m104 62 5 4 8-8",artWarm,3),aRound(143,80,12,"#5c4057",artWarm),aText(143,85,"%",10,artWarm)]],
 "pas-foto":[[aRect(64,13,72,86,"#193547"),aRect(77,24,46,60,"#405576"),aRound(100,44,10,artWarm),aPath("M83 73c1-18 33-18 34 0z",artAccent,2,artAccent)],[aPath("M78 34v-9h9m26 0h9v9m0 41v9h-9m-26 0h-9v-9",artWarm,2),aText(100,94,"3×4",9,artWarm)]],
 "rute-perjalanan":[[
  aPath("M27 68 101 31l72 40-71 34z","#253c5c",2,"#182b44"),
  aPath("M27 68v12l75 30v-5z","none",0,"#172438"),
  aPath("M102 105v5l71-33v-6z","none",0,"#101d33"),
  aPath("M29 67 101 33l71 38-70 33z","#70a6ae",1.4,"#325e75"),
  aPath("M29 67l30-17 34 15-17 15-15 2z","#8aab86",1.2,"#466a64"),
  aPath("M98 33l61 29-19 13-18-8 4-7-35-13z","#7d9b8a",1.2,"#51736f"),
  aPath("M83 84l18-7 17 5m-44 9 11-5m25 3 16 1m-29 8 15-6m14-14 12 4","#83bcca",1.4),
  aPath("M43 64l7-6 7 2m7 8 10 1m29-26 10 4m23 10 10 5","#b5bc81",1.2),
  aPath("M45 67V51l10-5 8 4v16l-9 5z","none",0,"#283f57"),
  aPath("M45 51l10-5 8 4-9 5z","none",0,"#a4bfcb"),
  aPath("M45 51l9 4v16l-9-4z","none",0,"#6487a0"),
  aPath("M48 56l2 1m-2 4 2 1m7-6 3-2m-3 7 3-2","#f4db98",1.2),
  aPath("M65 74V63l7-3 7 4v8l-7 4z","none",0,"#493f5b"),
  aPath("M63 64l9-8 9 7-8 4z","none",0,"#e59b78"),
  aPath("M138 53V34l9-4 9 4v16l-9 5z","none",0,"#3c5267"),
  aPath("M138 34l9-4 9 4-9 5z","none",0,"#b0d0ce"),
  aPath("M138 34l9 5v16l-9-2z","none",0,"#749696"),
  aPath("M141 42l3 1m-3 4 3 1m7-6 3-1m-3 7 3-1","#fff1ae",1.4),
  aPath("M153 65V55l8-4 7 5v5l-7 7z","none",0,"#66516c"),
  aPath("M151 55l10-7 9 6-9 5z","none",0,"#eab597"),
  aRound(76,78,1.6,"#ffeeaf","none"),
  aPath("M76 80v4m-2 2 2-2 2 2","#efd39c",1.3),
  aPath("M103 78l12 4-6 3-9-3z","none",0,"#e3a78e"),
  aPath(aRouteArc,"#0e2336",6),aPath(aRouteArc,artWarm,2.3),
  aRound(148,40,4,"#394958",artWarm)
 ],[aRound(54,68,6,"#613c35","#ffe6ad"),aRound(54,68,2.8,"#ff9e65","none")],"route-marker"],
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

let coverModelId=0;
const coverFinishes=Object.freeze({
 paper:{top:"#745f88",side:"#3c3053",glow:"#f5cb9f",grain:"#f7e0b8",shape:"M24 87 117 74l56 13-93 17z"},
 mesh:{top:"#386578",side:"#263850",glow:"#79e9da",grain:"#b7ecfd",shape:"M28 94 83 74l90 9-49 22z"},
 screen:{top:"#3e597e",side:"#283750",glow:"#a9c6ff",grain:"#b3e8ff",shape:"M23 91 66 75h106l-39 25z"},
 grid:{top:"#485c78",side:"#26364f",glow:"#afd2e2",grain:"#c0d9ff",shape:"M28 94 50 77l123 4-23 17z"},
 glass:{top:"#486c7f",side:"#273b52",glow:"#b5f1e5",grain:"#c6f9ef",shape:"M25 87 74 75l102 9-55 20z"}
});
function svgPart(tag,attrs={},parent){
 const n=document.createElementNS(ns,tag);
 for(const [key,value] of Object.entries(attrs))n.setAttribute(key,value);
 if(parent)parent.append(n);
 return n;
}
function buildCoverStage(svg,material,slug){
 const finish=coverFinishes[material],id="ary-cover-model-"+ ++coverModelId;
 const defs=svgPart("defs",{},svg);
 const gradient=(tag,suffix,attrs,stops)=>{
  const g=svgPart(tag,{id:id+suffix,...attrs},defs);
  for(const [offset,color,opacity] of stops)svgPart("stop",{offset,"stop-color":color,"stop-opacity":opacity},g);
 };
 gradient("linearGradient","-base",{x1:0,y1:0,x2:"100%",y2:"100%"},[[0,finish.glow,.55],[.38,finish.top,1],[1,finish.side,1]]);
 gradient("linearGradient","-light",{x1:"14%",y1:0,x2:"79%",y2:"100%"},[[0,"#efffff",.6],[.22,finish.glow,.21],[.55,"#082035",0],[1,"#071427",.65]]);
 gradient("radialGradient","-bloom",{cx:"50%",cy:"50%",r:"50%"},[[0,finish.glow,.7],[1,finish.glow,0]]);
 const ref=suffix=>"url(#"+id+suffix+")";
 const pat=svgPart("pattern",{id:id+"-texture",width:8,height:8,patternUnits:"userSpaceOnUse"},defs);
 const line=(d,opacity=.42)=>svgPart("path",{d,fill:"none",stroke:finish.grain,"stroke-width":.65,opacity},pat);
 if(material==="paper"){line("M-1 2l3-3M0 8l8-8m-2 10 4-4",.65);}
 if(material==="mesh"){svgPart("circle",{cx:2,cy:2,r:1,fill:finish.grain,opacity:.72},pat);svgPart("circle",{cx:6,cy:6,r:1,fill:finish.grain,opacity:.54},pat);}
 if(material==="screen")line("M0 2h8M0 6h8",.65);
 if(material==="grid")line("M0 0h8v8",.75);
 if(material==="glass")line("M-2 8 8-2m-2 12 4-4",.52);
 const stage=svgPart("g",{"data-cover-layer":"stage"},svg);
 let seed=0;for(const x of slug)seed=(seed*33+x.charCodeAt(0))>>>0;
 const propX=29+(seed%24), reverse=seed%2===0;
 svgPart("ellipse",{cx:103,cy:92,rx:80,ry:16,fill:"#000817",opacity:.5},stage);
 svgPart("ellipse",{cx:reverse?75:129,cy:45,rx:77,ry:45,fill:ref("-bloom"),opacity:.42},stage);
 svgPart("path",{d:finish.shape,fill:finish.side,stroke:"#101827","stroke-width":2,transform:"translate(0 4)"},stage);
 svgPart("path",{d:finish.shape,fill:ref("-base"),stroke:finish.glow,"stroke-width":.85},stage);
 svgPart("path",{d:finish.shape,fill:ref("-texture"),opacity:.52},stage);
 const prop=svgPart("g",{"data-cover-layer":"props",transform:reverse?"translate(200 0) scale(-1 1)":"translate(0 0)",opacity:.82},stage);
 const add=(d,attrs)=>svgPart("path",{d,...attrs},prop);
 const metal={fill:finish.top,stroke:finish.glow,"stroke-width":.8,"stroke-linejoin":"round"};
 if(material==="paper"){
  add("M"+propX+" 83l13-4 12 4-13 5z",metal);
  add("M"+(propX+2)+" 84l11 3 10-3m-21 2 10 3 10-3",{fill:"none",stroke:finish.grain,"stroke-width":.7});
 }else if(material==="screen"||material==="grid"){
  add("M"+propX+" 85l14-5 11 4-14 5z",metal);
  for(let i=0;i<3;i++)svgPart("circle",{cx:propX+5+i*4,cy:85-i,r:.8,fill:finish.glow},prop);
 }else{
  add("M"+propX+" 86l8-9 10 3 2 6-10 5z",metal);
  add("M"+(propX+8)+" 77l2 14m-2-14 10 3-8 7",{fill:"none",stroke:finish.grain,"stroke-width":.65});
 }
 return ref;
}
function coverVolumes(group,ref){
 const surfaces=[...group.children].filter(n=>{
  const fill=n.getAttribute("fill");
  if(!fill||fill==="none"||fill==="currentColor"||fill.length===9)return false;
  const tag=n.tagName.toLowerCase();
  return tag==="rect"?Number(n.getAttribute("width"))*Number(n.getAttribute("height"))>=100:
   tag==="circle"?Number(n.getAttribute("r"))>=6:tag==="path"&&(n.getAttribute("d")||"").length>=14;
 });
 if(!surfaces.length){
  const contour=[...group.children].filter(n=>["path","rect","circle"].includes(n.tagName.toLowerCase())&&n.getAttribute("stroke")!=="none");
  if(!contour.length)return;
  const edges=svgPart("g",{"data-cover-layer":"depth",transform:"translate(2.2 3.1)",opacity:.9});
  group.prepend(edges);
  for(const face of contour){const rim=face.cloneNode(false);rim.removeAttribute("class");rim.setAttribute("stroke","#0b1727");rim.setAttribute("fill","none");edges.append(rim);}
  return;
 }
 // SVG faces share the original silhouette; the lower edge, light and grain move
 // together with the subject rather than painting the entire tile.
 const depths=svgPart("g",{"data-cover-layer":"depth",transform:"translate(2.2 3.1)",opacity:.94});
 group.prepend(depths);
 for(const face of surfaces){
  const clone=(fill,opacity,parent=group)=>{
   const piece=face.cloneNode(false);
   piece.removeAttribute("class");piece.removeAttribute("opacity");
   piece.setAttribute("fill",fill);piece.setAttribute("stroke","none");piece.setAttribute("opacity",opacity);
   if(parent===group)face.after(piece);else parent.append(piece);
   return piece;
  };
  clone("#091527",1,depths);
  clone(ref("-light"),.72);
  clone(ref("-texture"),.26);
 }
}

function decorate(tile,title,category,slug){
 if(tile.classList.contains("ary-cover-tile"))return;
 const kind=kindFor(title,category), cover=document.createElement("span");
 cover.className="ary-tool-cover";cover.dataset.coverKind=kind;
 const scene=Object.prototype.hasOwnProperty.call(toolArt,slug)?toolArt[slug]:null;
 if(scene){
  cover.dataset.coverScene=slug;
  cover.dataset.coverMaterial=scene[3]||({PDF:"paper",Sekolah:"paper",Guru:"paper",Gambar:"glass",Video:"screen",Motion:"mesh",Ebook:"paper"})[category]||"grid";
 }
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
 if(scene){
  const finish=buildCoverStage(svg,cover.dataset.coverMaterial,slug);
  cover.dataset.coverModel="layered";
  const subject=document.createElementNS(ns,"g"),detail=document.createElementNS(ns,"g");
  subject.setAttribute("class","ary-cover-subject");subject.setAttribute("data-cover-part","subject");
  detail.setAttribute("class","ary-cover-detail");
  const motion=scene[2]||({paper:"pdf-page",screen:"cover-shift",mesh:"cover-glow",glass:"cover-lift",grid:"code-lines"})[cover.dataset.coverMaterial];
  detail.setAttribute("data-cover-part",motion||"detail");
  appendShapes(subject,scene[0]);appendShapes(detail,scene[1]);coverVolumes(subject,finish);coverVolumes(detail,finish);svg.append(subject,detail);
 }else{appendShapes(svg,scenes[kind]||scenes.code);}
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
