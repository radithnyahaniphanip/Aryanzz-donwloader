(()=>{
"use strict";
const $=s=>document.querySelector(s);
const dialog=$("#avatar-dialog"),tpl=$("#shiro-avatar-template");
if(!dialog||!tpl)return;
const characters={
 nebula:{name:"Nebula",core:"#e3e5ff",rim:"#7378f5",shadow:"#403ab8",light:"#ffffff",accent:"#a8c2ff",body:"M60 14C72 14 77 23 87 27C103 34 109 50 103 67C96 88 80 103 60 103C40 103 24 88 17 67C11 50 17 34 33 27C43 23 48 14 60 14Z",mark:"M73 26l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"},
 ombak:{name:"Ombak",core:"#bcfbf6",rim:"#31bcd9",shadow:"#126782",light:"#f1ffff",accent:"#70f8d3",body:"M59 13C72 29 102 48 102 72C102 93 84 104 60 104C36 104 18 92 18 72C18 58 27 45 39 34C50 24 54 19 59 13Z",mark:"M64 36c8-7 13-5 18-2-7 0-10 5-15 8l-3-6Z"},
 bara:{name:"Bara",core:"#ffe5ac",rim:"#f76f86",shadow:"#af3d7f",light:"#fff8ea",accent:"#ffc093",body:"M58 101C32 101 16 85 16 66C16 49 31 39 39 27C44 33 49 36 54 37C63 33 69 24 73 14C80 29 91 35 99 49C110 71 96 101 58 101Z",mark:"M71 28c6 10 3 14-3 19 2-6-2-9 3-19Z"}
};
const variants=window.ShiroVariants;
const character=id=>Object.hasOwn(characters,id)?characters[id]:variants?.get(id);
const faces={idle:"Siap mengobrol",attentive:"Menunggu pesan",working:"Sedang memproses",success:"Selesai",error:"Butuh perhatian",speaking:"Sedang membacakan"};
const key="shiro-character-v1",voiceKey="shiro-read-new-replies";
const autoplay=$("#avatar-autoplay");
let chosen="nebula",state="idle",timer=0,number=0,playing=null,preview=null,favoritesOnly=false;
const favoriteKey="shiro-avatar-favorites-v1",faves=new Set();
try{const list=JSON.parse(localStorage.getItem(favoriteKey)||"[]");if(Array.isArray(list))for(const id of list.slice(0,903))if(character(id))faves.add(id);}catch{}
try{const v=localStorage.getItem(key);if(character(v))chosen=v;}catch{}
function make(id){
 const c=character(id),svg=tpl.content.firstElementChild.cloneNode(true),n="shiro-avatar-"+(++number);
 if(c.motion){svg.classList.add("variant-art");svg.style.setProperty("--shiro-motion",c.motion);svg.style.setProperty("--shiro-period",c.period);}
 for(const k of ["core","rim","shadow","light","accent"])svg.style.setProperty("--"+k,c[k]);
 for(const e of svg.querySelectorAll("[id]")){const name=e.id;e.id=n+"-"+name;for(const ref of svg.querySelectorAll('[fill="url(#'+name+')"]'))ref.setAttribute("fill","url(#"+e.id+")");}
 svg.querySelector(".skin").setAttribute("d",c.body);
 svg.querySelector(".sigil").setAttribute("d",c.mark);
 return svg;
}
function refresh(){
 for(const host of document.querySelectorAll("[data-shiro-character]")){
  const id=host.dataset.shiroCharacter==="active"?chosen:host.dataset.shiroCharacter;
  if(character(id))host.replaceChildren(make(id));
 }
 for(const host of document.querySelectorAll("[data-reply-character]"))host.replaceChildren(make(chosen));
 renderPreview();
}
function set(next,restMs=0){
 if(!Object.hasOwn(faces,next))return;
 if(playing&&next!=="speaking")return;
 clearTimeout(timer);state=next;document.body.dataset.shiroExpression=next;
 $("#avatar-state").textContent=faces[next];
 if(restMs>0)timer=setTimeout(()=>set($("#prompt")?.value.trim()?"attentive":"idle"),restMs);
}
function focusPrompt(){
 if(state==="idle"||state==="attentive")set($("#prompt")?.value.trim()?"attentive":"idle");
}
const gallery=$("#variant-gallery"),filter=$("#variant-filter"),pageText=$("#variant-count"),previous=$("#variant-prev"),following=$("#variant-next"),random=$("#variant-random"),favoriteToggle=$("#variant-favorites");
const previewArt=$("#avatar-preview-art"),emotion=$("#avatar-emote"),favButton=$("#avatar-favorite"),applyButton=$("#avatar-apply"),previewStatus=$("#avatar-preview-status");
const perPage=24;let page=0,rendered=false;
function filtered(){
 if(!variants)return [];
 if(favoritesOnly)return [...faves];
 const family=filter?.value??"all";
 return family==="all"?Array.from({length:variants.total},(_,n)=>"v"+String(n).padStart(3,"0")):Array.from({length:60},(_,n)=>variants.id(Number(family),Math.floor(n/6),n%6));
}
function renderGallery(){
 if(!gallery||!filter||!variants)return;
 const ids=filtered(),last=Math.max(0,Math.ceil(ids.length/perPage)-1);
 page=Math.min(last,Math.max(0,page));
 const part=document.createDocumentFragment();
 for(const id of ids.slice(page*perPage,(page+1)*perPage)){
  const c=character(id),b=document.createElement("button"),thumbnail=document.createElement("span"),name=document.createElement("strong"),detail=document.createElement("small");
  b.type="button";b.dataset.chooseCharacter=id;b.setAttribute("aria-pressed",String((preview||chosen)===id));
  thumbnail.setAttribute("aria-hidden","true");thumbnail.append(make(id));
  name.textContent=c.name;detail.textContent=c.detail||"Karakter klasik";b.append(thumbnail,name,detail);part.append(b);
 }
 gallery.replaceChildren(part);pageText.textContent=ids.length?(page*perPage+1)+"–"+Math.min((page+1)*perPage,ids.length)+" dari "+ids.length:"0 favorit";$("#variant-empty").hidden=!!ids.length;random.disabled=!ids.length;
 previous.disabled=!page;following.disabled=page===last;rendered=true;
}
if(filter&&variants)for(const [i,name] of variants.families.entries()){const o=document.createElement("option");o.value=i;o.textContent=name;filter.append(o);}
filter?.addEventListener("change",()=>{page=0;renderGallery();});
favoriteToggle.addEventListener("click",()=>{favoritesOnly=!favoritesOnly;favoriteToggle.setAttribute("aria-pressed",String(favoritesOnly));filter.disabled=favoritesOnly;page=0;renderGallery();});
previous?.addEventListener("click",()=>{page--;renderGallery();});
following?.addEventListener("click",()=>{page++;renderGallery();});
random?.addEventListener("click",()=>{
 const ids=filtered().filter(id=>id!==(preview||chosen));
 if(!ids.length)return;
 const id=ids[Math.floor(Math.random()*ids.length)];page=Math.floor(filtered().indexOf(id)/perPage);inspect(id);renderGallery();
});
function renderPreview(){
 const id=preview||chosen,c=character(id);
 previewArt.replaceChildren(make(id));previewArt.dataset.replyExpression=emotion.value;
 $("#current-character").textContent=c.name+(c.detail?" · "+c.detail:"");
 previewStatus.textContent=id===chosen?"Sedang dipakai":"Pratinjau. Avatar Shiro belum diganti.";
 favButton.setAttribute("aria-pressed",String(faves.has(id)));
 favButton.textContent=faves.has(id)?"Lepas favorit":"Simpan favorit";
 applyButton.disabled=id===chosen;
 for(const btn of dialog.querySelectorAll("[data-choose-character]"))btn.setAttribute("aria-pressed",String(btn.dataset.chooseCharacter===id));
}
function inspect(id){if(!character(id))return;preview=id;renderPreview();}
applyButton.addEventListener("click",()=>{if(!preview||!character(preview)||preview===chosen)return;chosen=preview;try{localStorage.setItem(key,chosen);}catch{}refresh();});
favButton.addEventListener("click",()=>{const id=preview||chosen;if(faves.has(id))faves.delete(id);else faves.add(id);try{localStorage.setItem(favoriteKey,JSON.stringify([...faves]));}catch{}if(favoritesOnly)renderGallery();renderPreview();});
emotion.addEventListener("change",()=>{if(Object.hasOwn(faces,emotion.value))previewArt.dataset.replyExpression=emotion.value;});
function show(){if(!dialog.open){
 preview=chosen;emotion.value="idle";renderPreview();
 if(!rendered){const selected=character(chosen);if(selected?.id&&/^v/.test(selected.id))page=Math.floor(Number(selected.id.slice(1))/perPage);renderGallery();}
 dialog.showModal();
}}
for(const el of document.querySelectorAll("[data-open-avatar]"))el.addEventListener("click",show);
dialog.addEventListener("click",e=>{const button=e.target.closest?.("[data-choose-character]");if(!button||!dialog.contains(button))return;inspect(button.dataset.chooseCharacter);previewArt.scrollIntoView({block:"nearest"});});
$("#prompt")?.addEventListener("input",focusPrompt);
function stop(){
 if(!playing)return;
 const p=playing;playing=null;clearTimeout(p.timeout);
 try{window.speechSynthesis.cancel();}catch{}
 p.button.textContent="Bacakan";p.button.setAttribute("aria-pressed","false");if(p.face)p.face.dataset.replyExpression="success";
 set($("#prompt")?.value.trim()?"attentive":"idle");
}
function speak(value,button,face=null){
 if(playing?.button===button){stop();return;}
 stop();
 const os=window.speechSynthesis,Speech=window.SpeechSynthesisUtterance;
 if(!os||!Speech)return;
 let voices;try{voices=os.getVoices();}catch{voices=[];}
 const voice=window.ShiroSettings?.voiceFor(voices)||(voices||[]).find(v=>v.localService===true);
 if(!voice){button.textContent="Suara lokal belum tersedia";return;}
 const words=value.replace(/^\s*\x60{3}[^\r\n]*\r?\n[\s\S]*?(?:^\s*\x60{3}[ \t]*(?=\r?$)|(?![\s\S]))/gm,"\nKode tersedia di chat.\n")
  .replace(/\[([^\]\n]+)\]\(https?:\/\/[^\s)]+\)/g,"$1").replace(/https?:\/\/[^\s]+/g," tautan ")
  .replace(/^\s*(?:#{1,6}|[-*+])\s+/gm,"").replace(/[*#]/g,"").trim().slice(0,1600);
 if(!words)return;
 const read=new Speech(words);read.voice=voice;read.lang=voice.lang;read.rate=window.ShiroSettings?.voice().rate??.96;
 const more=()=>{if(playing?.read===read){clearTimeout(playing.timeout);playing.timeout=setTimeout(()=>stop(),120000);button.textContent="Hentikan bacaan";button.setAttribute("aria-pressed","true");if(face)face.dataset.replyExpression="speaking";set("speaking");}};
 const done=()=>{if(playing?.read===read){clearTimeout(playing.timeout);playing=null;button.setAttribute("aria-pressed","false");button.textContent="Bacakan";if(face)face.dataset.replyExpression="success";set("idle");}};
 read.onstart=more;read.onend=done;read.onerror=()=>{if(playing?.read!==read)return;done();button.textContent="Suara belum bisa diputar";};
 const timeout=setTimeout(()=>{if(playing?.read===read){stop();button.textContent="Suara belum bisa diputar";}},8500);
 playing={read,button,timeout,face};
 button.textContent="Menyiapkan suara…";button.setAttribute("aria-pressed","true");
 try{os.speak(read);}catch{done();button.textContent="Suara belum bisa diputar";}
}
function mountReply(host,emotion="success"){
 host.dataset.replyCharacter="";host.dataset.replyExpression=emotion;host.replaceChildren(make(chosen));
}
function voiceEnabled(){try{return localStorage.getItem(voiceKey)==="on";}catch{return false;}}
if(autoplay){
 autoplay.checked=voiceEnabled();
 autoplay.disabled=!("speechSynthesis" in window)||!("SpeechSynthesisUtterance" in window);
 autoplay.addEventListener("change",()=>{try{if(autoplay.checked)localStorage.setItem(voiceKey,"on");else{localStorage.removeItem(voiceKey);stop();}}catch{autoplay.checked=false;}});
}
function addVoice(actions,answer,face=null,latest=false){
 if(!("speechSynthesis" in window)||!("SpeechSynthesisUtterance" in window))return;
 const b=document.createElement("button");b.type="button";b.className="copy-reply";b.textContent="Bacakan";b.setAttribute("aria-pressed","false");b.addEventListener("click",()=>speak(answer,b,face));actions.append(b);if(latest&&voiceEnabled())speak(answer,b,face);
}
window.addEventListener("pagehide",stop);
refresh();set("idle");
window.ShiroAvatar={set,stop,addVoice,mountReply};
})();
