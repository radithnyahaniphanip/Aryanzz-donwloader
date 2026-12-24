import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url),pw=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE||require.resolve('playwright')).href),{chromium}=pw.default||pw;
const all=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),part=all.slice(all.indexOf('<div class="panel card" id="pdfTools">'),all.indexOf('<div class="panel card v680-tool-panel" id="gradientStudio"'));
const assets=new Set(['advanced.js','vendor/pdf-lib-1.17.1/pdf-lib.min.js','vendor/qrcodejs-1.0.0/qrcode.min.js']);
const server=createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname.slice(1);if(!name){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">'+part+'<script src="/advanced.js" defer></script>')}if(assets.has(name)){res.setHeader('Content-Type','application/javascript');return res.end(readFileSync(new URL('../public/'+name,import.meta.url)))}res.writeHead(404);res.end()});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const b=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
try{
 const p=await b.newPage({viewport:{width:393,height:852},acceptDownloads:true,isMobile:true,hasTouch:true});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:'+server.address().port);
 const download=async id=>{const [file]=await Promise.all([p.waitForEvent('download'),p.locator('#'+id).click()]);assert.equal(await file.failure(),null);return {name:file.suggestedFilename(),data:readFileSync(await file.path())}};
 const count=async pdf=>p.evaluate(async bytes=>(await PDFLib.PDFDocument.load(Uint8Array.from(bytes))).getPageCount(),[...pdf]);
 const fixture=(name,data,mimeType)=>({name,mimeType,buffer:Buffer.from(data)});
 await p.locator('#pdfText').fill('Tes PDF nyata.\nHalo dunia.');const text=await download('pdfPrint');assert.ok(text.data.toString('ascii',0,4)==='%PDF');assert.equal(await count(text.data),1);
 const png=await p.evaluate(()=>{let cv=document.createElement('canvas');cv.width=80;cv.height=60;let ctx=cv.getContext('2d');ctx.fillStyle='red';ctx.fillRect(0,0,80,60);return cv.toDataURL().split(',')[1]});
 await p.locator('#imagePdfFile').setInputFiles([fixture('a.png',Buffer.from(png,'base64'),'image/png'),fixture('b.png',Buffer.from(png,'base64'),'image/png')]);const imgs=await download('imagePdfBtn');assert.equal(await count(imgs.data),2);
 await p.locator('#pdfMergeFiles').setInputFiles([fixture('text.pdf',text.data,'application/pdf'),fixture('images.pdf',imgs.data,'application/pdf')]);const merge=await download('pdfMergeBtn');assert.equal(await count(merge.data),3);
 await p.locator('#pdfSplitFile').setInputFiles(fixture('merged.pdf',merge.data,'application/pdf'));await p.locator('#pdfSplitRange').fill('3,1');const selected=await download('pdfSplitBtn');assert.equal(await count(selected.data),2);
 await p.locator('#qrText').fill('https://example.com/?q=aryanzz');await p.locator('#qrGenerate').click();await p.locator('#qrDownload').waitFor();await p.waitForFunction(()=>!document.querySelector('#qrDownload').disabled);const qr=await download('qrDownload');assert.equal(qr.data.readUInt32BE(16),400);assert.equal(qr.data.readUInt32BE(20),400);if(process.env.QR_OUTPUT)require('node:fs').writeFileSync(process.env.QR_OUTPUT,qr.data);
 await p.locator('#passwordLength').fill('20');for(let i=0;i<10;i++){await p.locator('#passwordBtn').click();const password=await p.locator('#passwordOutput').inputValue();assert.equal(password.length,20);assert.match(password,/[A-Z]/);assert.match(password,/[a-z]/);assert.match(password,/\d/);assert.match(password,/[^a-zA-Z0-9]/)}
 assert.deepEqual(errors,[]);console.log('PASS local PDF text/image/merge/reorder, QR PNG export, password generator in mobile browser');
}finally{await b.close();await new Promise(r=>server.close(r))}
