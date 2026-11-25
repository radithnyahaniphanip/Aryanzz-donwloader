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
 "drive.create_text_file":{provider:"google",connector:"drive",write:true,description:"Buat file teks di Google Drive; selalu minta konfirmasi pengguna."},
 "calendar.list":{provider:"google",connector:"calendar",write:false,description:"Lihat acara kalender dalam rentang waktu."},
 "calendar.create":{provider:"google",connector:"calendar",write:true,description:"Buat acara kalender; selalu minta konfirmasi pengguna."},
 "sheets.read":{provider:"google",connector:"sheets",write:false,description:"Baca rentang sel Google Sheets."},
 "sheets.update":{provider:"google",connector:"sheets",write:true,description:"Ubah rentang sel Google Sheets; selalu minta konfirmasi pengguna."},
 "github.repos.search":{provider:"github",connector:"github",write:false,description:"Cari repository publik GitHub."},
 "github.issue.create":{provider:"github",connector:"github",write:true,description:"Buat issue di repository publik; selalu minta konfirmasi pengguna."}
};
const utf8=new TextEncoder(),decoder=new TextDecoder();
const b64=bytes=>btoa(Array.from(bytes,x=>String.fromCharCode(x)).join(""));
const unb64=value=>{let raw=String(value||"");raw+="=".repeat((4-raw.length%4)%4);return Uint8Array.from(atob(raw),c=>c.charCodeAt(0));};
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
 let keyReady=false;
 try{keyBytes(env);keyReady=true;}catch{}
 if(provider==="google")return keyReady&&!!env.GOOGLE_CLIENT_ID&&!!env.GOOGLE_CLIENT_SECRET;
 if(provider==="github")return keyReady&&!!env.GITHUB_OAUTH_CLIENT_ID&&!!env.GITHUB_OAUTH_CLIENT_SECRET;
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
 const schemas={"gmail.search":"{query:string,maxResults?:1..10}","gmail.read":"{messageId:string}","gmail.send":"{to:string,subject:string,body:string}","drive.search":"{query:string}","drive.create_text_file":"{name:string,content:string}","calendar.list":"{timeMin?:ISO,timeMax?:ISO,query?:string}; jika waktu tidak ada, server memakai 7 hari ke depan","calendar.create":"{summary:string,start:ISO,end:ISO,description?:string,timeZone?:IANA}","sheets.read":"{spreadsheetId:string,range:string contoh Sheet1!A1:D10}","sheets.update":"{spreadsheetId:string,range:string,values:array}","github.repos.search":"{query:string}","github.issue.create":"{owner:string,repo:string,title:string,body?:string}"};
 return "Kamu perencana aksi konektor ARYANZZ. Pilih hanya aksi dari daftar yang diizinkan. Jangan membuat endpoint, URL, scope, konektor, atau nama aksi baru. Jangan bertindak untuk pertanyaan hipotetis. Jangan mengarang parameter wajib; jika kurang, kembalikan actions kosong. Aksi baca boleh dijalankan bila jelas diminta. Aksi tulis hanya diajukan sebagai proposal dan menunggu klik konfirmasi. Jangan meminta password, token, OTP, atau kredensial. Maksimal 2 aksi dan 1 aksi tulis. Kembalikan JSON murni tanpa Markdown: {\"actions\":[{\"action\":\"...\",\"args\":{...}}]}. Jika tidak ada aksi, kembalikan {\"actions\":[]}. Skema parameter: "+JSON.stringify(schemas)+". Aksi yang diizinkan: "+JSON.stringify(rows)+". Waktu saat ini UTC: "+new Date().toISOString()+". Zona waktu default kalender: Asia/Jakarta.";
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

