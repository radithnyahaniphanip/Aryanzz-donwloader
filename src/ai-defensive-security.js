/* ARYANZZ AI — defensive security utilities.
 * Pure, bounded analysis of user-supplied or synthetic data only.
 * No account access, credential collection, network scanning, persistence,
 * key capture, replication, transfer, or interaction with third-party services.
 */
const MAX_ITEMS=250;
const clamp=(value,min,max,fallback)=>Number.isFinite(Number(value))?Math.max(min,Math.min(max,Math.floor(Number(value)))):fallback;
const list=value=>Array.isArray(value)?value.slice(0,MAX_ITEMS):[];
const object=value=>value&&typeof value==="object"&&!Array.isArray(value)?value:{};
const clean=value=>String(value??"").replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,160);
const yes=value=>value===true||value===1||value==="true";
const bytes=value=>Math.max(0,Math.min(Number.MAX_SAFE_INTEGER,Number(value)||0));
const riskLabel=score=>score>=7?"TINGGI":score>=4?"SEDANG":"RENDAH";
const report=(title,findings=[],facts={})=>{
 const score=Math.min(10,findings.reduce((n,item)=>n+(item.severity==="high"?3:item.severity==="medium"?2:1),0));
 return {title,risk:riskLabel(score),score,findings, facts};
};
const knownPorts={
 22:"SSH / administrasi jarak jauh",23:"Telnet tanpa enkripsi",3389:"Remote Desktop",3306:"MySQL",
 5432:"PostgreSQL",6379:"Redis",27017:"MongoDB",9200:"Elasticsearch",11211:"Memcached"
};

export const DEFENSIVE_SECURITY_TOOLS=Object.freeze([
 {name:"payment_fraud_audit",label:"Audit risiko transaksi",description:"Menilai pola transaksi contoh atau data yang sudah dianonimkan; tidak mengakses rekening atau dompet digital."},
 {name:"account_takeover_audit",label:"Audit risiko pengambilalihan akun",description:"Menganalisis log autentikasi yang disediakan pengguna untuk mendeteksi percobaan login dan pemulihan akun yang mencurigakan."},
 {name:"sim_swap_risk_audit",label:"Audit indikasi SIM-swap",description:"Mengevaluasi indikator yang dilaporkan pengguna; tidak menyadap SMS, OTP, atau jaringan operator."},
 {name:"bruteforce_simulation",label:"Simulasi perlindungan brute-force",description:"Mensimulasikan rate-limit pada data sintetis, bukan mencoba kata sandi atau akun nyata."},
 {name:"keylogger_exposure_audit",label:"Audit paparan keylogger",description:"Menilai daftar ekstensi dan izin browser yang diberikan; tidak merekam ketikan."},
 {name:"network_posture_audit",label:"Audit konfigurasi jaringan",description:"Menilai konfigurasi port dan layanan yang diberikan; tidak memindai IP atau perangkat."},
 {name:"persistence_indicator_audit",label:"Audit indikator persistensi malware",description:"Menandai entri startup atau cron yang mencurigakan dari daftar yang diberikan; tidak memasang persistensi."},
 {name:"worm_spread_simulation",label:"Simulasi penyebaran worm",description:"Simulasi matematis pada populasi sintetis untuk menguji strategi isolasi; tidak mereplikasi file."},
 {name:"exfiltration_risk_audit",label:"Audit risiko eksfiltrasi data",description:"Menilai metadata transfer yang diberikan dan menandai tujuan atau volume yang tidak wajar; tidak mengirim data."},
 {name:"phishing_url_audit",label:"Audit risiko URL phishing",description:"Memeriksa pola URL secara lokal tanpa membuka atau mengunjungi situs."}
]);

