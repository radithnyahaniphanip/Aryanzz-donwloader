/*
 * ARYANZZ AI — authorized active web assessment.
 * Sends bounded HTTPS HEAD/GET/OPTIONS probes only to exact hosts configured
 * in ARYANZZ_REDTEAM_ALLOWED_HOSTS. Redirects are not followed.
 * No credential guessing, exploit payloads, destructive requests, or data collection.
 */
const ORIGIN_PROBE="https://aryanzz-security-probe.invalid";
const SAFE_PATHS=[
 ["/.well-known/security.txt","security.txt"],
 ["/robots.txt","robots.txt"],
 ["/sitemap.xml","sitemap.xml"],
 ["/openapi.json","OpenAPI document"],
 ["/swagger.json","Swagger document"],
 ["/api/health","API health endpoint"],
 ["/health","health endpoint"]
];
const MAX_REQUESTS=9;
const clean=value=>String(value??"").replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,240);
function allowedHostList(env){
 const raw=String(env?.ARYANZZ_REDTEAM_ALLOWED_HOSTS||"");
 return new Set(raw.split(/[,\s]+/).map(x=>x.trim().toLowerCase().replace(/\.$/,"")).filter(Boolean));
}
function validTarget(raw,env){
 let u;
 try{u=new URL(String(raw||""));}catch{return {error:"URL tidak valid."};}
 if(u.protocol!=="https:")return {error:"Target harus menggunakan HTTPS."};
 if(u.username||u.password)return {error:"URL tidak boleh menyertakan username atau password."};
 if(u.port&&u.port!=="443")return {error:"Hanya port HTTPS standar 443 yang diizinkan."};
 if(u.search||u.hash||u.pathname!=="/")return {error:"Masukkan origin saja, misalnya https://app.example.com tanpa path, query, atau fragment."};
 const host=u.hostname.toLowerCase().replace(/\.$/,"");
 if(!host||host==="localhost"||host.endsWith(".localhost")||host.endsWith(".local")||host.endsWith(".internal")||
    /^(?:\d{1,3}\.){3}\d{1,3}$/.test(host)||host.startsWith("[")){
  return {error:"Target harus berupa hostname publik, bukan localhost atau alamat IP."};
 }
 if(!allowedHostList(env).has(host))return {error:"Host belum ada di allowlist ARYANZZ_REDTEAM_ALLOWED_HOSTS. Tambahkan hostname milikmu di konfigurasi Worker terlebih dahulu."};
 return {url:u,host};
}
function severityScore(findings){
 return Math.min(10,findings.reduce((n,f)=>n+(f.severity==="high"?4:f.severity==="medium"?2:1),0));
}
function headerFindings(headers){
 const findings=[];
 const h=headers;
 if(!h.get("strict-transport-security"))findings.push({severity:"medium",message:"Header HSTS tidak ditemukan pada respons HTTPS."});
 const csp=h.get("content-security-policy")||"";
 if(!csp)findings.push({severity:"medium",message:"Content-Security-Policy tidak ditemukan."});
 if(!h.get("x-content-type-options"))findings.push({severity:"low",message:"X-Content-Type-Options tidak ditemukan."});
 if(!h.get("referrer-policy"))findings.push({severity:"low",message:"Referrer-Policy tidak ditemukan."});
 if(!h.get("permissions-policy"))findings.push({severity:"low",message:"Permissions-Policy tidak ditemukan."});
 if(!h.get("x-frame-options")&&!/frame-ancestors/i.test(csp))findings.push({severity:"medium",message:"Tidak ditemukan X-Frame-Options atau CSP frame-ancestors untuk mitigasi clickjacking."});
 const cookie=h.get("set-cookie")||"";
 if(cookie&&!/;\s*secure\b/i.test(cookie))findings.push({severity:"medium",message:"Setidaknya satu Set-Cookie pada respons uji tidak menunjukkan atribut Secure."});
 if(cookie&&!/;\s*httponly\b/i.test(cookie))findings.push({severity:"low",message:"Setidaknya satu Set-Cookie pada respons uji tidak menunjukkan atribut HttpOnly."});
 if(cookie&&!/;\s*samesite=/i.test(cookie))findings.push({severity:"low",message:"Setidaknya satu Set-Cookie pada respons uji tidak menunjukkan atribut SameSite."});
 return findings;
}
async function request(fetchImpl,url,method,headers){
 try{
  const response=await fetchImpl(url,{method,headers,redirect:"manual",signal:AbortSignal.timeout(8000)});
  return {status:response.status,headers:response.headers,location:response.headers.get("location")||null};
 }catch(error){
  return {error:clean(error?.name==="TimeoutError"?"Permintaan melewati batas waktu 8 detik.":error?.message||"Permintaan gagal.")};
 }
}
export async function runAuthorizedRedTeamAssessment(args={},env={},fetchImpl=globalThis.fetch){
 const input=args&&typeof args==="object"&&!Array.isArray(args)?args:{};
 const target=validTarget(input.url,env);
 if(target.error)return {ok:false,error:target.error,requestsMade:0};
 if(typeof fetchImpl!=="function")return {ok:false,error:"Fetch runtime tidak tersedia.",requestsMade:0};
 const base="https://"+target.host;
 const findings=[],observations=[];
 let requestsMade=0;
 const run=async(path,method,headers={})=>{
  if(requestsMade>=MAX_REQUESTS)return null;
  requestsMade++;
  const result=await request(fetchImpl,base+path,method,headers);
  observations.push({path,method,status:result.status??null,error:result.error||null});
  if(result.error)findings.push({severity:"low",message:method+" "+path+": "+result.error});
  if(result.status>=300&&result.status<400&&result.location){
   let destination="";
   try{destination=new URL(result.location,base).hostname.toLowerCase();}catch{}
   findings.push({severity:"low",message:"Redirect "+path+" tidak diikuti"+(destination&&destination!==target.host?" karena mengarah ke host lain ("+destination+")":"")+". Periksa konfigurasi redirect."});
  }
  if(result.status>=500)findings.push({severity:"medium",message:"Endpoint "+path+" mengembalikan HTTP "+result.status+"."});
  return result;
 };
 const root=await run("/","HEAD",{"user-agent":"ARYANZZ-Authorized-Assessment/1.0","accept":"*/*"});
 if(root?.headers)findings.push(...headerFindings(root.headers));
 const cors=await run("/","OPTIONS",{
  "user-agent":"ARYANZZ-Authorized-Assessment/1.0",
  "origin":ORIGIN_PROBE,
  "access-control-request-method":"GET",
  "access-control-request-headers":"authorization,content-type"
 });
 if(cors?.headers){
  const allowOrigin=cors.headers.get("access-control-allow-origin");
  const allowCredentials=(cors.headers.get("access-control-allow-credentials")||"").toLowerCase()==="true";
  const allowMethods=(cors.headers.get("access-control-allow-methods")||"").toUpperCase().split(/[,\s]+/).filter(Boolean);
  if(allowOrigin==="*"&&allowCredentials)findings.push({severity:"medium",message:"CORS mengirim wildcard origin bersama credentials=true; konfigurasi ini tidak valid untuk browser dan perlu ditinjau."});
  else if(allowOrigin===ORIGIN_PROBE&&allowCredentials)findings.push({severity:"high",message:"CORS memantulkan origin uji yang tidak tepercaya bersama credentials=true. Tinjau validasi Origin dan kebijakan kredensial."});
  else if(allowOrigin==="*")findings.push({severity:"low",message:"CORS mengizinkan semua origin (*). Pastikan endpoint hanya mengekspos data publik."});
  if(allowMethods.some(m=>["TRACE","CONNECT","PUT","DELETE"].includes(m)))findings.push({severity:"medium",message:"Header CORS mengiklankan metode sensitif: "+allowMethods.filter(m=>["TRACE","CONNECT","PUT","DELETE"].includes(m)).join(", ")+". Pastikan metode tersebut memang diperlukan dan terotorisasi."});
 }
 for(const [path,label] of SAFE_PATHS){
  const result=await run(path,"GET",{"user-agent":"ARYANZZ-Authorized-Assessment/1.0","accept":"application/json,text/plain,*/*"});
  if(result?.status===200){
   const severity=/openapi|swagger/i.test(path)?"medium":"low";
   findings.push({severity,message:"Endpoint publik terdeteksi: "+label+" ("+path+") merespons HTTP 200. Pastikan isinya memang ditujukan untuk publik."});
  }
 }
 if(!findings.length)findings.push({severity:"low",message:"Tidak ditemukan indikator umum dari pemeriksaan HTTP terbatas ini. Hasil bukan jaminan bebas kerentanan."});
 const score=severityScore(findings);
 const risk=score>=7?"TINGGI":score>=4?"SEDANG":"RENDAH";
 return {
  ok:true,
  title:"ARYANZZ Authorized Red Team — Web Assessment",
  target:target.host,
  risk,score,
  findings,
  observations,
  requestsMade,
  requestBudget:MAX_REQUESTS,
  scope:"Exact allowlisted hostname; HTTPS only; HEAD/GET/OPTIONS; redirects not followed",
  limitations:["Pemeriksaan HTTP non-destruktif; tidak menguji login, payload exploit, atau membaca isi endpoint.","Temuan perlu verifikasi manual; tidak ada jaminan keamanan."]
 };
}
function help(){
 return "🎯 ARYANZZ Authorized Red Team\n\nSebelum scan, set Worker variable ARYANZZ_REDTEAM_ALLOWED_HOSTS dengan hostname milikmu yang diizinkan, dipisahkan koma.\n\nContoh:\n/redteam scan {\"url\":\"https://app.domainmu.com\"}\n\nScan aktif mengirim maksimal 9 request HTTPS HEAD/GET/OPTIONS ke hostname yang persis cocok dengan allowlist. Redirect tidak diikuti. Tidak ada login, brute-force, exploit payload, atau pengambilan data.";
}
export async function runAuthorizedRedTeamCommand(message,env={},fetchImpl=globalThis.fetch){
 const input=String(message||"").trim();
 if(!/^\/redteam(?:\s|$)/i.test(input))return null;
 const match=input.match(/^\/redteam(?:\s+([a-z0-9_-]+))?(?:\s+([\s\S]*))?$/i);
 if(!match)return {tool:"redteam_help",answer:help()};
 const action=String(match[1]||"help").toLowerCase();
 if(action==="help"||action==="tools")return {tool:"redteam_help",answer:help()};
 if(action!=="scan")return {tool:action,answer:"Aksi tidak dikenal. Ketik /redteam help untuk panduan."};
 if(!match[2]||match[2].length>6000)return {tool:"redteam_scan",answer:"Masukkan objek JSON berisi URL target. Ketik /redteam help untuk contoh."};
 let args;
 try{args=JSON.parse(match[2]);}catch{return {tool:"redteam_scan",answer:"Format JSON tidak valid."};}
 const result=await runAuthorizedRedTeamAssessment(args,env,fetchImpl);
 if(!result.ok)return {tool:"redteam_scan",answer:"⛔ "+result.error};
 const lines=["🎯 "+result.title,"Target: "+result.target,"Risiko: "+result.risk+" (skor heuristik "+result.score+"/10)","Request: "+result.requestsMade+"/"+result.requestBudget,""];
 for(const item of result.findings)lines.push((item.severity==="high"?"🔴":item.severity==="medium"?"🟠":"🟢")+" "+item.message);
 lines.push("","Ruang lingkup: "+result.scope,"Catatan: "+result.limitations.join(" "));
 return {tool:"redteam_scan",answer:lines.join("\n"),result};
}
