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
  {name:"HubSpot",icon:"🟠",group:"Usaha kecil",desc:"CRM dan penjualan",need:"Memerlukan OAuth HubSpot."},
  {name:"Google Calendar",icon:"📅",group:"Populer",desc:"Jadwal dan rapat",need:"Membutuhkan Google Calendar OAuth tiap akun."},
  {name:"Google Sheets",icon:"▦",group:"Populer",desc:"Spreadsheet cloud",need:"Membutuhkan Google Drive/Sheets OAuth."},
  {name:"Notion",icon:"📓",group:"Produktivitas",desc:"Catatan dan database tim",need:"Membutuhkan integrasi Notion OAuth."},
  {name:"Slack",icon:"💬",group:"Produktivitas",desc:"Pesan dan kanal kerja",need:"Membutuhkan instalasi Slack App dan otorisasi workspace."},
  {name:"Trello",icon:"🗃️",group:"Produktivitas",desc:"Papan tugas",need:"Membutuhkan Trello OAuth."},
  {name:"Airtable",icon:"▦",group:"Produktivitas",desc:"Database ringan",need:"Membutuhkan API/OAuth Airtable."},
  {name:"Microsoft OneDrive",icon:"☁️",group:"Produktivitas",desc:"Cloud storage dan Office",need:"Membutuhkan Microsoft OAuth dengan izin berkas."},
  {name:"Microsoft Outlook",icon:"📧",group:"Produktivitas",desc:"Email dan kalender",need:"Membutuhkan Microsoft Graph OAuth."},
  {name:"Asana",icon:"✅",group:"Produktivitas",desc:"Proyek tim",need:"Membutuhkan OAuth Asana."},
  {name:"Figma",icon:"🎛️",group:"Developer",desc:"Desain antarmuka",need:"Membutuhkan token/otorisasi Figma."},
  {name:"GitLab",icon:"🦊",group:"Developer",desc:"Repository dan CI",need:"Membutuhkan GitLab OAuth dengan izin proyek."},
  {name:"Jira",icon:"🧩",group:"Developer",desc:"Tiket dan sprint",need:"Membutuhkan Atlassian OAuth."},
  {name:"Linear",icon:"◈",group:"Developer",desc:"Issue tracker",need:"Membutuhkan integrasi Linear OAuth."},
  {name:"Vercel",icon:"▲",group:"Developer",desc:"Deploy frontend",need:"Membutuhkan token atau integrasi Vercel."},
  {name:"Railway",icon:"🚆",group:"Developer",desc:"Deploy aplikasi",need:"Membutuhkan Railway API token proyek yang diizinkan."},
  {name:"Cloudflare",icon:"☁️",group:"Developer",desc:"Workers dan DNS",need:"Membutuhkan token Cloudflare dengan izin terbatas."},
  {name:"Zapier",icon:"⚡",group:"Bisnis",desc:"Otomasi workflow",need:"Membutuhkan Zapier OAuth dan koneksi tiap aplikasi."},
  {name:"Make",icon:"🔁",group:"Bisnis",desc:"Otomasi integrasi",need:"Membutuhkan koneksi scenario/API Make."},
  {name:"Shopify",icon:"🛍️",group:"Bisnis",desc:"Toko online",need:"Membutuhkan Shopify Admin API / OAuth."},
  {name:"Stripe",icon:"💳",group:"Bisnis",desc:"Pembayaran",need:"Membutuhkan integrasi Stripe resmi dan izin pembayaran."},
  {name:"PayPal",icon:"🪙",group:"Bisnis",desc:"Pembayaran",need:"Membutuhkan akun bisnis dan OAuth PayPal."},
  {name:"Discord",icon:"🎧",group:"Media",desc:"Komunitas",need:"Membutuhkan Discord bot/OAuth dengan izin server."},
  {name:"Telegram",icon:"✈️",group:"Media",desc:"Bot dan kanal",need:"Membutuhkan bot token dan pemilihan chat oleh pengguna."},
  {name:"YouTube",icon:"▶️",group:"Media",desc:"Channel dan playlist",need:"Membutuhkan YouTube Data API untuk fitur akun; video publik bisa disematkan tanpa login."},
  {name:"Google Photos",icon:"🌼",group:"Media",desc:"Album foto",need:"Membutuhkan Google Photos OAuth dan izin media."},
  {name:"Adobe Express",icon:"🖼️",group:"Media",desc:"Desain dan media",need:"Membutuhkan integrasi Adobe resmi."}
 ]);
 const MODELS=Object.freeze([
  {name:"ARYANZZ · Cloudflare",icon:"✦",id:"aryanzz",desc:"Mesin bawaan ARYANZZ"},
  {name:"ChatGPT · OpenAI API",icon:"◉",id:"openai",desc:"Penyedia teks API"},
  {name:"Gemini · Google API",icon:"✧",id:"gemini",desc:"Penyedia teks API"},
  {name:"GroqCloud",icon:"⚡",id:"groq",desc:"Penyedia teks API"},
  {name:"Claude · Anthropic",icon:"◈",id:"anthropic",desc:"Penyedia teks API"},
  {name:"OpenRouter",icon:"⇄",id:"openrouter",desc:"Model gratis yang tersedia"},
  {name:"Gabungan AI",icon:"♧",id:"ensemble",desc:"Bandingkan 2 model terhubung"}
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
  label.append(name); // Compact plugin rows: names and icons only.
  const end=document.createElement("span");end.className="ary-plugin-action";end.textContent=flag;
  row.append(glyph,label,end);row.addEventListener("click",onClick);
  list.append(row);
 }
 function info(message){
  const el=$("aryAiPluginInfo");if(el)el.textContent=message;
  const status=$("aryAiStatus");if(status)status.textContent=message;
 }
 function openNative(item){
  const validModes=["chat","image","video","voice","music"];
  const mode=$("aryAiMode"),prompt=$("aryAiPrompt");
  if(!mode||!prompt)return info("Percakapan ARYANZZ belum siap.");
  if(item.open&&["/download-video","/download-mp3"].includes(item.open)){
   window.location.assign(item.open);return;
  }
  const selected=validModes.includes(item.mode)?item.mode:"chat";
  const opt=mode.querySelector('option[value="'+selected+'"]');
  if(opt?.disabled)return info(item.name+" belum tersedia pada layanan/paket ini. Tidak ada kredit dipotong.");
  mode.value=selected;mode.dispatchEvent(new Event("change",{bubbles:true}));
  prompt.value=item.prompt||"";prompt.dispatchEvent(new Event("input",{bubbles:true}));
  toggle(false);prompt.focus({preventScroll:true});
  info("Alat "+item.name+" siap dipakai dari percakapan.");
 }
 function selectEngine(item){
  const choice=$("aryAiProvider"),opt=choice?.querySelector('option[value="'+item.id+'"]');
  if(!opt||opt.disabled)return info(item.name+" belum tersedia untuk akun ini. Periksa pengaturan API dan membership.");
  choice.value=item.id;choice.dispatchEvent(new Event("change",{bubbles:true}));
  toggle(false);$("aryAiPrompt")?.focus({preventScroll:true});
  info("Penyedia "+item.name+" dipilih di percakapan.");
 }
 function render(){
  const list=$("aryAiToolsList");if(!list)return;
  const q=norm($("aryAiPluginSearch")?.value.trim());
  list.replaceChildren();
  const models=MODELS.filter(x=>norm(x.name+" "+x.desc).includes(q));
  if(models.length){
   section(list,"Mesin AI di ARYANZZ");
   for(const model of models){
    const available=states[model.id]===true;
    entry(list,model,"",available?"✓":"＋",()=>{
     if(available)selectEngine(model);
     else info(model.name+" belum dikonfigurasi pada server. Pengelola perlu memasang kredensial API resmi.");
    });
   }
  }
  const builtin=(window.ARYANZZ_AI_TOOLS||[]).filter(x=>
   norm(x.name+" "+x.description).includes(q));
  if(builtin.length){
   section(list,"Alat ARYANZZ · langsung dipakai");
   for(const item of builtin)entry(list,item,"","✓",()=>openNative(item));
  }
  for(const group of ["Populer","Baru & patut dicoba","Usaha kecil","Produktivitas","Developer","Bisnis","Media"]){
   const items=OPTIONAL_PLUGINS.filter(x=>x.group===group&&norm(x.name+" "+x.desc).includes(q));
   if(!items.length)continue;
   section(list,group);
   for(const item of items)entry(list,item,"","＋",()=>{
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