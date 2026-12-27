import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import {MembershipStore,MEMBERSHIP_OFFER_VERSION} from '../src/membership-store.js';
const root=fileURLToPath(new URL('../public/',import.meta.url)),mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2'};
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const map=new Map(),storage={get:async k=>map.get(k),put:async(k,v)=>map.set(k,v)};
const store=new MembershipStore({storage},{AIRPAY_API_KEY:'ak_test_fixture',ARYANZZ_PAYMENT_MODE:'sandbox'});
const catalog=await(await store.fetch(new Request('https://fixture.invalid/api/membership/catalog'))).json();
assert.equal(catalog.offerVersion,MEMBERSHIP_OFFER_VERSION);
const session={id:'device-fixture',deviceBound:true};
let external=0;const savedFetch=globalThis.fetch;globalThis.fetch=async()=>{external++;throw Error('No external calls')};
try{
 const old=new Request('https://fixture.invalid/api/membership/orders',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({planId:'starter',billingPeriod:'weekly'})});
 const stale=await store.createOrder(old,session,true);assert.equal(stale.status,409);assert.equal((await stale.json()).code,'MEMBERSHIP_OFFER_UPDATED');assert.equal(external,0);assert.equal(map.size,0);
}finally{globalThis.fetch=savedFetch;}
let membership={tier:'free',planName:'Free',status:'free'},checkoutRequests=0,fixtureProvider='AirPay QRIS';
const guest={id:'ARY-FIXTURE123',role:'guest',guest:true,fullName:'Fixture Visitor'};
const server=createServer(async(req,res)=>{try{const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname.startsWith('/api/')){let d={ok:true,items:[],results:[],data:[]};if(pathname==='/api/auth/config')d={ok:true,ready:true,registrationReady:true};if(['/api/auth/me','/api/auth/guest/bootstrap'].includes(pathname))d={ok:true,user:guest};if(pathname==='/api/membership/catalog')d=catalog;if(pathname==='/api/membership/me')d={ok:true,membership,orders:[]};if(pathname==='/api/membership/payment-config')d={ok:true,identityReady:true,checkoutEnabled:true,provider:fixtureProvider};if(pathname==='/api/membership/payment-methods')d={ok:true,methods:[{id:'qris',name:'QRIS',rail:'qris-gateway'},{id:'dana',name:'DANA',rail:'wallet'},{id:'gopay',name:'GoPay',rail:'wallet'},{id:'ovo',name:'OVO',rail:'wallet'}]};if(pathname==='/api/membership/payment-quote'&&req.method==='POST'){const chunks=[];for await(const c of req)chunks.push(c);const body=JSON.parse(Buffer.concat(chunks));const p=catalog.plans.find(x=>x.id===body.planId);assert.ok(p);const baseAmount=p[body.billingPeriod+'Price'];d={ok:true,quote:{method:body.paymentMethod,baseAmount,totalAmount:baseAmount,ppnAmount:0,ppnRate:0}};}
 if(req.method==='POST'&&pathname.endsWith('/orders')){checkoutRequests++;const chunks=[];for await(const c of req)chunks.push(c);const body=JSON.parse(Buffer.concat(chunks));assert.equal(body.offerVersion,MEMBERSHIP_OFFER_VERSION);d={ok:false,code:'FIXTURE_STOP',error:'Checkout fixture berhenti tanpa pembayaran.'};res.writeHead(409,{'content-type':'application/json'}).end(JSON.stringify(d));return;}
 res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(d));return;}
 const name=pathname==='/'||pathname.startsWith('/tools/')?'index.html':pathname.slice(1),file=path.resolve(root,name);if(!file.startsWith(root))throw Error();res.setHeader('content-type',mime[path.extname(file)]||'application/octet-stream');const b=await readFile(file);res.end(name==='index.html'?b.toString().replaceAll('__ARYANZZ_VERSION__','2.0.8747'):b);
}catch{res.statusCode=404;res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try{for(const width of [320,360,390,430,768,1024,1440]){
 fixtureProvider=width===390?'Trakteer':'AirPay QRIS';
 membership={tier:'free',planName:'Free',status:'free'};const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width<700,hasTouch:width<700,serviceWorkers:'block',reducedMotion:width===768?'reduce':'no-preference'});await ctx.route('**/*',r=>r.request().url().startsWith(origin)||r.request().url().startsWith('blob:')?r.continue():r.abort());await ctx.addInitScript(()=>{localStorage.setItem('aryanzz.public.guest.id.v1','ARY-FIXTURE123');sessionStorage.setItem('aryanzz_membership_cart_v1',JSON.stringify({planId:'starter',period:'weekly'}))});
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+(width===430?"/tools/membership":""));await p.waitForFunction(()=>window.ARYANZZWorkspaceNavigation&&window.ARYANZZMembership);await p.evaluate(async()=>{await window.aryanzzAuthReady;await window.aryanzzGuestReady;await window.ARYANZZMembership.refresh()});if(await p.locator('#aryAuthClose').isVisible())await p.locator('#aryAuthClose').click();
 await p.evaluate(()=>window.aryanzzShowPanel('membership'));const plans=p.locator('#membershipPlans .ary-membership-plan');await plans.first().waitFor();
 assert.equal(await p.locator('#membershipCartCount').innerText(),'0','old offer cart must be discarded');
 assert.equal(await p.locator('#membership .ary-membership-period button').count(),3,'show only supported periods');
 const palette=await p.locator('#membership').evaluate(e=>({bg:getComputedStyle(e).backgroundColor,color:getComputedStyle(e).color,scheme:getComputedStyle(e).colorScheme}));
 assert.equal(palette.bg,'rgba(0, 0, 0, 0)',JSON.stringify(palette));assert.equal(palette.color,'rgb(250, 244, 237)');
 assert.equal(await p.locator('.ary-membership-hero').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(85, 70, 79)');
 const money=n=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(n);
 function duration(plan,period){return period==='weekly'?plan.weeklyDurationDays:period==='yearly'?plan.yearlyDurationDays:plan.durationDays}
 const comparison=p.locator('#membershipComparison');await comparison.waitFor({state:'visible'});await comparison.locator('summary').click();
 await p.locator('#membershipCompareA').selectOption('max');await p.locator('#membershipCompareB').selectOption('pro');
 // Check rendered geometry, not only CSS declarations. The first two bullets
 // must sit side-by-side, then the following pair on the next row.
 async function assertBenefitGrid(list,expected,label,expectedColumns=2){
  assert.deepEqual(await list.locator('li').allTextContents(),expected,label+" catalog order preserved");
  const shape=await list.evaluate(el=>{
   const rects=[...el.querySelectorAll('li')].map(li=>{const b=li.getBoundingClientRect();return {x:b.x,y:b.y,right:b.right,bottom:b.bottom,overflow:li.scrollWidth>li.clientWidth+1,bullet:getComputedStyle(li,':before').content};});
   return {columns:getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length,listOverflow:el.scrollWidth>el.clientWidth+1,rects};
  });
  assert.equal(shape.columns,expectedColumns,label+" computed columns");
  assert.equal(shape.listOverflow,false,label+" list overflow");
  assert.ok(shape.rects.every(r=>!r.overflow&&r.bullet.includes('•')),label+" each readable bullet");
  if(expectedColumns===1){for(let i=1;i<shape.rects.length;i++)assert.ok(shape.rects[i].y>=shape.rects[i-1].bottom,label+' single-column bullets aligned');return;}
  for(let i=0;i+1<shape.rects.length;i+=2){
   const [a,b]=shape.rects.slice(i,i+2);
   assert.ok(b.x>a.x&&Math.abs(a.y-b.y)<2,label+" pair aligned on same row");
   if(i+2<shape.rects.length)assert.ok(shape.rects[i+2].y>=Math.max(a.bottom,b.bottom),label+" next pair below");
  }
 }
 const coverIdentities=new Set();
 for(const [period,tab] of [['weekly','membershipWeekly'],['monthly','membershipMonthly'],['yearly','membershipYearly']]){
  await p.locator('#'+tab).click();assert.equal(await plans.count(),4);
  for(let i=0;i<4;i++){const body=await plans.nth(i).innerText();assert.ok(!/KREDIT PAKET|AKSES SHIRO|kredit Shiro/i.test(body));assert.match(body,/ALAT & MANFAAT/);assert.ok(body.includes(catalog.plans[i].periodBenefits[period][0]));assert.ok(await plans.nth(i).evaluate(e=>e.scrollWidth<=e.clientWidth+2));assert.equal(await plans.nth(i).locator('.ary-membership-plan-price').innerText(),money(catalog.plans[i][period+'Price']));assert.equal(await plans.nth(i).locator('.ary-membership-plan-period').innerText(),'per paket · '+duration(catalog.plans[i],period)+' hari');}
  for(let i=0;i<4;i++){
   const cover=plans.nth(i).locator('.ary-membership-cover');
   const art=await cover.evaluate(el=>({markup:el.innerHTML,bg:getComputedStyle(el).backgroundImage,w:el.clientWidth,h:el.clientHeight,motion:getComputedStyle(el.querySelector('.ary-cover-emblem')).animationName,infinite:getComputedStyle(el.querySelector('.ary-cover-emblem')).animationIterationCount,aria:el.getAttribute('aria-hidden')}));
   assert.ok(art.w>=(width<=600?80:100)&&art.h>=(width<=600?40:100),'cover visible and legible at '+width+' '+period);assert.equal(art.aria,'true');
   assert.equal(art.motion,width===768?'none':'ary-membership-cover-reveal');assert.notEqual(art.infinite,'infinite');
   coverIdentities.add(art.markup+'|'+art.bg);
  }
  const grid=await plans.evaluateAll(nodes=>nodes.map(e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width}}));
  if(width<=900){assert.ok(grid[0].x<grid[1].x&&grid[2].x<grid[3].x&&Math.abs(grid[0].y-grid[1].y)<2&&Math.abs(grid[2].y-grid[3].y)<2&&grid[2].y>grid[0].y,'2x2 plans at '+width+' '+period+JSON.stringify(grid));}
  const cards=comparison.locator('.ary-membership-compare-card');assert.equal(await cards.count(),2);
  for(let i=0;i<4;i++)await assertBenefitGrid(plans.nth(i).locator('ul'),catalog.plans[i].periodBenefits[period],width+" "+period+" plan "+i,width<=520?1:2);
  for(const [i,id] of ['max','pro'].entries())await assertBenefitGrid(cards.nth(i).locator('ul'),catalog.plans.find(x=>x.id===id).periodBenefits[period],width+" "+period+" comparison "+id);
  for(const [i,id] of ['max','pro'].entries()){const plan=catalog.plans.find(x=>x.id===id);const c=cards.nth(i);assert.equal(await c.getAttribute('data-plan-id'),id);assert.equal(await c.locator('.ary-membership-compare-price').innerText(),money(plan[period+'Price']));assert.equal(await c.locator('.ary-membership-compare-duration').innerText(),'Akses '+duration(plan,period)+' hari');assert.deepEqual(await c.locator('li').allTextContents(),plan.periodBenefits[period]);}
  assert.ok(await p.locator('#membershipPlans').evaluate(e=>e.scrollWidth<=e.clientWidth+2),'pricing grid must not horizontally scroll');
  assert.ok(await p.locator('#membership').evaluate(e=>e.scrollWidth<=e.clientWidth+2),'membership panel overflow '+width);
  if(width===768)assert.equal(await plans.nth(1).evaluate(e=>getComputedStyle(e).animationName),'none');
  if([390,1440].includes(width)&&period==='weekly')await p.screenshot({path:'/tmp/member-tool-offer-'+width+'.png',fullPage:true});
 }
 assert.equal(coverIdentities.size,12,'all 12 unique edition covers');
 await p.locator('#membershipWeekly').click();await plans.first().getByRole('button',{name:/Tambah ke keranjang/}).click();assert.equal(await p.locator('#membershipCartCount').innerText(),'1');assert.equal(await p.evaluate(()=>JSON.parse(sessionStorage.getItem('aryanzz_membership_cart_v1')).offerVersion),MEMBERSHIP_OFFER_VERSION);
 assert.equal(await plans.first().getAttribute('data-cart-selected'),'true');
 assert.equal(await plans.first().locator('.ary-cover-emblem').evaluate(e=>getComputedStyle(e).animationName),width===768?'none':'ary-membership-cover-select');
 assert.equal(await plans.nth(1).locator('.ary-cover-emblem').evaluate(e=>getComputedStyle(e).animationName),'none');
 assert.equal(await plans.first().locator('.ary-membership-select').getAttribute('aria-pressed'),'true');
 assert.equal(await p.locator('#membershipCartTotal').innerText(),money(catalog.plans[0].weeklyPrice));
 await p.locator('#membershipCartCheckout').click();await p.locator('#membershipCheckout').waitFor({state:'visible'});
 assert.match(await p.locator('#membershipCheckoutSummary').innerText(),/7 hari/);
 assert.ok((await p.locator('#membershipCheckoutSummary').innerText()).includes(money(catalog.plans[0].weeklyPrice)));
 await p.locator('#membershipMethodGrid').waitFor({state:'visible'});
 assert.ok(await p.locator('#membershipMethodGrid .ary-pay-method').count()>=4);
 if(fixtureProvider==='Trakteer'){
  await p.locator('#membershipTrakteerQuote').waitFor({state:'visible'});
  await p.locator('#membershipMethodGrid [data-ary-pay-method="qris"][aria-pressed="true"]').waitFor({state:'visible'});
  await p.locator('#membershipMethodGrid [data-ary-pay-method="dana"]').click();
  await p.waitForFunction(()=>document.querySelector('#membershipTrakteerQuoteRows').textContent.includes('Total pembayaran'));
  assert.equal(await p.locator('[data-ary-pay-method="dana"]').getAttribute('aria-pressed'),'true');
  await p.locator('#membershipMethodGrid [data-ary-pay-method="ovo"]').click();
  await p.locator('#membershipOvoPhoneField').waitFor({state:'visible'});
 }
 assert.ok(await p.locator('#membership').evaluate(e=>e.scrollWidth<=e.clientWidth+2),'checkout panel overflow '+width);
 assert.equal(await p.locator('#membershipPayment').isVisible(),false,'no fake payment invoice');
 if(width===390)await p.screenshot({path:'/tmp/member-checkout-390.png',fullPage:true});
 // Actual tool rank access after fixture verified membership. No real invoice.
 for(const [tier,n] of [['starter',1],['pro',2],['ultra',3],['max',4]]){membership={tier,planName:tier,status:'active',billingPeriod:'weekly',expiresAt:Date.now()+86400000};await p.evaluate(()=>window.ARYANZZMembership.refresh());for(const [j,required] of ['starter','pro','ultra','max'].entries())assert.equal(await p.evaluate(t=>window.ARYANZZMembership.canAccess(t),required),j<n);}
 assert.equal(checkoutRequests,0);assert.deepEqual(errors,[]);console.log('PASS',width,'12 distinct cover designs, one-shot motion, exact period cards, comparison, responsive glass palette, safe checkout methods, actual tier gates; zero order requests');await ctx.close();
}}finally{await browser.close();await new Promise(r=>server.close(r))}
