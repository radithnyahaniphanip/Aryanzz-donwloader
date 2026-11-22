import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
const require=createRequire(import.meta.url);
const direct=require("../integrations/apk-builder/direct-webview.cjs");
const directManifest=direct.androidManifest({packageName:"app.aryanzz.tester",versionCode:1,versionName:"1.0.0",minSdk:23,appName:"Uji Mini Game",internet:false});
assert.match(directManifest, /app\.aryanzz\.warmup\.MainActivity/);
assert.match(directManifest, /app\.aryanzz\.tester/);
assert.ok(!directManifest.includes("android.permission.INTERNET"));
assert.equal(direct.available(),false,"CI runner lacks the Android image SDK and compiled WebView DEX");
const port=39143;
const child=spawn(process.execPath,["integrations/apk-builder/server.cjs"],{
  cwd:process.cwd(),
  env:{...process.env,PORT:String(port),ARYANZZ_APK_BUILD_TOKEN:"_".repeat(48)},
  stdio:"ignore"
});
const base="http://127.0.0.1:"+port;
try{
  let alive=false;
  for(let i=0;i<50;i++){
    try{const r=await fetch(base+"/health");if(r.ok){alive=true;break}}catch{}
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.ok(alive,"Isolated server should start");
  const config=await (await fetch(base+"/config")).json();
  assert.equal(config.ok,true);
  assert.equal(config.enabled,false,"No Android SDK on GitHub runner => cannot advertise Build APK");
  const refused=await fetch(base+"/build",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({})});
  assert.equal(refused.status,403,"Unauthenticated builds must be rejected");
  const bogus=await fetch(base+"/internal/github-actions/secret",{headers:{authorization:"Bearer invalid"}});
  assert.equal(bogus.status,403,"Unsigned GitHub OIDC identity must never disclose the build token");
  console.log("PASS APK security: no fake ready state, no unauthenticated build, no unsigned OIDC bootstrap.");
}finally{
  child.kill();
}