async function startOAuth(request,env,db,user,provider,connector){
 if(!isConfigured(env,provider))return json({ok:false,error:"OAuth "+provider+" belum dikonfigurasi di Cloudflare Worker."},503);
 if(provider==="google"&&!Object.hasOwn(GOOGLE_SCOPE,connector))return json({ok:false,error:"Connector Google tidak dikenal."},400);
 if(provider==="github"&&connector!=="github")return json({ok:false,error:"Connector GitHub tidak dikenal."},400);
 await ensureConnectorTables(db);
 const state=randomToken(32),verifier=randomToken(48),challenge=b64url(await sha256(verifier)),stateHash=b64url(await sha256(state));
 const encrypted=await encryptValue(env,{verifier}),now=Date.now();
 await db.prepare("DELETE FROM ai_connector_oauth_states WHERE expires_at<?1").bind(now).run();
 await db.prepare("INSERT INTO ai_connector_oauth_states(state_hash,user_id,provider,connector_id,verifier_cipher,verifier_iv,expires_at,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8)")
  .bind(stateHash,user.id,provider,connector,encrypted.cipher,encrypted.iv,now+600000,now).run();
 const origin=publicOrigin(request,env),redirectUri=origin+"/api/ai/connectors/"+provider+"/callback";
 const auth=provider==="google"?new URL("https://accounts.google.com/o/oauth2/v2/auth"):new URL("https://github.com/login/oauth/authorize");
 auth.searchParams.set("client_id",String(provider==="google"?env.GOOGLE_CLIENT_ID:env.GITHUB_OAUTH_CLIENT_ID));
 auth.searchParams.set("redirect_uri",redirectUri);
 auth.searchParams.set("response_type","code");
 auth.searchParams.set("state",state);
 if(provider==="google"){
  auth.searchParams.set("scope",["openid","email","profile",...GOOGLE_SCOPE[connector]].join(" "));
  auth.searchParams.set("access_type","offline");
  auth.searchParams.set("include_granted_scopes","true");
  auth.searchParams.set("prompt","consent");
  auth.searchParams.set("code_challenge",challenge);
  auth.searchParams.set("code_challenge_method","S256");
 }else{
  auth.searchParams.set("scope",GITHUB_SCOPE.join(" "));
  auth.searchParams.set("allow_signup","true");
 }
 return Response.redirect(auth.toString(),302);
}
async function finishOAuth(request,env,db,user,provider){
 const url=new URL(request.url),state=String(url.searchParams.get("state")||""),code=String(url.searchParams.get("code")||"");
 const origin=publicOrigin(request,env);
 const fail=reason=>Response.redirect(origin+"/?connector=error&reason="+encodeURIComponent(reason),302);
 if(url.searchParams.get("error"))return fail("oauth_denied");
 if(!state||!code||state.length>256||code.length>2048)return fail("oauth_response_invalid");
 const stateHash=b64url(await sha256(state));
 const row=await db.prepare("SELECT state_hash,user_id,provider,connector_id,verifier_cipher,verifier_iv,expires_at FROM ai_connector_oauth_states WHERE state_hash=?1 AND user_id=?2 AND provider=?3").bind(stateHash,user.id,provider).first();
 if(!row)return fail("oauth_state_invalid");
 await db.prepare("DELETE FROM ai_connector_oauth_states WHERE state_hash=?1").bind(stateHash).run();
 if(Number(row.expires_at)<Date.now())return fail("oauth_state_expired");
 let verifier;
 try{verifier=(await decryptValue(env,row.verifier_cipher,row.verifier_iv)).verifier;}catch{return fail("oauth_state_invalid");}
 const redirectUri=origin+"/api/ai/connectors/"+provider+"/callback";
 const tokenUrl=provider==="google"?"https://oauth2.googleapis.com/token":"https://github.com/login/oauth/access_token";
 const form={client_id:String(provider==="google"?env.GOOGLE_CLIENT_ID:env.GITHUB_OAUTH_CLIENT_ID),
  client_secret:String(provider==="google"?env.GOOGLE_CLIENT_SECRET:env.GITHUB_OAUTH_CLIENT_SECRET),code,redirect_uri:redirectUri};
 if(provider==="google"){form.grant_type="authorization_code";form.code_verifier=verifier;}
 const tokenResponse=await fetch(tokenUrl,{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded",accept:"application/json"},
  body:new URLSearchParams(form),signal:AbortSignal.timeout(18000),cache:"no-store"});
 const tokenData=await tokenResponse.json().catch(()=>({}));
 if(!tokenResponse.ok||!tokenData.access_token)return fail("oauth_token_exchange_failed");
 let accountEmail="",accountId="",scopeList=[];
 if(provider==="google"){
  const profile=await fetch("https://openidconnect.googleapis.com/v1/userinfo",{headers:{authorization:"Bearer "+tokenData.access_token},
   signal:AbortSignal.timeout(12000),cache:"no-store"});
  const identity=await profile.json().catch(()=>({}));
  if(!profile.ok||!identity.sub)return fail("oauth_identity_failed");
  accountEmail=String(identity.email||"").slice(0,254);
  accountId=String(identity.sub);
  scopeList=String(tokenData.scope||"").split(/\s+/).filter(Boolean);
  if(!scopeList.length)scopeList=["openid","email","profile",...GOOGLE_SCOPE[row.connector_id]];
 }else{
  const profile=await fetch("https://api.github.com/user",{headers:{authorization:"Bearer "+tokenData.access_token,accept:"application/vnd.github+json",
   "x-github-api-version":"2022-11-28","user-agent":"ARYANZZ-AI"},signal:AbortSignal.timeout(12000),cache:"no-store"});
  const identity=await profile.json().catch(()=>({}));
  if(!profile.ok||!identity.id)return fail("oauth_identity_failed");
  accountEmail=String(identity.email||identity.login||"").slice(0,254);
  accountId=String(identity.id);
  scopeList=String(tokenData.scope||"").split(/[,\s]+/).filter(Boolean);
  if(!scopeList.length)scopeList=GITHUB_SCOPE;
 }
 const existing=await connectionRow(db,user.id,provider);
 let previous={};
 if(existing){try{previous=await decryptValue(env,existing.token_cipher,existing.token_iv);}catch{}}
 const sameAccount=!previous.account_id||previous.account_id===accountId;
 if(provider==="google"&&sameAccount&&previous.refresh_token&&!tokenData.refresh_token)tokenData.refresh_token=previous.refresh_token;
 const scopes=sameAccount?scopeSet(existing):new Set();
 for(const item of scopeList)scopes.add(item);
 const token={access_token:tokenData.access_token,refresh_token:tokenData.refresh_token||previous.refresh_token||null,
  expires_at:tokenData.expires_in?Date.now()+Math.max(60,Number(tokenData.expires_in))*1000:0,
  token_type:tokenData.token_type||"Bearer",account_id:accountId};
 const encrypted=await encryptValue(env,token);
 await db.prepare("INSERT INTO ai_connector_connections(user_id,provider,account_email,scopes_json,token_cipher,token_iv,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7) ON CONFLICT(user_id,provider) DO UPDATE SET account_email=excluded.account_email,scopes_json=excluded.scopes_json,token_cipher=excluded.token_cipher,token_iv=excluded.token_iv,updated_at=excluded.updated_at")
  .bind(user.id,provider,accountEmail,JSON.stringify([...scopes]),encrypted.cipher,encrypted.iv,Date.now()).run();
 return Response.redirect(origin+"/?connector=connected&service="+encodeURIComponent(row.connector_id),302);
}

