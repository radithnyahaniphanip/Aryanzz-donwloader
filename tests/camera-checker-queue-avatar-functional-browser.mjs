import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import path from 'node:path';
const root=fileURLToPath(new URL('../public/',import.meta.url)),mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'};
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const server=createServer(async(req,res)=>{try{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname.startsWith('/api/')){res.setHeader('content-type','application/json');res.end(JSON.stringify({ok:true,items:[],data:[]}));return;}
 const name=pathname==='/'||pathname.startsWith('/tools')?'index.html':pathname.slice(1),file=path.resolve(root,name);
 if(!file.startsWith(root))throw Error();res.setHeader('content-type',mime[path.extname(file)]||'application/octet-stream');res.end(await readFile(file));
}catch{res.statusCode=404;res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true,serviceWorkers:'block',permissions:['camera']});
 await ctx.addCookies([{name:'private_fixture',value:'must-not-transmit',domain:'fixture-check.example',path:'/',secure:true,sameSite:'None'}]);
 const page=await ctx.newPage(),httpRequests=[];
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin===base||url.protocol==='blob:')return route.continue();
  if(url.hostname==='fixture-check.example'){
   httpRequests.push({method:request.method(),path:url.pathname,cookie:request.headers().cookie||'',referrer:request.headers().referer||''});
   if(url.pathname==='/blocked')return route.abort();
   if(url.pathname==='/redirect')return route.fulfill({status:302,headers:{location:'https://fixture-check.example/target','access-control-allow-origin':'*'}});
   const status=url.pathname==='/missing'?404:url.pathname==='/head-disabled'?405:200;
   return route.fulfill({status,headers:{'access-control-allow-origin':'*'},body:''});
  }
  return route.abort();
 });
 const goto=async slug=>{await page.goto(base+'/tools/'+slug,{waitUntil:'domcontentloaded'});await page.evaluate(()=>window.aryanzzAuthReady).catch(()=>{});const close=page.locator('#aryAuthClose');if(await close.isVisible())await close.click();};
 const open=slug=>page.evaluate(slug=>window.ARYANZZWorkspaceNavigation.openRoute(slug,'push'),slug);
 const download=async selector=>{const [d]=await Promise.all([page.waitForEvent('download'),page.locator(selector).click()]);assert.equal(await d.failure(),null);return readFileSync(await d.path());};
 await goto('website-checker');await page.locator('#checkSite').waitFor({state:'visible'});
 const check=async(val,regex)=>{await page.locator('#siteUrl').fill(val);await page.locator('#checkSite').click();await page.waitForFunction(s=>new RegExp(s).test(document.getElementById('siteResult')?.innerText||''),regex.source,{timeout:12000}).catch(async e=>{console.error('checker',val,'actual',await page.locator('#siteResult').innerText(),httpRequests);throw e});return page.locator('#siteResult').innerText()};
 await check('https://fixture-check.example/ok',/Respons HTTP 200/);await check('https://fixture-check.example/missing',/Respons HTTP 404/);await check('https://fixture-check.example/head-disabled',/metode HEAD tidak didukung/);await check('https://fixture-check.example/blocked',/belum tentu tidak aktif/);await check('https://fixture-check.example/redirect',/belum tentu tidak aktif/);
 const before=httpRequests.length;await check('https://login:password@fixture-check.example/ok',/Alamat tidak valid/);await check('https://192.168.1.10/',/alamat lokal|Alamat lokal/);await check('javascript:alert(1)',/Alamat tidak valid/);await check('http://fixture-check.example/ok',/tidak dijalankan/);assert.equal(httpRequests.length,before);
 assert.ok(httpRequests.every(r=>r.method==='HEAD'&&!r.cookie&&!r.referrer));assert.ok(!httpRequests.some(r=>r.path==='/target'));await page.locator('#siteUrl').fill('');assert.equal(await page.locator('#siteResult').isVisible(),false);
 console.log('PASS Website Checker actual browser HEAD 200/404/405, CORS/redirect ambiguity, no credentials/referrer/private URL requests and stale results cleared');
 await open('camera-lab');await page.locator('#camStart').waitFor({state:'visible'});assert.equal(await page.locator('#camera').evaluate(v=>v.srcObject),null);
 await page.evaluate(()=>{window.fixtureTracks=[];const old=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async opts=>{const stream=await old(opts);window.fixtureTracks.push(...stream.getTracks());return stream;};});
 await page.locator('#camStart').click();await page.waitForFunction(()=>!document.getElementById('camCapture').disabled&&document.getElementById('camera').videoWidth>0);
 const dims=await page.locator('#camera').evaluate(v=>[v.videoWidth,v.videoHeight]);assert.ok(dims[0]>0&&dims[1]>0);await page.locator('#camCapture').click();await page.locator('#camSnapshotImage').waitFor({state:'visible'});
 const image=await download('#camDownload');assert.equal(image.subarray(1,4).toString(),'PNG');assert.equal(image.readUInt32BE(16),dims[0]);assert.equal(image.readUInt32BE(20),dims[1]);assert.ok(image.length>1000);
 await open('website-checker');await page.waitForFunction(()=>window.fixtureTracks.every(t=>t.readyState==='ended')&&document.getElementById('camera').srcObject===null);assert.equal(await page.locator('#camSnapshot').evaluate(e=>e.hidden),true);
 await open('camera-lab');await page.locator('#camStart').click();await page.waitForFunction(()=>!document.getElementById('camCapture').disabled);await page.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});await page.waitForFunction(()=>window.fixtureTracks.every(t=>t.readyState==='ended'));await page.evaluate(()=>delete document.hidden);
 await page.evaluate(()=>{const prev=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async opts=>{await new Promise(r=>setTimeout(r,600));return prev(opts)};window.previousTrackCount=window.fixtureTracks.length;});
 await page.locator('#camStart').click();await open('website-checker');await page.waitForFunction(()=>window.fixtureTracks.length>window.previousTrackCount&&window.fixtureTracks.every(t=>t.readyState==='ended'));assert.equal(await page.locator('#camera').evaluate(v=>v.srcObject),null);
 console.log(`PASS Camera Lab actual fake-camera MediaStream ${dims.join('×')}, exported PNG, tracks end on navigation/hidden tab/late permission grant`);
 await goto('avatar-studio');await page.locator('#aryAvatarDownload').waitFor({state:'visible'});
 const avatarPrompt=page.locator('#aryAvatarAiPrompt');await avatarPrompt.fill('old content');await avatarPrompt.focus();await page.keyboard.press('ControlOrMeta+a');await page.keyboard.type('new content');assert.equal(await avatarPrompt.inputValue(),'new content');
 await page.locator('#aryAvatarStyle').selectOption('pixel');const pixel=await download('#aryAvatarDownload');await page.locator('#aryAvatarStyle').selectOption('voxel');const voxel=await download('#aryAvatarDownload');
 for(const b of [pixel,voxel]){assert.equal(b.readUInt32BE(16),512);assert.equal(b.readUInt32BE(20),512);assert.ok(b.length>1000)}assert.notEqual(createHash('sha256').update(pixel).digest('hex'),createHash('sha256').update(voxel).digest('hex'));
 console.log('PASS Avatar Studio actual distinct Pixel/Voxel 512×512 PNG exports');
 await goto('smart-queue');
 await page.waitForFunction(()=>window.ARYANZZWorkspaceNavigation&&window.ARYANZZMembership);
 await page.evaluate(()=>{window.ARYANZZMembership.canAccess=()=>true;window.ARYANZZMembership.queueLimit=()=>2;window.fixtureAnalyze=[];document.addEventListener('click',event=>{if(event.target.closest('#analyze')){event.preventDefault();event.stopImmediatePropagation();window.fixtureAnalyze.push(document.getElementById('url').value);}},true);window.ARYANZZWorkspaceNavigation.openRoute('smart-queue','replace');window.dispatchEvent(new Event('aryanzz:membership-updated'));});
 await page.locator('#queueAdd').waitFor({state:'visible'});
 const a='https://example.com/authorized-a.mp4',b='https://example.com/authorized-b.mp4';
 await page.locator('#queueUrls').fill('old');await page.locator('#queueUrls').focus();await page.keyboard.press('ControlOrMeta+a');await page.keyboard.type('replace');assert.equal(await page.locator('#queueUrls').inputValue(),'replace');
 await page.locator('#queueUrls').fill([a,b,a,'javascript:alert(1)','https://example.com/over-limit'].join('\n'));await page.locator('#queueAdd').click();assert.equal(await page.locator('.queue-item').count(),2);assert.match(await page.locator('#queueStatus').innerText(),/duplikat.*tidak valid.*melebihi batas/);
 await page.locator('#queueRun').click();assert.equal(await page.locator('#home').isVisible(),true);assert.equal(await page.locator('#url').inputValue(),a);await open('smart-queue');assert.equal(await page.locator('.queue-active').count(),1);assert.deepEqual(await page.evaluate(()=>window.fixtureAnalyze),[a]);assert.equal(await page.locator('.queue-pending button').filter({hasText:'Buka di Downloader'}).first().isEnabled(),false);
 const send=async(type,url,id)=>page.evaluate(({type,url,id})=>window.dispatchEvent(new CustomEvent('aryanzz:queue-transfer-'+type,{detail:{url,transferId:id,error:'fixture'}})),{type,url,id});
 await send('start',a,'a1');await send('handoff',b,'a1');await send('handoff',a,'wrong');assert.equal(await page.locator('.queue-active .queue-state').innerText(),'Mengunduh');assert.equal(await page.locator('.queue-done').count(),0);
 await send('handoff',a,'a1');assert.equal(await page.locator('.queue-active .queue-state').innerText(),'Menunggu konfirmasi');assert.equal(await page.locator('.queue-done').count(),0);assert.deepEqual(await page.evaluate(()=>window.fixtureAnalyze),[a]);
 await page.locator('.queue-active').getByRole('button',{name:'Konfirmasi selesai'}).click();await open('smart-queue');assert.equal(await page.locator('.queue-done').count(),1);assert.equal(await page.locator('.queue-active').count(),1);assert.deepEqual(await page.evaluate(()=>window.fixtureAnalyze),[a,b]);
 await send('start',b,'b1');await send('cancelled',b,'b1');assert.equal(await page.locator('.queue-active').count(),0);assert.equal(await page.locator('.queue-pending').count(),1);assert.match(await page.locator('#queueStatus').innerText(),/dijeda/);
 await page.locator('#queueRun').click();await open('smart-queue');await send('start',b,'b2');await send('failed',b,'old');assert.equal(await page.locator('.queue-active .queue-state').innerText(),'Mengunduh');await send('failed',b,'b2');assert.equal(await page.locator('.queue-failed').count(),1);
 // Restore old duplicate active state and verify one active after reload, never false success.
 await page.evaluate(({a,b})=>localStorage.setItem('aryanzz-smart-queue-v1',JSON.stringify([{id:'old-a',url:a,status:'active',transferStarted:true},{id:'old-b',url:b,status:'active',transferStarted:true}])),{a,b});
 await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.ARYANZZMembership&&window.ARYANZZWorkspaceNavigation);await page.evaluate(()=>{window.ARYANZZMembership.canAccess=()=>true;window.ARYANZZMembership.queueLimit=()=>2;window.ARYANZZWorkspaceNavigation.openRoute('smart-queue','replace');window.dispatchEvent(new Event('aryanzz:membership-updated'));});await page.locator('#queueAdd').waitFor({state:'visible'});assert.equal(await page.locator('.queue-active').count(),1);assert.equal(await page.locator('.queue-active .queue-state').innerText(),'Menunggu tindakan');assert.equal(await page.locator('.queue-pending').count(),1);
 console.log('PASS Smart Queue local actual controls: max slots, invalid/duplicate links, single active, unrelated/stale events ignored, handoff requires confirmation, cancellation/retry/failure and reload recovery');
 const downloader=readFileSync(path.join(root,'downloader.js'),'utf8');assert.ok(downloader.includes('queueReport("start")')&&downloader.includes('queueReport(queueOutcome.type,queueOutcome.detail)')&&downloader.includes('type:"handoff"'));
}finally{await browser?.close();await new Promise(r=>server.close(r))}
