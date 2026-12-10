/* ARYANZZ plugin directory UI.
 * Native AI skills are handled through the chat composer; third-party account
 * integrations require separate consent and cannot be copied from ChatGPT.
 */
(()=>{
 "use strict";
 const $=id=>document.getElementById(id);
 const MODELS=Object.freeze([
  {name:"ARYANZZ AI Terpadu",icon:"✦",id:"auto",desc:"Cloudflare + Groq + Gemini + OpenRouter; pemilihan otomatis dan pemeriksaan silang pada High+"}
 ]);
 let states={aryanzz:true},serverSections=null,serverCapabilities=[];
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
  const matches=item=>norm(item.name+" "+(item.description||item.instruction||"")).includes(q);
  for(const item of skillCatalog.filter(matches)){
   const enabled=personalState.activeSkills.includes(item.id);
   const detail=[item.description,item.source?"Pakai /skill "+item.id+": tugas":item.manualOnly?"Hanya dipakai saat diminta eksplisit.":""].filter(Boolean).join(" · ");
   entry(list,{...item,icon:"✦"},detail,enabled?"✓":"＋",()=>{
    const ids=personalState.activeSkills;
    void saveSkills({...personalState,activeSkills:enabled?ids.filter(x=>x!==item.id):[...ids,item.id]});
   });
   if(typeof item.source==="string"&&/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/blob\/[a-f0-9]{40}\/[\w./-]+$/i.test(item.source)){
    const source=document.createElement("a");source.href=item.source;source.target="_blank";source.rel="noopener noreferrer";
    source.setAttribute("aria-label","Sumber GitHub untuk "+item.name);
    source.textContent="Sumber GitHub"+(item.sourceLabel?" · "+item.sourceLabel:"");
    source.className="ary-skill-source";source.style.display="block";source.style.margin="0 0 10px 44px";source.style.fontSize="12px";
    list.append(source);
    if(enabled&&/^[a-z0-9_]+$/.test(item.id)){
     const prepare=document.createElement("button");prepare.type="button";prepare.className="ary-skill-remove";
     prepare.textContent="Isi perintah "+item.name;
     prepare.addEventListener("click",()=>{
      const prompt=$("aryAiPrompt");if(!prompt)return;
      const command="/skill "+item.id+": ";
      if(prompt.value.trim()&&prompt.value.trim()!==command.trim()){
       info("Ada draf chat lain. Kirim atau kosongkan draf itu sebelum mengisi perintah skill.");return;
      }
      openNative({name:item.name,mode:"chat",prompt:command});
     });
     list.append(prepare);
    }
   }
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
  list.append(row);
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
 function drawConnectors(list,q){
  // An existing same-origin tool, not an OAuth connection. No URL, input, or
  // executable action is taken from the catalog or a prompt.
  if(norm("buka downloader tempel tautan aryanzz mp4").includes(q)){
   section(list,"Alat bawaan");
   const tool=document.createElement("a");
   tool.className="ary-plugin-entry";
   tool.href="/download-video";
   tool.target="_blank";tool.rel="noopener noreferrer";
   tool.setAttribute("aria-label","Buka Downloader ARYANZZ di tab baru");
   const label=document.createElement("strong");label.textContent="Buka Downloader";
   const mark=document.createElement("small");mark.textContent="Tersedia";mark.className="ary-plugin-action";
   tool.append(label,mark);list.append(tool);
  }
  section(list,"Akun eksternal");
  const status=document.createElement("p");
  status.className="ary-plugin-empty";
  status.textContent="Belum terhubung. ARYANZZ belum menyediakan sambungan akun eksternal.";
  list.append(status);
 }
 function render(){
  const list=$("aryAiToolsList");if(!list)return;
  const q=norm($("aryAiPluginSearch")?.value.trim());
  list.replaceChildren();tabs();
  if(tab==="skills"){drawSkills(list,q);return;}
  if(tab==="connectors"){drawConnectors(list,q);return;}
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
   const capabilities=serverCapabilities.filter(x=>x.id!=="plugins"&&norm(x.name+" "+x.description).includes(q));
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
   serverCapabilities=Array.isArray(data.capabilities)?data.capabilities:[];
   serverSections=data.sections.filter(item=>["discover","connectors","skills"].includes(item.id));
   if(! $("aryAiPlugins")?.hidden)render();
  }catch{} // Never imply an account connection from missing data.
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