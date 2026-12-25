import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT||'playwright');
const assets=['privacy-controls.js','notifications.js','privacy-controls.css','notifications-readable.css'];
const source=new Map(assets.map(p=>['/'+p,readFileSync(new URL('../public/'+p,import.meta.url))]));
const html='<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="aryanzz-build-id" content="2.0.8743"><link rel="stylesheet" href="/privacy-controls.css"><link rel="stylesheet" href="/notifications-readable.css"><div id="home"><div class="v674-top-actions"></div></div><nav class="nav"><button data-nav="membership">Paket</button></nav><div id="toolsArea"></div><script src="/privacy-controls.js" defer></script><script src="/notifications.js" defer></script>';
const server=createServer((req,res)=>{const key=new URL(req.url,'http://localhost').pathname;if(key==='/')return res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end(html);if(source.has(key))return res.writeHead(200,{'content-type':key.endsWith('.js')?'text/javascript; charset=utf-8':'text/css; charset=utf-8'}).end(source.get(key));res.writeHead(200,{'content-type':'application/json'}).end('{"notes":[],"security":{"active":true}}')});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.ARYANZZ_TAP_CHROME||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try{for(const width of [320,360,390,1440]){
 const p=await browser.newPage({viewport:{width,height:width>700?960:780},isMobile:width<700,hasTouch:width<700,reducedMotion:'reduce'});const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin);await p.waitForFunction(()=>window.ARYANZZNotifications);
 await p.evaluate(()=>{
  const add=window.ARYANZZNotifications.add;
  add('maintenance','Pemeliharaan layanan','Pencarian video sedang diperiksa. Alat lainnya tetap tersedia.',{id:'fixture-maintenance',details:['Pemeriksaan masih berjalan.']});
  add('fix','Perbaikan unduhan','Tampilan progres lebih stabil.',{id:'fixture-fix'});
  add('feature','Alat baru','Fitur pengolahan file ditambahkan.',{id:'fixture-feature'});
  window.dispatchEvent(new CustomEvent('aryanzz:download-complete',{detail:{name:'Media fixture.mp4',bytes:96428610}}));
  window.dispatchEvent(new CustomEvent('aryanzz:update-latest',{detail:{version:'2.0.8744',pendingVersion:'2.0.8744',totalBytes:4_400_000}}));
  add('update','Pembaruan ARYANZZ 2.0.8744 tersedia','Versi baru siap dipasang.',{id:'fixture-update',details:['Pusat notifikasi diperbarui.'],action:{type:'update-install',version:'2.0.8744',label:'Pasang pembaruan'}});
  window.dispatchEvent(new CustomEvent('aryanzz:update-state',{detail:{version:'2.0.8744',phase:'waiting',verifiedBytes:4_400_000}}));
 });
 await p.locator('#aryNotifBell').click();const panel=p.locator('#aryNotifications');await panel.waitFor();
 const geom=await panel.evaluate(el=>{const list=el.querySelector('#aryNotifList'),top=el.getBoundingClientRect(),first=list.firstElementChild.getBoundingClientRect();return {width:top.width,height:top.height,x:top.x,y:top.y,scroll:el.scrollWidth,client:el.clientWidth,listHeight:list.clientHeight,listScroll:list.scrollHeight,firstTop:first.top,firstHeight:first.height,viewport:innerHeight}});
 assert.ok(geom.scroll<=geom.client+1,JSON.stringify(geom));assert.ok(geom.listHeight>=120,JSON.stringify(geom));assert.ok(geom.firstTop+40<geom.viewport);assert.equal(await panel.getByText('Pembaruan ARYANZZ 2.0.8744 tersedia',{exact:true}).count(),1);
 assert.equal(await panel.getByRole('progressbar',{name:'File pembaruan terverifikasi'}).getAttribute('value'),'99');
 await p.screenshot({path:'/tmp/ary-notif-'+width+'.png'});
 for(const [type,label] of [['maintenance','Pemeliharaan layanan'],['fix','Perbaikan unduhan'],['feature','Alat baru'],['download','File diserahkan ke Chrome']]){await panel.locator('[data-notif-filter="'+type+'"]').click();assert.equal(await panel.getByText(label,{exact:true}).count(),1);assert.equal(await panel.locator('.ary-notif-item').count(),1);assert.equal(await panel.locator('[data-notif-filter="'+type+'"]').getAttribute('aria-pressed'),'true');}
 await panel.locator('[data-notif-filter="all"]').click();await panel.locator('#aryNotifReadAll').click();assert.equal(await panel.locator('#aryNotifUnreadCount').innerText(),'0');
 await p.evaluate(()=>{window.dispatched=0;window.addEventListener('aryanzz:update-install',()=>window.dispatched++);window.dispatchEvent(new CustomEvent('aryanzz:update-state',{detail:{version:'2.0.8744',phase:'reload-needed',verifiedBytes:4_400_000}}))});
 await panel.getByRole('button',{name:'Pasang pembaruan ARYANZZ versi 2.0.8744'}).click();assert.equal(await p.evaluate(()=>window.dispatched),1);
 await p.evaluate(()=>{window.dispatchEvent(new CustomEvent('aryanzz:update-latest',{detail:{version:'2.0.8743',pendingVersion:'2.0.8743',totalBytes:1000}}));window.dispatchEvent(new CustomEvent('aryanzz:update-check-state',{detail:{phase:'success',version:'2.0.8743'}}));window.dispatchEvent(new CustomEvent('aryanzz:update-state',{detail:{version:'2.0.8743',phase:'waiting',verifiedBytes:1000}}));});
 assert.match(await panel.locator('#aryNotifCheckState').innerText(),/cache masih berlangsung/);
 await p.evaluate(()=>window.dispatchEvent(new CustomEvent('aryanzz:update-state',{detail:{version:'2.0.8743',phase:'current',verifiedBytes:1000}})));
 assert.match(await panel.locator('#aryNotifCheckState').innerText(),/Versi halaman sesuai server/);
 await panel.locator('#aryNotifClose').click();assert.equal(await panel.isHidden(),true);assert.deepEqual(errors,[]);
 console.log('PASS inbox',width,geom);await p.close();
}}finally{await browser.close();await new Promise(r=>server.close(r))}
