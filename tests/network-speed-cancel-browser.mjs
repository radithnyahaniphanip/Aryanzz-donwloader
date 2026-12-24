import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url);const pw=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE||require.resolve('playwright')).href);const {chromium}=pw.default||pw;
let slow=true,closed=false;
const server=createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname==='/'){res.setHeader('Content-Type','text/html');res.end('<button id="speedBtn">Start</button><button id="speedCancel" hidden>Cancel</button>'+['speedMsg','downVal','pingVal','uploadVal','jitterVal','speedProgressBar','speedPercent','speedStep','speedSignalLevel','speedSignalConfidence','speedSignalUse'].map(id=>'<div id="'+id+'"></div>').join('')+'<script src="/speed-test.js"></script>');return;}
 if(u.pathname==='/speed-test.js'){res.setHeader('Content-Type','application/javascript');res.end(readFileSync(new URL('../public/speed-test.js',import.meta.url)));return;}
 if(u.pathname.endsWith('/ping')){res.writeHead(204);res.end();return;}
 if(u.pathname.endsWith('/download')){const bytes=Number(u.searchParams.get('bytes'));res.writeHead(200,{'content-type':'application/octet-stream','content-length':bytes});if(slow){res.write(Buffer.alloc(32768));const timer=setTimeout(()=>res.end(Buffer.alloc(bytes-32768)),10000);res.on('close',()=>{clearTimeout(timer);closed=true})}else res.end(Buffer.alloc(bytes));return;}
 if(u.pathname.endsWith('/upload')){let n=0;req.on('data',data=>n+=data.length);req.on('end',()=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,received:n}));});return;}
 res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
try{const page=await browser.newPage({viewport:{width:390,height:844}});await page.goto('http://127.0.0.1:'+server.address().port);await page.click('#speedBtn');await page.waitForFunction(()=>document.querySelector('#speedStep').textContent.includes('32 /'));await page.click('#speedCancel');await page.waitForFunction(()=>document.querySelector('#speedMsg').textContent.includes('dibatalkan'));for(let i=0;i<20&&!closed;i++)await new Promise(r=>setTimeout(r,50));assert.ok(closed,'cancel aborts unfinished response body');assert.equal(await page.locator('#speedBtn').isEnabled(),true);slow=false;await page.click('#speedBtn');await page.waitForFunction(()=>document.querySelector('#speedPercent').textContent==='100%');assert.match(await page.locator('#speedMsg').innerText(),/Tes berhasil/);assert.ok(Number(await page.locator('#downVal').innerText())>0);assert.ok(Number(await page.locator('#uploadVal').innerText())>0);console.log('PASS mobile speed test: cancels active stream, retries and measures full real download/upload bytes.')}
finally{await browser.close();await new Promise(r=>server.close(r))}
