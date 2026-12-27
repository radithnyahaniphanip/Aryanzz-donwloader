import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createServer} from "node:http";
import {Script,runInNewContext} from "node:vm";
import {createHash} from "node:crypto";
const read=p=>readFileSync(new URL("../public/"+p,import.meta.url),"utf8");
const sw=read("sw.js"),manager=read("update-manager.js"),notifications=read("notifications.js");
for(const source of [sw,manager,notifications])new Script(source);
const shelled=[...sw.match(/const SHELL=\[(.*?)\];/s)[1].matchAll(/"([^"]+)"/g)].map(r=>r[1]);
assert.equal(new Set(shelled).size,shelled.length,"exact manifest count requires unique release assets");
assert.ok(sw.includes("matchesReleaseFile(file,bytes)")&&sw.includes("verifiedRelease()"),"staged/active version has actual digest and persistent proof");
assert.ok(sw.includes("BUILD_CACHE.test(k)")&&sw.includes("getReleaseProof(previous)")&&sw.includes("after.every(client=>known.has(client.id))"),"application-only cache cleanup and waiting protects unknown sibling tabs");
assert.ok(manager.includes('const m=await latestManifest();confirmLatest(m);')&&manager.includes('if(m.buildId!==requested)'),"stale action cannot install a version");
assert.ok(manager.includes('if(refresh!==job||active?.buildId!==version||active.releaseVerified!==true)')&&manager.includes('if(version===localVersion)'),"100% only after worker proof and correct page");
assert.ok(notifications.includes('canShowAction(n.action.version)')&&notifications.includes('Pasang pembaruan lagi'));
// Stage/consent may finish after another deploy. Even all consenting
// windows must not make an old candidate explicitly claim the origin.
const activation=sw.slice(sw.indexOf("let lastActivationCheck="),sw.indexOf('self.addEventListener("message"'));
let forced=0,published="2.0.9012";
function activationFixture(){
 return runInNewContext(activation+"\nrequestSafeActivation",{
  URL,AbortSignal,BUILD_ID:"2.0.9011",verifiedRelease:async()=>true,
  self:{location:{origin:"https://fixture.aryanzz.test"},clients:{matchAll:async()=>[]},
   skipWaiting:async()=>{forced++;}},
  fetch:async(url,opts)=>{
   assert.equal(opts.redirect,"error");assert.equal(url.origin,"https://fixture.aryanzz.test");
   return {ok:true,url:url.href,json:async()=>({buildId:published})};
  }
 });
}
await activationFixture()();assert.equal(forced,0,"superseded candidate must not call skipWaiting");
published="2.0.9011";
await activationFixture()();assert.equal(forced,1,"still-latest safe candidate may be explicitly activated");
console.log("PASS: exact latest-only, verified staging, safe tab gate, and persistent completion contract");

