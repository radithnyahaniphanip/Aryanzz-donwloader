(() => {
"use strict";
const $ = id => document.getElementById(id);
const root = $("codeToApk"); if (!root) return;
const codeBox = $("aryApkSource"),frame=$("aryApkPreview");
const samples = {
html:'<!doctype html>\n<html lang="id"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="text-align:center;padding:50px;background:#0b1932;color:white;font:18px system-ui"><h1>Halo Android!</h1><p>Base ARYANZZ APK</p><button onclick="alert(\'Berhasil!\')">Klik aku</button></body></html>',
javascript:'document.body.innerHTML="<h1 style=\\"text-align:center\\">Halo dari JavaScript!</h1>";',
css:'body { background: #0b1932; color: #fff; text-align: center; font-family: system-ui; padding: 50px; }\nh1 { color: #81e0f3; }',
java:'package app.aryanzz.myapp;\nimport android.app.Activity;\nimport android.os.Bundle;\nimport android.widget.TextView;\npublic class MainActivity extends Activity {\n  @Override public void onCreate(Bundle state) {\n    super.onCreate(state);\n    TextView text = new TextView(this);\n    text.setText("Halo ARYANZZ Android!");\n    text.setTextSize(24);\n    setContentView(text);\n  }\n}',
python:'def main():\n    print("Halo dari ARYANZZ")\n\nif __name__ == "__main__":\n    main()\n'
};
const drafts={...samples};let lang="html",logoBytes=null,buildAvailable=false,busy=false,supportedLanguages=[];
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
   code:Number($("aryApkVersionCode").value),language:lang,timestamp:Date.now()
  }));
 }catch{}
 renderLastApkVersion();
}

