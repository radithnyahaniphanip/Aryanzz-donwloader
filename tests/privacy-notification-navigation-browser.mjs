import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../public/',import.meta.url));
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2'};
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
let manifestOK=false,securityRequests=0,securityMode='missing-headers';
const guest={id:'ARY-FIXTURE123',role:'guest',guest:true,fullName:'Fixture Visitor'};
const server=createServer(async(req,res)=>{try{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname.startsWith('/api/')){
  let data={ok:true,items:[],results:[],data:[]};
  if(pathname==='/api/auth/config')data={ok:true,ready:true,registrationReady:true};
  if(['/api/auth/me','/api/auth/guest/bootstrap'].includes(pathname))data={ok:true,user:guest};
  if(pathname==='/api/security/status'){
   securityRequests++;data={ok:true,security:{active:true,events:{blockedOrigin:999999999}}};
   if(securityMode==='offline'){res.writeHead(503,{'content-type':'application/json'});res.end(JSON.stringify({ok:false}));return;}
   if(securityMode==='complete'){res.writeHead(200,{'content-type':'application/json','content-security-policy':"default-src 'self'; object-src 'none'; frame-ancestors 'none'",'x-content-type-options':'nosniff','x-frame-options':'DENY','strict-transport-security':'max-age=15552000'});res.end(JSON.stringify(data));return;}
  }
  res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(data));return;
 }
 if(pathname==='/release-manifest.json'){const data=Buffer.from('test fixture');res.writeHead(manifestOK?200:503,{'content-type':'application/json'});res.end(JSON.stringify({buildId:'2.0.8723',totalBytes:data.length,files:[{url:'/fixture?v=2.0.8723',bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')}]}));return;}
 const name=pathname==='/'||pathname.startsWith('/tools/')?'index.html':pathname.slice(1),file=path.resolve(root,name);
 if(!file.startsWith(root))throw Error();
 res.setHeader('content-type',mime[path.extname(file)]||'application/octet-stream');const body=await readFile(file);res.end(name==='index.html'?body.toString().replaceAll('__ARYANZZ_VERSION__','2.0.8723'):body);
}catch{res.statusCode=404;res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage'],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 for(const desktop of [true,false]){
  const context=await browser.newContext({viewport:desktop?{width:1440,height:960}:{width:390,height:844},isMobile:!desktop,hasTouch:!desktop,serviceWorkers:'block'});
  await context.route('**/*',r=>r.request().url().startsWith(base)||r.request().url().startsWith('blob:')?r.continue():r.abort());
  await context.addInitScript(()=>{localStorage.setItem('aryanzz.public.guest.id.v1','ARY-FIXTURE123')});
  const p=await context.newPage();
  const ready=async()=>{await p.waitForFunction(()=>window.ARYANZZWorkspaceNavigation);await p.evaluate(async()=>{await window.aryanzzAuthReady;await window.aryanzzGuestReady;});if(await p.locator('#aryAuthClose').isVisible())await p.locator('#aryAuthClose').click()};
  const panel=p.locator('#aryNotifications'),trigger=p.locator('#aryPrivacyOpenNotifications');
  const homeBell=p.locator(desktop?'nav.nav .ary-desktop-notif-trigger':'#aryNotifBell');
  const check=async(button,keyboard=false)=>{
   await button.waitFor({state:'visible'});await (keyboard?button.press('Enter'):button.click());await panel.waitFor({state:'visible'});
   assert.equal(await button.getAttribute('aria-expanded'),'true');assert.equal(await panel.getAttribute('role'),'dialog');
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+4));
   await button.click();await panel.waitFor({state:'hidden'});assert.equal(await button.getAttribute('aria-expanded'),'false');
   await button.click();await panel.waitFor({state:'visible'});await p.keyboard.press('Escape');await panel.waitFor({state:'hidden'});
   assert.equal(await button.evaluate(e=>document.activeElement===e),true);
  };
  manifestOK=false;securityMode='missing-headers';await p.goto(base);await ready();
  assert.equal(await p.locator('#home #aryNotifBell').count(),0);
  assert.equal(await homeBell.isVisible(),false,"No notification trigger in Home");assert.equal(await p.locator("#aryPrivacyServer").textContent(),"Belum diperiksa","Privacy component does not probe on unrelated Home");
  if(desktop)await p.locator('nav.nav button[data-nav="privacy"]').click();
  else {await p.goto(base+'/tools/privasi-notifikasi');await ready()}
  await p.locator('#privacy').waitFor({state:'visible'});
  await p.waitForFunction(()=>document.getElementById('aryPrivacyServer').textContent==='Belum terverifikasi');
  assert.equal(await p.locator('#aryPrivacyHttps').innerText(),'HTTPS tidak aktif');
  assert.equal(await p.locator('#aryPrivacyAccount').innerText(),'Pengunjung');
  assert.equal(await p.locator('#privacy').getByText('999999999').count(),0,"No isolate counter exposed as safety guarantee");
  for(const width of (desktop?[1440]:[320,360,390])){await p.setViewportSize({width,height:844});assert.ok(await p.locator('#privacy').evaluate(e=>e.scrollWidth<=e.clientWidth+2),"Privacy workspace fits "+width);}
  await p.evaluate(()=>{localStorage.setItem('aryanzz.history.v2','[]');localStorage.setItem('aryanzz-download-history-v1','[]');localStorage.setItem('aryanzz.favorites.v2','[]');localStorage.setItem('aryanzz.favorites.v1','[]');localStorage.setItem('aryanzz-library-favorites-v1','[]');localStorage.setItem('privacy-test-keep','yes');});
  p.once('dialog',dialog=>dialog.accept());await p.locator('#aryPrivacyClearHistory').click();
  assert.equal(await p.evaluate(()=>localStorage.getItem('aryanzz.history.v2')),null);
  assert.equal(await p.evaluate(()=>localStorage.getItem('aryanzz.favorites.v2')),'[]');
  p.once('dialog',dialog=>dialog.accept());await p.locator('#aryPrivacyClearFavorites').click();
  assert.equal(await p.evaluate(()=>localStorage.getItem('aryanzz.favorites.v1')),null);
  assert.equal(await p.evaluate(()=>localStorage.getItem('privacy-test-keep')),'yes');
  const toggle=p.locator('#aryPrivacyNotifyEnabled');await toggle.uncheck();assert.equal(await p.evaluate(()=>localStorage.getItem('aryanzz.privacy.notifications.v1')),'0');
  await p.evaluate(()=>{const native=Storage.prototype.setItem;window.__nativeStorageSet=native;Storage.prototype.setItem=function(key,value){if(key==='aryanzz.privacy.notifications.v1')throw Error('test denied');return native.call(this,key,value)}});
  await toggle.click();assert.equal(await toggle.isChecked(),false);assert.match(await p.locator('#aryPrivacyStatus').innerText(),/belum tersimpan/);
  await p.evaluate(()=>{Storage.prototype.setItem=window.__nativeStorageSet;delete window.__nativeStorageSet;});
  await toggle.check();assert.equal(await p.evaluate(()=>localStorage.getItem('aryanzz.privacy.notifications.v1')),'1');
  p.once('dialog',dialog=>dialog.accept());await p.locator('#aryPrivacyClearNotifications').click();assert.match(await p.locator('#aryPrivacyStatus').innerText(),/Catatan lokal dihapus/);
  await trigger.click();await panel.waitFor({state:'visible'});await p.waitForFunction(()=>document.getElementById('aryNotifCheckState').textContent.includes('Belum dapat'));
  manifestOK=true;await p.locator('#aryNotifCheckUpdate').click();await p.waitForFunction(()=>document.getElementById('aryNotifCheckState').textContent.includes('Versi halaman sesuai server'));
  await p.locator('#aryNotifClose').click();
  assert.equal(await p.locator('nav.nav').isVisible(),false);
  await p.locator('#aryPrivacyRefreshSecurity').click();await check(trigger,true);
  await p.reload({waitUntil:'domcontentloaded'});await ready();await check(trigger);
  if(desktop){await p.goBack();await p.locator('#home').waitFor({state:'visible'});assert.equal(await homeBell.isVisible(),false);await p.goForward();await p.locator('#privacy').waitFor({state:'visible'});await check(trigger)}
  await context.close();
  console.log('PASS '+(desktop?'desktop 1440':'mobile 390')+' privacy focus, notification toggle, Escape focus restore, reload'+(desktop?', Back and Forward':''));
 }
 // A fully intercepted HTTPS origin with only our own fixture data lets
 // Chromium verify actual secure-context and response-header behavior.
 const secureContext=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 const secureOrigin='https://aryanzz-security-fixture.test';
 await secureContext.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin!==secureOrigin)return route.abort();const local=await fetch(base+u.pathname+u.search,{method:route.request().method(),...(route.request().method()==='POST'?{headers:{'content-type':'application/json'},body:route.request().postData()||'{}'}:{})});return route.fulfill({status:local.status,headers:Object.fromEntries(local.headers),body:Buffer.from(await local.arrayBuffer())});});
 securityMode='complete';
 const securePage=await secureContext.newPage();await securePage.goto(secureOrigin+'/tools/privasi-notifikasi');
 await securePage.locator('#privacy').waitFor({state:'visible'});
 await securePage.waitForFunction(()=>document.getElementById('aryPrivacyServer').textContent==='Terpantau aktif');
 assert.equal(await securePage.locator('#aryPrivacyHttps').innerText(),'HTTPS aktif');
 securityMode='missing-headers';await securePage.locator('#aryPrivacyRefreshSecurity').click();
 await securePage.waitForFunction(()=>document.getElementById('aryPrivacyServer').textContent==='Belum terverifikasi');
 securityMode='offline';await securePage.locator('#aryPrivacyRefreshSecurity').click();
 await securePage.waitForFunction(()=>document.getElementById('aryPrivacyServer').textContent==='Tidak terverifikasi');
 await secureContext.close();console.log('PASS HTTPS response-header verification; missing headers and offline response cannot claim active protection.');
}finally{await browser?.close();await new Promise(r=>server.close(r))}
