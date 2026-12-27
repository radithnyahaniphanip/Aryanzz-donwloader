import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import {MembershipStore} from '../src/membership-store.js';
const root=fileURLToPath(new URL('../public/',import.meta.url));
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2'};
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const store=new MembershipStore({storage:{}},{});
const catalog=await(await store.fetch(new Request('https://fixture.invalid/api/membership/catalog'))).json();
const account={id:'ARY-FIXTURE123',role:'member',fullName:'Profile Fixture',email:'fixture@example.invalid',age:27};
let serverPackage={tier:'free',planName:'Free',status:'free'},membershipId=account.id,checkoutCalls=0;
const server=createServer(async(req,res)=>{try{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname.startsWith('/api/')){
   let d={ok:true,items:[],results:[],data:[]};
   if(pathname==='/api/auth/config')d={ok:true,ready:true,registrationReady:true};
   if(['/api/auth/me','/api/auth/guest/bootstrap'].includes(pathname))d={ok:true,user:account};
   if(pathname==='/api/membership/catalog')d=catalog;
   if(pathname==='/api/membership/me')d={ok:true,user:{id:membershipId},membership:serverPackage,orders:[]};
   if(pathname==='/api/membership/payment-config')d={ok:true,identityReady:true,checkoutEnabled:true,provider:'AirPay QRIS'};
   if(req.method==='POST'&&pathname.includes('/membership/')){checkoutCalls++;res.writeHead(409).end();return;}
   res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(d));return;
 }
 const name=pathname==='/'||pathname.startsWith('/tools/')?'index.html':pathname.slice(1),file=path.resolve(root,name);if(!file.startsWith(root))throw Error();
 res.setHeader('content-type',mime[path.extname(file)]||'application/octet-stream');const b=await readFile(file);res.end(name==='index.html'?b.toString().replaceAll('__ARYANZZ_VERSION__','2.0.8816'):b);
}catch{res.statusCode=404;res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try{for(const width of [320,390,768,1440]){
 serverPackage={tier:'free',planName:'Free',status:'free'};membershipId=account.id;
 const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width<700,hasTouch:width<700,serviceWorkers:'block'});
 await ctx.route('**/*',r=>r.request().url().startsWith(origin)||r.request().url().startsWith('blob:')?r.continue():r.abort());
 const p=await ctx.newPage();await p.goto(origin);await p.waitForFunction(()=>window.ARYANZZWorkspaceNavigation&&window.ARYANZZMembership);
 await p.evaluate(async()=>{await window.aryanzzAuthReady;await window.aryanzzGuestReady;window.aryanzzShowPanel('profile')});
 await p.waitForFunction(()=>document.querySelector('#aryCompactMembershipStatus')?.textContent==='Free');
 assert.equal(await p.locator('#aryCompactEmail').innerText(),account.email);
 assert.equal(await p.locator('#aryCompactAge').innerText(),'27 tahun');
 assert.equal(await p.locator('#accountLogout').isVisible(),true);
 assert.equal(await p.locator('#profileRandomId').isVisible(),false);
 assert.ok(await p.locator('#aryCompactMembership').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
 serverPackage={tier:'pro',planName:'Pro',status:'active',expiresAt:Date.now()+86400000};
 await p.evaluate(()=>window.ARYANZZMembership.refresh());
 await p.waitForFunction(()=>document.querySelector('#aryCompactMembershipStatus')?.textContent==='Pro');
 membershipId='OTHER-ACCOUNT';await p.evaluate(()=>window.ARYANZZMembership.refresh());
 await p.waitForFunction(()=>document.querySelector('#aryCompactMembershipStatus')?.textContent==='Status belum tersedia');
 membershipId=account.id;await p.evaluate(()=>window.aryanzzShowPanel('membership'));
 await p.locator('#membershipPlans .ary-membership-plan').first().waitFor();
 assert.equal(await p.locator('.ary-membership-account').isVisible(),false);
 assert.equal(await p.locator('.ary-tool-standalone-link').count(),0);
 for(const period of ['Monthly','Weekly','Yearly']){
  await p.locator('#membership'+period).click();
  const columns=await p.locator('#membershipPlans .ary-membership-plan ul').evaluateAll(lists=>lists.map(e=>({cols:getComputedStyle(e).gridTemplateColumns.split(' ').length,overflow:e.scrollWidth>e.clientWidth+1,children:e.children.length})));
  assert.equal(columns.length,catalog.plans.length);assert.ok(columns.every(c=>c.cols===2&&!c.overflow&&c.children>=2),JSON.stringify(columns));
  const boxes=await p.locator('#membershipPlans>.ary-membership-plan').evaluateAll(cards=>cards.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,overflow:el.scrollWidth>el.clientWidth+2}}));
  assert.ok(boxes.every(c=>c.w>0&&!c.overflow),JSON.stringify(boxes));
  if(width<=520){assert.ok(boxes.every((c,i)=>i===0||c.y>boxes[i-1].y),JSON.stringify(boxes));}else if(width<=900){assert.equal(Math.round(boxes[0].y),Math.round(boxes[1].y));assert.equal(Math.round(boxes[2].y),Math.round(boxes[3].y));assert.ok(boxes[1].x>boxes[0].x&&boxes[2].y>boxes[0].y,JSON.stringify(boxes));}
 }
 console.log('PASS width',width,'profile free/paid/mismatched identity, two-column plans x3');
 await ctx.close();
}assert.equal(checkoutCalls,0);}finally{await browser.close();await new Promise(r=>server.close(r))}
