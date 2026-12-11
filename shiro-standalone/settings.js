(()=>{
"use strict";
const $=s=>document.querySelector(s),root=document.documentElement,dialog=$("#shiro-settings");
if(!dialog)return;
const defaults={theme:"dark",font:"interface",focus:false,haptic:false,lang:"id",rate:"0.96",search:true,preview:true};
const options={theme:["dark","light","system"],font:["interface","serif"],lang:["id","en","auto"],rate:["0.8","0.96","1.2"]};
const key="shiro-local-settings-v1",prefs={...defaults},system=typeof matchMedia==="function"?matchMedia("(prefers-color-scheme: light)"):null;
const valid=(name,v)=>Object.hasOwn(options,name)?options[name].includes(v):typeof v==="boolean";
try{const raw=JSON.parse(localStorage.getItem(key)||"{}");for(const name of Object.keys(defaults))if(raw&&valid(name,raw[name]))prefs[name]=raw[name];}catch{}
const synth=window.speechSynthesis,tts=Boolean(synth&&window.SpeechSynthesisUtterance);
$("#settings-voice-options").hidden=!tts;$("#settings-voice-off").hidden=tts;
$("#settings-haptics").hidden=typeof navigator.vibrate!=="function";
const auto=$("#settings-autoread"),sample=$("#settings-sample"),voiceStatus=$("#settings-voice-status");
function apply(){
 root.dataset.shiroTheme=prefs.theme==="system"?(system?.matches?"light":"dark"):prefs.theme;
 root.dataset.shiroFont=prefs.font;root.dataset.shiroFocus=String(prefs.focus);root.dataset.shiroPreview=String(prefs.preview);
 typeHint();
 $(".settings-mode-links").hidden=!prefs.focus;
}
function typeHint(){
 const meta=$('meta[name="theme-color"]');
 if(meta)meta.content=root.dataset.shiroTheme==="light"?"#f7f8fd":"#090b11";
}
function onApply(name,v){if(!Object.hasOwn(defaults,name)||!valid(name,v))return;prefs[name]=v;try{localStorage.setItem(key,JSON.stringify(prefs));}catch{}apply();}
system?.addEventListener?.("change",apply);
for(const control of dialog.querySelectorAll("[data-pref]")){
 const name=control.dataset.pref;if(!Object.hasOwn(defaults,name))continue;
 if(control.type==="checkbox")control.checked=prefs[name];
 else if(control.type==="radio")control.checked=control.value===prefs[name];
 else control.value=prefs[name];
 control.addEventListener("change",()=>{
  if(control.type==="radio"&&!control.checked)return;
  onApply(name,control.type==="checkbox"?control.checked:control.value);
 });
}
const button=document.createElement("button");
button.type="button";button.id="open-shiro-settings";button.setAttribute("aria-label","Pengaturan");button.title="Pengaturan";
const ns="http://www.w3.org/2000/svg";
const svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");
for(const line of ["M4 6h16M4 12h16M4 18h16","M9 4v4m6 2v4m-5 2v4"]){const p=document.createElementNS(ns,"path");p.setAttribute("d",line);svg.append(p);}
button.append(svg);$(".top-actions")?.prepend(button);
button.addEventListener("click",()=>{const legacy=$("#avatar-autoplay");if(legacy)auto.checked=legacy.checked;voiceStatus.textContent="";
 if(!dialog.open)dialog.showModal();
});
auto.addEventListener("change",()=>{const legacy=$("#avatar-autoplay");if(legacy&&!legacy.disabled&&legacy.checked!==auto.checked)legacy.click();if(legacy)auto.checked=legacy.checked;});
$("#settings-history").addEventListener("click",()=>{dialog.close();$("#history")?.click();});
for(const nav of dialog.querySelectorAll("[data-settings-mode]"))nav.addEventListener("click",()=>{
 const mode=nav.dataset.settingsMode;dialog.close();
 if(mode==="chat"||mode==="tasks")$('[data-mode="'+mode+'"]')?.click();
});
$("#send")?.addEventListener("click",()=>{try{if(prefs.haptic&&$("#prompt")?.value.trim())navigator.vibrate?.(12);}catch{}});
let activeSample=null;
function voiceOptions(){return {lang:prefs.lang,rate:Number(prefs.rate)};}
function voiceFor(voices,lang=prefs.lang){
 const local=(voices||[]).filter(v=>v.localService===true),chosen=lang==="auto"?null:lang;
 return (chosen&&local.find(v=>new RegExp("^"+chosen+"(?:[-_]|$)","i").test(v.lang)))||local.find(v=>v.default)||local[0];
}
sample.addEventListener("click",()=>{
 if(!tts)return;
 try{
  if(activeSample){synth.cancel();activeSample=null;voiceStatus.textContent="";sample.textContent="Coba suara";return;}
  window.ShiroAvatar?.stop();
  const voice=voiceFor(synth.getVoices());
  if(!voice){voiceStatus.textContent="Tidak ada suara lokal di browser ini.";return;}
  const line=new SpeechSynthesisUtterance(/^en[-_]?/i.test(voice.lang)?"Hi, this is Shiro’s voice preview.":"Halo, ini pratinjau suara Shiro.");
  line.voice=voice;line.lang=voice.lang;line.rate=Number(prefs.rate);
  function stop(message){if(activeSample!==line)return;activeSample=null;sample.textContent="Coba suara";voiceStatus.textContent=message;}
  line.onend=()=>stop("");line.onerror=()=>stop("Suara belum bisa diputar.");activeSample=line;sample.textContent="Hentikan";voiceStatus.textContent="";synth.speak(line);
 }catch{activeSample=null;sample.textContent="Coba suara";voiceStatus.textContent="Suara belum bisa diputar.";}
});
dialog.addEventListener("close",()=>{if(!activeSample)return;activeSample=null;synth.cancel();sample.textContent="Coba suara";voiceStatus.textContent="";});
window.ShiroSettings=Object.freeze({voice:voiceOptions,voiceFor,searchEnabled:()=>prefs.search,previewEnabled:()=>prefs.preview});
apply();
})();
