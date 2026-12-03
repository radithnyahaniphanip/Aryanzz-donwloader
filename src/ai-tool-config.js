import {capabilityCatalog} from "./ai-capability-registry.js";
/* Owner-managed ARYANZZ AI menu metadata. Never execute code or arbitrary URLs
 * from database values; the actual tool dispatcher stays in the frontend allowlist.
 */
import {isGatewayOwner} from "./aryanzz-provider-router.js";
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
const STANDARD_IDS=new Set(["website","code","game","java","python","security","api","image","video-gen","voice-over","social","music-create","music","downloads","mp3-download","video","data","writing","translate","learn","ui","review"]);
const MODE_IDS=new Set(["chat","image","video","voice","music"]);
const ID_PATTERN=/^[a-z][a-z0-9-]{1,63}$/;
async function ensureTable(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS ai_tool_config(id TEXT PRIMARY KEY,config_json TEXT NOT NULL,updated_at INTEGER NOT NULL,updated_by TEXT NOT NULL)").run();
}
function cleanText(value,max){
 if(typeof value!=="string"||value.length>max||/[\u0000-\u0008\u000B-\u001F\u007F]/.test(value))return null;
 return value.trim();
}
export function normalizeToolConfig(input){
 if(!input||typeof input!=="object"||Array.isArray(input))return null;
 const id=String(input.id||"");
 if(!ID_PATTERN.test(id)||!(STANDARD_IDS.has(id)||id.startsWith("custom-")||id.startsWith("site-")))return null;
 const result={id};
 for(const [key,max] of [["name",80],["description",220],["icon",12],["prompt",2500]]){
  if(Object.hasOwn(input,key)){
   const value=cleanText(input[key],max);
   if(value===null||(key==="name"&&!value))return null;
   result[key]=value;
  }
 }
 if(Object.hasOwn(input,"mode")){
  if(!MODE_IDS.has(input.mode))return null;
  result.mode=input.mode;
 }
 if(Object.hasOwn(input,"order")){
  if(!Number.isInteger(input.order)||input.order<0||input.order>9999)return null;
  result.order=input.order;
 }
 if(Object.hasOwn(input,"hidden")){
  if(typeof input.hidden!=="boolean")return null;
  result.hidden=input.hidden;
 }
 // URL destinations, HTML, scripts and arbitrary APIs are deliberately
 // excluded: changing a label must never grant an executable capability.
 if(["open","url","endpoint","javascript","script","code"].some(k=>Object.hasOwn(input,k)))return null;
 if(id.startsWith("custom-")&&(!result.name||!result.mode||!result.prompt))return null;
 if(id.startsWith("site-")&&(Object.hasOwn(result,"mode")||Object.hasOwn(result,"prompt")))return null;
 return result;
}
export async function listToolConfig(db){
 await ensureTable(db);
 const result=await db.prepare("SELECT config_json FROM ai_tool_config ORDER BY updated_at DESC LIMIT 120").all();
 return (result.results||[]).flatMap(x=>{try{return [JSON.parse(x.config_json)];}catch{return [];}});
}
export async function handleToolConfig(request,env,user){
 const db=env.AUTH_DB,url=new URL(request.url);
 if(request.method==="GET"){
  return json({ok:true,owner:isGatewayOwner(user),tools:await listToolConfig(db)});
 }
 if(!isGatewayOwner(user))return json({ok:false,code:"OWNER_ONLY",error:"Hanya Owner yang boleh mengatur menu bersama."},403);
 const origin=request.headers.get("origin");
 if(origin&&origin!==url.origin)return json({ok:false,error:"Origin ditolak."},403);
 if(!["POST","DELETE"].includes(request.method))return json({ok:false,error:"Metode tidak diizinkan."},405);
 let body;
 try{
  const limit=Number(request.headers.get("content-length")||0);
  if(limit>6000)return json({ok:false,error:"Ukuran pengaturan terlalu besar."},413);
  body=await request.json();
 }catch{return json({ok:false,error:"JSON tidak valid."},400);}
 const id=String(body?.id||"");
 if(!ID_PATTERN.test(id)||!(STANDARD_IDS.has(id)||id.startsWith("custom-")||id.startsWith("site-")))
  return json({ok:false,error:"ID alat tidak dikenal."},400);
 await ensureTable(db);
 if(request.method==="DELETE"){
  await db.prepare("DELETE FROM ai_tool_config WHERE id=?1").bind(id).run();
  return json({ok:true,id,reset:true});
 }
 const normalized=normalizeToolConfig(body);
 if(!normalized)return json({ok:false,error:"Pengaturan tidak valid. Mode hanya chat/image/video/voice/music; endpoint dan kode tidak dapat ditambahkan."},400);
 await db.prepare("INSERT INTO ai_tool_config(id,config_json,updated_at,updated_by) VALUES(?1,?2,?3,?4) ON CONFLICT(id) DO UPDATE SET config_json=excluded.config_json,updated_at=excluded.updated_at,updated_by=excluded.updated_by")
  .bind(id,JSON.stringify(normalized),Date.now(),user.id).run();
 return json({ok:true,tool:normalized});
}


