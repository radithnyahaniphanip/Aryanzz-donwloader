"use strict";
const fs=require("node:fs"),path=require("node:path"),{spawn}=require("node:child_process");
const fsp=fs.promises,SDK=process.env.ARYANZZ_ANDROID_SDK_PATH||"/opt/android-sdk",TOOLS=path.join(SDK,"build-tools","35.0.0");
const AAPT2=path.join(TOOLS,"aapt2"),ZIPALIGN=path.join(TOOLS,"zipalign"),APKSIGNER=path.join(TOOLS,"apksigner");
const ANDROID_JAR=path.join(SDK,"platforms","android-35","android.jar");
const DEX=process.env.ARYANZZ_WEBVIEW_DEX||"/opt/aryanzz-runtime/classes.dex",KEYSTORE=process.env.ARYANZZ_ANDROID_KEYSTORE||"/opt/aryanzz-runtime/debug.keystore";
function dexFiles(){
 try{
  return fs.readdirSync(path.dirname(DEX)).filter(file=>/^classes(?:[2-9][0-9]*)?\.dex$/.test(file)&&fs.statSync(path.join(path.dirname(DEX),file)).isFile()).sort((a,b)=>{
   const order=x=>x==="classes.dex"?1:Number(x.replace(/\D/g,""))||999;
   return order(a)-order(b);
  });
 }catch{return []}
}
function containsMainActivity(){
 try{return dexFiles().some(name=>fs.readFileSync(path.join(path.dirname(DEX),name))
  .includes(Buffer.from("Lapp/aryanzz/warmup/MainActivity;")))}catch{return false}
}
const xml=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&apos;"}[c]));
function available(){
 return [AAPT2,ZIPALIGN,APKSIGNER,ANDROID_JAR,DEX,KEYSTORE,"/usr/bin/zip"].every(x=>{
  try{return fs.statSync(x).isFile()}catch{return false}
 })&&containsMainActivity();
}
function run(cmd,args,cwd,timeout=60000){
 return new Promise((resolve,reject)=>{
  let tail="",closed=false,expired=false;
  const p=spawn(cmd,args,{cwd,stdio:["ignore","pipe","pipe"],env:{...process.env,JAVA_TOOL_OPTIONS:"-Djdk.lang.Process.launchMechanism=FORK"}});
  const t=setTimeout(()=>{expired=true;p.kill("SIGKILL")},timeout);
  const read=x=>{tail=(tail+x.toString("utf8")).slice(-1800)};
  p.stdout.on("data",read);p.stderr.on("data",read);
  p.on("error",e=>{if(closed)return;closed=true;clearTimeout(t);reject(Error(path.basename(cmd)+" tidak dapat dimulai: "+e.message))});
  p.on("close",code=>{
   if(closed)return;closed=true;clearTimeout(t);
   if(code===0&&!expired)return resolve();
   reject(Error(path.basename(cmd)+(expired?" melewati batas waktu":" gagal (exit "+code+")")+": "+tail.slice(-900)));
  });
 });
}
function androidManifest(data){
 return '<?xml version="1.0" encoding="utf-8"?>\n'+
  '<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="'+xml(data.packageName)+'" android:versionCode="'+data.versionCode+'" android:versionName="'+xml(data.versionName)+'">'+
  '<uses-sdk android:minSdkVersion="'+data.minSdk+'" android:targetSdkVersion="35"/>'+
  (data.internet?'<uses-permission android:name="android.permission.INTERNET"/>':"")+
  '<application android:label="'+xml(data.appName)+'" android:icon="@mipmap/ic_launcher" android:allowBackup="false" android:usesCleartextTraffic="false" android:theme="@android:style/Theme.Material.Light.NoActionBar">'+
  '<activity android:name="app.aryanzz.warmup.MainActivity" android:exported="true">'+
  '<intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter>'+
  '</activity></application></manifest>';
}
async function compileDirectWebview(directory,data,html,progress){
 if(!available())throw Error("Komponen APK Android langsung belum tersedia di mesin ARYANZZ.");
 const work=path.join(directory,"direct"),res=path.join(work,"res");
 await fsp.mkdir(path.join(work,"assets"),{recursive:true});
 await fsp.writeFile(path.join(work,"AndroidManifest.xml"),androidManifest(data));
 await fsp.writeFile(path.join(work,"assets","index.html"),html);
 const bytecode=dexFiles();
 if(!bytecode.length||!containsMainActivity())throw Error("Activity Android tidak ditemukan pada berkas DEX. APK tidak boleh dikirim karena akan langsung crash.");
 for(const filename of bytecode)await fsp.copyFile(path.join(path.dirname(DEX),filename),path.join(work,filename));
 for(const density of ["mdpi","hdpi","xhdpi","xxhdpi","xxxhdpi"]){
  const target=path.join(res,"mipmap-"+density);
  await fsp.mkdir(target,{recursive:true});
  await fsp.writeFile(path.join(target,"ic_launcher.png"),data.icon);
 }
 const compiled=path.join(work,"resources.zip"),unsigned=path.join(work,"unsigned.apk"),aligned=path.join(work,"aligned.apk");
 progress(25,"Menyiapkan gambar dan resource Android…");
 await run(AAPT2,["compile","--dir",res,"-o",compiled],work);
 progress(42,"Membentuk AndroidManifest dan APK…");
 await run(AAPT2,["link","-o",unsigned,"-I",ANDROID_JAR,"--manifest",path.join(work,"AndroidManifest.xml"),"-R",compiled],work);
 progress(59,"Mengemas HTML dan bytecode WebView…");
 await run("/usr/bin/zip",["-q","-0",unsigned,...bytecode,"assets/index.html"],work);
 progress(75,"Merapikan APK dan menandatangani debug…");
 await run(ZIPALIGN,["-f","4",unsigned,aligned],work);
 const output=path.join(directory,"app","build","outputs","apk","debug","app-debug.apk");
 await fsp.mkdir(path.dirname(output),{recursive:true});
 await run(APKSIGNER,["sign","--ks",KEYSTORE,"--ks-key-alias","androiddebugkey",
  "--ks-pass","pass:android","--key-pass","pass:android","--out",output,aligned],work,90000);
 progress(93,"Memverifikasi APK Android…");
 await run(APKSIGNER,["verify","--verbose",output],work,30000);
 return output;
}
module.exports={compileDirectWebview,available,androidManifest,dexFiles,containsMainActivity};