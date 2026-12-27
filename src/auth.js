import {accountAgeEligibility,accountAgeDenied} from "./age-gate.js";
import { ensureAuthD1Schema } from "./auth-d1-bootstrap.js";
import { emailProviderConfig,sendAuthEmail } from "./auth-email-provider.js";
import {deleteOwnAccount} from "./account-deletion.js";
import {recordVisitorDevice,visitorAnalytics} from "./visitor-analytics.js";
import {normalizeIdPhone,smsOtpConfigured,ensureVerifiedPhonesTable,sendPhoneOtp,checkPhoneOtp} from "./phone-otp.js";
const COOKIE = "aryanzz_session";
// Workerd's native PBKDF2 implementation rejects iteration counts > 100,000.
// The previous 250,000 made every account activation and OTP signup fail on
// Cloudflare (while passing Node tests). Keep the iteration count stored with
// each hash; do not silently change it on verification.
const ITERATIONS = 100000;
const WORKER_PBKDF2_MAX_ITERATIONS = 100000;
const OTP_TTL = 10 * 60 * 1000;
const SESSION_TTL = 7 * 24 * 60 * 60 * 1000;
const buckets = new Map();

function reply(data, status = 200, headers = {}) {
  const h = new Headers(headers);
  h.set("content-type", "application/json; charset=utf-8");
  h.set("cache-control", "no-store, no-cache, must-revalidate");
  h.set("pragma", "no-cache");
  return new Response(JSON.stringify(data), { status, headers: h });
}
const emailOf = value => String(value || "").trim().toLowerCase();
const validEmail = value => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const socialOnlyAlias = value => /^oauth-ary-[a-z0-9]{10}@guest\.aryanzz\.invalid$/i.test(String(value||""));
const validDeviceHash = value => /^[a-f0-9]{64}$/i.test(String(value || ""));
const validPassword = value => typeof value === "string" && value.length >= 12 && value.length <= 128 &&
  /[a-z]/.test(value) && /[A-Z]/.test(value) && /[0-9]/.test(value) && /[^A-Za-z0-9]/.test(value);
const hex = bytes => Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, "0")).join("");
const randomHex = size => hex(crypto.getRandomValues(new Uint8Array(size)));
const randomCode = () => String(100000 + ((crypto.getRandomValues(new Uint32Array(1))[0] >>> 0) % 900000));
const accountId = () => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return "ARY-" + Array.from(crypto.getRandomValues(new Uint8Array(10)), value => alphabet[value % alphabet.length]).join("");
};
async function digest(value) {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(value))));
}
async function passwordDigest(password, saltHex, iterations = ITERATIONS) {
  if(!Number.isInteger(iterations)||iterations<100000||iterations>WORKER_PBKDF2_MAX_ITERATIONS)
    throw Object.assign(new Error("PBKDF2_WORKER_ITERATION_LIMIT"),{code:"PBKDF2_WORKER_ITERATION_LIMIT"});
  const salt = Uint8Array.from(String(saltHex).match(/.{2}/g) || [], value => parseInt(value, 16));
  if (salt.length < 16 || salt.length > 64) throw new Error("Salt tidak valid.");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256));
}
function equal(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let value = 0;
  for (let i = 0; i < a.length; i++) value |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return value === 0;
}
function missingConfig(env) {
  const missing = [];
  if (!env.AUTH_DB || typeof env.AUTH_DB.prepare !== "function") missing.push("Cloudflare D1 (AUTH_DB)");
  if (String(env.AUTH_SESSION_SECRET || "").length < 32) missing.push("AUTH_SESSION_SECRET");
  return missing;
}
async function authSchemaMissing(env){
  // A D1 binding can exist before migrations have created any auth tables.
  // Without this check, /api/auth/config would misleadingly report ready.
  const required=["auth_users","auth_sessions","auth_verifications","auth_trusted_devices","auth_user_bans","auth_banned_devices","auth_device_accounts","auth_moderation_events","auth_device_lock_accounts"];
  if(!env.AUTH_DB||typeof env.AUTH_DB.prepare!=="function")return [];
  try{
    if(String(env.ARYANZZ_D1_SCHEMA_BOOTSTRAP||"")==="enabled"){
      try{
        const outcome=await ensureAuthD1Schema(env.AUTH_DB);
        if(outcome.bootstrapped)console.info("[ARYANZZ_AUTH] D1 schema restored through bound Worker using idempotent project migrations.");
      }catch(error){
        // DDL failures never permit login without the expected schema.
        console.error("[ARYANZZ_AUTH] D1 schema bootstrap failed",error instanceof Error?error.name:"unknown");
      }
    }
    const rows=await env.AUTH_DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('auth_users','auth_sessions','auth_verifications','auth_trusted_devices','auth_user_bans','auth_banned_devices','auth_device_accounts','auth_moderation_events','auth_device_lock_accounts')").all();
    const present=new Set((rows?.results||[]).map(row=>String(row.name||"")));
    return required.filter(name=>!present.has(name));
  }catch{
    return required;
  }
}
const ACCOUNT_REQUIRED_COLUMNS=Object.freeze({
 auth_users:["id","email","full_name","password_salt","password_hash","password_iterations","role","created_at","updated_at"],
 auth_sessions:["token_hash","user_id","expires_at"],
 auth_device_lock_accounts:["lock_hash","user_id","last_seen_at"],
 auth_device_accounts:["device_hash","user_id","first_seen_at","last_seen_at"],
 auth_trusted_devices:["user_id","device_hash","last_seen_at"],
 auth_verifications:["email","purpose","code_hash","payload_json","expires_at","last_sent_at"]
});
async function authSchemaColumnAudit(env){
 if(!env.AUTH_DB?.prepare)return {ready:false,missing:["AUTH_DB"],error:false};
 const missing=[];
 try{
  for(const [table,columns] of Object.entries(ACCOUNT_REQUIRED_COLUMNS)){
   const result=await env.AUTH_DB.prepare("PRAGMA table_info("+table+")").all();
   const present=new Set((result?.results||[]).map(r=>String(r.name||"")));
   for(const col of columns)if(!present.has(col))missing.push(table+"."+col);
  }
  return {ready:!missing.length,missing,error:false};
 }catch{return {ready:false,missing:[],error:true};}
}
export function publicAuthFailureClass(error){
 const message=String(error?.message||"").toLowerCase();
 if(error?.code==="PBKDF2_WORKER_ITERATION_LIMIT"||/pbkdf2|pbkdf|iteration counts above|notsupportederror/i.test(String(error?.name||"")+" "+message))
   return "AUTH_PASSWORD_ENGINE_ERROR";
 if(/no such column|has no column|unknown column/.test(message))return "AUTH_D1_COLUMN_MISMATCH";
 if(/no such table/.test(message))return "AUTH_D1_MISSING_TABLE";
 if(/foreign key constraint/.test(message))return "AUTH_D1_FOREIGN_KEY";
 if(/unique constraint|constraint failed/.test(message))return "AUTH_D1_CONSTRAINT";
 if(/d1|sqlite|sql_|database/.test(message))return "AUTH_D1_EXECUTION_ERROR";
 if(/crypto|pbkdf|subtle/.test(message))return "AUTH_PASSWORD_ENGINE_ERROR";
 return "AUTH_UNEXPECTED_ERROR";
}
function ready(env) {
  return !!env.AUTH_DB&&typeof env.AUTH_DB.prepare==="function"&&String(env.AUTH_SESSION_SECRET||"").length>=32;
}
function limited(request, name, max, windowMs) {
  const key = name + "|" + String(request.headers.get("cf-connecting-ip") || "unknown").slice(0, 80);
  const now = Date.now();
  let item = buckets.get(key);
  if (!item || now - item.start >= windowMs) item = { start: now, count: 0 };
  item.count++;
  buckets.set(key, item);
  if (buckets.size > 2500) for (const [k, v] of buckets) if (now - v.start > windowMs) buckets.delete(k);
  return item.count > max;
}
async function bodyOf(request) {
  try { const value = await request.json(); return value && typeof value === "object" && !Array.isArray(value) ? value : null; }
  catch { return null; }
}
function sandboxRecipientAllowed(email,env){
 const configured=String(env.AUTH_EMAIL_TEST_RECIPIENT||"").trim().toLowerCase();
 return !!configured&&validEmail(configured)&&email===configured;
}
async function sendCode(email, code, purpose, env) {
  const reset = purpose === "reset";
  const subject = reset ? "Kode reset password ARYANZZ" : "Verifikasi email ARYANZZ";
  const intro = reset ? "Gunakan kode ini untuk mengatur ulang password akun ARYANZZ." : "Gunakan kode ini untuk memverifikasi email akun ARYANZZ.";
  const html = '<div style="font-family:Arial,sans-serif;background:#0b1222;color:#edf4ff;padding:28px;border-radius:16px;max-width:520px;margin:auto">' +
    '<b style="letter-spacing:2px;color:#7fdcf1">ARYANZZ · V1 FULL RELEASE</b><h2>Verifikasi akun</h2><p style="color:#b9c8df">' + intro + '</p>' +
    '<div style="margin:24px 0;padding:18px;text-align:center;border:1px solid #38547b;border-radius:12px;background:#111f38;font-size:32px;font-weight:900;letter-spacing:9px">' + code + '</div>' +
    '<p style="color:#9eafc8;font-size:12px;line-height:1.6">Kode berlaku 10 menit dan hanya dapat digunakan sekali. Jangan bagikan kode ini. Jika kamu tidak meminta kode ini, abaikan email ini.</p></div>';
  await sendAuthEmail(env, {to:email,subject,text:intro+" Kode OTP: "+code+". Berlaku selama 10 menit. Jangan bagikan kode ini.",html});
}
async function issueCode(email, purpose, payload, env) {
  const db = env.AUTH_DB, now = Date.now();
  const prior = await db.prepare("SELECT last_sent_at FROM auth_verifications WHERE email=?1 AND purpose=?2").bind(email, purpose).first();
  if (prior && now - Number(prior.last_sent_at || 0) < 60000) return { status: 429, error: "Tunggu 60 detik sebelum meminta kode baru." };
  const code = randomCode();
  const codeHash = await digest(String(env.AUTH_SESSION_SECRET) + "|" + purpose + "|" + email + "|" + code);
  await db.prepare("INSERT INTO auth_verifications (email,purpose,code_hash,payload_json,created_at,expires_at,attempts,last_sent_at) VALUES (?1,?2,?3,?4,?5,?6,0,?5) " +
    "ON CONFLICT(email,purpose) DO UPDATE SET code_hash=excluded.code_hash,payload_json=excluded.payload_json,created_at=excluded.created_at,expires_at=excluded.expires_at,attempts=0,last_sent_at=excluded.last_sent_at")
    .bind(email, purpose, codeHash, payload ? JSON.stringify(payload) : null, now, now + OTP_TTL).run();
  try { await sendCode(email, code, purpose, env); return { ok: true }; }
  catch {
    await db.prepare("DELETE FROM auth_verifications WHERE email=?1 AND purpose=?2 AND code_hash=?3").bind(email, purpose, codeHash).run();
    return { status: 502, error: "Kode email belum berhasil dikirim. Periksa konfigurasi layanan email." };
  }
}
async function verifyCode(email, purpose, code, env) {
  const db = env.AUTH_DB;
  const row = await db.prepare("SELECT * FROM auth_verifications WHERE email=?1 AND purpose=?2").bind(email, purpose).first();
  if (!row) return { error: "Kode verifikasi tidak valid atau sudah kedaluwarsa." };
  if (Number(row.expires_at) < Date.now() || Number(row.attempts) >= 5) {
    await db.prepare("DELETE FROM auth_verifications WHERE email=?1 AND purpose=?2").bind(email, purpose).run();
    return { error: "Kode kedaluwarsa atau batas percobaan tercapai. Minta kode baru." };
  }
  const hash = await digest(String(env.AUTH_SESSION_SECRET) + "|" + purpose + "|" + email + "|" + String(code || "").trim());
  if (!equal(hash, String(row.code_hash || ""))) {
    await db.prepare("UPDATE auth_verifications SET attempts=attempts+1 WHERE email=?1 AND purpose=?2").bind(email, purpose).run();
    return { error: "Kode verifikasi salah. Periksa kembali email kamu." };
  }
  return { row };
}
// Login aliases are separate from immutable account/payment IDs.  Legacy email,
 // phone and ID logins remain valid. Only explicit user-chosen, unique names work.
const LOGIN_NAME_DDL="CREATE TABLE IF NOT EXISTS auth_login_names (login_name TEXT PRIMARY KEY COLLATE NOCASE,user_id TEXT NOT NULL UNIQUE,created_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)";
function loginName(value){return String(value||"").trim().toLowerCase();}
function validLoginName(value){return /^[a-z][a-z0-9._-]{2,31}$/.test(value)&&!/^ary-[a-z0-9]{10}$/.test(value);}
async function ensureLoginNames(db){ await db.prepare(LOGIN_NAME_DDL).run(); }
async function userLoginName(db,id){
 try{return (await db.prepare("SELECT login_name FROM auth_login_names WHERE user_id=?1").bind(id).first())?.login_name||"";}catch{return "";}
}
async function lookupLoginName(db,value){
 const name=loginName(value);if(!validLoginName(name))return null;
 try{return await db.prepare("SELECT u.* FROM auth_login_names n JOIN auth_users u ON u.id=n.user_id WHERE n.login_name=?1 COLLATE NOCASE AND u.role<>'guest' LIMIT 1").bind(name).first();}catch{return null;}
}
async function resetAccountId(db,value){
 const old=String(value||"").trim().toUpperCase();if(/^ARY-[A-Z0-9]{10}$/.test(old))return old;
 return (await lookupLoginName(db,value))?.id||"";
}
function publicUser(row) {
  const email=String(row.email||"");
  // A guest-promoted ID has an internal placeholder, not a deliverable email.
  return { id: String(row.id), email: email.endsWith("@guest.aryanzz.invalid")?String(row.verifiedSocialEmail||""):email,
    username:String(row.username||""), fullName: String(row.full_name), role: String(row.role || "member"), createdAt: Number(row.created_at || Date.now()) };
}
// The verified provider address is a presentation field, never a password
// login alias. A social-only account may need an internal unique credential
// identifier when a separate legacy password account already has its email.
async function profileSocialEmail(db,row){
  if(!String(row?.email||"").endsWith("@guest.aryanzz.invalid"))return "";
  try{
    const result=await db.prepare("SELECT email FROM auth_social_verified_emails WHERE user_id=?1 LIMIT 1").bind(row.id).first();
    return validEmail(String(result?.email||""))?String(result.email):"";
  }catch{return "";}
}
function tokenFrom(request) {
  const cookie = String(request.headers.get("cookie") || "");
  const part = cookie.split(";").map(value => value.trim()).find(value => value.startsWith(COOKIE + "="));
  return part ? part.slice(COOKIE.length + 1) : "";
}
const DEVICE_LOCK_COOKIE = "aryanzz_device_lock";
function deviceLockTokenFrom(request){
  const cookie=String(request.headers.get("cookie")||"");
  const part=cookie.split(";").map(value=>value.trim()).find(value=>value.startsWith(DEVICE_LOCK_COOKIE+"="));
  const token=part?part.slice(DEVICE_LOCK_COOKIE.length+1):"";
  return /^[a-f0-9]{64}$/i.test(token)?token:"";
}
async function effectiveDeviceHash(request,supplied,env){
  const lockToken=deviceLockTokenFrom(request);
  if(lockToken)return await digest(lockToken.toLowerCase());
  return String(supplied||"");
}
/* After a verified password login, a temporary guest identity on this device
 * may be replaced by the authenticated member. Never replace another
 * registered account's device binding without a separate recovery flow.
 */
