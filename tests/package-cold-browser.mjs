import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {fileURLToPath,pathToFileURL} from "node:url";
import path from "node:path";
import {MembershipStore} from "../src/membership-store.js";

const root=fileURLToPath(new URL("../public/",import.meta.url));
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:"playwright");
const store=new MembershipStore({storage:{}},{});
const catalog=await(await store.fetch(new Request("https://fixture.invalid/api/membership/catalog"))).json();
const account={id:"ARY-FIXTURE123",role:"member",fullName:"Profile Fixture",email:"long.email.for.cold.profile@example.invalid",age:27};
const html=await readFile(path.join(root,"index.html"),"utf8"), css=await readFile(path.join(root,"membership.css"),"utf8");
assert.ok(html.includes(css.slice(css.indexOf("/* Membership studio — scoped"))),"Inline critical membership design exactly matches canonical styles");
const MIME={".js":"text/javascript",".css":"text/css",".html":"text/html",".json":"application/json",".svg":"image/svg+xml",".webp":"image/webp",".woff2":"font/woff2"};
let orderWrites=0, catalogFails=false,catalogRequests=0;
const server=createServer(async(req,res)=>{try{
 const p=new URL(req.url,"http://localhost").pathname;
 if(p.startsWith("/api/")){
   if(req.method==="POST"&&p.includes("/membership/")){orderWrites++;res.writeHead(409).end();return;}
   let data={ok:true,items:[],results:[],data:[]};
   if(p==="/api/auth/config")data={ok:true,ready:true,registrationReady:true,socialProviders:{google:true,github:true,discord:true}};
   if(["/api/auth/me","/api/auth/guest/bootstrap"].includes(p))data={ok:true,user:account};
   if(p==="/api/membership/catalog"){catalogRequests++;if(catalogFails){res.writeHead(503,{"content-type":"application/json"}).end(JSON.stringify({ok:false}));return;}data=catalog;}
   if(p==="/api/membership/me")data={ok:true,user:{id:account.id},membership:{tier:"free",planName:"Free",status:"free"},orders:[]};
   if(p==="/api/membership/payment-config")data={ok:true,identityReady:true,checkoutEnabled:true,provider:"AirPay QRIS"};
   res.writeHead(200,{"content-type":"application/json"}).end(JSON.stringify(data));return;
 }
 const name=p==="/"||p.startsWith("/tools/")?"index.html":p.slice(1), file=path.resolve(root,name);
 if(!file.startsWith(root))throw Error("invalid fixture path");
 res.setHeader("content-type",MIME[path.extname(file)]||"application/octet-stream");
 const bytes=await readFile(file);res.end(name==="index.html"?bytes.toString().replaceAll("__ARYANZZ_VERSION__","2.0.8860"):bytes);
}catch{res.statusCode=404;res.end("not found")}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function createContext(width) {
 return browser.newContext({viewport:{width,height:844},isMobile:width<700,hasTouch:width<700,serviceWorkers:"block"});
}
const money=value=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(value);
async function packageGeometry(page,width) {
 const cards=page.locator("#membershipPlans>.ary-membership-plan");
 assert.equal(await cards.count(),catalog.plans.length);
 const shape=await cards.evaluateAll(nodes=>nodes.map(e=>{
  const rect=e.getBoundingClientRect(), list=e.querySelector(".ary-membership-benefits"), cover=e.querySelector(".ary-membership-cover");
  const items=[...list.children].map(li=>{const r=li.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}});
  return{x:e.offsetLeft,y:e.offsetTop,w:rect.width,text:getComputedStyle(e).color,bg:getComputedStyle(e).backgroundImage,cover:cover.getBoundingClientRect().height,cols:getComputedStyle(list).gridTemplateColumns.split(" ").length,overflow:e.scrollWidth>e.clientWidth+2||list.scrollWidth>list.clientWidth+2,items};
 }));
 for(const card of shape){
  assert.ok(!card.overflow&&card.w>=100&&card.cols===(width<=520?1:2)&&card.cover>=50,JSON.stringify(card));
  assert.match(card.bg,/rgb\(85, 70, 79\)|rgb\(69, 64, 72\)/);
  if(width<=520)assert.ok(card.items.slice(1).every((item,i)=>item.y>=card.items[i].y+card.items[i].h-1),"benefits remain readable in compact cards");
  else assert.ok(card.items[1].x>card.items[0].x&&Math.abs(card.items[1].y-card.items[0].y)<2,"benefits side by side");
 }
 if(width<=900)assert.ok(shape[0].y===shape[1].y&&shape[0].x<shape[1].x&&shape[2].y===shape[3].y&&shape[2].x<shape[3].x&&shape[2].y>shape[0].y,"four package cards occupy two rows of two: "+JSON.stringify(shape.map(({x,y,w})=>({x,y,w}))));
 return shape.map(c=>({w:Math.round(c.w),cols:c.cols,cover:Math.round(c.cover),bg:c.bg}));
}
try{
 for (const width of [320,360,390,768]) {
  // 1. Keep the real auth script out of the first paint and abort late theme
  //    CSS. The old blue profile DOM must never become visible.
  let releaseAuth;
  const authDelay=new Promise(r=>{releaseAuth=r});
  const profileCtx=await createContext(width);
  await profileCtx.route("**/*",async route=>{
   const url=route.request().url();
   if(!url.startsWith(origin)&&!url.startsWith("blob:"))return route.abort();
   if(url.includes("/auth-gate.js"))await authDelay;
   if(url.includes("/auth-profile-v1.css")||url.includes("/auth-gate.css")||url.includes("/ary-neutral-surfaces.css"))return route.abort();
   return route.continue();
  });
  const p=await profileCtx.newPage();
  await p.goto(origin+"/tools/my-profile?social=link_required",{waitUntil:"commit"});
  await p.locator("#aryProfileFirstPaint").waitFor({state:"attached"});
  const first=await p.locator("#profile").evaluate(el=>({legacy:[...el.children].filter(e=>e.id!=="aryProfileFirstPaint"&&e.id!=="aryCompactProfile").every(e=>getComputedStyle(e).display==="none"),placeholder:document.querySelector("#aryProfileFirstPaint").textContent,compact:!!document.querySelector("#aryCompactProfile")}));
  assert.ok(first.legacy&&!first.compact&&first.placeholder.includes("Menyiapkan akun"),JSON.stringify(first));
  releaseAuth();
  await p.locator("#aryCompactProfile").waitFor({state:"attached"});
  assert.equal(await p.locator("#aryProfileFirstPaint").isVisible(),false);
  await p.waitForFunction(()=>document.querySelector("#aryCompactProfile")?.dataset.mode==="member");
  const compact=await p.locator("#aryCompactProfile").evaluate(el=>{
    const avatar=el.querySelector("#aryCompactAvatar"),art=el.querySelector(".ary-compact-art"),action=el.querySelector("#aryCompactMembershipOpen"),logout=el.querySelector("#accountLogout"), rows=el.querySelector(".ary-compact-account-rows");
    const rect=avatar.getBoundingClientRect();
    return {cover:getComputedStyle(art).display,avatarW:rect.width,avatarH:rect.height,avatarRound:getComputedStyle(avatar).borderRadius,action:getComputedStyle(action).backgroundColor,logout:getComputedStyle(logout).backgroundColor,rowsPadding:parseFloat(getComputedStyle(rows).paddingLeft),overflow:el.scrollWidth>el.clientWidth+2};
  });
  assert.equal(compact.cover,"none","member cover stays hidden without deferred profile CSS");
  assert.ok(compact.avatarW>=90&&compact.avatarH>=90&&compact.avatarRound==="50%","member avatar remains centered/round");
  assert.equal(compact.action,"rgba(0, 0, 0, 0)","no native gray package button");
  assert.equal(compact.logout,"rgb(101, 82, 91)","logout remains warm glass");
  assert.ok(compact.rowsPadding>=15&&!compact.overflow,JSON.stringify(compact));
  await profileCtx.close();

  // 2. Catalog arrives while auth/guest and payment config remain pending.
  //    Delayed CSS at 390, permanent failed CSS elsewhere.
  let releasePayment,releaseMembershipCSS,releaseCatalog;
  const paymentGate=new Promise(r=>releasePayment=r), cssGate=new Promise(r=>releaseMembershipCSS=r),catalogGate=new Promise(r=>releaseCatalog=r);
  let paymentHeld=false,cssReleased=false;
  const ctx=await createContext(width);
  await ctx.route("**/*",async route=>{
   const url=route.request().url();
   if(!url.startsWith(origin)&&!url.startsWith("blob:"))return route.abort();
   if(url.includes("/membership.css")){
    if(width!==390)return route.abort();
    await cssGate;
   }
   if(url.includes("/api/membership/payment-config")){paymentHeld=true;await paymentGate;}
   if(url.includes("/api/membership/catalog"))await catalogGate;
   if(url.includes("/api/auth/guest/bootstrap"))await delay(1200);
   return route.continue();
  });
  const q=await ctx.newPage();
  await q.goto(origin+"/tools/membership-aryanzz",{waitUntil:"domcontentloaded"});
  await q.locator("#membershipCatalogState").waitFor({state:"visible"});
  assert.match(await q.locator("#membershipCatalogState").innerText(),/Memuat daftar paket/);
  releaseCatalog();
  await q.locator("#membershipPlans>.ary-membership-plan").first().waitFor({state:"visible"});
  assert.equal(await q.locator("#membershipCatalogState").isVisible(),false);
  assert.equal(await q.locator("#membershipPlans").getAttribute("aria-busy"),"false");
  let before;
  for(const [button,period] of [["Monthly","monthly"],["Weekly","weekly"],["Yearly","yearly"]]){
   await q.locator("#membership"+button).click();
   const boxes=await packageGeometry(q,width);
   if(period==="yearly")before=boxes;
   assert.ok(await q.locator('#membership').evaluate(e=>e.scrollWidth<=e.clientWidth+2),'no panel overflow');
   const prices=await q.locator("#membershipPlans .ary-membership-plan-price").allTextContents();
   assert.deepEqual(prices,catalog.plans.map(x=>money(x[period+"Price"])));
   for(let i=0;i<catalog.plans.length;i++)assert.deepEqual(await q.locator('#membershipPlans>.ary-membership-plan').nth(i).locator('li').allTextContents(),catalog.plans[i].periodBenefits[period]);
  }
  assert.ok(!cssReleased,"critical renderer exercised without membership.css");
  if(width===390){
   releaseMembershipCSS();cssReleased=true;
   await q.waitForFunction(()=>document.querySelector('link[href^="/membership.css"]')?.media==="all");
   assert.deepEqual(await packageGeometry(q,width),before,"late membership.css causes no card geometry or palette shift");
  }
  releasePayment();await delay(150);
  await ctx.close();
  console.log("PASS",width,"cold profile retired markup hidden; package catalog before slow config; verified prices, 2x2 package cards; no CSS flash");
 }
 // 3. Permanent membership loader failure keeps a readable and actionable
 //    first paint while never inventing a price or implying a verified status.
 for(const width of [320,390]){
  const fail=await createContext(width);
  await fail.route("**/*",r=>{
   const url=r.request().url();if(!url.startsWith(origin)&&!url.startsWith("blob:"))return r.abort();
   return url.includes("/membership-ui.js")||url.includes("/membership.css")?r.abort():r.continue();
  });
  const m=await fail.newPage();await m.goto(origin+"/tools/membership-aryanzz",{waitUntil:"domcontentloaded"});
  await m.locator("#membershipCatalogState").waitFor({state:"visible"});
  assert.ok(await m.locator("#membershipCatalogReload").isVisible());
  assert.equal(await m.locator("#membershipPlans>.ary-membership-plan").count(),0);
  const header=await m.locator("#membership .ary-membership-hero h2").evaluate(e=>({whiteSpace:getComputedStyle(e).whiteSpace,h:e.getBoundingClientRect().height,scroll:e.scrollWidth,client:e.clientWidth,line:parseFloat(getComputedStyle(e).fontSize)}));
  assert.equal(header.whiteSpace,"nowrap");assert.ok(header.h<header.line*1.5&&header.scroll<=header.client+2,JSON.stringify(header));
  await fail.close();
 }
 // 4. Cold temporary catalog outage: no invented prices; explicit retry.
 catalogFails=true;const ctx=await createContext(390);
 await ctx.route("**/*",r=>r.request().url().startsWith(origin)||r.request().url().startsWith("blob:")?r.continue():r.abort());
 const p=await ctx.newPage();await p.goto(origin+"/tools/membership-aryanzz");
 await p.locator("#membershipCatalogRetry").waitFor({state:"visible"});
 assert.equal(await p.locator("#membershipPlans>.ary-membership-plan").count(),0);
 assert.match(await p.locator("#membershipCatalogState").innerText(),/belum bisa dimuat/);
 const previous=catalogRequests;catalogFails=false;await p.locator("#membershipCatalogRetry").click();
 await p.locator("#membershipPlans>.ary-membership-plan").first().waitFor({state:"visible"});
 assert.ok(catalogRequests>previous);
 await packageGeometry(p,390);
 assert.equal(orderWrites,0);
 await ctx.close();console.log("PASS cold catalog outage/retry: no fake prices and zero invoice calls");
}finally{await browser.close();await new Promise(r=>server.close(r))}
