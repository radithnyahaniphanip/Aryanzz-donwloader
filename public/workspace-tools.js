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
/* Independently rendered index of the public Avesa tool directory.
   No Avesa scripts, assets, iframes, forms, or authentication are loaded. */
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
/* Open the existing menu button, never bypass its routing or membership checks.
   These are equivalent workspaces, not a promise of feature-for-feature parity. */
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
const localTools=Object.freeze({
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
 "kompres-gambar":('[data-panel="imageTools"]'),"ubah-ukuran":('[data-panel="imageTools"]'),
 "konversi-gambar":('[data-panel="imageTools"]'),"sensor-gambar":('[data-v1lt-open="image-blur"]'),
 "video-ke-mp3":('[data-panel="audioStudio"]'),"video-clipper":('[data-panel="editor"]'),
 "jpg-ke-pdf":('[data-panel="pdfTools"]'),"qr-code":('[data-panel="qrTools"]'),
 "pengambil-warna":('[data-v1lt-open="image-palette"]'),"crop-putar":('[data-panel="imageTools"]'),
 ...Object.fromEntries(Object.keys(toolboxItems).map(slug=>[slug,toolbox]))
});
const groupItems=sections.flatMap(([group,items])=>items.map(([slug,title])=>({group,slug,title})));
const el=(tag,cls,label)=>{const node=document.createElement(tag); if(cls)node.className=cls;if(label)node.textContent=label;return node;};
const entry=el("button","tool ary-catalog-entry");
entry.type="button";
entry.dataset.category="utility";
entry.setAttribute("aria-controls","aryToolCatalog");
entry.setAttribute("aria-expanded","false");
entry.append(el("div","ico","☷"),el("b","","Katalog "+groupItems.length+" Alat"),el("small","","Gambar, video, PDF, sekolah, guru, animasi, dan lainnya."),el("span","v674-tool-category","PADANAN ARYANZZ + AVESA"));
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
 const note=el("p","muted","Padanan dibuka di Aryanzz. Tautan Avesa membuka situs lain dan mungkin meminta akun Google atau paket PRO.");
 const search=el("input","field");search.type="search";search.placeholder="Cari alat, misalnya kompres PDF";search.setAttribute("aria-label","Cari di katalog alat");
 const category=el("select","field");category.setAttribute("aria-label","Kategori katalog");
 ["Semua kategori",...sections.map(([name])=>name)].forEach((name,i)=>{const option=el("option","",name);option.value=i?name:"";category.append(option);});
 const controls=el("div","ary-catalog-controls");controls.append(search,category);
 const count=el("p","ary-tools-results-meta");count.setAttribute("role","status");
 const results=el("div","ary-catalog-results");
 const work=el("div","ary-catalog-work");work.hidden=true;
 function openLocal(item,tool){
  const form=el("form");
  const title=el("h4","",item.title);
  const fields=tool.fields.map(([label,options])=>{
   const wrap=el("label","",label);
   const input=el(options?"select":"input","field");
   if(options){for(const value of options){const option=el("option","",value);option.value=value;input.append(option);}}
   else{input.type="number";input.step="any";input.required=true;}
   wrap.append(input);form.append(wrap);return input;
  });
  const run=el("button","tag","Hitung");run.type="submit";
  const out=el("p");out.setAttribute("role","status");
  const back=el("button","tag","Tutup alat");back.type="button";
  const closeWork=()=>{work.hidden=true;work.replaceChildren();search.focus();};
  back.addEventListener("click",closeWork);
  form.addEventListener("submit",event=>{
   event.preventDefault();
   try{out.textContent=tool.run(fields.map(field=>field.value));}
   catch(error){out.textContent=error instanceof Error?error.message:"Masukan tidak dapat dihitung.";}
  });
  form.append(run,out,back);work.replaceChildren(title,form);work.hidden=false;fields[0].focus();
 }
 const close=el("button","tag","Tutup katalog");close.type="button";
 close.addEventListener("click",()=>{box.hidden=true;entry.setAttribute("aria-expanded","false");entry.focus();});
 box.append(heading,note,controls,count,work,results,close);
 grid.after(box);
 const normalize=value=>value.normalize("NFKD").replace(/\p{M}/gu,"").toLocaleLowerCase("id-ID").replace(/[^\p{L}\p{N}]+/gu," ").trim();
 function draw(){
  const terms=normalize(search.value).split(" ").filter(Boolean);
  const selected=category.value;
  const matches=groupItems.filter(item=>(!selected||item.group===selected)&&terms.every(term=>normalize(item.title+" "+item.slug+" "+item.group).includes(term)));
  const chunk=document.createDocumentFragment();
  for(const [label] of sections){
   const items=matches.filter(item=>item.group===label);
   if(!items.length)continue;
   const heading=el("h4","",label);
   const list=el("ul","ary-catalog-list");
   for(const item of items){
    const li=el("li","ary-catalog-card");
    const title=el("strong","",item.title);
    const actions=el("div","ary-catalog-actions");
    const local=localTools[item.slug];
    if(local){
     const button=el("button","tag","Gunakan di Aryanzz");
     button.type="button";
     button.setAttribute("aria-label","Gunakan di Aryanzz: "+item.title);
     button.addEventListener("click",()=>openLocal(item,local));
     actions.append(button);
    }
    const selector=native[item.slug];
    const original=selector?grid.querySelector(selector):null;
    if(original){
     const button=el("button","tag","Buka padanan Aryanzz");
     button.type="button";
     button.setAttribute("aria-label","Buka padanan Aryanzz: "+item.title);
     button.addEventListener("click",()=>{
      original.click();
      const id=toolboxItems[item.slug];
      if(id)document.querySelector('#toolbox100 [data-tool-id="'+id+'"]')?.click();
     });
     actions.append(button);
    }
    const link=el("a","",label==="Khusus"?"Avesa PRO ↗":"Buka Avesa ↗");
    link.href=item.slug==="ebook-flipbook"?"https://avesastudio.dev/#/ebook":"https://avesastudio.dev/alat/"+encodeURIComponent(item.slug);
    link.target="_blank";link.rel="noopener noreferrer";
    link.setAttribute("aria-label","Buka di Avesa Studio: "+item.title+(label==="Khusus"?" (PRO)":""));
    actions.append(link);
    li.append(title,actions);list.append(li);
   }
   chunk.append(heading,list);
  }
  results.replaceChildren(chunk);
  count.textContent=matches.length?matches.length+" dari "+groupItems.length+" alat":"Tidak ada alat yang cocok.";
 }
 search.addEventListener("input",draw);category.addEventListener("change",draw);
 draw();return box;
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
 if(/mp3|narasi|audio|musik|lagu/.test(t))return "audio";
 if(/pdf|ocr|tanda tangan/.test(t))return "pdf";
 if(/arsip|zip|rename|file|duplikat/.test(t))return "archive";
 if(/harga|ppn|kalkulator|diskon|konversi satuan|margin|terbilang|hitung/.test(t))return "calc";
 if(/foto|gambar|stiker|warna|svg/.test(t))return "photo";
 if(/\bkata\b|kapitalisasi|subtitle|teks|parafrase/.test(t))return "text";
 return fromCategory[category]||"code";
}
function decorate(tile,title,category,badge){
 if(tile.classList.contains("ary-cover-tile"))return;
 const kind=kindFor(title,category), cover=document.createElement("span");
 cover.className="ary-tool-cover";cover.dataset.coverKind=kind;
 cover.setAttribute("aria-hidden","true");
 const svg=document.createElementNS(ns,"svg");
 svg.setAttribute("viewBox","0 0 200 112");svg.setAttribute("focusable","false");
 for(const [tag,attrs] of scenes[kind]){
  const shape=document.createElementNS(ns,tag);
  for(const [key,value] of Object.entries(attrs))shape.setAttribute(key,value);
  svg.append(shape);
 }
 cover.append(svg);
 if(badge){const chip=document.createElement("span");chip.className="ary-cover-chip";chip.textContent=badge;cover.append(chip);}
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
   decorate(tile,tile.querySelector("strong")?.textContent,category,category);
  }
 }
}
const observer=new MutationObserver(refresh);
observer.observe(root,{subtree:true,childList:true});
refresh();
})();
