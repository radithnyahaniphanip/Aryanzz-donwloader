import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,existsSync,statSync} from 'node:fs';
import http from 'node:http';import path from 'node:path';
import {spawnSync} from 'node:child_process';import vm from 'node:vm';
const ctx={Uint8Array,ArrayBuffer,TextEncoder,TextDecoder,setTimeout,clearTimeout};vm.runInNewContext(readFileSync('public/vendor/pdf-lib-1.17.1/pdf-lib.min.js','utf8'),ctx);const {PDFDocument}=ctx.PDFLib;
assert.equal(spawnSync(process.execPath,['scripts/build-standalone-tools.mjs'],{stdio:'inherit'}).status,0);
const root=path.resolve('dist-aryanzz-tools'),types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp'};
const server=http.createServer((req,res)=>{let file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(file===root)file=path.join(root,'index.html');if(!existsSync(file)&&existsSync(file+'.html'))file+='.html';if(!file.startsWith(root+'/')||!existsSync(file)||!statSync(file).isFile()){res.writeHead(404);return res.end()}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src blob:; worker-src blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");res.end(readFileSync(file));});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');let browser;
const files=(name,buffer,mimeType='application/octet-stream')=>({name,buffer:Buffer.from(buffer),mimeType});
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const mobile of [false,true]){const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile,acceptDownloads:true});
 const errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(origin)&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))external.push(r.url())});
 const load=async slug=>{assert.equal((await page.goto(origin+'/tools/'+slug)).status(),200);await page.locator('.utility-panel').first().waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),slug)};
 const download=async id=>{const [d]=await Promise.all([page.waitForEvent('download'),page.locator('#'+id).click()]);assert.equal(await d.failure(),null);return readFileSync(await d.path())};
 await page.goto(origin);await page.locator('.utility-tile').first().waitFor();assert.equal(await page.locator('.utility-tile').count(),4);assert.equal(await page.locator('#count').innerText(),'118 alat');
 await page.locator('#search').fill('File Hash Checker');assert.equal(await page.locator('.utility-tile:visible').count(),1);await page.locator('.utility-tile:visible').click();assert.match(page.url(),/file-hash-checker/);
 await load('qr-generator');await page.locator('#qrText').fill('ARYANZZ TEST 118');await page.locator('#qrGenerate').click();await page.locator('#qrDownload:enabled').waitFor();const png=await download('qrDownload');assert.equal(png.subarray(1,4).toString(),'PNG');assert.equal(png.readUInt32BE(16),400);assert.equal(png.readUInt32BE(20),400);const colors=await page.locator('#qrCanvas canvas').evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return {dark:[...d].some((v,i)=>i%4===0&&v<35),white:d[0]===255}});assert.deepEqual(colors,{dark:true,white:true});await page.locator('#qrText').fill('');assert.equal(await page.locator('#qrDownload').isDisabled(),true);
 await load('password-generator');await page.locator('#passwordLength').fill('32');await page.locator('#passwordBtn').click();let pw=await page.locator('#passwordOutput').inputValue();assert.match(pw,/^[A-Za-z0-9!@#$%&*+_-]{32}$/);assert.match(pw,/[A-Z]/);assert.match(pw,/[a-z]/);assert.match(pw,/[0-9]/);assert.match(pw,/[!@#$%&*+_-]/);await page.locator('#passwordBtn').click();assert.notEqual(await page.locator('#passwordOutput').inputValue(),pw);await page.locator('#passwordLength').fill('7');assert.equal(await page.locator('#passwordCopy').isDisabled(),true);await page.locator('#passwordBtn').click();assert.match(await page.locator('#passwordMsg').innerText(),/8–64/);
 await load('file-hash-checker');await page.locator('#hashFile').setInputFiles(files('fixture.txt','hello world'));for(const algo of ['SHA-256','SHA-384','SHA-512']){await page.locator('#hashAlgorithm').selectOption(algo);await page.locator('#hashCompute').click();await page.locator('#hashCopy:enabled').waitFor();assert.equal(await page.locator('#hashOutput').inputValue(),createHash(algo.replace('-','').toLowerCase()).update('hello world').digest('hex'))}await page.locator('#hashFile').setInputFiles(files('another.txt','changed'));assert.equal(await page.locator('#hashOutput').inputValue(),'');
 await load('pdf-text-tools');await page.locator('#pdfText').fill('Aryanzz original test document');const textPdf=await download('pdfPrint');assert.equal((await PDFDocument.load(textPdf)).getPageCount(),1);
 await page.locator('#imagePdfFile').setInputFiles(files('qr.png',png,'image/png'));const imgPdf=await download('imagePdfBtn');assert.equal((await PDFDocument.load(imgPdf)).getPageCount(),1);
 await page.locator('#pdfMergeFiles').setInputFiles([files('text.pdf',textPdf,'application/pdf'),files('image.pdf',imgPdf,'application/pdf')]);const combined=await download('pdfMergeBtn');assert.equal((await PDFDocument.load(combined)).getPageCount(),2);
 await page.locator('#pdfSplitFile').setInputFiles(files('merged.pdf',combined,'application/pdf'));await page.locator('#pdfSplitRange').fill('2');const split=await download('pdfSplitBtn');assert.equal((await PDFDocument.load(split)).getPageCount(),1);
 await page.locator('#textInput').fill('Halo dunia');await page.locator('#textConvert').click();assert.equal(await page.locator('#textOutput').inputValue(),'HALO DUNIA');await page.locator('#textInput').fill('baru');assert.equal(await page.locator('#textOutput').inputValue(),'');assert.equal(await page.locator('#textCopy').isDisabled(),true);
 assert.deepEqual(external,[]);assert.deepEqual(errors,[]);await page.close();console.log('PASS '+(mobile?'mobile':'desktop')+' four isolated tools: QR PNG, cryptographic password, 3 SHA modes, 4 PDF operations, text conversion, 0 external requests');
 }
 const mainOrigin='https://aryanzz-main.test',toolOrigin='https://aryanzz-tools.aryanz.workers.dev';
 const main=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 await main.route('**/*',async(route)=>{
  const u=new URL(route.request().url());
  if(u.origin===toolOrigin){let f=path.resolve(root,'.'+u.pathname);if(!existsSync(f)&&existsSync(f+'.html'))f+='.html';if(!f.startsWith(root+'/')||!existsSync(f)||!statSync(f).isFile())return route.fulfill({status:404,body:'Not found'});return route.fulfill({body:readFileSync(f),contentType:types[path.extname(f)]||'application/octet-stream'});}
  if(u.origin!==mainOrigin)return route.abort();
  if(u.pathname.startsWith('/api/')){let json={ok:true,results:[],items:[],data:[]};if(u.pathname==='/api/auth/config')json={ok:true,ready:true,registrationReady:true};if(u.pathname==='/api/auth/me'||u.pathname==='/api/auth/guest/bootstrap')json={ok:true,user:{id:'ARY-TEST123456',role:'guest',guest:true,fullName:'Fixture'}};return route.fulfill({json});}
  const f=path.resolve('public',u.pathname==='/'||u.pathname.startsWith('/tools')?'index.html':u.pathname.slice(1));if(!f.startsWith(path.resolve('public')+'/')||!existsSync(f)||!statSync(f).isFile())return route.fulfill({status:404,body:'Not found'});return route.fulfill({body:readFileSync(f),contentType:types[path.extname(f)]||'application/octet-stream'});
 });
 for(const [panel,slug] of [['qrTools','qr-generator'],['securityTools','password-generator'],['fileHash','file-hash-checker'],['pdfTools','pdf-text-tools']]){
  await main.goto(mainOrigin+'/tools');await main.evaluate(async()=>{await window.aryanzzAuthReady;await window.aryanzzGuestReady});const close=main.locator('#aryAuthClose');if(await close.isVisible())await close.click();
  await main.locator('#toolGrid .tool[data-panel="'+panel+'"]').click();await main.waitForURL(toolOrigin+'/tools/'+slug);await main.locator('.utility-panel').first().waitFor();assert.equal(await main.locator('#toolGrid').count(),0);
 }
 await main.close();console.log('PASS four real catalog clicks open separate dedicated tool pages from main mobile site');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
