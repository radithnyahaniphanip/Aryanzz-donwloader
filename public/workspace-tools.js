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
for(const card of cards()){
 const icon=card.querySelector(".ico");if(!icon)continue;
 const key=card.dataset.v1ltOpen||card.dataset.panel||"guide";
 const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
 svg.setAttribute("viewBox","0 0 32 32");svg.setAttribute("aria-hidden","true");svg.setAttribute("fill","none");svg.setAttribute("stroke","currentColor");svg.setAttribute("stroke-width","1.65");svg.setAttribute("stroke-linecap","round");svg.setAttribute("stroke-linejoin","round");svg.innerHTML=artwork[key]||artwork.guide;icon.append(svg);
}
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
  const searchMatch=!query||card.textContent.toLowerCase().includes(query);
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
  const icon=document.createElement("span");icon.className="ary-lab-catalog-icon";icon.setAttribute("aria-hidden","true");const sign=document.createElement("span");sign.textContent=groupIcon[item.group]||"⌘";const initials=document.createElement("small");initials.textContent=item.title.split(/\s+/).filter(Boolean).map(w=>w[0]).slice(0,3).join("").toUpperCase();icon.append(sign,initials);icon.style.setProperty("--lab-hue",String((groupColors[item.group]||195)+(labCatalog.indexOf(item)%10)*3));
  const copy=document.createElement("span");const title=document.createElement("b"),desc=document.createElement("small");title.textContent=item.title;desc.textContent=item.desc;copy.append(title,desc);
  const arrow=document.createElement("span");arrow.textContent="›";arrow.setAttribute("aria-hidden","true");button.append(icon,copy,arrow);fragment.append(button);
 }
 labGrid.append(fragment);
 labGrid.addEventListener("click",event=>{const button=event.target.closest("[data-lab-id]");if(!button)return;const id=button.dataset.labId;if(!labCatalog.some(t=>t.id===id))return;window.ARYANZZWorkspaceNavigation?.openRoute("lab-"+id,"push");});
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
back.append(arrow,label);backbar.append(crumb,back);root.insertBefore(backbar,root.firstChild);
function syncBackbar(){
 const active=root.querySelector(":scope > .panel.active:not(.all-tools-panel)");
 backbar.hidden=!active||document.body.dataset.view!=="tool";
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
const gridObserver=new MutationObserver(apply);
gridObserver.observe(grid,{childList:true,subtree:true});
window.ARYANZZToolsWorkspace=Object.freeze({apply,syncBackbar});
apply();
})();