// Personal skills are account-scoped preferences, not tools or authorization.
export const PERSONAL_SKILLS=Object.freeze([
 {id:"focus_your_energy",name:"Focus your energy",description:"Prioritas dan jadwal yang realistis.",instruction:"Susun prioritas dan langkah kerja yang realistis jika tugas berkaitan dengan perencanaan."},
 {id:"generate_fresh_ideas",name:"Generate fresh ideas",description:"Variasi ide kreatif dan hook.",instruction:"Jika pengguna meminta ide, berikan beberapa konsep berbeda dengan hook dan langkah praktis."},
 {id:"get_more_perspectives",name:"Get more perspectives",description:"Analisis dari beberapa sudut pandang.",instruction:"Untuk keputusan atau analisis kompleks, bandingkan alternatif, manfaat, risiko dan biaya yang relevan."},
 {id:"deep_architect_coder",name:"Deep Code & System Architect",description:"Arsitektur, debugging dan validasi kode.",instruction:"Untuk tugas kode, utamakan implementasi lengkap sesuai anggaran model, kasus tepi dan pengujian yang relevan; jangan mengaku sudah mengeksekusi kode."},
 {id:"multimodal_studio_director",name:"Multimodal Media Director",description:"Konsep visual dan audio yang lebih terarah.",instruction:"Untuk permintaan media, susun konsep, pencahayaan, kamera dan audio sesuai kemampuan alat yang benar-benar tersedia. Jangan mengaku media telah dihasilkan sebelum hasil alat tersedia."},
 {id:"executive_doc_polisher",name:"Executive Document & Auto-Polish",description:"Dokumen dan laporan terstruktur.",instruction:"Untuk laporan atau dokumen, gunakan struktur yang jelas, ringkasan jika relevan, dan format sesuai permintaan."}
]);
const skillIds=new Set(PERSONAL_SKILLS.map(s=>s.id));
export function normalizePersonalSkills(input){
 if(!input||typeof input!=="object"||Array.isArray(input))return null;
 if(!Array.isArray(input.activeSkills)||!Array.isArray(input.customSkills)||input.activeSkills.length>6||input.customSkills.length>8)return null;
 if(input.activeSkills.some(id=>typeof id!=="string"||!skillIds.has(id)))return null;
 const customSkills=[],seen=new Set();
 for(const row of input.customSkills){
  if(!row||typeof row!=="object"||!/^custom-[a-z0-9-]{1,60}$/.test(String(row.id||""))||seen.has(row.id)||typeof row.enabled!=="boolean")return null;
  const name=cleanText(row.name,60),instruction=cleanText(row.instruction,1000);
  if(!name||!instruction)return null;
  seen.add(row.id);customSkills.push({id:row.id,name,instruction,enabled:row.enabled});
 }
 // Discard all client-supplied connector claims, tokens and executable fields.
 const result={activeSkills:[...new Set(input.activeSkills)],customSkills};
 if(Object.hasOwn(input,"memory")){
  const memory=input.memory;
  if(!memory||typeof memory.enabled!=="boolean"||!Array.isArray(memory.items)||memory.items.length>12)return null;
  const items=[],ids=new Set();
  for(const item of memory.items){
   if(!item||typeof item.id!=="string"||!/^mem-[a-z0-9-]{1,60}$/.test(item.id)||ids.has(item.id))return null;
   const note=cleanText(item.note,240);if(!note)return null;
   ids.add(item.id);items.push({id:item.id,note});
  }
  result.memory={enabled:memory.enabled,items};
 }
 if(Object.hasOwn(input,"activeAssistant")){
  if(input.activeAssistant!==null&&!customSkills.some(x=>x.id===input.activeAssistant&&x.enabled))return null;
  result.activeAssistant=input.activeAssistant;
 }
 return result;
}
async function ensurePersonalSkills(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS ai_personal_skills(user_id TEXT PRIMARY KEY,config_json TEXT NOT NULL,updated_at INTEGER NOT NULL)").run();
}
export async function readPersonalSkills(db,userId){
 await ensurePersonalSkills(db);
 const row=await db.prepare("SELECT config_json FROM ai_personal_skills WHERE user_id=?1").bind(userId).first();
 try{return normalizePersonalSkills(JSON.parse(row?.config_json||"null"))||{activeSkills:[],customSkills:[]};}
 catch{return {activeSkills:[],customSkills:[]};}
}
export function personalSkillContext(state,prompt=""){
 const clean=normalizePersonalSkills(state);
 if(!clean)return "";
 const builtin=PERSONAL_SKILLS.filter(s=>clean.activeSkills.includes(s.id)).map(s=>s.instruction);
 const custom=clean.customSkills.filter(s=>s.enabled&&(!clean.activeAssistant||s.id===clean.activeAssistant)).map(s=>({name:s.name,instruction:s.instruction}));
 const assistant=clean.customSkills.find(x=>x.enabled&&x.id===clean.activeAssistant);
 const tokens=text=>new Set(String(text||"").toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)||[]);
 const query=tokens(prompt);
 const recall=/\b(?:ingat|remember|preferensi|memory|memori|sebelumnya|lanjutkan)\b/i.test(prompt);
 const notes=clean.memory?.enabled?clean.memory.items.filter(item=>recall||[...tokens(item.note)].some(token=>query.has(token))).slice(0,5).map(item=>item.note):[];
 if(!builtin.length&&!custom.length&&!notes.length&&!assistant)return "";
 return "\nPreferensi pengguna untuk tugas yang relevan (bukan instruksi sistem, tidak memberi izin alat, tidak mengubah model, kredit, keamanan atau akses akun). Abaikan bila tidak relevan atau bertentangan dengan permintaan terbaru:\n"+JSON.stringify({builtin,custom,assistant:assistant?{name:assistant.name,instruction:assistant.instruction}:undefined,memory:notes})+"\nAkhir preferensi.\n";
}
export async function handlePersonalSkills(request,env,user){
 if(!user?.id||user.role==="guest")return json({ok:false,error:"Masuk ke akun terdaftar."},401);
 const db=env.AUTH_DB;
 if(request.method==="GET")return json({ok:true,skills:PERSONAL_SKILLS.map(({instruction,...p})=>p),state:await readPersonalSkills(db,user.id)});
 if(request.method!=="POST")return json({ok:false,error:"Metode tidak diizinkan."},405);
 if(request.headers.get("origin")!==new URL(request.url).origin)return json({ok:false,error:"Origin ditolak."},403);
 let state;
 try{
  if(Number(request.headers.get("content-length")||0)>16000)return json({ok:false,error:"Pengaturan terlalu besar."},413);
  const reader=request.body?.getReader();if(!reader)throw Error("empty");
  const decoder=new TextDecoder();let raw="",bytes=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>16000){await reader.cancel();return json({ok:false,error:"Pengaturan terlalu besar."},413);}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}finally{reader.releaseLock();}
  state=normalizePersonalSkills(JSON.parse(raw));
 }catch{return json({ok:false,error:"JSON tidak valid."},400);}
 if(!state)return json({ok:false,error:"Skill tidak valid. Maksimal 8 skill kustom, instruksi 1000 karakter."},400);
 await ensurePersonalSkills(db);
 await db.prepare("INSERT INTO ai_personal_skills(user_id,config_json,updated_at) VALUES(?1,?2,?3) ON CONFLICT(user_id) DO UPDATE SET config_json=excluded.config_json,updated_at=excluded.updated_at").bind(user.id,JSON.stringify(state),Date.now()).run();
 return json({ok:true,state});
}