const cleanString=(value,max=200)=>typeof value==="string"&&value.trim().length>0&&value.length<=max&&!/[\u0000-\u001f\u007f]/.test(value)?value.trim():null;
const validEmail=value=>typeof value==="string"&&value.length<=254&&/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(value);
function validateAction(action,args){
 const fail=error=>({ok:false,error});
 if(action==="gmail.search"){
  const query=cleanString(args.query,300);if(!query)return fail("Query email belum valid.");
  return {ok:true,args:{query,maxResults:Math.max(1,Math.min(10,Number(args.maxResults)||5))}};
 }
 if(action==="gmail.read"){
  const messageId=cleanString(args.messageId,180);if(!messageId||!/^[A-Za-z0-9_-]+$/.test(messageId))return fail("ID email tidak valid.");
  return {ok:true,args:{messageId}};
 }
 if(action==="gmail.send"){
  const to=cleanString(args.to,254),subject=cleanString(args.subject,180);
  const body=typeof args.body==="string"&&args.body.trim().length>0&&args.body.length<=8000&&!/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(args.body)?args.body.trim():null;
  if(!to||!validEmail(to)||!subject||!body)return fail("Email memerlukan alamat tujuan, subjek, dan isi yang valid.");
  return {ok:true,args:{to,subject,body}};
 }
 if(action==="drive.search"){
  const query=cleanString(args.query,180);if(!query)return fail("Nama file Drive belum valid.");
  return {ok:true,args:{query}};
 }
 if(action==="drive.create_text_file"){
  const name=cleanString(args.name,180),content=typeof args.content==="string"&&args.content.length>0&&args.content.length<=15000?args.content:null;
  if(!name||!content)return fail("File Drive memerlukan nama dan isi teks yang valid.");
  return {ok:true,args:{name,content}};
 }
 if(action==="calendar.list"){
  const timeMin=cleanString(args.timeMin,40),timeMax=cleanString(args.timeMax,40);
  const now=Date.now(),start=Date.parse(timeMin||""),end=Date.parse(timeMax||"");
  const from=Number.isFinite(start)?start:now,to=Number.isFinite(end)?end:now+7*86400000;
  if(from>=to||to-from>93*86400000)return fail("Rentang kalender harus valid dan maksimal 93 hari.");
  const query=typeof args.query==="string"?cleanString(args.query,100):null;
  return {ok:true,args:{timeMin:new Date(from).toISOString(),timeMax:new Date(to).toISOString(),query}};
 }
 if(action==="calendar.create"){
  const summary=cleanString(args.summary,180),start=cleanString(args.start,40),end=cleanString(args.end,40);
  const startMs=Date.parse(start||""),endMs=Date.parse(end||"");
  if(!summary||!Number.isFinite(startMs)||!Number.isFinite(endMs)||startMs>=endMs||endMs-startMs>31*86400000)return fail("Acara memerlukan judul dan waktu mulai/selesai yang valid.");
  const description=typeof args.description==="string"?args.description.slice(0,2000):"";
  const timeZone=typeof args.timeZone==="string"&&/^[A-Za-z_+-]+(?:\/[A-Za-z0-9_+-]+)*$/.test(args.timeZone)?args.timeZone:"Asia/Jakarta";
  return {ok:true,args:{summary,start:new Date(startMs).toISOString(),end:new Date(endMs).toISOString(),description,timeZone}};
 }
 if(action==="sheets.read"||action==="sheets.update"){
  const spreadsheetId=cleanString(args.spreadsheetId,200),range=cleanString(args.range,120);
  if(!spreadsheetId||!/^[A-Za-z0-9_-]{10,200}$/.test(spreadsheetId)||!range||!range.includes("!"))return fail("ID spreadsheet atau range belum valid.");
  if(action==="sheets.read")return {ok:true,args:{spreadsheetId,range}};
  const values=args.values;
  if(!Array.isArray(values)||!values.length||values.length>30||values.some(row=>!Array.isArray(row)||!row.length||row.length>20||row.some(v=>!["string","number","boolean"].includes(typeof v)||String(v).length>1000)))return fail("Data sel tidak valid.");
  if(values.reduce((sum,row)=>sum+row.length,0)>200)return fail("Maksimal 200 sel per perubahan.");
  return {ok:true,args:{spreadsheetId,range,values}};
 }
 if(action==="github.repos.search"){
  const query=cleanString(args.query,160);if(!query)return fail("Query repository belum valid.");
  return {ok:true,args:{query}};
 }
 if(action==="github.issue.create"){
  const owner=cleanString(args.owner,39),repo=cleanString(args.repo,100),title=cleanString(args.title,180);
  const body=typeof args.body==="string"?args.body.slice(0,6000):"";
  if(!owner||!repo||!title||!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(owner)||!/^[A-Za-z0-9_.-]{1,100}$/.test(repo))return fail("Repository dan judul issue belum valid.");
  return {ok:true,args:{owner,repo,title,body}};
 }
 return fail("Aksi konektor tidak dikenal.");
}
async function apiJson(url,token,options={}){
 const response=await fetch(url,{...options,headers:{accept:"application/json",authorization:"Bearer "+token,...(options.headers||{})},
  signal:AbortSignal.timeout(18000),cache:"no-store"});
 const raw=await response.text();let data={};
 try{data=raw?JSON.parse(raw):{};}catch{data={};}
 if(!response.ok)throw Error("API konektor menolak permintaan (HTTP "+response.status+"): "+String(data.error&&data.error.message||data.message||"akses atau izin tidak mencukupi").slice(0,180));
 return data;
}
async function refreshGoogleToken(env,db,userId,token){
 if(!token.refresh_token||!env.GOOGLE_CLIENT_ID||!env.GOOGLE_CLIENT_SECRET)throw Error("GOOGLE_TOKEN_EXPIRED_RECONNECT_REQUIRED");
 const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},
  body:new URLSearchParams({client_id:String(env.GOOGLE_CLIENT_ID),client_secret:String(env.GOOGLE_CLIENT_SECRET),refresh_token:token.refresh_token,grant_type:"refresh_token"}),
  signal:AbortSignal.timeout(15000),cache:"no-store"});
 const data=await response.json().catch(()=>({}));
 if(!response.ok||!data.access_token)throw Error("GOOGLE_TOKEN_REFRESH_FAILED_RECONNECT_REQUIRED");
 const next={...token,access_token:data.access_token,expires_at:Date.now()+Math.max(60,Number(data.expires_in)||3600)*1000};
 const encrypted=await encryptValue(env,next);
 await db.prepare("UPDATE ai_connector_connections SET token_cipher=?1,token_iv=?2,updated_at=?3 WHERE user_id=?4 AND provider='google'")
  .bind(encrypted.cipher,encrypted.iv,Date.now(),userId).run();
 return next.access_token;
}
async function getAccessToken(env,db,userId,provider,connector){
 const row=await connectionRow(db,userId,provider);
 if(!row||!hasRequiredScopes(row,connector))throw Error("CONNECTOR_NOT_CONNECTED");
 const token=await decryptValue(env,row.token_cipher,row.token_iv);
 if(!token||!token.access_token)throw Error("CONNECTOR_TOKEN_INVALID");
 if(provider==="google"&&Number(token.expires_at||0)<Date.now()+60000)return refreshGoogleToken(env,db,userId,token);
 return token.access_token;
}
function decodeGmailBody(value){
 if(!value)return "";
 try{return decoder.decode(unb64url(value));}catch{return "";}
}
function findGmailText(payload){
 if(!payload)return "";
 if(payload.body&&payload.body.data&&(!payload.mimeType||payload.mimeType==="text/plain"))return decodeGmailBody(payload.body.data);
 for(const part of payload.parts||[]){const found=findGmailText(part);if(found)return found;}
 return "";
}
async function googleAction(env,db,userId,action,args){
 const connector=ACTIONS[action].connector,token=await getAccessToken(env,db,userId,"google",connector);
 if(action==="gmail.search"){
  const query=new URLSearchParams({q:args.query,maxResults:String(args.maxResults)});
  const list=await apiJson("https://gmail.googleapis.com/gmail/v1/users/me/messages?"+query,token);
  const results=[];
  for(const item of (list.messages||[]).slice(0,args.maxResults)){
   const detail=await apiJson("https://gmail.googleapis.com/gmail/v1/users/me/messages/"+encodeURIComponent(item.id)+"?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date",token);
   const headers=detail.payload&&detail.payload.headers||[];
   const pick=name=>headers.find(x=>String(x.name).toLowerCase()===name.toLowerCase())?.value||"";
   results.push({id:item.id,threadId:item.threadId||null,from:pick("From"),subject:pick("Subject"),date:pick("Date"),snippet:detail.snippet||""});
  }
  return {ok:true,action,results,resultCount:results.length};
 }
 if(action==="gmail.read"){
  const detail=await apiJson("https://gmail.googleapis.com/gmail/v1/users/me/messages/"+encodeURIComponent(args.messageId)+"?format=full",token);
  const headers=detail.payload&&detail.payload.headers||[];
  const pick=name=>headers.find(x=>String(x.name).toLowerCase()===name.toLowerCase())?.value||"";
  return {ok:true,action,message:{id:detail.id,from:pick("From"),to:pick("To"),subject:pick("Subject"),date:pick("Date"),snippet:detail.snippet||"",body:findGmailText(detail.payload).slice(0,12000)}};
 }
 if(action==="gmail.send"){
  const subjectEncoded="=?UTF-8?B?"+b64(utf8.encode(args.subject))+"?=";
  const raw=["To: "+args.to,"Subject: "+subjectEncoded,"MIME-Version: 1.0","Content-Type: text/plain; charset=UTF-8","",args.body].join("\r\n");
  const data=await apiJson("https://gmail.googleapis.com/gmail/v1/users/me/messages/send",token,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({raw:b64url(utf8.encode(raw))})});
  return {ok:true,action,sent:true,messageId:data.id||null,threadId:data.threadId||null};
 }
 if(action==="drive.search"){
  const escaped=args.query.replace(/\\/g,"\\\\").replace(/'/g,"\\'");
  const query=new URLSearchParams({q:"trashed=false and name contains '"+escaped+"'",pageSize:"10",orderBy:"modifiedTime desc",fields:"files(id,name,mimeType,modifiedTime,webViewLink)"});
  const data=await apiJson("https://www.googleapis.com/drive/v3/files?"+query,token);
  return {ok:true,action,results:(data.files||[]).map(x=>({id:x.id,name:x.name,mimeType:x.mimeType,modifiedTime:x.modifiedTime,url:x.webViewLink||null}))};
 }
 if(action==="drive.create_text_file"){
  const boundary="aryanzz-"+randomToken(12);
  const metadata=JSON.stringify({name:args.name,mimeType:"text/plain"});
  const multipart="--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+metadata+"\r\n--"+boundary+"\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n"+args.content+"\r\n--"+boundary+"--";
  const data=await apiJson("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink",token,{method:"POST",headers:{"content-type":"multipart/related; boundary="+boundary},body:multipart});
  return {ok:true,action,created:true,file:{id:data.id,name:data.name,mimeType:data.mimeType,url:data.webViewLink||null}};
 }
 if(action==="calendar.list"){
  const query=new URLSearchParams({timeMin:args.timeMin,timeMax:args.timeMax,maxResults:"30",singleEvents:"true",orderBy:"startTime"});
  if(args.query)query.set("q",args.query);
  const data=await apiJson("https://www.googleapis.com/calendar/v3/calendars/primary/events?"+query,token);
  return {ok:true,action,results:(data.items||[]).map(x=>({id:x.id,summary:x.summary||"",start:x.start?.dateTime||x.start?.date||"",end:x.end?.dateTime||x.end?.date||"",location:x.location||"",status:x.status||""}))};
 }
 if(action==="calendar.create"){
  const event={summary:args.summary,description:args.description,start:{dateTime:args.start,timeZone:args.timeZone},end:{dateTime:args.end,timeZone:args.timeZone}};
  const data=await apiJson("https://www.googleapis.com/calendar/v3/calendars/primary/events",token,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(event)});
  return {ok:true,action,created:true,event:{id:data.id,summary:data.summary,start:data.start?.dateTime,end:data.end?.dateTime,htmlLink:data.htmlLink||null}};
 }
 if(action==="sheets.read"){
  const path=encodeURIComponent(args.spreadsheetId)+"/values/"+encodeURIComponent(args.range);
  const data=await apiJson("https://sheets.googleapis.com/v4/spreadsheets/"+path,token);
  return {ok:true,action,range:data.range||args.range,values:data.values||[]};
 }
 if(action==="sheets.update"){
  const path=encodeURIComponent(args.spreadsheetId)+"/values/"+encodeURIComponent(args.range)+"?valueInputOption=USER_ENTERED";
  const data=await apiJson("https://sheets.googleapis.com/v4/spreadsheets/"+path,token,{method:"PUT",headers:{"content-type":"application/json"},
   body:JSON.stringify({range:args.range,majorDimension:"ROWS",values:args.values})});
  return {ok:true,action,updated:true,updatedRange:data.updatedRange||args.range,updatedCells:data.updatedCells||0};
 }
 throw Error("GOOGLE_ACTION_NOT_SUPPORTED");
}
async function githubAction(env,db,userId,action,args){
 const token=await getAccessToken(env,db,userId,"github","github");
 if(action==="github.repos.search"){
  const query=new URLSearchParams({q:args.query+" is:public",per_page:"10",sort:"updated"});
  const data=await apiJson("https://api.github.com/search/repositories?"+query,token,{headers:{"x-github-api-version":"2022-11-28","user-agent":"ARYANZZ-AI"}});
  return {ok:true,action,results:(data.items||[]).map(x=>({fullName:x.full_name,description:x.description||"",url:x.html_url,stars:x.stargazers_count,language:x.language||""}))};
 }
 if(action==="github.issue.create"){
  const data=await apiJson("https://api.github.com/repos/"+encodeURIComponent(args.owner)+"/"+encodeURIComponent(args.repo)+"/issues",token,{method:"POST",
   headers:{"content-type":"application/json","x-github-api-version":"2022-11-28","user-agent":"ARYANZZ-AI"},
   body:JSON.stringify({title:args.title,body:args.body})});
  return {ok:true,action,created:true,issue:{number:data.number,title:data.title,url:data.html_url,state:data.state}};
 }
 throw Error("GITHUB_ACTION_NOT_SUPPORTED");
}
function actionSummary(action,args){
 if(action==="gmail.send")return "Kirim email ke "+args.to+" dengan subjek “"+args.subject+"”. Isi: "+args.body.slice(0,190);
 if(action==="drive.create_text_file")return "Buat file teks “"+args.name+"” di Google Drive. Isi: "+args.content.slice(0,190);
 if(action==="calendar.create")return "Buat acara kalender “"+args.summary+"” pada "+args.start+" sampai "+args.end+". "+String(args.description||"").slice(0,100);
 if(action==="sheets.update")return "Perbarui "+args.range+" pada spreadsheet "+args.spreadsheetId+" ("+args.values.reduce((n,r)=>n+r.length,0)+" sel). Data: "+JSON.stringify(args.values).slice(0,130);
 if(action==="github.issue.create")return "Buat issue “"+args.title+"” pada "+args.owner+"/"+args.repo+". Isi: "+String(args.body||"").slice(0,130);
 return "Jalankan aksi "+action;
}
async function savePendingAction(env,db,userId,action,args){
 const id=crypto.randomUUID(),provider=ACTIONS[action].provider,encrypted=await encryptValue(env,args),now=Date.now();
 await ensureConnectorTables(db);
 await db.prepare("DELETE FROM ai_connector_pending_actions WHERE expires_at<?1").bind(now).run();
 await db.prepare("INSERT INTO ai_connector_pending_actions(id,user_id,provider,action,payload_cipher,payload_iv,expires_at,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8)")
  .bind(id,userId,provider,action,encrypted.cipher,encrypted.iv,now+600000,now).run();
 return {id,action,summary:actionSummary(action,args),expiresAt:now+600000};
}
export async function executeConnectorAction(env,db,userId,action,args,options={}){
 const spec=ACTIONS[action];if(!spec)return {ok:false,error:"Aksi konektor tidak diizinkan."};
 const checked=validateAction(action,args||{});if(!checked.ok)return checked;
 const catalog=await getAiConnectorCatalog(env,db,userId);
 const connector=catalog.find(x=>x.id===spec.connector);
 if(!connector||!connector.connected)return {ok:false,error:"Konektor "+spec.connector+" belum terhubung atau izinnya belum cukup."};
 if(spec.write&&options.confirm!==true){
  const pending=await savePendingAction(env,db,userId,action,checked.args);
  return {ok:true,requiresConfirmation:true,pending};
 }
 try{
  const result=spec.provider==="google"?await googleAction(env,db,userId,action,checked.args):await githubAction(env,db,userId,action,checked.args);
  return {...result,requiresConfirmation:false};
 }catch(error){return {ok:false,action,error:String(error?.message||"Konektor gagal menjalankan aksi.").slice(0,300)};}
}
export async function confirmPendingConnectorAction(env,db,userId,id){
 if(typeof id!=="string"||!/^[0-9a-f-]{36}$/i.test(id))return {ok:false,error:"ID konfirmasi tidak valid."};
 await ensureConnectorTables(db);
 const row=await db.prepare("SELECT id,provider,action,payload_cipher,payload_iv,expires_at FROM ai_connector_pending_actions WHERE id=?1 AND user_id=?2").bind(id,userId).first();
 if(!row)return {ok:false,error:"Aksi konfirmasi tidak ditemukan atau sudah digunakan."};
 await db.prepare("DELETE FROM ai_connector_pending_actions WHERE id=?1 AND user_id=?2").bind(id,userId).run();
 if(Number(row.expires_at)<Date.now())return {ok:false,error:"Konfirmasi kedaluwarsa. Ajukan ulang aksinya."};
 let args;try{args=await decryptValue(env,row.payload_cipher,row.payload_iv);}catch{return {ok:false,error:"Data konfirmasi tidak dapat dibaca."};}
 return executeConnectorAction(env,db,userId,row.action,args,{confirm:true});
}

