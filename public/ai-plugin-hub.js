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
  {name:"ARYANZZ AI Terpadu",icon:"✦",id:"auto",desc:"Cloudflare + Groq + Gemini + OpenRouter; pemilihan otomatis dan pemeriksaan silang pada High+"}
 ]);
 let states={aryanzz:true},serverConnectors=null,serverSections=null,serverCapabilities=[];
 let tab="discover",skillCatalog=[],personalState=null,loadingSkills=false,savingSkills=false,skillEpoch=0;
 const accountKey=()=>String(window.aryanzzAuthUser?.id||"");
 let stateAccount="";
 function tabs(){
  const host=$("aryAiPluginTabs");if(!host)return;
  host.replaceChildren();
  for(const [id,label] of (serverSections||[{id:"discover",label:"Discover"},{id:"connectors",label:"Connectors"},{id:"skills",label:"Skills"}]).map(x=>[x.id,x.label])){
   const button=document.createElement("button");button.type="button";button.textContent=label;
   button.setAttribute("aria-pressed",String(tab===id));
   button.addEventListener("click",()=>{tab=id;render();if(id==="skills")void loadSkills();});
   host.append(button);
  }
 }
 async function loadSkills(){
  const epoch=++skillEpoch,key=accountKey();stateAccount=key;
  loadingSkills=true;personalState=null;skillCatalog=[];render();
  try{
   const response=await fetch("/api/ai/tools/skills",{credentials:"same-origin",cache:"no-store"});
   const data=await response.json();
   if(epoch!==skillEpoch||key!==accountKey())return;
   if(!response.ok||!data.ok)throw Error(data.error||"Skill belum tersedia.");
   personalState=data.state;skillCatalog=data.skills||[];
  }catch(error){if(epoch===skillEpoch)info(error.message||"Gagal memuat skill.");}
  finally{if(epoch===skillEpoch){loadingSkills=false;if(! $("aryAiPlugins")?.hidden)render();}}
 }
 async function saveSkills(next){
  if(savingSkills||!personalState||stateAccount!==accountKey())return;
  const epoch=skillEpoch,key=stateAccount;savingSkills=true;
  try{
   const response=await fetch("/api/ai/tools/skills",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify(next)});
   const data=await response.json();
   if(epoch!==skillEpoch||key!==accountKey())return;
   if(!response.ok||!data.ok)throw Error(data.error||"Skill gagal disimpan.");
   personalState=data.state;info("Preferensi skill tersimpan pada akun ARYANZZ.");
  }catch(error){if(epoch===skillEpoch)info(error.message||"Skill gagal disimpan.");}
  finally{savingSkills=false;if(! $("aryAiPlugins")?.hidden)render();}
 }
 function drawMemory(list,q){
  section(list,"Memori lintas percakapan");
  const memory=personalState.memory||{enabled:false,items:[]};
  const explanation=document.createElement("p");explanation.textContent="Catatan disimpan hanya jika kamu menambahkannya. Jangan simpan password, token atau data rahasia. Catatan aktif yang relevan dapat dikirim ke penyedia AI saat chat. Nonaktifkan atau hapus kapan saja.";list.append(explanation);
  entry(list,{name:"Gunakan memori",icon:"✦"},memory.enabled?"Aktif":"Nonaktif",memory.enabled?"✓":"＋",()=>void saveSkills({...personalState,memory:{...memory,enabled:!memory.enabled}}));
  for(const item of memory.items.filter(item=>norm(item.note).includes(q))){
   const row=document.createElement("p");row.textContent=item.note;list.append(row);
   const remove=document.createElement("button");remove.type="button";remove.className="ary-skill-remove";remove.textContent="Hapus catatan";
   remove.addEventListener("click",()=>void saveSkills({...personalState,memory:{...memory,items:memory.items.filter(x=>x.id!==item.id)}}));list.append(remove);
  }
  if(memory.items.length){const clear=document.createElement("button");clear.type="button";clear.className="ary-skill-remove";clear.textContent="Hapus semua catatan memori";clear.addEventListener("click",()=>{if(window.confirm("Hapus semua catatan memori yang disimpan? Riwayat chat tidak ikut dihapus."))void saveSkills({...personalState,memory:{enabled:false,items:[]}});});list.append(clear);}
  if(memory.items.length>=12)return;
  const form=document.createElement("form");form.className="ary-skill-form";
  const note=document.createElement("textarea");note.maxLength=240;note.required=true;note.rows=3;note.placeholder="Contoh: Proyek saya adalah website toko roti";note.setAttribute("aria-label","Catatan memori");
  const submit=document.createElement("button");submit.type="submit";submit.textContent="+ Simpan catatan";
  form.append(note,submit);form.addEventListener("submit",event=>{event.preventDefault();if(!note.value.trim())return;void saveSkills({...personalState,memory:{...memory,items:[...memory.items,{id:"mem-"+crypto.randomUUID(),note:note.value.trim()}]}});});list.append(form);
 }
 function drawSkills(list,q){
  section(list,"Skill percakapan");
  if(loadingSkills){const p=document.createElement("p");p.textContent="Memuat skill akun…";list.append(p);return;}
  if(!personalState||stateAccount!==accountKey()){const p=document.createElement("p");p.textContent="Masuk ke akun terdaftar untuk mengatur skill.";list.append(p);return;}
  const matches=item=>norm(item.name+" "+(item.description||item.instruction||"")+" "+(item.capabilities||[]).join(" ")).includes(q);
  for(const item of skillCatalog.filter(matches)){
   const enabled=personalState.activeSkills.includes(item.id);
   const linkedGroups=Array.isArray(item.capabilities)&&item.capabilities.length?"Universal Intelligence: "+item.capabilities.join(" · "):"";
   entry(list,{...item,icon:"✦"},[item.description,linkedGroups].filter(Boolean).join(" · "),enabled?"✓":"＋",()=>{
    const ids=personalState.activeSkills;
    void saveSkills({...personalState,activeSkills:enabled?ids.filter(x=>x!==item.id):[...ids,item.id]});
   });
  }
  drawMemory(list,q);
  section(list,"Asisten kustom · pilih satu profil aktif");
  for(const item of personalState.customSkills.filter(matches)){
   entry(list,{...item,icon:"★"},item.instruction,item.enabled?"✓":"＋",()=>{
    void saveSkills({...personalState,activeAssistant:personalState.activeAssistant===item.id?null:personalState.activeAssistant||null,customSkills:personalState.customSkills.map(x=>x.id===item.id?{...x,enabled:!x.enabled}:x)});
   });
   const choose=document.createElement("button");choose.type="button";choose.className="ary-skill-remove";choose.disabled=!item.enabled;choose.textContent=personalState.activeAssistant===item.id?"Lepas asisten aktif":"Jadikan asisten aktif: "+item.name;
   choose.addEventListener("click",()=>void saveSkills({...personalState,activeAssistant:personalState.activeAssistant===item.id?null:item.id}));list.append(choose);
   const remove=document.createElement("button");remove.type="button";remove.className="ary-skill-remove";remove.textContent="Hapus "+item.name;
   remove.addEventListener("click",()=>void saveSkills({...personalState,activeAssistant:personalState.activeAssistant===item.id?null:personalState.activeAssistant||null,customSkills:personalState.customSkills.filter(x=>x.id!==item.id)}));list.append(remove);
  }
  if(personalState.customSkills.length>=8)return;
  const form=document.createElement("form");form.className="ary-skill-form";
  const name=document.createElement("input");name.placeholder="Nama skill";name.maxLength=60;name.required=true;name.setAttribute("aria-label","Nama skill");
  const instruction=document.createElement("textarea");instruction.placeholder="Cara AI membantu kamu";instruction.maxLength=1000;instruction.required=true;instruction.rows=4;instruction.setAttribute("aria-label","Instruksi skill");
  const submit=document.createElement("button");submit.type="submit";submit.textContent="+ Buat skill baru";
  form.append(name,instruction,submit);
  form.addEventListener("submit",event=>{event.preventDefault();if(!name.value.trim()||!instruction.value.trim())return;
   void saveSkills({...personalState,customSkills:[...personalState.customSkills,{id:"custom-"+crypto.randomUUID(),name:name.value.trim(),instruction:instruction.value.trim(),enabled:true}]});
  });list.append(form);
 }

 const norm=v=>String(v||"").toLocaleLowerCase("id-ID");
 function section(list,name){
  const title=document.createElement("h4");title.className="ary-plugin-group";title.textContent=name;list.append(title);
 }
 function entry(list,item,detail,flag,onClick){
  const row=document.createElement("button");row.type="button";row.className="ary-plugin-entry";
  const glyph=document.createElement("span");glyph.className="ary-plugin-icon";glyph.textContent=item.icon;
  const label=document.createElement("span");label.className="ary-plugin-text";
  const name=document.createElement("strong");name.textContent=item.name;
  label.append(name);
  if(detail){const description=document.createElement("small");description.textContent=detail;label.append(description);}
  const end=document.createElement("span");end.className="ary-plugin-action";end.textContent=flag;
  row.append(glyph,label,end);row.addEventListener("click",onClick);
  list.append(row);return row;
 }
 function info(message){
  // Keep OAuth/setup help IN the Plugin page. Writing into aryAiStatus
  // leaked lengthy Google Sheets notices under the chat composer on phones.
  const el=$("aryAiPluginInfo");if(el)el.textContent=message;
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
  list.replaceChildren();tabs();
  if(tab==="skills"){drawSkills(list,q);return;}
  const models=MODELS.filter(x=>norm(x.name+" "+x.desc).includes(q));
  if(tab==="discover"&&models.length){
   section(list,"Mesin AI di ARYANZZ");
   for(const model of models){
    const available=states[model.id]===true;
    entry(list,model,"",available?"✓":"＋",()=>{
     if(available)selectEngine(model);
     else info(model.name+" belum dikonfigurasi pada server. Pengelola perlu memasang kredensial API resmi.");
    });
   }
  }
  if(tab==="discover"){
   const capabilities=serverCapabilities.filter(x=>norm(x.name+" "+x.description).includes(q));
   if(capabilities.length)section(list,"Universal Intelligence · "+serverCapabilities.length+" kelompok");
   const labels={configured:"Terkonfigurasi",implemented:"Modul tersedia",partial:"Sebagian",planned:"Rencana",unconfigured:"Belum dikonfigurasi"};
   for(const item of capabilities)entry(list,{name:item.name,icon:"✦"},item.description+" · "+(labels[item.status]||"Belum diverifikasi"),"›",()=>{
    if(item.prompt&&item.status!=="planned"&&item.status!=="unconfigured"){
     openNative({name:item.name,mode:"chat",prompt:item.prompt});
    }else info(item.description+" Akses dan hasil nyata mengikuti layanan yang tersedia.");
   });
  }
  const builtin=(window.ARYANZZ_AI_TOOLS||[]).filter(x=>
   norm(x.name+" "+x.description).includes(q));
  if(tab==="discover"&&builtin.length){
   section(list,"Alat ARYANZZ · langsung dipakai");
   for(const item of builtin)entry(list,item,"","✓",()=>openNative(item));
  }
  if(tab==="discover"){section(list,"Personalisasi");entry(list,{name:"Skills",icon:"✦"},"Atur cara AI membantu kamu","›",()=>{tab="skills";render();void loadSkills();});}
  for(const group of ["Populer","Baru & patut dicoba","Usaha kecil","Produktivitas","Developer","Bisnis","Media"]){
   const items=(serverConnectors||OPTIONAL_PLUGINS).filter(x=>x.group===group&&norm(x.name+" "+x.desc).includes(q));
   if(!items.length)continue;
   section(list,group);
   for(const item of items){
    const connected=item.connected===true,available=item.available===true;
    const label=connected?"Terhubung"+(item.account?" · "+item.account:""):available?(item.status==="reconnect_required"?"Perlu sambungkan ulang":"Belum terhubung"):item.status==="not_implemented"?"Belum diintegrasikan":"Belum dikonfigurasi";
    const flag=connected?"✓":available?"＋":"·";
    const row=entry(list,item,item.desc+" · "+label,flag,()=>{
     if(connected){
      info(item.name+" sudah terhubung. ARYANZZ AI hanya dapat menjalankan aksi yang diizinkan oleh scope akun dan daftar aksi yang tersedia. Aksi tulis tetap meminta konfirmasi.");
      return;
     }
     if(available&&item.connectUrl){
      info("Mengalihkan ke persetujuan resmi "+item.name+"…");
      window.location.assign(item.connectUrl);
      return;
     }
     info(item.name+": "+(item.need||"Integrasi belum tersedia.")+" Pengelola perlu memasang OAuth/API resmi di Cloudflare Worker sebelum koneksi dapat dimulai.");
    });
    if(connected&&item.provider&&!list.querySelector('[data-disconnect-provider="'+item.provider+'"]')){
     const disconnect=document.createElement("button");disconnect.type="button";disconnect.className="ary-skill-remove";
     disconnect.dataset.disconnectProvider=item.provider;
     disconnect.textContent=item.provider==="google"?"Putuskan Google Workspace":"Putuskan GitHub";
     disconnect.addEventListener("click",async()=>{
      const warning=item.provider==="google"?"Ini akan memutus Gmail, Drive, Calendar, dan Sheets sekaligus untuk akun ini. Lanjutkan?":"Putuskan akun GitHub ARYANZZ?";
      if(!window.confirm(warning))return;
      disconnect.disabled=true;disconnect.textContent="Memutuskan…";
      try{
       const response=await fetch("/api/ai/connectors/disconnect",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({connector:item.id})});
       const result=await response.json().catch(()=>({}));
       if(!response.ok||!result.ok)throw Error(result.error||"Koneksi belum dapat diputus.");
       info("Koneksi "+item.provider+" berhasil diputus secara lokal. "+(result.providerRevoked?"Izin provider juga berhasil dicabut.":"Pencabutan izin provider belum terkonfirmasi; cabut akses ARYANZZ dari pengaturan aplikasi Google/GitHub jika diperlukan."));
       await syncCustomiseCatalog();
      }catch(error){disconnect.disabled=false;disconnect.textContent="Coba putuskan lagi";info(String(error.message||"Gagal memutus koneksi."));}
     });
     list.append(disconnect);
    }
   }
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
   if(stateAccount!==accountKey()){personalState=null;skillCatalog=[];}
   render();void syncCustomiseCatalog();if(tab==="skills")void loadSkills();
   if($("aryAiAdvanced"))$("aryAiAdvanced").open=false;
   $("aryAiPluginSearch")?.focus({preventScroll:true});
  }
 }
 async function syncCustomiseCatalog(){
  try{
   const res=await fetch("/api/ai/customise-catalog",{credentials:"same-origin",cache:"no-store"});
   if(!res.ok)return;
   const data=await res.json();
   if(!data.ok||!Array.isArray(data.connectors)||!Array.isArray(data.sections))return;
   serverConnectors=data.connectors;
   serverCapabilities=Array.isArray(data.capabilities)?data.capabilities:[];
   const params=new URLSearchParams(window.location.search);
   if(params.get("connector")==="connected"){
    const service=String(params.get("service")||"").toLowerCase();
    const item=serverConnectors.find(x=>x.id===service);
    info((item?.name||"Konektor")+" berhasil dihubungkan. Periksa status akun pada daftar Connectors.");
    window.history.replaceState({},document.title,window.location.pathname+window.location.hash);
   }else if(params.get("connector")==="error"){
    info("Koneksi akun belum berhasil. Periksa konfigurasi OAuth, callback URL, dan izin akun, lalu coba lagi.");
    window.history.replaceState({},document.title,window.location.pathname+window.location.hash);
   }
   serverSections=data.sections.filter(item=>["discover","connectors","skills"].includes(item.id));
   if(! $("aryAiPlugins")?.hidden)render();
  }catch{} // Local directory remains visible; no connection is inferred.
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