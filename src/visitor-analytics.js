/* Minimal, owner-only visitor analytics. No raw IP, full User-Agent or device fingerprint stored. */
const DDL=[
 "CREATE TABLE IF NOT EXISTS auth_visitor_devices (user_id TEXT NOT NULL,device_hash TEXT NOT NULL,device_type TEXT NOT NULL,operating_system TEXT NOT NULL,browser TEXT NOT NULL,device_model TEXT NOT NULL DEFAULT '',first_seen_at INTEGER NOT NULL,last_seen_at INTEGER NOT NULL,PRIMARY KEY(user_id,device_hash),FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)",
 "CREATE INDEX IF NOT EXISTS idx_auth_visitor_devices_latest ON auth_visitor_devices(last_seen_at DESC)",
 "CREATE INDEX IF NOT EXISTS idx_auth_visitor_devices_user ON auth_visitor_devices(user_id,last_seen_at DESC)"
];
let ready=false;
async function ensure(db){
 if(ready)return;
 for(const sql of DDL)await db.prepare(sql).run();
 ready=true;
}
export function deviceSummaryFromHeaders(headers,explicitModel=""){
 const ua=String(headers?.get?.("user-agent")||"").slice(0,700);
 const android=/\bAndroid\b/i.test(ua),ios=/\biPhone|iPad|iPod\b/i.test(ua);
 const tablet=/iPad|\bTablet\b|Android(?:(?!Mobile).)*$/i.test(ua)&&!(/Mobile/i.test(ua)&&android);
 const deviceType=tablet?"Tablet":android||ios?"HP":"Komputer / lainnya";
 const os=android?"Android":ios?"iOS":/Windows NT/i.test(ua)?"Windows":/Macintosh|Mac OS X/i.test(ua)?"macOS":/Linux/i.test(ua)?"Linux":"Tidak diketahui";
 const browser=/EdgA?\/|EdgiOS\//i.test(ua)?"Edge":/OPR\/|Opera/i.test(ua)?"Opera":/Firefox|FxiOS/i.test(ua)?"Firefox":/Chrome|CriOS/i.test(ua)?"Chrome":/Safari/i.test(ua)?"Safari":"Tidak diketahui";
 const hint=String(explicitModel||headers?.get?.("sec-ch-ua-model")||"").replace(/["']/g,"").trim();
 const match=android?ua.match(/;\s*([^;()]{2,60}?)\s+Build\//i):null;
 const reportedModel=hint||String(match?.[1]||"").trim();
 // User-Agent and client hints are untrusted self-reported device descriptions.
 const model=/^[\w .-]{2,50}$/u.test(reportedModel)&&!/^\b(?:en-US|Android|Linux|Mobile)\b/i.test(reportedModel)
  ?reportedModel.slice(0,50):"";
 return {deviceType,operatingSystem:os,browser,deviceModel:model};
}
export async function recordVisitorDevice(db,userId,lockHash,request,now=Date.now(),explicitModel=""){
 if(!/^[a-f0-9]{64}$/i.test(String(lockHash||"")))return false;
 await ensure(db);
 const d=deviceSummaryFromHeaders(request.headers,explicitModel);
 await db.prepare("INSERT INTO auth_visitor_devices(user_id,device_hash,device_type,operating_system,browser,device_model,first_seen_at,last_seen_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?7) ON CONFLICT(user_id,device_hash) DO UPDATE SET device_type=excluded.device_type,operating_system=excluded.operating_system,browser=excluded.browser,device_model=excluded.device_model,last_seen_at=excluded.last_seen_at")
  .bind(userId,lockHash,d.deviceType,d.operatingSystem,d.browser,d.deviceModel,now).run();
 return true;
}
export async function visitorAnalytics(db,{offset=0,now=Date.now()}={}){
 await ensure(db);
 const start=Math.max(0,Math.min(5000,Number.isFinite(Number(offset))?Math.floor(Number(offset)):0));
 const day=now-86400000,week=now-7*86400000,retention=now-30*86400000;
 await db.prepare("DELETE FROM auth_visitor_devices WHERE last_seen_at<?1").bind(retention).run();
 const counts=await db.prepare("SELECT COUNT(*) AS total,SUM(CASE WHEN role='guest' THEN 1 ELSE 0 END) AS guests,SUM(CASE WHEN role!='guest' THEN 1 ELSE 0 END) AS members FROM auth_users").first();
 const active=await db.prepare("SELECT COUNT(DISTINCT CASE WHEN last_seen_at>=?1 THEN user_id END) AS active24,COUNT(DISTINCT CASE WHEN last_seen_at>=?2 THEN user_id END) AS active7,COUNT(DISTINCT device_hash) AS trackedDevices FROM auth_visitor_devices").bind(day,week).first();
 const latest=await db.prepare("SELECT u.id AS id,u.role AS role,CASE WHEN u.role='guest' THEN 'Pengunjung ARYANZZ' ELSE SUBSTR(u.full_name,1,64) END AS name,MAX(COALESCE(p.last_seen_at,0),COALESCE((SELECT MAX(d.last_seen_at) FROM auth_device_lock_accounts d WHERE d.user_id=u.id),0),u.created_at) AS lastSeen,COALESCE(p.device_type,'Belum tersedia') AS deviceType,COALESCE(p.operating_system,'Tidak diketahui') AS operatingSystem,COALESCE(p.browser,'Tidak diketahui') AS browser,COALESCE(p.device_model,'') AS model,CASE WHEN m.status='active' AND (m.expires_at IS NULL OR m.expires_at>?2) THEN m.plan_id ELSE 'free' END AS plan FROM auth_users u LEFT JOIN auth_visitor_devices p ON p.user_id=u.id AND p.device_hash=(SELECT q.device_hash FROM auth_visitor_devices q WHERE q.user_id=u.id ORDER BY q.last_seen_at DESC,q.device_hash ASC LIMIT 1) LEFT JOIN user_memberships m ON m.user_id=u.id ORDER BY lastSeen DESC,u.id ASC LIMIT 51 OFFSET ?1").bind(start,now).all();
 const rows=(latest?.results||[]).slice(0,50).map(v=>({id:String(v.id||""),role:String(v.role||"guest"),name:String(v.name||""),lastSeen:Number(v.lastSeen||0),deviceType:String(v.deviceType||""),operatingSystem:String(v.operatingSystem||""),browser:String(v.browser||""),model:String(v.model||""),plan:String(v.plan||"free")}));
 const byDevice=await db.prepare("SELECT operating_system AS name,COUNT(*) AS devices FROM auth_visitor_devices GROUP BY operating_system ORDER BY devices DESC LIMIT 8").all();
 return {counts:{total:Number(counts?.total||0),guests:Number(counts?.guests||0),members:Number(counts?.members||0),active24:Number(active?.active24||0),active7:Number(active?.active7||0),trackedDevices:Number(active?.trackedDevices||0)},
  byDevice:(byDevice?.results||[]).map(v=>({name:String(v.name||""),devices:Number(v.devices||0)})),
  visitors:rows,offset:start,nextOffset:(latest?.results||[]).length>50?start+50:null,retentionDays:30,
  note:"Jumlah akun/ID unik, bukan jumlah orang yang dapat dipastikan. Model HP hanya ditampilkan apabila browser memberikannya; data setelah fitur pelacakan diaktifkan."};
}
