import assert from 'node:assert/strict';
import {cpSync,copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {runInNewContext} from 'node:vm';

const root=fileURLToPath(new URL('../',import.meta.url));
const buildDir=mkdtempSync(resolve(tmpdir(),'aryanzz-full-shell-'));
const buildId='2.0.9701', oldBuild='2.0.8693';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
let server,browser;
try{
 cpSync(resolve(root,'public'),resolve(buildDir,'public'),{recursive:true});
 mkdirSync(resolve(buildDir,'src'));copyFileSync(resolve(root,'src/index.js'),resolve(buildDir,'src/index.js'));
 for(const file of ['package.json','wrangler.toml'])copyFileSync(resolve(root,file),resolve(buildDir,file));
 execFileSync(process.execPath,[resolve(root,'scripts/build-version.mjs')],{cwd:buildDir,env:{...process.env,GITHUB_ACTIONS:'true',GITHUB_RUN_NUMBER:'9701',GITHUB_SHA:'eab7c7cfbd21a8f8f64376726f5a09ccc76ec6b6'},stdio:'inherit'});
 const pub=resolve(buildDir,'public');
 const manifest=JSON.parse(readFileSync(resolve(pub,'release-manifest.json'),'utf8'));
 assert.equal(manifest.buildId,buildId);assert.ok(manifest.files.length>=157);
 for(const file of ['panduan.html','download-video.html','download-mp3.html','download-gambar.html','youtube-app.html','aryanzz-music-privacy.html','aryanzz-tube-privacy.html','mp4-ke-mp3.html']){
   const html=readFileSync(resolve(pub,file),'utf8');
   assert.ok(!html.includes('__ARYANZZ_VERSION__'),file+' must not leak unexpanded version placeholders');
   const links=[...html.matchAll(/(?:src|href)=["'](\/[^"']+\.(?:js|css))\?v=([^"']+)/g)];
   assert.ok(links.length>0,file+' has versioned local assets');
   assert.ok(links.every(x=>x[2]===buildId),file+' uses exact same release cache key');
 }
 const sw=readFileSync(resolve(pub,'sw.js'),'utf8');
 const entries=runInNewContext(sw.match(/const CANONICAL_SHELL_ALIASES=new Map\((\[.*?\])\);/s)[1]);
 assert.ok(entries.every(x=>x.length===2),'alias map entries must be exactly [from,to], never an accidental concatenation');
 const aliases=new Map(entries);
 const expected=new Map([['/emote-studio.html','/emote-studio'],['/stage1-tools-panel.html','/stage1-tools-panel'],['/motion-studio.html','/motion-studio'],['/aryanzz-music-privacy.html','/aryanzz-music-privacy']]);
 assert.deepEqual([...aliases].sort(),[...expected].sort());
 const routeAliases=new Map([['/','index.html'],['/panduan','panduan.html'],['/download-video','download-video.html'],['/download-mp3','download-mp3.html'],['/download-gambar','download-gambar.html'],...Array.from(expected,([from,to])=>[to,from.slice(1)])]);
 const mappedPath=p=>routeAliases.get(p)||p.slice(1);
 for(const file of manifest.files){
  const url=new URL(file.url,'http://fixture.test');const canonical=aliases.get(url.pathname)||url.pathname;
  const body=readFileSync(resolve(pub,mappedPath(canonical)));
  assert.equal(body.length,file.bytes,`Manifest bytes: ${file.url}`);assert.equal(hash(body),file.sha256,`Manifest digest: ${file.url}`);
 }
 console.log(`PASS generated release ${buildId}: ${manifest.files.length} full-shell URLs, sizes, SHA-256 and extensionless aliases verified`);
 if(process.env.PLAYWRIGHT_MODULE){
 const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
 const oldScript=`const id=${JSON.stringify(oldBuild)};self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',e=>{if(e.request.mode==='navigate'&&new URL(e.request.url).pathname==='/')e.respondWith(new Response('<!doctype html><title>Stale old Home</title><h1>Old cached shell</h1>',{headers:{'content-type':'text/html'}}));});self.addEventListener('message',e=>{if(e.data?.type==='ARYANZZ_GET_VERSION')e.ports[0]?.postMessage({type:'ARYANZZ_SW_VERSION',buildId:id,releaseVerified:true});});`;
 const contentType=p=>({'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'}[extname(p)]||'application/octet-stream');
 let followedRedirects=0;const assetRequests=new Map();
 server=createServer((req,res)=>{
  const url=new URL(req.url,'http://fixture.test');const p=url.pathname;
  const send=(body,type='application/json',status=200)=>{res.writeHead(status,{'content-type':type,'cache-control':'no-store'});res.end(body);};
  if(p==='/boot')return send('<!doctype html><html><title>Old installed fixture</title></html>','text/html');
  if(p==='/sw.js'&&url.searchParams.get('v')===oldBuild)return send(oldScript,'application/javascript');
  if(p==='/api/health')return send(JSON.stringify({ok:true,buildId}));
  if(p.startsWith('/api/')&&p!=='/api/ui/latest')return send('{}');
  if(p==='/release-manifest.json')return send(JSON.stringify(manifest));
  if(expected.has(p)){followedRedirects++;res.writeHead(308,{location:expected.get(p)+url.search});res.end();return;}
  const path=p==='/tools'||p==='/api/ui/latest'?'index.html':mappedPath(p), file=resolve(pub,path);
  if(!file.startsWith(pub+'/')||!existsSync(file))return send('{}',undefined,404);
  assetRequests.set(p,(assetRequests.get(p)||0)+1);
  return send(readFileSync(file),contentType(path));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const context=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'});
 await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 const page=await context.newPage();
 await page.goto(origin+'/boot');
 await page.evaluate(async old=>{
  await navigator.serviceWorker.register('/sw.js?v='+old,{scope:'/'});
  const cache=await caches.open('aryanzz-build-'+old);
  await cache.put('/__aryanzz-local-release-verified-'+old,new Response(null,{headers:{'x-aryanzz-verified-build':old}}));
  await cache.put('/vendor/pdf-lib-1.17.1/pdf-lib.min.js',new Response('old corrupt asset, must not be copied blindly'));
  await cache.put('/ary-neutral-surfaces.css?v='+old,new Response('/* verified previous fixture CSS */',{headers:{'content-type':'text/css'}}));
  const partial=await caches.open('aryanzz-build-2.0.8698');await partial.put('/partial.txt',new Response('partial'));
  await caches.open('another-app-cache');
  localStorage.setItem('aryanzz:tools-motion-style:v1','legends');
  localStorage.setItem('aryanzz.history.v2','[{"name":"keep"}]');
  localStorage.setItem('fixture-account','preserve');
  localStorage.setItem('aryanzz.public.guest.id.v1','ARY-FIXTURE123');
  await new Promise((resolve,reject)=>{const q=indexedDB.open('aryanzz-fixture-library',1);q.onupgradeneeded=()=>q.result.createObjectStore('files');q.onerror=()=>reject(q.error);q.onsuccess=()=>{const d=q.result,tx=d.transaction('files','readwrite');tx.objectStore('files').put('keep','file');tx.oncomplete=()=>{d.close();resolve()};tx.onerror=()=>reject(tx.error);};});
 },oldBuild);
 await page.waitForFunction(old=>navigator.serviceWorker.controller?.scriptURL.endsWith('?v='+old),oldBuild);
 await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
 assert.equal(await page.locator('h1').innerText(),'Old cached shell','Legacy service worker reproduces stale navigation before direct recovery');
 await page.goto(origin+'/api/ui/latest',{waitUntil:'domcontentloaded'});
 assert.equal(await page.locator('meta[name="aryanzz-build-id"]').getAttribute('content'),buildId,'Latest network-only entry bypasses stale navigation response');
 await page.locator('nav.nav [data-nav="allTools"]').click();
 assert.equal(new URL(page.url()).pathname,'/tools');
 assert.equal(await page.locator('meta[name="aryanzz-build-id"]').getAttribute('content'),buildId);
 await page.locator('#aryToolsBuild').waitFor({state:'visible',timeout:20000});
 assert.equal(await page.locator('#aryToolsBuild').innerText(),'V2 · Build '+buildId);
 await page.waitForFunction(v=>navigator.serviceWorker.controller?.state==='activated'&&navigator.serviceWorker.controller.scriptURL.endsWith('?v='+v),buildId,{timeout:90000}).catch(async e=>{console.error('SW state',await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();return {active:r?.active?.scriptURL,installing:r?.installing?.scriptURL,waiting:r?.waiting?.scriptURL,pending:localStorage.getItem('aryanzz:update-pending:v1'),build:document.documentElement.dataset};}));throw e;});
 const result=await page.evaluate(async ({v,old,files})=>{
  const cache=await caches.open('aryanzz-build-'+v),proof=await cache.match('/__aryanzz-local-release-verified-'+v);
  for(const f of files){const r=await cache.match(f.url);if(!r)return {missing:f.url};const b=await r.arrayBuffer();const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');if(b.byteLength!==f.bytes||sha!==f.sha256)return {bad:f.url};}
  const record=await new Promise((resolve,reject)=>{const q=indexedDB.open('aryanzz-fixture-library',1);q.onerror=()=>reject(q.error);q.onsuccess=()=>{const d=q.result,r=d.transaction('files').objectStore('files').get('file');r.onsuccess=()=>{d.close();resolve(r.result)};r.onerror=()=>reject(r.error)}});
  return {build:proof?.headers.get('x-aryanzz-verified-build'),previous:proof?.headers.get('x-aryanzz-previous-build'),names:await caches.keys(),style:localStorage.getItem('aryanzz:tools-motion-style:v1'),history:localStorage.getItem('aryanzz.history.v2'),account:localStorage.getItem('fixture-account'),record};
 },{v:buildId,old:oldBuild,files:manifest.files});
 assert.equal(result.build,buildId);assert.equal(result.previous,oldBuild);assert.ok(result.names.includes('another-app-cache'));assert.ok(result.names.includes('aryanzz-build-'+oldBuild));assert.ok(!result.names.includes('aryanzz-build-2.0.8698'));assert.equal(result.style,'legends');assert.equal(result.history,'[{"name":"keep"}]');assert.equal(result.account,'preserve');assert.equal(result.record,'keep');
 // Even online, the new worker must serve retained old-version bytes to
 // a still-open previous document; the live asset endpoint has the NEW bytes.
 const priorRead=await page.evaluate(async old=>await (await fetch('/ary-neutral-surfaces.css?v='+old)).text(),oldBuild);
 assert.equal(priorRead,'/* verified previous fixture CSS */');
 const unknownVersion='2.0.9999';
 await page.evaluate(async v=>{await fetch('/ary-neutral-surfaces.css?v='+v);},unknownVersion);
 assert.equal(await page.evaluate(async ({v,unknown})=>!!await (await caches.open('aryanzz-build-'+v)).match('/ary-neutral-surfaces.css?v='+unknown),{v:buildId,unknown:unknownVersion}),false,'Cross-version network bytes must not mutate a verified cache');
 assert.ok(assetRequests.get('/vendor/pdf-lib-1.17.1/pdf-lib.min.js')>0);assert.ok(assetRequests.get('/vendor/qrcodejs-1.0.0/qrcode.min.js')>0);assert.ok(assetRequests.get('/motion-studio')>0);assert.ok(assetRequests.get('/stage1-tools-panel')>0);
 console.log(`PASS mobile /tools auto-repairs old ${oldBuild} controller, verifies all ${manifest.files.length} assets, retains prior cache/account marker/history/effects/IndexedDB and removes only stale partial build`);
 await context.setOffline(true);await page.reload({waitUntil:'domcontentloaded'});
 assert.equal(await page.locator('meta[name="aryanzz-build-id"]').getAttribute('content'),buildId);
 console.log('PASS offline navigation serves the verified current shell');
 for(const slug of ['download-video','download-mp3','download-gambar']){
   await page.goto(origin+'/'+slug,{waitUntil:'domcontentloaded'});
   assert.ok(await page.locator('h1').isVisible(),slug);
   assert.equal(await page.locator('style[data-ary-release-theme="arya-glass-bento.css"]').count(),1,slug+' offline document embeds its verified theme');
   assert.match(await page.locator('.hero').evaluate(el=>getComputedStyle(el).backgroundImage),/rgb\(85, 70, 80\)/);
 }
 console.log('PASS all 3 public guide pages on upgraded legacy Android cache offline');

 }
}finally{await browser?.close();server?.closeAllConnections();server?.close();rmSync(buildDir,{recursive:true,force:true});}
