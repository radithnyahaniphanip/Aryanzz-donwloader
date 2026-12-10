(() => {
"use strict";
const $ = id => document.getElementById(id);
const root = $("codeToApk"); if (!root) return;
const codeBox=$("aryApkSource"),previewOverlay=$("aryApkPreviewOverlay");
function isolatedPreviewFrame(id,title){
 const element=document.createElement("iframe");
 element.id=id;element.title=title;
 element.setAttribute("sandbox","allow-scripts allow-pointer-lock allow-modals allow-forms");
 element.setAttribute("allow","autoplay; gamepad");
 element.referrerPolicy="no-referrer";
 return element;
}
const frame=isolatedPreviewFrame("aryApkPreview","Preview interaktif kode aplikasi");
const fullFrame=isolatedPreviewFrame("aryApkPreviewFull","Preview aplikasi interaktif layar besar");
const sample='<!doctype html>\n<html lang="id"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="text-align:center;padding:50px;background:#0b1932;color:white;font:18px system-ui"><h1>Halo Android!</h1><button onclick="alert(\'Berhasil!\')">Klik aku</button></body></html>';
let logoBytes=null,buildAvailable=false,busy=false,supportedLanguages=[],lastClearedSource=null,draftTimer=null,previewTimer=null,previewSource="",brandingRemoved=false;
const previewStage=$("aryApkPreviewStage");
const PREVIEW_VIRTUAL_WIDTH=390,PREVIEW_INITIAL_HEIGHT=920,PREVIEW_MAX_HEIGHT=3200;
const PREVIEW_HEIGHT_REPORTER=`<script>
(()=>{"use strict";
 let previous=0,timer=0;
 const measure=()=>{
  const body=document.body,doc=document.documentElement;
  if(!body||!doc)return;
  const content=Math.ceil(Math.max(body.scrollHeight,body.offsetHeight,doc.scrollHeight,doc.offsetHeight,body.getBoundingClientRect().height));
  if(content>0&&Math.abs(content-previous)>3){
   previous=content;
   window.parent.postMessage({type:"ARYANZZ_APK_PREVIEW_HEIGHT",height:content},"*");
  }
 };
 const schedule=()=>{if(timer)return;timer=window.setTimeout(()=>{timer=0;measure()},90)};
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",schedule,{once:true});
 window.addEventListener("load",schedule);
 window.addEventListener("resize",schedule);
 if("ResizeObserver" in window){
  const ro=new ResizeObserver(schedule);
  if(document.documentElement)ro.observe(document.documentElement);
  if(document.body)ro.observe(document.body);
 }
 if("MutationObserver" in window&&document.body)
  new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true,attributes:true});
 schedule();
})();
</script>`;
function previewDocument(source,{resize=false}={}){
 const text=window.ARYANZZPreviewRuntime?.prepare?.(String(source||""))||String(source||"");
 if(!resize)return text;
 return /<\/body\s*>/i.test(text)
  ?text.replace(/<\/body\s*>/i,PREVIEW_HEIGHT_REPORTER+"</body>")
  :text+PREVIEW_HEIGHT_REPORTER;
}
function setPreviewStageSize(height){
 const dimension=Math.min(PREVIEW_MAX_HEIGHT,Math.max(440,Math.ceil(Number(height)||PREVIEW_INITIAL_HEIGHT)));
 frame.dataset.documentHeight=String(dimension);
 const stageWidth=Math.max(1,Math.ceil(previewStage.getBoundingClientRect().width||previewStage.clientWidth||PREVIEW_VIRTUAL_WIDTH));
 const virtualWidth=Math.max(stageWidth,PREVIEW_VIRTUAL_WIDTH);
 const scale=Math.min(1,stageWidth/virtualWidth);
 frame.style.width=virtualWidth+"px";
 frame.style.height=dimension+"px";
 frame.style.transform=scale<0.999?"scale("+scale+")":"none";
 frame.style.transformOrigin="left top";
 previewStage.style.height=Math.ceil(dimension*scale)+"px";
}
window.addEventListener("message",event=>{
 if(event.source!==frame.contentWindow||event.data?.type!=="ARYANZZ_APK_PREVIEW_HEIGHT")return;
 const height=Number(event.data.height);
 if(!Number.isFinite(height)||height<=0)return;
 if(Math.abs(height-(Number(frame.dataset.documentHeight)||0))<4)return;
 setPreviewStageSize(height);
});
if("ResizeObserver" in window){
 let previousWidth=0;
 new ResizeObserver(()=>{
  const width=previewStage.clientWidth;
  if(width>0&&Math.abs(width-previousWidth)>1){previousWidth=width;setPreviewStageSize(frame.dataset.documentHeight)}
 }).observe(previewStage);
}
setPreviewStageSize(PREVIEW_INITIAL_HEIGHT);
const DRAFT_KEY="aryanzz.apk.sourceDraft.v2";
const readDraft=()=>{try{return localStorage.getItem(DRAFT_KEY)}catch{return null}};
const storeDraft=()=>{try{localStorage.setItem(DRAFT_KEY,codeBox.value)}catch{}};
function markDraftChanged(){
 clearTimeout(draftTimer);draftTimer=setTimeout(storeDraft,250);
 validate();schedulePreview();
}
const EMPTY_PREVIEW='<!doctype html><html lang="id"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="background:#081327;color:#b7c9e3;font:14px system-ui;display:grid;place-items:center;min-height:90vh;text-align:center"><p>Tempel kode aplikasi untuk melihat preview otomatis.</p></body></html>';
function schedulePreview(immediate=false){
 clearTimeout(previewTimer);
 previewTimer=setTimeout(()=>{
  if(root.hidden||!root.classList.contains("active"))return;
  const info=sourceInfo();
  if(!info.source.trim()||info.errors.length||info.language!=="html"){
   previewSource="";
   frame.srcdoc=info.errors.length
    ?'<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="background:#15223a;color:#ffb5c1;font:14px/1.6 system-ui;padding:20px"><h3>Preview belum bisa dijalankan</h3><p>'+info.errors.join("; ").replace(/&/g,"&amp;").replace(/</g,"&lt;")+'</p></body></html>'
    :EMPTY_PREVIEW;
   if(!frame.isConnected)previewStage.append(frame);
   return;
  }
  const next=previewDocument(info.source,{resize:true});
  if(previewSource===next)return;
  previewSource=next;
  setPreviewStageSize(PREVIEW_INITIAL_HEIGHT);
  frame.srcdoc=next;
  if(!frame.isConnected)previewStage.append(frame);
 },immediate?0:650);
}
function isLargeInteractiveApp(source){
 return /<canvas\b|requestAnimationFrame\s*\(|\bgame[-_ ]?area\b|addEventListener\s*\(\s*["'](?:pointerdown|touchstart|touchmove|keydown)|\bphaser\b|\bthree\s*\.\s*(?:WebGLRenderer|Scene)\b/i.test(source);
}
function closePreview(){
 if(previewOverlay.hidden)return;
 previewOverlay.hidden=true;
 document.documentElement.classList.remove("ary-apk-preview-open");
 document.body.classList.remove("ary-apk-preview-open");
 fullFrame.remove();
 fullFrame.removeAttribute("srcdoc");
 $("aryApkExpand").focus({preventScroll:true});
}
function openPreview(info){
 if(!info||info.errors.length||info.language!=="html")return status("Preview hanya untuk HTML/CSS/JavaScript yang valid.",true);
 // Escape transformed SPA stacking contexts and keep the fixed bottom menu behind the game.
 if(previewOverlay.parentElement!==document.body)document.body.appendChild(previewOverlay);
 previewOverlay.hidden=false;
 document.documentElement.classList.add("ary-apk-preview-open");
 document.body.classList.add("ary-apk-preview-open");
 fullFrame.srcdoc=previewDocument(info.source);
 if(!fullFrame.isConnected)previewOverlay.append(fullFrame);
 $("aryApkClosePreview").focus({preventScroll:true});
 status("Preview layar besar aktif. Ketuk Tutup untuk kembali ke editor.");
}

function sourceInfo(){return window.ARYANZZParseApkSource.parse(codeBox.value)}
function showSourceInfo(data){
 const label=$("aryApkDetected");
 if(label){
  const kinds=data.detected.map(t=>({html:"HTML",css:"CSS",javascript:"JavaScript",java:"Java",python:"Python"}[t])).join(" + ");
  label.textContent=data.errors.length ? "Periksa kode: "+data.errors.join(" ") : (kinds ? "Terdeteksi: "+kinds+" · Siap diproses." : "Kode belum dimasukkan.");
  label.dataset.error=String(data.errors.length>0);
 }
 $("aryApkPreviewBtn").disabled=data.language!=="html"||data.errors.length>0;
 $("aryApkPreviewNote").textContent=data.language==="java"?"Java native: preview browser tidak tersedia."
  :data.language==="python"?"Python: APK menggunakan runtime Chaquopy. Preview browser tidak tersedia."
  :"Preview HTML, CSS, dan JavaScript melalui iframe terisolasi.";
}
function status(message,error=false){$("aryApkStatus").textContent=message;$("aryApkStatus").dataset.error=String(error)}
function progress(percent,message){percent=Math.max(0,Math.min(100,Number(percent)||0));$("aryApkProgressFill").style.width=percent+"%";$("aryApkProgressNumber").textContent=Math.round(percent)+"%";$("aryApkProgressText").textContent=message}
function name(){return $("aryApkName").value.trim()}
const LAST_APK_VERSION_KEY="aryanzz.apk.lastSuccessfulVersion.v1";
function renderLastApkVersion(){
 const label=$("aryApkLastBuild");if(!label)return;
 try{
  const record=JSON.parse(localStorage.getItem(LAST_APK_VERSION_KEY)||"null");
  if(!record||!record.timestamp||!record.name||!record.version)return;
  const timestamp=new Date(record.timestamp);
  label.textContent="Build terakhir: "+record.name+" · v"+record.version+" ("+String(record.language||"").toUpperCase()+") · "+(Number.isNaN(timestamp.getTime())?"":timestamp.toLocaleString("id-ID"))+".";
 }catch{}
}
function saveLastApkVersion(){
 try{
  localStorage.setItem(LAST_APK_VERSION_KEY,JSON.stringify({
   name:name(),version:$("aryApkVersionName").value.trim(),
   code:Number($("aryApkVersionCode").value),language:sourceInfo().language,timestamp:Date.now()
  }));
 }catch{}
 renderLastApkVersion();
}

function pkg(){return $("aryApkPackage").value.trim()}
function escapeXml(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]))}
const watermark='<style>.aryanzz-credit{position:fixed;bottom:8px;left:8px;background:#081628cc;color:#a5cce7;padding:4px 7px;border-radius:5px;font:10px system-ui;pointer-events:none;z-index:99999}</style><small class="aryanzz-credit">Base ARYANZZ APK</small>';
function html(source,unbranded=false){
 const text=String(source||"");
 if(unbranded)return text.replace(/<style[^>]*>\s*\.aryanzz-credit\s*\{[^}]*\}\s*<\/style>/gi,"")
  .replace(/<small\b[^>]*class=["'][^"']*\baryanzz-credit\b[^"']*["'][^>]*>[\s\S]*?<\/small>/gi,"")
  .replace(/(?:©\s*)?Base\s+ARYANZZ\s+APK\s*(?:[•·]\s*)?/gi,"");
 return /<\/body\s*>/i.test(text)?text.replace(/<\/body\s*>/i,watermark+"</body>"):text+watermark;
}
function preview(){
 const info=sourceInfo();
 if(info.errors.length||info.language!=="html")return status(info.errors.join(" ")||"Preview hanya untuk HTML, CSS atau JavaScript.",true);
 const interactive=isLargeInteractiveApp(info.source);
 const updated=previewDocument(info.source,{resize:true});
 previewSource=updated;
 setPreviewStageSize(PREVIEW_INITIAL_HEIGHT);
 frame.srcdoc=updated;
 if(!frame.isConnected)previewStage.append(frame);
 status(interactive?"Preview game aktif dan bisa dimainkan. Gunakan Perbesar untuk layar penuh.":"Preview aplikasi aktif dan mengikuti kode.");
}
function requirements(info){
 const appNameOk=name().length>=2&&name().length<=40,pkgOk=/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/.test(pkg());
 const version=$("aryApkVersionName").value.trim(),code=Number($("aryApkVersionCode").value);
 const bytes=new TextEncoder();
 const values=[
  ["Nama aplikasi 2–40 karakter",appNameOk],
  ["Package name Android valid",pkgOk],
  ["Versi dan version code valid",/^[A-Za-z0-9][A-Za-z0-9._-]{0,29}$/.test(version)&&Number.isSafeInteger(code)&&code>0&&code<=2100000000],
  ["Kode terdeteksi dan formatnya didukung",!info.errors.length&&!!info.language],
  ["Kode tersedia, maksimal 250 KB",!!info.source.trim()&&bytes.encode(codeBox.value).length<=250000&&bytes.encode(info.source).length<=250000]
 ];
 if(info.language==="java")values.push(["Class MainActivity dan package harus cocok",/public\s+class\s+MainActivity\b/.test(info.source)&&info.source.includes("package "+pkg()+";")]);
 return values;
}
function validate(){
 const info=sourceInfo();showSourceInfo(info);
 const items=requirements(info),list=$("aryApkRequirements");list.replaceChildren();
 for(const [label,ok] of items){const row=document.createElement("div");row.className="ary-apk-req";row.dataset.ok=String(ok);row.setAttribute("role","listitem");row.textContent=(ok?"✓ ":"○ ")+label;list.append(row)}
 const okay=items.every(([,ok])=>ok);
 $("aryApkExport").disabled=!okay||busy;
 const canBuild=okay&&!busy&&buildAvailable&&supportedLanguages.includes(info.language);
 const btn=$("aryApkBuild");btn.disabled=!canBuild;
 const reason=busy?"Build sedang berjalan; pantau progres di bawah."
  :!okay?"Lengkapi persyaratan yang belum bertanda centang."
  :!buildAvailable?"Mesin APK belum aktif. Lihat status server di bawah."
  :!supportedLanguages.includes(info.language)?"Runtime kode ini tidak didukung mesin APK."
  :"Semua persyaratan terpenuhi. Build APK siap digunakan.";
 $("aryApkBuildHelp").textContent=reason;btn.title=reason;
 return okay;
}
function b16(n){return Uint8Array.of(n&255,(n>>>8)&255)}function b32(n){return Uint8Array.of(n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255)}
function join(chunks){const out=new Uint8Array(chunks.reduce((n,a)=>n+a.length,0));let offset=0;for(const a of chunks){out.set(a,offset);offset+=a.length}return out}
const crcTable=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1);t[n]=c>>>0}return t})();
function crc32(data){let c=0xffffffff;for(const v of data)c=(c>>>8)^crcTable[(c^v)&255];return(c^0xffffffff)>>>0}
function zip(files){
 const encoder=new TextEncoder(),local=[],central=[];let offset=0;
 for(const [path,content] of files){
  const filename=encoder.encode(path),bytes=typeof content==="string"?encoder.encode(content):content;
  if(bytes.length>5000000)throw Error("File terlalu besar");
  const sum=crc32(bytes);
  const loc=join([b32(0x04034b50),b16(20),b16(0x800),b16(0),b16(0),b16(0),b32(sum),b32(bytes.length),b32(bytes.length),b16(filename.length),b16(0),filename,bytes]);
  central.push(join([b32(0x02014b50),b16(20),b16(20),b16(0x800),b16(0),b16(0),b16(0),b32(sum),b32(bytes.length),b32(bytes.length),b16(filename.length),b16(0),b16(0),b16(0),b16(0),b32(0),b32(offset),filename]));
  local.push(loc);offset+=loc.length;
 }
 const dir=join(central),end=join([b32(0x06054b50),b16(0),b16(0),b16(files.length),b16(files.length),b32(dir.length),b32(offset),b16(0)]);
 return new Blob([...local,dir,end],{type:"application/zip"});
}
async function icon(){
 if(logoBytes)return logoBytes;
 const canvas=document.createElement("canvas");canvas.width=canvas.height=192;
 const context=canvas.getContext("2d"),gradient=context.createLinearGradient(0,0,192,192);
 gradient.addColorStop(0,"#8156ec");gradient.addColorStop(1,"#1994b4");
 context.fillStyle=gradient;context.fillRect(0,0,192,192);
 context.fillStyle="#fff";context.textAlign="center";context.textBaseline="middle";context.font="bold 110px system-ui";context.fillText((name()[0]||"A").toUpperCase(),96,98);
 const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Ikon gagal dibuat")),"image/png"));
 return new Uint8Array(await blob.arrayBuffer());
}
function makeJava(p){
 return "package "+p+";\nimport android.app.Activity;\nimport android.os.Bundle;\nimport android.webkit.WebView;\nimport android.webkit.WebViewClient;\npublic class MainActivity extends Activity {\n"+
 "@Override public void onCreate(Bundle state) {\n super.onCreate(state);\n WebView browser = new WebView(this);\n browser.getSettings().setJavaScriptEnabled(true);\n browser.getSettings().setDomStorageEnabled(true);\n browser.setWebViewClient(new WebViewClient());\n setContentView(browser);\n browser.loadUrl(\"file:///android_asset/index.html\");\n }\n}\n";
}

