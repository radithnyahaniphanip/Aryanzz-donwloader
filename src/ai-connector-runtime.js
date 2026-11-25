/* ARYANZZ connector runtime. */
const JSON_HEADERS={"content-type":"application/json; charset=utf-8","cache-control":"no-store"};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:JSON_HEADERS});
export function isConnectorIntent(text){
 return /\b(?:gmail|email|drive|calendar|sheets|github)\b/i.test(String(text||""));
}

const CONNECTORS=[
 {id:"gmail",provider:"google",name:"Gmail",icon:"✉️",group:"Populer",desc:"Cari dan baca email; kirim email setelah konfirmasi.",need:"Google OAuth dengan izin Gmail read/send."},
 {id:"drive",provider:"google",name:"Google Drive",icon:"🗂️",group:"Populer",desc:"Cari file dan folder di Drive.",need:"Google OAuth dengan izin Drive read dan file."},
 {id:"calendar",provider:"google",name:"Google Calendar",icon:"📅",group:"Populer",desc:"Lihat jadwal dan buat acara setelah konfirmasi.",need:"Google OAuth dengan izin Calendar read/write."},
 {id:"sheets",provider:"google",name:"Google Sheets",icon:"▦",group:"Populer",desc:"Baca dan perbarui spreadsheet setelah konfirmasi.",need:"Google OAuth dengan izin Sheets read/write."},
 {id:"github",provider:"github",name:"GitHub",icon:"⌘",group:"Developer",desc:"Cari repository publik dan buat issue setelah konfirmasi.",need:"GitHub OAuth dengan akses repository publik."}
];
const GOOGLE_SCOPE={
 gmail:["https://www.googleapis.com/auth/gmail.readonly","https://www.googleapis.com/auth/gmail.send"],
 drive:["https://www.googleapis.com/auth/drive.readonly","https://www.googleapis.com/auth/drive.file"],
 calendar:["https://www.googleapis.com/auth/calendar.readonly","https://www.googleapis.com/auth/calendar.events"],
 sheets:["https://www.googleapis.com/auth/spreadsheets.readonly","https://www.googleapis.com/auth/spreadsheets"]
};
const GITHUB_SCOPE=["read:user","user:email","public_repo"];
const ACTIONS={
 "gmail.search":{provider:"google",connector:"gmail",write:false,description:"Cari email Gmail berdasarkan query."},
 "gmail.read":{provider:"google",connector:"gmail",write:false,description:"Baca satu email Gmail menggunakan messageId."},
 "gmail.send":{provider:"google",connector:"gmail",write:true,description:"Kirim email; selalu minta konfirmasi pengguna."},
 "drive.search":{provider:"google",connector:"drive",write:false,description:"Cari file dan folder Google Drive berdasarkan nama."},
 "calendar.list":{provider:"google",connector:"calendar",write:false,description:"Lihat acara kalender dalam rentang waktu."},
 "calendar.create":{provider:"google",connector:"calendar",write:true,description:"Buat acara kalender; selalu minta konfirmasi pengguna."},
 "sheets.read":{provider:"google",connector:"sheets",write:false,description:"Baca rentang sel Google Sheets."},
 "sheets.update":{provider:"google",connector:"sheets",write:true,description:"Ubah rentang sel Google Sheets; selalu minta konfirmasi pengguna."},
 "github.repos.search":{provider:"github",connector:"github",write:false,description:"Cari repository publik GitHub."},
 "github.issue.create":{provider:"github",connector:"github",write:true,description:"Buat issue di repository publik; selalu minta konfirmasi pengguna."}
};
const utf8=new TextEncoder(),decoder=new TextDecoder();
const b64=bytes=>btoa(Array.from(bytes,x=>String.fromCharCode(x)).join(""));
const unb64=value=>Uint8Array.from(atob(String(value||"")),c=>c.charCodeAt(0));
const b64url=bytes=>b64(bytes).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const unb64url=value=>unb64(String(value||"").replace(/-/g,"+").replace(/_/g,"/"));
const randomToken=(size=32)=>{const bytes=crypto.getRandomValues(new Uint8Array(size));return b64url(bytes);};
const sha256=async value=>new Uint8Array(await crypto.subtle.digest("SHA-256",utf8.encode(String(value))));
function keyBytes(env){
 const value=String(env.ARYANZZ_CONNECTOR_ENCRYPTION_KEY||"").trim();
 if(/^[a-f0-9]{64}$/i.test(value))return Uint8Array.from(value.match(/.{2}/g),x=>parseInt(x,16));
 const bytes=unb64url(value);
 if(bytes.length!==32)throw Error("CONNECTOR_ENCRYPTION_KEY_INVALID");
 return bytes;
}
async function encryptValue(env,value){
 const key=await crypto.subtle.importKey("raw",keyBytes(env),{name:"AES-GCM"},false,["encrypt"]);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,utf8.encode(JSON.stringify(value)));
 return {cipher:b64url(new Uint8Array(cipher)),iv:b64url(iv)};
}
async function decryptValue(env,cipher,iv){
 const key=await crypto.subtle.importKey("raw",keyBytes(env),{name:"AES-GCM"},false,["decrypt"]);
 const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64url(iv)},key,unb64url(cipher));
 return JSON.parse(decoder.decode(plain));
}
function isConfigured(env,provider){
 const key=!!String(env.ARYANZZ_CONNECTOR_ENCRYPTION_KEY||"").trim();
 if(provider==="google")return key&&!!env.GOOGLE_CLIENT_ID&&!!env.GOOGLE_CLIENT_SECRET;
 if(provider==="github")return key&&!!env.GITHUB_OAUTH_CLIENT_ID&&!!env.GITHUB_OAUTH_CLIENT_SECRET;
 return false;
}
function publicOrigin(request,env){
 const origin=String(env.ARYANZZ_PUBLIC_ORIGIN||new URL(request.url).origin);
 const url=new URL(origin);
 if(url.protocol!=="https:")throw Error("CONNECTOR_HTTPS_REQUIRED");
 return url.origin;
}
async function ensureConnectorTables(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS ai_connector_connections(user_id TEXT NOT NULL,provider TEXT NOT NULL,account_email TEXT,scopes_json TEXT NOT NULL,token_cipher TEXT NOT NULL,token_iv TEXT NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(user_id,provider))").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS ai_connector_oauth_states(state_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL,provider TEXT NOT NULL,connector_id TEXT NOT NULL,verifier_cipher TEXT NOT NULL,verifier_iv TEXT NOT NULL,expires_at INTEGER NOT NULL,created_at INTEGER NOT NULL)").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS ai_connector_pending_actions(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,provider TEXT NOT NULL,action TEXT NOT NULL,payload_cipher TEXT NOT NULL,payload_iv TEXT NOT NULL,expires_at INTEGER NOT NULL,created_at INTEGER NOT NULL)").run();
 await db.prepare("CREATE INDEX IF NOT EXISTS idx_ai_connector_pending_user ON ai_connector_pending_actions(user_id,expires_at)").run();
}
async function connectionRow(db,userId,provider){
 await ensureConnectorTables(db);
 return db.prepare("SELECT user_id,provider,account_email,scopes_json,token_cipher,token_iv,updated_at FROM ai_connector_connections WHERE user_id=?1 AND provider=?2").bind(userId,provider).first();
}
function scopeSet(row){
 try{const value=JSON.parse(row&&row.scopes_json||"[]");return new Set(Array.isArray(value)?value.filter(x=>typeof x==="string"):[]);}catch{return new Set();}
}
function requiredScopes(connector){return connector==="github"?GITHUB_SCOPE:(GOOGLE_SCOPE[connector]||[]);}
function hasRequiredScopes(row,connector){const scopes=scopeSet(row);return requiredScopes(connector).every(scope=>scopes.has(scope));}
export async function getAiConnectorCatalog(env,db,userId){
 await ensureConnectorTables(db);
 const rows=await db.prepare("SELECT provider,account_email,scopes_json FROM ai_connector_connections WHERE user_id=?1").bind(userId).all();
 const map=new Map((rows.results||[]).map(row=>[row.provider,row]));
 const implemented=CONNECTORS.map(item=>{
  const row=map.get(item.provider),available=isConfigured(env,item.provider),connected=!!row&&hasRequiredScopes(row,item.id);
  return {...item,available,connected,account:connected?String(row.account_email||""):null,
   status:connected?"connected":available?"not_connected":"not_configured",
   connectUrl:available?"/api/ai/connectors/"+item.provider+"/start?connector="+encodeURIComponent(item.id):null};
 });
 const other=[
  ["Canva","🎨","Populer","Desain dan presentasi"],["ElevenLabs","▥","Baru & patut dicoba","Voice AI dan audio"],
  ["iCloud Mail","📨","Baru & patut dicoba","Email iCloud"],["iCloud Calendar","🗓️","Baru & patut dicoba","Kalender iCloud"],
  ["Dropbox","📦","Usaha kecil","Berkas dan folder"],["HubSpot","🟠","Usaha kecil","CRM dan penjualan"],
  ["Notion","📓","Produktivitas","Catatan dan database tim"],["Slack","💬","Produktivitas","Pesan dan kanal kerja"],
  ["Trello","🗃️","Produktivitas","Papan tugas"],["Airtable","▦","Produktivitas","Database ringan"],
  ["Microsoft OneDrive","☁️","Produktivitas","Cloud storage dan Office"],["Microsoft Outlook","📧","Produktivitas","Email dan kalender"],
  ["Asana","✅","Produktivitas","Proyek tim"],["Figma","🎛️","Developer","Desain antarmuka"],
  ["GitLab","🦊","Developer","Repository dan CI"],["Jira","🧩","Developer","Tiket dan sprint"],
  ["Linear","◈","Developer","Issue tracker"],["Vercel","▲","Developer","Deploy frontend"],
  ["Railway","🚆","Developer","Deploy aplikasi"],["Cloudflare","☁️","Developer","Workers dan DNS"],
  ["Zapier","⚡","Bisnis","Otomasi workflow"],["Make","🔁","Bisnis","Otomasi integrasi"],
  ["Shopify","🛍️","Bisnis","Toko online"],["Stripe","💳","Bisnis","Pembayaran"],
  ["PayPal","🪙","Bisnis","Pembayaran"],["Discord","🎧","Media","Komunitas"],
  ["Telegram","✈️","Media","Bot dan kanal"],["YouTube","▶️","Media","Channel dan playlist"],
  ["Google Photos","🌼","Media","Album foto"],["Adobe Express","🖼️","Media","Desain dan media"]
 ].map(([name,icon,group,desc])=>({name,icon,group,desc,need:"Adapter OAuth/API dan izin akun belum dipasang.",provider:null,available:false,connected:false,status:"not_implemented",account:null,connectUrl:null}));
 return [...implemented,...other];
}
export async function connectorChatContext(env,db,userId){
 const catalog=await getAiConnectorCatalog(env,db,userId),connected=catalog.filter(x=>x.connected);
 const actions=Object.entries(ACTIONS).filter(([,spec])=>connected.some(c=>c.id===spec.connector)).map(([id,spec])=>({id,description:spec.description,write:spec.write}));
 const names=connected.length?connected.map(x=>x.name+(x.account?" ("+x.account+")":"")).join(", "):"tidak ada";
 const available=actions.length?actions.map(x=>x.id+(x.write?" [perlu konfirmasi]":" [baca]")).join(", "):"tidak ada";
 return {catalog,connected,actions,hasConnected:connected.length>0,
  context:"KONEKTOR ARYANZZ: akun terhubung: "+names+". Aksi server yang tersedia: "+available+". Gunakan hanya aksi yang tercantum. Aksi tulis tidak boleh dijalankan sebelum pengguna menekan tombol konfirmasi. Jangan mengaku aksi berhasil tanpa hasil sukses API."};
}
export function connectorPlannerSystem(context){
 const rows=(context&&context.actions||[]).map(item=>({action:item.id,description:item.description,confirmationRequired:item.write}));
 return "Kamu perencana aksi konektor ARYANZZ. Pilih hanya aksi dari daftar yang diizinkan. Jangan membuat endpoint, URL, scope, konektor, atau nama aksi baru. Jangan bertindak untuk pertanyaan hipotetis. Jangan mengarang parameter wajib; jika kurang, kembalikan actions kosong. Aksi baca boleh dijalankan bila jelas diminta. Aksi tulis hanya diajukan sebagai proposal dan menunggu klik konfirmasi. Jangan meminta password, token, OTP, atau kredensial. Maksimal 2 aksi dan 1 aksi tulis. Kembalikan JSON murni tanpa Markdown: {\"actions\":[{\"action\":\"...\",\"args\":{...}}]}. Jika tidak ada aksi, kembalikan {\"actions\":[]}. Aksi yang diizinkan: "+JSON.stringify(rows)+".";
}
export function isConnectorIntent(text){
 const s=String(text||"");
 return /\b(?:gmail|email|e-mail|drive|calendar|kalender|jadwal|sheets|spreadsheet|github|repository|repo|issue)\b/i.test(s)&&
  /\b(?:cari|temukan|baca|lihat|cek|periksa|tampilkan|buat|tulis|kirim|jadwalkan|ubah|update|isi|tambahkan|search|read|show|check|create|send|schedule|find)\b/i.test(s);
}
export function parseConnectorPlan(text){
 const source=String(text||"").trim().replace(new RegExp("^"+String.fromCharCode(96).repeat(3)+"(?:json)?\\\\s*","i"),"").replace(new RegExp("\\\\s*"+String.fromCharCode(96).repeat(3)+"$"),"");
 const start=source.indexOf("{"),end=source.lastIndexOf("}");
 if(start<0||end<=start)return [];
 let parsed;try{parsed=JSON.parse(source.slice(start,end+1));}catch{return [];}
 if(!parsed||!Array.isArray(parsed.actions)||parsed.actions.length>2)return [];
 const seen=new Set(),out=[];
 for(const row of parsed.actions){
  const action=String(row&&row.action||"");
  if(!Object.hasOwn(ACTIONS,action)||seen.has(action)||!row.args||typeof row.args!=="object"||Array.isArray(row.args))continue;
  seen.add(action);out.push({action,args:row.args});
 }
 if(out.filter(x=>ACTIONS[x.action].write).length>1)return [];
 return out;
}