async function bindVerifiedLoginDevice(userId,request,env){
  const lock=deviceLockTokenFrom(request);
  if(!lock)return true;
  const lockHash=await digest(lock.toLowerCase()),now=Date.now();
  const mapped=await env.AUTH_DB.prepare("SELECT d.user_id,u.role FROM auth_device_lock_accounts d JOIN auth_users u ON u.id=d.user_id WHERE d.lock_hash=?1 LIMIT 1").bind(lockHash).first();
  if(mapped&&mapped.user_id!==userId){
    if(mapped.role!=="guest")return false;
    const changed=await env.AUTH_DB.prepare("UPDATE auth_device_lock_accounts SET user_id=?1,last_seen_at=?2 WHERE lock_hash=?3 AND user_id=?4 RETURNING user_id")
      .bind(userId,now,lockHash,mapped.user_id).first();
    return changed?.user_id===userId;
  }
  if(!mapped)return rememberDeviceLock(userId,request,env);
  return true;
}
async function rememberDeviceLock(userId,request,env){
  const lockToken=deviceLockTokenFrom(request);
  if(!lockToken)return false;
  const lockHash=await digest(lockToken.toLowerCase()),now=Date.now();
  await env.AUTH_DB.prepare("INSERT INTO auth_device_lock_accounts (lock_hash,user_id,created_at,last_seen_at) VALUES (?1,?2,?3,?3) ON CONFLICT(lock_hash) DO UPDATE SET last_seen_at=excluded.last_seen_at WHERE auth_device_lock_accounts.user_id=excluded.user_id").bind(lockHash,userId,now).run();
  const row=await env.AUTH_DB.prepare("SELECT user_id FROM auth_device_lock_accounts WHERE lock_hash=?1 LIMIT 1").bind(lockHash).first();
  return !!row&&row.user_id===userId;
}
export async function moderationGate(request,env){
  if(!env.AUTH_DB||typeof env.AUTH_DB.prepare!=="function"||String(env.AUTH_SESSION_SECRET||"").length<32)return null;
  const lockToken=deviceLockTokenFrom(request);
  if(!lockToken)return null;
  const deviceHash=await digest(lockToken.toLowerCase());
  // Both bans are independent. Checking them in parallel saves a D1
  // round-trip on every returning visitor's HTML navigation while still
  // enforcing both checks before any page or protected API response.
  const [lockOwner,deviceBanned,lineageBan]=await Promise.all([
    env.AUTH_DB.prepare("SELECT d.user_id FROM auth_device_lock_accounts d JOIN auth_user_bans b ON b.user_id=d.user_id WHERE d.lock_hash=?1 LIMIT 1").bind(deviceHash).first(),
    isDeviceBanned(deviceHash,env),
    (async()=>{try{
      return await env.AUTH_DB.prepare("SELECT d.user_id FROM auth_device_slot_lineage current JOIN auth_device_slot_lineage sibling ON sibling.root_hash=current.root_hash JOIN auth_device_lock_accounts d ON d.lock_hash=sibling.slot_hash LEFT JOIN auth_user_bans b ON b.user_id=d.user_id LEFT JOIN auth_banned_devices bd ON bd.user_id=d.user_id WHERE current.slot_hash=?1 AND (b.user_id IS NOT NULL OR bd.user_id IS NOT NULL) LIMIT 1").bind(deviceHash).first();
    }catch(error){if(/no such table/i.test(String(error?.message||"")))return null;throw error;}})()
  ]);
  if(!lockOwner&&!deviceBanned&&!lineageBan)return null;
  const blockedId=String(lockOwner?.user_id||lineageBan?.user_id||"");
  const url=new URL(request.url);
  if(url.pathname.startsWith("/api/"))return reply({ok:false,code:"DEVICE_BANNED",userId:blockedId,error:"ID kamu telah di-banned. Silakan hubungi dukungan WhatsApp 082110767071. ID: "+blockedId},403);
  if(request.method!=="GET"&&request.method!=="HEAD")return reply({ok:false,code:"DEVICE_BANNED",userId:blockedId,error:"ID kamu telah di-banned. Hubungi dukungan WhatsApp 082110767071."},403);
  const safeId=blockedId.replace(/[^A-Z0-9-]/g,"");
  const html='<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>ID diblokir · ARYANZZ</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(ellipse at 15% 10%,#163a60,transparent 48%),#070d19;color:#edf5ff;font:16px system-ui,sans-serif}.card{width:min(100%,440px);padding:30px;border:1px solid #344b68;border-radius:24px;background:#0c1929;box-shadow:0 24px 80px #0008}.mark{font-size:38px}h1{margin:12px 0;color:#ff8797;font-size:27px}p{color:#b6c5d8;line-height:1.65}.id{display:block;margin:16px 0;padding:12px;border:1px solid #344b68;border-radius:12px;color:#fff;font-weight:800;letter-spacing:.08em}.btn{display:block;margin-top:22px;padding:14px;border-radius:13px;background:#19c8cf;color:#04151d;text-decoration:none;text-align:center;font-weight:800}.small{font-size:12px;color:#8194aa}</style><main class="card"><div class="mark">⛔</div><h1>ID kamu telah di-banned</h1><p>Akses ke ARYANZZ dihentikan karena pelanggaran aturan. Jika kamu ingin meminta peninjauan, hubungi dukungan melalui WhatsApp.</p><span class="id">'+safeId+'</span><a class="btn" href="https://wa.me/6282110767071?text=Halo%20dukungan%20ARYANZZ%2C%20saya%20ingin%20meminta%20peninjauan%20pemblokiran%20ID%20'+encodeURIComponent(safeId)+'." target="_blank" rel="noopener noreferrer">Hubungi dukungan WhatsApp · 082110767071</a><p class="small">ID ARYANZZ diblokir oleh administrator.</p></main></html>';
  return new Response(html,{status:403,headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store, no-cache, must-revalidate","x-robots-tag":"noindex, nofollow"}});
}
async function rememberTrustedDevice(userId, deviceHash, env) {
  if (!validDeviceHash(deviceHash)) return false;
  const now = Date.now();
  const storedHash = await digest(String(env.AUTH_SESSION_SECRET) + "|trusted-device|" + String(deviceHash).toLowerCase());
  await env.AUTH_DB.prepare("INSERT INTO auth_trusted_devices (user_id,device_hash,created_at,last_seen_at) VALUES (?1,?2,?3,?3) ON CONFLICT(user_id,device_hash) DO UPDATE SET last_seen_at=excluded.last_seen_at")
    .bind(userId, storedHash, now).run();
  await env.AUTH_DB.prepare("DELETE FROM auth_trusted_devices WHERE user_id=?1 AND device_hash NOT IN (SELECT device_hash FROM auth_trusted_devices WHERE user_id=?1 ORDER BY last_seen_at DESC LIMIT 8)")
    .bind(userId).run();
  return true;
}

async function isDeviceBanned(deviceHash, env) {
  if (!validDeviceHash(deviceHash)) return false;
  const hash = await digest(String(env.AUTH_SESSION_SECRET) + "|trusted-device|" + String(deviceHash).toLowerCase());
  return !!(await env.AUTH_DB.prepare("SELECT device_hash FROM auth_banned_devices WHERE device_hash=?1 LIMIT 1").bind(hash).first());
}

async function primaryDeviceOwner(deviceHash, env) {
  if (!validDeviceHash(deviceHash)) return null;
  const hash = await digest(String(env.AUTH_SESSION_SECRET) + "|primary-device|" + String(deviceHash).toLowerCase());
  return await env.AUTH_DB.prepare("SELECT user_id FROM auth_device_accounts WHERE device_hash=?1 LIMIT 1").bind(hash).first();
}
async function trustedDeviceOwner(deviceHash, env) {
  if (!validDeviceHash(deviceHash)) return null;
  const hash = await digest(String(env.AUTH_SESSION_SECRET) + "|trusted-device|" + String(deviceHash).toLowerCase());
  return await env.AUTH_DB.prepare("SELECT user_id FROM auth_trusted_devices WHERE device_hash=?1 ORDER BY last_seen_at DESC LIMIT 1").bind(hash).first();
}
async function claimPrimaryDevice(userId, deviceHash, env) {
  if (!validDeviceHash(deviceHash)) return false;
  const hash = await digest(String(env.AUTH_SESSION_SECRET) + "|primary-device|" + String(deviceHash).toLowerCase());
  const now = Date.now();
  try {
    await env.AUTH_DB.prepare("INSERT INTO auth_device_accounts (device_hash,user_id,first_seen_at,last_seen_at) VALUES (?1,?2,?3,?3) ON CONFLICT(device_hash) DO UPDATE SET last_seen_at=excluded.last_seen_at WHERE auth_device_accounts.user_id=excluded.user_id").bind(hash,userId,now).run();
  } catch { return false; }
  const row = await env.AUTH_DB.prepare("SELECT user_id FROM auth_device_accounts WHERE device_hash=?1 LIMIT 1").bind(hash).first();
  return !!row && row.user_id === userId;
}
function primaryAccountNotice() {
  return reply({ok:false,code:"PRIMARY_DEVICE_ACCOUNT",error:"Dilarang membuat akun baru di perangkat ini. Gunakan akun utama ARYANZZ yang sudah terhubung di perangkat ini."},409);
}
async function userBan(userId, env) {
  return await env.AUTH_DB.prepare("SELECT reason,created_at FROM auth_user_bans WHERE user_id=?1 LIMIT 1").bind(userId).first();
}
async function adminModerate(request, env, action) {
  const token=tokenFrom(request);
  if(!/^[a-f0-9]{64}$/i.test(token)) return reply({ok:false,error:"Sesi admin tidak valid."},401);
  const requestOrigin=request.headers.get("origin");
  if(requestOrigin&&requestOrigin!==new URL(request.url).origin)return reply({ok:false,error:"Permintaan lintas situs ditolak."},403);
  const admin=await env.AUTH_DB.prepare("SELECT u.id,u.role FROM auth_sessions s JOIN auth_users u ON u.id=s.user_id WHERE s.token_hash=?1 AND s.expires_at>?2 LIMIT 1").bind(await digest(token),Date.now()).first();
  if(!admin||(admin.id!=="ARY-ZFTLQPEX92"&&!["owner","admin","developer"].includes(String(admin.role||"").toLowerCase()))) return reply({ok:false,error:"Akses khusus pemilik website."},403);
  const b=await bodyOf(request),userId=String(b?.userId||"").trim().toUpperCase();
  if(!/^ARY-[A-Z0-9]{10}$/.test(userId)) return reply({ok:false,error:"ID akun tidak valid."},400);
  if(userId===admin.id) return reply({ok:false,error:"Akun pemilik tidak dapat diblokir dari panel ini."},400);
  const target=await env.AUTH_DB.prepare("SELECT id FROM auth_users WHERE id=?1 LIMIT 1").bind(userId).first();
  if(!target) return reply({ok:false,error:"Akun tidak ditemukan."},404);
  const now=Date.now();
  if(action==="unban"){
    const wasBanned=await userBan(userId,env);
    await env.AUTH_DB.prepare("DELETE FROM auth_user_bans WHERE user_id=?1").bind(userId).run();
    await env.AUTH_DB.prepare("DELETE FROM auth_banned_devices WHERE user_id=?1").bind(userId).run();
    await env.AUTH_DB.prepare("INSERT INTO auth_moderation_events (user_id,action,reason,actor_id,created_at) VALUES (?1,'unban',?2,?3,?4)").bind(userId,wasBanned?.reason||"Blokir dilepas oleh administrator.",admin.id,now).run();
    return reply({ok:true,restored:true,message:"Akunmu telah dipulihkan. Silakan buka kembali website ARYANZZ."});
  }
  const reason=String(b?.reason||"").trim().replace(/\s+/g," ").slice(0,500);
  if(reason.length<8) return reply({ok:false,error:"Alasan pemblokiran minimal 8 karakter."},400);
  await env.AUTH_DB.prepare("INSERT INTO auth_user_bans (user_id,reason,banned_by,created_at) VALUES (?1,?2,?3,?4) ON CONFLICT(user_id) DO UPDATE SET reason=excluded.reason,banned_by=excluded.banned_by,created_at=excluded.created_at").bind(userId,reason,admin.id,now).run();
  const devices=await env.AUTH_DB.prepare("SELECT device_hash FROM auth_trusted_devices WHERE user_id=?1 UNION SELECT device_hash FROM auth_device_accounts WHERE user_id=?1").bind(userId).all();
  for(const row of devices.results||[]){
    await env.AUTH_DB.prepare("INSERT INTO auth_banned_devices (device_hash,user_id,reason,banned_by,created_at) VALUES (?1,?2,?3,?4,?5) ON CONFLICT(device_hash) DO UPDATE SET user_id=excluded.user_id,reason=excluded.reason,banned_by=excluded.banned_by,created_at=excluded.created_at").bind(row.device_hash,userId,reason,admin.id,now).run();
  }
  await env.AUTH_DB.prepare("DELETE FROM auth_sessions WHERE user_id=?1").bind(userId).run();
  await env.AUTH_DB.prepare("INSERT INTO auth_moderation_events (user_id,action,reason,actor_id,created_at) VALUES (?1,'ban',?2,?3,?4)").bind(userId,reason,admin.id,now).run();
  return reply({ok:true,message:"ID pengguna telah di-banned. Semua sesi dicabut dan perangkat yang tercatat diblokir."});
}

async function adminVisitorReport(request,env){
 const token=tokenFrom(request);
 if(!/^[a-f0-9]{64}$/i.test(token))return reply({ok:false,error:"Sesi administrator diperlukan."},401);
 const origin=request.headers.get("origin");
 if(origin&&origin!==new URL(request.url).origin)return reply({ok:false,error:"Akses lintas situs ditolak."},403);
 const admin=await env.AUTH_DB.prepare("SELECT u.id,u.role FROM auth_sessions s JOIN auth_users u ON u.id=s.user_id LEFT JOIN auth_user_bans b ON b.user_id=u.id WHERE s.token_hash=?1 AND s.expires_at>?2 AND b.user_id IS NULL LIMIT 1").bind(await digest(token),Date.now()).first();
 if(!admin||(admin.id!=="ARY-ZFTLQPEX92"&&!["owner","admin","developer"].includes(String(admin.role||"").toLowerCase())))
  return reply({ok:false,error:"Dashboard hanya untuk administrator."},403);
 try{
  const offset=Math.min(5000,Math.max(0,Number(new URL(request.url).searchParams.get("offset")||0)||0));
  const report=await visitorAnalytics(env.AUTH_DB,{offset});
  return reply({ok:true,...report});
 }catch(error){
  console.error("[ARYANZZ_ADMIN] visitors_unavailable",error instanceof Error?error.name:"unknown");
  return reply({ok:false,error:"Statistik pengunjung belum dapat dibaca. Periksa migrasi D1."},503);
 }
}
async function visitorDeviceConsent(request,env){
 if(!ready(env))return reply({ok:false,error:"Database akun belum siap."},503);
 const origin=request.headers.get("origin");
 if(origin&&origin!==new URL(request.url).origin)return reply({ok:false,error:"Permintaan lintas situs ditolak."},403);
 const token=tokenFrom(request),lockToken=deviceLockTokenFrom(request);
 if(!/^[a-f0-9]{64}$/i.test(token)||!lockToken)return reply({ok:false,error:"Sesi ID pengunjung belum aktif."},401);
 const lockHash=await digest(lockToken.toLowerCase());
 const sessionHash=await digest(token);
 const user=await env.AUTH_DB.prepare("SELECT u.id FROM auth_sessions s JOIN auth_users u ON u.id=s.user_id LEFT JOIN auth_user_bans b ON b.user_id=u.id WHERE s.token_hash=?1 AND s.expires_at>?2 AND b.user_id IS NULL LIMIT 1").bind(sessionHash,Date.now()).first();
 if(!user)return reply({ok:false,error:"Sesi tidak valid. Muat ulang halaman lalu coba lagi."},401);
 const payload=await bodyOf(request);
 if(typeof payload?.consent!=="boolean")return reply({ok:false,error:"Pilih izin atau cabut izin analitik perangkat."},400);
 if(!payload.consent){
  try{await env.AUTH_DB.prepare("DELETE FROM auth_visitor_devices WHERE user_id=?1 AND device_hash=?2").bind(user.id,lockHash).run();}
  catch(error){return reply({ok:false,error:"Penghapusan ringkasan perangkat belum berhasil."},503);}
  return reply({ok:true,consent:false,deleted:true});
 }
 try{await recordVisitorDevice(env.AUTH_DB,user.id,lockHash,request,Date.now(),String(payload.deviceModel||""));}
 catch(error){console.error("[ARYANZZ_VISIT] consented_record_failed",error instanceof Error?error.name:"unknown");return reply({ok:false,error:"Izin tercatat di browser, tetapi server belum dapat menyimpan statistik perangkat."},503);}
 return reply({ok:true,consent:true});
}
async function guestBootstrap(request,env){
  if(limited(request,"guest-bootstrap",60,60000))return reply({ok:false,code:"GUEST_RATE_LIMITED",error:"Terlalu banyak permintaan ID baru dari jaringan ini. Tunggu sebentar lalu muat ulang."},429);
  if(!env.AUTH_DB||typeof env.AUTH_DB.prepare!=="function"||String(env.AUTH_SESSION_SECRET||"").length<32)
    return reply({ok:false,code:"GUEST_ACCESS_NOT_READY",error:"Akses publik sedang menyiapkan database keamanan. Coba muat ulang beberapa saat lagi."},503);
  const existingLock=deviceLockTokenFrom(request),lockToken=existingLock||randomHex(32),lockHash=await digest(lockToken.toLowerCase()),now=Date.now();
  let user=await env.AUTH_DB.prepare("SELECT u.id,u.email,u.full_name,u.role,u.created_at FROM auth_device_lock_accounts d JOIN auth_users u ON u.id=d.user_id WHERE d.lock_hash=?1 LIMIT 1").bind(lockHash).first();
  if(!user){
    const currentToken=tokenFrom(request);
    if(/^[a-f0-9]{64}$/i.test(currentToken)){
      user=await env.AUTH_DB.prepare("SELECT u.id,u.email,u.full_name,u.role,u.created_at FROM auth_sessions s JOIN auth_users u ON u.id=s.user_id WHERE s.token_hash=?1 AND s.expires_at>?2 LIMIT 1").bind(await digest(currentToken),now).first();
    }
  }
  if(user?.role==="member")await ensureSwitchLedger(env.AUTH_DB,lockHash);
  if(!user){
    for(let attempt=0;attempt<6&&!user;attempt++){
      const id=accountId(),email="guest-"+id.toLowerCase()+"@guest.aryanzz.invalid",salt=randomHex(16),passwordHash=randomHex(32);
      await env.AUTH_DB.prepare("INSERT OR IGNORE INTO auth_users (id,email,full_name,password_salt,password_hash,password_iterations,role,created_at,updated_at) VALUES (?1,?2,'Pengunjung ARYANZZ',?3,?4,?5,'guest',?6,?6)").bind(id,email,salt,passwordHash,ITERATIONS,now).run();
      user=await env.AUTH_DB.prepare("SELECT id,email,full_name,role,created_at FROM auth_users WHERE id=?1 LIMIT 1").bind(id).first();
    }
    if(!user)return reply({ok:false,error:"ID pengunjung belum dapat dibuat. Silakan muat ulang halaman."},503);
  }
  await env.AUTH_DB.prepare("INSERT INTO auth_device_lock_accounts (lock_hash,user_id,created_at,last_seen_at) VALUES (?1,?2,?3,?3) ON CONFLICT(lock_hash) DO NOTHING").bind(lockHash,user.id,now).run();
  const mapped=await env.AUTH_DB.prepare("SELECT u.id,u.email,u.full_name,u.role,u.created_at FROM auth_device_lock_accounts d JOIN auth_users u ON u.id=d.user_id WHERE d.lock_hash=?1 LIMIT 1").bind(lockHash).first();
  if(!mapped)return reply({ok:false,error:"Identitas perangkat belum dapat disimpan. Silakan muat ulang halaman."},503);
  user=mapped;
  await env.AUTH_DB.prepare("UPDATE auth_device_lock_accounts SET last_seen_at=?1 WHERE lock_hash=?2").bind(now,lockHash).run();
  const banned=await userBan(user.id,env);
  if(banned)return reply({ok:false,code:"ACCOUNT_BANNED",userId:user.id,error:"ID kamu telah di-banned. Silakan hubungi dukungan WhatsApp 082110767071."},403);
  const currentToken=tokenFrom(request);
  let activeSession=false;
  if(/^[a-f0-9]{64}$/i.test(currentToken)){
    const row=await env.AUTH_DB.prepare("SELECT token_hash FROM auth_sessions WHERE token_hash=?1 AND user_id=?2 AND expires_at>?3 LIMIT 1").bind(await digest(currentToken),user.id,now).first();
    activeSession=!!row;
  }
  const adminAccount=user.id==="ARY-ZFTLQPEX92"||["owner","admin","developer"].includes(String(user.role||"").toLowerCase());
  if(adminAccount&&!activeSession)return reply({ok:false,code:"ADMIN_SESSION_REQUIRED",error:"Sesi administrator tidak aktif. Buka /?owner=1 untuk masuk kembali ke panel admin."},401);
  if(user.role!=="guest"&&!activeSession)
    return reply({ok:false,code:"ACCOUNT_LOGIN_REQUIRED",error:"Sesi akun berakhir atau sudah logout. Silakan masuk kembali dengan ID/email dan password."},401);
  const ageEligibility=await accountAgeEligibility(request,env,user);
  if(!ageEligibility.ok)return accountAgeDenied();
  let sessionToken=currentToken;
  if(!activeSession){
    sessionToken=randomHex(32);
    await env.AUTH_DB.prepare("INSERT INTO auth_sessions (token_hash,user_id,created_at,expires_at) VALUES (?1,?2,?3,?4)").bind(await digest(sessionToken),user.id,now,now+SESSION_TTL).run();
    await env.AUTH_DB.prepare("DELETE FROM auth_sessions WHERE expires_at<=?1").bind(now).run();
  }
  const lastEvent=await env.AUTH_DB.prepare("SELECT action,created_at FROM auth_moderation_events WHERE user_id=?1 ORDER BY created_at DESC LIMIT 1").bind(user.id).first().catch(()=>null);
  const restored=lastEvent?.action==="unban"?Number(lastEvent.created_at||0):0;
  const guest=user.role==="guest";
  const publicUserData=guest?{id:user.id,fullName:"Pengunjung ARYANZZ",role:"guest",guest:true,createdAt:Number(user.created_at||now)}:publicUser({...user,username:await userLoginName(env.AUTH_DB,user.id)});
  const headers=new Headers();
  // Upgrade any legacy JS-created cookie to HttpOnly using the *same* token.
  // Browser JS must not replace it after this response.
  headers.append("set-cookie",DEVICE_LOCK_COOKIE+"="+lockToken+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=63072000");
  if(!activeSession)headers.append("set-cookie",COOKIE+"="+sessionToken+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age="+Math.floor(SESSION_TTL/1000));
  return reply({ok:true,guest,publicAccess:true,user:{...publicUserData,age:ageEligibility.age},restoredAt:restored},200,headers);
}

/* Explicit new-account onboarding on a previously registered browser.
 * A new server-issued account slot preserves the old account and payments.
 * The slot lineage remains moderation-linked so this cannot evade a ban.
 */
const ACCOUNT_SWITCH_LIMIT=3;
const SWITCH_LIMIT_CODE="DEVICE_ACCOUNT_SWITCH_LIMIT";
function switchLimitNotice(){return reply({ok:false,code:SWITCH_LIMIT_CODE,error:"Batas 3 akun tambahan pada browser ini tercapai. Masuk dengan akun yang sudah terhubung."},409);}
function isSwitchLimit(error){return String(error?.message||"").includes(SWITCH_LIMIT_CODE);}
// Persistent cookie-lineage authorization ledger. Existing member identities
// are grandfathered once per root; first-ever member is free, then at most
// three distinct newly verified member identities. Guest slots and failed
// credential checks do not count. No IP/device fingerprint is involved.
// SQLite serializes each statement/trigger; concurrent promotions cannot
// exceed the quota, and a failing statement rolls its new identity back.
async function ensureSwitchLedger(db,lockHash){
 const rootExpr="COALESCE((SELECT root_hash FROM auth_device_slot_lineage WHERE slot_hash=NEW.lock_hash),NEW.lock_hash)";
 const insertLock="INSERT OR IGNORE INTO auth_switch_members(root_hash,user_id,charged) SELECT "+rootExpr+",NEW.user_id,CASE WHEN EXISTS(SELECT 1 FROM auth_switch_counters WHERE root_hash="+rootExpr+" AND started=1) THEN 1 ELSE 0 END WHERE EXISTS(SELECT 1 FROM auth_users WHERE id=NEW.user_id AND role='member');";
 const promoteRoot="COALESCE(l.root_hash,d.lock_hash)";
 const existing=await db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND name='auth_switch_counter_charge'").first();
 if(!existing)await db.batch([
   db.prepare("CREATE TABLE IF NOT EXISTS auth_device_slot_lineage (slot_hash TEXT PRIMARY KEY,root_hash TEXT NOT NULL,created_at INTEGER NOT NULL)"),
   db.prepare("CREATE INDEX IF NOT EXISTS auth_device_slot_root_idx ON auth_device_slot_lineage(root_hash)"),
   db.prepare("CREATE TABLE IF NOT EXISTS auth_switch_roots(root_hash TEXT PRIMARY KEY)"),
   db.prepare("CREATE TABLE IF NOT EXISTS auth_switch_members(root_hash TEXT NOT NULL,user_id TEXT NOT NULL,charged INTEGER NOT NULL CHECK(charged IN (0,1)),PRIMARY KEY(root_hash,user_id))"),
   // A root counter contains no account identifier. Account deletion erases
   // auth_switch_members, but never resets this recognition-based limit.
   db.prepare("CREATE TABLE IF NOT EXISTS auth_switch_counters(root_hash TEXT PRIMARY KEY,charged INTEGER NOT NULL CHECK(charged>=0),started INTEGER NOT NULL CHECK(started IN (0,1)))"),
   // Existing 8894 deployments already have the ledger. Backfill only
   // surviving rows: do not invent history erased before this upgrade.
   db.prepare("INSERT INTO auth_switch_counters(root_hash,charged,started) SELECT root_hash,SUM(charged),1 FROM auth_switch_members GROUP BY root_hash ON CONFLICT(root_hash) DO UPDATE SET charged=MAX(auth_switch_counters.charged,excluded.charged),started=1"),
   db.prepare("DROP TRIGGER IF EXISTS auth_switch_limit"),
   db.prepare("DROP TRIGGER IF EXISTS auth_switch_lock_insert"),
   db.prepare("DROP TRIGGER IF EXISTS auth_switch_lock_change"),
   db.prepare("DROP TRIGGER IF EXISTS auth_switch_member_promote"),
   db.prepare("CREATE TRIGGER IF NOT EXISTS auth_switch_limit BEFORE INSERT ON auth_switch_members WHEN NEW.charged=1 AND NOT EXISTS(SELECT 1 FROM auth_switch_members WHERE root_hash=NEW.root_hash AND user_id=NEW.user_id) AND COALESCE((SELECT charged FROM auth_switch_counters WHERE root_hash=NEW.root_hash),0)>=3 BEGIN SELECT RAISE(ABORT,'DEVICE_ACCOUNT_SWITCH_LIMIT'); END"),
   db.prepare("CREATE TRIGGER IF NOT EXISTS auth_switch_counter_charge AFTER INSERT ON auth_switch_members BEGIN INSERT INTO auth_switch_counters(root_hash,charged,started) VALUES(NEW.root_hash,NEW.charged,1) ON CONFLICT(root_hash) DO UPDATE SET charged=auth_switch_counters.charged+excluded.charged,started=1; END"),
   db.prepare("CREATE TRIGGER IF NOT EXISTS auth_switch_lock_insert AFTER INSERT ON auth_device_lock_accounts BEGIN "+insertLock+" END"),
   db.prepare("CREATE TRIGGER IF NOT EXISTS auth_switch_lock_change AFTER UPDATE OF user_id ON auth_device_lock_accounts WHEN OLD.user_id<>NEW.user_id BEGIN "+insertLock+" END"),
   db.prepare("CREATE TRIGGER IF NOT EXISTS auth_switch_member_promote AFTER UPDATE OF role ON auth_users WHEN NEW.role='member' AND OLD.role='guest' BEGIN INSERT OR IGNORE INTO auth_switch_members(root_hash,user_id,charged) SELECT DISTINCT "+promoteRoot+",NEW.id,CASE WHEN EXISTS(SELECT 1 FROM auth_switch_counters WHERE root_hash="+promoteRoot+" AND started=1) THEN 1 ELSE 0 END FROM auth_device_lock_accounts d LEFT JOIN auth_device_slot_lineage l ON l.slot_hash=d.lock_hash WHERE d.user_id=NEW.id; END")
 ]);
 if(!lockHash)return null;
 const row=await db.prepare("SELECT COALESCE(l.root_hash,?1) AS root_hash,r.root_hash AS initialized FROM (SELECT 1) x LEFT JOIN auth_device_slot_lineage l ON l.slot_hash=?1 LEFT JOIN auth_switch_roots r ON r.root_hash=COALESCE(l.root_hash,?1)").bind(lockHash).first();
 const root=row?.root_hash||lockHash;
 if(row?.initialized)return root;
 // Seed historical authorizations and mark the root in the same transaction.
 // This never retrospectively charges users or exposes historical IDs.
 await db.batch([
   db.prepare("INSERT OR IGNORE INTO auth_switch_members(root_hash,user_id,charged) SELECT ?1,d.user_id,0 FROM auth_device_lock_accounts d JOIN auth_users u ON u.id=d.user_id LEFT JOIN auth_device_slot_lineage l ON l.slot_hash=d.lock_hash WHERE COALESCE(l.root_hash,d.lock_hash)=?1 AND u.role='member' AND NOT EXISTS(SELECT 1 FROM auth_switch_roots WHERE root_hash=?1)").bind(root),
   db.prepare("INSERT OR IGNORE INTO auth_switch_roots(root_hash) VALUES(?1)").bind(root)
 ]);
 return root;
}
async function switchAllowance(request,env,target=""){
 const lock=deviceLockTokenFrom(request);
 if(!lock)return true;
 const db=env.AUTH_DB,root=await ensureSwitchLedger(db,await digest(lock.toLowerCase()));
 const state=await db.prepare("SELECT COALESCE((SELECT charged FROM auth_switch_counters WHERE root_hash=?1),0) AS n,EXISTS(SELECT 1 FROM auth_switch_members WHERE root_hash=?1 AND user_id=?2) AS known").bind(root,target).first();
 return Number(state?.n||0)<ACCOUNT_SWITCH_LIMIT||Number(state?.known||0)===1;
}
async function newSignupGuest(request,env,verifiedTarget=""){
 const origin=request.headers.get("origin"),here=new URL(request.url).origin;
 if(origin!==here)return reply({ok:false,code:"BAD_ORIGIN",error:"Permintaan tidak sah."},403);
 const b=await bodyOf(request);
 if(b?.confirm!==true)return reply({ok:false,error:"Konfirmasi pembuatan akun baru diperlukan."},400);
 if(!ready(env)||String(env.AUTH_PUBLIC_ACCOUNTS_ENABLED||"true").toLowerCase()==="false")return reply({ok:false,code:"REGISTRATION_DISABLED",error:"Pendaftaran belum tersedia."},503);
 if(limited(request,"new-signup-slot",30,600000))return reply({ok:false,code:"REGISTER_RATE_LIMITED",error:"Terlalu banyak permintaan. Coba lagi nanti."},429);
 const previous=deviceLockTokenFrom(request);
 if(!previous)return reply({ok:false,code:"GUEST_SESSION_REQUIRED",error:"Muat ulang halaman sebelum membuat akun."},401);
 const oldHash=await digest(previous.toLowerCase()),db=env.AUTH_DB,now=Date.now();
 if(!(await switchAllowance(request,env,verifiedTarget)))return switchLimitNotice();
 const old=await db.prepare("SELECT u.id,u.role,u.email FROM auth_device_lock_accounts d JOIN auth_users u ON u.id=d.user_id WHERE d.lock_hash=?1 LIMIT 1").bind(oldHash).first();
 if(!old||old.role==="guest")return guestBootstrap(request,env);
 if(old.role!=="member"||await userBan(old.id,env)||await isDeviceBanned(oldHash,env))return reply({ok:false,code:"DEVICE_BANNED",error:"Perangkat diblokir atau bukan akun biasa."},403);
 await db.prepare("CREATE TABLE IF NOT EXISTS auth_device_slot_lineage (slot_hash TEXT PRIMARY KEY,root_hash TEXT NOT NULL,created_at INTEGER NOT NULL)").run();
 await db.prepare("CREATE INDEX IF NOT EXISTS auth_device_slot_root_idx ON auth_device_slot_lineage(root_hash)").run();
 const mapped=await db.prepare("SELECT root_hash FROM auth_device_slot_lineage WHERE slot_hash=?1").bind(oldHash).first();
 const root=mapped?.root_hash||oldHash;
 await db.prepare("INSERT OR IGNORE INTO auth_device_slot_lineage(slot_hash,root_hash,created_at) VALUES(?1,?2,?3)").bind(oldHash,root,now).run();
 const ban=await db.prepare("SELECT d.user_id FROM auth_device_slot_lineage l JOIN auth_device_lock_accounts d ON d.lock_hash=l.slot_hash LEFT JOIN auth_user_bans b ON b.user_id=d.user_id LEFT JOIN auth_banned_devices bd ON bd.user_id=d.user_id WHERE l.root_hash=?1 AND (b.user_id IS NOT NULL OR bd.user_id IS NOT NULL) LIMIT 1").bind(root).first();
 if(ban)return reply({ok:false,code:"DEVICE_BANNED",error:"Perangkat terkait akun yang diblokir."},403);
 const count=await db.prepare("SELECT COUNT(*) AS n FROM auth_device_slot_lineage WHERE root_hash=?1 AND slot_hash<>root_hash AND created_at>?2").bind(root,now-86400000).first();
 if(!verifiedTarget&&Number(count?.n||0)>=8)return reply({ok:false,code:"REGISTER_RATE_LIMITED",error:"Batas pembuatan akun baru di perangkat ini tercapai. Coba besok."},429);
 const lock=randomHex(32),hash=await digest(lock);
 await db.prepare("INSERT INTO auth_device_slot_lineage(slot_hash,root_hash,created_at) VALUES(?1,?2,?3)").bind(hash,root,now).run();
 // Start a distinct guest with a fresh device/session cookie. Do not carry
 // the old account's credentials, checkout, or session into the new slot.
 const headers=new Headers(request.headers),cookies=(headers.get("cookie")||"").split(";").map(x=>x.trim()).filter(x=>x&&!x.startsWith(COOKIE+"=")&&!x.startsWith(DEVICE_LOCK_COOKIE+"=")&&!x.startsWith(SOCIAL_COOKIE+"=")&&!x.startsWith(SOCIAL_HOST_COOKIE+"=")&&!x.startsWith(SOCIAL_LINK_COOKIE+"="));
 cookies.push(DEVICE_LOCK_COOKIE+"="+lock);headers.set("cookie",cookies.join("; "));headers.delete("content-type");headers.delete("content-length");
 const response=await guestBootstrap(new Request(here+"/api/auth/guest/bootstrap",{method:"GET",headers}),env);
 if(response.ok){for(const cookie of socialCookies("",0))response.headers.append("set-cookie",cookie);response.headers.append("set-cookie",pendingSocialCookie("",0));}
 return response;
}

// After proof of the *target* account (password+CAPTCHA or a mapped
// verified OAuth identity), switch to a new account slot on the same
// moderation lineage. Never transfer the old slot's package or session.
async function switchVerifiedAccountSlot(request,env,verifiedTarget=""){
 const headers=new Headers(request.headers),here=new URL(request.url).origin;
 headers.set("origin",here);headers.set("content-type","application/json");headers.delete("content-length");
 const result=await newSignupGuest(new Request(here+"/api/auth/guest/new",{method:"POST",headers,body:JSON.stringify({confirm:true})}),env,verifiedTarget);
 if(!result.ok)return {response:result};
 const raw=result.headers.getSetCookie?.()||[];
 const lockCookie=raw.find(c=>c.startsWith(DEVICE_LOCK_COOKIE+"="));
 const lock=lockCookie?.split(";")[0].slice(DEVICE_LOCK_COOKIE.length+1)||"";
 if(!/^[a-f0-9]{64}$/.test(lock)||lock===deviceLockTokenFrom(request))return {response:primaryAccountNotice()};
 const cookies=(headers.get("cookie")||"").split(";").map(x=>x.trim()).filter(x=>x&&!x.startsWith(COOKIE+"=")&&!x.startsWith(DEVICE_LOCK_COOKIE+"=")&&!x.startsWith(SOCIAL_LINK_COOKIE+"="));
 cookies.push(DEVICE_LOCK_COOKIE+"="+lock);headers.set("cookie",cookies.join("; "));headers.delete("content-type");
 const guestResult=await result.json();
 if(guestResult.user?.role!=="guest"||!/^ARY-[A-Z0-9]{10}$/.test(String(guestResult.user.id||"")))return {response:primaryAccountNotice()};
 return {request:new Request(here+"/api/auth/me",{headers}),deviceHash:await digest(lock),lockCookie,guest:{id:guestResult.user.id,role:"guest"}};
}

/* ID-first signup. Promote only the currently authenticated guest tied to the
   HttpOnly device-lock cookie; never permit claiming an arbitrary displayed ID.
   Generated @guest.aryanzz.invalid addresses are internal identifiers, not email
   accounts, and cannot receive reset messages. */
async function claimGuestAccount(request, env) {
  const origin=request.headers.get("origin");
  if(origin && origin!==new URL(request.url).origin)
    return reply({ok:false,code:"BAD_ORIGIN",error:"Permintaan tidak berasal dari website ARYANZZ."},403);
  // Do not share the signup limit between every household on the same carrier
  // NAT/IP. The guest ID already comes from a signed, HttpOnly device lock.
  // Keep an IP flood cap, and scope normal retry limits to the device lock.
  if(limited(request,"claim-guest-flood",100,600000))
    return reply({ok:false,code:"REGISTER_RATE_LIMITED",error:"Jaringan mengirim terlalu banyak pendaftaran. Coba kembali nanti."},429);
  const lockToken=deviceLockTokenFrom(request),sessionToken=tokenFrom(request);
  if(!lockToken||!/^[a-f0-9]{64}$/i.test(sessionToken))
    return reply({ok:false,code:"GUEST_SESSION_REQUIRED",error:"Muat ulang ARYANZZ agar ID pengunjung dan sesi perangkat tersimpan dahulu."},401);
  const limitKey="claim-guest-device:"+await digest(lockToken.toLowerCase());
  const nowLimit=Date.now(),previous=buckets.get(limitKey);
  const attempt=previous&&nowLimit-previous.start<600000?previous:{start:nowLimit,count:0};
  attempt.count+=1;buckets.set(limitKey,attempt);
  if(attempt.count>12)return reply({ok:false,code:"REGISTER_RATE_LIMITED",retryAfterSeconds:Math.ceil((attempt.start+600000-nowLimit)/1000),
   error:"Batas aktivasi ID pada perangkat ini tercapai. Coba kembali setelah penghitung berakhir."},429);
  const b=await bodyOf(request);
  const fullName=String(b?.fullName||"").trim().replace(/\s+/g," ").slice(0,80);
  const password=String(b?.password||""),confirm=String(b?.passwordConfirm||"");
  const username=loginName(b?.username);
  if(b?.username!==undefined&&!validLoginName(username))return reply({ok:false,code:"INVALID_USERNAME",error:"Gunakan nama pengguna 3–32 karakter, diawali huruf, tanpa spasi."},400);
  if(fullName.length<2||fullName.length>80)
    return reply({ok:false,error:"Nama akun harus 2–80 karakter."},400);
  if(!validPassword(password))
    return reply({ok:false,error:"Password minimal 12 karakter, gunakan huruf besar, huruf kecil, angka dan simbol."},400);
  if(password!==confirm)return reply({ok:false,error:"Konfirmasi password belum sama."},400);
  const lockHash=await digest(lockToken.toLowerCase());
  const sessionHash=await digest(sessionToken);
  const row=await env.AUTH_DB.prepare(
    "SELECT u.id,u.role,u.email,u.created_at FROM auth_device_lock_accounts d JOIN auth_users u ON u.id=d.user_id JOIN auth_sessions s ON s.user_id=u.id WHERE d.lock_hash=?1 AND s.token_hash=?2 AND s.expires_at>?3 LIMIT 1"
  ).bind(lockHash,sessionHash,Date.now()).first();
  if(!row||row.role!=="guest")
    return reply({ok:false,code:"NOT_A_GUEST",error:"ID pengunjung sudah diaktifkan atau sesi telah berubah. Gunakan menu Masuk."},409);
  if(await userBan(row.id,env))
    return reply({ok:false,code:"ACCOUNT_BANNED",error:"Akun ini tidak diizinkan melakukan pendaftaran."},403);
  const deviceHash=await effectiveDeviceHash(request,b?.deviceHash,env);
  if(await isDeviceBanned(deviceHash,env))
    return reply({ok:false,code:"DEVICE_BANNED",error:"Perangkat diblokir."},403);
  const primary=await primaryDeviceOwner(deviceHash,env);
  const trusted=await trustedDeviceOwner(deviceHash,env);
  if((primary&&primary.user_id!==row.id)||(trusted&&trusted.user_id!==row.id))
    return primaryAccountNotice();
  if(!(await switchAllowance(request,env)))return switchLimitNotice();
  const salt=randomHex(16),hash=await passwordDigest(password,salt),now=Date.now();
  if(username){
    await ensureLoginNames(env.AUTH_DB);
    // A unique login name can only be reserved for the authenticated guest.
    // A retry after partial failure reuses the same reservation.
    await env.AUTH_DB.prepare("INSERT OR IGNORE INTO auth_login_names (login_name,user_id,created_at) SELECT ?1,id,?2 FROM auth_users WHERE id=?3 AND role='guest'").bind(username,now,row.id).run();
    if(await userLoginName(env.AUTH_DB,row.id)!==username)return reply({ok:false,code:"USERNAME_UNAVAILABLE",error:"Nama pengguna tidak tersedia. Pilih nama lain atau ulangi nama yang sebelumnya kamu pilih."},409);
  }
  // Only the request that actually promotes the guest may issue a member
  // session. Merely observing role='member' after a concurrent request
  // is not proof that this submission set the requested password.
  const promoted=await env.AUTH_DB.prepare(
    "UPDATE auth_users SET full_name=?1,password_salt=?2,password_hash=?3,password_iterations=?4,role='member',updated_at=?5 WHERE id=?6 AND role='guest' RETURNING id"
  ).bind(fullName,salt,hash,ITERATIONS,now,row.id).first();
  if(promoted?.id!==row.id)
    return reply({ok:false,code:"ACCOUNT_ALREADY_ACTIVATED",error:"ID tidak berhasil diaktifkan. Coba Masuk menggunakan ID yang tercatat atau hubungi pengelola."},409);
  if(!(await claimPrimaryDevice(row.id,deviceHash,env)))
    return primaryAccountNotice();
  await rememberTrustedDevice(row.id,deviceHash,env);
  await env.AUTH_DB.prepare("DELETE FROM auth_sessions WHERE user_id=?1").bind(row.id).run();
  const user=await env.AUTH_DB.prepare("SELECT id,email,full_name,role,created_at FROM auth_users WHERE id=?1").bind(row.id).first();
  buckets.delete(limitKey);
  return createSession(user,env,{message:username?"Akun berhasil dibuat. Gunakan nama pengguna dan password untuk masuk kembali.":"Akun berhasil dibuat. Simpan identitas login dan password."},request);
}

async function authenticatedSocialProfileHint(row,env){
  const identity=row.role==="guest"?null:await env.AUTH_DB.prepare("SELECT user_id,provider FROM auth_social_identities WHERE user_id=?1 LIMIT 1").bind(row.id).first().catch(()=>null);
  const socialProvider=identity&&SOCIAL_PROVIDERS.includes(identity.provider)?identity.provider:"";
  const googleConnected=SOCIAL_PROVIDERS.some(p=>socialReady(env,p))&&!!identity;
  // Non-authorizing, origin-specific profile hint returned only for a
  // member authenticated by the server and carrying a linked identity.
  // Never expose a provider subject or provider/session token.
  const rememberedProfileKey=socialProvider?await digest("aryanzz-downloader-remembered-profile-v1:"+row.id):"";
  return {googleConnected,socialProvider,rememberedProfileKey};
}
async function createSession(row, env, extra = {}, request = null) {
  const ageEligibility=await accountAgeEligibility(request,env,row);
  if(!ageEligibility.ok)return accountAgeDenied();
  if(request)await rememberDeviceLock(row.id,request,env);
  const token = randomHex(32), now = Date.now();
  await env.AUTH_DB.prepare("INSERT INTO auth_sessions (token_hash,user_id,created_at,expires_at) VALUES (?1,?2,?3,?4)")
    .bind(await digest(token), row.id, now, now + SESSION_TTL).run();
  await env.AUTH_DB.prepare("DELETE FROM auth_sessions WHERE expires_at<=?1").bind(now).run();
  return reply({ ok: true, user: {...publicUser({...row,username:await userLoginName(env.AUTH_DB,row.id),verifiedSocialEmail:await profileSocialEmail(env.AUTH_DB,row)}),...await authenticatedSocialProfileHint(row,env),age:ageEligibility.age}, ...extra }, 200, {
    "set-cookie": COOKIE + "=" + token + "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" + Math.floor(SESSION_TTL / 1000)
  });
}
async function me(request, env) {
  const token = tokenFrom(request);
  if (!/^[a-f0-9]{64}$/i.test(token)) return reply({ ok: false, code: "NOT_AUTHENTICATED" }, 401);
  const row = await env.AUTH_DB.prepare("SELECT u.id,u.email,u.full_name,u.role,u.created_at FROM auth_sessions s JOIN auth_users u ON u.id=s.user_id WHERE s.token_hash=?1 AND s.expires_at>?2 LIMIT 1")
    .bind(await digest(token), Date.now()).first();
  if (!row) return reply({ ok: false, code: "NOT_AUTHENTICATED" }, 401);
  if (await userBan(row.id, env)) {
    await env.AUTH_DB.prepare("DELETE FROM auth_sessions WHERE token_hash=?1").bind(await digest(token)).run();
    return reply({ok:false,code:"ACCOUNT_BANNED",error:"Akun ini diblokir permanen karena pelanggaran aturan ARYANZZ."},403);
  }
  const ageEligibility=await accountAgeEligibility(request,env,row);
  if(!ageEligibility.ok)return accountAgeDenied();
  return reply({ ok: true, user: {...publicUser({...row,username:await userLoginName(env.AUTH_DB,row.id),verifiedSocialEmail:await profileSocialEmail(env.AUTH_DB,row)}),...await authenticatedSocialProfileHint(row,env),age:ageEligibility.age} });
}
async function createLoginName(request,env){
 const origin=request.headers.get("origin");
 if(origin&&origin!==new URL(request.url).origin)return reply({ok:false,code:"BAD_ORIGIN",error:"Permintaan tidak sah."},403);
 if(limited(request,"set-login-name",6,600000))return reply({ok:false,error:"Terlalu banyak percobaan."},429);
 const token=tokenFrom(request),b=await bodyOf(request),name=loginName(b?.username),password=String(b?.password||"");
 if(!validLoginName(name)||!password||password.length>128)return reply({ok:false,error:"Nama pengguna atau password tidak valid."},400);
 if(!/^[a-f0-9]{64}$/i.test(token))return reply({ok:false,code:"NOT_AUTHENTICATED"},401);
 const row=await env.AUTH_DB.prepare("SELECT u.* FROM auth_sessions s JOIN auth_users u ON u.id=s.user_id WHERE s.token_hash=?1 AND s.expires_at>?2 AND u.role<>'guest' LIMIT 1").bind(await digest(token),Date.now()).first();
 if(!row||await userBan(row.id,env))return reply({ok:false,code:"NOT_AUTHENTICATED"},401);
 const iterations=Number(row.password_iterations)||ITERATIONS;
 if(iterations>WORKER_PBKDF2_MAX_ITERATIONS||iterations<100000||!equal(await passwordDigest(password,row.password_salt,iterations),String(row.password_hash||"")))return reply({ok:false,error:"Password akun tidak cocok atau perlu dipulihkan."},401);
 await ensureLoginNames(env.AUTH_DB);
 await env.AUTH_DB.prepare("INSERT OR IGNORE INTO auth_login_names (login_name,user_id,created_at) VALUES (?1,?2,?3)").bind(name,row.id,Date.now()).run();
 const stored=await userLoginName(env.AUTH_DB,row.id);
 if(stored!==name)return reply({ok:false,code:"USERNAME_UNAVAILABLE",error:"Nama pengguna tidak tersedia atau sudah ditetapkan."},409);
 return reply({ok:true,user:publicUser({...row,username:stored})});
}
async function logout(request, env) {
  const token = tokenFrom(request);
  if (token && env.AUTH_DB) {
    try { await env.AUTH_DB.prepare("DELETE FROM auth_sessions WHERE token_hash=?1").bind(await digest(token)).run(); } catch {}
  }
  return reply({ ok: true }, 200, { "set-cookie": COOKIE + "=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0" });
}
/* Email signup upgrades the authenticated guest on this exact device.
 * The account ID and device-lock mapping must not be replaced or guessed.
 */
async function guestForRegistration(request,env){
  const lock=deviceLockTokenFrom(request),session=tokenFrom(request);
  if(!lock||!/^[a-f0-9]{64}$/i.test(session))return null;
  const lockHash=await digest(lock.toLowerCase()),sessionHash=await digest(session);
  const row=await env.AUTH_DB.prepare(
    "SELECT u.id,u.email,u.role FROM auth_device_lock_accounts d JOIN auth_users u ON u.id=d.user_id JOIN auth_sessions s ON s.user_id=u.id WHERE d.lock_hash=?1 AND s.token_hash=?2 AND s.expires_at>?3 LIMIT 1"
  ).bind(lockHash,sessionHash,Date.now()).first();
  if(!row||row.role!=="guest")return null;
  return {...row,lockHash};
}
async function startRegister(request, env) {
  const b = await bodyOf(request), fullName = String(b?.fullName || "").trim().replace(/\s+/g, " ").slice(0, 80);
  const email = emailOf(b?.email), password = String(b?.password || "");
  if (!b || fullName.length < 2 || !validEmail(email)) return reply({ ok: false, error: "Nama dan email harus diisi dengan benar." }, 400);
  const emailDelivery=emailProviderConfig(env);
  if(!emailDelivery.ready)return reply({ok:false,code:"EMAIL_SERVICE_NOT_CONFIGURED",error:"Pendaftaran email belum tersedia. Pengelola perlu mengaktifkan layanan email verifikasi."},503);
  // A sandbox sender may only email the approved, verified test recipient.
  if(emailDelivery.sandbox&&!sandboxRecipientAllowed(email,env))
   return reply({ok:false,code:"EMAIL_SANDBOX_ONLY",error:"OTP email masih mode pengujian. Gunakan email penguji yang sudah disetujui, atau daftar dengan ID ARYANZZ."},403);
  if (!validPassword(password)) return reply({ ok: false, error: "Password minimal 12 karakter, berisi huruf besar, huruf kecil, angka, dan simbol." }, 400);
  if (password !== String(b.passwordConfirm || "")) return reply({ ok: false, error: "Konfirmasi password belum sama." }, 400);
  if (limited(request, "register", 5, 600000)) return reply({ ok: false, error: "Terlalu banyak percobaan pendaftaran." }, 429);
  const deviceHash = await effectiveDeviceHash(request,b.deviceHash,env);
  if (!validDeviceHash(deviceHash)) return reply({ok:false,error:"Identitas browser tidak valid. Muat ulang halaman dan coba lagi."},400);
  const guest=await guestForRegistration(request,env);
  if(!guest)return reply({ok:false,code:"GUEST_SESSION_REQUIRED",error:"Sesi ID pengunjung tidak cocok. Muat ulang ARYANZZ dan coba Daftar lagi."},401);
  const primary=await primaryDeviceOwner(deviceHash,env);
  const previouslyTrusted=await trustedDeviceOwner(deviceHash,env);
  if((primary&&primary.user_id!==guest.id)||(previouslyTrusted&&previouslyTrusted.user_id!==guest.id))
    return primaryAccountNotice();
  const exists = await env.AUTH_DB.prepare("SELECT id FROM auth_users WHERE email=?1 COLLATE NOCASE LIMIT 1").bind(email).first();
  if (exists) return reply({ ok: false, code: "EMAIL_EXISTS", error: "Email sudah terdaftar. Silakan masuk atau reset password." }, 409);
  const salt = randomHex(16), passwordHash = await passwordDigest(password, salt);
  const result = await issueCode(email, "register", {
    fullName, email, salt, passwordHash, iterations: ITERATIONS, guestId:guest.id, lockHash:guest.lockHash,
    redeemCode: String(b.redeemCode || "").slice(0, 64)
  }, env);
  if (!result.ok) return reply({ ok: false, error: result.error }, result.status);
  return reply({ ok: true, message: "Kode verifikasi 6 digit telah dikirim ke email kamu." });
}
async function verifyRegister(request, env) {
  const b = await bodyOf(request), email = emailOf(b?.email), code = String(b?.code || "").trim(), deviceHash = await effectiveDeviceHash(request,b?.deviceHash,env);
  if (!validEmail(email) || !/^\d{6}$/.test(code) || !validDeviceHash(deviceHash)) return reply({ ok: false, error: "Email, kode, atau identitas perangkat tidak valid." }, 400);
  if (await isDeviceBanned(deviceHash, env)) return reply({ok:false,code:"DEVICE_BANNED",error:"Pendaftaran ditolak. Perangkat ini terkait dengan akun yang diblokir permanen."},403);
  const guest=await guestForRegistration(request,env);
  if(!guest)return reply({ok:false,code:"GUEST_SESSION_REQUIRED",error:"Sesi perangkat berubah. Ulangi pendaftaran dari browser asal."},401);
  const primary=await primaryDeviceOwner(deviceHash,env),trusted=await trustedDeviceOwner(deviceHash,env);
  if((primary&&primary.user_id!==guest.id)||(trusted&&trusted.user_id!==guest.id))return primaryAccountNotice();
  if (limited(request, "register-verify", 12, 600000)) return reply({ ok: false, error: "Terlalu banyak percobaan kode." }, 429);
  const checked = await verifyCode(email, "register", code, env);
  if (checked.error) return reply({ ok: false, error: checked.error }, 400);
  let data;
  try { data = JSON.parse(checked.row.payload_json || "{}"); } catch { data = null; }
  if (!data || data.email !== email || !data.passwordHash || data.guestId!==guest.id || data.lockHash!==guest.lockHash)
    return reply({ok:false,code:"GUEST_SESSION_MISMATCH",error:"Kode dan ID perangkat tidak cocok. Ulangi pendaftaran."},403);
  const id=guest.id,now=Date.now();
  if(!(await claimPrimaryDevice(id,deviceHash,env)))return primaryAccountNotice();
  let changed;
  try{
    changed=await env.AUTH_DB.prepare(
      "UPDATE auth_users SET email=?1,full_name=?2,password_salt=?3,password_hash=?4,password_iterations=?5,role='member',redeem_code=?6,updated_at=?7 WHERE id=?8 AND role='guest'"
    ).bind(email,data.fullName,data.salt,data.passwordHash,Number(data.iterations)||ITERATIONS,
      data.redeemCode||"",now,id).run();
  }catch{
    return reply({ok:false,code:"EMAIL_EXISTS",error:"Email sudah terdaftar. Silakan masuk."},409);
  }
  if(Number(changed?.meta?.changes||0)!==1)
    return reply({ok:false,code:"ACCOUNT_ALREADY_ACTIVATED",error:"ID sudah aktif. Silakan masuk menggunakan ID/email dan password."},409);
  await env.AUTH_DB.prepare("DELETE FROM auth_verifications WHERE email=?1 AND purpose=?2").bind(email,"register").run();
  await rememberTrustedDevice(id,deviceHash,env);
  await env.AUTH_DB.prepare("DELETE FROM auth_sessions WHERE user_id=?1").bind(id).run();
  const user=await env.AUTH_DB.prepare("SELECT id,email,full_name,role,created_at FROM auth_users WHERE id=?1").bind(id).first();
  return createSession(user,env,{message:"Email terverifikasi. ID ARYANZZ tetap sama dan akun berhasil diaktifkan."},request);
}

/* Phone signup is an explicit opt-in from the same guest/device-lock as email signup.
 * Twilio Verify handles code creation/delivery/checking; only an approved
 * verification may claim a phone and promote the existing guest ID. */
const phoneRowKey=phone=>"phone:"+phone;
const PHONE_REGISTER_PURPOSE="register_phone";
async function startPhoneRegister(request,env){
  const b=await bodyOf(request),phone=normalizeIdPhone(b?.phone),fullName=String(b?.fullName||"").trim().replace(/\s+/g," ").slice(0,80);
  const password=String(b?.password||"");
  if(!smsOtpConfigured(env))return reply({ok:false,code:"PHONE_OTP_NOT_CONFIGURED",error:"OTP SMS belum aktif. Pemilik perlu menghubungkan Twilio Verify."},503);
  if(!phone||fullName.length<2||fullName.length>80)return reply({ok:false,code:"INVALID_PHONE",error:"Isi nama dan nomor HP Indonesia yang benar (08... atau +628...)."},400);
  if(!validPassword(password)||password!==String(b?.passwordConfirm||""))return reply({ok:false,code:"INVALID_PASSWORD",error:"Password minimal 12 karakter (besar, kecil, angka dan simbol), serta konfirmasi harus sama."},400);
  const origin=request.headers.get("origin");
  if(origin&&origin!==new URL(request.url).origin)return reply({ok:false,code:"BAD_ORIGIN",error:"Asal permintaan tidak diizinkan."},403);
  if(limited(request,"phone-register-start",5,600000))return reply({ok:false,code:"PHONE_RATE_LIMIT",error:"Terlalu banyak permintaan OTP. Coba lagi nanti."},429);
  const deviceHash=await effectiveDeviceHash(request,b?.deviceHash,env);
  if(!validDeviceHash(deviceHash)||await isDeviceBanned(deviceHash,env))return reply({ok:false,code:"DEVICE_INVALID",error:"Perangkat tidak dapat diverifikasi."},403);
  const guest=await guestForRegistration(request,env);
  if(!guest)return reply({ok:false,code:"GUEST_SESSION_REQUIRED",error:"Sesi ID pengunjung tidak cocok. Muat ulang halaman lalu coba daftar."},401);
  const primary=await primaryDeviceOwner(deviceHash,env),trusted=await trustedDeviceOwner(deviceHash,env);
  if((primary&&primary.user_id!==guest.id)||(trusted&&trusted.user_id!==guest.id))return primaryAccountNotice();
  await ensureVerifiedPhonesTable(env.AUTH_DB);
  const inUse=await env.AUTH_DB.prepare("SELECT user_id FROM auth_verified_phones WHERE phone_e164=?1 LIMIT 1").bind(phone).first();
  if(inUse)return reply({ok:false,code:"PHONE_ALREADY_USED",error:"Nomor ini sudah dipakai akun ARYANZZ. Gunakan menu Masuk."},409);
  const now=Date.now(),key=phoneRowKey(phone);
  const prior=await env.AUTH_DB.prepare("SELECT last_sent_at FROM auth_verifications WHERE email=?1 AND purpose=?2").bind(key,PHONE_REGISTER_PURPOSE).first();
  if(prior&&now-Number(prior.last_sent_at||0)<60000)return reply({ok:false,code:"PHONE_COOLDOWN",retryAfterSeconds:Math.ceil((60000-(now-Number(prior.last_sent_at||0)))/1000),error:"Tunggu 60 detik sebelum mengirim ulang kode SMS."},429);
  const salt=randomHex(16),passwordHash=await passwordDigest(password,salt);
  const payload={phone,fullName,salt,passwordHash,iterations:ITERATIONS,guestId:guest.id,lockHash:guest.lockHash};
  const marker=await digest(String(env.AUTH_SESSION_SECRET)+"|"+key+"|"+guest.lockHash+"|"+now);
  await env.AUTH_DB.prepare("INSERT INTO auth_verifications (email,purpose,code_hash,payload_json,created_at,expires_at,attempts,last_sent_at) VALUES (?1,?2,?3,?4,?5,?6,0,?5) ON CONFLICT(email,purpose) DO UPDATE SET code_hash=excluded.code_hash,payload_json=excluded.payload_json,created_at=excluded.created_at,expires_at=excluded.expires_at,attempts=0,last_sent_at=excluded.last_sent_at")
    .bind(key,PHONE_REGISTER_PURPOSE,marker,JSON.stringify(payload),now,now+OTP_TTL).run();
  try{await sendPhoneOtp(phone,env)}
  catch(error){
    // Delete only our pending row; never remove a later successfully-sent attempt.
    await env.AUTH_DB.prepare("DELETE FROM auth_verifications WHERE email=?1 AND purpose=?2 AND code_hash=?3").bind(key,PHONE_REGISTER_PURPOSE,marker).run();
    const code=String(error?.message||"")==="SMS_PROVIDER_RATE_LIMITED"?"PHONE_PROVIDER_LIMIT":"PHONE_DELIVERY_FAILED";
    return reply({ok:false,code,error:"SMS belum berhasil dikirim oleh provider. Periksa nomor, jaringan, dan layanan OTP."},code==="PHONE_PROVIDER_LIMIT"?429:502);
  }
  return reply({ok:true,message:"Kode OTP dikirim lewat SMS ke nomor HP kamu. Kode berlaku maksimal 10 menit.",retryAfterSeconds:60});
}
async function verifyPhoneRegister(request,env){
  const b=await bodyOf(request),phone=normalizeIdPhone(b?.phone),code=String(b?.code||"").trim();
  const origin=request.headers.get("origin");
  if(origin&&origin!==new URL(request.url).origin)return reply({ok:false,code:"BAD_ORIGIN",error:"Asal permintaan tidak diizinkan."},403);
  if(!smsOtpConfigured(env))return reply({ok:false,code:"PHONE_OTP_NOT_CONFIGURED",error:"OTP SMS belum aktif."},503);
  if(!phone||!/^\d{6}$/.test(code))return reply({ok:false,code:"INVALID_PHONE_CODE",error:"Masukkan nomor HP dan kode OTP 6 digit yang benar."},400);
  if(limited(request,"phone-register-check",12,600000))return reply({ok:false,code:"PHONE_RATE_LIMIT",error:"Terlalu banyak percobaan kode."},429);
  const deviceHash=await effectiveDeviceHash(request,b?.deviceHash,env);
  if(!validDeviceHash(deviceHash)||await isDeviceBanned(deviceHash,env))return reply({ok:false,code:"DEVICE_INVALID",error:"Perangkat tidak dapat diverifikasi."},403);
  const guest=await guestForRegistration(request,env);
  if(!guest)return reply({ok:false,code:"GUEST_SESSION_REQUIRED",error:"Sesi ID pengunjung tidak cocok. Mulai pendaftaran lagi."},401);
  const primary=await primaryDeviceOwner(deviceHash,env),trusted=await trustedDeviceOwner(deviceHash,env);
  if((primary&&primary.user_id!==guest.id)||(trusted&&trusted.user_id!==guest.id))return primaryAccountNotice();
  await ensureVerifiedPhonesTable(env.AUTH_DB);
  const key=phoneRowKey(phone);
  const row=await env.AUTH_DB.prepare("SELECT * FROM auth_verifications WHERE email=?1 AND purpose=?2").bind(key,PHONE_REGISTER_PURPOSE).first();
  if(!row||Number(row.expires_at)<=Date.now()||Number(row.attempts)>=5)
    return reply({ok:false,code:"PHONE_OTP_EXPIRED",error:"Kode kedaluwarsa atau batas percobaan tercapai. Minta SMS baru."},400);
  let data;
  try{data=JSON.parse(row.payload_json||"{}")}catch{return reply({ok:false,code:"PHONE_OTP_INVALID",error:"Sesi OTP tidak valid. Ulangi pendaftaran."},400)}
  if(data.phone!==phone||data.guestId!==guest.id||data.lockHash!==guest.lockHash||!data.passwordHash||!data.salt)
    return reply({ok:false,code:"GUEST_SESSION_MISMATCH",error:"OTP dan perangkat tidak cocok."},403);
  let approved=false;
  try{approved=await checkPhoneOtp(phone,code,env)}
  catch(error){
    const providerLimit=String(error?.message||"")==="SMS_PROVIDER_RATE_LIMITED";
    return reply({ok:false,code:providerLimit?"PHONE_PROVIDER_LIMIT":"PHONE_PROVIDER_UNAVAILABLE",error:"Pemeriksaan SMS sedang bermasalah. Ulangi nanti."},providerLimit?429:503);
  }
  if(!approved){
    await env.AUTH_DB.prepare("UPDATE auth_verifications SET attempts=attempts+1 WHERE email=?1 AND purpose=?2").bind(key,PHONE_REGISTER_PURPOSE).run();
    return reply({ok:false,code:"PHONE_OTP_INCORRECT",error:"Kode SMS salah, sudah digunakan, atau tidak berlaku."},400);
  }
  const existing=await env.AUTH_DB.prepare("SELECT user_id FROM auth_verified_phones WHERE phone_e164=?1 LIMIT 1").bind(phone).first();
  if(existing)return reply({ok:false,code:"PHONE_ALREADY_USED",error:"Nomor HP sudah terkait akun lain."},409);
  const now=Date.now(),id=guest.id;
  try{await env.AUTH_DB.prepare("INSERT INTO auth_verified_phones (user_id,phone_e164,verified_at) VALUES (?1,?2,?3)").bind(id,phone,now).run()}
  catch{return reply({ok:false,code:"PHONE_ALREADY_USED",error:"Nomor HP sudah terkait akun lain."},409)}
  if(!(await claimPrimaryDevice(id,deviceHash,env))){
    await env.AUTH_DB.prepare("DELETE FROM auth_verified_phones WHERE user_id=?1 AND phone_e164=?2").bind(id,phone).run();
    return primaryAccountNotice();
  }
  try{
    await env.AUTH_DB.prepare("UPDATE auth_users SET full_name=?1,password_salt=?2,password_hash=?3,password_iterations=?4,role='member',updated_at=?5 WHERE id=?6 AND role='guest'")
     .bind(data.fullName,data.salt,data.passwordHash,Number(data.iterations)||ITERATIONS,now,id).run();
    const promoted=await env.AUTH_DB.prepare("SELECT id,role FROM auth_users WHERE id=?1 LIMIT 1").bind(id).first();
    if(promoted?.role!=="member")throw new Error("PHONE_PROMOTION_FAILED");
  }catch{
    await env.AUTH_DB.prepare("DELETE FROM auth_verified_phones WHERE user_id=?1 AND phone_e164=?2").bind(id,phone).run();
    return reply({ok:false,code:"PHONE_PROMOTION_FAILED",error:"Verifikasi berhasil, tetapi aktivasi ID belum selesai. Coba lagi."},503);
  }
  await env.AUTH_DB.prepare("DELETE FROM auth_verifications WHERE email=?1 AND purpose=?2").bind(key,PHONE_REGISTER_PURPOSE).run();
  await rememberTrustedDevice(id,deviceHash,env);
  await env.AUTH_DB.prepare("DELETE FROM auth_sessions WHERE user_id=?1").bind(id).run();
  const user=await env.AUTH_DB.prepare("SELECT id,email,full_name,role,created_at FROM auth_users WHERE id=?1").bind(id).first();
  return createSession(user,env,{message:"Nomor HP berhasil diverifikasi. ID ARYANZZ tetap sama dan sekarang bisa dipakai masuk."},request);
}

// Turnstile requires a private Secret and a public Site Key; never accept
// the browser's CAPTCHA-success flag without verifying the one-use token.
// Unconfigured installations keep existing login working until the merchant
// has provisioned the private secret.  No secret is exposed in /auth/config.
function loginTurnstileSettings(env){
 const siteKey=String(env.AUTH_TURNSTILE_SITE_KEY||env.TURNSTILE_SITE_KEY||env.CF_TURNSTILE_SITE_KEY||"").trim();
 const secret=String(env.TURNSTILE_SECRET_KEY||env.CF_TURNSTILE_SECRET_KEY||"").trim();
 const optOut=String(env.AUTH_LOGIN_CAPTCHA_ENABLED||"true").trim().toLowerCase()==="false";
 return {required:!optOut&&!!siteKey&&!!secret,siteKey,secret,
  needsSetup:!optOut&&!!siteKey&&!secret};
}
async function validateLoginTurnstile(request,env,token){
 const settings=loginTurnstileSettings(env);
 if(!settings.required)return null;
 const value=String(token||"").trim();
 if(!value||value.length>2048)
  return reply({ok:false,code:"LOGIN_CAPTCHA_REQUIRED",error:"Selesaikan verifikasi keamanan Cloudflare sebelum masuk."},403);
 const body=new URLSearchParams({secret:settings.secret,response:value});
 const remoteIp=String(request.headers.get("cf-connecting-ip")||"").trim();
 if(remoteIp&&remoteIp.length<=64)body.set("remoteip",remoteIp);
 let result;
 try{
  const response=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{
   method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},
   body,signal:AbortSignal.timeout(8000),cache:"no-store"});
  if(!response.ok)throw Error("Cloudflare Siteverify unavailable");
  result=await response.json();
 }catch{
  return reply({ok:false,code:"LOGIN_CAPTCHA_UNAVAILABLE",
   error:"Verifikasi CAPTCHA sedang tidak tersedia. Periksa koneksi lalu ulangi verifikasi."},503);
 }
 // Protect against a real token issued on a different allowed site or action.
 const hostname=String(result?.hostname||"").toLowerCase();
 const requestedHost=new URL(request.url).hostname.toLowerCase();
 if(result?.success!==true||hostname!==requestedHost||result?.action!=="aryanzz_login")
  return reply({ok:false,code:"LOGIN_CAPTCHA_INVALID",
   error:"Verifikasi CAPTCHA gagal atau sudah kedaluwarsa. Coba ulangi tantangannya."},403);
 return null;
}
async function login(request, env) {
  const b = await bodyOf(request), identifier = String(b?.identifier || "").trim().slice(0, 254), password = String(b?.password || "");
  let deviceHash=await effectiveDeviceHash(request,b?.deviceHash,env),accountRequest=request,newDeviceCookie="";
  const linking=b?.linkSocial===true;
  if ((!identifier&&!linking) || !password || password.length > 128) return reply({ ok: false, error: linking?"Masukkan password akun ARYANZZ lama.":"Masukkan nama pengguna atau email dan password." }, 400);
  if (!validDeviceHash(deviceHash)) return reply({ok:false,error:"Identitas browser tidak valid. Muat ulang halaman dan coba lagi."},400);
  if (await isDeviceBanned(deviceHash, env)) return reply({ok:false,code:"DEVICE_BANNED",error:"Akses ditolak. Perangkat ini terkait dengan akun yang diblokir permanen."},403);
  if (limited(request, "login", 6, 600000)) return reply({ ok: false, error: "Terlalu banyak percobaan masuk. Tunggu beberapa menit." }, 429);
  const turnstileError=await validateLoginTurnstile(request,env,b?.turnstileToken);
  if(turnstileError)return turnstileError;
  const phone=normalizeIdPhone(identifier);
  let user;
  if(linking){
    const token=pendingSocialToken(request);
    if(!token||!deviceLockTokenFrom(request))return reply({ok:false,code:"SOCIAL_LINK_EXPIRED",error:"Konfirmasi akun sosial kedaluwarsa. Mulai lagi dari tombol masuk sosial."},409);
    await socialSchema(env.AUTH_DB);
    user=await env.AUTH_DB.prepare("SELECT u.id,u.email,u.full_name,u.password_salt,u.password_hash,u.password_iterations,u.role,u.created_at FROM auth_social_pending_links p JOIN auth_users u ON u.id=p.user_id WHERE p.link_hash=?1 AND p.device_hash=?2 AND p.expires_at>?3 AND u.role='member' LIMIT 1").bind(await digest(token),deviceHash,Date.now()).first();
    if(!user)return reply({ok:false,code:"SOCIAL_LINK_EXPIRED",error:"Konfirmasi akun sosial kedaluwarsa. Mulai lagi dari tombol masuk sosial."},409);
  }else if(phone){
    await ensureVerifiedPhonesTable(env.AUTH_DB);
    user=await env.AUTH_DB.prepare("SELECT u.id,u.email,u.full_name,u.password_salt,u.password_hash,u.password_iterations,u.role,u.created_at FROM auth_verified_phones p JOIN auth_users u ON u.id=p.user_id WHERE p.phone_e164=?1 LIMIT 1").bind(phone).first();
  }else{
    user=await lookupLoginName(env.AUTH_DB,identifier)||await env.AUTH_DB.prepare("SELECT id,email,full_name,password_salt,password_hash,password_iterations,role,created_at FROM auth_users WHERE email=?1 COLLATE NOCASE OR id=?2 COLLATE NOCASE LIMIT 1").bind(identifier,identifier).first();
  }
  if (!user) return reply({ ok: false, code: "ACCOUNT_NOT_FOUND", error: "Akun belum ditemukan. Periksa identitas login." }, 404);
  if(user.role==="guest")return reply({ok:false,code:"GUEST_NEEDS_PASSWORD",error:"ID ini masih akun pengunjung tanpa password. Buka Daftar akun untuk mengaktifkannya terlebih dahulu."},409);
  if (await userBan(user.id, env)) return reply({ok:false,code:"ACCOUNT_BANNED",error:"Akun ini diblokir permanen karena pelanggaran aturan ARYANZZ."},403);
  const iterations = Number(user.password_iterations) || ITERATIONS;
  // Some older browser-imported accounts used PBKDF2 with 250k iterations,
  // which Cloudflare's native engine cannot verify. Do not silently use a
  // different iteration count and misreport "wrong password".
  if(!Number.isInteger(iterations)||iterations>WORKER_PBKDF2_MAX_ITERATIONS||iterations<100000)
    return reply({ok:false,code:"LEGACY_PASSWORD_RESET_REQUIRED",
      error:"Password akun lama memakai format yang tidak didukung oleh Cloudflare. Pulihkan password dari perangkat asal melalui Lupa password, lalu masuk kembali."},409);
  if (!equal(await passwordDigest(password, user.password_salt, iterations), String(user.password_hash || ""))) {
    return reply({ ok: false, code: "INVALID_CREDENTIALS", error: "Identitas login atau password tidak cocok." }, 401);
  }
  if(!(await accountAgeEligibility(request,env,user)).ok)return accountAgeDenied();
  if(!(await switchAllowance(request,env,user.id)))return switchLimitNotice();
  const primary = await primaryDeviceOwner(deviceHash, env);
  const previouslyTrusted = await trustedDeviceOwner(deviceHash, env);
  if ((primary && primary.user_id !== user.id) || (previouslyTrusted && previouslyTrusted.user_id !== user.id)){
    if(linking)return primaryAccountNotice();
    const switched=await switchVerifiedAccountSlot(request,env,user.id);
    if(switched.response)return switched.response;
    accountRequest=switched.request;deviceHash=switched.deviceHash;newDeviceCookie=switched.lockCookie;
  }
  if (!(await claimPrimaryDevice(user.id, deviceHash, env))) return primaryAccountNotice();
  if(!(await bindVerifiedLoginDevice(user.id,accountRequest,env)))return primaryAccountNotice();
  await rememberTrustedDevice(user.id, deviceHash, env);
  const lastModeration=await env.AUTH_DB.prepare("SELECT action,created_at FROM auth_moderation_events WHERE user_id=?1 ORDER BY created_at DESC LIMIT 1").bind(user.id).first();
  const restored=lastModeration?.action==="unban"&&Date.now()-Number(lastModeration.created_at||0)<30*24*60*60*1000;
  if(b?.linkSocial===true){
    const linked=await finishPendingSocialLink(request,env,user,deviceHash);
    if(!linked.ok)return reply({ok:false,code:linked.code,error:linked.error},409);
    const session=await createSession(user,env,{linkedSocial:true,message:"Akun sosial berhasil terhubung. Akun dan Paket tetap sama."},request);
    session.headers.append("set-cookie",pendingSocialCookie("",0));
    return session;
  }
  const session=await createSession(user, env, restored?{restored:true,message:"Akunmu dipulihkan. Selamat datang kembali di ARYANZZ."}:{}, accountRequest);
  if(newDeviceCookie)session.headers.append("set-cookie",newDeviceCookie);
  if(pendingSocialToken(request))session.headers.append("set-cookie",pendingSocialCookie("",0));
  return session;
}
async function startLegacy(request, env) {
  const b = await bodyOf(request), old = b?.legacy || {};
  const email = emailOf(old.email), fullName = String(old.fullName || "").trim().slice(0, 80);
  const id = String(old.id || "").trim().toUpperCase(), salt = String(old.salt || "").toLowerCase();
  const passwordHash = String(old.passwordHash || "").toLowerCase(), iterations = Number(old.iterations) || ITERATIONS;
  if (!validEmail(email) || fullName.length < 2 || !/^ARY-[A-Z0-9]{10}$/.test(id) ||
      !/^[a-f0-9]{32,128}$/.test(salt) || !/^[a-f0-9]{64}$/.test(passwordHash) ||
      !Number.isInteger(iterations) || iterations < 100000 || iterations > 1000000) return reply({ ok: false, error: "Data akun lokal lama tidak valid." }, 400);
  if(iterations>WORKER_PBKDF2_MAX_ITERATIONS)
    return reply({ok:false,code:"LEGACY_KDF_UNSUPPORTED",
      error:"Akun lokal memakai format password lama. Migrasi otomatis tidak aman di Cloudflare; hubungi dukungan untuk migrasi berverifikasi tanpa mengirim password."},409);
  if (limited(request, "legacy", 4, 600000)) return reply({ ok: false, error: "Terlalu banyak percobaan migrasi akun." }, 429);
  const exists = await env.AUTH_DB.prepare("SELECT id FROM auth_users WHERE email=?1 COLLATE NOCASE OR id=?2 COLLATE NOCASE LIMIT 1").bind(email, id).first();
  if (exists) return reply({ ok: false, code: "ACCOUNT_EXISTS", error: "Akun sudah ada di sistem online. Silakan masuk." }, 409);
  const result = await issueCode(email, "legacy", { email, fullName, id, salt, passwordHash, iterations, redeemCode: String(old.redeemCode || "").slice(0, 64) }, env);
  if (!result.ok) return reply({ ok: false, error: result.error }, result.status);
  return reply({ ok: true, message: "Kode verifikasi pemindahan akun dikirim ke email kamu." });
}
async function verifyLegacy(request, env) {
  const b = await bodyOf(request), email = emailOf(b?.email), code = String(b?.code || "").trim();
  let deviceHash = await effectiveDeviceHash(request,b?.deviceHash,env),accountRequest=request,newDeviceCookie="";
  if (!validDeviceHash(deviceHash)) return reply({ ok: false, error: "Identitas perangkat tidak valid." }, 400);
  if (await isDeviceBanned(deviceHash, env)) return reply({ok:false,code:"DEVICE_BANNED",error:"Pemindahan akun ditolak. Perangkat ini terkait dengan akun yang diblokir permanen."},403);
  if (!validEmail(email) || !/^\d{6}$/.test(code)) return reply({ ok: false, error: "Email atau kode tidak valid." }, 400);
  const checked = await verifyCode(email, "legacy", code, env);
  if (checked.error) return reply({ ok: false, error: checked.error }, 400);
  let data;
  try { data = JSON.parse(checked.row.payload_json || "{}"); } catch { data = null; }
  if (!data || data.email !== email) return reply({ ok: false, error: "Data akun lama tidak dapat dipulihkan." }, 400);
  if(!(await switchAllowance(request,env)))return switchLimitNotice();
  const lock=deviceLockTokenFrom(request);
  if(lock){
    const owner=await env.AUTH_DB.prepare("SELECT u.role FROM auth_device_lock_accounts d JOIN auth_users u ON u.id=d.user_id WHERE d.lock_hash=?1").bind(await digest(lock.toLowerCase())).first();
    if(owner?.role==="member"){
      const switched=await switchVerifiedAccountSlot(request,env);
      if(switched.response)return switched.response;
      accountRequest=switched.request;deviceHash=switched.deviceHash;newDeviceCookie=switched.lockCookie;
    }
  }
  const duplicate = await env.AUTH_DB.prepare("SELECT id FROM auth_users WHERE id=?1 COLLATE NOCASE").bind(data.id).first();
  const id = duplicate ? accountId() : data.id;
  const now = Date.now();
  try {
    const db=env.AUTH_DB,lockToken=deviceLockTokenFrom(accountRequest);
    if(lockToken){
      const lockHash=await digest(lockToken.toLowerCase());
      const results=await db.batch([
        db.prepare("INSERT INTO auth_users (id,email,full_name,password_salt,password_hash,password_iterations,role,redeem_code,created_at,updated_at) SELECT ?1,?2,?3,?4,?5,?6,'member',?7,?8,?8 WHERE NOT EXISTS(SELECT 1 FROM auth_device_lock_accounts d JOIN auth_users u ON u.id=d.user_id WHERE d.lock_hash=?9 AND u.role<>'guest')").bind(id,email,data.fullName,data.salt,data.passwordHash,data.iterations,data.redeemCode||"",now,lockHash),
        db.prepare("UPDATE auth_device_lock_accounts SET user_id=?1,last_seen_at=?2 WHERE lock_hash=?3 AND EXISTS(SELECT 1 FROM auth_users WHERE id=?1) AND EXISTS(SELECT 1 FROM auth_users WHERE id=auth_device_lock_accounts.user_id AND role='guest')").bind(id,now,lockHash),
        db.prepare("INSERT OR IGNORE INTO auth_device_lock_accounts(lock_hash,user_id,created_at,last_seen_at) SELECT ?1,id,?2,?2 FROM auth_users WHERE id=?3").bind(lockHash,now,id)
      ]);
      if(Number(results[0]?.meta?.changes||0)!==1)return primaryAccountNotice();
    }else{
      await db.prepare("INSERT INTO auth_users (id,email,full_name,password_salt,password_hash,password_iterations,role,redeem_code,created_at,updated_at) VALUES (?1,?2,?3,?4,?5,?6,'member',?7,?8,?8)").bind(id,email,data.fullName,data.salt,data.passwordHash,data.iterations,data.redeemCode||"",now).run();
    }
  } catch(error) { if(isSwitchLimit(error))return switchLimitNotice();return reply({ ok: false, error: "Akun lama tidak dapat dipindahkan karena email sudah terdaftar." }, 409); }
  await env.AUTH_DB.prepare("DELETE FROM auth_verifications WHERE email=?1 AND purpose=?2").bind(email, "legacy").run();
  const user = await env.AUTH_DB.prepare("SELECT id,email,full_name,role,created_at FROM auth_users WHERE id=?1").bind(id).first();
  if(!(await bindVerifiedLoginDevice(id,accountRequest,env)))return primaryAccountNotice();
  await rememberTrustedDevice(id, deviceHash, env);
  const session=await createSession(user, env, {}, accountRequest);
  if(newDeviceCookie&&session.ok)session.headers.append("set-cookie",newDeviceCookie);
  return session;
}
async function sendResetLink(email, resetUrl, env) {
  const html = '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px;background:#0b1222;color:#edf4ff;border-radius:16px"><b style="color:#7fdcf1;letter-spacing:2px">ARYANZZ · V1</b><h2>Atur ulang password</h2><p style="color:#b9c8df;line-height:1.6">Buka tautan aman berikut untuk memverifikasi email dan membuat password baru.</p><p style="margin:26px 0"><a href="' + resetUrl + '" style="display:inline-block;padding:13px 20px;border-radius:10px;background:#398cff;color:#fff;text-decoration:none;font-weight:800">Verifikasi email & reset password</a></p><p style="color:#9eafc8;font-size:12px;line-height:1.6">Tautan hanya dapat digunakan sekali dan berlaku 15 menit. Abaikan email ini jika kamu tidak meminta reset password.</p></div>';
  await sendAuthEmail(env,{to:email,subject:"Tautan reset password ARYANZZ",text:"Buka tautan aman berikut untuk mengatur ulang password ARYANZZ (berlaku 15 menit): "+resetUrl,html});
}
async function resetLinkRow(token, env) {
  const hash = await digest(String(env.AUTH_SESSION_SECRET) + "|reset-link|" + token);
  return env.AUTH_DB.prepare("SELECT email,expires_at FROM auth_verifications WHERE purpose='reset_link' AND code_hash=?1 LIMIT 1").bind(hash).first();
}
/* Password recovery for email-less ID accounts is limited to the original
 * browser's HttpOnly server-issued device lock. Never accept a client-supplied
 * device ID as proof, and never enable ID reset for verified email accounts.
 */
async function startIdDeviceReset(request,env){
  const origin=request.headers.get("origin");
  if(origin&&origin!==new URL(request.url).origin)return reply({ok:false,code:"BAD_ORIGIN",error:"Permintaan dari situs lain ditolak."},403);
  if(limited(request,"id-device-reset-start",5,600000))
    return reply({ok:false,code:"RESET_RATE_LIMITED",error:"Terlalu banyak permintaan reset. Coba kembali nanti."},429);
  const b=await bodyOf(request),id=await resetAccountId(env.AUTH_DB,b?.identifier||b?.id);
  if(!/^ARY-[A-Z0-9]{10}$/.test(id))return reply({ok:false,code:"INVALID_ID",error:"ID ARYANZZ tidak valid."},400);
  const lockToken=deviceLockTokenFrom(request);
  if(!lockToken)return reply({ok:false,code:"ORIGINAL_DEVICE_REQUIRED",error:"Perangkat asal tidak dapat diverifikasi. Gunakan browser tempat ID ini dibuat."},403);
  const lockHash=await digest(lockToken.toLowerCase());
  const user=await env.AUTH_DB.prepare(
    "SELECT u.id,u.email,u.role FROM auth_device_lock_accounts d JOIN auth_users u ON u.id=d.user_id WHERE d.lock_hash=?1 AND u.id=?2 LIMIT 1"
  ).bind(lockHash,id).first();
  if(!user||user.role==="guest"||socialOnlyAlias(user.email)||!String(user.email||"").endsWith("@guest.aryanzz.invalid"))
    return reply({ok:false,code:"ORIGINAL_DEVICE_REQUIRED",error:"ID tidak cocok dengan akun tanpa email pada perangkat asal. Jika memiliki email terdaftar, gunakan reset melalui email."},403);
  if(await userBan(user.id,env))
    return reply({ok:false,code:"ACCOUNT_BANNED",error:"Akun diblokir. Hubungi dukungan untuk peninjauan."},403);
  // The lock cookie remains on the original browser after logout.
  const email=user.email,token=randomHex(32),now=Date.now();
  const tokenHash=await digest(String(env.AUTH_SESSION_SECRET)+"|id-device-reset|"+token);
  const payload=JSON.stringify({userId:user.id,lockHash});
  await env.AUTH_DB.prepare("INSERT INTO auth_verifications (email,purpose,code_hash,payload_json,created_at,expires_at,attempts,last_sent_at) VALUES (?1,'id_device_reset',?2,?3,?4,?5,0,?4) ON CONFLICT(email,purpose) DO UPDATE SET code_hash=excluded.code_hash,payload_json=excluded.payload_json,created_at=excluded.created_at,expires_at=excluded.expires_at,attempts=0,last_sent_at=excluded.last_sent_at")
   .bind(email,tokenHash,payload,now,now+10*60*1000).run();
  return reply({ok:true,userId:user.id,token,expiresAt:now+10*60*1000,message:"Perangkat asal terverifikasi. Buat password baru."});
}
async function verifyIdDeviceReset(request,env){
  const origin=request.headers.get("origin");
  if(origin&&origin!==new URL(request.url).origin)return reply({ok:false,code:"BAD_ORIGIN",error:"Permintaan dari situs lain ditolak."},403);
  if(limited(request,"id-device-reset-verify",6,600000))
    return reply({ok:false,code:"RESET_RATE_LIMITED",error:"Terlalu banyak percobaan. Coba lagi nanti."},429);
  const b=await bodyOf(request),id=await resetAccountId(env.AUTH_DB,b?.identifier||b?.id),token=String(b?.token||"");
  const password=String(b?.password||""),confirm=String(b?.passwordConfirm||"");
  if(!/^ARY-[A-Z0-9]{10}$/.test(id)||!/^[a-f0-9]{64}$/.test(token))
    return reply({ok:false,code:"RESET_INVALID",error:"Sesi reset tidak valid."},400);
  if(!validPassword(password))return reply({ok:false,error:"Password baru minimal 12 karakter, memakai huruf besar, huruf kecil, angka dan simbol."},400);
  if(password!==confirm)return reply({ok:false,error:"Konfirmasi password baru berbeda."},400);
  const lockToken=deviceLockTokenFrom(request);
  if(!lockToken)return reply({ok:false,code:"ORIGINAL_DEVICE_REQUIRED",error:"Cookie perangkat asal tidak tersedia."},403);
  const lockHash=await digest(lockToken.toLowerCase());
  const user=await env.AUTH_DB.prepare(
    "SELECT u.id,u.email,u.role FROM auth_device_lock_accounts d JOIN auth_users u ON u.id=d.user_id WHERE d.lock_hash=?1 AND u.id=?2 LIMIT 1"
  ).bind(lockHash,id).first();
  if(!user||user.role==="guest"||socialOnlyAlias(user.email)||!String(user.email||"").endsWith("@guest.aryanzz.invalid"))
    return reply({ok:false,code:"ORIGINAL_DEVICE_REQUIRED",error:"ID dan perangkat asal tidak cocok."},403);
  if(await userBan(user.id,env))return reply({ok:false,code:"ACCOUNT_BANNED",error:"Akun diblokir."},403);
  const row=await env.AUTH_DB.prepare("SELECT code_hash,payload_json,expires_at FROM auth_verifications WHERE email=?1 AND purpose='id_device_reset' LIMIT 1").bind(user.email).first();
  let payload;try{payload=JSON.parse(row?.payload_json||"{}");}catch{payload=null;}
  const expected=await digest(String(env.AUTH_SESSION_SECRET)+"|id-device-reset|"+token);
  if(!row||Number(row.expires_at)<=Date.now()||!equal(String(row.code_hash||""),expected)||payload?.userId!==id||payload?.lockHash!==lockHash)
    return reply({ok:false,code:"RESET_INVALID",error:"Sesi reset sudah kedaluwarsa atau perangkat berubah. Ulangi pemeriksaan."},403);
  const salt=randomHex(16),hash=await passwordDigest(password,salt),now=Date.now();
  // Claim the exact token first, including its expiry, so a duplicate or
  // replaced token cannot apply a second password or revoke a fresh session.
  const consumed=await env.AUTH_DB.prepare("DELETE FROM auth_verifications WHERE email=?1 AND purpose='id_device_reset' AND code_hash=?2 AND expires_at>?3 RETURNING email").bind(user.email,expected,now).first();
  if(!consumed)return reply({ok:false,code:"RESET_INVALID",error:"Sesi reset sudah digunakan atau kedaluwarsa. Ulangi pemeriksaan."},403);
  await env.AUTH_DB.prepare("UPDATE auth_users SET password_salt=?1,password_hash=?2,password_iterations=?3,updated_at=?4 WHERE id=?5")
   .bind(salt,hash,ITERATIONS,now,id).run();
  await env.AUTH_DB.prepare("DELETE FROM auth_sessions WHERE user_id=?1").bind(id).run();
  return reply({ok:true,message:"Reset password ID berhasil. Masuk menggunakan ID ARYANZZ dan password baru."});
}
async function startDeviceReset(request, env) {
  const b = await bodyOf(request), email = emailOf(b?.email), deviceHash = await effectiveDeviceHash(request,b?.deviceHash,env);
  if(socialOnlyAlias(email))return reply({ok:false,code:"SOCIAL_ONLY_ACCOUNT",error:"Gunakan metode masuk sosial untuk akun ini."},403);
  if (!validEmail(email) || !validDeviceHash(deviceHash)) return reply({ ok: false, error: "Email atau identitas perangkat tidak valid." }, 400);
  if (limited(request, "device-reset-start", 4, 600000)) return reply({ ok: false, error: "Terlalu banyak pemeriksaan. Tunggu beberapa menit." }, 429);
  const user = await env.AUTH_DB.prepare("SELECT id FROM auth_users WHERE email=?1 COLLATE NOCASE LIMIT 1").bind(email).first();
  if (!user) return reply({ ok: false, code: "DEVICE_NOT_RECOGNIZED", error: "Email atau perangkat tidak cocok dengan akun yang terdaftar." }, 404);
  const deviceKeyHash = await digest(String(env.AUTH_SESSION_SECRET) + "|trusted-device|" + deviceHash.toLowerCase());
  const trusted = await env.AUTH_DB.prepare("SELECT user_id FROM auth_trusted_devices WHERE user_id=?1 AND device_hash=?2 LIMIT 1").bind(user.id, deviceKeyHash).first();
  if (!trusted) return reply({ ok: false, code: "DEVICE_NOT_RECOGNIZED", error: "Email atau perangkat tidak cocok dengan perangkat yang pernah digunakan untuk akun ini." }, 403);
  const token = randomHex(32), now = Date.now();
  const tokenHash = await digest(String(env.AUTH_SESSION_SECRET) + "|device-reset|" + token);
  const payload = JSON.stringify({ userId: user.id, deviceKeyHash });
  await env.AUTH_DB.prepare("DELETE FROM auth_verifications WHERE email=?1 AND purpose='device_reset'").bind(email).run();
  await env.AUTH_DB.prepare("INSERT INTO auth_verifications (email,purpose,code_hash,payload_json,created_at,expires_at,attempts,last_sent_at) VALUES (?1,'device_reset',?2,?3,?4,?5,0,?4)")
    .bind(email, tokenHash, payload, now, now + 15 * 60 * 1000).run();
  return reply({ ok: true, verified: true, token, userId: user.id, expiresAt: now + 15 * 60 * 1000 });
}
async function verifyDeviceReset(request, env) {
  const b = await bodyOf(request), email = emailOf(b?.email), token = String(b?.token || "");
  if(socialOnlyAlias(email))return reply({ok:false,code:"SOCIAL_ONLY_ACCOUNT",error:"Gunakan metode masuk sosial untuk akun ini."},403);
  const password = String(b?.password || ""), confirm = String(b?.passwordConfirm || "");
  if (!validEmail(email) || !/^[a-f0-9]{64}$/i.test(token)) return reply({ ok: false, error: "Sesi verifikasi tidak valid. Ulangi pemeriksaan perangkat." }, 400);
  if (!validPassword(password)) return reply({ ok: false, error: "Password baru minimal 12 karakter, memakai huruf besar, huruf kecil, angka, dan simbol." }, 400);
  if (password !== confirm) return reply({ ok: false, error: "Ulangi password baru belum sama." }, 400);
  if (limited(request, "device-reset-verify", 8, 600000)) return reply({ ok: false, error: "Terlalu banyak percobaan reset password." }, 429);
  const row = await env.AUTH_DB.prepare("SELECT * FROM auth_verifications WHERE email=?1 AND purpose='device_reset' LIMIT 1").bind(email).first();
  const expected = await digest(String(env.AUTH_SESSION_SECRET) + "|device-reset|" + token);
  if (!row || Number(row.expires_at) <= Date.now() || !equal(String(row.code_hash || ""), expected)) return reply({ ok: false, error: "Verifikasi perangkat sudah kedaluwarsa. Ulangi pemeriksaan." }, 400);
  let payload;
  try { payload = JSON.parse(row.payload_json || "{}"); } catch { payload = null; }
  if (!payload?.userId || !payload?.deviceKeyHash) return reply({ ok: false, error: "Data verifikasi perangkat tidak valid." }, 400);
  const trusted = await env.AUTH_DB.prepare("SELECT user_id FROM auth_trusted_devices WHERE user_id=?1 AND device_hash=?2 LIMIT 1").bind(payload.userId, payload.deviceKeyHash).first();
  const user = await env.AUTH_DB.prepare("SELECT id FROM auth_users WHERE id=?1 AND email=?2 COLLATE NOCASE LIMIT 1").bind(payload.userId, email).first();
  if (!trusted || !user) return reply({ ok: false, error: "Perangkat tidak lagi terdaftar pada akun ini." }, 403);
  const salt = randomHex(16), hash = await passwordDigest(password, salt), now = Date.now();
  const consumed=await env.AUTH_DB.prepare("DELETE FROM auth_verifications WHERE email=?1 AND purpose='device_reset' AND code_hash=?2 AND expires_at>?3 RETURNING email").bind(email,expected,now).first();
  if(!consumed)return reply({ok:false,error:"Verifikasi perangkat sudah digunakan atau kedaluwarsa. Ulangi pemeriksaan."},400);
  await env.AUTH_DB.prepare("UPDATE auth_users SET password_salt=?1,password_hash=?2,password_iterations=?3,updated_at=?4 WHERE id=?5").bind(salt, hash, ITERATIONS, now, user.id).run();
  await env.AUTH_DB.prepare("DELETE FROM auth_sessions WHERE user_id=?1").bind(user.id).run();
  return reply({ ok: true, message: "Reset password berhasil. Silakan masuk menggunakan email dan password baru." });
}
async function startReset(request, env) {
  const b = await bodyOf(request), email = emailOf(b?.email);
  if(socialOnlyAlias(email))return reply({ok:false,code:"SOCIAL_ONLY_ACCOUNT",error:"Gunakan metode masuk sosial untuk akun ini."},403);
  if (!validEmail(email)) return reply({ ok: false, error: "Masukkan email yang valid." }, 400);
  if (limited(request, "reset-start", 4, 600000)) return reply({ ok: false, error: "Terlalu banyak permintaan reset." }, 429);
  const user = await env.AUTH_DB.prepare("SELECT id FROM auth_users WHERE email=?1 COLLATE NOCASE LIMIT 1").bind(email).first();
  if (user) {
    const token = randomHex(32), now = Date.now();
    const hash = await digest(String(env.AUTH_SESSION_SECRET) + "|reset-link|" + token);
    await env.AUTH_DB.prepare("DELETE FROM auth_verifications WHERE email=?1 AND purpose='reset_link'").bind(email).run();
    await env.AUTH_DB.prepare("INSERT INTO auth_verifications (email,purpose,code_hash,payload_json,created_at,expires_at,attempts,last_sent_at) VALUES (?1,'reset_link',?2,NULL,?3,?4,0,?3)").bind(email, hash, now, now + 15 * 60 * 1000).run();
    const link = new URL("/", request.url); link.searchParams.set("resetToken", token);
    try { await sendResetLink(email, link.href, env); }
    catch {
      await env.AUTH_DB.prepare("DELETE FROM auth_verifications WHERE email=?1 AND purpose='reset_link'").bind(email).run();
      return reply({ ok: false, error: "Email reset belum berhasil dikirim. Coba lagi nanti." }, 502);
    }
  }
  return reply({ ok: true, message: "Jika email cocok dengan akun ARYANZZ, tautan reset aman sudah dikirim ke Gmail." });
}
async function checkResetLink(request, env) {
  const b = await bodyOf(request), token = String(b?.token || "");
  if (!/^[a-f0-9]{64}$/i.test(token)) return reply({ ok: false, error: "Tautan reset tidak valid atau sudah kedaluwarsa." }, 400);
  const row = await resetLinkRow(token, env);
  if (!row || Number(row.expires_at) <= Date.now()) return reply({ ok: false, error: "Tautan reset tidak valid atau sudah kedaluwarsa." }, 400);
  return reply({ ok: true, valid: true });
}
async function verifyReset(request, env) {
  const b = await bodyOf(request), token = String(b?.token || "");
  const password = String(b?.password || ""), confirm = String(b?.passwordConfirm || "");
  if (!/^[a-f0-9]{64}$/i.test(token)) return reply({ ok: false, error: "Tautan reset tidak valid atau sudah kedaluwarsa." }, 400);
  if (!validPassword(password)) return reply({ ok: false, error: "Password baru minimal 12 karakter, memakai huruf besar, huruf kecil, angka, dan simbol." }, 400);
  if (password !== confirm) return reply({ ok: false, error: "Ulangi password belum sama." }, 400);
  if (limited(request, "reset-verify", 10, 600000)) return reply({ ok: false, error: "Terlalu banyak percobaan reset password." }, 429);
  const row = await resetLinkRow(token, env);
  if (!row || Number(row.expires_at) <= Date.now()) return reply({ ok: false, error: "Tautan reset tidak valid atau sudah kedaluwarsa." }, 400);
  const user = await env.AUTH_DB.prepare("SELECT id FROM auth_users WHERE email=?1 COLLATE NOCASE LIMIT 1").bind(row.email).first();
  if (!user) return reply({ ok: false, error: "Akun tidak ditemukan." }, 404);
  const salt = randomHex(16), hash = await passwordDigest(password, salt), now = Date.now();
  const expected=await digest(String(env.AUTH_SESSION_SECRET)+"|reset-link|"+token);
  const consumed=await env.AUTH_DB.prepare("DELETE FROM auth_verifications WHERE email=?1 AND purpose='reset_link' AND code_hash=?2 AND expires_at>?3 RETURNING email").bind(row.email,expected,now).first();
  if(!consumed)return reply({ok:false,error:"Tautan reset sudah digunakan atau kedaluwarsa."},400);
  await env.AUTH_DB.prepare("UPDATE auth_users SET password_salt=?1,password_hash=?2,password_iterations=?3,updated_at=?4 WHERE id=?5").bind(salt, hash, ITERATIONS, now, user.id).run();
  await env.AUTH_DB.prepare("DELETE FROM auth_sessions WHERE user_id=?1").bind(user.id).run();
  return reply({ ok: true, message: "Reset password berhasil. Silakan masuk menggunakan password baru." });
}

const SOCIAL_COOKIE="aryanzz_social_flow", SOCIAL_HOST_COOKIE="__Host-aryanzz_social_flow", SOCIAL_TTL=600000;
const SOCIAL_LINK_COOKIE="__Host-aryanzz_social_link";
const SOCIAL_ORIGIN="https://aryanzz-donwloader.aryanz.workers.dev";
const SOCIAL_SUPABASE="https://pvyronpfhuirngqvmuhy.supabase.co";
const SOCIAL_PROVIDERS=["google","github","facebook","discord","azure","gitlab","twitch","bitbucket"];
// Additional providers are opted in through the live Supabase configuration,
// not through extra Workers bindings (the Free plan has a fixed limit).
const LIVE_ONLY_SOCIAL_PROVIDERS=new Set(["gitlab","twitch","bitbucket"]);
function socialReady(env,provider){return SOCIAL_PROVIDERS.includes(provider)&&(LIVE_ONLY_SOCIAL_PROVIDERS.has(provider)||String(env["AUTH_SOCIAL_"+provider.toUpperCase()+"_ENABLED"])==="true")&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(String(env.AUTH_SOCIAL_PUBLISHABLE_KEY||""));}
let providerStatusCache=null;
async function socialStatuses(env){
 const out=Object.fromEntries(SOCIAL_PROVIDERS.map(p=>[p,false]));
 if(!SOCIAL_PROVIDERS.some(p=>socialReady(env,p)))return out;
 // The public settings endpoint can be temporarily unreachable from an edge
 // region. Keep only explicitly verified providers available in that case.
 // An actual response from Supabase always overrides this fallback, including
 // deliberate deactivation. Unconfigured providers never appear as ready.
 const confirmed=new Set(String(env.AUTH_SOCIAL_CONFIRMED_PROVIDERS||"").split(",").map(p=>p.trim()));
 const fallback=()=>Object.fromEntries(SOCIAL_PROVIDERS.map(p=>[p,socialReady(env,p)&&!LIVE_ONLY_SOCIAL_PROVIDERS.has(p)&&confirmed.has(p)]));
 try{
   const now=Date.now();let current=providerStatusCache;
   // Never advertise a live-only provider from the previous settings response.
   // An outage or deliberate disablement must take effect on the next request.
   if(!current||current.expires<=now||[...LIVE_ONLY_SOCIAL_PROVIDERS].some(p=>socialReady(env,p))){
     const r=await fetch(SOCIAL_SUPABASE+"/auth/v1/settings",{headers:{apikey:env.AUTH_SOCIAL_PUBLISHABLE_KEY,accept:"application/json"},signal:AbortSignal.timeout(3500),redirect:"follow"});
     if(!r.ok)return fallback();
     const data=await r.json();if(!data.external||typeof data.external!=="object")return fallback();
     current={external:data.external,expires:now+90000};providerStatusCache=current;
   }
   for(const p of SOCIAL_PROVIDERS)out[p]=socialReady(env,p)&&current.external[p]===true;
 }catch{return fallback();}
 return out;
}
function socialCookies(value,age){
 // Same nonce, two scopes during migration. The host-prefixed cookie is
 // immune to cookie fixation by sibling origins, and root scoped for
 // Android browser hand-offs. Both require Secure, HttpOnly, SameSite=Lax.
 return [SOCIAL_HOST_COOKIE+"="+value+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age="+age,
 SOCIAL_COOKIE+"="+value+"; Path=/api/auth/social; HttpOnly; Secure; SameSite=Lax; Max-Age="+age];
}
function socialFlowCookie(request){
 const cookies=(request.headers.get("cookie")||"").split(";").map(s=>s.trim());
 const host=cookies.find(s=>s.startsWith(SOCIAL_HOST_COOKIE+"="))?.slice(SOCIAL_HOST_COOKIE.length+1)||"";
 const legacy=cookies.find(s=>s.startsWith(SOCIAL_COOKIE+"="))?.slice(SOCIAL_COOKIE.length+1)||"";
 // Never accept conflicting cookies. A legacy-only in-flight callback is
 // supported, as is a browser returning only the stronger host cookie.
 return host&&legacy&&host!==legacy?"":host||legacy;
}
function socialStateFailure(result,reason){
 // Categorical diagnostics only: no credentials, device IDs, email or code.
 console.warn("[ARYANZZ_AUTH] social_callback_state",reason);
 return socialRedirect(result);
}
async function matchingSocialSession(request,env,attempt,now){
 const token=tokenFrom(request),currentHash=await digest(token);
 if(currentHash===attempt.session_hash)return true;
 // Refresh in a neighbouring tab may have issued a new guest cookie.
 // This is not a new identity: require BOTH independently live D1
 // sessions for the SAME guest, and the SAME bound HttpOnly device lock.
 // Absolutely no substitution for password-confirmed linking, registered
 // sessions, missing tokens, revoked sessions or a different device.
 if(attempt.link_id||!/^[a-f0-9]{64}$/i.test(token))return false;
 const same=await env.AUTH_DB.prepare("SELECT u.id FROM auth_sessions old JOIN auth_sessions current ON current.user_id=old.user_id JOIN auth_users u ON u.id=old.user_id JOIN auth_device_lock_accounts d ON d.user_id=u.id WHERE old.token_hash=?1 AND current.token_hash=?2 AND old.expires_at>?3 AND current.expires_at>?3 AND d.lock_hash=?4 AND u.role='guest' LIMIT 1")
 .bind(attempt.session_hash,currentHash,now,attempt.device_hash).first();
 return !!same;
}
function pendingSocialCookie(value,seconds=0){
 return SOCIAL_LINK_COOKIE+"="+value+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age="+seconds;
}
function pendingSocialToken(request){
 const value=(request.headers.get("cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith(SOCIAL_LINK_COOKIE+"="))?.slice(SOCIAL_LINK_COOKIE.length+1)||"";
 return /^[a-f0-9]{64}$/.test(value)?value:"";
}
// MembershipStore is the current payment authority; D1 still holds legacy
// receipts and package rows. Unknown isn't free. The private durable-object
// route is never forwarded from the public /api/membership/* router.
async function legacyPaidStatus(env,userId,deviceHash){
  try{
    const namespace=env.MEMBERSHIP_STORE;
    if(!namespace?.idFromName||!namespace?.get)return "unknown";
    const id=namespace.idFromName("aryanzz-membership-global-v1");
    const [legacy,result]=await Promise.all([
      env.AUTH_DB.prepare("SELECT 1 AS paid WHERE EXISTS(SELECT 1 FROM membership_orders WHERE user_id=?1 AND (status='paid' OR paid_at IS NOT NULL)) OR EXISTS(SELECT 1 FROM user_memberships WHERE user_id=?1 AND LOWER(plan_id)<>'free' AND status IN ('active','expired','revoked'))").bind(userId).first(),
      namespace.get(id).fetch(new Request("https://aryanzz-internal.invalid/__aryanzz-oauth-legacy-paid",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({userId,deviceHash})}))
    ]);
    const data=result?.ok?await result.json():null;
    if(typeof data?.paid!=="boolean")return "unknown";
    return legacy?.paid===1||data.paid?"paid":"free";
  }catch{return "unknown";}
}
async function issuePendingSocialLink(db,owner,deviceHash,provider,identity,now){
 const token=randomHex(32),hash=await digest(token);
 await db.prepare("DELETE FROM auth_social_pending_links WHERE expires_at<=?1 OR device_hash=?2").bind(now,deviceHash).run();
 await db.prepare("INSERT INTO auth_social_pending_links(link_hash,user_id,device_hash,provider,subject,email,expires_at) VALUES(?1,?2,?3,?4,?5,?6,?7)").bind(hash,owner.id,deviceHash,provider,identity.subject,identity.email,now+SOCIAL_TTL).run();
 return socialRedirect("link_required",null,pendingSocialCookie(token,SOCIAL_TTL/1000));
}
async function finishPendingSocialLink(request,env,user,deviceHash){
 const token=pendingSocialToken(request);
 if(!token||!deviceLockTokenFrom(request)||user.role!=="member")return {code:"SOCIAL_LINK_EXPIRED",error:"Konfirmasi akun sosial sudah kedaluwarsa. Mulai lagi dari tombol Google, GitHub, atau Discord."};
 const db=env.AUTH_DB,hash=await digest(token),now=Date.now();
 await socialSchema(db);
 const row=await db.prepare("SELECT * FROM auth_social_pending_links WHERE link_hash=?1 AND user_id=?2 AND device_hash=?3 AND expires_at>?4").bind(hash,user.id,deviceHash,now).first();
 if(!row||!socialReady(env,row.provider))return {code:"SOCIAL_LINK_EXPIRED",error:"Konfirmasi akun sosial tidak cocok atau kedaluwarsa. Mulai lagi dari tombol masuk sosial."};
 if(LIVE_ONLY_SOCIAL_PROVIDERS.has(row.provider)&&!(await socialStatuses(env))[row.provider])return {code:"SOCIAL_LINK_UNAVAILABLE",error:"Metode masuk sosial belum tersedia. Coba lagi nanti."};
 const paid=await legacyPaidStatus(env,user.id,deviceHash);
 if(paid!=="paid")return {code:paid==="unknown"?"SOCIAL_LINK_UNAVAILABLE":"SOCIAL_LINK_NOT_REQUIRED",error:paid==="unknown"?"Status paket lama belum dapat dikonfirmasi. Coba lagi nanti.":"Akun ini tidak memerlukan pemulihan paket. Pilih Google, GitHub atau Discord kembali dari Profil."};
 const conflict=await db.prepare("SELECT id FROM auth_users WHERE email=?1 COLLATE NOCASE AND id<>?2 LIMIT 1").bind(row.email,user.id).first();
 const attached=await db.prepare("SELECT subject,user_id FROM auth_social_identities WHERE subject=?1 OR user_id=?2 LIMIT 1").bind(row.subject,user.id).first();
 if(conflict||(attached&&(attached.subject!==row.subject||attached.user_id!==user.id)))return {code:"SOCIAL_LINK_CONFLICT",error:"Akun sosial ini sudah terhubung ke akun lain. Gunakan akun yang benar."};
 const consumed=await db.prepare("DELETE FROM auth_social_pending_links WHERE link_hash=?1 AND user_id=?2 AND device_hash=?3 AND expires_at>?4 RETURNING link_hash").bind(hash,user.id,deviceHash,now).first();
 if(consumed?.link_hash!==hash)return {code:"SOCIAL_LINK_EXPIRED",error:"Konfirmasi akun sosial sudah digunakan atau kedaluwarsa."};
 if(!attached){
   try{await db.batch([
     db.prepare("INSERT INTO auth_social_identities(provider,subject,user_id,created_at) VALUES(?1,?2,?3,?4)").bind(row.provider,row.subject,user.id,now),
     db.prepare("INSERT INTO auth_social_verified_emails(user_id,email) VALUES(?1,?2) ON CONFLICT(user_id) DO UPDATE SET email=excluded.email").bind(user.id,row.email)
   ]);}
   catch{return {code:"SOCIAL_LINK_CONFLICT",error:"Akun sosial gagal dihubungkan karena identitas sudah digunakan."};}
 }
 return {ok:true};
}
function socialRedirect(result,session=null,pendingCookie=null){
 const headers=new Headers({"location":SOCIAL_ORIGIN+"/tools/my-profile?social="+result,"cache-control":"no-store","referrer-policy":"no-referrer","x-robots-tag":"noindex,nofollow"});
 for(const cookie of socialCookies("",0))headers.append("set-cookie",cookie);
 if(pendingCookie)headers.append("set-cookie",pendingCookie);
 if(session){for(const cookie of session.headers.getSetCookie?.()||[session.headers.get("set-cookie")])if(cookie)headers.append("set-cookie",cookie);}
 return new Response(null,{status:303,headers});
}
async function socialSchema(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS auth_social_identities (provider TEXT NOT NULL,subject TEXT NOT NULL,user_id TEXT NOT NULL UNIQUE,created_at INTEGER NOT NULL,PRIMARY KEY(provider,subject),FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS auth_social_flows (flow_hash TEXT PRIMARY KEY,verifier TEXT NOT NULL,device_hash TEXT NOT NULL,session_hash TEXT NOT NULL,link_id TEXT NOT NULL DEFAULT '',expires_at INTEGER NOT NULL)").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS auth_social_flow_providers (flow_hash TEXT PRIMARY KEY,provider TEXT NOT NULL,FOREIGN KEY(flow_hash) REFERENCES auth_social_flows(flow_hash) ON DELETE CASCADE)").run();
 await db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS auth_social_subject_unique ON auth_social_identities(subject)").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS auth_social_pending_links (link_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL,device_hash TEXT NOT NULL,provider TEXT NOT NULL,subject TEXT NOT NULL,email TEXT NOT NULL,expires_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS auth_social_verified_emails (user_id TEXT PRIMARY KEY,email TEXT NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)").run();
}
async function socialStart(request,env){
 if(request.headers.get("origin")!==new URL(request.url).origin||new URL(request.url).origin!==SOCIAL_ORIGIN)return reply({ok:false,code:"BAD_ORIGIN",error:"Permintaan tidak sah."},403);
 if(limited(request,"social-start",8,600000))return reply({ok:false,error:"Terlalu banyak percobaan. Tunggu beberapa menit."},429);
 const b=await bodyOf(request);
 const provider=String(b?.provider||"");
 if(!SOCIAL_PROVIDERS.includes(provider))return reply({ok:false,error:"Metode masuk belum tersedia."},400);
 if(!(await socialStatuses(env))[provider])return reply({ok:false,code:"SOCIAL_NOT_READY",error:"Metode masuk ini belum aktif."},503);
 const deviceHash=await effectiveDeviceHash(request,"",env),token=tokenFrom(request);
 if(!validDeviceHash(deviceHash)||await isDeviceBanned(deviceHash,env))return reply({ok:false,error:"Perangkat belum siap atau akses diblokir."},403);
 let linkId="";
 if(b?.intent==="link"){
   const member=await env.AUTH_DB.prepare("SELECT u.* FROM auth_sessions s JOIN auth_users u ON u.id=s.user_id WHERE s.token_hash=?1 AND s.expires_at>?2 AND u.role='member' LIMIT 1").bind(await digest(token),Date.now()).first();
   const password=String(b.password||"");
   if(!member||!password||password.length>128||Number(member.password_iterations)!==ITERATIONS||!equal(await passwordDigest(password,member.password_salt,ITERATIONS),member.password_hash)||await userBan(member.id,env))return reply({ok:false,error:"Masuk dan konfirmasi password akun lama untuk menghubungkan akun sosial."},401);
   linkId=member.id;
 }
 await socialSchema(env.AUTH_DB);
 const flow=randomHex(32),verifier=randomHex(48),hash=await digest(flow),now=Date.now();
 const challenge=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier))))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
 await env.AUTH_DB.prepare("DELETE FROM auth_social_flows WHERE expires_at<=?1").bind(now).run();
 await env.AUTH_DB.batch([env.AUTH_DB.prepare("INSERT INTO auth_social_flows(flow_hash,verifier,device_hash,session_hash,link_id,expires_at) VALUES(?1,?2,?3,?4,?5,?6)").bind(hash,verifier,deviceHash,await digest(token),linkId,now+SOCIAL_TTL),env.AUTH_DB.prepare("INSERT INTO auth_social_flow_providers(flow_hash,provider) VALUES(?1,?2)").bind(hash,provider)]);
 const url=new URL(SOCIAL_SUPABASE+"/auth/v1/authorize");
 url.search=new URLSearchParams({provider,redirect_to:SOCIAL_ORIGIN+"/api/auth/social/callback",code_challenge:challenge,code_challenge_method:"s256",...(provider==="google"?{prompt:"select_account"}:provider==="azure"?{scopes:"email"}:provider==="discord"?{scopes:"identify email"}:{})}).toString();
 const headers=new Headers({"referrer-policy":"no-referrer"});
 for(const cookie of socialCookies(flow,SOCIAL_TTL/1000))headers.append("set-cookie",cookie);
 headers.append("set-cookie",pendingSocialCookie("",0));
 return reply({ok:true,url:url.href},200,headers);
}
// Log only bounded, non-identifying categories; never print OAuth codes,
// access tokens, request URLs, provider payloads, or exception text.
function socialExceptionCategory(error){
 const message=String(error?.message||"").toLowerCase();
 if(/subrequest/.test(message))return "subrequest_limit";
 if(/redirect/.test(message))return "unexpected_redirect";
 if(error?.name==="TimeoutError"||error?.name==="AbortError"||/timed? ?out/.test(message))return "timeout";
 if(/d1|sqlite|database/.test(message))return "database";
 if(error?.name==="TypeError"||/network|fetch|connection/.test(message))return "transport";
 if(error?.name==="SyntaxError")return "response_format";
 return "unexpected";
}
async function socialProviderFetch(path,init,stage){
 for(let attempt=0;attempt<2;attempt++){
   try{
     const response=await fetch(SOCIAL_SUPABASE+path,{...init,signal:AbortSignal.timeout(9000),redirect:"manual",cache:"no-store"});
     // A redirect would send a one-time credential somewhere unexpected.
     if(response.status>=300&&response.status<400){
       console.warn("[ARYANZZ_AUTH] social_provider_failure",stage,"unexpected_redirect");
       return null;
     }
     if([502,503,504].includes(response.status)&&attempt===0){await response.body?.cancel().catch(()=>{});continue;}
     return response;
   }catch(error){
     const category=socialExceptionCategory(error);
     console.warn("[ARYANZZ_AUTH] social_provider_failure",stage,category);
     // A bounded retry of the same PKCE code may recover a pre-response
     // network failure; a consumed/invalid code is never accepted or retried.
     if(attempt===0&&["transport","timeout"].includes(category))continue;
     return null;
   }
 }
 return null;
}
async function socialProviderUser(code,verifier,provider,env,setStage=()=>{}){
 const headers={apikey:env.AUTH_SOCIAL_PUBLISHABLE_KEY,"content-type":"application/json",accept:"application/json"};
 setStage("token_exchange");
 const t=await socialProviderFetch("/auth/v1/token?grant_type=pkce",{method:"POST",headers,body:JSON.stringify({auth_code:code,code_verifier:verifier})},"token_exchange");
 if(!t)return {failure:"unavailable"};
 const data=t.ok?await t.json():null;
 if(!data?.access_token)return {failure:t.status===400||t.status===401?"exchange":"unavailable"};
 setStage("provider_identity");
 const r=await socialProviderFetch("/auth/v1/user",{headers:{apikey:env.AUTH_SOCIAL_PUBLISHABLE_KEY,Authorization:"Bearer "+data.access_token}},"provider_identity");
 if(!r?.ok)return {failure:"unavailable"};
 const u=await r.json(),email=emailOf(u?.email);
 const google=Array.isArray(u?.identities)&&u.identities.find(i=>i.provider===provider&&emailOf(i.identity_data?.email)===email&&(i.identity_data?.email_verified===true||i.identity_data?.email_verified==="true"));
 if(!google||!u.email_confirmed_at||!validEmail(email)||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(u.id||""))return {failure:"unverified"};
 return {subject:u.id,email,name:String(google.identity_data?.full_name||google.identity_data?.name||email.split("@")[0]).trim().replace(/\s+/g," ").slice(0,80)||"Pengguna ARYANZZ"};
}
async function socialCallback(request,env,setStage=()=>{}){
 if(!SOCIAL_PROVIDERS.some(p=>socialReady(env,p))||new URL(request.url).origin!==SOCIAL_ORIGIN)return socialRedirect("unavailable");
 const url=new URL(request.url),flow=socialFlowCookie(request),code=url.searchParams.get("code")||"";
 if(url.searchParams.has("error"))return socialRedirect(url.searchParams.get("error")==="access_denied"?"cancelled":"provider");
 if(!/^[a-f0-9]{64}$/.test(flow))return socialStateFailure("session","missing_or_conflicting_flow_cookie");
 if(!code||code.length>512)return socialRedirect("exchange");
 const db=env.AUTH_DB,hash=await digest(flow),now=Date.now(),deviceHash=await effectiveDeviceHash(request,"",env);
 setStage("state_lookup");
 await socialSchema(db);
 const attempt=await db.prepare("SELECT * FROM auth_social_flows WHERE flow_hash=?1 AND expires_at>?2").bind(hash,now).first();
 if(!attempt)return socialStateFailure("expired","flow_missing_or_expired");
 if(!deviceHash||attempt.device_hash!==deviceHash)return socialStateFailure("session","device_cookie_mismatch");
 if(await isDeviceBanned(deviceHash,env))return socialRedirect("device");
 if(!(await matchingSocialSession(request,env,attempt,now)))return socialStateFailure("session","active_session_mismatch");
 const flowProvider=await db.prepare("SELECT provider FROM auth_social_flow_providers WHERE flow_hash=?1").bind(hash).first();
 // A parallel callback may have consumed the parent and cascaded its provider
 // before this read. Treat it as spent, never try a second provider exchange.
 if(!flowProvider)return socialStateFailure("expired","flow_provider_missing");
 const provider=flowProvider.provider||"";
 if(!socialReady(env,provider))return socialRedirect("unavailable");
 if(LIVE_ONLY_SOCIAL_PROVIDERS.has(provider)&&!(await socialStatuses(env))[provider])return socialRedirect("unavailable");
 // Consume exactly one flow atomically. D1 metadata counts database
 // changes, which may include the foreign-key cascade removing its provider
 // row. A valid deletion can therefore report two changes. RETURNING proves
 // ownership of the deleted parent itself; a replay returns no row.
 setStage("state_consume");
 const consumed=await db.prepare("DELETE FROM auth_social_flows WHERE flow_hash=?1 AND expires_at>?2 RETURNING flow_hash").bind(hash,now).first();
 if(consumed?.flow_hash!==hash)return socialStateFailure("expired","flow_consumed");
 const google=await socialProviderUser(code,attempt.verifier,provider,env,setStage);
 if(google.failure)return socialRedirect(google.failure);
 setStage("account_identity");
 await ensureSwitchLedger(db,deviceHash);
 const mapped=await db.prepare("SELECT u.id,u.email,u.full_name,u.role,u.created_at FROM auth_social_identities i JOIN auth_users u ON u.id=i.user_id WHERE i.subject=?1 LIMIT 1").bind(google.subject).first();
 const primary=await primaryDeviceOwner(deviceHash,env),trusted=await trustedDeviceOwner(deviceHash,env);
 if(attempt.link_id){
   if(mapped&&mapped.id!==attempt.link_id)return socialRedirect("linked");
   const member=await db.prepare("SELECT u.id,u.email,u.full_name,u.role,u.created_at FROM auth_sessions s JOIN auth_users u ON u.id=s.user_id WHERE s.token_hash=?1 AND s.expires_at>?2 AND u.id=?3 AND u.role='member' LIMIT 1").bind(await digest(tokenFrom(request)),now,attempt.link_id).first();
   if(!member||await userBan(member.id,env))return socialRedirect("expired");
   if(!(await accountAgeEligibility(request,env,member)).ok)return socialRedirect("age");
   if(!mapped){
     // No email-based account merge. A password-confirmed existing member may link
     // a Google account only if that email is not already owned by another local account.
     const conflict=await db.prepare("SELECT id FROM auth_users WHERE email=?1 COLLATE NOCASE AND id<>?2 LIMIT 1").bind(google.email,member.id).first();
     if(conflict)return socialRedirect("existing");
     try{await db.batch([
        db.prepare("INSERT INTO auth_social_identities(provider,subject,user_id,created_at) VALUES(?1,?2,?3,?4)").bind(provider,google.subject,member.id,now),
        db.prepare("INSERT INTO auth_social_verified_emails(user_id,email) VALUES(?1,?2) ON CONFLICT(user_id) DO UPDATE SET email=excluded.email").bind(member.id,google.email)
      ]);}catch{return socialRedirect("linked");}
   }
   return socialRedirect("connected");
 }
 let user=mapped;
 if(mapped&&!(await switchAllowance(request,env,mapped.id)))return socialRedirect("switch_limit");
 let accountRequest=request,accountDeviceHash=deviceHash,newDeviceCookie="";
 if(!user){
   if(String(env.AUTH_PUBLIC_ACCOUNTS_ENABLED||"true").toLowerCase()==="false")return socialRedirect("unavailable");
   let guest=await guestForRegistration(request,env);
   if(!guest){
     // A real provider has already verified identity, PKCE state and device.
     // Only a paid legacy member without an existing social link may need
     // explicit recovery. Other verified identities get a separate slot,
     // preserving the old password account, orders, and moderation lineage.
     const owner=await db.prepare("SELECT u.id,u.email,u.role FROM auth_device_lock_accounts d JOIN auth_users u ON u.id=d.user_id WHERE d.lock_hash=?1 LIMIT 1").bind(deviceHash).first();
     if(!owner)return socialStateFailure("session","guest_session_missing");
     if((primary&&primary.user_id!==owner.id)||(trusted&&trusted.user_id!==owner.id))return socialRedirect("device");
     if(!(await accountAgeEligibility(request,env,owner)).ok)return socialRedirect("age");
     if(await userBan(owner.id,env))return socialRedirect("device");
     if(owner.role==="member"){
       const [paid,conflict,connected]=await Promise.all([
         legacyPaidStatus(env,owner.id,deviceHash),
         db.prepare("SELECT id FROM auth_users WHERE email=?1 COLLATE NOCASE AND id<>?2 LIMIT 1").bind(google.email,owner.id).first(),
         db.prepare("SELECT user_id FROM auth_social_identities WHERE user_id=?1 LIMIT 1").bind(owner.id).first()
       ]);
       if(paid==="unknown")return socialRedirect("unavailable");
       if(paid==="paid"&&!conflict&&!connected&&!(await db.prepare("SELECT 1 AS active FROM auth_sessions WHERE token_hash=?1 AND user_id=?2 AND expires_at>?3").bind(await digest(tokenFrom(request)),owner.id,now).first()))return issuePendingSocialLink(db,owner,deviceHash,provider,google,now);
       // An already-connected legacy account cannot be reassigned to another
       // provider subject. An explicitly verified different identity creates
       // an independent account slot, never overwriting that legacy account.
       const switched=await switchVerifiedAccountSlot(request,env);
       if(switched.response)return socialRedirect(switched.response.status===409?(await switched.response.json()).code===SWITCH_LIMIT_CODE?"switch_limit":"device":"device");
       accountRequest=switched.request;accountDeviceHash=switched.deviceHash;newDeviceCookie=switched.lockCookie;guest=switched.guest;
     }else{
       if(owner.role!=="guest")return socialRedirect("device");
       guest=owner;
     }
   }
   if(!(await switchAllowance(accountRequest,env)))return socialRedirect("switch_limit");
   if(!(await accountAgeEligibility(accountRequest,env,guest)).ok)return socialRedirect("age");
   if(!newDeviceCookie&&((primary&&primary.user_id!==guest.id)||(trusted&&trusted.user_id!==guest.id)))return socialRedirect("device");
   const exists=await db.prepare("SELECT u.id,i.subject FROM auth_users u LEFT JOIN auth_social_identities i ON i.user_id=u.id WHERE u.email=?1 COLLATE NOCASE LIMIT 1").bind(google.email).first();
   // Don't create a parallel account for a conflicting social subject. If
   // the email already belongs to a *password-only* legacy user, don't
   // merge or transfer its package either: keep a unique internal address
   // and store the verified provider email exclusively for profile display.
   if(exists?.subject)return socialRedirect("existing");
   const loginEmail=exists?"oauth-"+guest.id.toLowerCase()+"@guest.aryanzz.invalid":google.email;
   const salt=randomHex(16),passwordHash=randomHex(32);
   try{
    await db.batch([
      db.prepare("INSERT INTO auth_social_identities(provider,subject,user_id,created_at) SELECT ?1,?2,id,?4 FROM auth_users WHERE id=?3 AND role='guest'").bind(provider,google.subject,guest.id,now),
      db.prepare("UPDATE auth_users SET email=?1,full_name=?2,password_salt=?3,password_hash=?4,password_iterations=?5,role='member',updated_at=?6 WHERE id=?7 AND role='guest'").bind(loginEmail,google.name,salt,passwordHash,ITERATIONS,now,guest.id),
      db.prepare("INSERT INTO auth_social_verified_emails(user_id,email) SELECT user_id,?2 FROM auth_social_identities WHERE subject=?1 AND user_id=?3 ON CONFLICT(user_id) DO UPDATE SET email=excluded.email").bind(google.subject,google.email,guest.id)
    ]);
   }catch(error){return socialRedirect(isSwitchLimit(error)?"switch_limit":"existing");}
   user=await db.prepare("SELECT u.id,u.email,u.full_name,u.role,u.created_at FROM auth_social_identities i JOIN auth_users u ON u.id=i.user_id WHERE i.subject=?1 AND u.id=?2 AND u.role='member'").bind(google.subject,guest.id).first();
   if(!user)return socialRedirect("unavailable");
 }
 // Refresh the verified display address only under the authoritative
 // provider subject; it never changes the password login credential.
 if(mapped&&String(user.email||"").endsWith("@guest.aryanzz.invalid"))
   await db.prepare("INSERT INTO auth_social_verified_emails(user_id,email) VALUES(?1,?2) ON CONFLICT(user_id) DO UPDATE SET email=excluded.email").bind(user.id,google.email).run();
 if(!(await accountAgeEligibility(accountRequest,env,user)).ok)return socialRedirect("age");
 if(await userBan(user.id,env))return socialRedirect("device");
 if(!newDeviceCookie&&((primary&&primary.user_id!==user.id)||(trusted&&trusted.user_id!==user.id))){
   if(!mapped)return socialRedirect("device");
   const switched=await switchVerifiedAccountSlot(request,env,user.id);
   if(switched.response)return socialRedirect(switched.response.status===409?(await switched.response.json()).code===SWITCH_LIMIT_CODE?"switch_limit":"device":"device");
   accountRequest=switched.request;accountDeviceHash=switched.deviceHash;newDeviceCookie=switched.lockCookie;
 }
 if(!(await claimPrimaryDevice(user.id,accountDeviceHash,env))||!(await bindVerifiedLoginDevice(user.id,accountRequest,env)))return socialRedirect("device");
 await rememberTrustedDevice(user.id,accountDeviceHash,env);
 setStage("member_session");
 const session=await createSession(user,env,{},accountRequest);
 if(!session.ok)return socialRedirect("age");
 if(newDeviceCookie)session.headers.append("set-cookie",newDeviceCookie);
 return socialRedirect("success",session);
}