function paymentFraudAudit(args){
 const tx=list(args.transactions),threshold=clamp(args.highValueThreshold,1000,1e12,5000000),seen=new Set(),findings=[];
 let high=0,duplicates=0;
 for(const item of tx){
  const t=object(item),id=clean(t.id),amount=bytes(t.amount),merchant=clean(t.merchant).toLowerCase();
  if(amount>=threshold)high++;
  if(id){if(seen.has(id))duplicates++;seen.add(id);}
 }
 if(duplicates)findings.push({severity:"high",message:duplicates+" ID transaksi berulang terdeteksi."});
 if(high)findings.push({severity:"medium",message:high+" transaksi melewati ambang nominal yang ditentukan."});
 const byKey=new Map();
 for(const item of tx){
  const t=object(item),merchant=clean(t.merchant).toLowerCase(),amount=bytes(t.amount);
  const stamp=Date.parse(t.timestamp||"");
  if(!merchant||!amount||!Number.isFinite(stamp))continue;
  const key=merchant+"|"+amount,prev=byKey.get(key);
  if(prev!==undefined&&Math.abs(stamp-prev)<=120000){findings.push({severity:"medium",message:"Transaksi nominal sama pada merchant yang sama terjadi dalam rentang dua menit."});break;}
  byKey.set(key,stamp);
 }
 if(!tx.length)findings.push({severity:"low",message:"Belum ada data transaksi contoh untuk dianalisis."});
 if(tx.length&&!findings.length)findings.push({severity:"low",message:"Tidak ditemukan pola anomali sederhana pada data yang diberikan; ini bukan bukti transaksi aman."});
 return report("Audit risiko transaksi",findings,{transactionsReviewed:tx.length,highValueCount:high,duplicateIdCount:duplicates,source:"data pengguna; tanpa akses bank/e-wallet"});
}
function accountTakeoverAudit(args){
 const events=list(args.events),groups=new Map(),findings=[];
 for(const raw of events){
  const e=object(raw),actor=clean(e.account||e.actor||"akun-anonim").slice(0,40),type=clean(e.type).toLowerCase();
  const g=groups.get(actor)||{failed:0,success:0,reset:0,newDevice:0,otp:0};
  if(/fail|denied|invalid_password/.test(type))g.failed++;
  if(/login_success|success/.test(type))g.success++;
  if(/password_reset|recovery/.test(type))g.reset++;
  if(/new_device|unknown_device/.test(type))g.newDevice++;
  if(/otp_request|otp_failed/.test(type))g.otp++;
  groups.set(actor,g);
 }
 let suspicious=0;
 for(const g of groups.values()){
  if(g.failed>=5){suspicious++;findings.push({severity:"high",message:"Lima atau lebih kegagalan login pada satu akun."});}
  if(g.failed>=3&&g.success>0){suspicious++;findings.push({severity:"high",message:"Login berhasil tercatat setelah beberapa kegagalan autentikasi."});}
  if(g.reset>0&&g.newDevice>0){suspicious++;findings.push({severity:"medium",message:"Pemulihan kata sandi berdekatan dengan perangkat baru; verifikasi pemilik akun."});}
  if(g.otp>=5){suspicious++;findings.push({severity:"medium",message:"Permintaan atau kegagalan OTP berulang."});}
 }
 if(!events.length)findings.push({severity:"low",message:"Tidak ada log autentikasi yang diberikan."});
 if(events.length&&!findings.length)findings.push({severity:"low",message:"Tidak ada pola pengambilalihan sederhana yang terdeteksi; tetap gunakan MFA dan notifikasi login."});
 return report("Audit risiko pengambilalihan akun",findings,{eventsReviewed:events.length,accountsReviewed:groups.size,indicators:suspicious});
}
function simSwapRiskAudit(args){
 const s=object(args.signals||args),checks=[
  ["numberPortOut","Ada permintaan pemindahan nomor ke operator/SIM lain."],
  ["carrierChange","Ada perubahan operator atau SIM yang tidak dikenal."],
  ["suddenSignalLoss","Sinyal seluler hilang mendadak tanpa alasan yang jelas."],
  ["unexpectedOtp","Ada OTP atau permintaan reset yang tidak diminta."],
  ["accountRecovery","Ada pemberitahuan pemulihan akun yang tidak dilakukan pengguna."]
 ];
 const active=checks.filter(([key])=>yes(s[key]));
 const findings=active.map(([,message])=>({severity:active.length>=2?"high":"medium",message}));
 if(!findings.length)findings.push({severity:"low",message:"Tidak ada indikator yang dipilih. Jika sinyal hilang atau OTP datang tanpa diminta, hubungi operator melalui kanal resmi."});
 return report("Audit indikasi SIM-swap",findings,{signalsChecked:checks.length,indicatorsFound:active.length,action:"Hubungi operator dan bank melalui nomor resmi; amankan akun dari perangkat tepercaya."});
}
function bruteForceSimulation(args){
 const attempts=clamp(args.attempts,0,1000000,0),threshold=clamp(args.threshold,1,1000,5),windowSeconds=clamp(args.windowSeconds,1,86400,300);
 const blocked=attempts>threshold;
 const findings=[{severity:blocked?"high":"low",message:blocked
  ?"Rate-limit simulasi memblokir percobaan setelah "+threshold+" kegagalan dalam "+windowSeconds+" detik."
  :"Jumlah percobaan masih di bawah ambang simulasi; pastikan sistem tetap menerapkan jeda dan MFA."}];
 return report("Simulasi rate-limit brute-force",findings,{syntheticAttempts:attempts,threshold,windowSeconds,blocked,blockedAtAttempt:blocked?threshold+1:null,realAccountTested:false});
}
function keyloggerExposureAudit(args){
 const extensions=list(args.extensions),findings=[];
 const risky=/(?:<all_urls>|all_urls|clipboard|keyboard|debugger|webrequest|native_messaging|tabs)/i;
 let flagged=0;
 for(const raw of extensions){
  const e=object(raw),permissions=Array.isArray(e.permissions)?e.permissions.map(clean):[clean(e.permissions)];
  if(permissions.some(p=>risky.test(p))){flagged++;findings.push({severity:"medium",message:"Ekstensi "+(clean(e.name)||"tanpa nama")+" meminta izin browser yang luas atau sensitif; tinjau penerbit dan kebutuhan izinnya."});}
 }
 if(!extensions.length)findings.push({severity:"low",message:"Berikan daftar ekstensi yang sudah disanitasi untuk pemeriksaan izin."});
 if(extensions.length&&!flagged)findings.push({severity:"low",message:"Tidak ada izin berisiko tinggi sederhana yang terdeteksi pada daftar ini."});
 return report("Audit paparan keylogger/ekstensi",findings,{extensionsReviewed:extensions.length,flagged,keystrokesRecorded:false});
}
function networkPostureAudit(args){
 const ports=list(args.ports),findings=[];let exposed=0;
 for(const raw of ports){
  const p=object(raw),port=clamp(p.port,1,65535,0),isPublic=yes(p.public);
  if(isPublic&&knownPorts[port]){exposed++;findings.push({severity:"high",message:"Port publik "+port+" ("+knownPorts[port]+") perlu dibatasi dengan firewall/VPN dan autentikasi kuat."});}
 }
 if(!ports.length)findings.push({severity:"low",message:"Berikan konfigurasi port/layanan milik sendiri; modul tidak melakukan pemindaian jaringan."});
 if(ports.length&&!exposed)findings.push({severity:"low",message:"Tidak ada port administrasi/database yang dikenal terpapar publik pada data yang diberikan."});
 return report("Audit konfigurasi jaringan",findings,{portsReviewed:ports.length,knownSensitivePortsExposed:exposed,networkScanned:false});
}
function persistenceIndicatorAudit(args){
 const entries=list(args.startupEntries),findings=[];
 const suspicious=/(?:\\temp\\|\\appdata\\roaming\\|\\startup\\|\/tmp\/|\/var\/tmp\/|\/etc\/cron|\/etc\/systemd|powershell.{0,30}-enc|wscript|cscript|rundll32|regsvr32)/i;
 let flagged=0;
 for(const raw of entries){
  const value=clean(typeof raw==="string"?raw:object(raw).path||object(raw).command);
  if(suspicious.test(value)){flagged++;findings.push({severity:"medium",message:"Entri startup/cron perlu diverifikasi: "+value.slice(0,90)});}
 }
 if(!entries.length)findings.push({severity:"low",message:"Berikan daftar startup atau cron yang sudah disanitasi untuk dianalisis."});
 if(entries.length&&!flagged)findings.push({severity:"low",message:"Tidak ada pola persistensi umum yang terdeteksi pada daftar ini."});
 return report("Audit indikator persistensi malware",findings,{entriesReviewed:entries.length,flagged,systemModified:false});
}
function wormSpreadSimulation(args){
 const population=clamp(args.population,1,100000,100),initial=clamp(args.initialCompromised,1,population,1);
 const contacts=clamp(args.contactsPerRound,1,100,3),rounds=clamp(args.rounds,1,20,5);
 let compromised=initial;const history=[{round:0,compromised}];
 for(let round=1;round<=rounds;round++){
  const remaining=population-compromised;if(!remaining)break;
  const newCases=Math.min(remaining,Math.floor(compromised*contacts*0.15));
  compromised+=newCases;history.push({round,compromised,newCases});
 }
 return report("Simulasi penyebaran pada populasi sintetis",[{severity:compromised/population>=0.5?"high":"medium",
  message:"Simulasi mencapai "+compromised+" dari "+population+" node. Uji isolasi jaringan, segmentasi, patching, dan pemulihan cadangan."}],
  {population,initialCompromised:initial,contactsPerRound:contacts,rounds:history.length-1,history,realDevicesContacted:false});
}
function exfiltrationRiskAudit(args){
 const transfers=list(args.transfers),findings=[];let flagged=0,total=0;
 for(const raw of transfers){
  const t=object(raw),size=bytes(t.bytes);total+=size;
  const unknown=!yes(t.destinationTrusted),sensitive=yes(t.sensitiveData),large=size>=50*1024*1024;
  if(unknown||sensitive||large){
   flagged++;findings.push({severity:sensitive||unknown?"high":"medium",
    message:"Transfer berisiko: "+(unknown?"tujuan belum tepercaya; ":"")+(sensitive?"data sensitif ditandai; ":"")+(large?"volume minimal 50 MB; ":"")+"periksa persetujuan dan kebutuhan bisnis."});
  }
 }
 if(!transfers.length)findings.push({severity:"low",message:"Tidak ada metadata transfer yang diberikan."});
 if(transfers.length&&!flagged)findings.push({severity:"low",message:"Tidak ditemukan indikator sederhana pada metadata transfer yang diberikan."});
 return report("Audit risiko eksfiltrasi data",findings,{transfersReviewed:transfers.length,flagged,totalBytes:total,dataSent:false});
}
function phishingUrlAudit(args){
 const raw=String(args.url||"").trim(),findings=[];
 if(!raw||raw.length>2048)return report("Audit risiko URL phishing",[{severity:"medium",message:"URL kosong atau terlalu panjang; masukkan satu URL yang ingin diperiksa."}],{urlOpened:false});
 let url;try{url=new URL(raw)}catch{return report("Audit risiko URL phishing",[{severity:"high",message:"Format URL tidak valid."}],{urlOpened:false});}
 const host=url.hostname.toLowerCase();
 if(url.protocol!=="https:")findings.push({severity:"medium",message:"URL tidak menggunakan HTTPS."});
 if(url.username||url.password)findings.push({severity:"high",message:"URL menyisipkan nama pengguna atau kata sandi sebelum host."});
 if(/^(?:\\d{1,3}\\.){3}\\d{1,3}$/.test(host)||host.startsWith("["))findings.push({severity:"high",message:"Host menggunakan alamat IP, bukan nama domain biasa."});
 if(host.startsWith("xn--")||host.split(".").some(part=>part.startsWith("xn--")))findings.push({severity:"medium",message:"Domain memakai punycode; periksa kemungkinan karakter yang menyerupai merek."});
 if(host.split(".").length>5)findings.push({severity:"low",message:"Domain memiliki banyak subdomain; pastikan domain registrasinya benar."});
 if(/login|verify|secure|account|wallet|bank|otp|password|support/i.test(url.pathname+" "+url.search))findings.push({severity:"low",message:"URL memuat kata terkait login atau akun; pastikan halaman memang berasal dari domain resmi."});
 if(!findings.length)findings.push({severity:"low",message:"Tidak ditemukan pola URL berisiko sederhana. Ini bukan verifikasi reputasi domain atau jaminan situs aman."});
 return report("Audit risiko URL phishing",findings,{hostname:host,protocol:url.protocol,urlOpened:false,remoteLookup:false});
}
export function runDefensiveSecurityTool(name,args={}){
 const input=object(args);
 switch(String(name||"").toLowerCase().replace(/-/g,"_")){
  case "payment_fraud_audit":return paymentFraudAudit(input);
  case "account_takeover_audit":return accountTakeoverAudit(input);
  case "sim_swap_risk_audit":return simSwapRiskAudit(input);
  case "bruteforce_simulation":return bruteForceSimulation(input);
  case "keylogger_exposure_audit":return keyloggerExposureAudit(input);
  case "network_posture_audit":return networkPostureAudit(input);
  case "persistence_indicator_audit":return persistenceIndicatorAudit(input);
  case "worm_spread_simulation":return wormSpreadSimulation(input);
  case "exfiltration_risk_audit":return exfiltrationRiskAudit(input);
  case "phishing_url_audit":return phishingUrlAudit(input);
  default:throw new Error("Modul keamanan defensif tidak dikenal.");
 }
}
function usage(){
 return "🛡️ ARYANZZ Defensive Security Lab\n\nModul: "+DEFENSIVE_SECURITY_TOOLS.map(x=>"- "+x.name+": "+x.description).join("\n")+
  "\n\nCara menjalankan di chat:\n/security phishing_url_audit {\"url\":\"https://contoh.com/login\"}\n/security bruteforce_simulation {\"attempts\":12,\"threshold\":5,\"windowSeconds\":300}\n/security network_posture_audit {\"ports\":[{\"port\":3389,\"public\":true}]}\n\nGunakan hanya data milik sendiri atau data contoh yang sudah dianonimkan. Tidak ada akses ke rekening, akun, OTP, perangkat, atau jaringan.";
}
export function runDefensiveSecurityCommand(message){
 const input=String(message||"").trim();
 if(!/^\\/security(?:\\s|$)/i.test(input))return null;
 const match=input.match(/^\\/security(?:\\s+([a-z0-9_-]+))?(?:\\s+([\\s\\S]*))?$/i);
 if(!match)return {tool:"help",answer:usage()};
 const name=String(match[1]||"help").toLowerCase();
 if(name==="help"||name==="tools")return {tool:"help",answer:usage()};
 let args={};
 try{args=match[2]?JSON.parse(match[2]):{};}catch{return {tool:name,answer:"Format JSON tidak valid. Ketik /security help untuk contoh."};}
 if(!args||typeof args!=="object"||Array.isArray(args))return {tool:name,answer:"Argumen harus berupa objek JSON. Ketik /security help untuk contoh."};
 if(match[2]&&match[2].length>12000)return {tool:name,answer:"Data terlalu besar. Batas input modul adalah 12.000 karakter."};
 try{
  const result=runDefensiveSecurityTool(name,args);
  const lines=["🛡️ "+result.title,"Risiko: "+result.risk+" (skor heuristik "+result.score+"/10)",""];
  for(const finding of result.findings)lines.push((finding.severity==="high"?"🔴":finding.severity==="medium"?"🟠":"🟢")+" "+finding.message);
  lines.push("","Ringkasan: "+JSON.stringify(result.facts),"","Catatan: analisis lokal berbasis data yang kamu berikan; bukan pemindaian langsung atau jaminan keamanan.");
  return {tool:name,answer:lines.join("\n"),result};
 }catch{return {tool:name,answer:"Modul tidak dikenal atau argumen tidak sesuai. Ketik /security help untuk daftar dan contoh."};}
}
