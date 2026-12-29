// Actual browser fixtures; no live media requests, no protected media ingestion.
import assert from 'node:assert/strict';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
const pw=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT || 'playwright');const engine=process.env.ARYANZZ_BROWSER_ENGINE||process.env.ARYANZZ_ENGINE||'chromium';
const root=resolve('public'),origin='https://aryanzz-home-fixture.example';
const mime={'.js':'application/javascript','.mjs':'application/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const browser=await pw[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.ARYANZZ_CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']}:engine==='firefox'?{firefoxUserPrefs:{'gfx.webrender.force-disabled':true,'layers.acceleration.disabled':true}}:{})});
try{
 for(const [width,partial] of [[390,false],[768,false],[1024,true],[1440,false]]){
  const page=await browser.newPage({viewport:{width,height:width>1000?900:844},...(engine==='firefox'?{}:{isMobile:width<1000}),hasTouch:width<1000,deviceScaleFactor:1});
  page.setDefaultTimeout(16000);
  let titleStarted=0,playStarted=0;
  const pending=[];
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!==origin)return route.abort();
   if(partial&&['/ary-neutral-surfaces.css','/search-session-fix.css','/playlist-workspace.css'].includes(u.pathname))return route.abort();
   if(['/api/social/search','/api/search'].includes(u.pathname)){
    titleStarted++;
    await new Promise(res=>pending.push(res));
    return route.fulfill({json:{ok:true,results:[{title:'STALE SYNTHETIC TITLE',platform:'youtube',url:'https://www.youtube.com/watch?v=abcdefghijk',searchOnly:true}]}}).catch(()=>{});
   }
   if(u.pathname==='/api/playlist/search'||u.pathname==='/api/media/playlist-search'){
    playStarted++;
    await new Promise(res=>pending.push(res));
    return route.fulfill({json:{ok:true,items:[{title:'STALE SYNTHETIC PLAYLIST',url:'https://www.youtube.com/playlist?list=PLFixture0123456789'}]}}).catch(()=>{});
   }
   if(u.pathname.startsWith('/api/'))return route.fulfill({json:{ok:true,results:[]}});
   const file=resolve(root,u.pathname==='/'?'index.html':'.'+u.pathname);
   if(!file.startsWith(root+sep)||!existsSync(file)||!statSync(file).isFile())return route.fulfill({status:404,body:''});
   return route.fulfill({contentType:mime[extname(file)]||'application/octet-stream',body:readFileSync(file)});
  });
  try{
   await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
   const auth=page.locator('#aryAuthClose');if(await auth.isVisible())await auth.click();
   assert.equal(await page.locator('.ary-helpzone-index').count(),0,'Remove the decorative 01; retain real counts and navigation');
   if(!partial){
    const theme=await page.evaluate(()=>{
     const root=document.querySelector('#home'), sample=document.createElement('div');
     sample.innerHTML='<div class="youtube-provider-state">Ready</div><div class="youtube-provider-state is-offline">Offline</div><div class="youtube-engine-status">Engine</div><div class="aryanzz-player-controls">Player</div>';
     root.appendChild(sample);
     const [ready,offline,engine,player]=Array.from(sample.children).map(el=>getComputedStyle(el).backgroundColor);
     const viewer=document.createElement('dialog');viewer.className='ary-media-viewer';document.body.appendChild(viewer);
     const dialog=getComputedStyle(viewer).backgroundColor;
     sample.remove();viewer.remove();
     return {ready,offline,engine,player,dialog};
    });
    assert.equal(theme.ready,'rgb(71, 62, 72)','Provider-ready state keeps warm neutral contrast');
    for(const key of ['engine','player','dialog'])assert.equal(theme[key],'rgb(53, 45, 53)',key+' uses warm neutral Glass, not legacy navy');
    assert.notEqual(theme.offline,theme.ready,'Offline warning remains visually distinct');
   }
   // Brand identity stays integrated into the Glass layout even if a
   // noncritical stylesheet is unavailable on a weak connection.
   for(const selector of ['#homeBrandHeader .v674-logo','#aryHeroReplay']){
    const logo=page.locator(selector);
    await page.waitForFunction(sel=>document.querySelector(sel+' img')?.naturalWidth>0,selector);
    const style=await logo.evaluate(el=>{const c=getComputedStyle(el);return {background:c.backgroundColor,image:c.backgroundImage,border:c.borderTopWidth,shadow:c.boxShadow,src:el.querySelector('img').getAttribute('src')};});
    assert.equal(style.background,'rgba(0, 0, 0, 0)');
    assert.equal(style.image,'none');assert.equal(style.border,'0px');assert.equal(style.shadow,'none');
    assert.match(style.src,/brand-mark\.svg/);
   }
   await page.waitForFunction(()=>document.getElementById('downloadTitleMode')?.dataset.controlReady==='true');
   await page.locator('#downloadTitleMode').click();
   await page.evaluate(()=>window.aryanzzAutoSelectPlatform('all'));
   const search=page.locator('#titleSearch'),btn=page.locator('#titleSearchBtn');
   await search.fill('Independent fixture title');await btn.click();
   await page.waitForFunction(()=>document.getElementById('titleSearchBtn').disabled);
   for(let i=0;!titleStarted&&i<100;i++)await page.waitForTimeout(50);
   assert.ok(titleStarted>0);
   await page.locator('#titleSearchType').selectOption('audio');
   assert.equal(await btn.isEnabled(),true,'Switching result kinds retires pending work and unlocks search');
   pending.splice(0).forEach(done=>done());
   await search.fill('Independent fixture second');await btn.click();
   await page.locator('#downloadPlaylistMode').click();
   assert.equal(await btn.isEnabled(),true,'Entering Playlist must not strand Cari button');
   pending.splice(0).forEach(done=>done());
   await page.evaluate(()=>window.aryanzzAutoSelectPlatform('youtube'));
   assert.equal(await page.locator('#playlistModePanel').isVisible(),true);
   assert.equal(await page.locator('#titleModePanel').isVisible(),false);
   assert.equal(await page.locator('#linkModePanel').isVisible(),false);
   await page.locator('#playlistQuery').fill('Independent fixture playlist');
   await page.locator('#playlistSearchForm').evaluate(f=>f.requestSubmit());
   await page.waitForFunction(()=>document.getElementById('playlistModePanel').dataset.pending==='true');
   for(let i=0;!playStarted&&i<100;i++)await page.waitForTimeout(50);
   assert.ok(playStarted>0);
   await page.locator('#playlistQuery').fill('https://example.invalid/not-a-playlist');
   await page.locator('#playlistSearchForm').evaluate(f=>f.requestSubmit());
   assert.match(await page.locator('#playlistStatus').textContent(),/valid/);
   pending.splice(0).forEach(done=>done());
   await page.waitForTimeout(500);
   assert.match(await page.locator('#playlistStatus').textContent(),/valid/,'Old playlist results cannot overwrite validation');
   assert.equal(await page.getByText('STALE SYNTHETIC PLAYLIST',{exact:true}).count(),0);
   const dimensions=await page.locator('#playlistModePanel').evaluate(p=>({w:p.getBoundingClientRect().width,x:p.getBoundingClientRect().right,doc:document.documentElement.clientWidth}));
   assert.ok(dimensions.w>0&&dimensions.x<=dimensions.doc+1,'Playlist fits viewport');
   await page.locator('#downloadTitleMode').click();
   assert.equal(await btn.isEnabled(),true);
   assert.equal(await page.locator('#titleModePanel').isVisible(),true);
   assert.equal(await page.locator('#playlistModePanel').isVisible(),false);
   assert.equal(await page.getByText('STALE SYNTHETIC TITLE',{exact:true}).count(),0);
   assert.ok(titleStarted>0&&playStarted>0,'Fixture must exercise actual request paths');
   await page.locator('#downloadLinkMode').click();assert.equal(await page.locator('#linkModePanel').isVisible(),true);assert.equal(await page.locator('#titleModePanel').isVisible(),false);const geom=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth}));assert.ok(geom.scroll<=geom.viewport+2,'no desktop/tablet horizontal overflow '+JSON.stringify(geom));console.log('PASS '+engine+' '+width+' three modes, title/playlist races & geometry',partial?'partial CSS':'normal');
  }finally{pending.splice(0).forEach(done=>done());await page.close();}
 }
}finally{await browser.close();}
