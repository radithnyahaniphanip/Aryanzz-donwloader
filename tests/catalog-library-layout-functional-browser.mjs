import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../public/',import.meta.url)),mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'};
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
let role='guest',rename=false,adminCalls=0;const guest={id:'ARY-FIXTURE123',role:'guest',guest:true,fullName:'Fixture Visitor'},owner={id:'ARY-ZFTLQPEX92',role:'owner',fullName:'Fixture Owner'};
const server=createServer(async(req,res)=>{try{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname.startsWith('/api/')){
  let status=200,data={ok:true,items:[],data:[]};
  if(pathname==='/api/auth/config')data={ok:true,ready:role!=='offline',registrationReady:true};
  if(pathname==='/api/auth/me')data={ok:true,user:role==='owner'?owner:guest};
  if(pathname==='/api/auth/guest/bootstrap'){if(role==='offline'){status=503;data={ok:false,error:'fixture offline'};}else data={ok:true,user:role==='owner'?owner:guest};}
  if(pathname.startsWith('/api/auth/admin/')){adminCalls++;if(role!=='owner'){status=403;data={ok:false,error:'fixture denied'}}else data={ok:true,counts:{total:1},visitors:[],nextOffset:null};}
  if(pathname==='/api/security/status')data={ok:true,security:{active:true,events:{}}};
  res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data));return;
 }
 const name=pathname==='/'||pathname.startsWith('/tools')?'index.html':pathname.slice(1),file=path.resolve(root,name);
 if(!file.startsWith(root))throw Error();let body=await readFile(file);if(name==='index.html'&&rename)body=Buffer.from(body.toString().replace('<b>File Hash Checker</b>','<b>Audit SHA Renamed</b>'));
 res.setHeader('content-type',mime[path.extname(file)]||'application/octet-stream');res.end(body);
}catch{res.statusCode=404;res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
let browser;const contexts=[];
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage'],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 const make=async({seed=true,forged=false,desktop=false,viewport=null}={})=>{
  const ctx=await browser.newContext({viewport:viewport||(desktop?{width:1440,height:900}:{width:390,height:844}),isMobile:!desktop,hasTouch:!desktop,acceptDownloads:true});contexts.push(ctx);
  await ctx.route('**/*',r=>r.request().url().startsWith(base)||r.request().url().startsWith('blob:')?r.continue():r.abort());
  if(seed)await ctx.addInitScript(({base,forged})=>{if(window.top!==window||location.origin!==base||sessionStorage.getItem('fixture-seeded'))return;sessionStorage.setItem('fixture-seeded','1');localStorage.setItem('aryanzz.public.guest.id.v1',forged?'ARY-ZFTLQPEX92':'ARY-FIXTURE123');localStorage.setItem('aryanzz.profile.info.v25',JSON.stringify({name:'QA VISITOR TEST',bio:'Visitor fixture only'}));localStorage.setItem('aryanzz.history.v2',JSON.stringify([{url:'https://example.com/old.mp4',name:'Old record',mode:'video',at:1}]));localStorage.setItem('aryanzz.owner.links.v28',JSON.stringify({github:'https://example.com/spoof'}));},{base,forged});
  const page=await ctx.newPage();const cdp=await ctx.newCDPSession(page);await cdp.send('Network.setBypassServiceWorker',{bypass:true});return page;
 };
 const waitReady=async p=>{await p.waitForFunction(()=>window.ARYANZZWorkspaceNavigation);await p.evaluate(async()=>{await window.aryanzzAuthReady;await window.aryanzzGuestReady;});};
 const go=async(p,slug)=>{await p.goto(base+'/tools/'+slug,{waitUntil:'domcontentloaded'});await waitReady(p);};
 const active=async(p,id)=>{await p.locator('#'+id+'.active').waitFor({state:'visible'});assert.ok(await p.evaluate(id=>[...document.querySelectorAll('#toolsArea>.panel.active')].every(e=>e.id===id),id));assert.ok(await p.locator('#home').evaluate(e=>e.hidden));assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+4));};

 role='guest';
 for(const [width,height] of [[360,780],[390,844],[768,1024],[1280,900]]){
  const page=await make({desktop:width>=768,viewport:{width,height}});
  await go(page,'library');await active(page,'history');
  await page.waitForTimeout(600);
  const library=await page.evaluate(()=>{const row=document.querySelector("#historyList .ary-library-item").getBoundingClientRect(),nav=document.querySelector("nav.nav").getBoundingClientRect();return {row:Math.round(row.top),bottom:Math.round(row.bottom),nav:Math.round(nav.top),width:innerWidth,backbar:document.querySelector(".ary-tools-backbar").hidden,header:Math.round(document.querySelector("#history .ary-library-hero").getBoundingClientRect().top),view:document.body.dataset.view,overflow:document.documentElement.scrollWidth-innerWidth}});
  console.log("LIBRARY",width,library);
  if(process.env.ARYANZZ_SCREENSHOTS)await page.screenshot({path:process.env.ARYANZZ_SCREENSHOTS+"/library-"+width+".png"});
  assert.equal(library.backbar,true);assert.ok(library.overflow<=4);if(width<600)assert.ok(library.bottom<=library.nav-4);
  await page.locator('nav.nav [data-nav="allTools"]').click();await active(page,'allTools');await page.waitForTimeout(700);
  const catalog=await page.evaluate(()=>{const cards=[...document.querySelectorAll("#toolGrid .tool:not([hidden])")],first=cards[0].getBoundingClientRect(),second=cards[1].getBoundingClientRect(),grid=document.getElementById("toolGrid"),icons=cards.map(c=>c.querySelector(".ico svg")?.innerHTML);return{firstY:Math.round(first.top),firstWidth:Math.round(first.width),secondY:Math.round(second.top),secondWidth:Math.round(second.width),columns:getComputedStyle(grid).gridTemplateColumns,icons:new Set(icons).size,count:cards.length,missing:icons.some(x=>!x),overflow:document.documentElement.scrollWidth-innerWidth}});
  console.log("CATALOG",width,catalog);
  if(process.env.ARYANZZ_SCREENSHOTS)await page.screenshot({path:process.env.ARYANZZ_SCREENSHOTS+"/catalog-"+width+".png"});
  assert.equal(catalog.count,45);assert.equal(catalog.missing,false);assert.equal(catalog.icons,45);assert.ok(Math.abs(catalog.firstWidth-catalog.secondWidth)<=2);assert.ok(Math.abs(catalog.firstY-catalog.secondY)<=3);assert.ok(catalog.overflow<=4);if(width<600)assert.ok(catalog.firstY<=350);
  await page.locator("#toolSearch").fill("hash");assert.equal(await page.locator("#toolGrid .tool:not([hidden])").count(),2);assert.ok(await page.locator("#aryLabCatalogGrid [data-lab-id]:not([hidden])").count()>0);await page.locator("#aryToolSearchClear").click();assert.equal(await page.locator("#toolGrid .tool:not([hidden])").count(),45);
  await page.locator('[data-tool-filter="lab"]').click();assert.equal(await page.locator("#aryLabCatalogGrid [data-lab-id]:not([hidden])").count(),100);assert.equal(await page.locator("#toolGrid .tool:not([hidden])").count(),0);
  await page.locator('[data-lab-id="uppercase"]').click();await active(page,"toolbox100");assert.equal(new URL(page.url()).pathname,"/tools/lab-uppercase");assert.equal(await page.locator("#t100Title").innerText(),"Uppercase Converter");await page.locator("#t100Input").fill("hello");await page.locator("#t100Run").click();await page.waitForFunction(()=>document.querySelector("#t100Output").value==="HELLO");await page.reload({waitUntil:"domcontentloaded"});await waitReady(page);await active(page,"toolbox100");assert.equal(await page.locator("#t100Title").innerText(),"Uppercase Converter");assert.equal(await page.locator("#toolbox100").getAttribute("data-lab-focused"),"1");assert.equal(await page.evaluate(()=>window.ARYANZZWorkspaceNavigation.listLabRoutes().length),100);
  if(width===360){
   const results=await page.evaluate(()=>window.ARYANZZWorkspaceNavigation.listLabRoutes().map(r=>{const ok=window.ARYANZZWorkspaceNavigation.openRoute(r.slug,"replace");return {ok,title:document.getElementById("t100Title").textContent===r.title,path:location.pathname==="/tools/"+r.slug,focused:document.getElementById("toolbox100").dataset.labFocused==="1",slug:r.slug};}));
   assert.equal(new Set(results.map(r=>r.slug)).size,100);assert.ok(results.every(r=>r.ok&&r.title&&r.path&&r.focused));console.log("PASS all 100 dedicated local route selections");
   await page.goto(base+"/tools/uppercase-converter",{waitUntil:"domcontentloaded"});await waitReady(page);await active(page,"toolbox100");assert.equal(new URL(page.url()).pathname,"/tools/lab-uppercase");
   const cold=await make({seed:false,viewport:{width,height}});await go(cold,"lab-uppercase");await active(cold,"toolbox100");assert.equal(await cold.locator("#aryAuthGate").isVisible(),false);await cold.context().close();
  }await page.locator(".ary-tools-back").click();await active(page,"allTools");await page.locator('[data-tool-filter="all"]').click();
  await page.locator("#aryCatalogEffects summary").click();assert.equal(await page.locator("#aryaToolsMotionStyle").isVisible(),true);await page.locator("#aryCatalogEffects summary").click();
  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await page.waitForTimeout(100);await page.locator('nav.nav [data-nav="owner"]').click();await active(page,'owner');await page.waitForTimeout(300);assert.ok(await page.evaluate(()=>window.scrollY<=4),"nav Owner should reset scroll");
  await page.locator('nav.nav [data-nav="history"]').click();await active(page,'history');await page.waitForTimeout(300);assert.ok(await page.evaluate(()=>window.scrollY<=4),"nav Pustaka should reset scroll");
  await page.context().close();
 }
 console.log("PASS responsive catalog and compact Pustaka at 360/390/768/1280 with unique artwork and scroll reset");
}finally{for(const c of contexts)await c.close().catch(()=>{});await browser?.close();await new Promise(r=>server.close(r));}