async function startOAuth(request,env,db,user,provider,connector){
 if(!isConfigured(env,provider))return json({ok:false,error:"OAuth "+provider+" belum dikonfigurasi di Cloudflare Worker."},503);
 if(provider==="google"&&!Object.hasOwn(GOOGLE_SCOPE,connector))return json({ok:false,error:"Connector Google tidak dikenal."},400);
 if(provider==="github"&&connector!=="github")return json({ok:false,error:"Connector GitHub tidak dikenal."},400);
 await ensureConnectorTables(db);
 const state=randomToken(32),verifier=randomToken(48),challenge=b64url(await sha256(verifier)),stateHash=b64url(await sha256(state));
 const encrypted=await encryptValue(env,{verifier}),now=Date.now();
 await db.prepare("DELETE FROM ai_connector_oauth_states WHERE expires_at<?1").bind(now).run();
 await db.prepare("INSERT INTO ai_connector_oauth_states(state_hash,user_id,provider,connector_id,verifier_cipher,verifier_iv,expires_at,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8)")
  .bind(stateHash,user.id,provider,connector,encrypted.cipher,encrypted.iv,now+600000,now).run();
 const origin=publicOrigin(request,env),redirectUri=origin+"/api/ai/connectors/"+provider+"/callback";
 const auth=provider==="google"?new URL("https://accounts.google.com/o/oauth2/v2/auth"):new URL("https://github.com/login/oauth/authorize");
 auth.searchParams.set("client_id",String(provider==="google"?env.GOOGLE_CLIENT_ID:env.GITHUB_OAUTH_CLIENT_ID));
 auth.searchParams.set("redirect_uri",redirectUri);
 auth.searchParams.set("response_type","code");
 auth.searchParams.set("state",state);
 if(provider==="google"){
  auth.searchParams.set("scope",["openid","email","profile",...GOOGLE_SCOPE[connector]].join(" "));
  auth.searchParams.set("access_type","offline");
  auth.searchParams.set("include_granted_scopes","true");
  auth.searchParams.set("prompt","consent");
  auth.searchParams.set("code_challenge",challenge);
  auth.searchParams.set("code_challenge_method","S256");
 }else{
  auth.searchParams.set("scope",GITHUB_SCOPE.join(" "));
  auth.searchParams.set("allow_signup","true");
 }
 return Response.redirect(auth.toString(),302);
}
async function finishOAuth(request,env,db,user,provider){
 const url=new URL(request.url),state=String(url.searchParams.get("state")||""),code=String(url.searchParams.get("code")||"");
 const origin=publicOrigin(request,env);
 const fail=reason=>Response.redirect(origin+"/?connector=error&reason="+encodeURIComponent(reason),302);
 if(url.searchParams.get("error"))return fail("oauth_denied");
 if(!state||!code||state.length>256||code.length>2048)return fail("oauth_response_invalid");
 const stateHash=b64url(await sha256(state));
 const row=await db.prepare("SELECT state_hash,user_id,provider,connector_id,verifier_cipher,verifier_iv,expires_at FROM ai_connector_oauth_states WHERE state_hash=?1 AND user_id=?2 AND provider=?3")
  .bind(stateHash,user.id,provider).first();
 if(!row)return fail("oauth_state_invalid");
 await db.prepare("DELETE FROM ai_connector_oauth_states WHERE state_hash=?1").bind(stateHash).run();
 if(Number(row.expires_at)<Date.now())return fail("oauth_state_expired");
 let verifier;
 try{verifier=(await decryptValue(env,row.verifier_cipher,row.verifier_iv)).verifier;}catch{return fail("oauth_state_invalid");}
 const redirectUri=origin+"/api/ai/connectors/"+provider+"/callback";
 const tokenUrl=provider==="google"?"https://oauth2.googleapis.com/token":"https://github.com/login/oauth/access_token";
 const form={client_id:String(provider==="google"?env.GOOGLE_CLIENT_ID:env.GITHUB_OAUTH_CLIENT_ID),
  client_secret:String(provider==="google"?env.GOOGLE_CLIENT_SECRET:env.GITHUB_OAUTH_CLIENT_SECRET),code,redirect_uri:redirectUri};
 if(provider==="google"){form.grant_type="authorization_code";form.code_verifier=verifier;}
 const tokenResponse=await fetch(tokenUrl,{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded",accept:"application/json"},
  body:new URLSearchParams(form),signal:AbortSignal.timeout(18000),cache:"no-store"});
 const tokenData=await tokenResponse.json().catch(()=>({}));
 if(!tokenResponse.ok||!tokenData.access_token)return fail("oauth_token_exchange_failed");
 let accountEmail="",accountId="",scopeList=[];
 if(provider==="google"){
  const profile=await fetch("https://openidconnect.googleapis.com/v1/userinfo",{headers:{authorization:"Bearer "+tokenData.access_token},
   signal:AbortSignal.timeout(12000),cache:"no-store"});
  const identity=await profile.json().catch(()=>({}));
  if(!profile.ok||!identity.sub)return fail("oauth_identity_failed");
  accountEmail=String(identity.email||"").slice(0,254);
  accountId=String(identity.sub);
  scopeList=String(tokenData.scope||"").split(/\s+/).filter(Boolean);
  if(!scopeList.length)scopeList=["openid","email","profile",...GOOGLE_SCOPE[row.connector_id]];
 }else{
  const profile=await fetch("https://api.github.com/user",{headers:{authorization:"Bearer "+tokenData.access_token,accept:"application/vnd.github+json",
   "x-github-api-version":"2022-11-28","user-agent":"ARYANZZ-AI"},signal:AbortSignal.timeout(12000),cache:"no-store"});
  const identity=await profile.json().catch(()=>({}));
  if(!profile.ok||!identity.id)return fail("oauth_identity_failed");
  accountEmail=String(identity.email||identity.login||"").slice(0,254);
  accountId=String(identity.id);
  scopeList=String(tokenData.scope||"").split(/[,\s]+/).filter(Boolean);
  if(!scopeList.length)scopeList=GITHUB_SCOPE;
 }
 const existing=await connectionRow(db,user.id,provider);
 let previous={};
 if(existing){try{previous=await decryptValue(env,existing.token_cipher,existing.token_iv);}catch{}}
 if(provider==="google"&&previous.refresh_token&&!tokenData.refresh_token)tokenData.refresh_token=previous.refresh_token;
 const scopes=scopeSet(existing);
 for(const item of scopeList)scopes.add(item);
 const token={access_token:tokenData.access_token,refresh_token:tokenData.refresh_token||previous.refresh_token||null,
  expires_at:tokenData.expires_in?Date.now()+Math.max(60,Number(tokenData.expires_in))*1000:0,
  token_type:tokenData.token_type||"Bearer",account_id:accountId};
 const encrypted=await encryptValue(env,token);
 await db.prepare("INSERT INTO ai_connector_connections(user_id,provider,account_email,scopes_json,token_cipher,token_iv,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7) ON CONFLICT(user_id,provider) DO UPDATE SET account_email=excluded.account_email,scopes_json=excluded.scopes_json,token_cipher=excluded.token_cipher,token_iv=excluded.token_iv,updated_at=excluded.updated_at")
  .bind(user.id,provider,accountEmail,JSON.stringify([...scopes]),encrypted.cipher,encrypted.iv,Date.now()).run();
 return Response.redirect(origin+"/?connector=connected&service="+encodeURIComponent(row.connector_id),302);
}
async function disconnectRequest(request,env,db,user){
 const url=new URL(request.url);
 if(request.headers.get("origin")!==url.origin)return json({ok:false,error:"Origin ditolak."},403);
 let body;try{body=await request.json();}catch{return json({ok:false,error:"JSON tidak valid."},400);}
 const connector=String(body&&body.connector||""),item=CONNECTORS.find(x=>x.id===connector);
 if(!item)return json({ok:false,error:"Connector tidak dikenal."},400);
 const row=await connectionRow(db,user.id,item.provider);
 if(row){
  if(item.provider==="google"){
   try{const token=await decryptValue(env,row.token_cipher,row.token_iv);if(token.access_token)await fetch("https://oauth2.googleapis.com/revoke?token="+encodeURIComponent(token.access_token),{method:"POST",signal:AbortSignal.timeout(8000)});}catch{}
  }
  await db.prepare("DELETE FROM ai_connector_connections WHERE user_id=?1 AND provider=?2").bind(user.id,item.provider).run();
 }
 return json({ok:true,disconnected:item.provider});
}
async function actionRequest(request,env,db,user){
 const url=new URL(request.url);
 if(request.headers.get("origin")!==url.origin)return json({ok:false,error:"Origin ditolak."},403);
 let body;try{body=await request.json();}catch{return json({ok:false,error:"JSON tidak valid."},400);}
 const result=await executeConnectorAction(env,db,user.id,String(body&&body.action||""),body&&body.args||{});
 return json(result,result.ok?200:400);
}
async function confirmRequest(request,env,db,user){
 const url=new URL(request.url);
 if(request.headers.get("origin")!==url.origin)return json({ok:false,error:"Origin ditolak."},403);
 let body;try{body=await request.json();}catch{return json({ok:false,error:"JSON tidak valid."},400);}
 const result=await confirmPendingConnectorAction(env,db,user.id,body&&body.id);
 return json(result,result.ok?200:400);
}
export async function handleAiConnectorRoutes(request,env,user,db){
 const url=new URL(request.url),path=url.pathname;
 if(path==="/api/ai/connectors"&&request.method==="GET")return json({ok:true,connectors:await getAiConnectorCatalog(env,db,user.id)});
 const match=path.match(/^\/api\/ai\/connectors\/(google|github)\/(start|callback)$/);
 if(match){
  const provider=match[1],step=match[2];
  if(request.method!=="GET")return json({ok:false,error:"Metode tidak diizinkan."},405);
  if(step==="start")return startOAuth(request,env,db,user,provider,String(url.searchParams.get("connector")||""));
  return finishOAuth(request,env,db,user,provider);
 }
 if(path==="/api/ai/connectors/disconnect"&&request.method==="POST")return disconnectRequest(request,env,db,user);
 if(path==="/api/ai/connectors/action"&&request.method==="POST")return actionRequest(request,env,db,user);
 if(path==="/api/ai/connectors/confirm"&&request.method==="POST")return confirmRequest(request,env,db,user);
 return json({ok:false,error:"Endpoint connector tidak ditemukan."},404);
}
