import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../public/',import.meta.url));
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2'};
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const guest={id:'ARY-FIXTURE123',role:'guest',guest:true,fullName:'Fixture Visitor'};
let calls=[],bootstraps=0,activeBootstraps=0,maxBootstrap=0,expireOnce=false,fail=false,slowAllow=false,consented=false;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=createServer(async(req,res)=>{try{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname.startsWith('/api/')){
  let data={ok:true,items:[],results:[],data:[]},status=200;
  if(pathname==='/api/auth/config')data={ok:true,ready:true,registrationReady:true};
  if(pathname==='/api/auth/me')data={ok:true,user:guest};
  if(pathname==='/api/auth/guest/bootstrap'){
   bootstraps++;maxBootstrap=Math.max(maxBootstrap,++activeBootstraps);await sleep(250);activeBootstraps--;
   data={ok:true,user:guest};
  }
  if(pathname==='/api/security/status')data={ok:true,security:{active:true,events:{}}};
  if(pathname==='/api/auth/visitor-device'){
   let body='';for await(const chunk of req)body+=chunk;const payload=JSON.parse(body);calls.push(payload);
   if(expireOnce){expireOnce=false;status=401;data={ok:false,error:'Sesi ID pengunjung belum aktif.'}}
   else if(fail){status=503;data={ok:false,error:'Fixture offline'}}
   else {if(payload.consent&&slowAllow)await sleep(500);consented=payload.consent;data={ok:true,consent:payload.consent,deleted:!payload.consent}}
  }
  assert.ok(!pathname.startsWith('/api/auth/admin/'),'visitor must never request admin data');
  res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data));return;
 }
 const name=pathname==='/'||pathname.startsWith('/tools/')?'index.html':pathname.slice(1),file=path.resolve(root,name);
 if(!file.startsWith(root))throw Error();
 res.setHeader('content-type',mime[path.extname(file)]||'application/octet-stream');res.end(await readFile(file));
}catch{res.statusCode=404;res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage'],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 await ctx.route('**/*',r=>r.request().url().startsWith(base)||r.request().url().startsWith('blob:')?r.continue():r.abort());
 const p=await ctx.newPage();
 await p.goto(base+'/tools/anggota-pengunjung',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.aryanzzGuestReady);
 await p.locator('#members').waitFor({state:'visible'});
 await p.evaluate(async()=>{await window.aryanzzAuthReady;await window.aryanzzGuestReady});
 if(await p.locator('#aryAuthClose').isVisible())await p.locator('#aryAuthClose').click();
 const state=p.locator('#aryVisitorConsentState'),allow=p.locator('#aryVisitorConsentAllow'),revoke=p.locator('#aryVisitorConsentRevoke'),retry=p.locator('#aryVisitorConsentRetry');
 assert.equal(calls.length,0);assert.equal(maxBootstrap,1);
 expireOnce=true;const before=bootstraps;await allow.tap();await p.waitForFunction(()=>document.getElementById('aryVisitorConsentState').textContent.includes('tersinkron'));
 assert.equal(bootstraps,before+1);assert.equal(maxBootstrap,1);assert.equal(consented,true);assert.equal(await allow.getAttribute('aria-pressed'),'true');
 slowAllow=true;const n=calls.length;await allow.tap();await p.waitForFunction(()=>document.getElementById('aryVisitorConsentState').textContent.includes('Menyinkronkan'));
 while(calls.length===n)await sleep(20);
 await revoke.tap();await p.waitForFunction(()=>document.getElementById('aryVisitorConsentState').textContent.includes('catatan perangkat dihapus'));
 assert.equal(consented,false);assert.equal(calls.at(-1).consent,false);assert.equal(await revoke.getAttribute('aria-pressed'),'true');
 fail=true;await allow.tap();await retry.waitFor({state:'visible'});assert.match(await state.innerText(),/belum berhasil/);
 fail=false;await retry.tap();await p.waitForFunction(()=>document.getElementById('aryVisitorConsentState').textContent.includes('tersinkron'));assert.equal(consented,true);
 await p.reload();await p.locator('#members').waitFor({state:'visible'});await p.waitForFunction(()=>document.getElementById('aryVisitorConsentState').textContent.includes('tersinkron'));
 assert.equal(consented,true);assert.equal(maxBootstrap,1);assert.equal(await allow.getAttribute('aria-pressed'),'true');assert.equal(await p.locator('#aryMembersAdmin').isVisible(),false);
 assert.ok(calls.every(c=>typeof c.consent==='boolean'&&Object.keys(c).every(k=>['consent','deviceModel'].includes(k))));
 await ctx.close();console.log('PASS mobile device consent: no opt-in collection, 401 session recovery, serialized revoke, explicit retry, refresh, protected admin view');
}finally{await browser?.close();await new Promise(r=>server.close(r))}
