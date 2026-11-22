"use strict";
// ARYANZZ APK compiler — isolated Java/HTML/CSS/JS/Python-to-debug-APK worker.
// Never accept user Gradle scripts, shell commands or archive paths.
const http=require("node:http");
const fs=require("node:fs");
const path=require("node:path");
const os=require("node:os");
const crypto=require("node:crypto");
const {spawn,spawnSync}=require("node:child_process");
const {compileDirectWebview,available:directAvailable}=require("./direct-webview.cjs");
const fsp=fs.promises;
const PORT=Number(process.env.PORT||3000);
const KEY=String(process.env.ARYANZZ_APK_BUILD_TOKEN||"");
const JOB_ROOT=path.join(os.tmpdir(),"aryanzz-apk-jobs");
const jobs=new Map(),limits=new Map();
let running=false;
const queue=[];
fs.mkdirSync(JOB_ROOT,{recursive:true});
const ready=()=>KEY.length>=32&&fs.existsSync("/opt/android-sdk/platforms/android-35/android.jar")&&fs.existsSync("/opt/gradle/bin/gradle")&&directAvailable();
function json(res,status,data){
  const content=JSON.stringify(data);
  res.writeHead(status,{"Content-Type":"application/json;charset=utf-8","Content-Length":Buffer.byteLength(content),"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});
  res.end(content);
}
// Passwordless CI-to-Railway trust: validate GitHub's signed OIDC job identity
// before releasing only the APK compiler's bridge secret to that deployment job.
let jwks=null,jwksExpires=0;
async function verifyGitHubAction(jwt){
  if(typeof jwt!=="string"||jwt.length<120||jwt.length>18000)throw Error("OIDC token invalid");
  const pieces=jwt.split(".");
  if(pieces.length!==3||pieces.some(v=>!/^[A-Za-z0-9_-]+$/.test(v)))throw Error("OIDC token format invalid");
  const header=JSON.parse(Buffer.from(pieces[0],"base64url").toString("utf8"));
  const claims=JSON.parse(Buffer.from(pieces[1],"base64url").toString("utf8"));
  const now=Math.floor(Date.now()/1000);
  if(header.alg!=="RS256"||typeof header.kid!=="string")throw Error("OIDC signing algorithm not permitted");
  if(claims.iss!=="https://token.actions.githubusercontent.com"||
     claims.aud!=="aryanzz-apk-worker-sync"||
     claims.repository!=="radithnyahaniphanip/Aryanzz-donwloader"||
     claims.ref!=="refs/heads/main"||
     claims.workflow_ref!=="radithnyahaniphanip/Aryanzz-donwloader/.github/workflows/deploy-cloudflare.yml@refs/heads/main"||
     !["push","workflow_dispatch"].includes(claims.event_name))
     throw Error("GitHub job identity not permitted");
  if(!Number.isSafeInteger(claims.exp)||claims.exp<now-30||claims.exp>now+900||
     !Number.isSafeInteger(claims.iat)||claims.iat>now+60||
     (claims.nbf&&claims.nbf>now+60))
    throw Error("GitHub OIDC token expired or not yet valid");
  if(!jwks||Date.now()>jwksExpires){
    const response=await fetch("https://token.actions.githubusercontent.com/.well-known/jwks",{signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error("Cannot verify GitHub signing keys");
    const value=await response.json();
    if(!Array.isArray(value.keys)||value.keys.length>40)throw Error("GitHub signing key set invalid");
    jwks=value.keys;jwksExpires=Date.now()+20*60*1000;
  }
  const key=jwks.find(item=>item.kid===header.kid&&item.kty==="RSA"&&(!item.alg||item.alg==="RS256"));
  if(!key)throw Error("Untrusted GitHub OIDC key");
  const signed=Buffer.from(pieces[0]+"."+pieces[1]);
  const signature=Buffer.from(pieces[2],"base64url");
  if(!crypto.verify("RSA-SHA256",signed,crypto.createPublicKey({key,format:"jwk"}),signature))
    throw Error("GitHub OIDC signature rejected");
  return true;
}
function authorized(req){
  const given=String(req.headers["x-aryanzz-apk-token"]||"");
  if(KEY.length<32||given.length!==KEY.length)return false;
  return crypto.timingSafeEqual(Buffer.from(given),Buffer.from(KEY));
}
function throttle(req){
  const ip=String(req.headers["x-aryanzz-client-ip"]||req.socket.remoteAddress||"unknown").slice(0,100);
  const now=Date.now(),s=limits.get(ip);
  const next=!s||now-s.start>3600000?{start:now,count:1}:{start:s.start,count:s.count+1};
  limits.set(ip,next);
  if(limits.size>2000)for(const [key,item] of limits)if(now-item.start>3600000)limits.delete(key);
  return next.count>4;
}
const pairLimits=new Map();
function throttlePair(req){
  const ip=String(req.headers["x-forwarded-for"]||req.socket.remoteAddress||"unknown").split(",")[0].slice(0,100);
  const now=Date.now(),s=pairLimits.get(ip);
  const next=!s||now-s.start>600000?{start:now,count:1}:{start:s.start,count:s.count+1};
  pairLimits.set(ip,next);
  if(pairLimits.size>1000)for(const [key,item] of pairLimits)if(now-item.start>600000)pairLimits.delete(key);
  return next.count>30;
}
async function readJson(req){
  let size=0,parts=[];
  for await(const part of req){
    size+=part.length;if(size>720000)throw Error("Kode atau ikon terlalu besar.");
    parts.push(part);
  }
  return JSON.parse(Buffer.concat(parts).toString("utf8"));
}
function safe(data){
  const language=String(data.language||"").toLowerCase();
  const appName=String(data.appName||"").trim();
  const packageName=String(data.packageName||"").trim();
  const versionName=String(data.versionName||"").trim();
  const source=String(data.source||"");
  const versionCode=Number(data.versionCode),minSdk=Number(data.minSdk);
  if(!["html","javascript","css","java","python"].includes(language))throw Error("Bahasa belum didukung mesin Android.");
  if(appName.length<2||appName.length>40||/[<>&\x00-\x1f]/.test(appName))throw Error("Nama aplikasi tidak valid.");
  if(!/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/.test(packageName)||packageName.length>150)throw Error("Package name tidak valid.");
  if(!/^[A-Za-z0-9][A-Za-z0-9._-]{0,29}$/.test(versionName))throw Error("Versi APK tidak valid.");
  if(!Number.isInteger(versionCode)||versionCode<1||versionCode>2100000000)throw Error("Version code tidak valid.");
  if(!Number.isInteger(minSdk)||minSdk<23||minSdk>35)throw Error("Minimum Android SDK tidak valid.");
  if(!source.trim()||Buffer.byteLength(source)>250000)throw Error("Kode harus tersedia dan maksimal 250 KB.");
  if(language==="java"){
    if(!source.includes("package "+packageName+";")||!/public\s+class\s+MainActivity\b/.test(source))
      throw Error("Java wajib memiliki package sesuai pengaturan dan public class MainActivity.");
  }
  const icon=Buffer.from(String(data.iconBase64||""),"base64");
  if(icon.length<20||icon.length>200000||!icon.subarray(0,8).equals(Buffer.from("89504e470d0a1a0a","hex")))
    throw Error("Ikon APK harus PNG yang valid dan berukuran maksimal 200 KB.");
  return {language,appName,packageName,versionName,source,versionCode,minSdk,internet:!!data.internet,icon,brandingRemoved:data.brandingRemoved===true};
}
const xml=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
function stripBuilderBranding(markup){
  return markup.replace(/<style[^>]*>\s*\.aryanzz-credit\s*\{[^}]*\}\s*<\/style>/gi,"")
    .replace(/<small\b[^>]*class=["'][^"']*\baryanzz-credit\b[^"']*["'][^>]*>[\s\S]*?<\/small>/gi,"")
    .replace(/(?:©\s*)?Base\s+ARYANZZ\s+APK\s*(?:[•·]\s*)?/gi,"");
}
function page(data){
  const credit='<style>.aryanzz-credit{position:fixed;left:8px;bottom:8px;z-index:2147483647;font:10px sans-serif;background:#071629cf;color:#b6e6fb;padding:4px 7px;border-radius:5px;pointer-events:none}</style><small class="aryanzz-credit">Base ARYANZZ APK</small>';
  let html=data.source;
  if(data.language==="javascript")html='<!doctype html><html lang="id"><meta name="viewport" content="width=device-width, initial-scale=1"><body><script>'+html.replace(/<\/script/gi,"<\\/script")+'</script></body></html>';
  if(data.language==="css")html='<!doctype html><html lang="id"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+html.replace(/<\/style/gi,"<\\/style")+'</style><body><h1>ARYANZZ APP</h1></body></html>';
  if(data.brandingRemoved)return stripBuilderBranding(html);
  return /<\/body\s*>/i.test(html)?html.replace(/<\/body\s*>/i,credit+"</body>"):html+credit;
}
function javaFor(pkg){
  return "package "+pkg+";\n"+
    "import android.app.Activity;\nimport android.os.Bundle;\nimport android.webkit.WebView;\nimport android.webkit.WebViewClient;\n"+
    "public class MainActivity extends Activity {\n"+
    " @Override public void onCreate(Bundle saved) { super.onCreate(saved);"+
    " WebView view=new WebView(this);view.getSettings().setJavaScriptEnabled(true);"+
    " view.getSettings().setDomStorageEnabled(true);view.setWebViewClient(new WebViewClient());"+
    " setContentView(view);view.loadUrl(\"file:///android_asset/index.html\"); }\n}\n";
}

function pythonJavaFor(pkg,unbranded=false){
  return [
    "package "+pkg+";",
    "import android.app.Activity;",
    "import android.os.Bundle;",
    "import android.view.View;",
    "import android.widget.ScrollView;",
    "import android.widget.TextView;",
    "import android.widget.LinearLayout;",
    "import com.chaquo.python.Python;",
    "public class MainActivity extends Activity {",
    "  @Override public void onCreate(Bundle saved) {",
    "    super.onCreate(saved);",
    "    TextView output = new TextView(this);",
    "    output.setText(\"Memulai program Python…\");",
    "    output.setTextColor(0xffeef6ff);",
    "    output.setBackgroundColor(0xff08182c);",
    "    output.setTextSize(16);",
    "    output.setPadding(24,48,24,24);",
    "    LinearLayout column = new LinearLayout(this);",
    "    column.setOrientation(LinearLayout.VERTICAL);",
    "    column.setBackgroundColor(0xff08182c);",
    "    ScrollView scroll = new ScrollView(this);",
    "    scroll.addView(output);",
    "    column.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));",
    ...(unbranded?[]:[
    "    TextView footer = new TextView(this);",
    "    footer.setText(\"© Base ARYANZZ APK\");",
    "    footer.setTextSize(11);",
    "    footer.setPadding(14,6,14,6);",
    "    footer.setTextColor(0xffa2c8e0);",
    "    column.addView(footer,new LinearLayout.LayoutParams(-1,-2));"
    ]),
    "    setContentView(column);",
    "    new Thread(() -> {",
    "      try {",
    "        String text = Python.getInstance().getModule(\"aryanzz_runner\").callAttr(\"run\").toString();",
    "        runOnUiThread(() -> output.setText(text));",
    "      } catch (Throwable error) {",
    "        runOnUiThread(() -> output.setText(\"Python gagal dijalankan: \" + error.getMessage()));",
    "      }",
    "    }).start();",
    "  }",
    "}"
  ].join("\n");
}
function pythonRunner(source){
  const encoded=Buffer.from(source,"utf8").toString("base64");
  return [
    "import base64",
    "import contextlib",
    "import io",
    "import traceback",
    "",
    'USER_SOURCE = base64.b64decode("'+encoded+'").decode("utf-8")',
    "",
    "def run():",
    "    output = io.StringIO()",
    "    try:",
    "        with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):",
    '            exec(compile(USER_SOURCE, "<aryanzz-user-code>", "exec"), {"__name__": "__main__"})',
    "    except BaseException:",
    "        traceback.print_exc(file=output)",
    '    return output.getvalue() or "Program selesai tanpa output."',
    ""
  ].join("\n");
}
async function writeProject(dir,data){
  const manifest='<?xml version="1.0" encoding="utf-8"?>\n<manifest xmlns:android="http://schemas.android.com/apk/res/android">'+
    (data.internet?'<uses-permission android:name="android.permission.INTERNET"/>':'')+
    '<application '+(data.language==="python"?'android:name="com.chaquo.python.android.PyApplication" ':'')+'android:label="'+xml(data.appName)+'" android:icon="@mipmap/ic_launcher" android:theme="@android:style/Theme.Material.Light.NoActionBar" android:allowBackup="false" android:usesCleartextTraffic="false">'+
    '<activity android:name=".MainActivity" android:exported="true"><intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter></activity></application></manifest>';
  const main="app/src/main/";
  const files=[
    ["settings.gradle","pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }\ndependencyResolutionManagement { repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS); repositories { google(); mavenCentral() } }\nrootProject.name='GeneratedApp'\ninclude ':app'\n"],
    ["build.gradle","plugins { id 'com.android.application' version '8.9.2' apply false"+(data.language==="python"?"\n id 'com.chaquo.python' version '17.2.0' apply false":"")+" }\n"],
    ["gradle.properties","org.gradle.daemon=false\norg.gradle.jvmargs=-Xmx512m -XX:MaxMetaspaceSize=256m -Dfile.encoding=UTF-8 -Djdk.lang.Process.launchMechanism=FORK\norg.gradle.workers.max=1\norg.gradle.parallel=false\nandroid.useAndroidX=true\n"],
    ["app/build.gradle","plugins { id 'com.android.application'"+(data.language==="python"?"\n id 'com.chaquo.python'":"")+" }\nandroid { namespace '"+data.packageName+"'; compileSdk 35; defaultConfig { applicationId '"+data.packageName+"'; minSdk "+data.minSdk+"; targetSdk 35; versionCode "+data.versionCode+"; versionName '"+data.versionName+"' "+(data.language==="python"?"ndk { abiFilters 'arm64-v8a','armeabi-v7a' }":"")+" } }\n"+(data.language==="python"?"chaquopy { defaultConfig { version = '3.11' } }\n":"")],
    [main+"AndroidManifest.xml",manifest],
    [main+"java/"+data.packageName.replace(/\./g,"/")+"/MainActivity.java",data.language==="java"?data.source:data.language==="python"?pythonJavaFor(data.packageName,data.brandingRemoved):javaFor(data.packageName)],
    ...(data.brandingRemoved?[]:[["ATTRIBUTION.txt","Base ARYANZZ APK. Hak atas kode yang diunggah tetap milik pembuat.\n"]])
  ];
  if(data.language!=="java"&&data.language!=="python")files.push([main+"assets/index.html",page(data)]);
  if(data.language==="python")files.push([main+"python/aryanzz_runner.py",pythonRunner(data.source)]);
  for(const folder of ["mdpi","hdpi","xhdpi","xxhdpi","xxxhdpi"])
    files.push([main+"res/mipmap-"+folder+"/ic_launcher.png",data.icon]);
  for(const [relative,content] of files){
    const full=path.join(dir,relative);
    await fsp.mkdir(path.dirname(full),{recursive:true});
    await fsp.writeFile(full,content);
  }
}
function reap(){
  const now=Date.now();
  for(const [id,job] of jobs){
    if(now-job.createdAt>30*60*1000&&job.state!=="building"&&job.state!=="queued"){
      jobs.delete(id);fsp.rm(job.directory,{recursive:true,force:true}).catch(()=>{});
    }
  }
}
async function compile(job){
  job.state="building";job.percent=10;job.message="Menyiapkan proyek Android…";
  try{
    if(["html","javascript","css"].includes(job.data.language)){
      job.message="Mengompilasi APK WebView langsung…";
      job.apk=await compileDirectWebview(job.directory,job.data,page(job.data),(percent,message)=>{
        job.percent=percent;job.message=message;
      });
    }else{
      await writeProject(job.directory,job.data);
      job.percent=22;job.message="Memulai Gradle dan Android SDK…";
    await new Promise((resolve,reject)=>{
      // Match the client and requested Gradle JVM flags so --no-daemon can run
      // in this Java process rather than spawning an inaccessible single-use daemon.
      // Java 17's POSIX_SPAWN helper may return EACCES on containerized hosts;
      // FORK bypasses jspawnhelper for unavoidable Android tool subprocesses.
      const p=spawn("/usr/lib/jvm/java-17-openjdk-amd64/bin/java",[
        "-Xmx512m","-XX:MaxMetaspaceSize=256m",
        "-Dfile.encoding=UTF-8","-Djdk.lang.Process.launchMechanism=FORK",
        "-Dorg.gradle.daemon=false",
        "-cp","/opt/gradle/lib/gradle-launcher-8.12.1.jar","org.gradle.launcher.GradleMain",
        "--no-daemon","--offline","--max-workers=1","--console=plain","--stacktrace",":app:assembleDebug"
      ],{cwd:job.directory,env:{...process.env,GRADLE_USER_HOME:"/opt/aryanzz-gradle-cache",JAVA_TOOL_OPTIONS:"-Djdk.lang.Process.launchMechanism=FORK"},stdio:["ignore","pipe","pipe"]});
      let tail="",expired=false;
      const watchdog=setTimeout(()=>{expired=true;p.kill("SIGKILL");},600000);
      const ingest=chunk=>{
        tail=(tail+chunk.toString("utf8")).slice(-8000);
        if(/compileDebugJavaWithJavac/.test(tail)){job.percent=Math.max(job.percent,70);job.message="Kompilasi kode Java…";}
        if(/packageDebug|mergeDebugResources/.test(tail)){job.percent=Math.max(job.percent,85);job.message="Membentuk paket APK…";}
      };
      p.stdout.on("data",ingest);p.stderr.on("data",ingest);
      p.on("error",e=>{clearTimeout(watchdog);reject(e)});
      p.on("close",code=>{
        clearTimeout(watchdog);
        if(code===0)return resolve();
        const causes=tail.match(/(?:Caused by:|java\.io\.IOException:|error=\d+)[^\r\n]*/g)||[];
        const diagnostic=causes.length?causes.slice(-3).join(" | "):tail.slice(-600);
        reject(Error(expired?"Build melebihi batas 10 menit.":"Gradle gagal (exit "+code+"): "+diagnostic.slice(0,600)));
      });
    });
    }
    const apk=job.apk||path.join(job.directory,"app/build/outputs/apk/debug/app-debug.apk");
    const stats=await fsp.stat(apk);
    // Android applications with a small Activity may produce valid debug APKs
    // under 10 KB. Do not use an arbitrary large minimum file-size gate.
    if(stats.size<1024||stats.size>100000000)throw Error("Ukuran APK di luar batas aman ("+stats.size+" byte).");
    const handle=await fsp.open(apk,"r");
    const magic=Buffer.alloc(4);
    try{await handle.read(magic,0,4,0)}finally{await handle.close()}
    if(!magic.subarray(0,2).equals(Buffer.from("504b","hex")))
      throw Error("Hasil build bukan berkas APK ZIP.");
    const inspected=spawnSync("unzip",["-tqq",apk],{timeout:15000,encoding:"utf8",maxBuffer:200000});
    if(inspected.status!==0)throw Error("File APK ZIP rusak atau tidak lengkap.");
    const listing=spawnSync("unzip",["-Z1",apk],{timeout:15000,encoding:"utf8",maxBuffer:200000});
    const entries=(listing.stdout||"").split(/\r?\n/);
    if(listing.status!==0||!entries.includes("AndroidManifest.xml")||!entries.includes("classes.dex"))
      throw Error("Berkas APK tidak berisi AndroidManifest.xml dan classes.dex.");
    job.state="completed";job.percent=100;job.message="APK Android siap diinstal";job.apk=apk;
  }catch(e){job.state="failed";job.error=String(e.message||"Build gagal.").slice(0,700);job.percent=0;job.message="Build gagal.";}
  finally{job.data=null;running=false;runNext();}
}
function runNext(){
  if(running)return;
  const item=queue.shift();
  if(!item)return;
  running=true;compile(item);
}
const server=http.createServer(async(req,res)=>{
  reap();
  const u=new URL(req.url||"/","http://localhost");
  if(req.method==="GET"&&(u.pathname==="/health"||u.pathname==="/config"))
    return json(res,200,{ok:true,enabled:ready(),platform:ready()?"android-sdk":"not-configured",languages:["html","javascript","css","java","python"],htmlEngine:ready()?"direct-aapt2":"unavailable"});
  if(req.method==="GET"&&u.pathname==="/internal/github-actions/secret"){
    if(KEY.length<32)return json(res,503,{ok:false,error:"Secret mesin build belum terpasang."});
    if(throttlePair(req))return json(res,429,{ok:false,error:"Terlalu banyak permintaan sinkronisasi."});
    const bearer=String(req.headers.authorization||"").match(/^Bearer ([A-Za-z0-9_.-]+)$/)?.[1];
    try{
      await verifyGitHubAction(bearer);
      return json(res,200,{ok:true,token:KEY});
    }catch(error){
      console.warn("Denied GitHub Actions OIDC bootstrap:",String(error?.message||"invalid identity").slice(0,120));
      return json(res,403,{ok:false,error:"Identitas GitHub Actions tidak diizinkan."});
    }
  }
  if(!authorized(req))return json(res,403,{ok:false,error:"Layanan build membutuhkan autentikasi server."});
  if(req.method==="POST"&&u.pathname==="/build"){
    if(!ready())return json(res,503,{ok:false,error:"Mesin Android SDK belum siap."});
    if(throttle(req))return json(res,429,{ok:false,error:"Batas 4 build per jam untuk perangkat ini."});
    if(queue.length>=3)return json(res,429,{ok:false,error:"Antrean build penuh. Coba lagi nanti."});
    let data;
    try{data=safe(await readJson(req));}catch(e){return json(res,400,{ok:false,error:String(e.message||"Input tidak valid.")});}
    const id=crypto.randomUUID(),directory=path.join(JOB_ROOT,id);
    const job={id,createdAt:Date.now(),directory,data,state:"queued",percent:3,message:"Menunggu giliran mesin Android…"};
    jobs.set(id,job);queue.push(job);runNext();
    return json(res,202,{ok:true,jobId:id,state:job.state});
  }
  const match=u.pathname.match(/^\/build\/([a-f0-9-]{36})$/);
  if(req.method==="GET"&&match){
    const job=jobs.get(match[1]);
    if(!job)return json(res,404,{ok:false,error:"Pekerjaan build tidak tersedia atau sudah kedaluwarsa."});
    return json(res,200,{ok:true,state:job.state,percent:job.percent,message:job.message,error:job.error||null,downloadUrl:job.state==="completed"?"/api/apk-builder/download/"+job.id:null});
  }
  const dl=u.pathname.match(/^\/download\/([a-f0-9-]{36})$/);
  if(req.method==="GET"&&dl){
    const job=jobs.get(dl[1]);
    if(!job||job.state!=="completed"||!job.apk)return json(res,404,{ok:false,error:"APK belum tersedia."});
    try{
      const stat=await fsp.stat(job.apk);
      res.writeHead(200,{"Content-Type":"application/vnd.android.package-archive","Content-Length":stat.size,"Content-Disposition":"attachment; filename=\"aryanzz-app.apk\"","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"});
      return fs.createReadStream(job.apk).pipe(res);
    }catch{return json(res,500,{ok:false,error:"File APK tidak dapat dibaca."});}
  }
  return json(res,404,{ok:false,error:"Endpoint tidak tersedia."});
});
server.listen(PORT,"0.0.0.0",()=>console.log("ARYANZZ APK Builder listening on "+PORT));