export async function handleAuthRequest(request, env) {
  const url = new URL(request.url), path = url.pathname;
  if (path === "/api/auth/config" && request.method === "GET") {
    const missing = missingConfig(env);
    const missingTables = await authSchemaMissing(env);
    const schemaAudit=missingTables.length?{ready:false,missing:[],error:false}:await authSchemaColumnAudit(env);
    const schemaReady = !!env.AUTH_DB&&typeof env.AUTH_DB.prepare==="function"&&missingTables.length===0;
    if(!schemaReady&&missingTables.length)missing.push("AUTH_DB_MIGRATIONS");
    const loginReady = ready(env)&&schemaReady;
    const registrationAllowed = String(env.AUTH_PUBLIC_ACCOUNTS_ENABLED||"true").toLowerCase()!=="false";
    const missingLogin = missing.filter(item => ["Cloudflare D1 (AUTH_DB)","AUTH_DB_MIGRATIONS","AUTH_SESSION_SECRET"].includes(item));
    const missingRegistration = [...missingLogin];
    // Public registration is ID + password through guest/claim. No mailbox
    // sender, mobile number, SMS or signup OTP is a prerequisite.
    if(!registrationAllowed)missingRegistration.push("AUTH_PUBLIC_ACCOUNTS_ENABLED");
    const registrationReady=loginReady&&registrationAllowed;
    const emailSandboxMode=false;
    const phoneOtpReady=false;
    const moderationReady=schemaReady&&String(env.AUTH_SESSION_SECRET||"").length>=32;
    const existing=deviceLockTokenFrom(request),lockToken=existing||randomHex(32);
    return reply({ ok: true, ready: loginReady, loginReady, registrationReady, registrationEnabled:registrationReady, idRegistrationReady:registrationReady, emailSandboxMode,
      publicEmailRegistrationReady:false, phoneOtpReady, publicAccess:true, moderationReady, schemaReady, socialProviders:loginReady?await socialStatuses(env):Object.fromEntries(SOCIAL_PROVIDERS.map(p=>[p,false])),
      schemaColumnsReady:schemaAudit.ready, schemaColumnGaps:schemaAudit.missing, schemaColumnAuditError:schemaAudit.error, missingTables, publicVersion: "V2",
      captchaRequired: loginTurnstileSettings(env).required,
      captchaSiteKey: loginTurnstileSettings(env).required?loginTurnstileSettings(env).siteKey:"",
      captchaSetupNeeded: loginTurnstileSettings(env).needsSetup,
      missing, missingLogin, missingRegistration,
      message: loginReady ? (registrationReady?"Pendaftaran langsung dengan ID ARYANZZ dan password siap, tanpa OTP, nomor HP atau email.":"Login online siap. Pendaftaran akun baru dimatikan.") : "Layanan akun online menunggu konfigurasi keamanan server: " + missingLogin.join(", ") + "." },
      200,existing?{}:{"set-cookie":DEVICE_LOCK_COOKIE+"="+lockToken+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=63072000"});
  }
  if(path.startsWith("/api/auth/account/delete/"))return deleteOwnAccount(request,env,()=>ensureSwitchLedger(env.AUTH_DB,null));
  if (path === "/api/auth/logout" && request.method === "POST") return logout(request, env);
  if (path === "/api/auth/guest/claim" && request.method === "POST") {
    if(String(env.AUTH_PUBLIC_ACCOUNTS_ENABLED||"true").toLowerCase()==="false")
      return reply({ok:false,code:"REGISTRATION_DISABLED",error:"Pendaftaran akun baru sedang dinonaktifkan."},410);
    if(!ready(env))return reply({ok:false,code:"AUTH_NOT_CONFIGURED",error:"Database akun belum siap."},503);
    try{return await claimGuestAccount(request,env)}catch(error){
      if(isSwitchLimit(error))return switchLimitNotice();
      const category=publicAuthFailureClass(error);
      console.error("[ARYANZZ_AUTH] guest_claim_failed",category,error instanceof Error?error.name:"unknown");
      return reply({ok:false,code:category,error:category.startsWith("AUTH_D1")?
       "Aktivasi ID terhambat ketidakcocokan database D1. Pengelola perlu memeriksa skema akun; ID dan password jangan dibuat ulang berulang kali.":
       "Aktivasi ID tidak selesai. Periksa status akun melalui Masuk memakai ID yang sudah tercatat, lalu gunakan pemulihan jika diperlukan."},503);
    }
  }
  const moderationReady=!!env.AUTH_DB&&typeof env.AUTH_DB.prepare==="function"&&String(env.AUTH_SESSION_SECRET||"").length>=32;
  if(path==="/api/auth/admin/ban"&&request.method==="POST")return moderationReady?adminModerate(request,env,"ban"):reply({ok:false,code:"MODERATION_NOT_CONFIGURED",error:"Moderasi online membutuhkan database D1 dan AUTH_SESSION_SECRET."},503);
  if(path==="/api/auth/admin/unban"&&request.method==="POST")return moderationReady?adminModerate(request,env,"unban"):reply({ok:false,code:"MODERATION_NOT_CONFIGURED",error:"Moderasi online membutuhkan database D1 dan AUTH_SESSION_SECRET."},503);
  if(path==="/api/auth/admin/visitors"&&request.method==="GET")return moderationReady?adminVisitorReport(request,env):reply({ok:false,code:"ADMIN_STATS_UNAVAILABLE",error:"Dashboard Admin membutuhkan sesi dan database D1."},503);
  if(path==="/api/auth/guest/new"&&request.method==="POST"){try{return await newSignupGuest(request,env)}catch(error){if(isSwitchLimit(error))return switchLimitNotice();return reply({ok:false,code:"AUTH_BACKEND_UNAVAILABLE",error:"Sistem akun belum siap. Coba lagi."},503)}}
  if(path==="/api/auth/guest/bootstrap"&&request.method==="GET"){try{return await guestBootstrap(request,env)}catch(error){if(isSwitchLimit(error))return switchLimitNotice();return reply({ok:false,code:"AUTH_BACKEND_UNAVAILABLE",error:"Sistem akun belum siap. Coba lagi."},503)}}
  if(path==="/api/auth/visitor-device"&&request.method==="POST")return visitorDeviceConsent(request,env);
  if (!ready(env)) return reply({ ok: false, code: "AUTH_NOT_CONFIGURED", error: "Layanan akun online belum dikonfigurasi. Login akun lokal dinonaktifkan sampai perlindungan akun server siap." }, 503);
  try {
    if (path === "/api/auth/me" && request.method === "GET") return me(request, env);
    if(path==="/api/auth/social/start"&&request.method==="POST")return socialStart(request,env);
    if(path==="/api/auth/social/callback"&&request.method==="GET"){
      let stage="callback_validation";
      try{return await socialCallback(request,env,value=>{stage=value;});}
      catch(error){if(isSwitchLimit(error))return socialRedirect("switch_limit");console.warn("[ARYANZZ_AUTH] social_callback_unavailable",stage,socialExceptionCategory(error));return socialRedirect("unavailable");}
    }
    if (request.method !== "POST") return reply({ ok: false, error: "Metode tidak diizinkan." }, 405);
    if(["/api/auth/register/start","/api/auth/register/verify",
        "/api/auth/phone/register/start","/api/auth/phone/register/verify"].includes(path))
      return reply({ok:false,code:"SIGNUP_OTP_RETIRED",
       error:"Pendaftaran email/SMS OTP sudah dihentikan. Buat akun langsung menggunakan ID ARYANZZ dan password pada menu Daftar."},410);
    if (path === "/api/auth/login") return await login(request, env);
    if (path === "/api/auth/username") return createLoginName(request, env);
    if (path === "/api/auth/legacy/start") return startLegacy(request, env);
    if (path === "/api/auth/legacy/verify") return await verifyLegacy(request, env);
    if (path === "/api/auth/reset/id/start") return startIdDeviceReset(request, env);
    if (path === "/api/auth/reset/id/verify") return verifyIdDeviceReset(request, env);
    if (path === "/api/auth/reset/device/start") return startDeviceReset(request, env);
    if (path === "/api/auth/reset/device/verify") return verifyDeviceReset(request, env);
    if (path === "/api/auth/reset/start") return startReset(request, env);
    if (path === "/api/auth/reset/check") return checkResetLink(request, env);
    if (path === "/api/auth/reset/verify") return verifyReset(request, env);
    return reply({ ok: false, error: "Endpoint autentikasi tidak ditemukan." }, 404);
  } catch (error) {
    if(isSwitchLimit(error))return switchLimitNotice();
    console.error("[ARYANZZ_AUTH] request_failed", path, error instanceof Error ? error.name : "unknown");
    return reply({ ok: false, code:"AUTH_BACKEND_UNAVAILABLE", error: "Layanan akun sementara belum siap. Periksa migrasi D1 dan konfigurasi verifikasi sebelum mencoba login atau daftar lagi." }, 503);
  }
}