if(process.env.ARYANZZ_TAP_PLAYWRIGHT){
 const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT);
 const scripts={"notifications.js":notifications,"update-manager.js":manager};
 const downloader=read("downloader.js");
 const begin=downloader.indexOf("  function publishDownloadState(){");
 const end=downloader.indexOf("  publishDownloadState();",begin);
 assert.ok(begin>=0&&end>begin);
 const publish=downloader.slice(begin,end);
 const setDownloaderBusy=(page,active)=>page.evaluate(({publish,active})=>{
  const send=new Function("activeDownloadController","activeDownloadFfmpeg",publish+"\npublishDownloadState();");
  send(active?new AbortController():null,null);
 },{publish,active});
 const versions=["2.0.9010","2.0.9011"];let current=versions[0],corrupt=false,delayMs=0,autoFixture=false;
 const transfers=new Map();let unwantedRedirects=0;
 const status=(res,content,type="application/json",code=200)=>{res.writeHead(code,{"content-type":type,"cache-control":"no-store"});res.end(content);};
 function asset(path,v){
  if(path==="/"){return Buffer.from('<!doctype html><html lang="id"'+(autoFixture?' data-ary-update-mode="automatic"':'')+'><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="aryanzz-build-id" content="'+v+'"><title>ARYANZZ update fixture</title>'+
   '<button id="aryNotifBell">Notifikasi</button><span id="aryNotifBadge" hidden></span><section id="aryNotifications" hidden><div id="aryNotifList"></div></section>'+
   '<div role="progressbar" class="progress-track is-idle" aria-valuenow="0">Idle</div><div role="progressbar" aria-valuenow="100">Finished</div><div id="fixtureActive">Transfer</div><div hidden><iframe class="ary-playlist-player" id="fixtureEmbed" title="Existing player" hidden></iframe><div class="ary-curated-sintel"><progress id="hiddenTransfer" hidden></progress></div></div><label>Isian aktif <input id="activeDraft"></label><script defer src="/notifications.js?v='+v+'"></script><script defer src="/update-manager.js?v='+v+'"></script></html>');}
  if(path==="/emote-studio.html")return Buffer.from("/* release "+v+" "+("0123456789".repeat(20000))+" */");
  return Buffer.from(scripts[path.slice(1)]||"");
 }
 const paths=["/","/notifications.js","/update-manager.js","/emote-studio.html"];
 const server=createServer((req,res)=>{
  const url=new URL(req.url,"http://localhost");
  if(url.pathname==="/release-manifest.json"){
   const files=paths.map(path=>{
    const body=asset(path,current);return {url:path+"?v="+current,name:path.slice(1)||"index.html",bytes:body.length,sha256:createHash("sha256").update(body).digest("hex")};
   });
   return status(res,JSON.stringify({buildId:current,totalBytes:files.reduce((s,f)=>s+f.bytes,0),files}));
  }
  if(url.pathname==="/sw.js"){
   const script=sw.replace(/const SHELL=\[.*?\];/s,"const SHELL="+JSON.stringify(paths.map(path=>path+"?v="+current))+";").replaceAll("__ARYANZZ_VERSION__",current);
   return status(res,script,"application/javascript");
  }
  if(url.pathname==="/release-notes.json")return status(res,JSON.stringify({notes:[]}));
  if(url.pathname==="/api/health")return status(res,JSON.stringify({buildId:current}));
  if(url.pathname==="/emote-studio.html"){
   unwantedRedirects++;res.writeHead(308,{location:"/emote-studio"+url.search});res.end();return;
  }
  if(paths.includes(url.pathname)||url.pathname==="/emote-studio"){
   const v=url.searchParams.get("v")||current;
   let body=asset(url.pathname==="/emote-studio"?"/emote-studio.html":url.pathname,v);
   if(url.pathname==="/emote-studio"){
    transfers.set(v,(transfers.get(v)||0)+1);
    if(corrupt&&v===current){body=Buffer.from(body);body[14]=body[14]^1;}
    res.writeHead(200,{"content-type":"application/javascript","cache-control":"no-store"});
    res.write(body.subarray(0,1024));
    setTimeout(()=>res.end(body.subarray(1024)),delayMs);return;
   }
   return status(res,body,url.pathname==="/"?"text/html; charset=utf-8":"application/javascript");
  }
  return status(res,"{}",undefined,404);
 });
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const origin="http://127.0.0.1:"+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.ARYANZZ_TAP_CHROME||undefined,headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
 const versionOf=async page=>page.evaluate(()=>new Promise(resolve=>{
  const u=navigator.serviceWorker.controller;if(!u){resolve("");return;}
  const c=new MessageChannel();c.port1.onmessage=e=>resolve(e.data.buildId||"");u.postMessage({type:"ARYANZZ_GET_VERSION"},[c.port2]);
 }));
 try{
  const context=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true});
  const page=await context.newPage();
  page.on("pageerror",e=>console.error("page error",e));
  delayMs=1800;
  await page.goto(origin+"/");
  await page.evaluate(async()=>{await caches.open("other-app-cache");await navigator.serviceWorker.register("/sw.js?v=2.0.9010",{scope:"/"});});
  await page.locator("#aryNotifBell").tap();
  await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==="activated");
  assert.equal(await page.getByText(/Pembaruan ARYANZZ (?:selesai|2\.0\.9010 tersedia)/).count(),0,
   "first-ever background setup must not impersonate an update");
  await page.locator("#aryNotifBell").tap();
  delayMs=0;
  assert.equal(await versionOf(page),versions[0]);
  // Invalid storage must neither claim completion nor trigger registration.
  await page.evaluate(()=>localStorage.setItem("aryanzz:update-pending:v1",JSON.stringify({version:"2.0.9010",started:"invalid"})));
  await page.locator("#aryNotifBell").tap();
  assert.equal(await page.getByText("Pembaruan ARYANZZ selesai",{exact:true}).count(),0);
  await page.locator("#aryNotifBell").tap();
  const sibling=await context.newPage();await sibling.goto(origin+"/");
  await sibling.locator("#activeDraft").fill("Jangan dihapus");
  await page.evaluate(()=>{
   const past={id:"available-action-2.0.6753",type:"update",title:"Pembaruan ARYANZZ 2.0.6753 tersedia",createdAt:Date.now(),action:{type:"update-install",version:"2.0.6753",label:"Pasang pembaruan"}};
   localStorage.setItem("aryanzz-notifications-v2",JSON.stringify([past]));
   window.dispatchEvent(new StorageEvent("storage",{key:"aryanzz-notifications-v2"}));
  });
  current=versions[1];corrupt=true;delayMs=1800;
  await page.locator("#aryNotifBell").tap();
  await page.getByRole("button",{name:/Pasang pembaruan ARYANZZ versi 2.0.9011/}).waitFor();
  assert.equal(await page.getByText("Pembaruan ARYANZZ 2.0.6753 tersedia",{exact:true}).count(),0);
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent("aryanzz:update-install",{detail:{version:"2.0.6753"}})));
  await page.getByText(/Versi terbaru untuk situs ini/).waitFor();
  assert.equal(transfers.get(versions[1]),undefined,"stale click must not start installation");
  const action=page.getByRole("button",{name:/Pasang pembaruan ARYANZZ versi 2.0.9011/});
  await action.tap();
  await page.getByRole("progressbar",{name:"File pembaruan terverifikasi"}).waitFor();
  assert.ok(Number(await page.getByRole("progressbar",{name:"File pembaruan terverifikasi"}).getAttribute("value"))<100);
  await page.getByRole("button",{name:/Pasang pembaruan ARYANZZ versi 2.0.9011/}).filter({hasText:"Pasang pembaruan lagi"}).waitFor({timeout:15000}).catch(async e=>{console.error("body",await page.locator("#aryNotifications").innerText(),[...transfers],await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();return {active:r?.active?.scriptURL,installing:r?.installing?.scriptURL,waiting:r?.waiting?.scriptURL};}));throw e;});
  assert.equal(await versionOf(page),versions[0],"corrupt asset never replaces prior active worker");
  assert.equal(await versionOf(sibling),versions[0]);
  await page.evaluate(async()=>{
   // Simulate A active -> B partial -> C successful, with the incomplete
   // cache deliberately created after A, independent of lexical order.
   const partial=await caches.open("aryanzz-build-2.0.9009");
   await partial.put("/partial-only.txt",new Response("must never serve"));
  });
  corrupt=false;
  await sibling.locator("#aryNotifBell").tap(); // learns newest version; draft remains dirty and blocks activation.
  await sibling.getByText("Pembaruan ARYANZZ 2.0.9011 tersedia",{exact:true}).waitFor();
  await action.tap();
  await page.getByText(/Menunggu tab lain aman/).waitFor({timeout:16000});
  assert.equal(await versionOf(page),versions[0],"a second dirty tab blocks skipWaiting");
  assert.equal(transfers.get(versions[1]),2,"native stale-script soft check cannot stage extra assets");
  assert.equal(unwantedRedirects,0,"packaged static alias is fetched directly; no HTTP redirect is followed");
  assert.equal(await sibling.locator("#activeDraft").inputValue(),"Jangan dihapus");
  assert.equal(await page.getByRole("progressbar",{name:"File pembaruan terverifikasi"}).getAttribute("value"),"99");
  // Network-first HTML can already be current while the previous worker
  // still controls a cold page. Recovery must adopt, not reinstall.
  await page.reload();
  await page.locator("#aryNotifBell").tap();
  assert.equal(await page.locator('meta[name="aryanzz-build-id"]').getAttribute("content"),versions[1]);
  await page.getByText(/Menunggu tab lain aman/).waitFor({timeout:10000});
  assert.equal(await page.getByRole("progressbar",{name:"File pembaruan terverifikasi"}).getAttribute("value"),"99");
  assert.equal(await versionOf(page),versions[0],"latest HTML alone is never 100% completion");
  assert.equal(await page.getByText("Pembaruan ARYANZZ selesai",{exact:true}).count(),0);
  assert.equal(transfers.get(versions[1]),2,"refresh must not download a staged update again");
  // A legacy update that never wrote a marker must also be recovered from
  // actual registration; rebuilding state cannot depend on local storage.
  await page.evaluate(()=>localStorage.setItem("aryanzz:update-pending:v1","{malformed"));
  await page.reload();
  await page.locator("#aryNotifBell").tap();
  await page.getByText(/Menunggu tab lain aman/).waitFor({timeout:10000});
  assert.equal(await page.getByRole("progressbar",{name:"File pembaruan terverifikasi"}).getAttribute("value"),"99");
  assert.equal(await versionOf(page),versions[0]);
  assert.equal(transfers.get(versions[1]),2);
  assert.equal(await sibling.locator("#activeDraft").inputValue(),"Jangan dihapus");
  await setDownloaderBusy(sibling,true);
  await sibling.locator("#activeDraft").fill("");
  // Check linger beyond one SW activation-consent interval.
  await new Promise(resolve=>setTimeout(resolve,9000));
  assert.equal(await versionOf(page),versions[0],"actual downloader active-state publisher blocks activation even after draft clears");
  await sibling.evaluate(()=>{document.getElementById("fixtureEmbed").hidden=false;});
  await setDownloaderBusy(sibling,false);
  await new Promise(resolve=>setTimeout(resolve,9000));
  assert.equal(await versionOf(page),versions[0],"mounted official player can still be playing while its workspace is hidden");
  await sibling.evaluate(()=>{
   document.getElementById("fixtureEmbed").hidden=true;
   document.getElementById("hiddenTransfer").hidden=false;
  });
  await new Promise(resolve=>setTimeout(resolve,9000));
  assert.equal(await versionOf(page),versions[0],"curated transfer in hidden workspace is still active");
  await sibling.evaluate(()=>{document.getElementById("hiddenTransfer").hidden=true;});
  // The idle/terminal bars remain visible and must not block.
  await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated'&&navigator.serviceWorker.controller.scriptURL.endsWith('?v=2.0.9011'),{},{timeout:22000});
  assert.equal(await versionOf(page),versions[1]);
  // Activation in another tab must not navigate a page, even after its
  // transfer ends. The new release only becomes visible on explicit reload.
  assert.equal(await sibling.locator('meta[name="aryanzz-build-id"]').getAttribute("content"),versions[0]);
  const reloadAction=sibling.getByRole("button",{name:/Pasang pembaruan ARYANZZ versi 2.0.9011/});
  await reloadAction.filter({hasText:"Muat ulang sekarang"}).waitFor();
  await setDownloaderBusy(sibling,true);
  await reloadAction.tap();
  await sibling.getByText(/Selesaikan unduhan, pemutaran, atau isian/).waitFor();
  assert.equal(await sibling.locator('meta[name="aryanzz-build-id"]').getAttribute("content"),versions[0]);
  await setDownloaderBusy(sibling,false);
  await new Promise(resolve=>setTimeout(resolve,2100));
  assert.equal(await sibling.locator('meta[name="aryanzz-build-id"]').getAttribute("content"),versions[0],"no automatic refresh when transfer ends");
  await reloadAction.tap();
  await sibling.waitForFunction(()=>document.querySelector('meta[name="aryanzz-build-id"]').content==="2.0.9011");
  const names=await page.evaluate(()=>caches.keys());
  assert.ok(names.includes("other-app-cache"));
  assert.ok(names.includes("aryanzz-build-"+versions[0]),"retain incumbent A, not newest-created partial B");
  assert.ok(!names.includes("aryanzz-build-2.0.9009"));
  await page.evaluate(async()=>{const c=await caches.open("aryanzz-build-2.0.9009");await c.put("/partial-only.txt",new Response("must never serve"));});
  await context.setOffline(true);
  assert.equal(await page.evaluate(()=>fetch("/partial-only.txt").then(r=>r.ok).catch(()=>false)),false,"partial cache never satisfies offline fallback");
  await context.setOffline(false);
  if(!await page.locator("#aryNotifications").isVisible())await page.locator("#aryNotifBell").tap();
  await page.getByText("Pembaruan ARYANZZ selesai",{exact:true}).waitFor();
  assert.equal(await page.getByRole("progressbar",{name:"Pembaruan dipasang 100%"}).getAttribute("value"),"100");
  assert.equal(await page.getByText("Pembaruan ARYANZZ selesai",{exact:true}).count(),1);
  assert.equal(await page.getByRole("button",{name:/Pasang pembaruan ARYANZZ versi/}).count(),0);
  console.log("PASS Android-sized Chromium: actual notification, stale CTA, partial hash failure, explicit retry, 99% survives current-HTML cold refresh under old active worker, dirty second tab untouched, active worker acknowledgement and 100% only after latest page.");
  await context.close();
  // The production quiet mode installs by itself, does not emit notification
  // cards, and must keep an in-progress draft / transfer untouched.
  current="2.0.9020";autoFixture=true;corrupt=false;delayMs=300;
  const autoContext=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true});
  const auto=await autoContext.newPage();await auto.goto(origin+"/");
  await auto.evaluate(async()=>{localStorage.setItem("fixture-account","preserve");await navigator.serviceWorker.register("/sw.js?v=2.0.9020",{scope:"/"});});
  await auto.waitForFunction(()=>navigator.serviceWorker.controller?.scriptURL.endsWith("?v=2.0.9020"),{},{timeout:20000});
  const siblingAuto=await autoContext.newPage();await siblingAuto.goto(origin+"/");
  await siblingAuto.locator("#activeDraft").fill("Draft penting");
  current="2.0.9021";
  await siblingAuto.evaluate(()=>window.dispatchEvent(new CustomEvent("aryanzz:update-check")));
  await auto.evaluate(()=>window.dispatchEvent(new CustomEvent("aryanzz:update-check")));
  await auto.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration();return r?.waiting?.scriptURL.endsWith("?v=2.0.9021");},{},{timeout:25000});
  assert.equal(await versionOf(auto),"2.0.9020","a dirty second tab blocks automatic activation");
  assert.equal(await siblingAuto.locator("#activeDraft").inputValue(),"Draft penting");
  assert.equal(await auto.evaluate(()=>JSON.parse(localStorage.getItem("aryanzz-notifications-v2")||"[]").filter(n=>["update","fix","feature","maintenance"].includes(n.type)).length),0);
  await setDownloaderBusy(siblingAuto,true);
  await siblingAuto.locator("#activeDraft").fill("");
  await new Promise(resolve=>setTimeout(resolve,9000));
  assert.equal(await versionOf(auto),"2.0.9020","active download still blocks quiet upgrade");
  await setDownloaderBusy(siblingAuto,false);
  // No update button click: the verified worker activates and the idle page
  // moves to the latest document automatically.
  await auto.waitForFunction(()=>document.querySelector('meta[name="aryanzz-build-id"]').content==="2.0.9021",{},{timeout:50000});
  assert.equal(await versionOf(auto),"2.0.9021");
  assert.equal(await auto.evaluate(()=>localStorage.getItem("fixture-account")),"preserve");
  assert.equal(await auto.evaluate(()=>JSON.parse(localStorage.getItem("aryanzz-notifications-v2")||"[]").filter(n=>["update","fix","feature","maintenance"].includes(n.type)).length),0);
  assert.equal(await auto.locator("#aryNotifications").isVisible(),false);
  await autoContext.close();
  console.log("PASS production quiet mode: automatic verified install and idle reload, no notification cards, dirty sibling and active transfer protected.");
 }finally{await browser.close();server.closeAllConnections();server.close();}
}
