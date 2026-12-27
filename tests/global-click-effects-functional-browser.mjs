import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {fileURLToPath,pathToFileURL} from "node:url";
import path from "node:path";
import {inlineReleaseTheme} from "../scripts/inline-release-theme.mjs";
const root=fileURLToPath(new URL("../public/",import.meta.url));
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:"playwright");
const MIME={".js":"text/javascript",".css":"text/css",".html":"text/html",".json":"application/json",".svg":"image/svg+xml",".webp":"image/webp",".woff2":"font/woff2",".wav":"audio/wav"};
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,"http://fixture.invalid"),p=url.pathname;
 if(p.startsWith("/api/")){
  let data={ok:true,items:[],results:[],data:[]};
  if(p==="/api/auth/config")data={ok:true,ready:true,registrationReady:true,socialProviders:{google:true,github:true,discord:true}};
  if(p==="/api/auth/me"||p==="/api/auth/guest/bootstrap")data={ok:true,user:{id:"ARY-QAFX123",role:"guest",age:24}};
  if(p==="/api/membership/catalog")data={ok:true,plans:[]};
  if(p==="/api/membership/me")data={ok:true,user:{id:"ARY-QAFX123"},membership:{tier:"free",status:"free"},orders:[]};
  if(p==="/api/membership/payment-config")data={ok:true,identityReady:true,checkoutEnabled:false};
  res.writeHead(200,{"content-type":"application/json"}).end(JSON.stringify(data));return;
 }
 const name=p==="/"||p.startsWith("/tools")?"index.html":p==="/effects-animation"?"effects-animation.html":p==="/panduan"?"panduan.html":p.slice(1);
 const file=path.resolve(root,name);if(!file.startsWith(root))throw Error("invalid fixture path");
 const b=await readFile(file);res.setHeader("content-type",MIME[path.extname(file)]||"application/octet-stream");
 res.end(name.endsWith(".html")?(url.searchParams.get("qaBuilt")==="1"?inlineReleaseTheme(b.toString(),root):b.toString()).replaceAll("__ARYANZZ_VERSION__","2.0.8900"):b);
}catch{res.statusCode=404;res.end("not found")}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
const PREF="aryanzz.button-effect.v1";
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block"});
async function onlyFixture(ctx){await ctx.route("**/*",r=>r.request().url().startsWith(origin)||r.request().url().startsWith("blob:")?r.continue():r.abort())}
await onlyFixture(context);
const select=async(p,id)=>{await p.bringToFront();const card=p.locator('[data-effect="'+id+'"]');await card.scrollIntoViewIfNeeded();await card.click({timeout:10000});try{await p.waitForFunction(id=>window.ARYANZZClickEffects.getSelection()?.id===id,id,{timeout:5000})}catch(error){console.error("Selection did not apply",id,"actual",await p.evaluate(()=>window.ARYANZZClickEffects.getSelection()),"pressed",await card.getAttribute("aria-pressed"));throw error}};
const activeEffect=async(p,id)=>p.waitForFunction(id=>window.ARYANZZClickEffects.getSelection()?.id===id,id);
const waitLayer=async(p,id)=>p.waitForFunction(id=>document.querySelector("#aryGlobalEffectLayer")?.dataset.effectId===String(id),id);
try{
 // Simulate the worst cold-network case: the deferred catalog stylesheet,
 // cover stylesheet and the normal final palette never arrive. The inline
 // shell must still render a usable warm catalog; then restore assets and
 // verify search/navigate without stale fallback or a reload loop.
 const coldCases=[
  {width:320,paths:["/workspace-tools.css","/tool-model-covers.css","/ary-neutral-surfaces.css"],built:false},
  {width:360,paths:["/workspace-tools.css"],built:true},
  {width:360,paths:["/tool-scene-motion.css"],built:true},
  {width:360,paths:["/tool-model-covers.css"],built:true},
  {width:360,paths:["/workspace-tools.css","/tool-scene-motion.css"],built:true},
  {width:390,paths:[],built:true}
 ];
 for(const {width,paths,built} of coldCases){
  const cold=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:"block"});
  try{
   let block=true;const failed=new Set();
   // A delayed Android intersection observer must never hide the heading or
   // cards indefinitely; leave the real reveal classes pending on this page.
   await cold.addInitScript(()=>{
    const Native=window.IntersectionObserver;
    if(Native)window.IntersectionObserver=class extends Native{
     constructor(cb,opts){super((entries,observer)=>{
      const ready=entries.filter(entry=>!entry.target.closest("#allTools"));
      if(ready.length)cb(ready,observer);
     },opts)}
    }
   });
   await cold.route("**/*",r=>{
    const u=new URL(r.request().url());
    if(!r.request().url().startsWith(origin)&&!r.request().url().startsWith("blob:"))return r.abort();
    if(block&&paths.includes(u.pathname)){failed.add(u.pathname);return r.abort("failed")}
    return r.continue();
   });
   const p=await cold.newPage();await p.goto(origin+(built?"/?qaBuilt=1":"/"));
   await p.locator('nav [data-nav="allTools"]').click({force:true});
   await p.locator("#allTools").waitFor({state:"visible"});
   await p.locator("#toolGrid #aryEffectMenu").waitFor({state:"visible"});
   await p.locator("#toolGrid>.tool.ary-guide-hub-card .ary-tool-cover[data-semantic-detail]").waitFor({state:"visible"});
   const visual=await p.evaluate(()=>{
    const q=s=>document.querySelector(s),box=s=>q(s).getBoundingClientRect(),css=s=>getComputedStyle(q(s));
    const grid=box("#toolGrid"),effect=box("#aryEffectMenu"),search=box(".ary-catalog-search"),head=box(".v674-tools-head"),title=box(".v674-tools-head h2"),card=box("#toolGrid>.tool"),cover=box(".ary-guide-hub-card .ary-tool-cover"),micro=box(".ary-guide-hub-card .ary-scene-micro");
    const others=[...document.querySelectorAll("#toolGrid>.tool")].slice(0,2).map(el=>({x:el.getBoundingClientRect().x,y:el.getBoundingClientRect().y,w:el.getBoundingClientRect().width}));
    const contained=micro.left>=cover.left-1&&micro.right<=cover.right+1&&micro.top>=cover.top-1&&micro.bottom<=cover.bottom+1;
    return {iconWidth:box(".ary-catalog-search>svg").width,iconHeight:box(".ary-catalog-search>svg").height,searchHeight:search.height,searchBackground:css(".ary-catalog-search").backgroundColor,panelBackground:css("#allTools").backgroundImage,iconColor:css(".ary-catalog-search>svg").color,activeColor:css('[data-tool-filter="all"]').backgroundColor,heading:css(".v674-tools-head h2").color,headingOpacity:css(".v674-tools-head").opacity,headingHeight:head.height,headingTop:head.top,searchTop:search.top,headingGap:search.top-title.bottom,cardBackground:css("#toolGrid>.tool").backgroundImage,coverBackground:css(".ary-guide-hub-card .ary-tool-cover").backgroundImage,oldArt:css(".ary-guide-hub-card .ary-tool-cover>svg:not(.ary-scene-micro)").display,contained,tracks:css("#toolGrid").gridTemplateColumns.split(/\s+/).length,gridWidth:grid.width,effectWidth:effect.width,searchWidth:search.width,firstCardWidth:card.width,others,scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth};
   });
   assert.ok(paths.every(path=>failed.has(path)),JSON.stringify([...failed]));
   assert.ok(visual.iconWidth===22&&visual.iconHeight===22&&visual.searchHeight<65,JSON.stringify(visual));
   assert.equal(visual.searchBackground,"rgb(61, 57, 65)");
   assert.match(visual.panelBackground,/rgba?\((82, 65, 77|69, 64, 72)/,"Default catalog preserves warm Glass panel in every cold-network variant");
   assert.equal(visual.iconColor,"rgb(233, 190, 160)");
   assert.equal(visual.activeColor,"rgb(233, 190, 160)");
   assert.equal(visual.heading,"rgb(247, 212, 189)");
   assert.equal(visual.headingOpacity,"1");
   assert.ok(visual.headingTop>=-1&&visual.headingHeight<100&&visual.headingGap<65&&visual.searchTop<160,JSON.stringify(visual));
   assert.ok(visual.cardBackground.includes("rgb(73, 65, 74)")&&visual.scrollWidth<=visual.viewport+1,JSON.stringify(visual));
   assert.ok(visual.tracks===2&&visual.effectWidth>=visual.gridWidth-2&&visual.gridWidth>=visual.searchWidth-2,JSON.stringify(visual));
   assert.ok(Math.abs(visual.others[0].y-visual.others[1].y)<2&&visual.others[1].x>visual.others[0].x&&visual.firstCardWidth>=visual.gridWidth*.45,JSON.stringify(visual));
   assert.ok(visual.contained&&visual.oldArt==="none"&&visual.coverBackground.includes("rgb(143, 119, 92)"),JSON.stringify(visual));
   await p.locator("#toolSearch").fill("efek");await p.locator("#toolGrid #aryEffectMenu").waitFor({state:"visible"});
   await p.locator('[data-tool-filter="creative"]').click();assert.equal(await p.locator("#toolEmpty").isVisible(),false);
   block=false;await p.reload();if(!await p.locator("#allTools").isVisible())await p.locator('nav [data-nav="allTools"]').click({force:true});
   await p.locator("#toolGrid #aryEffectMenu").waitFor({state:"visible"});
   await p.locator("#toolSearch").fill("animasi tombol");await p.locator("#toolGrid #aryEffectMenu").waitFor({state:"visible"});
   await p.locator("#toolGrid #aryEffectMenu").click();await p.locator("#aryEffectFloatPanel").waitFor({state:"visible"});await p.goto(origin+"/effects-animation");
   await p.locator("#effectsGrid .effect-card").first().waitFor();
   assert.equal(await p.locator("#effectsGrid .effect-card").count(),100);
   console.log("PASS catalog layout and recovery",width,built?"built":"source",JSON.stringify(paths),JSON.stringify(visual));
  }finally{await cold.close()}
 }
 // An explicit Color Studio preference must survive the critical stylesheet,
 // not silently revert to the default transparent catalog under weak network.
 const custom=await browser.newContext({viewport:{width:360,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block"});
 try{
  await custom.addInitScript(()=>localStorage.setItem("aryanzz.theme-studio.glass.v2",JSON.stringify({accent:"#edb7bd",background:"#46323a",surface:"#624650",explicit:true})));
  await custom.route("**/*",r=>{const u=new URL(r.request().url());if(!r.request().url().startsWith(origin)&&!r.request().url().startsWith("blob:"))return r.abort();if(u.pathname==="/workspace-tools.css")return r.abort("failed");return r.continue()});
  const p=await custom.newPage();await p.goto(origin+"/?qaBuilt=1");
  await p.locator('nav [data-nav="allTools"]').click({force:true});
  await p.locator("#toolGrid #aryEffectMenu").waitFor({state:"visible"});
  assert.equal(await p.locator("html").getAttribute("data-ary-glass-palette"),"custom");
  const colors=await p.evaluate(()=>({panel:getComputedStyle(document.querySelector("#allTools")).backgroundImage,card:getComputedStyle(document.querySelector("#toolGrid>.tool")).backgroundImage,active:getComputedStyle(document.querySelector('[data-tool-filter="all"]')).backgroundColor}));
  assert.match(colors.panel,/linear-gradient/);assert.match(colors.card,/linear-gradient/);assert.notEqual(colors.active,"rgb(233, 190, 160)");assert.ok(!colors.card.includes("rgb(73, 65, 74)"),JSON.stringify(colors));
  console.log("PASS explicit custom Glass palette survives failed catalog CSS",JSON.stringify(colors));
 }finally{await custom.close()}
 // Dragging/closing is not a simulated effect: use native touch or mouse,
 // real keyboard movement, actual selected effect and ordinary navigation.
 for(const [width,height,mobile] of [[320,780,true],[393,844,true],[1280,850,false]]){
  const floating=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,serviceWorkers:"block"});
  try{
   await onlyFixture(floating);const p=await floating.newPage();await p.goto(origin);
   assert.equal(await p.locator("#aryEffectFloat").count(),0,"no unsolicited Home launcher");
   await p.locator('nav [data-nav="allTools"]').click({force:true});
   await p.locator("#toolGrid #aryEffectMenu").click();
   const host=p.locator("#aryEffectFloat"),panel=p.locator("#aryEffectFloatPanel"),handle=p.locator("#aryEffectFloatHandle"),launcher=p.locator("#aryEffectFloatLauncher"),pick=p.locator("#aryEffectFloatCollection");
   await panel.waitFor({state:"visible"});assert.equal(await host.count(),1);
   assert.equal(await pick.locator("option").count(),101);
   assert.equal(await p.locator("#aryEffectFloatWiggle").getAttribute("aria-pressed"),"false");
   const safe=()=>p.evaluate(()=>{const r=document.querySelector("#aryEffectFloat").getBoundingClientRect(),n=document.querySelector("nav.nav").getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,nav:n.top,navRight:n.right,navLeft:n.left,navBottom:n.bottom,width:innerWidth,height:innerHeight}});
   const noNavOverlap=r=>r.bottom<=r.nav||r.y>=r.navBottom||r.x>=r.navRight||r.right<=r.navLeft;
   const initial=await safe();assert.ok(initial.x>=0&&initial.y>=0&&initial.right<=width+1&&initial.bottom<=height+1&&noNavOverlap(initial),JSON.stringify(initial));
   const h=await handle.boundingBox(),sx=h.x+h.width/2,sy=h.y+h.height/2;
   if(mobile){const cdp=await floating.newCDPSession(p);await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:sx,y:sy}]});await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:sx-42,y:sy-104}]});await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});await cdp.detach()}
   else{await p.mouse.move(sx,sy);await p.mouse.down();await p.mouse.move(sx-72,sy-104,{steps:8});await p.mouse.up()}
   const dragged=await safe();assert.ok(dragged.y<initial.y-30&&noNavOverlap(dragged),JSON.stringify({initial,dragged}));
   await handle.focus();await handle.press("ArrowUp");assert.ok((await safe()).y<=dragged.y-8);
   await p.locator("#aryEffectFloatWiggle").click();assert.equal(await p.evaluate(()=>window.ARYANZZClickEffects.getSelection()?.id),98);
   await p.locator("#aryEffectFloatHide").click();await launcher.waitFor({state:"visible"});assert.equal(await panel.isVisible(),false);
   // The user can use the site, and reopen from the Home route without Alat.
   await p.locator('nav [data-nav="home"]').click({force:true});await p.waitForFunction(()=>document.querySelector("#aryGlobalEffectLayer")?.dataset.effectId==="98");
   await launcher.click();await panel.waitFor({state:"visible"});
   await handle.focus();await handle.press("Escape");await launcher.waitFor({state:"visible"});
   await p.reload();await launcher.waitFor({state:"visible"});await launcher.click();await panel.waitFor({state:"visible"});assert.equal(await pick.inputValue(),"98");
   await pick.selectOption("21");assert.equal(await p.evaluate(()=>window.ARYANZZClickEffects.getSelection()?.id),21);
   await p.locator("#aryEffectFloatRemove").click();assert.equal(await host.isVisible(),false);assert.equal(await p.evaluate(()=>window.ARYANZZClickEffects.getSelection()?.id),21);
   await p.reload();assert.equal(await host.count(),0,"removed launcher stays removed");assert.equal(await p.evaluate(()=>window.ARYANZZClickEffects.getSelection()?.id),21);
   console.log("PASS opted-in floating collection",width,JSON.stringify({initial,dragged}));
  }finally{await floating.close()}
 }
 const studio=await context.newPage();await studio.goto(origin+"/effects-animation");
 await studio.locator("#effectsGrid .effect-card").first().waitFor();
 assert.equal(await studio.locator("#effectsGrid .effect-card").count(),100);
 assert.equal(await studio.evaluate(()=>window.ARYANZZClickEffects.catalogSize),100);
 assert.equal(await studio.locator("#clearGlobalEffect").isDisabled(),true);
 const main=await context.newPage();await main.goto(origin);
 await main.waitForFunction(()=>window.ARYANZZClickEffects&&window.ARYANZZWorkspaceNavigation);
 assert.equal(await main.locator("#aryEffectHome").count(),0,"Beranda CTA removed");
 await main.bringToFront();await main.locator('nav [data-nav="allTools"]').click({force:true});
 await main.locator("#aryEffectMenu").waitFor({state:"visible"});
 assert.equal(await main.locator("#aryEffectMenu").getAttribute("href"),"/effects-animation","Alat entry preserved");
 // This entry used to sit outside the searchable catalog and was therefore
 // omitted from the Kreatif count and could coexist with a false empty state.
 for(const width of [320,360,390,768]){
  await main.setViewportSize({width,height:844});
  const tile=main.locator("#toolGrid #aryEffectMenu"),search=main.locator("#toolSearch");
  assert.equal(await tile.count(),1,"exactly one catalog entry");
  await main.locator('[data-tool-filter="all"]').click();
  await search.fill("");
  await tile.waitFor({state:"visible"});
  assert.equal(await tile.evaluate(el=>el.parentElement.firstElementChild===el),true,"prominent first tile");
  const size=await tile.evaluate(el=>{const r=el.getBoundingClientRect(),g=el.parentElement.getBoundingClientRect();return {w:r.width,l:r.left,right:r.right,gridW:g.width,gridL:g.left,gridR:g.right}});
  assert.ok(size.w>0&&size.l>=size.gridL-1&&size.right<=size.gridR+1&&size.w>=size.gridW-2,JSON.stringify(size));
  await search.fill("efek");await tile.waitFor({state:"visible"});
  await main.locator('[data-tool-filter="creative"]').click();
  await tile.waitFor({state:"visible"});
  assert.equal(await main.locator("#toolEmpty").isVisible(),false);
  await search.fill("animasi tombol");await tile.waitFor({state:"visible"});
  await search.fill("effect animation");await tile.waitFor({state:"visible"});
  await search.fill("tidakadaefekxyz");await tile.waitFor({state:"hidden"});
  await main.locator("#toolEmpty").waitFor({state:"visible"});
  await search.fill("");await main.locator('[data-tool-filter="file"]').click();await tile.waitFor({state:"hidden"});
  await main.locator('[data-tool-filter="creative"]').click();await tile.waitFor({state:"visible"});
 }
 await main.setViewportSize({width:390,height:844});
 await main.locator('[data-tool-filter="all"]').click();
 const catalog=await context.newPage();await catalog.goto(origin+"/tools");
 await catalog.locator("#toolGrid #aryEffectMenu").waitFor({state:"visible"});
 await catalog.reload();await catalog.locator("#toolGrid #aryEffectMenu").waitFor({state:"visible"});
 await catalog.locator("#toolGrid #aryEffectMenu").click();
 await catalog.locator("#aryEffectFloatPanel").waitFor({state:"visible"});
 await catalog.locator("#aryEffectFloatRemove").click();
 await catalog.goto(origin+"/effects-animation");
 await catalog.locator("#effectsGrid .effect-card").first().waitFor();
 assert.equal(await catalog.locator("#effectsGrid .effect-card").count(),100);
 await catalog.close();
 console.log("PASS Efek & Animasi catalog discovery at 320/360/390/768: prominent single tile, keyword/category/empty state, reload and native link");
 await main.locator('nav [data-nav="home"]').click({force:true});
 await main.locator("#home").waitFor({state:"visible"});
 assert.equal(await main.locator("#aryGlobalEffectLayer").count(),0,"no animation before selection");
 // All 100 selections are made by actual UI clicks. Every selected effect is
 // subsequently activated by a trusted actual Beranda navigation button click.
 const nav=main.locator('nav [data-nav="home"]');
 const label=await nav.innerText();
 for(let id=1;id<=100;id++){
  await select(studio,id);
  await main.bringToFront();await activeEffect(main,id);await nav.click({force:true});
  await waitLayer(main,id);
  const result=await main.evaluate(()=>{const l=document.querySelector("#aryGlobalEffectLayer");return {id:Number(l.dataset.effectId),shape:l.dataset.effectShape,path:l.dataset.effectPath,particles:l.querySelectorAll(".fxparticle").length,passive:getComputedStyle(l).pointerEvents,animations:document.querySelector('nav [data-nav="home"]').getAnimations().map(a=>a.effect.getTiming().duration)}});
  assert.equal(result.id,id);assert.equal(result.passive,"none");assert.ok(result.path);
  if(id<=90){assert.ok(result.particles>0&&result.particles<=90&&result.shape!=="ui",JSON.stringify(result))}
  else{assert.equal(result.shape,"ui");assert.equal(result.particles,0);assert.ok(result.animations.includes(650),JSON.stringify(result))}
  assert.equal(await nav.innerText(),label,"actual button label untouched");if(id%20===0)console.log("Verified selected effects",id,"/ 100");
 }
 console.log("PASS 100 actual selected effects activate main Beranda button; 90 real particle variants / 10 real button WAAPI motions");
 // Preference survives refresh and a distinct independently served same-origin landing page.
 await studio.bringToFront();await studio.locator("#intensity").press("End");
 await studio.reload();await studio.waitForFunction(()=>window.ARYANZZClickEffects?.getSelection()?.id===100);
 assert.equal(await studio.locator("#intensity").inputValue(),"3");assert.match(await studio.locator("#globalEffectStatus").innerText(),/Morph Pill/);
 const guide=await context.newPage();await guide.goto(origin+"/panduan");
 await guide.waitForFunction(()=>window.ARYANZZClickEffects?.getSelection()?.id===100);
 assert.equal(await guide.evaluate(()=>window.ARYANZZClickEffects.getSelection().intensity),3);
 await guide.close();
 await main.bringToFront();await main.reload();await activeEffect(main,100);
 // Test-only native/custom controls verify that the renderer does not touch
 // actual business actions. No backend calls are made by this fixture.
 await main.evaluate(()=>{const host=document.createElement("div");host.id="effectsQaControls";host.style.cssText="position:fixed;top:8px;left:8px;z-index:10000000;background:#454048;padding:6px;display:grid;gap:4px";host.innerHTML='<button id="effectsQaNative">Normal button</button><button id="effectsQaDisabled" disabled>Disabled</button><div id="effectsQaAriaDisabled" role="button" aria-disabled="true" tabindex="0">ARIA disabled</div><div id="effectsQaCustom" role="button" tabindex="0">ARIA keyboard</div><p id="effectsQaOutside">Outside</p><form id="effectsQaForm"><button id="effectsQaSubmit" type="submit">Submit</button></form>';document.body.append(host);window.effectsQa={native:0,custom:0,submit:0};host.querySelector("#effectsQaNative").addEventListener("click",()=>effectsQa.native++);host.querySelector("#effectsQaCustom").addEventListener("keydown",e=>{if(e.key==="Enter")effectsQa.custom++});host.querySelector("#effectsQaForm").addEventListener("submit",e=>{e.preventDefault();effectsQa.submit++})});
 const noLayer=()=>main.waitForFunction(()=>!document.querySelector("#aryGlobalEffectLayer"));
 await noLayer();await main.locator("#effectsQaOutside").click({force:true});assert.equal(await main.locator("#aryGlobalEffectLayer").count(),0);
 await main.locator("#effectsQaDisabled").click({force:true});assert.equal(await main.locator("#aryGlobalEffectLayer").count(),0);
 await main.locator("#effectsQaAriaDisabled").click({force:true});assert.equal(await main.locator("#aryGlobalEffectLayer").count(),0);
 await main.evaluate(()=>document.querySelector("#effectsQaNative").click());assert.equal(await main.locator("#aryGlobalEffectLayer").count(),0);assert.equal(await main.evaluate(()=>effectsQa.native),1);
 await main.locator("#effectsQaNative").press("Enter");await waitLayer(main,100);assert.equal(await main.evaluate(()=>effectsQa.native),2);await noLayer();
 await main.locator("#effectsQaNative").press("Space");await waitLayer(main,100);assert.equal(await main.evaluate(()=>effectsQa.native),3);await noLayer();
 await main.locator("#effectsQaCustom").press("Enter");await waitLayer(main,100);assert.equal(await main.evaluate(()=>effectsQa.custom),1);await noLayer();
 await main.locator("#effectsQaSubmit").click({force:true});await waitLayer(main,100);assert.equal(await main.evaluate(()=>effectsQa.submit),1);await noLayer();
 assert.equal(await main.locator("#effectsQaNative").innerText(),"Normal button");
 // Site preference and OS reduction disable rendering, without changing
 // selected IDs or trigger semantics. Explicit clear turns off future effects.
 await studio.bringToFront();await studio.locator("#motionToggle").click({force:true});await main.bringToFront();
 await main.waitForFunction(()=>document.body.dataset.motion==="off");
 await main.locator("#effectsQaNative").click({force:true});assert.equal(await main.locator("#aryGlobalEffectLayer").count(),0);
 await studio.bringToFront();await studio.locator("#motionToggle").click({force:true});await main.bringToFront();await main.waitForFunction(()=>document.body.dataset.motion==="on");
 await main.locator("#effectsQaNative").click({force:true});await waitLayer(main,100);await noLayer();
 await studio.bringToFront();await studio.locator("#clearGlobalEffect").click({force:true});
 await main.bringToFront();await main.waitForFunction(()=>window.ARYANZZClickEffects.getSelection()===null);await main.locator("#effectsQaNative").click({force:true});assert.equal(await main.locator("#aryGlobalEffectLayer").count(),0);
 const reduced=await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce",serviceWorkers:"block"});await onlyFixture(reduced);
 await reduced.addInitScript(key=>localStorage.setItem(key,JSON.stringify({id:1,intensity:3})),PREF);
 const r=await reduced.newPage();await r.goto(origin);await r.waitForFunction(()=>window.ARYANZZClickEffects?.getSelection()?.id===1);
 await r.locator('nav [data-nav="home"]').click({force:true});assert.equal(await r.locator("#aryGlobalEffectLayer").count(),0);
 await reduced.close();
 console.log("PASS preference persistence across reload and standalone guide; disabled/outside/programmatic clicks ignored; keyboard+form action preserved; finite cleanup, site+OS reduce and clear work");
}finally{await context.close();await browser.close();await new Promise(r=>server.close(r))}
