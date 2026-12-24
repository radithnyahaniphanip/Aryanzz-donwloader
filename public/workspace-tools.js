(()=>{"use strict";
const root=document.getElementById("toolsArea");
const input=root?.querySelector("#toolSearch");
const grid=root?.querySelector("#toolGrid");
const filters=root?.querySelector("#toolFilters");
const empty=root?.querySelector("#toolEmpty");
const meta=root?.querySelector("#toolResultsMeta");
const labSection=root?.querySelector("#aryLabCatalog"),labGrid=root?.querySelector("#aryLabCatalogGrid");
const labCatalog=window.ARYANZZToolbox100?.catalog||[];
if(!root||!input||!grid||!filters)return;
root.dataset.workspace="tools";
let category="all";
function cards(){return [...grid.querySelectorAll(".tool")]}
/* Draw original, tool-specific vector illustrations; no remote art or CDN. */
const rect=(x,y,w,h,r=2)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
const circ=(x,y,r)=>`<circle cx="${x}" cy="${y}" r="${r}"/>`;
const path=d=>`<path d="${d}"/>`;
const film=rect(4,6,24,20,3)+path("M9 6v20m14-20v20M4 12h5m-5 8h5m14-8h5m-5 8h5");
const file=path("M8 3h11l6 6v20H8zM19 3v7h6");
const person=circ(16,10,5)+path("M6 28v-2a10 10 0 0 1 20 0v2");
const photo=rect(4,6,24,20,3)+circ(11,13,3)+path("m5 24 8-8 5 5 4-4 5 5");
const shield=path("M16 3 27 7v10c0 6-5 10-11 13C10 27 5 23 5 17V7z");
const wave=path("M3 16h4l3-8 5 17 5-19 4 10h5");
const artwork={
 guide:rect(4,5,24,22,3)+path("M16 5v22M8 10h4m-4 5h4m8-5h4m-4 5h4"),
 avatarStudio:circ(16,16,12)+circ(11,14,1.6)+circ(21,14,1.6)+path("M11 21q5 4 10 0M6 8q10-7 20 0"),
 aiStudio:path("M16 2c0 9 5 14 14 14-9 0-14 5-14 14 0-9-5-14-14-14 9 0 14-5 14-14z")+circ(26,6,3),
 worldChat:circ(12,13,8)+path("M6 21v5l6-5m7-8c6-3 11 3 9 8l1 5-5-2m-15-11h7m-3-3v6"),
 privacy:shield+rect(11,14,10,8,2)+path("M13 14v-3a3 3 0 0 1 6 0v3"),
 speed:path("M5 23a12 12 0 1 1 22 0M6 16h3m14 0h3M16 5v3m0 13 7-8")+circ(16,21,2),
 checker:rect(3,4,26,24,3)+path("M3 10h26M9 19l4 4 9-9"),
 linkBypass:path("M13 6h-4a6 6 0 0 0 0 12h6m4 8h4a6 6 0 0 0 0-12h-6m-7 2 12 0m-6-7 7 7-7 7"),
 heart:rect(3,9,26,19,3)+circ(16,18,6)+path("m9 9 3-5h8l3 5"),
 members:circ(12,9,4)+circ(24,11,3)+path("M3 25v-2a9 9 0 0 1 18 0v2m1-7a6 6 0 0 1 7 6"),
 membership:path("m3 8 6 7 7-12 7 12 6-7-3 17H6zM6 29h20"),
 mediaStudio:rect(3,5,26,22,3)+path("m12 11 10 5-10 5zM3 23h26"),
 queue:path("M4 7h20m-20 8h20m-20 8h12m4-4 6 4-6 4"),
 editor:film+path("m13 11 8 5-8 5z"),
 motionStudio:rect(3,4,26,24,3)+path("M3 20h26m-20 4h4m4 0h8M7 10h12l-3 6h-9z"),
 musicFinder:circ(12,13,8)+path("m18 19 10 10M10 16v-7l6-2v6")+circ(8,17,2)+circ(14,14,2),
 audioStudio:film+path("M17 19v-9l6-2v8")+circ(14,20,2.5)+circ(20,18,2.5),
 history:rect(5,5,22,23,3)+path("M10 5v23m5-17h7m-7 5h7m-7 5h4"),
 waQuoteTools:rect(3,3,26,23,5)+path("M8 26v4l6-4M8 10h16M8 16h10"),
 toolbox100:rect(3,8,26,20,3)+rect(10,3,12,5)+path("M3 16h26m-15-2h4v5h-4z"),
 emoteStudio:circ(16,16,12)+circ(12,13,1.8)+circ(21,13,1.8)+path("M10 20q6 7 12 0m-1-16v5m-2-3 4 4"),
 imageTools:photo+path("M26 3v6m-3-3h6"),
 pdfTools:file+path("M11 14h11m-11 5h11m-11 5h7"),
 codeToApk:rect(9,3,14,26,3)+path("m14 11-4 5 4 5m4-10 4 5-4 5"),
 qrTools:rect(3,3,10,10,0)+rect(19,3,10,10,0)+rect(3,19,10,10,0)+path("M19 19h5v5h5v5h-10v-5m-12-17h2v2H7zm16 0h2v2h-2z"),
 securityTools:rect(5,13,22,16,3)+path("M10 13V8a6 6 0 0 1 12 0v5")+circ(16,20,2)+path("M16 22v3"),
 gradientStudio:rect(3,5,26,22,4)+path("M7 23 23 9m-12 14L27 9M5 17l8-8"),
 fileHash:file+path("M12 13h10m-10 7h10m-5-9-4 12m9-12-4 12"),
 colorStudio:circ(16,16,12)+circ(10,12,2)+circ(18,9,2)+circ(23,15,2)+circ(11,21,2)+path("M20 25c-4 3-6-2-1-4"),
 profile:person+path("M25 4v8m-4-4h8"),
 owner:shield+path("m10 15 4 4 8-9"),
 "video-metadata":film+path("M12 12h8m-8 5h8m-8 5h5"),
 "video-frame":photo+path("M3 12V3h9m17 9V3h-9M3 20v9h9m17-9v9h-9"),
 "video-sheet":rect(3,4,12,10)+rect(17,4,12,10)+rect(3,18,12,10)+rect(17,18,12,10)+path("m7 7 5 2-5 2zm14 14 5 2-5 2z"),
 "image-exif":photo+path("M20 14h10m-5-5v10"),
 "image-palette":rect(3,5,26,22,4)+path("M9 5v22m6-22v22m6-22v22"),
 "image-blur":photo+path("M5 11h22M5 15h22M5 19h22M5 23h22"),
 "image-sticker":path("M16 3a13 13 0 0 1 13 13l-12 13A13 13 0 1 1 16 3zm1 26v-9a4 4 0 0 1 4-4h8")+path("M9 10v4m8-4v4m-8 5q4 4 8 0"),
 "file-zip":file+path("M14 3v4h3v4h-3v4h3v4h-3v4h3v4"),
 "file-rename":file+path("m12 23 2-6L25 6l4 4-11 11-6 2z"),
 "file-duplicates":rect(9,8,19,21)+rect(4,3,19,21)+path("M9 10h8m-8 6h8"),
 "file-split":file+path("M3 16h26m-6-5 5 5-5 5"),
 "file-csv":rect(3,4,26,24,3)+path("M3 12h26M3 20h26M12 4v24m9-24v24"),
 "dev-jwt":path("M11 4H7v7l-4 5 4 5v7h4m10-24h4v7l4 5-4 5v7h-4m-9-13h8m-4-4v8"),
 "dev-regex":rect(3,7,26,18,3)+path("M18 10v12m-5-9 10 6m-10 0 10-6")+circ(8,21,1.3)
};

/* Original ARYANZZ artwork restored from feat/aryanzz-tool-cover-inner-motion-20261210.
   Keep the catalog and routing from the current release; only reuse vector scene data. */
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
const aText=(x,y,label,size=19,fill=artInk)=>["text",{x,y,fill,"font-size":size,"font-family":"system-ui, sans-serif","font-weight":750,"text-anchor":"middle"},label];
const aPage=(x=65,y=17,w=68,h=76)=>[
 aPath("M"+x+" "+y+"h"+(w-16)+"l16 16v"+(h-16)+"h-"+w+"z",artInk,2,artPaper),
 aPath("M"+(x+w-16)+" "+y+"v16h16",artInk,2)
];
const aPhoto=(x=42,y=24)=>[aRect(x,y,110,62),aPath("M"+(x+8)+" "+(y+52)+"l31-24 18 13 15-13 29 24",artInk,3),aRound(x+84,y+17,5,artWarm,artWarm)];
const aLines=(x,y,lengths,color=artInk)=>lengths.map((w,i)=>aPath("M"+x+" "+(y+10*i)+"h"+w,color,2));
const aRouteArc="M54 68c20 15 31-9 48-7 17 2 18-20 46-21";
const toolArt=Object.freeze({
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

const actualScenes={
 worldChat:[[aRound(83,52,34,"#1e4565"),aPath("M49 52h68M59 32q25 17 48 0M59 72q25-17 48 0M83 18c-23 21-23 48 0 68 23-20 23-47 0-68z",artAccent,2)],[aRect(112,38,55,36,"#4b5079",artWarm,9),aPath("M123 74l-6 10 14-10",artWarm,2),...aLines(122,50,[33,25],artWarm)]],
 waQuoteTools:[[aRect(62,13,76,86,"#254754"),aRect(70,24,60,62,"#173142")],[aRect(76,34,39,13,artAccent,"none",5),aRect(89,53,33,13,artWarm,"none",5),aRect(76,72,31,8,"#a3c7d0","none",4)]],
 heart:[[aRect(32,32,135,56,"#2d4b60"),aRect(53,19,38,15,"#47627a")],[aRound(100,60,23,"#16304c",artWarm),aRound(100,60,15,"#435d77",artAccent),aRound(100,60,7,artAccent,artAccent),aRound(150,41,4,artWarm,artWarm)]],
 queue:[[aRect(37,20,126,74),...Array.from({length:3},(_,i)=>aRect(47,31+i*19,104,13,"#354f6d","none",3))],[aPath("m52 37 5 4 7-8m-12 23 5 4 7-8",artAccent,2),aPath("M72 37h66m-66 19h49m-49 19h31",artWarm,3)]],
 linkBypass:[[aRect(31,31,57,45),aRect(112,31,57,45,"#31586b"),aRound(60,54,11,"#405e79"),aRound(140,54,11,"#497f81")],[aPath("M80 54h41m-7-8 7 8-7 8",artWarm,4)]],

 "video-metadata":[[aRect(30,22,140,70),aPath("M31 38h139m-127-9h12m9 0h12",artInk,2),aRect(42,47,54,33,"#4a5177"),aPath("m60 55 20 9-20 9z",artInk,1,artInk)],[aText(133,53,"1080",12,artWarm),aText(133,67,"FPS",11,artAccent),aPath("M107 78h48",artWarm,3)]],
 "video-frame":[[...aPhoto(44,24),aPath("M45 87h110m-84-4h18",artAccent,2)],[aPath("M55 39v-9h12m64 9v-9h-12M55 71v9h12m64-9v9h-12",artWarm,3),aRound(98,86,4,artWarm,artWarm)]],
 "video-sheet":[[...Array.from({length:6},(_,i)=>aRect(33+(i%3)*46,24+Math.floor(i/3)*33,40,27,["#335e79","#4c4b7c","#3a777a","#355274","#79604a","#635480"][i],artInk,3))],[...Array.from({length:6},(_,i)=>aPath("m"+(38+i%3*46)+" "+(44+Math.floor(i/3)*33)+" 9-8 7 5 7-8 8 11",artWarm,1.5))]],
 "image-exif":[[aRect(37,29,78,57,"#34485e"),aRound(76,54,17,"#12273d",artAccent),aRound(76,54,10,"#415771"),aRect(104,21,56,70)],[...aLines(114,40,[35,27,29],artWarm),aPath("M116 73h30",artAccent,3)]],
 "image-palette":[[...aPhoto(27,19)],[...["#e8a577","#c9c4f4","#58a4a0","#223d65","#df7279"].map((c,i)=>aRect(42+i*25,72,23,23,c,"none",4))]],
 "image-blur":toolArt["sensor-gambar"],
 "image-sticker":[[aRect(38,20,124,72,"#2e4359",artInk,8),...Array.from({length:12},(_,i)=>aRect(44+i%6*19,27+Math.floor(i/6)*29,19,29,i%2?"#405873":"#23384d","none",0))],[aPath("M100 28l12 23 26 4-19 18 4 25-23-12-23 12 4-25-19-18 26-4z",artInk,5,"#f4bc63"),aText(100,69,"★",15,"#643f53")]],
 "file-zip":[[aRect(36,33,128,59,"#345066"),aRect(47,20,48,15,"#45667e"),aPath("M36 51h128",artInk,2)],[aPath("M100 35v7h7v7h-7v7h7v7h-7v7h7v7",artWarm,3),aRect(93,77,20,9,artWarm,"none",3)]],
 "file-rename":[[...aPage(44,20,56,73),...aPage(97,24,58,69),aText(72,60,"OLD",12),aText(126,62,"NEW",12,artAccent)],[aPath("M81 75h41m-8-8 8 8-8 8",artWarm,3)]],
 "file-duplicates":[[...aPage(45,22,60,68),...aPage(86,27,60,68),...aLines(58,52,[28,27]),...aLines(99,57,[28,27])],[aRound(147,76,15,"#315967",artWarm),aText(147,82,"=",19,artWarm)]],
 "file-split":[[aRect(35,27,60,61),aText(65,61,"FILE",12),aRect(116,21,44,30),aRect(116,60,44,30)],[aText(138,41,"1",14,artWarm),aText(138,80,"2",14,artWarm),aPath("M95 57l18-20m-18 20 18 20",artAccent,3)]],
 "file-csv":[[aRect(31,22,138,72),aPath("M31 39h138m-138 18h138m-138 18h138M73 22v72m49-72v72",artInk,2)],[aRect(35,42,34,12,"#60a7a6","none",2),aRect(77,60,41,12,"#8f7fbb","none",2),aRect(126,78,39,12,artWarm,"none",2)]],
 "dev-jwt":[[aRect(23,26,154,60),aText(100,41,"JWT",15),...["#76cecf","#a5a2ed","#e6b16d"].map((c,i)=>aRect(35+i*45,46,40,21,c,"none",3))],[aText(54,60,"HDR",9,"#12273d"),aText(99,60,"DATA",9,"#12273d"),aText(144,60,"SIG",9,"#12273d"),aPath("M42 77h115",artWarm,2)]],
 "dev-regex":[[aRect(28,22,144,69),aText(100,43,"/ (.*) /g",19,artAccent),aPath("M43 55h113m-113 14h92m-92 14h112",artInk,3)],[aRect(65,49,37,10,artWarm,"none",3),aRect(111,63,25,10,"#82cfc5","none",3)]],
 guide:[[...aPage(45,23,54,69),...aPage(100,23,54,69),...aLines(56,48,[29,30,24]),...aLines(111,48,[30,27,22])],[aPath("M100 24v66",artWarm,4),aText(100,95,"?",18,artWarm)]],
 checker:[[aRect(35,20,130,70),aPath("M35 38h130",artInk,2),aRound(45,29,3,artWarm),aRound(55,29,3,artAccent),...aLines(46,52,[60,45,55])],[aRound(137,66,17,"#32665b",artAccent),aPath("m128 66 7 6 11-12",artWarm,4)]],
 qrTools:toolArt["qr-code"],securityTools:toolArt["generator-password"],gradientStudio:[[aRect(36,27,128,62),...["#7c67bc","#a16ca2","#d7808d","#f0b67c"].map((c,i)=>aRect(43+i*29,34,29,48,c,"none",2))],[aRound(54,75,4,"#fff",artWarm),aRound(147,40,4,"#fff",artWarm)]],
 fileHash:[[...aPage(62,20,73,70),...aLines(73,45,[43,43]),aPath("M76 73h45",artAccent,3)],[aText(102,65,"SHA",14,artWarm),aText(102,87,"256",11,artWarm)]],
 speed:[[aRound(100,56,39,"#21364b"),aPath("M68 73a34 34 0 0 1 64 0m-64-14 7 3m6-26 5 6m14-19v8m14 5-5 6m17 18 6-3",artInk,2)],[aPath("M100 73l19-24",artWarm,4),aRound(100,73,5,artWarm,artWarm)]],
 audioStudio:toolArt["video-ke-mp3"],editor:toolArt["video-clipper"],imageTools:[[...aPhoto(36,23)],[aPath("M136 24v63m-17-15h35m-35-32h35",artWarm,3),aRound(144,40,4,artWarm,artWarm),aRound(128,72,4,artAccent,artAccent)]],
 pdfTools:[[...aPage(51,18,66,75),...aLines(64,45,[38,32,40]),aRect(113,40,46,42,"#554f75")],[aText(136,65,"PDF",13,artWarm),aPath("M116 72h40",artAccent,2)]],
 motionStudio:[[aRect(34,22,132,72),aRect(47,33,106,31,"#344e74"),aPath("m85 38 19 10-19 10z",artWarm,1,artWarm)],[...["#6bc9c1","#8e81d0","#e9ac76"].map((c,i)=>aRect(48+i*13,69+i*7,85-i*13,5,c,"none",1))]],
};
const groupKind={"Text Editing":"text","Text Analysis":"text","Data & Documents":"pdf","Encoding & Developer":"code","Math & Numbers":"calc","Date & Time":"motion","Color & Design":"photo","Web & Validation":"code","File & Data":"archive","Creative & Content":"kinetic"};
const labAlias={"uppercase":"ubah-huruf","lowercase":"ubah-huruf","title-case":"ubah-huruf","word-count":"penghitung-kata","character-count":"hitung-karakter","json-format":"format-json","base64-encode":"base64-teks","base64-decode":"base64-teks","url-encode":"url-encoder","url-decode":"url-encoder","slug-generator":"generator-slug","csv-to-json":"csv-ke-json","password-generator":"generator-password","age-calculator":"kalkulator-umur","roman-converter":"angka-romawi","lorem-generator":"lorem-ipsum","gradient-generator":"pengambil-warna","jwt-decode":"dev-jwt","regex-tester":"dev-regex","sha256-text":"fileHash"};
function makeArtwork(key,title,category,labItem){
 const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
 svg.setAttribute("viewBox","0 0 200 112");svg.setAttribute("aria-hidden","true");svg.setAttribute("focusable","false");
 const kind=labItem?groupKind[labItem.group]||kindFor(title,category):kindFor(title,category);
 const alias=labItem?labAlias[labItem.id]:key,art=actualScenes[alias]||toolArt[alias];
 const shapes=(parent,items)=>{for(const [tag,attrs,label] of items){const node=document.createElementNS(ns,tag);for(const [name,value] of Object.entries(attrs))node.setAttribute(name,value);if(label)node.textContent=label;parent.append(node);}};
 const subject=document.createElementNS(ns,"g"),detail=document.createElementNS(ns,"g");subject.setAttribute("class","ary-cover-subject");detail.setAttribute("class","ary-cover-detail");detail.setAttribute("data-cover-part",art?.[2]||"detail");
 if(art){shapes(subject,art[0]);shapes(detail,art[1]);}
 else{shapes(subject,scenes[kind]||scenes.code);
  const bg=document.createElementNS(ns,"rect");for(const [k,v] of Object.entries({x:139,y:70,width:47,height:32,rx:7,fill:"#132637",stroke:artWarm,"stroke-width":1.5}))bg.setAttribute(k,v);detail.append(bg);
  if(labItem){const initials=labItem.title.split(/\s+/).filter(Boolean).map(w=>w[0]).slice(0,3).join("").toUpperCase();shapes(detail,[aText(162,90,initials,13,artWarm)]);}
  else{const badge=document.createElementNS(ns,"g");badge.setAttribute("transform","translate(150 73) scale(.78)");badge.setAttribute("fill","none");badge.setAttribute("stroke",artWarm);badge.setAttribute("stroke-width","2");badge.setAttribute("stroke-linejoin","round");badge.setAttribute("stroke-linecap","round");badge.innerHTML=artwork[key]||artwork.guide;detail.append(badge);}
 }
 if(labItem&&art){const badge=aRect(144,82,42,23,"#132637",artWarm,4),initials=labItem.title.split(/\s+/).filter(Boolean).map(w=>w[0]).slice(0,3).join("").toUpperCase();shapes(detail,[badge,aText(165,98,initials,11,artWarm)]);}
 svg.setAttribute("data-art-key",labItem?"lab-"+labItem.id:key);svg.append(subject,detail);return {svg,kind};
}
const coverFrom=(key,title,category,labItem)=>{
 const cover=document.createElement("span");cover.className="ary-tool-cover";cover.setAttribute("aria-hidden","true");const asset=makeArtwork(key,title,category,labItem);cover.dataset.coverKind=asset.kind;cover.dataset.coverScene=labItem?"lab-"+labItem.id:key;cover.append(asset.svg);window.ARYANZZModelCovers?.enhance(cover,key,labItem);return cover;
};
window.ARYANZZToolArtwork=Object.freeze({makeCover:coverFrom});
for(const card of cards()){
 const icon=card.querySelector(".ico");if(!icon)continue;
 const key=card.dataset.v1ltOpen||card.dataset.panel||"guide";
 card.dataset.toolGlyph=icon.textContent.trim();
 const scene=makeArtwork(key,card.querySelector("b")?.textContent,card.dataset.category);
 icon.classList.add("ary-tool-cover");icon.dataset.coverKind=scene.kind;icon.dataset.coverScene=key;icon.setAttribute("aria-hidden","true");icon.append(scene.svg);window.ARYANZZModelCovers?.enhance(icon,key);
}

// Upgrade the existing functional headers only. Preserve all inputs, status,
// membership gates and dedicated Creator/AI/personal workspaces.
const premiumHeaders={
 avatarStudio:[".ary-studio-header",""],speed:[".speed-heading",".speed-heading-icon"],checker:[".v677-feature-hero",".v677-feature-logo"],heart:[".v677-feature-hero",".v677-feature-logo"],
 linkBypass:[".v93-bypass-hero",".v93-bypass-mark"],pdfTools:[".v677-feature-hero",".v677-feature-logo"],qrTools:[".v677-feature-hero",".v677-feature-logo"],securityTools:[".v677-feature-hero",".v677-feature-logo"],
 gradientStudio:[".v677-feature-hero",".v677-feature-logo"],fileHash:[".v677-feature-hero",".v677-feature-logo"],queue:[".v677-feature-hero",".v677-feature-logo"],
 imageTools:[".image-studio-heading",".image-studio-mark"],codeToApk:[".ary-apk-header",".ary-apk-brandicon"],waQuoteTools:[".waq-hero",".waq-mark"],
 colorStudio:[".ary-theme-hero",".ary-theme-orb"],musicFinder:[".music-head",".music-head-mark"],audioStudio:[".audio-studio-head",".audio-studio-mark"],mediaStudio:[".media-studio-hero",".media-studio-orb"]
};
function upgradeMainHeader(panelId){
 const target=premiumHeaders[panelId],panel=document.getElementById(panelId);
 if(!target||!panel)return;const header=panel.querySelector(target[0]);
 if(!header||header.querySelector(".ary-premium-main-art"))return;
 const card=cards().find(c=>c.dataset.panel===panelId);if(!card)return;
 const cover=coverFrom(panelId,card.querySelector("b")?.textContent,card.dataset.category);cover.classList.add("ary-premium-main-art");
 const mark=target[1]&&header.querySelector(target[1]);
 const directCopy=[...header.children].filter(el=>el!==mark);
 if(directCopy.length>1){
  const copy=document.createElement("div");copy.className="ary-premium-main-copy";
  directCopy.forEach(el=>copy.append(el));header.prepend(copy);
 }
 if(mark){mark.replaceChildren(cover);mark.classList.add("ary-premium-main-mark");}
 else header.append(cover);
 header.classList.add("ary-premium-main-header");panel.classList.add("ary-premium-main-panel");
 if(!header.classList.contains("v677-feature-hero"))panel.querySelector(":scope>.v677-feature-hero")?.classList.add("ary-premium-duplicate");
}
document.addEventListener("aryanzz:panel-opened",event=>{const panelId=event.detail?.panelId;upgradeMainHeader(panelId);requestAnimationFrame(()=>upgradeMainHeader(panelId));});
document.addEventListener("DOMContentLoaded",()=>{for(const id of Object.keys(premiumHeaders))upgradeMainHeader(id);},{once:true});
function updateFilterCounts(items){
 filters.querySelectorAll("[data-tool-filter]").forEach(button=>{
  const key=button.dataset.toolFilter||"all";
  const count=key==="lab"?labCatalog.length:key==="all"?items.length:items.filter(card=>card.dataset.category===key).length;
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
  const searchText=[card.querySelector("b")?.textContent,card.querySelector("small")?.textContent,card.dataset.category].join(" ").toLowerCase();
  const searchMatch=!query||searchText.includes(query);
  const show=categoryMatch&&searchMatch;
  card.hidden=!show;
  if(show){
   card.style.setProperty("--i",String(Math.min(visible,14)));
   card.classList.add("ary-tool-visible");
   visible++;
  }else card.classList.remove("ary-tool-visible");
 });
 const showLab=category==="lab"||(category==="all"&&!!query);
 let labCount=0;
 if(labGrid&&labSection){
  labGrid.querySelectorAll("[data-lab-id]").forEach(button=>{
   const match=showLab&&(!query||button.dataset.search.includes(query));
   button.hidden=!match;if(match)labCount++;
  });
  labSection.hidden=!labCount;
  const heading=labSection.querySelector("h3");if(heading)heading.textContent=labCount+" alat lokal";
 }
 updateFilterCounts(items);
 if(empty){empty.hidden=visible+labCount>0;empty.textContent=query?"Tidak ada alat yang cocok. Coba kata kunci lain.":"Belum ada alat pada kategori ini."}
 if(searchClear)searchClear.hidden=!query;
 if(meta)meta.textContent=category==="lab"?labCount+" alat lokal tersedia":query?visible+" ruang kerja · "+labCount+" alat lokal":category==="all"?visible+" ruang kerja · "+labCatalog.length+" alat lokal":visible+" alat dalam kategori ini";
}
// The 100 local tools are real functions, independently searchable without
// pretending that each has a separate top-level panel or counting duplicate cards.
if(labGrid){
 const groupIcon={"Text Editing":"Aa","Text Analysis":"≡","Data & Documents":"⇄","Encoding & Developer":"{ }","Math & Numbers":"∑","Date & Time":"◷","Color & Design":"◈","Web & Validation":"✓","File & Data":"⌘","Creative & Content":"✦"};
 const groupColors={"Text Editing":172,"Text Analysis":213,"Data & Documents":192,"Encoding & Developer":261,"Math & Numbers":42,"Date & Time":205,"Color & Design":326,"Web & Validation":145,"File & Data":31,"Creative & Content":286};
 const fragment=document.createDocumentFragment();
 for(const item of labCatalog){
  const button=document.createElement("button");button.type="button";button.className="ary-lab-catalog-card";button.dataset.labId=item.id;button.dataset.search=(item.title+" "+item.desc+" "+item.group+" "+item.id).toLowerCase();
  const icon=document.createElement("span");icon.className="ary-lab-catalog-icon";icon.setAttribute("aria-hidden","true");const sign=document.createElement("span");sign.textContent=groupIcon[item.group]||"⌘";const initials=document.createElement("small");initials.textContent=item.title.split(/\s+/).filter(Boolean).map(w=>w[0]).slice(0,3).join("").toUpperCase();icon.append(coverFrom("lab-"+item.id,item.title,"utility",item));icon.style.setProperty("--lab-hue",String((groupColors[item.group]||195)+(labCatalog.indexOf(item)%10)*3));
  const copy=document.createElement("span");const title=document.createElement("b"),desc=document.createElement("small");title.textContent=item.title;desc.textContent=item.desc;copy.append(title,desc);
  const arrow=document.createElement("span");arrow.textContent="›";arrow.setAttribute("aria-hidden","true");button.append(icon,copy,arrow);fragment.append(button);
 }
 labGrid.append(fragment);
 labGrid.addEventListener("click",event=>{const button=event.target.closest("[data-lab-id]");if(!button)return;const id=button.dataset.labId;if(!labCatalog.some(t=>t.id===id))return;location.assign("https://aryanzz-tools.aryanz.workers.dev/tools/lab-"+id);});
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
const searchClear=root.querySelector("#aryToolSearchClear");
searchClear?.addEventListener("click",()=>{input.value="";apply();input.focus();});

// Keyboard shortcuts: / focuses tool search; Escape clears search or resets category.
document.addEventListener("keydown",event=>{
 if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey)return;
 const target=event.target;
 const editing=target instanceof HTMLElement&&(target.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
 if(event.key==="/"&&!editing&&!root.hidden&&!root.querySelector("#allTools")?.hidden){event.preventDefault();input.focus();input.select();return;}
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
const mark=document.createElement("span");mark.className="ary-tools-identity-mark";mark.setAttribute("aria-hidden","true");mark.textContent="✦";
const current=document.createElement("strong");current.textContent="RUANG ALAT";
const kind=document.createElement("span");kind.className="ary-tools-identity-kind";kind.textContent="WORKSPACE";
crumb.append(brand,slash,mark,current,kind);
const back=document.createElement("button");
back.type="button";back.className="ary-tools-back";back.dataset.panel="allTools";
back.setAttribute("aria-label","Kembali ke daftar semua alat");
const arrow=document.createElement("span");arrow.setAttribute("aria-hidden","true");arrow.textContent="←";
const label=document.createElement("span");label.textContent="Semua alat";
back.append(arrow,label);
const controls=document.createElement("div");controls.className="ary-tools-back-controls";
const standalone=document.createElement("a");standalone.className="ary-tool-standalone-link";standalone.target="_blank";standalone.rel="noopener noreferrer";standalone.setAttribute("aria-label","Buka alat ini di tab baru");standalone.title="Buka alat ini di tab baru";standalone.hidden=true;standalone.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 5h6v6m0-6-9 9"/><path d="M19 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>';
controls.append(standalone,back);backbar.append(crumb,controls);root.insertBefore(backbar,root.firstChild);
function syncBackbar(){
 const active=root.querySelector(":scope > .panel.active:not(.all-tools-panel)");
 backbar.hidden=!active||document.body.dataset.view!=="tool";
 const slug=String(document.body.dataset.aryToolSlug||"");
 const direct=slug&&/^[a-z0-9-]+$/.test(slug)&&document.body.dataset.view==="tool";
 standalone.hidden=!direct;
 if(direct)standalone.href=(slug.startsWith("lab-")||active?.id==="v1LightTools"?"https://aryanzz-tools.aryanz.workers.dev":"")+"/tools/"+slug;
 else standalone.removeAttribute("href");
 const title=document.body.dataset.aryToolTitle||active?.querySelector("h1,h2,h3")?.textContent?.trim()||"RUANG ALAT";
 // The observer covers this backbar too. Replacing identical text nodes
 // would schedule another observer batch forever and stall route startup.
 const icon=document.body.dataset.aryToolIcon||"✦";
 const identity=document.body.dataset.aryToolIdentity||"WORKSPACE";
 if(current.textContent!==title)current.textContent=title;
 if(mark.textContent!==icon)mark.textContent=icon;
 if(kind.textContent!==identity)kind.textContent=identity;
}
const panelObserver=new MutationObserver(syncBackbar);
panelObserver.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:["class"]});
syncBackbar();
document.addEventListener("aryanzz:panel-opened",syncBackbar);

const seenCovers=new WeakSet(),activeCovers=new Map();
if("IntersectionObserver" in window){
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 const clear=()=>{for(const [cover,timer] of activeCovers){clearTimeout(timer);delete cover.dataset.coverMotion;}activeCovers.clear();};
 const observer=new IntersectionObserver(entries=>{for(const e of entries){const cover=e.target;if(!e.isIntersecting||e.intersectionRatio<.3||seenCovers.has(cover)||document.hidden||reduced.matches||document.documentElement.dataset.aryaEffects!=="full"||document.body.dataset.motion!=="on")continue;seenCovers.add(cover);cover.dataset.coverMotion="once";activeCovers.set(cover,setTimeout(()=>{delete cover.dataset.coverMotion;activeCovers.delete(cover)},900));observer.unobserve(cover);}},{threshold:[.3]});
 const watch=()=>{document.querySelectorAll(".ary-tool-cover[data-cover-scene]").forEach(c=>{if(!seenCovers.has(c))observer.observe(c);});};
 document.addEventListener("aryanzz:panel-opened",()=>{clear();watch();});document.addEventListener("visibilitychange",()=>{if(document.hidden)clear();else watch();});reduced.addEventListener?.("change",()=>{clear();watch();});window.addEventListener("aryanzz:visual-effects-changed",()=>{clear();watch();});watch();
}
const gridObserver=new MutationObserver(apply);
gridObserver.observe(grid,{childList:true,subtree:true});
window.ARYANZZToolsWorkspace=Object.freeze({apply,syncBackbar});
apply();
})();