/* Shared owner-only AI tool editor; D1 is authoritative for all users.
 * Only metadata and approved AI modes are editable. No arbitrary code execution.
 */
(()=>{
"use strict";
const root=document.getElementById("aryAiSettingsDialog");
if(!root)return;
const defaults=()=>window.ARYANZZ_AI_TOOLS||[];
let overrides=[];
const wrap=document.createElement("section");
wrap.id="aryAiToolOwnerSettings";
wrap.hidden=true;
wrap.innerHTML=`
<hr>
<h4>🛠 Kelola Menu ARYANZZ AI · Owner</h4>
<p>Ganti nama, ikon, deskripsi, urutan dan fungsi mode AI. Tambahkan alat AI baru atau sembunyikan alat dari menu AI. Fungsi backend dan tautan internal tetap terlindungi.</p>
<div class="ary-tool-editor">
<label>Menu alat <select id="aryToolEditSelect"></select></label>
<label>Nama alat <input id="aryToolEditName" maxlength="80"></label>
<label>Ikon / emoji <input id="aryToolEditIcon" maxlength="12"></label>
<label>Deskripsi <textarea id="aryToolEditDesc" maxlength="220" rows="2"></textarea></label>
<label>Fungsi / mode AI <select id="aryToolEditMode">
<option value="chat">Percakapan / AI prompt</option>
<option value="image">Buat gambar</option>
<option value="video">Buat video</option>
<option value="voice">Voice over MP3</option>
<option value="music">Musik original MP3</option>
</select></label>
<label>Instruksi AI saat alat dipilih <textarea id="aryToolEditPrompt" maxlength="2500" rows="3"></textarea></label>
<label>Urutan menu (0–9999, kosong = bawaan) <input id="aryToolEditOrder" type="number" min="0" max="9999" step="1"></label>
<label><input id="aryToolEditHidden" type="checkbox"> Sembunyikan dari menu AI</label>
<div class="ary-tool-editor-actions">
<button type="button" id="aryToolEditSave">Simpan perubahan</button>
<button type="button" id="aryToolEditReset">Reset / hapus alat kustom</button>
<button type="button" id="aryToolEditCreate">+ Tambah alat AI baru</button>
</div>
<small id="aryToolEditStatus" role="status" aria-live="polite"></small>
</div>
<style>
#aryAiToolOwnerSettings .ary-tool-editor{display:grid;gap:9px}
#aryAiToolOwnerSettings label{display:grid;gap:4px;font-size:.91rem}
#aryAiToolOwnerSettings input:not([type=checkbox]),#aryAiToolOwnerSettings select,#aryAiToolOwnerSettings textarea{box-sizing:border-box;width:100%;padding:9px;border-radius:8px;background:var(--panel,#171a23);color:inherit;border:1px solid #7777}
#aryAiToolOwnerSettings .ary-tool-editor-actions{display:flex;flex-wrap:wrap;gap:6px}
#aryAiToolOwnerSettings .ary-tool-editor-actions button{min-height:38px}
</style>`;
root.querySelector(".ary-ai-gateway-settings-body")?.append(wrap);
const $=id=>document.getElementById(id);
const status=s=>{$("aryToolEditStatus").textContent=String(s||"");};
function listItems(){
 const items=defaults().map(t=>({...t,kind:"ai"}));
 for(const t of overrides.filter(t=>t.id.startsWith("custom-")))items.push({...t,kind:"ai"});
 const seen=new Set();
 for(const tile of document.querySelectorAll("#allTools .tool[data-panel]")){
  const panel=String(tile.dataset.panel||"");
  if(!panel||panel==="aiStudio"||seen.has(panel.toLowerCase()))continue;
  seen.add(panel.toLowerCase());
  items.push({id:"site-"+panel.toLowerCase(),kind:"site",
   name:tile.querySelector("b")?.textContent||panel,
   icon:tile.querySelector(".ico")?.textContent?.trim()||"✦",
   description:tile.querySelector("small")?.textContent||"",mode:"chat",prompt:""});
 }
 return items.map(t=>({...t,...overrides.find(o=>o.id===t.id)}));
}
function selectedItem(){
 return listItems().find(t=>t.id===$("aryToolEditSelect").value)||null;
}
function showSelected(){
 const item=selectedItem();if(!item)return;
 $("aryToolEditName").value=item.name||"";
 $("aryToolEditIcon").value=item.icon||"✦";
 $("aryToolEditDesc").value=item.description||"";
 $("aryToolEditMode").value=item.mode||"chat";
 $("aryToolEditPrompt").value=item.prompt||"";
 $("aryToolEditOrder").value=item.order??"";
 $("aryToolEditHidden").checked=item.hidden===true;
 const site=item.kind==="site";
 $("aryToolEditMode").disabled=site;
 $("aryToolEditPrompt").disabled=site;
 status(site?"Menu website: fungsi bawaan tetap aktif. Di sini kamu dapat mengganti tampilannya dalam menu AI.":
  "Fungsi AI menggunakan mode di atas. Tidak dapat memasang skrip atau API baru hanya dengan mengganti label.");
}
function renderSelect(preferred=""){
 const items=listItems(),select=$("aryToolEditSelect");
 select.replaceChildren();
 for(const item of items){
  const opt=document.createElement("option");opt.value=item.id;
  opt.textContent=(item.kind==="site"?"Website · ":"AI · ")+(item.name||item.id);
  select.append(opt);
 }
 if(preferred&&items.some(t=>t.id===preferred))select.value=preferred;
 showSelected();
}
async function req(method="GET",payload){
 const res=await fetch("/api/ai/tools/config",{method,credentials:"same-origin",cache:"no-store",
  headers:payload?{"content-type":"application/json"}:{},
  body:payload?JSON.stringify(payload):undefined});
 const json=await res.json().catch(()=>({}));
 if(!res.ok||!json.ok)throw Error(json.error||"Pengaturan alat tidak tersedia");
 return json;
}
async function loadToolConfig(preferred=""){
 const data=await req();
 overrides=Array.isArray(data.tools)?data.tools:[];
 window.ARYANZZ_TOOL_CONFIG=overrides;
 window.dispatchEvent(new Event("aryanzz:tools-updated"));
 wrap.hidden=data.owner!==true;
 if(data.owner)renderSelect(preferred);
 return data;
}
window.ARYANZZ_loadToolConfig=loadToolConfig;
async function save(){
 const item=selectedItem();if(!item)return;
 const body={id:item.id,name:$("aryToolEditName").value,icon:$("aryToolEditIcon").value,
  description:$("aryToolEditDesc").value,hidden:$("aryToolEditHidden").checked};
 const order=$("aryToolEditOrder").value;
 if(order!=="")body.order=Number(order);
 if(item.kind!=="site"){body.mode=$("aryToolEditMode").value;body.prompt=$("aryToolEditPrompt").value;}
 try{
  await req("POST",body);await loadToolConfig(item.id);
  status("Tersimpan. Perubahan menu AI berlaku untuk pengguna lain setelah memuat ulang.");
 }catch(error){status("Gagal menyimpan: "+error.message);}
}
async function reset(){
 const item=selectedItem();if(!item||!confirm("Reset alat ini? Alat kustom akan dihapus."))return;
 try{await req("DELETE",{id:item.id});await loadToolConfig();status("Pengaturan dikembalikan ke bawaan.");}
 catch(error){status("Gagal mereset: "+error.message);}
}
async function add(){
 const id="custom-"+crypto.randomUUID().replace(/-/g,"").slice(0,16);
 try{
  await req("POST",{id,name:"Alat AI Baru",icon:"✦",description:"Alat AI yang dapat disesuaikan",
   mode:"chat",prompt:"Bantu saya mengerjakan tugas berikut secara jelas: ",hidden:false});
  await loadToolConfig(id);
  status("Alat AI baru dibuat. Ubah nama, fungsi dan prompt, lalu Simpan.");
 }catch(error){status("Gagal membuat alat: "+error.message);}
}
$("aryToolEditSelect").addEventListener("change",showSelected);
$("aryToolEditSave").addEventListener("click",()=>void save());
$("aryToolEditReset").addEventListener("click",()=>void reset());
$("aryToolEditCreate").addEventListener("click",()=>void add());
$("aryAiSettingsOpen")?.addEventListener("click",()=>void loadToolConfig().catch(e=>status(e.message)));
})();