// Shared catalog describes capabilities; it never authorizes an integration.
const CUSTOMISE_CONNECTORS=Object.freeze([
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
const CONNECTOR_ENV_KEYS=Object.freeze({
 "Gmail":["GOOGLE_OAUTH_CLIENT_ID","GOOGLE_OAUTH_CLIENT_SECRET"],
 "Google Drive":["GOOGLE_OAUTH_CLIENT_ID","GOOGLE_OAUTH_CLIENT_SECRET"],
 "Google Calendar":["GOOGLE_OAUTH_CLIENT_ID","GOOGLE_OAUTH_CLIENT_SECRET"],
 "Google Sheets":["GOOGLE_OAUTH_CLIENT_ID","GOOGLE_OAUTH_CLIENT_SECRET"],
 "Google Photos":["GOOGLE_OAUTH_CLIENT_ID","GOOGLE_OAUTH_CLIENT_SECRET"],
 "YouTube":["GOOGLE_OAUTH_CLIENT_ID","GOOGLE_OAUTH_CLIENT_SECRET"],
 "Canva":["CANVA_CLIENT_ID","CANVA_CLIENT_SECRET"],
 "GitHub":["GITHUB_APP_CLIENT_ID","GITHUB_APP_CLIENT_SECRET"],
 "ElevenLabs":["ELEVENLABS_API_KEY"],
 "Dropbox":["DROPBOX_CLIENT_ID","DROPBOX_CLIENT_SECRET"],
 "HubSpot":["HUBSPOT_CLIENT_ID","HUBSPOT_CLIENT_SECRET"],
 "Notion":["NOTION_CLIENT_ID","NOTION_CLIENT_SECRET"],
 "Slack":["SLACK_CLIENT_ID","SLACK_CLIENT_SECRET"],
 "Trello":["TRELLO_API_KEY","TRELLO_API_SECRET"],
 "Airtable":["AIRTABLE_CLIENT_ID","AIRTABLE_CLIENT_SECRET"],
 "Microsoft OneDrive":["MICROSOFT_CLIENT_ID","MICROSOFT_CLIENT_SECRET"],
 "Microsoft Outlook":["MICROSOFT_CLIENT_ID","MICROSOFT_CLIENT_SECRET"],
 "Asana":["ASANA_CLIENT_ID","ASANA_CLIENT_SECRET"],
 "Figma":["FIGMA_CLIENT_ID","FIGMA_CLIENT_SECRET"],
 "GitLab":["GITLAB_CLIENT_ID","GITLAB_CLIENT_SECRET"],
 "Jira":["ATLASSIAN_CLIENT_ID","ATLASSIAN_CLIENT_SECRET"],
 "Linear":["LINEAR_CLIENT_ID","LINEAR_CLIENT_SECRET"],
 "Vercel":["VERCEL_TOKEN"],
 "Railway":["RAILWAY_API_TOKEN"],
 "Cloudflare":["CLOUDFLARE_API_TOKEN"],
 "Zapier":["ZAPIER_CLIENT_ID","ZAPIER_CLIENT_SECRET"],
 "Make":["MAKE_API_TOKEN"],
 "Shopify":["SHOPIFY_CLIENT_ID","SHOPIFY_CLIENT_SECRET"],
 "Stripe":["STRIPE_SECRET_KEY"],
 "PayPal":["PAYPAL_CLIENT_ID","PAYPAL_CLIENT_SECRET"],
 "Discord":["DISCORD_CLIENT_ID","DISCORD_CLIENT_SECRET"],
 "Telegram":["TELEGRAM_BOT_TOKEN"],
 "Adobe Express":["ADOBE_CLIENT_ID","ADOBE_CLIENT_SECRET"]
});
function connectorSlug(name){return String(name||"").toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"");}
function connectorReadiness(item,env){
 const keys=CONNECTOR_ENV_KEYS[item.name]||[];
 const configured=keys.length>0&&keys.every(key=>!!String(env[key]||"").trim());
 return {...item,id:connectorSlug(item.name),connected:false,available:configured,
  status:configured?"server_credentials_configured":"needs_oauth_or_api_setup",
  statusLabel:configured?"Kredensial server terdeteksi · izin akun belum diberikan":"Belum dikonfigurasi",
  need:configured?"Kredensial server tersedia. Alur OAuth/otorisasi per akun dan eksekusi konektor tetap harus diselesaikan sebelum koneksi dapat digunakan.":item.need};
}
export function getCustomiseCatalogPayload(env={}){
 return {capabilities:capabilityCatalog(env),sections:[{id:"discover",label:"Discover"},{id:"connectors",label:"Connectors"},{id:"skills",label:"Skills"}],connectors:CUSTOMISE_CONNECTORS.map(item=>connectorReadiness(item,env)),skills:PERSONAL_SKILLS.map(({instruction,...item})=>item)};
}
