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
let membership={tier:'free',planName:'Free',status:'free'},checkoutRequests=0;
const guest={id:'ARY-FIXTURE123',role:'guest',guest:true,fullName:'Fixture Visitor'};
const server=createServer(async(req,res)=>{try{const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname.startsWith('/api/')){let d={ok:true,items:[],results:[],data:[]};if(pathname==='/api/auth/config')d={ok:true,ready:true,registrationReady:true};if(['/api/auth/me','/api/auth/guest/bootstrap'].includes(pathname))d={ok:true,user:guest};if(pathname==='/api/membership/catalog')d=catalog;if(pathname==='/api/membership/me')d={ok:true,membership,orders:[]};if(pathname==='/api/membership/payment-config')d={ok:true,identityReady:true,checkoutEnabled:true,provider:'AirPay QRIS'};
 if(req.method==='POST'&&pathname.endsWith('/orders')){checkoutRequests++;const chunks=[];for await(const c of req)chunks.push(c);const body=JSON.parse(Buffer.concat(chunks));assert.equal(body.offerVersion,MEMBERSHIP_OFFER_VERSION);d={ok:false,code:'FIXTURE_STOP',error:'Checkout fixture berhenti tanpa pembayaran.'};res.writeHead(409,{'content-type':'application/json'}).end(JSON.stringify(d));return;}
 res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(d));return;}
 const name=pathname==='/'||pathname.startsWith('/tools/')?'index.html':pathname.slice(1),file=path.resolve(root,name);if(!file.startsWith(root))throw Error();res.setHeader('content-type',mime[path.extname(file)]||'application/octet-stream');const b=await readFile(file);res.end(name==='index.html'?b.toString().replaceAll('__ARYANZZ_VERSION__','2.0.8747'):b);
}catch{res.statusCode=404;res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try{for(const width of [360,390,1440]){
 membership={tier:'free',planName:'Free',status:'free'};const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width<700,hasTouch:width<700,serviceWorkers:'block'});await ctx.route('**/*',r=>r.request().url().startsWith(origin)||r.request().url().startsWith('blob:')?r.continue():r.abort());await ctx.addInitScript(()=>{localStorage.setItem('aryanzz.public.guest.id.v1','ARY-FIXTURE123');sessionStorage.setItem('aryanzz_membership_cart_v1',JSON.stringify({planId:'starter',period:'weekly'}))});
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(origin);await p.waitForFunction(()=>window.ARYANZZWorkspaceNavigation&&window.ARYANZZMembership);await p.evaluate(async()=>{await window.aryanzzAuthReady;await window.aryanzzGuestReady;await window.ARYANZZMembership.refresh()});if(await p.locator('#aryAuthClose').isVisible())await p.locator('#aryAuthClose').click();
 await p.evaluate(()=>window.aryanzzShowPanel('membership'));const plans=p.locator('#membershipPlans .ary-membership-plan');await plans.first().waitFor();
 assert.equal(await p.locator('#membershipCartCount').innerText(),'0','old offer cart must be discarded');
 for(const [period,tab] of [['weekly','membershipWeekly'],['monthly','membershipMonthly'],['yearly','membershipYearly']]){
  await p.locator('#'+tab).click();assert.equal(await plans.count(),4);
  for(let i=0;i<4;i++){const body=await plans.nth(i).innerText();assert.ok(!/KREDIT PAKET|AKSES SHIRO|kredit Shiro/i.test(body));assert.match(body,/ALAT & MANFAAT/);assert.ok(body.includes(catalog.plans[i].periodBenefits[period][0]));assert.ok(await plans.nth(i).evaluate(e=>e.scrollWidth<=e.clientWidth+2));}
  if(width===390&&period==='weekly')await p.screenshot({path:'/tmp/member-tool-offer-390.png'});
 }
 await p.locator('#membershipWeekly').click();await plans.first().getByRole('button',{name:/Tambah ke keranjang/}).click();assert.equal(await p.locator('#membershipCartCount').innerText(),'1');assert.equal(await p.evaluate(()=>JSON.parse(sessionStorage.getItem('aryanzz_membership_cart_v1')).offerVersion),MEMBERSHIP_OFFER_VERSION);
 // Actual tool rank access after fixture verified membership. No real invoice.
 for(const [tier,n] of [['starter',1],['pro',2],['ultra',3],['max',4]]){membership={tier,planName:tier,status:'active',billingPeriod:'weekly',expiresAt:Date.now()+86400000};await p.evaluate(()=>window.ARYANZZMembership.refresh());for(const [j,required] of ['starter','pro','ultra','max'].entries())assert.equal(await p.evaluate(t=>window.ARYANZZMembership.canAccess(t),required),j<n);}
 assert.equal(checkoutRequests,0);assert.deepEqual(errors,[]);console.log('PASS',width,'12 period cards, preserved actual tier gates and fresh offer cart; no external checkout');await ctx.close();
}}finally{await browser.close();await new Promise(r=>server.close(r))}
