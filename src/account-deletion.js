/* Two-phase self-service account deletion. The five-second safeguard is also
 * enforced on the server, not just by a countdown in the browser.
 * This deletes the current authenticated account only; never another user's ID. */
const COOKIE="aryanzz_session";
const digest=async text=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(String(text))))].map(x=>x.toString(16).padStart(2,"0")).join("");
const json=(body,status=200,headers={})=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff",...headers}});
const tokenFrom=req=>String(req.headers.get("cookie")||"").split(";").map(s=>s.trim()).find(s=>s.startsWith(COOKIE+"="))?.slice(COOKIE.length+1)||"";
function trustedOrigin(req){
 const origin=new URL(req.url).origin;
 const supplied=req.headers.get("origin");
 if(supplied)return supplied===origin;
 const ref=req.headers.get("referer");
 if(ref){try{return new URL(ref).origin===origin;}catch{return false;}}
 return false;
}
async function session(req,db){
 const token=tokenFrom(req);
 if(!/^[a-f0-9]{64}$/.test(token))return null;
 const hash=await digest(token);
 const user=await db.prepare("SELECT u.id,u.email,u.role,u.password_hash FROM auth_sessions s JOIN auth_users u ON u.id=s.user_id WHERE s.token_hash=?1 AND s.expires_at>?2 LIMIT 1")
  .bind(hash,Date.now()).first();
 if(!user||user.role==="guest"||["owner","developer","admin"].includes(String(user.role||"").toLowerCase()))return null;
 return {id:String(user.id),email:String(user.email||""),role:String(user.role),sessionHash:hash};
}
async function ensureTable(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS auth_self_delete_challenges (user_id TEXT PRIMARY KEY,token_hash TEXT NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)").run();
}
async function scrubMembership(req,env){
 const namespace=env.MEMBERSHIP_STORE;
 if(!namespace?.get||!namespace?.idFromName)return {ok:false,error:"Penyimpanan membership sedang tidak terhubung. Penghapusan dibatalkan agar tidak meninggalkan data membership."};
 const durable=namespace.get(namespace.idFromName("aryanzz-membership-global-v1"));
 const res=await durable.fetch(req);
 const answer=await res.json().catch(()=>({}));
 if(!res.ok||answer.ok!==true)return {ok:false,error:answer.error||"Data membership belum dapat dihapus. Tidak ada data akun yang diubah."};
 return {ok:true,details:answer};
}
async function deleteAccountRows(db,user){
 // Delete all D1 tables owned by this user (including tool, AI, membership
 // ledger data), then auth_users. Unknown foreign-key table names are left
 // untouched rather than executing SQL against attacker supplied identifiers.
 const tables=(await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all()).results||[];
 const allowed=/^(?:ai_|auth_|aryanzz_|user_|visitor_)[A-Za-z0-9_]*$/;
 const statements=[];
 for(const item of tables){
  const name=String(item.name||"");
  if(name==="auth_users"||name==="auth_self_delete_challenges"||!allowed.test(name))continue;
  const cols=(await db.prepare("PRAGMA table_info("+name+")").all()).results||[];
  const names=new Set(cols.map(c=>String(c.name)));
  if(names.has("user_id"))statements.push(db.prepare("DELETE FROM "+name+" WHERE user_id=?1").bind(user.id));
  else if(names.has("account_id"))statements.push(db.prepare("DELETE FROM "+name+" WHERE account_id=?1").bind(user.id));
 }
 // Signup codes, email-based sessions and verification payloads.
 if(user.email&&tables.some(x=>x.name==="auth_verifications"))
  statements.push(db.prepare("DELETE FROM auth_verifications WHERE email=?1 COLLATE NOCASE").bind(user.email));
 statements.push(db.prepare("DELETE FROM auth_self_delete_challenges WHERE user_id=?1").bind(user.id));
 statements.push(db.prepare("DELETE FROM auth_users WHERE id=?1 AND role NOT IN ('owner','admin','developer','guest')").bind(user.id));
 const batch=await db.batch(statements);
 if(Number(batch.at(-1)?.meta?.changes||0)!==1)throw Error("AUTH_SELF_DELETE_NOT_COMMITTED");
 return statements.length;
}
export async function deleteOwnAccount(request,env,beforeDelete=null){
 if(request.method!=="POST")return json({ok:false,error:"Gunakan POST."},405);
 if(!trustedOrigin(request))return json({ok:false,code:"DELETE_ORIGIN_DENIED",error:"Permintaan penghapusan harus berasal dari situs ARYANZZ."},403);
 const db=env.AUTH_DB;
 if(!db?.prepare)return json({ok:false,error:"Database akun belum tersedia."},503);
 const user=await session(request,db);
 if(!user)return json({ok:false,code:"DELETE_LOGIN_REQUIRED",error:"Masuk ke akun terdaftar untuk menghapus data. Akun Owner tidak dapat dihapus melalui formulir publik."},401);
 const path=new URL(request.url).pathname;
 await ensureTable(db);
 if(path==="/api/auth/account/delete/prepare"){
  const raw=crypto.getRandomValues(new Uint8Array(32));
  const nonce=[...raw].map(x=>x.toString(16).padStart(2,"0")).join("");
  const now=Date.now();
  await db.prepare("INSERT INTO auth_self_delete_challenges (user_id,token_hash,created_at,expires_at) VALUES (?1,?2,?3,?4) ON CONFLICT(user_id) DO UPDATE SET token_hash=excluded.token_hash,created_at=excluded.created_at,expires_at=excluded.expires_at")
   .bind(user.id,await digest(nonce),now,now+120000).run();
  return json({ok:true,challenge:nonce,waitSeconds:5,expiresAt:now+120000,
   notice:"Penghapusan permanen termasuk ID, email, riwayat AI dan kredit. Penghitung batas akun pada browser yang dikenali tetap disimpan tanpa ID akun. Data pembayaran di pihak pemroses mungkin wajib disimpan menurut ketentuan hukum."});
 }
 if(path==="/api/auth/account/delete/cancel"){
  await db.prepare("DELETE FROM auth_self_delete_challenges WHERE user_id=?1").bind(user.id).run();
  return json({ok:true,cancelled:true});
 }
 if(path!=="/api/auth/account/delete/confirm")return json({ok:false,error:"Endpoint tidak ditemukan."},404);
 let body;try{const raw=await request.text();if(raw.length>400)return json({ok:false,error:"Permintaan terlalu besar."},413);body=JSON.parse(raw);}catch{return json({ok:false,error:"Permintaan tidak valid."},400);}
 if(!/^[a-f0-9]{64}$/.test(String(body?.challenge||"")))return json({ok:false,error:"Kode konfirmasi tidak valid."},400);
 const row=await db.prepare("SELECT token_hash,created_at,expires_at FROM auth_self_delete_challenges WHERE user_id=?1").bind(user.id).first();
 const now=Date.now();
 if(!row||String(row.token_hash)!==await digest(body.challenge)||now>Number(row.expires_at))
  return json({ok:false,code:"DELETE_EXPIRED",error:"Konfirmasi kedaluwarsa. Mulai ulang proses."},409);
 if(now-Number(row.created_at)<5000)
  return json({ok:false,code:"DELETE_TOO_EARLY",error:"Tunggu hingga hitungan lima detik selesai."},425);
 try{
  // Upgrade the non-identifying device quota before deleting its account
  // associations. If migration fails, no membership or account is erased.
  if(beforeDelete)await beforeDelete();
  // Membership deletion is attempted before the D1 transaction: if it fails,
  // the account remains intact and the owner can retry safely.
  const membership=await scrubMembership(new Request(new URL("/api/membership/account/delete-self",request.url),{
   method:"POST",headers:{"cookie":request.headers.get("cookie")||"","origin":new URL(request.url).origin}
  }),env);
  if(!membership.ok)return json({ok:false,code:"DELETE_MEMBERSHIP_UNAVAILABLE",error:membership.error},503);
  await deleteAccountRows(db,user);
  return json({ok:true,deleted:true,notice:"Akun dan data ARYANZZ yang terhubung telah dihapus dari penyimpanan aktif. Batas akun tambahan pada browser yang dikenali tetap berlaku."},200,{
   "set-cookie":COOKIE+"=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"
  });
 }catch(error){
  console.error("[ARYANZZ_AUTH] self_delete_failed",String(error?.name||"D1Error").slice(0,60));
  return json({ok:false,code:"DELETE_FAILED",error:"Penghapusan akun belum dapat dipastikan. Periksa status akun, lalu hubungi dukungan jika data masih ada."},503);
 }
}