function pkg(){return $("aryApkPackage").value.trim()}
function setLanguage(value){
 if(!Object.hasOwn(drafts,value))return;drafts[lang]=codeBox.value;lang=value;codeBox.value=drafts[value];
 root.querySelectorAll("[data-apk-language]").forEach(button=>{const current=button.dataset.apkLanguage===value;button.classList.toggle("active",current);button.setAttribute("aria-pressed",String(current))});
 $("aryApkPreviewBtn").disabled=!["html","javascript","css"].includes(lang);
 $("aryApkPreviewNote").textContent=lang==="java"?"Java: gunakan Activity Android lengkap, tidak dapat dipreview di browser.":lang==="python"?"Python 3.11 memakai runtime Chaquopy. Kode standar didukung; library khusus PC belum tentu kompatibel.":"Preview terisolasi dalam iframe sandbox.";
 validate();
}
function escapeXml(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]))}
const watermark='<style>.aryanzz-credit{position:fixed;bottom:8px;left:8px;background:#081628cc;color:#a5cce7;padding:4px 7px;border-radius:5px;font:10px system-ui;pointer-events:none;z-index:99999}</style><small class="aryanzz-credit">Base ARYANZZ APK</small>';
function html(){
 let text=codeBox.value;
 if(lang==="javascript")text='<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><body><script>'+text.replace(/<\/script/gi,"<\\/script")+'<\/script></body></html>';
 if(lang==="css")text='<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+text.replace(/<\/style/gi,"<\\/style")+'</style><body><h1>ARYANZZ APP</h1><p>Pratinjau CSS kamu.</p></body></html>';
 return /<\/body\s*>/i.test(text)?text.replace(/<\/body\s*>/i,watermark+"</body>"):text+watermark;
}
function preview(){if(!["html","javascript","css"].includes(lang))return;frame.srcdoc=html();status("Preview dijalankan secara terisolasi.")}
function requirements(){
 const nameOk=name().length>=2&&name().length<=40,pkgOk=/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/.test(pkg());
 const version=$("aryApkVersionName").value.trim(),code=Number($("aryApkVersionCode").value),text=codeBox.value;
 const values=[["Nama aplikasi 2–40 karakter",nameOk],["Package name Android valid",pkgOk],["Versi dan version code valid",/^[A-Za-z0-9][A-Za-z0-9._-]{0,29}$/.test(version)&&Number.isSafeInteger(code)&&code>0&&code<=2100000000],["Kode tersedia, maksimal 250 KB",!!text.trim()&&new TextEncoder().encode(text).length<=250000]];
 if(lang==="java")values.push(["Class MainActivity dan package harus cocok",text.includes("public class MainActivity")&&text.includes("package "+pkg()+";")]);
 return values;
}
function validate(){
 const items=requirements(),list=$("aryApkRequirements");list.replaceChildren();
 for(const [label,ok] of items){const row=document.createElement("div");row.className="ary-apk-req";row.dataset.ok=String(ok);row.setAttribute("role","listitem");row.textContent=(ok?"✓ ":"○ ")+label;list.append(row)}
 const okay=items.every(([,ok])=>ok);
 $("aryApkExport").disabled=!okay||busy;$("aryApkBuild").disabled=!okay||busy||!buildAvailable||!supportedLanguages.includes(lang);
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

function pythonProject(p, iconData) {
 const ver=$("aryApkVersionName").value.trim(),vc=Number($("aryApkVersionCode").value),min=Number($("aryApkMinSdk").value);
 const enc=btoa(Array.from(new TextEncoder().encode(codeBox.value),b=>String.fromCharCode(b)).join(""));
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
 "    TextView footer=new TextView(this);",
 '    footer.setText("© Base ARYANZZ APK");',
 "    footer.setTextColor(0xffa2c8e0); footer.setTextSize(11); footer.setPadding(14,6,14,6);",
 "    column.addView(footer,new LinearLayout.LayoutParams(-1,-2));",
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
 ["README.md","# "+name()+"\n\nAndroid Studio project with Chaquopy 17.2, Python 3.11. Build > Build APK(s). External Python packages are not automatically installed. © Base ARYANZZ APK.\n"]
 ];
 for(const d of ["mdpi","hdpi","xhdpi","xxhdpi","xxxhdpi"])files.push(["app/src/main/res/mipmap-"+d+"/ic_launcher.png",iconData]);
 return files;
}
function project(iconData){
 if(lang==="python")return pythonProject(pkg(),iconData);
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
 ["app/src/main/java/"+p.replace(/\./g,"/")+"/MainActivity.java",lang==="java"?codeBox.value:makeJava(p)],
 ["app/src/main/res/mipmap-mdpi/ic_launcher.png",iconData],
 ["app/src/main/res/mipmap-hdpi/ic_launcher.png",iconData],
 ["app/src/main/res/mipmap-xhdpi/ic_launcher.png",iconData],
 ["app/src/main/res/mipmap-xxhdpi/ic_launcher.png",iconData],
 ["app/src/main/res/mipmap-xxxhdpi/ic_launcher.png",iconData],
 ["LICENSE-ARYANZZ.txt","Base ARYANZZ APK\n\nTemplate builder dan atribusi milik ARYANZZ. Hak cipta kode pengguna tetap milik penulis kode.\n"],
 ["README.md","# "+name()+"\n\nProyek Android Studio, bukan APK terkompilasi.\nBuka folder di Android Studio (JDK 17, SDK 35), lalu Build > Build APK(s).\nHasil debug: app/build/outputs/apk/debug/app-debug.apk.\nTandatangani APK rilis dengan keystore milik sendiri.\n\nBase ARYANZZ APK.\n"]
 ];
 if(lang!=="java")files.push(["app/src/main/assets/index.html",html()]);
 return files;
}
function download(blob,filename){const u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),20000)}
async function exportProject(){
 if(!validate())return status("Lengkapi persyaratan dulu.",true);
 try{status("Mempersiapkan berkas proyek…");download(zip(project(await icon())),name().replace(/[^a-z0-9_-]/gi,"-")+"-android-project.zip");progress(0,"APK belum dibuild");status("Proyek Android Studio berhasil diunduh. Untuk APK instalasi gunakan tombol Build APK.");}
 catch(e){status("Ekspor gagal: "+e.message,true)}
}
const sleep=n=>new Promise(resolve=>setTimeout(resolve,n));
async function build(){
 if(!buildAvailable||busy||!validate()||!supportedLanguages.includes(lang))return;
 busy=true;validate();$("aryApkInstall").hidden=true;progress(0,"Mengirim proyek ke mesin build…");
 try{
 const png=await icon(),base64=btoa(Array.from(png,n=>String.fromCharCode(n)).join(""));
 const payload={language:lang,source:codeBox.value,appName:name(),packageName:pkg(),versionName:$("aryApkVersionName").value.trim(),versionCode:Number($("aryApkVersionCode").value),minSdk:Number($("aryApkMinSdk").value),internet:$("aryApkInternet").checked,iconBase64:base64};
 const response=await fetch("/api/apk-builder/build",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify(payload)}),result=await response.json().catch(()=>({}));
 if(!response.ok||!result.jobId)throw Error(result.error||"Mesin build belum menerima pekerjaan.");
 for(let n=0;n<180;n++){
  await sleep(3000);
  const r=await fetch("/api/apk-builder/build/"+encodeURIComponent(result.jobId),{cache:"no-store",credentials:"same-origin"}),out=await r.json().catch(()=>({}));
  if(!r.ok||out.state==="failed")throw Error(out.error||"Build gagal.");
  if(out.state==="completed"){
   const url=new URL(out.downloadUrl,location.origin);
   if(url.origin!==location.origin||!url.pathname.startsWith("/api/apk-builder/download/"))throw Error("Tautan APK tidak valid.");
   const a=$("aryApkInstall");a.href=url.pathname+url.search;a.download=name().replace(/[^a-z0-9_-]/gi,"-")+".apk";a.hidden=false;
   progress(100,"APK berhasil dikompilasi");saveLastApkVersion();status("APK siap diunduh. Instalasi harus disetujui pengguna Android.");return;
  }
  progress(Math.min(99,Number(out.percent)||0),out.message||"Kompilasi Android berlangsung…");
 }
 throw Error("Build melebihi batas waktu.");
 }catch(e){progress(0,"Build belum berhasil");status("Build gagal: "+e.message,true)}
 finally{busy=false;validate()}
}
async function availability(){
 if(busy)return;
 let message="Ekspor ZIP tersedia. Mesin APK belum siap atau kunci server belum dipasang.";
 try{
  const r=await fetch("/api/apk-builder/config",{cache:"no-store",credentials:"same-origin"}),j=r.ok?await r.json():{};
  buildAvailable=j.enabled===true&&j.platform==="android-sdk";
  supportedLanguages=buildAvailable&&Array.isArray(j.languages)?j.languages.filter(x=>Object.hasOwn(drafts,x)):[];
  if(!buildAvailable&&j.message)message=j.message;
 }catch{buildAvailable=false;supportedLanguages=[]}
 validate();
 if(buildAvailable)status("Mesin Android aktif: "+supportedLanguages.map(x=>x.toUpperCase()).join(", ")+". Build APK mengompilasi hasil nyata.");
 else status(message);
}
root.querySelectorAll("[data-apk-language]").forEach(button=>button.addEventListener("click",()=>setLanguage(button.dataset.apkLanguage)));
codeBox.value=samples.html;
codeBox.addEventListener("input",validate);
["aryApkName","aryApkPackage","aryApkVersionName","aryApkVersionCode","aryApkMinSdk","aryApkInternet"].forEach(id=>$(id).addEventListener("input",validate));
$("aryApkUpload").addEventListener("change",async event=>{
 const file=event.target.files?.[0];if(!file)return;
 if(file.size>250000)return status("Ukuran kode maksimal 250 KB.",true);
 const ext=file.name.split(".").pop().toLowerCase(),newLang=({html:"html",htm:"html",js:"javascript",css:"css",java:"java",py:"python"})[ext];
 if(!newLang)return status("Format kode tidak didukung.",true);
 const importedText=await file.text();setLanguage(newLang);codeBox.value=importedText;drafts[newLang]=importedText;validate();$("aryApkFileName").textContent=file.name;status("Source berhasil dimuat.");
});
$("aryApkIconInput").addEventListener("change",async event=>{
 const file=event.target.files?.[0];if(!file)return;
 if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>2000000)return status("Logo harus PNG/JPG/WebP maksimal 2 MB.",true);
 try{const image=await createImageBitmap(file),canvas=document.createElement("canvas");canvas.width=canvas.height=192;const ctx=canvas.getContext("2d"),side=Math.min(image.width,image.height);ctx.fillStyle="#081628";ctx.fillRect(0,0,192,192);ctx.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,192,192);image.close();const blob=await new Promise((resolve,reject)=>canvas.toBlob(v=>v?resolve(v):reject(Error("Ikon gagal")),"image/png"));logoBytes=new Uint8Array(await blob.arrayBuffer());$("aryApkIconPreview").textContent="";$("aryApkIconPreview").style.backgroundImage='url("'+URL.createObjectURL(blob)+'")';status("Ikon siap digunakan.");}catch(e){status("Logo tidak bisa diproses: "+e.message,true)}
});
$("aryApkPreviewBtn").addEventListener("click",preview);
$("aryApkExport").addEventListener("click",exportProject);
$("aryApkBuild").addEventListener("click",build);
setLanguage("html");renderLastApkVersion();preview();availability();
// SPA navigation can open this tool after the Android compiler finishes booting.
// Recheck the real backend on every visit, not only on the first page load.
document.addEventListener("click",event=>{
 const target=event.target instanceof Element?event.target.closest('[data-panel="codeToApk"]'):null;
 if(target)setTimeout(availability,60);
});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!root.hidden&&root.classList.contains("active"))availability()});
window.ARYANZZCodeToAPK=Object.freeze({validate,checkServer:availability});
})();