function pythonProject(p, iconData, source, unbranded=false) {
 const ver=$("aryApkVersionName").value.trim(),vc=Number($("aryApkVersionCode").value),min=Number($("aryApkMinSdk").value);
 const enc=btoa(Array.from(new TextEncoder().encode(source),b=>String.fromCharCode(b)).join(""));
 const py=[
 "import base64, contextlib, io, traceback",
 'USER_SOURCE=base64.b64decode("'+enc+'").decode("utf-8")',
 "def run():",
 "    output=io.StringIO()",
 "    try:",
 "        with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):",
 '            exec(compile(USER_SOURCE, "<aryanzz-user-code>", "exec"), {"__name__":"__main__"})',
 "    except BaseException:",
 "        traceback.print_exc(file=output)",
 '    return output.getvalue() or "Program selesai tanpa output."'
 ].join("\n");
 const java=[
 "package "+p+";",
 "import android.app.Activity;",
 "import android.os.Bundle;",
 "import android.widget.*;",
 "import com.chaquo.python.Python;",
 "public class MainActivity extends Activity {",
 "  @Override public void onCreate(Bundle state) {",
 "    super.onCreate(state);",
 "    TextView output=new TextView(this);",
 '    output.setText("Menjalankan Python…");',
 "    output.setBackgroundColor(0xff08182c); output.setTextColor(0xffeef6ff);",
 "    output.setTextSize(16); output.setPadding(24,48,24,24);",
 "    LinearLayout column=new LinearLayout(this);",
 "    column.setOrientation(LinearLayout.VERTICAL); column.setBackgroundColor(0xff08182c);",
 "    ScrollView scroll=new ScrollView(this); scroll.addView(output);",
 "    column.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));",
 ...(unbranded?[]:[
 "    TextView footer=new TextView(this);",
 '    footer.setText("© Base ARYANZZ APK");',
 "    footer.setTextColor(0xffa2c8e0); footer.setTextSize(11); footer.setPadding(14,6,14,6);",
 "    column.addView(footer,new LinearLayout.LayoutParams(-1,-2));"
 ]),
 "    setContentView(column);",
 "    new Thread(() -> {",
 "      try {",
 '        String result=Python.getInstance().getModule("aryanzz_runner").callAttr("run").toString();',
 "        runOnUiThread(() -> output.setText(result));",
 "      } catch(Throwable error){",
 '        runOnUiThread(() -> output.setText("Python gagal: "+error.getMessage()));',
 "      }",
 "    }).start();",
 "  }",
 "}"
 ].join("\n");
 const manifest='<?xml version="1.0" encoding="utf-8"?>\n<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n'+($("aryApkInternet").checked?'<uses-permission android:name="android.permission.INTERNET"/>\n':"")+
 '<application android:name="com.chaquo.python.android.PyApplication" android:label="'+escapeXml(name())+'" android:icon="@mipmap/ic_launcher" android:theme="@android:style/Theme.Material.Light.NoActionBar" android:allowBackup="false"><activity android:name=".MainActivity" android:exported="true"><intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter></activity></application></manifest>';
 const files=[
 ["settings.gradle","pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }\ndependencyResolutionManagement { repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS); repositories { google(); mavenCentral() } }\nrootProject.name='ARYANZZPythonApp'\ninclude ':app'\n"],
 ["build.gradle","plugins { id 'com.android.application' version '8.9.2' apply false; id 'com.chaquo.python' version '17.2.0' apply false }\n"],
 ["app/build.gradle","plugins { id 'com.android.application'; id 'com.chaquo.python' }\nandroid { namespace '"+p+"'; compileSdk 35; defaultConfig { applicationId '"+p+"'; minSdk "+min+"; targetSdk 35; versionCode "+vc+"; versionName '"+ver+"'; ndk { abiFilters 'arm64-v8a','armeabi-v7a' } } }\nchaquopy { defaultConfig { version = '3.11' } }\n"],
 ["gradle.properties","org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8\nandroid.useAndroidX=true\n"],
 ["app/src/main/AndroidManifest.xml",manifest],
 ["app/src/main/java/"+p.replace(/\./g,"/")+"/MainActivity.java",java],
 ["app/src/main/python/aryanzz_runner.py",py],
 ["README.md","# "+name()+"\n\nAndroid Studio project with Chaquopy 17.2, Python 3.11. Build > Build APK(s). External Python packages are not automatically installed."+(unbranded?"":" © Base ARYANZZ APK.")+"\n"]
 ];
 for(const d of ["mdpi","hdpi","xhdpi","xxhdpi","xxxhdpi"])files.push(["app/src/main/res/mipmap-"+d+"/ic_launcher.png",iconData]);
 return files;
}
function project(iconData, info, unbranded=false){
 if(info.language==="python")return pythonProject(pkg(),iconData,info.source,unbranded);
 const p=pkg(),ver=$("aryApkVersionName").value.trim(),vc=Number($("aryApkVersionCode").value),min=Number($("aryApkMinSdk").value);
 const manifest='<?xml version="1.0" encoding="utf-8"?>\n<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n'+($("aryApkInternet").checked?'<uses-permission android:name="android.permission.INTERNET" />\n':"")+
 '<application android:label="'+escapeXml(name())+'" android:icon="@mipmap/ic_launcher" android:theme="@android:style/Theme.Material.Light.NoActionBar" android:allowBackup="false" android:usesCleartextTraffic="false">'+
 '<activity android:name=".MainActivity" android:exported="true"><intent-filter><action android:name="android.intent.action.MAIN" /><category android:name="android.intent.category.LAUNCHER" /></intent-filter></activity></application></manifest>';
 const files=[
 ["settings.gradle","pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }\ndependencyResolutionManagement { repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS); repositories { google(); mavenCentral() } }\nrootProject.name='ARYANZZApp'\ninclude ':app'\n"],
 ["build.gradle","plugins { id 'com.android.application' version '8.9.2' apply false }\n"],
 ["gradle.properties","org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8\nandroid.useAndroidX=true\n"],
 ["app/build.gradle","plugins { id 'com.android.application' }\nandroid { namespace '"+p+"'; compileSdk 35; defaultConfig { applicationId '"+p+"'; minSdk "+min+"; targetSdk 35; versionCode "+vc+"; versionName '"+ver+"' } }\n"],
 ["app/src/main/AndroidManifest.xml",manifest],
 ["app/src/main/java/"+p.replace(/\./g,"/")+"/MainActivity.java",info.language==="java"?info.source:makeJava(p)],
 ["app/src/main/res/mipmap-mdpi/ic_launcher.png",iconData],
 ["app/src/main/res/mipmap-hdpi/ic_launcher.png",iconData],
 ["app/src/main/res/mipmap-xhdpi/ic_launcher.png",iconData],
 ["app/src/main/res/mipmap-xxhdpi/ic_launcher.png",iconData],
 ["app/src/main/res/mipmap-xxxhdpi/ic_launcher.png",iconData],
 ...(unbranded?[]:[["LICENSE-ARYANZZ.txt","Base ARYANZZ APK\n\nTemplate builder dan atribusi milik ARYANZZ. Hak cipta kode pengguna tetap milik penulis kode.\n"]]),
 ["README.md","# "+name()+"\n\nProyek Android Studio, bukan APK terkompilasi.\nBuka folder di Android Studio (JDK 17, SDK 35), lalu Build > Build APK(s).\nHasil debug: app/build/outputs/apk/debug/app-debug.apk.\nTandatangani APK rilis dengan keystore milik sendiri.\n\n"+(unbranded?"":"Base ARYANZZ APK.\n")]
 ];
 if(info.language!=="java")files.push(["app/src/main/assets/index.html",html(info.source,unbranded)]);
 return files;
}
async function refreshBranding(){
 try{
  const response=await fetch("/api/apk-builder/branding",{credentials:"same-origin",cache:"no-store",signal:AbortSignal.timeout(12000)});
  const data=await response.json();
  brandingRemoved=response.ok&&data.ok===true&&data.brandingRemoved===true;
 }catch{brandingRemoved=false;}
 const note=$("aryApkBrandingStatus");
 if(note)note.textContent=brandingRemoved
  ?"✓ APK tanpa watermark ARYANZZ — membership aktif."
  :"Watermark Base ARYANZZ APK berlaku untuk paket ini.";
 return brandingRemoved;
}
function download(blob,filename){const u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),20000)}
async function exportProject(){
 if(!validate())return status("Lengkapi persyaratan dulu.",true);
 try{await refreshBranding();status("Mempersiapkan berkas proyek…");download(zip(project(await icon(),sourceInfo(),brandingRemoved)),name().replace(/[^a-z0-9_-]/gi,"-")+"-android-project.zip");progress(0,"APK belum dibuild");status("Proyek Android Studio berhasil diunduh. Untuk APK instalasi gunakan tombol Build APK.");}
 catch(e){status("Ekspor gagal: "+e.message,true)}
}
const sleep=n=>new Promise(resolve=>setTimeout(resolve,n));
async function build(){
 const info=sourceInfo();
 if(busy)return status("Build sedang berjalan; lihat progresnya.",true);
 if(!validate())return status("Lengkapi semua persyaratan kode dan identitas APK.",true);
 if(!buildAvailable)return status("Mesin Build APK belum aktif. Coba periksa status server.",true);
 if(!supportedLanguages.includes(info.language))return status("Runtime kode belum didukung: "+info.language,true);
 busy=true;validate();$("aryApkInstall").hidden=true;
 progress(3,"Mengirim proyek ke mesin Android…");
 status("Mengirim "+info.language.toUpperCase()+" ke mesin kompilasi APK…");
 try{
  const png=await icon(),base64=btoa(Array.from(png,n=>String.fromCharCode(n)).join(""));
  const payload={language:info.language,source:info.source,appName:name(),packageName:pkg(),versionName:$("aryApkVersionName").value.trim(),versionCode:Number($("aryApkVersionCode").value),minSdk:Number($("aryApkMinSdk").value),internet:$("aryApkInternet").checked,iconBase64:base64};
  const response=await fetch("/api/apk-builder/build",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify(payload),signal:AbortSignal.timeout(30000)});
  const result=await response.json().catch(()=>({}));
  if(!response.ok||!result.jobId)throw Error(result.error||"Mesin menolak proyek (HTTP "+response.status+").");
  status("Build diterima, ID "+result.jobId.slice(0,8)+". Memantau kompilasi…");
  for(let n=0;n<180;n++){
   await sleep(3000);
   const r=await fetch("/api/apk-builder/build/"+encodeURIComponent(result.jobId),{cache:"no-store",credentials:"same-origin",signal:AbortSignal.timeout(18000)});
   const out=await r.json().catch(()=>({}));
   if(!r.ok||out.state==="failed")throw Error(out.error||"Build gagal (HTTP "+r.status+").");
   if(out.state==="completed"){
    const url=new URL(out.downloadUrl,location.origin);
    if(url.origin!==location.origin||!url.pathname.startsWith("/api/apk-builder/download/"))throw Error("Tautan APK tidak valid.");
    const a=$("aryApkInstall");a.href=url.pathname+url.search;a.download=name().replace(/[^a-z0-9_-]/gi,"-")+".apk";a.hidden=false;
    progress(100,"APK berhasil dikompilasi");saveLastApkVersion();
    status("APK asli berhasil dibuat. Unduh APK untuk menginstal di Android.");return;
   }
   progress(Math.min(99,Number(out.percent)||0),out.message||"Kompilasi berlangsung…");
   if(n%5===0)status((out.message||"Mesin sedang bekerja")+" ("+Math.min(99,Number(out.percent)||0)+"%).");
  }
  throw Error("Build melebihi batas waktu. Coba lagi atau lihat status mesin.");
 }catch(e){progress(0,"Build belum berhasil");status("Build APK gagal: "+String(e.message||e),true)}
 finally{busy=false;validate()}
}
async function availability(){
 if(busy)return;
 let message="Ekspor ZIP tersedia. Mesin APK belum siap atau kunci server belum dipasang.";
 try{
  const r=await fetch("/api/apk-builder/config",{cache:"no-store",credentials:"same-origin",signal:AbortSignal.timeout(15000)}),j=r.ok?await r.json():{};
  buildAvailable=j.enabled===true&&j.platform==="android-sdk";
  supportedLanguages=buildAvailable&&Array.isArray(j.languages)?j.languages.filter(x=>["html","javascript","css","java","python"].includes(x)):[];
  if(!buildAvailable&&j.message)message=j.message;
 }catch{buildAvailable=false;supportedLanguages=[]}
 validate();await refreshBranding();
 if(buildAvailable)status("Mesin Android aktif: "+supportedLanguages.map(x=>x.toUpperCase()).join(", ")+". Build APK mengompilasi hasil nyata.");
 else status(message);
}
const savedDraft=readDraft();
codeBox.value=savedDraft===null?sample:savedDraft;
codeBox.addEventListener("input",markDraftChanged);
$("aryApkSelectAll").addEventListener("click",()=>{
 codeBox.focus();codeBox.setSelectionRange(0,codeBox.value.length);
 status("Semua kode dipilih. Gunakan potong, salin, atau hapus dari keyboard.");
});
$("aryApkClear").addEventListener("click",()=>{
 if(!codeBox.value)return status("Editor sudah kosong.");
 lastClearedSource=codeBox.value;
 codeBox.value="";codeBox.dispatchEvent(new Event("input",{bubbles:true}));
 storeDraft();$("aryApkUndoClear").hidden=false;
 previewSource="";setPreviewStageSize(PREVIEW_INITIAL_HEIGHT);frame.srcdoc=EMPTY_PREVIEW;closePreview();
 status("Kode dihapus. Gunakan Batalkan Hapus untuk memulihkan.");
});
$("aryApkUndoClear").addEventListener("click",()=>{
 if(lastClearedSource===null)return;
 codeBox.value=lastClearedSource;lastClearedSource=null;
 codeBox.dispatchEvent(new Event("input",{bubbles:true}));storeDraft();
 $("aryApkUndoClear").hidden=true;
 status("Kode yang dihapus berhasil dikembalikan.");
});
$("aryApkExpand").addEventListener("click",()=>openPreview(sourceInfo()));
$("aryApkClosePreview").addEventListener("click",closePreview);
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!previewOverlay.hidden)closePreview()});
["aryApkName","aryApkPackage","aryApkVersionName","aryApkVersionCode","aryApkMinSdk","aryApkInternet"].forEach(id=>$(id).addEventListener("input",validate));
$("aryApkUpload").addEventListener("change",async event=>{
 const file=event.target.files?.[0];if(!file)return;
 if(file.size>250000)return status("Ukuran kode maksimal 250 KB.",true);
 const ext=file.name.split(".").pop().toLowerCase();
 const hint=({html:"html",htm:"html",js:"javascript",css:"css",java:"java",py:"python",txt:null})[ext];
 if(!["html","htm","js","css","java","py","txt"].includes(ext))return status("Format kode tidak didukung.",true);
 const importedText=await file.text();
 codeBox.value=importedText;
 if(hint&&!sourceInfo().language&&!sourceInfo().hasFences){
  codeBox.value=String.fromCharCode(96,96,96)+hint+"\n"+importedText+"\n"+String.fromCharCode(96,96,96);
 }
 $("aryApkFileName").textContent=file.name;codeBox.dispatchEvent(new Event("input",{bubbles:true}));
 status("Kode dari "+file.name+" siap diperiksa.");
});
$("aryApkIconInput").addEventListener("change",async event=>{
 const file=event.target.files?.[0];if(!file)return;
 if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>2000000)return status("Logo harus PNG/JPG/WebP maksimal 2 MB.",true);
 try{const image=await createImageBitmap(file),canvas=document.createElement("canvas");canvas.width=canvas.height=192;const ctx=canvas.getContext("2d"),side=Math.min(image.width,image.height);ctx.fillStyle="#081628";ctx.fillRect(0,0,192,192);ctx.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,192,192);image.close();const blob=await new Promise((resolve,reject)=>canvas.toBlob(v=>v?resolve(v):reject(Error("Ikon gagal")),"image/png"));logoBytes=new Uint8Array(await blob.arrayBuffer());$("aryApkIconPreview").textContent="";$("aryApkIconPreview").style.backgroundImage='url("'+URL.createObjectURL(blob)+'")';status("Ikon siap digunakan.");}catch(e){status("Logo tidak bisa diproses: "+e.message,true)}
});
$("aryApkPreviewBtn").addEventListener("click",preview);
$("aryApkExport").addEventListener("click",exportProject);
$("aryApkBuild").addEventListener("click",build);
renderLastApkVersion();validate();if(!root.hidden&&root.classList.contains("active"))schedulePreview(true);availability();
document.addEventListener("aryanzz:panel-opened",event=>{
 if(event.detail?.panelId==="codeToApk"){schedulePreview(true);return;}
 clearTimeout(previewTimer);
 frame.remove();frame.removeAttribute("srcdoc");previewSource="";
 closePreview();
});
// SPA navigation can open this tool after the Android compiler finishes booting.
// Recheck the real backend on every visit, not only on the first page load.
document.addEventListener("click",event=>{
 const target=event.target instanceof Element?event.target.closest('[data-panel="codeToApk"]'):null;
 if(target){setTimeout(availability,60);schedulePreview(true);}
});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!root.hidden&&root.classList.contains("active"))availability()});
window.addEventListener("aryanzz:membership-updated",refreshBranding);
function importSource(source){
 const value=String(source||"");
 if(!value.trim()||value.length>250000){status("Kode AI kosong atau melebihi 250 KB.",true);return false;}
 const result=window.ARYANZZParseApkSource?.parse?.(value);
 if(!result||result.errors.length){
  status("Kode AI belum bisa diimpor: "+(result?.errors?.join(" ")||"parser tidak siap."),true);return false;
 }
 codeBox.value=value;
 codeBox.dispatchEvent(new Event("input",{bubbles:true}));
 storeDraft();schedulePreview(true);
 status("Kode dari ARYANZZ AI berhasil diimpor. Preview tersedia; periksa persyaratan untuk Build APK.");
 return true;
}
window.ARYANZZCodeToAPK=Object.freeze({validate,checkServer:availability,refreshBranding,importSource});
})();