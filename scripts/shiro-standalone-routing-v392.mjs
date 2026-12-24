/**
 * Standalone Shiro Worker v392 routing patch. This is the source patch and
 * regression fixture for the Cloudflare-managed standalone worker, not a
 * replacement UI or deployment of the Downloader worker.
 *
 * Run `node scripts/shiro-standalone-routing-v392.mjs --self-test`.
 * Cloudflare staging uses the same functions inserted into server and composer.
 * The production source must be the actively deployed revision, not the most
 * recently uploaded version. No credentials or provider calls in this file.
 */
function projectBuildIntent(text){
 const s=String(text||'').normalize('NFKC').trim().replace(/^(?:(?:tolong|coba|please|woy|dong|mohon|bantu(?:\s+(?:aku|saya|gue|gw))?|(?:aku|saya|gue|gw)\s+(?:mau|ingin|pengen|pengin)|(?:(?:kamu|anda|lu|lo|kmu|km)\s+)?(?:bisa(?:kah)?|boleh(?:kah)?)\s*(?:(?:gak|ga|nggak|ngga|enggak|kagak|tidak)\s*)?(?:sih\s+)?(?:(?:kamu|anda|lu|lo|kmu|km)\s+)?|(?:can|could|would)\s+you)\s*[,.:!?-]*\s*)+/i,'');
 if(!s||s.length>10000||/^(?:jangan|ga(?:k)?\s+usah|nggak\s+usah|tidak\s+perlu|bukan|don't|do not|how|cara|jelaskan|apa|apakah|kenapa|mengapa|gimana(?:\s+cara)?|bagaimana(?:\s+cara)?)\b/i.test(s))return false;
 const m=/^(?:buat(?:kan|in)?|bikin(?:kan|in)?|bangun|kembangkan|generate|develop|create|build|make|rancang\s+dan\s+buat|kerjakan)\b\s*(?:untuk\s+)?(?:aku|saya|gue|gw|me)?\s*/i.exec(s);
 if(!m)return false;
 const task=s.slice(m[0].length);
 if(/^(?:ide|konsep|rencana|rancangan|tutorial|langkah|prompt|storyboard|daftar|penjelasan|gambar|ilustrasi|poster|logo|artikel|esai|essay|laporan|surat|ringkasan|terjemahan|pantun|puisi|video|animasi|musik|lagu|contoh\s+(?:prompt|pertanyaan)|how\s+to)\b/i.test(task))return typeof shiroEngineProjectIntent==='function'&&shiroEngineProjectIntent(s)&&!/^(?:ide|konsep|rencana|rancangan|tutorial|langkah|prompt|storyboard|daftar|penjelasan|contoh\s+(?:prompt|pertanyaan)|how\s+to)\b/i.test(task);
 if(typeof shiroEngineProjectIntent==='function'&&shiroEngineProjectIntent(s))return true;
 return /\b(?:game|gim|permainan|map|peta|arena|aplikasi|software|proyek|project|website|web app|aplikasi web|web|app|situs|landing page|portofolio|portfolio|dashboard|dasbor|alat web|tools? web|kalkulator|backend|frontend|fullstack|full.stack|microservice|simulator|engine|roblox|unity|unreal|godot|apk|aab|aplikasi android|android app|mobile app|react native|flutter|program)\b/i.test(task)||/\b(?:multi.file|banyak berkas|beberapa file|proyek lengkap)\b/i.test(task);
}
function craftNormalize(text){
 return String(text||'').normalize('NFKC').trim().replace(/^(?:(?:tolong|coba|please|woy|dong|mohon|bantu(?:\s+(?:aku|saya|gue|gw))?|(?:aku|saya|gue|gw)\s+(?:mau|ingin|pengen|pengin)|(?:(?:kamu|anda|lu|lo|kmu|km)\s+)?(?:bisa(?:kah)?|boleh(?:kah)?)\s*(?:(?:gak|ga|nggak|ngga|enggak|kagak|tidak)\s*)?(?:sih\s+)?(?:(?:kamu|anda|lu|lo|kmu|km)\s+)?|(?:can|could|would)\s+you)\s*[,.:!?-]*\s*)+/i,'').replace(/^(?:rancang|ciptakan|kreasikan|recreate|remake)\s+(?=(?:sebuah\s+)?(?:website|situs|web|aplikasi|app|game|gim|permainan|proyek|map|peta)\b)/i,'buat ').replace(/^((?:buat(?:kan|in)?|bikin(?:kan|in)?|bangun|create|develop)\s+(?:aku\s+)?(?:sebuah\s+)?)(?:situs web|situs|web|landing page)\b/i,'$1website');
}
function shiroDomainIntent(text){
 const s=String(text||'').normalize('NFKC').trim().toLowerCase().replace(/[\x60]{3}[\s\S]*?[\x60]{3}/g,' ');
 if(/^(?:(?:tolong|coba|please|bantu(?: aku| saya)?)\s+)*(?:terjemah(?:kan)?|translate|artikan|apa arti)\b/i.test(s))return 'translation';
 if(projectBuildIntent(s)||/\b(?:debug|refaktor|refactor|perbaiki|fix|implement|implementasi|review|tulis(?:kan)?)\b[\s\S]{0,120}\b(?:kode|program|script|skrip|fungsi|javascript|typescript|python|java|sql|website|backend|frontend|api|repository|github|roblox|unity|unreal)\b/i.test(s))return 'coding';
 if(/\b(?:cybersecurity|cyber security|security audit|threat model|vulnerability|penetration test|infosec|keamanan siber|xss|sql injection)\b/i.test(s))return 'security';
 if(/\b(?:kesehatan|health|medis|medical|klinis|clinical|penyakit|gejala|obat|dokter|rumah sakit|hospital|nutrition|nutrisi|diagnosis)\b/i.test(s))return 'health';
 if(/\b(?:ketenagakerjaan|human resources|human resource|hr|hrd|sumber daya manusia|sdm|karyawan|pekerja|resign|pkwt|phk|rekrutmen|payroll|hubungan industrial|industrial relations)\b/i.test(s))return 'hr';
 if(/\b(?:kebijakan publik|public policy|pemerintah|pemerintahan|layanan publik|pelayanan publik|apbn|apbd|program pemerintah|government)\b/i.test(s))return 'public_policy';
 if(/\b(?:hukum|legal|kontrak|perjanjian|undang-undang|uu|pasal|perkara|putusan|sengketa|lawfirm|advokat|lawyer|litigasi)\b/i.test(s))return 'law';
 if(/\b(?:translation|translate|terjemahan|terjemah|localization|lokalisasi|alih bahasa)\b/i.test(s))return 'translation';
 if(/\b(?:project management|manajemen proyek|roadmap|prd|product management|product strategy|product backlog|sprint|milestone|acceptance criteria)\b/i.test(s))return 'product';
 if(/\b(?:mcp|agentic|multi-agent|multi agent|tool calling|tool use|ai agent|agen ai|orchestration|workflow automation|otomasi workflow)\b/i.test(s))return 'ai_agents';
 if(/\b(?:cloudflare|supabase|vercel|cloud architecture|cloud infrastructure|infrastruktur cloud|devops|deployment|deploy|serverless|tunnel|workers ai|vpc)\b/i.test(s))return 'cloud';
 if(/\b(?:coding|programming|program|kode|website|web app|backend|frontend|api|debug|bug|repository|github|python|javascript|typescript|java|sql|database|roblox|unity|unreal|godot)\b/i.test(s))return 'coding';
 if(/\b(?:csv|excel|spreadsheet|dataset|statistik|statistika|analisis data|data analysis|regresi|regression|forecast|peramalan|pivot|dashboard|akuntansi data|data engineering|etl)\b/i.test(s))return 'data';
 if(/\b(?:riset|penelitian|jurnal|paper|literatur|referensi|sumber ilmiah|research|study|scientific|academic|investigasi)\b/i.test(s))return 'research';
 if(/\b(?:keuangan|finance|investasi|saham|obligasi|portofolio|pajak|budget|anggaran|arus kas|cash flow|akuntansi|accounting)\b/i.test(s))return 'finance';
 if(/\b(?:marketing|pemasaran|seo|growth|iklan|ads|kampanye|campaign|content marketing|digital marketing|social media|media sosial)\b/i.test(s))return 'marketing';
 if(/\b(?:bisnis|business|usaha|startup|sales|penjualan|ecommerce|e-commerce|shopify|shopee|tiktok shop|operasional|sop|supply chain|logistik)\b/i.test(s))return 'business';
 if(/\b(?:sains|science|fisika|kimia|biologi|engineering|robotika|elektronika|mekanika|geologi|manufaktur|manufacturing)\b/i.test(s))return 'science';
 if(/\b(?:belajar|pelajaran|soal|latihan|ujian|matematika|sekolah|siswa|mahasiswa|kurikulum|tutor|education|teaching|study guide)\b/i.test(s))return 'education';
 if(/\b(?:desain|design|poster|gambar|image|video|audio|musik|animasi|3d|blender|render|logo|branding|fotografi|storyboard|creative)\b/i.test(s))return 'creative';
 return 'general';
}
function shiroUsageLimit(env){const raw=env.SHIRO_DAILY_TOKEN_LIMIT;if(typeof raw==="string"&&raw.trim()==="0"||raw===0)return 0;const n=Number(raw);return Number.isSafeInteger(n)&&n>=1000&&n<=30000000?n:50000;}
export {projectBuildIntent,craftNormalize,shiroDomainIntent,shiroUsageLimit};

export function patchStagingWorkerV62(source){
 let src=String(source);
 function once(a,b){if(src.split(a).length!==2)throw Error("Unexpected source anchor: "+a.slice(0,100));src=src.replace(a,()=>b);}
 function fn(name,body){const a='\nfunction '+name+'(text){',i=src.indexOf(a),end=src.indexOf('\n}',i+a.length);if(i<0||end<0||src.indexOf(a,i+a.length)!==-1)throw Error("Unexpected function anchor: "+name);src=src.slice(0,i+1)+body+src.slice(end+2);}
 fn('projectBuildIntent',projectBuildIntent.toString());
 fn('shiroDomainIntent',shiroDomainIntent.toString());
 once('function shiroUsageLimit(env){const n=Number(env.SHIRO_DAILY_TOKEN_LIMIT);return Number.isSafeInteger(n)&&n>=1000&&n<=30000000?n:50000;}',shiroUsageLimit.toString());
 once('if(env.SHIRO_PREMIUM_ENABLED!=="true"||!/^supabase_[a-f0-9-]{36}$/.test(owner||""))return base;','if(standard===0||env.SHIRO_PREMIUM_ENABLED!=="true"||!/^supabase_[a-f0-9-]{36}$/.test(owner||""))return base;');
 once('const now=Date.now(),access=await shiroAccessPolicy(env,owner),limit=access.limit,initial=Date.parse(shiroUsageDay()+"T00:00:00+07:00");','const now=Date.now(),access=await shiroAccessPolicy(env,owner),limit=access.limit,initial=Date.parse(shiroUsageDay()+"T00:00:00+07:00");\n if(limit===0)return {owner,started:initial,lockedUntil:0,used:0,reserved:0,limit,now,access};');
 once('async function shiroReserveUsageForOwner(env,base,params,freeChat=false){\n const db=env.SHIRO_TASK_DB;', 'async function shiroReserveUsageForOwner(env,base,params,freeChat=false){\n if(shiroUsageLimit(env)===0)throw Error("usage_limit");\n const db=env.SHIRO_TASK_DB;');
 once('release:"shiro-345",promptGuard:', 'release:"shiro-392",naturalTaskRouting:true,promptGuard:');
 once('creditPolicy:{limit:100000,cooldownHours:5,sharedProviders:true}','creditPolicy:{limit:shiroUsageLimit(env),cooldownHours:5,sharedProviders:true}');
 once(' const file=served.get(path);',' let file=served.get(path);\n if(file&&path==="/shiro.js"){const apply=(value,name,replacement)=>{const needle="function "+name+"(text){",a=value.indexOf(needle),b=value.indexOf("\\n}",a+needle.length);if(a<0||b<0||value.indexOf(needle,a+needle.length)>=0)return value;return value.slice(0,a)+replacement+value.slice(b+2);};file=[apply(apply(file[0],"projectBuildIntent",'+JSON.stringify(projectBuildIntent.toString())+'),"craftNormalize",'+JSON.stringify(craftNormalize.toString())+'),file[1]];}\n if(file&&path==="/"){file=[file[0].replace(/\\/shiro\\.js\\?v=[^"\\x27\\s>]+/, "/shiro.js?v=natural-route-392"),file[1]];}');
 return src;
}

if(typeof process!=='undefined'&&process.argv.includes('--self-test')){
 const cases=[
  [
    "bisa ga kamu buat website buat aku",
    true
  ],
  [
    "tolong bikinin aplikasi android cuaca",
    true
  ],
  [
    "bisa nggak lu bikin game roblox memancing?",
    true
  ],
  [
    "please create a mobile app",
    true
  ],
  [
    "can you build a dashboard?",
    true
  ],
  [
    "aku pengen bikin website toko",
    true
  ],
  [
    "saya mau bikin program python",
    true
  ],
  [
    "buatkan ide game roblox",
    false
  ],
  [
    "jelaskan cara buat website",
    false
  ],
  [
    "jangan buat aplikasi android",
    false
  ],
  [
    "ga usah buat website",
    false
  ],
  [
    "tolong bikin tutorial website",
    false
  ],
  [
    "buatkan gambar pada website",
    false
  ],
  [
    "buat logo game",
    false
  ],
  [
    "buatkan proyek lengkap 20 file",
    true
  ],
  [
    "buat website kesehatan untuk klinik",
    true
  ],
  [
    "tolong terjemahkan diagnosis dokter ini ke bahasa Inggris",
    false
  ],
  [
    "HRD minta hitung payroll",
    false
  ],
  [
    "cek ancaman cyber security",
    false
  ],
  [
    "cara atur Cloudflare Tunnel",
    false
  ],
  [
    "bantu analisis csv penjualan",
    false
  ],
  [
    "apa ini gejala penyakit",
    false
  ],
  [
    "jelaskan mitigasi risiko investasi saham",
    false
  ],
  [
    "kamu bisa ga sih bikin game Roblox",
    true
  ],
  [
    "bisa ga kamu buat website toko dengan 4 halaman?",
    true
  ],
  [
    "mohon buat aplikasi android",
    true
  ],
  [
    "buat app android",
    true
  ],
  [
    "tolong jangan buat website",
    false
  ],
  [
    "could you create a website?",
    true
  ]
];
 const domainCases=[
  [
    "bisa ga kamu buat website buat aku",
    true,
    "coding"
  ],
  [
    "tolong bikinin aplikasi android cuaca",
    true,
    "coding"
  ],
  [
    "bisa nggak lu bikin game roblox memancing?",
    true,
    "coding"
  ],
  [
    "please create a mobile app",
    true,
    "coding"
  ],
  [
    "can you build a dashboard?",
    true,
    "coding"
  ],
  [
    "aku pengen bikin website toko",
    true,
    "coding"
  ],
  [
    "saya mau bikin program python",
    true,
    "coding"
  ],
  [
    "buatkan ide game roblox",
    false,
    "coding"
  ],
  [
    "jelaskan cara buat website",
    false,
    "coding"
  ],
  [
    "jangan buat aplikasi android",
    false,
    "general"
  ],
  [
    "ga usah buat website",
    false,
    "coding"
  ],
  [
    "tolong bikin tutorial website",
    false,
    "coding"
  ],
  [
    "buatkan gambar pada website",
    false,
    "coding"
  ],
  [
    "buat logo game",
    false,
    "creative"
  ],
  [
    "buatkan proyek lengkap 20 file",
    true,
    "coding"
  ],
  [
    "buat website kesehatan untuk klinik",
    true,
    "coding"
  ],
  [
    "tolong terjemahkan diagnosis dokter ini ke bahasa Inggris",
    false,
    "translation"
  ],
  [
    "HRD minta hitung payroll",
    false,
    "hr"
  ],
  [
    "cek ancaman cyber security",
    false,
    "security"
  ],
  [
    "cara atur Cloudflare Tunnel",
    false,
    "cloud"
  ],
  [
    "bantu analisis csv penjualan",
    false,
    "data"
  ],
  [
    "apa ini gejala penyakit",
    false,
    "health"
  ],
  [
    "jelaskan mitigasi risiko investasi saham",
    false,
    "finance"
  ]
];
 const limitCases=[[undefined,50000],["",50000],["0",0],[0,0],[" 0 ",0],["100000",100000],["1000",1000],["30000000",30000000],["-1",50000],["junk",50000],["30000001",50000]];
 const failures=[];
 for(const [q,want] of cases){if(projectBuildIntent(q)!==want||projectBuildIntent(craftNormalize(q))!==want)failures.push(q);}
 for(const [q,,want] of domainCases){if(shiroDomainIntent(q)!==want)failures.push(q);}
 for(const [v,want] of limitCases){if(shiroUsageLimit({SHIRO_DAILY_TOKEN_LIMIT:v})!==want)failures.push("limit "+String(v));}
 if(failures.length)throw Error(JSON.stringify(failures));
 console.log("PASS: "+cases.length+" direct/normalized project cases, "+domainCases.length+" domain cases, "+limitCases.length+" usage limit cases (no inference).");
}
