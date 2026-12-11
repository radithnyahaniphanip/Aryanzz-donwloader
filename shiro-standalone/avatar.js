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
const faces={idle:"Siap mengobrol",attentive:"Menunggu pesan",working:"Sedang memproses",success:"Selesai",error:"Butuh perhatian",speaking:"Sedang membacakan"};
const key="shiro-character-v1",voiceKey="shiro-read-new-replies";
const autoplay=$("#avatar-autoplay");
let chosen="nebula",state="idle",timer=0,number=0,playing=null;
try{const v=localStorage.getItem(key);if(Object.hasOwn(characters,v))chosen=v;}catch{}
function make(id){
 const c=characters[id],svg=tpl.content.firstElementChild.cloneNode(true),n="shiro-avatar-"+(++number);
 for(const k of ["core","rim","shadow","light","accent"])svg.style.setProperty("--"+k,c[k]);
 for(const e of svg.querySelectorAll("[id]")){const name=e.id;e.id=n+"-"+name;for(const ref of svg.querySelectorAll('[fill="url(#'+name+')"]'))ref.setAttribute("fill","url(#"+e.id+")");}
 svg.querySelector(".skin").setAttribute("d",c.body);
 svg.querySelector(".sigil").setAttribute("d",c.mark);
 return svg;
}
function refresh(){
 for(const host of document.querySelectorAll("[data-shiro-character]")){
  const id=host.dataset.shiroCharacter==="active"?chosen:host.dataset.shiroCharacter;
  if(Object.hasOwn(characters,id))host.replaceChildren(make(id));
 }
 for(const host of document.querySelectorAll("[data-reply-character]"))host.replaceChildren(make(chosen));
 for(const btn of dialog.querySelectorAll("[data-choose-character]"))btn.setAttribute("aria-pressed",String(btn.dataset.chooseCharacter===chosen));
 $("#current-character").textContent=characters[chosen].name;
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
function show(){if(!dialog.open)dialog.showModal();}
for(const el of document.querySelectorAll("[data-open-avatar]"))el.addEventListener("click",show);
for(const el of dialog.querySelectorAll("[data-choose-character]"))el.addEventListener("click",()=>{
 const id=el.dataset.chooseCharacter;
 if(!Object.hasOwn(characters,id))return;
 chosen=id;try{localStorage.setItem(key,id);}catch{}refresh();
});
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
 const local=(voices||[]).filter(v=>v.localService===true),voice=local.find(v=>/^id(?:-|_)/i.test(v.lang))||local.find(v=>/^id$/i.test(v.lang))||local.find(v=>v.default)||local[0];
 if(!voice){button.textContent="Suara lokal belum tersedia";return;}
 const words=value.replace(/```[\s\S]*?```/g," Kode terlampir. ").replace(/https?:\/\/[^\s]+/g," tautan ").replace(/[*#]/g,"").trim().slice(0,1600);
 if(!words)return;
 const read=new Speech(words);read.voice=voice;read.lang=voice.lang;read.rate=.96;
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
