import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../public/',import.meta.url)),mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.wav':'audio/wav','.webp':'image/webp','.svg':'image/svg+xml'};
execFileSync(process.execPath,['scripts/build-standalone-tools.mjs'],{stdio:'inherit'});
const standaloneOrigin='https://aryanzz-tools.aryanz.workers.dev',standaloneRoot=fileURLToPath(new URL('../dist-aryanzz-tools/',import.meta.url));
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
  if(pathname==='/api/social/search'){await new Promise(r=>setTimeout(r,350));data={ok:true,results:[{url:'https://www.tiktok.com/@licensefixture/video/1234567890123456789',title:'Authorized video fixture',platform:'tiktok',mediaMode:'video',searchOnly:true}]};}
  if(pathname==='/api/playlist/search'){await new Promise(r=>setTimeout(r,350));if(req.url.includes('Fixture%20failure')){res.writeHead(503,{'content-type':'application/json'});res.end(JSON.stringify({ok:false,error:'Fixture unavailable'}));return;}data={ok:true,items:[{url:'https://www.youtube.com/playlist?list=PLFixtureTest0123456',title:'Authorized playlist fixture'}]};}
  if(pathname==='/api/playlist/resolve'){await new Promise(r=>setTimeout(r,350));data={ok:true,platform:'youtube',url:'https://www.youtube.com/playlist?list=PLFixtureTest0123456',title:'Authorized playlist fixture',page:1,hasMore:false,items:[{url:'https://www.youtube.com/watch?v=ABCDEFGHI01',id:'ABCDEFGHI01',title:'Authorized media fixture',platform:'youtube'}]};}

  res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data));return;
 }
 const cleanGuide=['/panduan','/download-video','/download-mp3','/download-gambar'].includes(pathname);const name=pathname==='/'||pathname.startsWith('/tools')?'index.html':pathname.slice(1)+(cleanGuide?'.html':''),file=path.resolve(root,name);
 if(!file.startsWith(root))throw Error();let body=await readFile(file);if(name==='index.html'&&rename)body=Buffer.from(body.toString().replace('<b>File Hash Checker</b>','<b>Audit SHA Renamed</b>'));
 res.setHeader('content-type',mime[path.extname(file)]||'application/octet-stream');res.end(body);
}catch{res.statusCode=404;res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
let browser;const contexts=[];
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage'],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 const make=async({seed=true,forged=false,desktop=false,viewport=null}={})=>{
  const ctx=await browser.newContext({viewport:viewport||(desktop?{width:1440,height:900}:{width:390,height:844}),isMobile:!desktop,hasTouch:!desktop,acceptDownloads:true});contexts.push(ctx);
  await ctx.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin===standaloneOrigin){let file=path.resolve(standaloneRoot,u.pathname==='/'?'index.html':u.pathname.slice(1));if(!existsSync(file)&&existsSync(file+'.html'))file+='.html';if(file.startsWith(standaloneRoot)&&existsSync(file))return r.fulfill({status:200,contentType:mime[path.extname(file)]||'application/octet-stream',body:readFileSync(file)});return r.fulfill({status:404,body:'not found'})}return r.request().url().startsWith(base)||r.request().url().startsWith('blob:')?r.continue():r.abort()});
  if(seed)await ctx.addInitScript(({base,forged})=>{if(window.top!==window||location.origin!==base||sessionStorage.getItem('fixture-seeded'))return;sessionStorage.setItem('fixture-seeded','1');localStorage.setItem('aryanzz.public.guest.id.v1',forged?'ARY-ZFTLQPEX92':'ARY-FIXTURE123');localStorage.setItem('aryanzz.profile.info.v25',JSON.stringify({name:'QA VISITOR TEST',bio:'Visitor fixture only'}));localStorage.setItem('aryanzz.history.v2',JSON.stringify([{url:'https://example.com/old.mp4',name:'Old record',mode:'video',at:1}]));localStorage.setItem('aryanzz.owner.links.v28',JSON.stringify({github:'https://example.com/spoof'}));},{base,forged});
  await ctx.addInitScript(()=>{if(window.top!==window)return;const real=HTMLMediaElement.prototype.play;window.clickSounds=[];HTMLMediaElement.prototype.play=function(){const isClick=this.currentSrc.includes("tool-click.wav")||this.src.includes("tool-click.wav");const promise=real.apply(this,arguments);if(isClick)promise.then(()=>window.clickSounds.push({played:true,volume:this.volume,duration:this.duration}),()=>window.clickSounds.push({played:false}));return promise;};});
  const page=await ctx.newPage();const cdp=await ctx.newCDPSession(page);await cdp.send('Network.setBypassServiceWorker',{bypass:true});return page;
 };
 const waitReady=async p=>{await p.waitForFunction(()=>window.ARYANZZWorkspaceNavigation);await p.evaluate(async()=>{await window.aryanzzAuthReady;await window.aryanzzGuestReady;});};
 const go=async(p,slug)=>{await p.goto(base+'/tools/'+slug,{waitUntil:'domcontentloaded'});await waitReady(p);};
 const active=async(p,id)=>{await p.locator('#'+id+'.active').waitFor({state:'visible'});assert.ok(await p.evaluate(id=>[...document.querySelectorAll('#toolsArea>.panel.active')].every(e=>e.id===id),id));assert.ok(await p.locator('#home').evaluate(e=>e.hidden));assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+4));};

 role='guest';
 // Live entry-path regression for the three reported surfaces plus nested dialogs
 // and individually served canonical information pages.
 for(const width of [360,393]){
   const q=await make({viewport:{width,height:852}});
   const ready=async()=>{await q.goto(base,{waitUntil:'domcontentloaded'});await waitReady(q);};
   const paint=(selector,prop)=>q.locator(selector).first().evaluate((el,prop)=>getComputedStyle(el)[prop],prop);
   await ready();await q.locator('#home [data-panel="about"]').click();await active(q,'about');
   assert.match(await paint('#about .ary-editorial-hero','backgroundImage'),/rgb\(85, 70, 80\)/);
   assert.match(await paint('#about .ary-editorial-section','backgroundImage'),/rgb\(85, 70, 80\)/);
   assert.equal(await paint('#about .ary-editorial-number','backgroundColor'),'rgb(109, 80, 92)');
   assert.equal(await paint('#about .ary-editorial-hero p','color'),'rgb(241, 228, 218)');
   await ready();await q.locator('#home [data-panel="help"]').click();await active(q,'help');
   assert.match(await paint('#help .ary-editorial-hero','backgroundImage'),/rgb\(85, 70, 80\)/);
   await q.locator('#help details summary').nth(1).click();
   assert.equal(await q.locator('#help details').nth(1).getAttribute('open'),'');
   assert.equal(await paint('#help details','backgroundColor'),'rgb(76, 65, 75)');
   await ready();await q.locator('nav.nav [data-nav="allTools"]').click();await q.locator('[data-guide-open="all"]').first().click();
   await q.locator('#aryGuideOverlay').waitFor();
   assert.match(await paint('.ary-guide-dialog','backgroundImage'),/rgb\(81, 67, 76\)/);
   assert.equal(await paint('.ary-guide-header','backgroundColor'),'rgb(69, 59, 68)');
   assert.equal(await paint('.ary-guide-progress-track','backgroundColor'),'rgb(53, 45, 53)');
   assert.match(await paint('#aryGuideProgressBar','backgroundImage'),/rgb\(188, 132, 149\)/);
   assert.equal(await paint('#aryGuideSearch','backgroundColor'),'rgb(85, 70, 80)');
   await q.locator('#aryGuideSearch').focus();assert.equal(await paint('#aryGuideSearch','outlineColor'),'rgb(233, 190, 160)');
   await q.locator('#aryGuideFilters button[data-guide-filter="utility"]').click();
   await q.locator('.ary-guide-item').first().click();
   assert.equal(await paint('#aryGuideFilters button.active','backgroundColor'),'rgb(233, 190, 160)');
   assert.equal(await paint('.ary-guide-item[aria-selected="true"]','backgroundColor'),'rgb(233, 190, 160)');
   assert.equal(await paint('.ary-guide-steps li','backgroundColor'),'rgb(85, 70, 80)');
   assert.equal(await paint('.ary-guide-footer','backgroundColor'),'rgb(69, 59, 68)');
   const oldProgress=await q.locator('#aryGuideProgressPercent').textContent();
   await q.locator('.ary-guide-mark').click();
   assert.notEqual(await q.locator('#aryGuideProgressPercent').textContent(),oldProgress);
   await q.locator('#aryGuideClose').click();assert.equal(await q.locator('#aryGuideOverlay').isVisible(),false);
   await ready();assert.equal(await q.locator('#home #aryNotifBell').count(),0);await q.evaluate(()=>window.aryanzzShowPanel('privacy'));await q.locator('#aryPrivacyOpenNotifications').click();await q.locator('#aryNotifications').waitFor();
   assert.equal(await paint('#aryNotifications','backgroundColor'),'rgb(56, 52, 59)');
   await q.locator('#aryNotifCheckUpdate').focus();assert.ok(['rgb(233, 190, 160)','rgb(255, 226, 197)'].includes(await paint('#aryNotifCheckUpdate','outlineColor')),'Warm accessible focus outline');
   await q.locator('#aryNotifClose').click();
   // Actual Home card clicks navigate to extensionless public guide documents.
   for(const slug of ['download-video','download-mp3','download-gambar']){
     await ready();
     const card=q.locator('#home .ary-seo-guide-card[href="/'+slug+'"]');
     assert.equal(await card.locator('b').evaluate(e=>getComputedStyle(e).color),'rgb(250, 244, 237)');
     assert.equal(await card.locator('small').evaluate(e=>getComputedStyle(e).color),'rgb(240, 226, 216)');
     await card.focus();
     assert.equal(await card.evaluate(e=>getComputedStyle(e).outlineColor),'rgb(233, 190, 160)');
     await Promise.all([q.waitForNavigation({waitUntil:'domcontentloaded'}),card.click()]);
     assert.equal(new URL(q.url()).pathname,'/'+slug);
     for(const region of ['.top','.hero','.content-section','.faq'])
       assert.match(await paint(region,'backgroundImage'),/rgb\(85, 70, 80\)/,slug+' '+region);
     assert.equal(await paint('.note','backgroundColor'),'rgb(73, 61, 54)',slug+' note');
     assert.equal(await paint('details:nth-of-type(2)','borderTopColor'),'rgb(161, 138, 148)',slug+' divider');
     assert.equal(await paint('summary','color'),'rgb(250, 244, 237)');
     assert.equal(await paint('footer','color'),'rgb(250, 244, 237)');
     await q.keyboard.press('Tab');await q.locator('.home-link').focus();assert.equal(await paint('.home-link','outlineColor'),'rgb(233, 190, 160)');
     await q.locator('summary').first().click();assert.equal(await q.locator('details').first().getAttribute('open'),'');
     assert.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+4),slug);
   }
   for(const path of ['youtube-app.html','panduan.html','download-video.html','download-mp3.html','download-gambar.html','aryanzz-music-privacy.html','aryanzz-tube-privacy.html','mp4-ke-mp3.html']){
     await q.goto(base+'/'+path,{waitUntil:'domcontentloaded'});
     assert.ok(await q.locator("h1").first().isVisible(),path);
     assert.equal(await paint(path==='mp4-ke-mp3.html'?'html':'body','backgroundColor'),'rgb(56, 52, 59)',path);
     if(path==='youtube-app.html'){assert.match(await q.locator('main').innerText(),/tahap perbaikan/);assert.match(await paint('main','backgroundImage'),/rgb\(85, 70, 80\)/);}
     assert.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+4),path);
   }
   await q.goto(base+'/tools/100-tools-lab',{waitUntil:'domcontentloaded'});await waitReady(q);await active(q,'toolbox100');
   await q.locator('#t100Groups button').nth(1).click();
   assert.equal(await paint('#t100Groups button.active','backgroundColor'),'rgb(233, 190, 160)');
   assert.equal(await paint('#t100Groups button:not(.active)','backgroundColor'),'rgb(76, 65, 75)');
   await q.context().close();
   console.log('PASS '+width+' actual About/Help, Guide search/filter/progress/focus, notification and 8 canonical standalone pages including Music maintenance');
 }
 // Motion is a real route effect, not one generic animation or a scroll loop.
 const motionPage=await make({viewport:{width:390,height:844}});
 for(const [slug,sel,name] of [['','#v89Welcome','aryGlassDimensional'],['all-tools','#allTools','aryGlassSweep'],['my-profile','#profile','aryGlassProfile'],['owner-profile','#owner','aryGlassOwner'],['library','#history','aryGlassLibrary'],['membership-aryanzz','#membership','aryGlassPlan']]){
   await motionPage.goto(base+(slug?'/tools/'+slug:'/'),{waitUntil:'domcontentloaded'});await waitReady(motionPage);
   if(slug==='all-tools')await motionPage.evaluate(()=>window.aryanzzShowPanel('allTools'));
   const animation=await motionPage.locator(sel).evaluate(el=>getComputedStyle(el).animationName);
   assert.ok(animation.includes(name),slug+' must use '+name);
   if(!slug){
      await motionPage.locator("#aryanzzNetworkMode").waitFor();
      const css=(selector,prop)=>motionPage.locator(selector).first().evaluate((el,prop)=>getComputedStyle(el)[prop],prop);
      assert.equal(await css("#linkModePanel .label","color"),"rgb(245, 229, 218)");
      assert.match(await css("#linkMediaKinds","backgroundImage"),/rgb\(81, 67, 76\)/);
      assert.equal(await css("#linkMediaKinds .ary-link-kinds-mark","backgroundColor"),"rgb(100, 80, 90)");
      assert.match(await css("#aryanzzNetworkMode","backgroundImage"),/rgb\(81, 67, 76\)/);
      assert.equal(await css("#aryanzzNetworkMode [data-network-mode=online]","backgroundColor"),"rgb(233, 190, 160)");
      await motionPage.locator("#aryanzzNetworkMode [data-network-mode=offline]").click();
      await motionPage.waitForFunction(()=>document.querySelector("#aryanzzNetworkMode").dataset.mode==="offline");
      assert.equal(await css("#aryanzzNetworkMode [data-network-mode=offline]","backgroundColor"),"rgb(233, 190, 160)");
      await motionPage.locator("#aryanzzNetworkMode [data-network-mode=online]").click();
      await motionPage.waitForFunction(()=>document.querySelector("#aryanzzNetworkMode").dataset.mode==="online");
      assert.equal(await css("#platformPicker [data-platform=all]","borderTopColor"),"rgb(255, 225, 190)");
      assert.match(await css("#platformPicker [data-platform=all] .v736-logo","backgroundImage"),/rgb\(176, 108, 128\)/);
      const ytLogo=await css("#platformPicker [data-platform=youtube] .v736-logo","color");
      assert.notEqual(ytLogo,"rgb(255, 248, 238)","Official platform logo retains its original palette");
      assert.match(await css("#home .shortcut-icon","backgroundImage"),/rgb\(166, 104, 128\)/);
      for(const sel of ["#homeBrandHeader .v674-logo img","#aryHeroReplay img"]){
       assert.match(await motionPage.locator(sel).getAttribute("src"),/brand-mark\.svg\?v=__ARYANZZ_VERSION__/);
       await motionPage.waitForFunction(selector=>document.querySelector(selector)?.naturalWidth>0,sel);
       const style=await motionPage.locator(sel).evaluate(el=>{const s=getComputedStyle(el.parentElement);return {background:s.backgroundColor,image:s.backgroundImage,border:s.borderTopWidth,shadow:s.boxShadow};});
       assert.deepEqual(style,{background:"rgba(0, 0, 0, 0)",image:"none",border:"0px",shadow:"none"},"Brand mark must sit directly on the Glass panel");
      }
      if(process.env.ARYANZZ_SCREENSHOTS)await motionPage.screenshot({path:process.env.ARYANZZ_SCREENSHOTS+"/home-glass-polish.png",fullPage:true});
      assert.match(await css("#linkModePanel","backgroundImage"),/rgb\(81, 67, 76\)/);
      await motionPage.locator("#downloadTitleMode").click();
      await motionPage.locator("#titleModePanel").waitFor();
      assert.match(await css("#titleModePanel","backgroundImage"),/rgb\(81, 67, 76\)/);
      await motionPage.waitForFunction(()=>document.querySelector("#downloadTitleMode").getAttribute("aria-selected")==="true"&&getComputedStyle(document.querySelector("#downloadTitleMode")).backgroundColor==="rgb(233, 190, 160)");
      await motionPage.locator('#platformPicker [data-platform="tiktok"]').click();
      await motionPage.locator("#titleSearch").fill("Authorized video fixture");
      await motionPage.locator("#titleSearchBtn").click();
      await motionPage.locator("#titleSearchResults .v674-search-loading").waitFor();
      assert.match(await css("#titleSearchResults .v674-search-loading","backgroundImage"),/rgb\(88, 72, 82\)/);
      await motionPage.locator("#titleSearchResults .v674-search-result").first().waitFor();
      assert.match(await css("#titleSearchResults .v674-search-result","backgroundImage"),/rgb\(88, 72, 82\)/);
      await motionPage.locator("#downloadPlaylistMode").click();
      await motionPage.locator("#playlistModePanel").waitFor();
      assert.match(await css("#playlistModePanel","backgroundImage"),/rgb\(81, 67, 76\)/);
      await motionPage.waitForFunction(()=>document.querySelector("#downloadPlaylistMode").getAttribute("aria-selected")==="true"&&getComputedStyle(document.querySelector("#downloadPlaylistMode")).backgroundColor==="rgb(233, 190, 160)");
      assert.equal(await css("#playlistModePanel label","color"),"rgb(245, 229, 218)");
      await motionPage.locator("#playlistQuery").fill("Authorized playlist fixture");
      await motionPage.locator("#playlistSearchForm button").click();
      await motionPage.locator("#playlistModePanel[data-pending=true]").waitFor();
      await motionPage.locator(".ary-playlist-result").first().waitFor();
      assert.match(await css(".ary-playlist-result","backgroundImage"),/rgb\(88, 72, 82\)/);
      await motionPage.locator(".ary-playlist-result button").first().click();
      await motionPage.locator(".ary-playlist-item").first().waitFor();
      assert.match(await css(".ary-playlist-item","backgroundImage"),/rgb\(88, 72, 82\)/);
      await motionPage.locator("#playlistQuery").fill("Fixture failure");
      await motionPage.locator("#playlistSearchForm button").click();
      await motionPage.locator("#playlistStatus.warning").waitFor();
      assert.equal(await css("#playlistStatus.warning","backgroundColor"),"rgb(81, 59, 40)");

      await motionPage.locator("#downloadLinkMode").click();
      await motionPage.locator("#linkModePanel").waitFor();
      console.log("PASS all three Home workflows: real fixture title and playlist search, loading, results, selected tabs, link mode, media detector, online/offline, brand and shortcuts");
   }
 }
 await motionPage.evaluate(()=>localStorage.setItem('aryanzz.motion.enabled.v3','0'));await motionPage.reload();await waitReady(motionPage);
 assert.equal(await motionPage.locator('body').getAttribute('data-motion'),'off');
 assert.ok(!(await motionPage.locator('#membership').evaluate(el=>getComputedStyle(el).animationName)).includes('aryGlassPlan'));
 await motionPage.context().close();console.log('PASS six route-specific Glass animations and stored motion-off preference');
 for(const [width,height] of [[360,780],[390,844],[768,1024],[1280,900]]){
  const page=await make({desktop:width>=768,viewport:{width,height}});
  await go(page,'library');await active(page,'history');
  assert.equal(await page.locator('body').getAttribute('data-ary-theme'),'default',"An untouched browser must not select the legacy midnight theme");
  assert.equal(await page.locator('body').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(56, 52, 59)');
  if(width===360){
   await page.evaluate(()=>localStorage.setItem('aryanzz.theme-studio.v94',JSON.stringify({accent:'#8b5cf6',background:'#080d1c',surface:'#111c33'})));
   await page.reload();await waitReady(page);await active(page,'history');
   assert.equal(await page.locator('body').getAttribute('data-ary-theme'),'default',"Legacy implicit default migrates without a storage wipe");
   await page.evaluate(()=>localStorage.setItem('aryanzz.theme-studio.v94',JSON.stringify({accent:'#25b9df',background:'#061521',surface:'#102b40',explicit:true})));
   await page.reload();await waitReady(page);
   assert.equal(await page.locator('body').getAttribute('data-ary-theme'),'default',"Old explicit blue preference must no longer unlock the old visual system");
   assert.equal(await page.locator('body').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(56, 52, 59)');
   await page.evaluate(()=>localStorage.setItem('aryanzz.theme-studio.glass.v2',JSON.stringify({accent:'#edb7bd',background:'#46323a',surface:'#624650',explicit:true})));
   await page.reload();await waitReady(page);
   assert.equal(await page.locator('body').getAttribute('data-ary-theme'),'custom',"New explicit customizations remain available as Glass palettes");
   assert.match(await page.locator('#allTools').evaluate(e=>getComputedStyle(e).backgroundImage),/linear-gradient/);
   await page.evaluate(()=>{localStorage.removeItem('aryanzz.theme-studio.v94');localStorage.removeItem('aryanzz.theme-studio.glass.v2');});
   await page.reload();await waitReady(page);await active(page,'history');
  }
  await page.waitForTimeout(600);
  const library=await page.evaluate(()=>{const row=document.querySelector("#historyList .ary-library-item").getBoundingClientRect(),nav=document.querySelector("nav.nav").getBoundingClientRect();return {row:Math.round(row.top),bottom:Math.round(row.bottom),nav:Math.round(nav.top),width:innerWidth,backbar:document.querySelector(".ary-tools-backbar").hidden,header:Math.round(document.querySelector("#history .ary-library-hero").getBoundingClientRect().top),view:document.body.dataset.view,overflow:document.documentElement.scrollWidth-innerWidth}});
  console.log("LIBRARY",width,library);
  if(process.env.ARYANZZ_SCREENSHOTS)await page.screenshot({path:process.env.ARYANZZ_SCREENSHOTS+"/library-"+width+".png"});
  assert.equal(library.backbar,true);assert.ok(library.overflow<=4);if(width<600)assert.ok(library.bottom<=library.nav-4);
  await page.locator('nav.nav [data-nav="allTools"]').click();await active(page,'allTools');await page.waitForTimeout(700);
  const catalog=await page.evaluate(()=>{const cards=[...document.querySelectorAll("#toolGrid .tool:not([hidden])")],first=cards[0].getBoundingClientRect(),second=cards[1].getBoundingClientRect(),grid=document.getElementById("toolGrid"),icons=cards.map(c=>c.querySelector(".ico svg")?.innerHTML);return{firstY:Math.round(first.top),firstBottom:Math.round(first.bottom),viewport:innerHeight,effectHeight:Math.round(document.getElementById("aryEffectMenu")?.getBoundingClientRect().height||0),firstWidth:Math.round(first.width),secondY:Math.round(second.top),secondWidth:Math.round(second.width),columns:getComputedStyle(grid).gridTemplateColumns,icons:new Set(icons).size,count:cards.length,missing:icons.some(x=>!x),overflow:document.documentElement.scrollWidth-innerWidth}});
  console.log("CATALOG",width,catalog);
  if(process.env.ARYANZZ_SCREENSHOTS)await page.screenshot({path:process.env.ARYANZZ_SCREENSHOTS+"/catalog-"+width+".png"});
  assert.equal(catalog.count,45);assert.equal(catalog.missing,false);assert.equal(await page.locator("#toolGrid .ary-tool-cover[data-semantic-detail]").count(),45);
  assert.equal(await page.locator("#toolGrid .ary-tool-cover[data-model-key] .ary-tool-model").count(),45);
  assert.equal(await page.evaluate(()=>new Set([...document.querySelectorAll("#toolGrid .ary-tool-cover[data-model-key]")].map(x=>x.dataset.modelKey)).size),45);
  if(width===360){
   const images=await page.evaluate(async()=>Promise.all([0,1,2,3].map(i=>new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve([image.naturalWidth,image.naturalHeight]);image.onerror=reject;image.src="/assets/tool-scenes/tool-scenes-"+i+".webp";}))));
   assert.ok(images.every(x=>x[0]===2048&&x[1]===1024));assert.equal(await page.evaluate(()=>window.ARYANZZModelCovers.counts.main),45);assert.equal(await page.evaluate(()=>window.ARYANZZModelCovers.counts.lab),100);
  }assert.equal(catalog.icons,45);assert.ok(Math.abs(catalog.firstWidth-catalog.secondWidth)<=2);assert.ok(Math.abs(catalog.firstY-catalog.secondY)<=3);assert.ok(catalog.overflow<=4);if(width<600){assert.ok(catalog.firstY<=350+catalog.effectHeight+16,"New effects feature may add only its own bounded height");assert.ok(catalog.firstBottom<catalog.viewport-45,"First row must remain visible above navigation");if(catalog.effectHeight>0)assert.equal(await page.locator("#aryEffectMenu").getAttribute("href"),"/effects-animation");}
  await page.locator("#toolSearch").fill("hash");assert.equal(await page.locator("#toolGrid .tool:not([hidden])").count(),2);assert.ok(await page.locator("#aryLabCatalogGrid [data-lab-id]:not([hidden])").count()>0);await page.locator("#aryToolSearchClear").click();assert.equal(await page.locator("#toolGrid .tool:not([hidden])").count(),45);
  await page.locator('[data-tool-filter="lab"]').click();assert.equal(await page.locator("#aryLabCatalogGrid [data-lab-id]:not([hidden])").count(),100);assert.equal(await page.locator("#aryLabCatalogGrid .ary-tool-cover svg[data-art-key]").count(),100);assert.equal(await page.locator("#aryLabCatalogGrid .ary-tool-cover[data-semantic-detail]").count(),100);assert.equal(await page.locator("#aryLabCatalogGrid .ary-tool-cover[data-model-key] .ary-tool-model").count(),100);assert.equal(await page.evaluate(()=>new Set([...document.querySelectorAll("#aryLabCatalogGrid .ary-tool-cover svg[data-art-key]")].map(s=>s.dataset.artKey)).size),100);assert.equal(await page.locator("#toolGrid .tool:not([hidden])").count(),0);
  await Promise.all([page.waitForNavigation({waitUntil:"domcontentloaded"}),page.locator('[data-lab-id="uppercase"]').click()]);assert.equal(new URL(page.url()).origin,standaloneOrigin);assert.equal(new URL(page.url()).pathname,"/tools/lab-uppercase");await page.locator('#input').fill('hello');await page.locator('#run').click();await page.waitForFunction(()=>document.querySelector('#result').value==='HELLO');assert.equal(await page.locator('#aryAuthGate').count(),0);assert.equal(await page.evaluate(()=>localStorage.getItem('aryanzz.profile.info.v25')),null);await page.reload();await page.locator('#run').waitFor();assert.equal(await page.locator('h1').innerText(),'Uppercase Converter');await go(page,'lab-uppercase');await active(page,'toolbox100');assert.equal(await page.locator('#t100Title').innerText(),'Uppercase Converter');assert.equal(await page.locator('#toolbox100').getAttribute('data-lab-focused'),'1');assert.equal(await page.evaluate(()=>window.ARYANZZWorkspaceNavigation.listLabRoutes().length),100);
  assert.equal(await page.locator('.ary-tool-standalone-link').count(),0); // Direct routes still work, but no external-tab toolbar action.
  if(width===360){
   const results=await page.evaluate(()=>window.ARYANZZWorkspaceNavigation.listLabRoutes().map(r=>{const ok=window.ARYANZZWorkspaceNavigation.openRoute(r.slug,"replace");return {ok,title:document.getElementById("t100Title").textContent===r.title,path:location.pathname==="/tools/"+r.slug,focused:document.getElementById("toolbox100").dataset.labFocused==="1",warmRun:!document.getElementById("t100Run").getClientRects().length||getComputedStyle(document.getElementById("t100Run")).backgroundColor==="rgb(109, 80, 92)",art:!!document.querySelector("#toolbox100 .t100-selected .ary-tool-cover[data-model-key] .ary-tool-model"),slug:r.slug};}));
   assert.equal(new Set(results.map(r=>r.slug)).size,100);assert.ok(results.every(r=>r.ok&&r.title&&r.path&&r.focused&&r.art&&r.warmRun));console.log("PASS all 100 dedicated local route selections");
   await page.goto(base+"/tools/uppercase-converter",{waitUntil:"domcontentloaded"});await waitReady(page);await active(page,"toolbox100");assert.equal(new URL(page.url()).pathname,"/tools/lab-uppercase");
   const cold=await make({seed:false,viewport:{width,height}});await go(cold,"lab-uppercase");await active(cold,"toolbox100");assert.equal(await cold.locator("#aryAuthGate").isVisible(),false);await cold.context().close();
  }await page.locator(".ary-tools-back").click();await active(page,"allTools");await page.locator('[data-tool-filter="all"]').click();
  assert.equal(await page.locator('#aryCatalogEffects,#aryaEffectsControl,#aryaToolsMotionStyle,#aryToolClickSfx').count(),0);
  if(width===360){
   await page.waitForFunction(()=>window.clickSounds.some(s=>s.played));const sound=await page.evaluate(()=>window.clickSounds.find(s=>s.played));assert.equal(sound.volume,.16);assert.ok(sound.duration>0&&sound.duration<.1);
   await page.evaluate(()=>{localStorage.setItem('aryanzz:tool-click-sfx:v1','off');window.dispatchEvent(new StorageEvent('storage',{key:'aryanzz:tool-click-sfx:v1',newValue:'off'}))});const before=await page.evaluate(()=>window.clickSounds.length);await page.locator('nav.nav [data-nav="history"]').click();await active(page,'history');await page.locator('nav.nav [data-nav="allTools"]').click();await active(page,'allTools');await page.waitForTimeout(200);assert.equal(await page.evaluate(()=>window.clickSounds.length),before);
   console.log('PASS licensed click sound and retained saved off preference without old Effects panel');
  }
  if(width===390){
   await Promise.all([page.waitForNavigation({waitUntil:"domcontentloaded"}),page.locator('#toolGrid [data-tool-route="file-hash-checker"]').click()]);assert.equal(new URL(page.url()).origin,standaloneOrigin);await page.locator("#hashCompute").waitFor({state:"visible"});assert.equal(await page.locator("#toolGrid").count(),0);assert.equal(await page.evaluate(()=>new URL(performance.getEntriesByType("navigation")[0].name).pathname),"/tools/file-hash-checker");await go(page,"file-hash-checker");await active(page,"fileHash");assert.equal(new URL(page.url()).pathname,"/tools/file-hash-checker");assert.equal(await page.locator(".ary-tool-standalone-link").count(),0,"Dedicated catalog card already opens the standalone site directly");await page.locator(".ary-tools-back").click();await active(page,"allTools");
   await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.locator('#toolGrid [data-tool-route="video-frame-extractor"]').click()]);assert.equal(new URL(page.url()).origin,standaloneOrigin);await page.locator('#v1ltFrameFile').waitFor({state:'visible'});assert.equal(await page.locator('[data-v1lt-view]:not([hidden])').count(),1);await page.goto(base+'/tools');await waitReady(page);await active(page,'allTools');
   const main=await page.evaluate(()=>window.ARYANZZWorkspaceNavigation.listRoutes());
   const stage=main.filter(r=>r.panelId==="v1LightTools");
   assert.equal(main.length,45);assert.equal(stage.length,14);
   for(const r of main){
    await page.evaluate(slug=>window.ARYANZZWorkspaceNavigation.openRoute(slug,"replace"),r.slug);
    const actual=await page.evaluate(()=>document.querySelector("#toolsArea > .panel.active")?.id);
    assert.ok(actual===r.panelId||actual==="membership",r.slug+" should resolve main or gated panel");
    assert.equal(await page.locator('body').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(56, 52, 59)',r.slug+" must keep the same glass canvas");
    if(r.panelId !== 'aiStudio' && r.panelId !== 'motionStudio' && actual!=='membership'){
      const glass=await page.locator('.ary-tools-backbar').evaluate(e=>({bg:getComputedStyle(e).backgroundColor,image:getComputedStyle(e).backgroundImage}));
      assert.notEqual(glass.bg,'rgb(246, 240, 231)',r.slug+" must not restore the ivory backbar");
    }
    if(r.panelId==="v1LightTools"){
     const view=page.locator('#v1LightTools [data-v1lt-view="'+r.toolId+'"]:not([hidden])');await view.waitFor({state:"visible"});
     assert.equal(await page.locator("#v1LightTools .v1lt-hero").isVisible(),false);
     assert.equal(await view.locator(".v1lt-back").isVisible(),false);
     assert.equal(await view.locator(".ary-tool-cover svg[data-art-key]").count(),1);
     const y=await view.evaluate(el=>Math.round((el.querySelector(".v1lt-upload,.v1lt-field-label,.v1lt-control-grid")||el).getBoundingClientRect().top));assert.ok(y<340,r.slug+" first input "+y);
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+4),r.slug+" overflows");
   }
   console.log("PASS 45 main route identities and all 14 compact stage-one input surfaces");
   await page.evaluate(()=>window.aryanzzShowPanel("allTools"));await active(page,"allTools");
  }
  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await page.waitForTimeout(100);await page.locator('nav.nav [data-nav="owner"]').click();await active(page,'owner');await page.waitForTimeout(300);assert.ok(await page.evaluate(()=>window.scrollY<=4),"nav Owner should reset scroll");
  assert.equal(await page.locator('#owner .ary-owner-glass-model').isVisible(),true);
  assert.equal(await page.locator('#owner #ownerAvatar').isVisible(),false);
  assert.equal(await page.locator('#owner .ary-owner2-titles').isVisible(),false);
  assert.equal(await page.locator('#owner [data-owner-link="github"]').count(),0);assert.equal(await page.locator('#owner [data-owner-link="youtube"]').isVisible(),true);assert.equal(await page.locator('#ownerGithubUrl').count(),1);
  if(process.env.ARYANZZ_SCREENSHOTS)await page.screenshot({path:process.env.ARYANZZ_SCREENSHOTS+"/owner-"+width+".png"});
  await page.locator('nav.nav [data-nav="history"]').click();await active(page,'history');await page.waitForTimeout(300);assert.ok(await page.evaluate(()=>window.scrollY<=4),"nav Pustaka should reset scroll");
  if(width===390){
    await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:base});
    await page.locator('#historyList button[aria-label="Salin tautan"]').first().click();
    await page.locator('#historyList button[aria-label="Tautan disalin"]').waitFor();
    assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'https://example.com/old.mp4');
    assert.ok(await page.locator('#historyList button[aria-label="Tautan disalin"]').evaluate(el=>el.classList.contains("ary-glass-copy-success")));
    console.log('PASS actual library clipboard write with success-only animation');
  }
  await page.context().close();
 }
 console.log("PASS responsive catalog and compact Pustaka at 360/390/768/1280 with unique artwork and scroll reset");
}finally{for(const c of contexts)await c.close().catch(()=>{});await browser?.close();await new Promise(r=>server.close(r));}
