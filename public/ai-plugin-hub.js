/* ARYANZZ plugin directory UI.
 * Native AI skills are handled through the chat composer; third-party account
 * integrations require separate consent and cannot be copied from ChatGPT.
 */
(()=>{
 "use strict";
 const $=id=>document.getElementById(id);
 const OPTIONAL_PLUGINS=Object.freeze([
  {name:"Gmail",icon:"✉️",group:"Populer",desc:"Baca dan kelola email",need:"Memerlukan integrasi Gmail OAuth dengan persetujuan akun."},
  {name:"Google Drive",icon:"🗂️",group:"Populer",desc:"Drive, Docs, Sheets dan Slides",need:"Memerlukan integrasi Google Drive OAuth untuk setiap akun."},
  {name:"Canva",icon:"🎨",group:"Populer",desc:"Desain dan presentasi",need:"Memerlukan integrasi resmi Canva dan persetujuan akun."},
  {name:"GitHub",icon:"⌘",group:"Populer",desc:"Repository, kode dan pull request",need:"Memerlukan GitHub App / OAuth dan izin repository."},
  {name:"ElevenLabs",icon:"▥",group:"Baru & patut dicoba",desc:"Voice AI dan audio",need:"Memerlukan API ElevenLabs dan izin layanan terkait."},
  {name:"iCloud Mail",icon:"📨",group:"Baru & patut dicoba",desc:"Email iCloud",need:"Memerlukan koneksi iCloud Mail yang aman."},
  {name:"iCloud Calendar",icon:"🗓️",group:"Baru & patut dicoba",desc:"Kalender iCloud",need:"Memerlukan koneksi kalender dengan otorisasi pengguna."},
  {name:"Dropbox",icon:"📦",group:"Usaha kecil",desc:"Berkas dan folder",need:"Memerlukan OAuth Dropbox."},
  {name:"HubSpot",icon:"🟠",group:"Usaha kecil",desc:"CRM dan penjualan",need:"Memerlukan OAuth HubSpot."}
 ]);
 const MODELS=Object.freeze([
  {name:"ARYANZZ · Cloudflare",icon:"✦",id:"aryanzz",desc:"Mesin bawaan ARYANZZ"},
  {name:"ChatGPT · OpenAI API",icon:"◉",id:"openai",desc:"Penyedia teks API"},
  {name:"Gemini · Google API",icon:"✧",id:"gemini",desc:"Penyedia teks API"},
  {name:"GroqCloud",icon:"⚡",id:"groq",desc:"Penyedia teks API"},
  {name:"Claude · Anthropic",icon:"◈",id:"anthropic",desc:"Penyedia teks API"}
 ]);
 let states={aryanzz:true};
 const norm=v=>String(v||"").toLocaleLowerCase("id-ID");
 function section(list,name){
  const title=document.createElement("h4");title.className="ary-plugin-group";title.textContent=name;list.append(title);
 }
 function entry(list,item,detail,flag,onClick){
  const row=document.createElement("button");row.type="button";row.className="ary-plugin-entry";
  const glyph=document.createElement("span");glyph.className="ary-plugin-icon";glyph.textContent=item.icon;
  const label=document.createElement("span");label.className="ary-plugin-text";
  const name=document.createElement("strong");name.textContent=item.name;
  const sub=document.createElement("small");sub.textContent=detail;label.append(name,sub);
  const end=document.createElement("span");end.className="ary-plugin-action";end.textContent=flag;
  row.append(glyph,label,end);row.addEventListener("click",onClick);
  list.append(row);
 }
 function info(message){const el=$("aryAiPluginInfo");if(el)el.textContent=message;}
 function render(){
  const list=$("aryAiToolsList");if(!list)return;
  const q=norm($("aryAiPluginSearch")?.value.trim());
  list.replaceChildren();
  const models=MODELS.filter(x=>norm(x.name+" "+x.desc).includes(q));
  if(models.length){
   section(list,"Mesin AI di ARYANZZ");
   for(const model of models){
    const available=states[model.id]===true;
    entry(list,model,model.desc+" · "+(available?"API terdeteksi":"Belum terhubung"),available?"✓":"＋",()=>{
     info(available?
      model.name+" tersedia sebagai mesin ARYANZZ. Model dipilih otomatis menurut tugas, hak akses dan kredit; status API belum menjamin keberhasilan output.":
      model.name+" belum dihubungkan pada server. Pengelola perlu memasang kredensial API resmi.");
    });
   }
  }
  for(const group of ["Populer","Baru & patut dicoba","Usaha kecil"]){
   const items=OPTIONAL_PLUGINS.filter(x=>x.group===group&&norm(x.name+" "+x.desc).includes(q));
   if(!items.length)continue;
   section(list,group);
   for(const item of items)entry(list,item,item.desc,"＋",()=>{
    info(item.name+": "+item.need+
      " Saat ini belum ada koneksi akun. Plugin dari akun ChatGPT tidak otomatis terinstal di ARYANZZ. Fitur internal ARYANZZ sudah digunakan melalui percakapan.");
   });
  }
  if(!list.children.length){
   const p=document.createElement("p");p.className="ary-plugin-empty";p.textContent="Plugin tidak ditemukan.";list.append(p);
  }
 }
 function toggle(open){
  const panel=$("aryAiPlugins"),btn=$("aryAiToolsToggle");
  if(!panel||!btn)return;
  panel.hidden=!open;
  btn.setAttribute("aria-expanded",String(open));
  if(open){
   render();
   if($("aryAiAdvanced"))$("aryAiAdvanced").open=false;
   $("aryAiPluginSearch")?.focus({preventScroll:true});
  }
 }
 async function syncModelStatus(){
  try{
   const response=await fetch("/api/ai/status",{credentials:"same-origin",cache:"no-store"});
   if(!response.ok)return;
   const data=await response.json();
   if(data.providers)states={...states,...data.providers};
   if(!$("aryAiPlugins")?.hidden)render();
  }catch{} // Never imply a third-party connection after a network failure.
 }
 function cleanSettings(){
  const dialog=$("aryAiSettingsDialog");
  if(!dialog||dialog.querySelector(".ary-ai-settings-advanced"))return;
  const body=dialog.querySelector(".ary-ai-gateway-settings-body");
  if(!body)return;
  const advanced=document.createElement("details");advanced.className="ary-ai-settings-advanced";
  const summary=document.createElement("summary");summary.textContent="Lanjutan · API dan koneksi";advanced.append(summary);
  for(const id of ["aryAiOwnerLoginInfo","aryAiKeyOwnerArea"]){
   const item=$(id);if(item)advanced.append(item);
  }
  const guide=[...body.querySelectorAll("details")].find(x=>x!==advanced);
  if(guide)advanced.append(guide);
  body.append(advanced);
 }
 function start(){
  const toggleButton=$("aryAiToolsToggle"),backButton=$("aryAiToolsClose");
  if(!toggleButton||!backButton||!$("aryAiPlugins"))return;
  toggleButton.addEventListener("click",event=>{
   event.preventDefault();event.stopImmediatePropagation();toggle($("aryAiPlugins").hidden);
  },true);
  backButton.addEventListener("click",event=>{
   event.preventDefault();event.stopImmediatePropagation();toggle(false);
  },true);
  $("aryAiPluginSearch")?.addEventListener("input",render);
  cleanSettings();render();void syncModelStatus();
  document.addEventListener("aryanzz:panel-opened",()=>{if(!$("aryAiPlugins")?.hidden)toggle(false);});
  window.addEventListener("aryanzz:tools-updated",()=>{if(!$("aryAiPlugins")?.hidden)render();});
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});
 else start();
})();