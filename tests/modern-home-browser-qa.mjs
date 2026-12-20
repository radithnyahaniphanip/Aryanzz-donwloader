import assert from "node:assert/strict";

const base=String(process.env.WORKER_URL||"").replace(/\/$/,"");
if(!/^https:\/\/[a-z0-9-]+-aryanzz-donwloader\.aryanz\.workers\.dev$/i.test(base)){
  throw new Error("WORKER_URL must be the exact Cloudflare PR preview origin.");
}
if(!process.env.ARYANZZ_HOME_PLAYWRIGHT)throw new Error("ARYANZZ_HOME_PLAYWRIGHT is required.");
const {chromium}=await import(process.env.ARYANZZ_HOME_PLAYWRIGHT);
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const page=await browser.newPage({viewport:{width:1440,height:960},deviceScaleFactor:1});
await page.emulateMedia({reducedMotion:"no-preference"});
const pageErrors=[];
page.on("pageerror",error=>pageErrors.push(error.message));
try{
  const response=await page.goto(base+"/",{waitUntil:"domcontentloaded",timeout:60000});
  assert.equal(response?.status(),200,"Cloudflare preview homepage must return HTTP 200.");
  await page.locator("#home").waitFor({state:"visible",timeout:30000});
  await page.waitForFunction(()=>document.body.classList.contains("ary-public-access"),null,{timeout:20000});
  assert.equal(await page.locator("#aryAuthGate").isVisible(),false,"First-time visitors must be able to use the downloader without a login modal.");
  await page.waitForFunction(()=>{const link=[...document.querySelectorAll('link[rel="stylesheet"]')].find(item=>item.href.includes("/modern-home.css"));return !!link&&!!link.sheet;},null,{timeout:20000});
  await page.waitForFunction(()=>{const link=[...document.querySelectorAll('link[rel="stylesheet"]')].find(item=>item.href.includes("/modern-home-motion.css"));return !!link&&!!link.sheet;},null,{timeout:20000});
  await page.waitForFunction(()=>document.querySelector("#platformPicker .v736-platform"),null,{timeout:20000});
  await page.waitForFunction(()=>document.querySelector("#homeReleaseVersion")?.textContent.trim()==="V3 PREVIEW",null,{timeout:20000});

  const desktop=await page.evaluate(()=>{
    const hero=document.querySelector("#home>.v89-welcome");
    const card=document.querySelector("#home .v674-download");
    const tabs=[...document.querySelectorAll("#home .v674-mode-switch button")];
    const picker=document.querySelector("#platformPicker");
    const style=el=>getComputedStyle(el);
    const box=el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,height:r.height};};
    return {
      releaseBadge:(document.querySelector("#homeReleaseVersion")?.textContent||"").trim(),
      heroDisplay:style(hero).display,
      hero:box(hero),card:box(card),
      modeColumns:style(document.querySelector(".v674-mode-switch")).gridTemplateColumns.split(" ").length,
      tabCount:tabs.length,allTabsVisible:tabs.every(x=>x.getBoundingClientRect().width>0),
      platformColumns:style(picker).gridTemplateColumns.split(" ").length,
      stylesheetLoaded:(()=>{const link=[...document.querySelectorAll('link[rel="stylesheet"]')].find(item=>item.href.includes("/modern-home.css"));return !!link&&!!link.sheet;})(),
      motionStylesheetLoaded:(()=>{const link=[...document.querySelectorAll('link[rel="stylesheet"]')].find(item=>item.href.includes("/modern-home-motion.css"));return !!link&&!!link.sheet;})(),
      heroAnimation:style(hero).animationName,
      markAnimation:style(document.querySelector("#home .v89-welcome-mark")).animationName,
      markImageAnimation:style(document.querySelector("#home .v89-welcome-mark img")).animationName,
      downloadAnimation:style(card).animationName,
      scrollWidth:document.documentElement.scrollWidth,
      viewportWidth:innerWidth
    };
  });
  assert.equal(desktop.releaseBadge,"V3 PREVIEW","The branch preview must not display the old V2 badge.");
  assert.equal(desktop.heroDisplay,"flex","Desktop hero must use the new horizontal premium layout.");
  assert.equal(desktop.modeColumns,3,"All three downloader modes must be visible as equal tabs.");
  assert.equal(desktop.tabCount,3);
  assert.equal(desktop.allTabsVisible,true);
  assert.equal(desktop.platformColumns,6,"Desktop platform cards must use the new six-column grid.");
  assert.equal(desktop.stylesheetLoaded,true);
  assert.equal(desktop.motionStylesheetLoaded,true,"Premium motion stylesheet must load on the preview.");
  assert.ok(desktop.heroAnimation.includes("ary-home-enter"),"Hero must use its entrance animation; actual: "+desktop.heroAnimation);
  assert.ok(desktop.markImageAnimation.includes("ary-home-float"),"Brand mark image must use its subtle float animation; actual: "+desktop.markImageAnimation);
  assert.ok(desktop.downloadAnimation.includes("ary-home-enter"),"Downloader card must use its entrance animation; actual: "+desktop.downloadAnimation);
  assert.ok(desktop.scrollWidth<=desktop.viewportWidth+1,"Desktop layout must not overflow horizontally.");
  assert.ok(desktop.hero.right<=desktop.viewportWidth+1&&desktop.card.right<=desktop.viewportWidth+1);

  // Wait for the deferred downloader controller; the page intentionally keeps
  // Cari Judul inert until its real controller has finished loading.
  await page.locator('#downloadTitleMode[data-control-ready="true"]').waitFor({state:"attached",timeout:20000});
  // The new design must leave the original three working modes interactive.
  await page.locator("#downloadTitleMode").click();
  await page.locator("#titleModePanel").waitFor({state:"visible",timeout:15000});
  assert.equal(await page.locator("#downloadTitleMode").getAttribute("aria-selected"),"true");
  await page.locator("#downloadPlaylistMode").click();
  await page.locator("#playlistModePanel").waitFor({state:"visible",timeout:10000});
  assert.equal(await page.locator("#downloadPlaylistMode").getAttribute("aria-selected"),"true");
  await page.locator("#downloadLinkMode").click();
  await page.locator("#linkModePanel").waitFor({state:"visible",timeout:10000});
  assert.equal(await page.locator("#downloadLinkMode").getAttribute("aria-selected"),"true");
  await page.locator('#platformPicker [data-platform="youtube"]').click();
  assert.equal(await page.locator('#platformPicker [data-platform="youtube"]').getAttribute("aria-pressed"),"true");
  await page.locator('#platformPicker [data-platform="all"]').click();

  await page.setViewportSize({width:390,height:844});
  await page.waitForTimeout(150);
  const mobile=await page.evaluate(()=>{
    const hero=document.querySelector("#home>.v89-welcome");
    const card=document.querySelector("#home .v674-download");
    const picker=document.querySelector("#platformPicker");
    const tabs=[...document.querySelectorAll("#home .v674-mode-switch button")];
    const input=document.querySelector("#url"),analyze=document.querySelector("#analyze");
    const box=el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,height:r.height};};
    return {
      heroDisplay:getComputedStyle(hero).display,
      hero:box(hero),card:box(card),input:box(input),analyze:box(analyze),
      homePaddingBottom:parseFloat(getComputedStyle(document.querySelector("#home")).paddingBottom),
      nav:box(document.querySelector("body .nav")),
      navPosition:getComputedStyle(document.querySelector("body .nav")).position,
      platformColumns:getComputedStyle(picker).gridTemplateColumns.split(" ").length,
      tabs:tabs.map(box),
      scrollWidth:document.documentElement.scrollWidth,viewportWidth:innerWidth
    };
  });
  assert.equal(mobile.heroDisplay,"block","Mobile hero must stack cleanly.");
  assert.ok(mobile.hero.height<=220,"Mobile hero must stay compact; actual height: "+mobile.hero.height);
  assert.ok(mobile.homePaddingBottom>=120,"Mobile home must reserve scroll space above the fixed navigation dock.");
  assert.equal(mobile.navPosition,"fixed","The navigation dock must remain fixed without covering the final content.");
  assert.equal(mobile.platformColumns,4,"Mobile platform picker must use four readable columns.");
  assert.equal(mobile.tabs.length,3);
  assert.ok(mobile.tabs.every(x=>x.width>0&&x.left>=0&&x.right<=390),"Every mode tab must fit inside the phone viewport.");
  assert.ok(mobile.hero.left>=0&&mobile.hero.right<=390);
  assert.ok(mobile.card.left>=0&&mobile.card.right<=390);
  assert.ok(mobile.input.left>=0&&mobile.input.right<=390);
  assert.ok(mobile.analyze.left>=0&&mobile.analyze.right<=390);
  assert.ok(mobile.scrollWidth<=mobile.viewportWidth+1,"Mobile layout must not overflow horizontally.");

  await page.emulateMedia({reducedMotion:"reduce"});
  const reducedMotion=await page.evaluate(()=>({
    hero:getComputedStyle(document.querySelector("#home>.v89-welcome")).animationName,
    mark:getComputedStyle(document.querySelector("#home .v89-welcome-mark")).animationName,
    markImage:getComputedStyle(document.querySelector("#home .v89-welcome-mark img")).animationName,
    download:getComputedStyle(document.querySelector("#home .v674-download")).animationName
  }));
  assert.equal(reducedMotion.hero,"none","Reduced-motion preference must disable the hero animation.");
  assert.equal(reducedMotion.markImage,"none","Reduced-motion preference must disable the floating mark image.");
  assert.equal(reducedMotion.download,"none","Reduced-motion preference must disable the download-card animation.");

  console.log("PASS premium home browser QA",JSON.stringify({desktop,mobile,pageErrors:pageErrors.slice(0,5)}));
}finally{
  await browser.close();
}
