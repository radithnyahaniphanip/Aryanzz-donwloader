/* Aryanzz original, purpose-specific animated micro-scenes.
 * Static examples are decorative and never represent a user's real data.
 * Only an activated tool animates; scrolling, filtering, hover and direct visits stay still.
 */
(()=>{"use strict";
const main={
guide:["page","01","02"],avatarStudio:["avatar","R15","✓"],aiStudio:["spark","?","✦"],worldChat:["chat","Halo","Hai"],privacy:["lock","•••","✓"],speed:["meter","42","86"],checker:["scan","URL","200"],linkBypass:["link","↗","URL"],heart:["camera","REC","●"],members:["avatar","+","✓"],membership:["medal","✦","VIP"],mediaStudio:["video","▶","MP4"],queue:["queue","1 · 2","✓"],editor:["cut","00:12","00:06"],motionStudio:["motion","●","↗"],musicFinder:["wave","♪","⌕"],audioStudio:["wave","WAV","MP3"],history:["page","12:30","✓"],waQuoteTools:["chat","“Halo”","✓"],toolbox100:["grid","10","100"],emoteStudio:["spark","☺","★"],imageTools:["image","4:3","1:1"],pdfTools:["page","PDF","✓"],codeToApk:["code","{ }","APK"],qrTools:["qr","URL","QR"],securityTools:["lock","•••","✓"],gradientStudio:["swatch","A","B"],fileHash:["code","FILE","a93f"],colorStudio:["swatch","#AB9","#EAC"],profile:["avatar","Aa","✓"],owner:["medal","★","✓"],"video-metadata":["video","1080p","24fps"],"video-frame":["image","00:01","PNG"],"video-sheet":["grid","▶","▦"],"image-exif":["camera","ISO","100"],"image-palette":["swatch","RGB","HEX"],"image-blur":["image","▦","•••"],"image-sticker":["spark","PNG","★"],"file-zip":["page","3 FILE","ZIP"],"file-rename":["page","a.jpg","b.jpg"],"file-duplicates":["page","A · A","A"],"file-split":["page","10 MB","5 + 5"],"file-csv":["grid","CSV","TAB"],"dev-jwt":["lock","JWT","JSON"],"dev-regex":["code","a.*","✓"]
};
const lab={
"uppercase":["type","hello","HELLO"],"lowercase":["type","HELLO","hello"],"title-case":["type","hello world","Hello World"],"sentence-case":["type","halo dunia.","Halo dunia."],"trim-lines":["type","· halo ·","halo"],"remove-blank-lines":["page","A · · B","A · B"],"sort-lines":["page","C A B","A B C"],"reverse-lines":["page","1 2 3","3 2 1"],"unique-lines":["page","A A B","A B"],"slug-generator":["type","Halo Dunia","halo-dunia"],
"word-count":["meter","3 kata","003"],"character-count":["meter","Aryanzz","007"],"line-count":["page","A / B / C","3 baris"],"sentence-count":["page","A. B.","2 kalimat"],"paragraph-count":["page","¶ · ¶","2 blok"],"reading-time":["clock","200 kata","1 mnt"],"keyword-density":["meter","4 / 20","20%"],"extract-emails":["scan","teks @","a@b.id"],"extract-urls":["link","teks ↗","https://…"],"duplicate-words":["type","aku aku","aku"],
"json-formatter":["code",'{"a":1}',"{ … }"],"json-minifier":["code","{  …  }","{…}"],"json-validator":["code","JSON","✓"],"json-sort-keys":["code","z · a · b","a · b · z"],"csv-to-json":["grid","CSV","JSON"],"json-to-csv":["grid","JSON","CSV"],"csv-to-tsv":["grid","A,B","A ⇥ B"],"tsv-to-csv":["grid","A ⇥ B","A,B"],"markdown-to-text":["type","**halo**","halo"],"markdown-toc":["page","# Judul","• Judul"],
"base64-encode":["code","Hi","SGk="],"base64-decode":["code","SGk=","Hi"],"url-encode":["link","a b","a%20b"],"url-decode":["link","a%20b","a b"],"html-escape":["code","<b>","&lt;b&gt;"],"html-unescape":["code","&lt;b&gt;","<b>"],"jwt-decode":["lock","JWT","JSON"],"uuid-generator":["code","UUID","a93f…"],"regex-tester":["scan","[a-z]+","✓"],"regex-replace":["type","a-b-c","a_b_c"],
"percentage-calc":["meter","25 / 100","25%"],"average-calc":["meter","2 · 4 · 6","4"],"median-calc":["meter","1 · 4 · 9","4"],"stddev-calc":["meter","1 · 2 · 3","0.82"],"random-number":["spark","1 — 9","7"],"base-converter":["code","FF₁₆","255₁₀"],"binary-to-decimal":["code","1010","10"],"roman-numeral":["type","24","XXIV"],"prime-checker":["meter","17","PRIMA"],"gcd-lcm":["meter","6 · 9","3 · 18"],
"unix-timestamp":["clock","1700000000","14 Nov 23"],"date-difference":["clock","01 → 08","7 hari"],"add-days":["clock","12 + 7","19"],"age-calculator":["clock","2000-01-01","26 thn"],"weekday-finder":["clock","01 Jan 24","Senin"],"date-format-converter":["clock","2024-01-01","1 Jan 2024"],"duration-converter":["clock","5400 s","01:30:00"],"business-days":["clock","Sen–Jum","5 hari"],"timezone-formatter":["clock","12:00 UTC","19:00 WIB"],"countdown-calculator":["clock","12:00","00:30"],
"hex-to-rgb":["swatch","#FF8800","255 136 0"],"rgb-to-hex":["swatch","255 136 0","#FF8800"],"hsl-to-rgb":["swatch","30 100 50","255 136 0"],"contrast-ratio":["swatch","Aa","21:1"],"gradient-generator":["swatch","#F5B","#8AE"],"palette-generator":["swatch","●","●●●"],"random-color":["swatch","?","#E9AA63"],"box-shadow-generator":["image","□","◧"],"border-radius-generator":["image","□","▢"],"spacing-scale-generator":["meter","4 px","4 8 16"],
"url-validator":["link","https://","✓"],"email-validator":["scan","a@b.id","✓"],"ipv4-validator":["code","192.0.2.1","✓"],"domain-extractor":["link","https://…","example.id"],"query-string-parser":["code","?x=1","x: 1"],"query-string-builder":["code","x=1","?x=1"],"user-agent-parser":["scan","UA","Chrome"],"slug-validator":["type","halo-dunia","✓"],"password-strength":["lock","••••••••…","KUAT"],"password-generator":["lock","•••","A7!k…"],
"file-size-converter":["meter","1024 B","1 KB"],"filename-sanitizer":["page","a?.txt","a_.txt"],"extension-extractor":["page","a.png","PNG"],"mime-lookup":["page","PNG","image/png"],"sha256-text":["lock","halo","a93f…"],"text-file-splitter":["page","A B C D","AB / CD"],"text-file-joiner":["page","A · B","AB"],"csv-column-extractor":["grid","A B C","B"],"csv-row-filter":["grid","1 2 3","2"],"json-path-lookup":["code","user.name","Rani"],
"lorem-generator":["page","3","Lorem…"],"quote-generator":["chat","“","…”"],"hashtag-generator":["type","halo dunia","#halo #dunia"],"caption-formatter":["chat","teks","↵ teks"],"text-to-markdown-list":["page","A · B","• A  • B"],"text-to-csv-table":["grid","A / B","A,B"],"markdown-table-generator":["grid","A B","| A | B |"],"emoji-cleaner":["type","Halo ☀","Halo"],"remove-accents":["type","café","cafe"],"random-username-generator":["spark","Rani","Rani_72"]
};
const NS="http://www.w3.org/2000/svg";
function el(tag,attrs={},label){let e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(label!=null)e.textContent=label;return e}
const g=(attrs)=>el("g",attrs),path=(d,attrs={})=>el("path",{d,fill:"none",stroke:"currentColor","stroke-width":1.9,"stroke-linecap":"round","stroke-linejoin":"round",...attrs});
const rect=(x,y,w,h,rx,fill,attrs={})=>el("rect",{x,y,width:w,height:h,rx,fill,...attrs});
function label(x,y,txt,cl){const n=Array.from(txt).length,fs=n>10?8.4:n>7?9.6:11.3;return el("text",{x,y,"text-anchor":"middle",fill:"#fff5e8","font-size":fs,"font-family":"system-ui,sans-serif","font-weight":750,class:cl},txt)}
function artwork(kind,a,b){
 const svg=el("svg",{viewBox:"0 0 92 84",class:"ary-scene-micro","aria-hidden":"true",focusable:"false"});svg.append(rect(3,3,86,78,13,"#191719",{opacity:.91,stroke:"#fff2dc","stroke-opacity":.13}));
 const pic=g({class:"ary-scene-picture",color:"#f3d6a0",transform:"translate(0 1)"});
 const ink="#f7d6a4",cream="#f6f3ec",muted="#997f68";
 switch(kind){
 case "clock":{pic.append(el("circle",{cx:46,cy:25,r:13,fill:"#342d29",stroke:ink,"stroke-width":1.5}),path("M46 14v3m11 8h-3M46 36v-3m-11-8h3"),path("M46 25v-7",{class:"ary-scene-hand"}),path("M46 25l6 4",{stroke:cream}),el("circle",{cx:46,cy:25,r:2,fill:cream}));break}
 case "swatch":{["#f5a45a","#eece8f","#a99aaf","#88b5a0"].forEach((c,i)=>pic.append(rect(18+i*14,16,12,18,3,c,{class:"ary-scene-swatch",style:"--ary-scene-delay:"+i*110+"ms"})));break}
 case "meter":{for(let i=0;i<5;i++)pic.append(rect(23+i*10,34-(6+i*4),7,6+i*4,2,i===4?cream:ink,{class:"ary-scene-bar",style:"--ary-scene-delay:"+i*90+"ms"}));break}
 case "wave":{for(let i=0;i<9;i++){let h=[7,12,21,10,25,16,8,20,11][i];pic.append(rect(16+i*7,25-h/2,4,h,2,i%2?ink:cream,{class:"ary-scene-wave",style:"--ary-scene-delay:"+i*80+"ms"}))}break}
 case "image":case "camera":case "video":case "cut":{pic.append(rect(17,10,58,31,4,"#4c453c"),path("M20 35l13-13 11 9 8-12 20 16",{stroke:"#a9c3a8"}),el("circle",{cx:59,cy:18,r:4,fill:ink}),path("M17 18v-8h8M67 10h8v8M75 33v8h-8M25 41h-8v-8",{stroke:cream,class:"ary-scene-crop"}));if(kind==="video"||kind==="cut")pic.append(path("M42 20l9 5-9 5z",{fill:cream,stroke:cream}));if(kind==="camera")pic.append(el("circle",{cx:68,cy:15,r:3,fill:"#f7a08d",class:"ary-scene-pulse"}));break}
 case "scan":case "qr":{pic.append(rect(30,9,32,32,4,"#f5eddf"));for(let i=0;i<20;i++){let x=i%5,y=Math.floor(i/5);if((x*y+x+y)%3!==0)pic.append(rect(34+x*5,12+y*6,3,3,0,"#332a22"))}pic.append(rect(25,13,42,2,1,"#eac08b",{class:"ary-scene-scan"}));break}
 case "medal":{pic.append(path("M35 13l5 7h12l5-7 2 19H33z",{fill:"#b58b4e",stroke:ink}),path("M42 27l4 3 5-5",{stroke:cream}),path("M26 11v8m-4-4h8M67 19v8m-4-4h8",{class:"ary-scene-spark",stroke:ink}));break}
 case "lock":{pic.append(path("M39 20v-4a7 7 0 0 1 14 0v4"),rect(35,20,22,15,4,"#bd9561"),path("M46 25v5",{stroke:"#302923"}),path("M64 28l4 4 8-8",{stroke:cream,class:"ary-scene-pulse"}));break}
 case "chat":case "avatar":{pic.append(rect(16,12,39,20,8,"#8d795e"),rect(39,21,37,17,7,"#554e45",{class:"ary-scene-slide"}),path("M23 22h19m5 8h22",{stroke:cream}));if(kind==="avatar")pic.append(el("circle",{cx:46,cy:13,r:6,fill:ink}),path("M35 24q11-12 22 0",{stroke:cream}));break}
 case "link":{pic.append(path("M39 30l-3 3a7 7 0 0 1-10-10l9-9a7 7 0 0 1 10 0M53 20l3-3a7 7 0 0 1 10 10l-9 9a7 7 0 0 1-10 0M39 30l14-10",{class:"ary-scene-slide"}));break}
 case "grid":case "queue":{for(let i=0;i<6;i++)pic.append(rect(27+(i%3)*13,12+Math.floor(i/3)*13,10,10,2,i===4?cream:muted,{class:"ary-scene-swatch",style:"--ary-scene-delay:"+i*70+"ms"}));break}
 case "spark":case "motion":{pic.append(el("circle",{cx:46,cy:25,r:13,fill:"#463c31"}),path("M46 10l3 11 11 4-11 3-3 12-4-12-11-3 11-4z",{fill:ink,class:"ary-scene-spark"}),path("M66 12v7m-4-3h8M24 31v8m-4-4h8",{stroke:cream,class:"ary-scene-pulse"}));break}
 case "code":{pic.append(path("M32 17l-9 8 9 8M60 17l9 8-9 8m-8-19-12 22",{class:"ary-scene-slide"}));break}
 case "type":{pic.append(label(38,29,"Aa","ary-scene-type"),rect(56,17,2,17,1,ink,{class:"ary-scene-cursor"}));break}
 default:{pic.append(rect(30,9,32,32,4,"#6c5a47"),path("M38 17h15m-15 6h15m-15 6h10",{class:"ary-scene-slide",stroke:cream}),path("M55 33l3 3 7-7",{stroke:ink,class:"ary-scene-pulse"}))}
 }
 svg.append(pic);const sample=g({class:"ary-scene-samples"});
 sample.append(rect(7,44,78,15,5,"#35302b"),label(46,54.8,a,"ary-scene-before"),rect(7,64,78,14,5,"#5a4633"),label(46,74.7,b,"ary-scene-after"),path("M46 59v5m-2-2 2 2 2-2",{stroke:ink,"stroke-width":1.1,class:"ary-scene-arrow"}));svg.append(sample);return svg
}
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
let active=null,timer=0,pending="",pendingUntil=0;
function allowed(){return !reduced.matches&&!document.hidden&&document.documentElement.dataset.aryaEffects!=="reduced"&&document.body?.dataset.motion!=="off"}
function cleanup(){clearTimeout(timer);timer=0;if(active)delete active.dataset.scenePlay;active=null}
function known(key){return Object.hasOwn(main,key)||(key.startsWith("lab-")&&Object.hasOwn(lab,key.slice(4)))}
function visible(c){return c?.isConnected&&c.getClientRects().length>0&&!c.closest("[hidden],[inert]")}
function play(c){cleanup();if(!allowed()||!visible(c)||!c.dataset.semanticDetail)return false;active=c;c.dataset.scenePlay="once";timer=setTimeout(cleanup,2400);return true}
function attach(cover,key,item){
 if(!cover||cover.dataset.semanticDetail)return;
 const id=item?.id||String(key||"").replace(/^lab-/,""),isLab=!!item||String(key||"").startsWith("lab-"),scene=(isLab?lab:main)[id];
 if(!scene)return;
 cover.dataset.semanticDetail=isLab?"lab-"+id:id;cover.dataset.sceneKind=scene[0];cover.append(artwork(...scene));
}
function scan(node=document){if(node.matches?.(".ary-tool-cover[data-cover-scene]"))attach(node,node.dataset.coverScene);for(const c of node.querySelectorAll?.(".ary-tool-cover[data-cover-scene]")||[])attach(c,c.dataset.coverScene)}
// Cross-origin navigation carries only a public scene identifier. Strip the
// one-shot fragment immediately; reload, share and Back cannot replay it.
const marker=location.hash.match(/^#ary-scene=([a-zA-Z0-9-]{1,80})$/);
if(marker){try{history.replaceState(history.state,"",location.pathname+location.search)}catch{}if(known(marker[1])){pending=marker[1];pendingUntil=performance.now()+8000}}
function destination(url,cover,event){const key=cover?.dataset.semanticDetail||cover?.dataset.coverScene||"";if(!event?.isTrusted||!allowed()||!known(key))return url;const target=new URL(url,location.href);if(target.hash)return url;target.hash="ary-scene="+key;return target.href}
function landing(){
 if(!pending||performance.now()>pendingUntil){pending="";return}
 if(!allowed()){pending="";return}
 const standalone=document.body?.dataset.tool;
 const targetKey=standalone?(document.body.dataset.aryToolId||"lab-"+standalone):null;
 if(targetKey&&targetKey!==pending){pending="";return}
 const candidates=[...document.querySelectorAll(".ary-tool-cover[data-semantic-detail]")].filter(c=>c.dataset.semanticDetail===pending&&visible(c)&&!c.closest("#allTools,#catalog,#stageCatalog,#utilityCatalog"));
 if(!candidates.length)return;
 const c=candidates[0];pending="";play(c);
}
let raf=0;function scheduleLanding(){if(!pending||raf)return;raf=requestAnimationFrame(()=>{raf=0;landing()})}
function init(){scan();scheduleLanding();new MutationObserver(records=>{for(const r of records)for(const node of r.addedNodes)if(node.nodeType===1)scan(node);scheduleLanding()}).observe(document.body,{childList:true,subtree:true});
 document.addEventListener("click",e=>{
  if(!e.isTrusted||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const target=e.target.closest?.("#toolGrid .tool,#aryLabCatalogGrid [data-lab-id],.tile,.ary-tool-cover,.t100-card,[data-v1lt-open]");
  if(!target||target.closest("[hidden],[inert]")||target.matches(":disabled,[aria-disabled=true]"))return;
  const c=target.matches(".ary-tool-cover")?target:target.querySelector(".ary-tool-cover");if(c){play(c);const a=target.closest("a.tile[href]");if(a){const href=a.getAttribute("href"),next=destination(href,c,e);if(next!==href){a.href=next;setTimeout(()=>a.setAttribute("href",href),0)}}}
  // Same-document legacy cards may replace their selected hero asynchronously.
  if(target.matches(".t100-card,[data-v1lt-open]")){const key=target.dataset.toolId?"lab-"+target.dataset.toolId:target.dataset.v1ltOpen;if(key&&known(key)){pending=key;pendingUntil=performance.now()+1500;scheduleLanding()}}
 },true);
 document.addEventListener("aryanzz:panel-opened",()=>{cleanup();scheduleLanding()});document.addEventListener("visibilitychange",()=>{if(document.hidden){cleanup();pending=""}});window.addEventListener("pagehide",()=>{cleanup();pending=""});window.addEventListener("popstate",()=>{cleanup();pending=""});window.addEventListener("aryanzz:visual-effects-changed",()=>{if(!allowed()){cleanup();pending=""}else scheduleLanding()});reduced.addEventListener?.("change",()=>{if(reduced.matches){cleanup();pending=""}})
}
window.ARYANZZSemanticScenes=Object.freeze({attach,destination,counts:Object.freeze({main:Object.keys(main).length,lab:Object.keys(lab).length}),main:Object.freeze(main),lab:Object.freeze(lab)});
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
