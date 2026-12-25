import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const html=read("public/index.html"),security=read("public/privacy-controls.js"),css=read("public/privacy-controls.css");
const notifications=read("public/notifications.js"),sw=read("public/sw.js");
const notes=JSON.parse(read("public/release-notes.json"));
for(const asset of ["privacy-controls.js","notifications.js","privacy-controls.css"])
 assert.ok(html.includes("/"+asset),asset+" must be loaded");
assert.ok(html.indexOf("/privacy-controls.js")<html.indexOf("/notifications.js"),"Privacy DOM must initialize before notifications");
assert.match(security,/dataset\.nav="privacy"/);
assert.match(security,/navMember|member\.after\(button\)/);
assert.match(security,/id="aryPrivacyHttps"/);assert.match(security,/id="aryPrivacyServer"/);
assert.match(security,/aryPrivacyClearHistory/);assert.match(security,/aryPrivacyNotifyEnabled/);
assert.match(security,/resetLegacyTheme/);
assert.doesNotMatch(security,/data-ary-appearance-choice="light"/);
assert.doesNotMatch(css,/data-ary-appearance="light"/);
assert.match(security,/id="aryNotifList"/);assert.match(security,/id="aryNotifBadge"/);
assert.match(security,/id="aryNotifUnreadCount"/);assert.match(security,/id="aryNotifSyncStatus"/);
assert.match(security,/data-notif-filter="maintenance"/);
assert.match(css,/\.ary-notif-item\.type-maintenance/);
assert.match(css,/\.ary-notif-overview/);
assert.match(notifications,/maintenance:"Pemeliharaan"/);
assert.match(notifications,/\["update","fix","feature","maintenance"\]/);
assert.match(notifications,/aryanzz:download-complete/);
assert.match(notifications,/aryanzz:download-failed/);
assert.match(notifications,/aryanzz:download-start/);
assert.match(notifications,/release-notes\.json/);
assert.match(notifications,/aryanzz:privacy-notifications/);
assert.doesNotMatch(notifications,/MutationObserver/,"Only real download events are evidence of completion");
assert.ok(Array.isArray(notes.notes)&&notes.notes.length>=3);
assert.ok(notes.notes.every(n=>n.id&&n.title&&n.body&&Array.isArray(n.details)&&n.details.length),"Release notes must be concrete");
assert.doesNotMatch(security,/aryPrivacyHideAds|aryPrivacyAdsStatus|Iklan website|ads-entitlement/);
assert.doesNotMatch(html,/site-ads\.js|site-ads\.css|support-promo\.js|support-promo\.css/);
assert.doesNotMatch(sw,/site-ads\.js|site-ads\.css/);
assert.match(notifications,/RETIRED_AD_NOTES/);
assert.match(sw,/release-notes\.json/);
console.log("ARYANZZ Privacy and notifications passed; all advertising controls and scripts are absent.");
assert.match(security,/Versi halaman ini<\/span><strong id="aryNotifLocalBuild"/);
assert.match(security,/id="aryNotifServerBuild" hidden/);
assert.match(notifications,/localBuildLabel\.textContent=localBuild/);
assert.match(notifications,/historicalInstall=installed&&installed!==localBuild/);
assert.match(notifications,/RIWAYAT PEMBARUAN/);

if(process.env.ARYANZZ_TAP_PLAYWRIGHT){
 const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT);
 const {createServer}=await import("node:http");
 const assets=new Map(["privacy-controls.js","notifications.js","privacy-controls.css","notifications-readable.css"].map(p=>["/"+p,read("public/"+p)]));
 const app='<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="aryanzz-build-id" content="2.0.7735"><link rel="stylesheet" href="/privacy-controls.css"><link rel="stylesheet" href="/notifications-readable.css"><div id="home"><div class="v674-top-actions"></div></div><nav class="nav"><button data-nav="membership">Paket</button></nav><div id="toolsArea"></div><script src="/privacy-controls.js" defer></script><script src="/notifications.js" defer></script>';
 const server=createServer((request,response)=>{
  const p=request.url;
  if(p==="/")response.writeHead(200,{"Content-Type":"text/html; charset=utf-8"}).end(app);
  else if(assets.has(p))response.writeHead(200,{"Content-Type":p.endsWith(".js")?"text/javascript":"text/css"}).end(assets.get(p));
  else response.writeHead(200,{"Content-Type":"application/json"}).end('{"notes":[],"security":{"active":true}}');
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const b=await chromium.launch({headless:true,executablePath:process.env.ARYANZZ_TAP_CHROME||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const page=await b.newPage({viewport:{width:360,height:780},isMobile:true,hasTouch:true});
  await page.addInitScript(()=>{
   if(localStorage.getItem("aryanzz-notifications-v2"))return;
   localStorage.setItem("aryanzz-notifications-v2",JSON.stringify([{
    id:"installed-2.0.5281",type:"update",title:"Pembaruan ARYANZZ selesai",
    body:"Versi 2.0.5281 berhasil dipasang.",createdAt:Date.now()-10000,date:"30/11/2026",read:false,details:["Rincian lama"]
   }]));
  });
  const href="http://127.0.0.1:"+server.address().port;
  async function check(){
   await page.locator("#aryNotifBell").tap();
   const panel=page.locator("#aryNotifications");
   await panel.waitFor();
   assert.equal(await panel.locator("#aryNotifLocalBuild").textContent(),"2.0.7735");
   assert.equal(await panel.getByText("RIWAYAT PEMBARUAN",{exact:true}).count(),1);
   assert.equal(await panel.getByText("Pembaruan terdahulu · 2.0.5281",{exact:true}).count(),1);
   assert.equal(await panel.locator("#aryNotifList progress").count(),0);
   assert.equal(await panel.getByText("Rincian perubahan · 1",{exact:true}).count(),1);
   const emit=version=>page.evaluate(v=>window.dispatchEvent(new CustomEvent("aryanzz:update-latest",{detail:{version:v}})),version);
   await emit("2.0.7740");
   assert.equal(await panel.locator("#aryNotifServerBuild").textContent(),"Versi server: 2.0.7740");
   assert.equal(await panel.locator("#aryNotifLocalBuild").textContent(),"2.0.7735");
   await emit("2.0.7735");assert.ok(await panel.locator("#aryNotifServerBuild").isHidden());
   assert.ok(await panel.locator(".ary-notif-build").evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  }
  await page.goto(href);await check();
  await page.reload();await check();
  console.log("Chromium 360px: active build, distinct server version, preserved older history after reload PASS");
 }finally{await b.close();await new Promise(r=>server.close(r));}
}
