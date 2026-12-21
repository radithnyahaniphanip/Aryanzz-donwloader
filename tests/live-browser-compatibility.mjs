import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const modulePath = process.env.PLAYWRIGHT_MODULE || "/tmp/aryanzz-qa/node_modules/playwright/index.mjs";
const { chromium } = await import(pathToFileURL(modulePath).href);
const WORKER_URL = String(process.env.WORKER_URL || "https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/+$/, "");
const EXPECTED_BUILD_VERSION = String(process.env.EXPECTED_BUILD_VERSION || "").trim();
if (!EXPECTED_BUILD_VERSION) throw new Error("EXPECTED_BUILD_VERSION is required.");

const startsWith = (bytes, values) => values.every((value, index) => bytes[index] === value);
const containsAscii = (bytes, value) => bytes.includes(Buffer.from(value, "ascii"));
const tests = [
  { name: "MP4", ext: "mp4", mode: "video", url: "https://pnb-website-bucket.s3.us-east-2.amazonaws.com/samples/videos/mp4/sample-video-480x270-1mb.mp4", signature: bytes => containsAscii(bytes, "ftyp") },
  { name: "WebM", ext: "webm", mode: "video", url: "https://pnb-website-bucket.s3.us-east-2.amazonaws.com/samples/videos/webm/sample-video-480x270-1mb.webm", signature: bytes => startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3]) },
  { name: "MKV", ext: "mkv", mode: "video", url: "https://pnb-website-bucket.s3.us-east-2.amazonaws.com/samples/videos/mkv/sample-video-480x270-1mb.mkv", signature: bytes => startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3]) },
  { name: "MP3", ext: "mp3", mode: "audio", url: "https://pnb-freetoolsforweb.s3.us-east-2.amazonaws.com/samples/audio/mp3/sample-audio-15s-mono-64kbps.mp3", signature: bytes => bytes.subarray(0, 3).toString("ascii") === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) },
  { name: "WAV", ext: "wav", mode: "audio", url: "https://pnb-website-bucket.s3.us-east-2.amazonaws.com/samples/audio/wav/sample-audio-10s-8khz-mono.wav", signature: bytes => bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WAVE" },
  { name: "FLAC", ext: "flac", mode: "audio", url: "https://pnb-website-bucket.s3.us-east-2.amazonaws.com/samples/audio/flac/sample-audio-10s.flac", signature: bytes => bytes.subarray(0, 4).toString("ascii") === "fLaC" },
  { name: "OGG", ext: "ogg", mode: "audio", url: "https://pnb-website-bucket.s3.us-east-2.amazonaws.com/samples/audio/ogg/sample-audio-15s.ogg", signature: bytes => bytes.subarray(0, 4).toString("ascii") === "OggS" }
];

// The downloader is public, but a genuinely first-time browser may receive an
// ID-registration invitation after the async auth/bootstrap requests finish.
// Dismiss that invitation using the same visible Close control as a real user;
// never force-click through an account dialog or disable session protections.
async function readyPublicGuest(page,label){
  await page.waitForFunction(() => Boolean(window.ARYANZZAccount && window.aryanzzAuthUser?.id),
    null,{timeout:30000});
  await page.evaluate(async()=>{
    await window.aryanzzAuthReady;
    await window.aryanzzGuestReady;
  });
  const identity=await page.evaluate(()=>({
    id:window.aryanzzAuthUser?.id||"",
    role:window.aryanzzAuthUser?.role||""
  }));
  assert.match(identity.id,/^ARY-[A-Z0-9]{10}$/,label+" expected a real guest/account ID");
  const gate=page.locator("#aryAuthGate");
  if(await gate.isVisible()){
    assert.equal(identity.role,"guest",label+" must not conceal unexpected member auth gating");
    await page.locator("#aryAuthClose").click();
    await gate.waitFor({state:"hidden",timeout:15000});
    console.log("PASS "+label+" first-visit registration invitation dismissed with its visible Close control.");
  }
  return identity;
}

async function openHome(context, label) {
  const page = await context.newPage();
  page.setDefaultTimeout(90000);
  await page.goto(WORKER_URL + "/", { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.locator("#url").waitFor({ state: "visible", timeout: 90000 });
  const identity = await readyPublicGuest(page,label);
  // The previous site eagerly loaded Turnstile inside a hidden auth modal
  // and Chrome Android later showed a permanently blank iframe container.
  // Assert no invisible challenge is initialized at page startup.
  assert.equal(await page.locator('script[data-aryanzz-turnstile]').count(),0,
    label+" must not load CAPTCHA inside a hidden login dialog.");

  // No advertising scripts, overlays, or Privacy ad settings on any viewport.
  assert.equal(await page.locator('script[src*="googlesyndication.com"]').count(),0,
    label+" must not load a third-party advertising network.");
  assert.equal(await page.locator('#aryAdsDismissControl, .ary-ads-dismiss, #aryPrivacyHideAds').count(),0,
    label+" must not display ad controls.");

  // User screenshot regression: never inject a "Tonton cara pakai" video
  // button into Pustaka, Profile, Membership or any 100+ tool panels.
  assert.equal(await page.locator(".ary-tool-video-button").count(), 0,
    label + " still contains injected watch-tutorial buttons.");
  assert.equal(await page.evaluate(() => typeof window.ARYANZZToolVideos), "undefined",
    label + " legacy automatic tutorial controller is still mounted.");

  const build = await page.locator('meta[name="aryanzz-build-id"]').getAttribute("content");
  assert.equal(build, EXPECTED_BUILD_VERSION, label + " HTML build ID mismatch: " + build);
  const releaseBanner=page.locator("#aryanzzReleaseAnnouncement");
  await releaseBanner.waitFor({state:"visible",timeout:10000}).catch(()=>{});
  if(await releaseBanner.isVisible()){
    const bannerPointers=await page.evaluate(()=>{
      const box=document.querySelector("#aryanzzReleaseAnnouncement");
      return {box:getComputedStyle(box).pointerEvents,close:getComputedStyle(box.querySelector('button[aria-label="Tutup pengumuman pembaruan"]')).pointerEvents,details:getComputedStyle(box.querySelector('button:not([aria-label])')).pointerEvents};
    });
    assert.equal(bannerPointers.box,"none",label+" release announcement must not intercept page navigation");
    assert.equal(bannerPointers.close,"auto",label+" release announcement close button must remain interactive");
    assert.equal(bannerPointers.details,"auto",label+" release notes button must remain interactive");
    console.log("PASS "+label+" release announcement is visible and click-through.");
  }
  const layout = await page.evaluate(() => {
    const rect = element => {
      const r = element.getBoundingClientRect();
      return { left: r.left, right: r.right, width: r.width, height: r.height };
    };
    return {
      width: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      input: rect(document.querySelector("#url")),
      button: rect(document.querySelector("#analyze"))
    };
  });
  assert.ok(layout.documentWidth <= layout.width + 2, label + " page has horizontal overflow: document=" + layout.documentWidth + "px, viewport=" + layout.width + "px.");
  assert.ok(layout.input.width >= 100 && layout.input.height >= 24, label + " URL input is too small.");
  assert.ok(layout.button.width >= 60 && layout.button.height >= 24, label + " Analyze button is too small.");
  assert.ok(layout.input.left >= -2 && layout.input.right <= layout.width + 2, label + " URL input is clipped outside viewport.");
  assert.ok(layout.button.left >= -2 && layout.button.right <= layout.width + 2, label + " Analyze button is clipped outside viewport.");

  // Regression for real Android screenshot: a five-column legacy grid put the
  // sixth "Member" tab on a second row and obscured the QRIS checkout.
  const navigation = await page.evaluate(() => {
    const element = document.querySelector("nav.nav");
    const outer = element.getBoundingClientRect();
    const tabs = Array.from(element.querySelectorAll("button")).filter(button => getComputedStyle(button).display !== "none").map(button => {
      const rect = button.getBoundingClientRect();
      return { key: button.dataset.nav || (button.classList.contains("ary-desktop-notif-trigger") ? "notifications" : ""), left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
    });
    return {
      display: getComputedStyle(element).display,
      outer: { left: outer.left, right: outer.right, top: outer.top, bottom: outer.bottom, height: outer.height },
      tabs
    };
  });
  const expectedNav = ["home", "allTools", "history", "owner", "profile", "membership"];
  if (layout.width >= 900) expectedNav.push("privacy", "notifications");
  assert.deepEqual(navigation.tabs.map(tab => tab.key), expectedNav, label + " nav order must preserve six mobile actions and add Privacy/Notifications only on desktop.");
  if (layout.width < 900) {
    assert.equal(navigation.display, "grid", label + " must use a six-column bottom nav.");
    assert.ok(navigation.tabs.every(t => Math.abs(t.top - navigation.tabs[0].top) <= 3),
      label + " Member nav wrapped to a second row: " + JSON.stringify(navigation.tabs));
    assert.ok(navigation.tabs.every(t => t.left >= navigation.outer.left - 2 && t.right <= navigation.outer.right + 2),
      label + " navigation tab overflows its dock.");
    assert.ok(navigation.outer.height < 110, label + " mobile dock is too tall.");

    // Screenshot regression: HTML mini games must not be clipped or covered by
    // the six-tab mobile navigation when the fullscreen preview is opened.
    if (layout.width <= 480) {
      await page.locator('nav.nav button[data-nav="allTools"]').click();
      await page.locator('#allTools [data-panel="codeToApk"]').click();
      await page.locator("#codeToApk").waitFor({ state: "visible", timeout: 15000 });
      const htmlGame='<!doctype html><html lang="id"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="background:#07142c;color:white;margin:0;font:16px system-ui"><h1>Mini Game</h1><p>Skor · Nyawa · Waktu</p><main style="min-height:1200px"><button onclick="document.body.dataset.started=1">Mulai Game</button></main><footer>Game footer</footer></body></html>';
      await page.locator("#aryApkSource").fill(htmlGame);
      await page.waitForFunction(() => Number(document.querySelector("#aryApkPreview")?.dataset.documentHeight)>1250, null, { timeout: 20000 });
      const previewGeometry = await page.evaluate(() => {
        const stage=document.querySelector("#aryApkPreviewStage").getBoundingClientRect();
        const panel=document.querySelector("#codeToApk").getBoundingClientRect();
        return { stageLeft:stage.left,stageRight:stage.right,stageHeight:stage.height,panelLeft:panel.left,panelRight:panel.right };
      });
      assert.ok(previewGeometry.stageHeight>800, label+" mini game preview is clipped vertically: "+JSON.stringify(previewGeometry));
      assert.ok(previewGeometry.stageLeft>=previewGeometry.panelLeft-2&&previewGeometry.stageRight<=previewGeometry.panelRight+2,
        label+" mini game preview overflows mobile card: "+JSON.stringify(previewGeometry));
      await page.locator("#aryApkExpand").click();
      await page.locator("#aryApkPreviewOverlay").waitFor({state:"visible",timeout:15000});
      const fullscreen = await page.evaluate(() => {
        const layer=document.querySelector("#aryApkPreviewOverlay");
        return {atBody:layer.parentElement===document.body,navHidden:getComputedStyle(document.querySelector("nav.nav")).display==="none",
          guideCount:layer.querySelectorAll(".ary-apk-preview-overlay-foot").length};
      });
      assert.ok(fullscreen.atBody&&fullscreen.navHidden&&fullscreen.guideCount===0,
        label+" fullscreen must hide nav and extra footer: "+JSON.stringify(fullscreen));
      await page.locator("#aryApkClosePreview").click();
      assert.equal(await page.locator("#aryApkPreviewOverlay").isVisible(),false,label+" fullscreen did not close.");
    }
    await page.locator('nav.nav button[data-nav="membership"]').click();
    await page.locator("#membership").waitFor({ state: "visible", timeout: 15000 });
    // User's Android screenshot showed cramped Profile heading and Pustaka
    // cards overflowing their shared page gutters.
    if(layout.width<=767){
      await page.locator('nav.nav button[data-nav="history"]').click();
      await page.locator('#history').waitFor({state:"visible",timeout:15000});
      assert.equal(await page.locator("#history .ary-tool-video-button").count(),0,
        label+" Pustaka must not show Tonton cara pakai above its heading.");
      const libraryGeometry=await page.evaluate(()=>{
        const box=el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width}};
        const root=document.querySelector("#history");
        return {panel:box(root),hero:box(root.querySelector(".ary-library-hero")),stats:box(root.querySelector(".ary-library-stats")),filter:box(root.querySelector(".ary-library-filter-row")),search:box(root.querySelector(".ary-library-search")),switch:box(root.querySelector(".ary-library-switch")),list:box(root.querySelector(".ary-library-list")),viewport:document.documentElement.clientWidth,title:root.querySelector(".ary-library-hero h2")?.textContent?.trim(),legacyHeader:!!root.querySelector(":scope > .v677-feature-hero")};
      });
      assert.equal(libraryGeometry.title,"Pustaka",label+" Pustaka must not inherit duplicate 'Your Library • 05' header text");
      assert.equal(libraryGeometry.legacyHeader,false,label+" Pustaka must not have a second header injected by V67.7");
      assert.ok(libraryGeometry.hero.top>=libraryGeometry.panel.top+8,
        label+" Pustaka hero overlaps panel border: "+JSON.stringify(libraryGeometry));
      assert.ok(libraryGeometry.hero.left>=libraryGeometry.panel.left-2&&libraryGeometry.hero.right<=libraryGeometry.panel.right+2,
        label+" Pustaka hero overflows its container");
      assert.ok(libraryGeometry.filter.left>=libraryGeometry.panel.left-2&&libraryGeometry.filter.right<=libraryGeometry.panel.right+2,
        label+" Pustaka filters overflow their container");
      // Pixel-perfect mobile panel sizing: no part of Pustaka should extend
      // outside the actual visual viewport or require nested horizontal scroll.
      assert.ok(libraryGeometry.panel.left>=0&&libraryGeometry.panel.right<=libraryGeometry.viewport+2,
        label+" Pustaka outer panel must align with phone width: "+JSON.stringify(libraryGeometry));
      for(const name of ["hero","stats","filter","search","switch","list"]){
        const child=libraryGeometry[name];
        assert.ok(child.left>=libraryGeometry.panel.left-2&&child.right<=libraryGeometry.panel.right+2,
          label+" Pustaka "+name+" exceeds panel gutter: "+JSON.stringify(libraryGeometry));
      }
      assert.ok(Math.abs(libraryGeometry.search.left-libraryGeometry.filter.left)<4 &&
                Math.abs(libraryGeometry.search.right-libraryGeometry.filter.right)<4,
        label+" Pustaka search and filter borders are not aligned");

      await page.locator('nav.nav button[data-nav="profile"]').click();
      await page.locator('#profile').waitFor({state:"visible",timeout:15000});
      const profileGeometry=await page.evaluate(()=>{
        const box=el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width}};
        const root=document.querySelector("#profile");
        return {panel:box(root),heading:box(root.querySelector(".ary-profile2-header h1")),hero:box(root.querySelector(".ary-profile2-hero")),stats:box(root.querySelector(".ary-profile2-stats"))};
      });
      assert.ok(profileGeometry.heading.top>=profileGeometry.panel.top+16,
        label+" Profil Saya title touches the panel border: "+JSON.stringify(profileGeometry));
      assert.ok(profileGeometry.heading.left>=profileGeometry.panel.left+12,
        label+" Profil Saya title is too close to the left border: "+JSON.stringify(profileGeometry));
      assert.ok(profileGeometry.hero.left>=profileGeometry.panel.left+10,
        label+" Profile cover needs consistent inner gutters: "+JSON.stringify(profileGeometry));
      assert.ok(profileGeometry.hero.left>=profileGeometry.panel.left-2&&profileGeometry.hero.right<=profileGeometry.panel.right+2,
        label+" Profile card spills outside the shared gutters");
      assert.ok(Math.abs(profileGeometry.panel.left-libraryGeometry.panel.left)<6,
        label+" Pustaka and Profil panel gutters should match");
      // Account UI must show one form at a time and never require CAPTCHA in
      // login, registration or password reset, including on Android Chromium.
      const openAccount=page.locator("#aryAccountOpen");
      if(await openAccount.count() && await openAccount.isEnabled()){
        await openAccount.click();
        await page.locator("#aryAuthGate").waitFor({state:"visible",timeout:15000});
        await page.locator('#aryAuthTabs [data-auth-mode="register"]').click();
        await page.locator("#aryRegName").waitFor({state:"visible",timeout:15000});
        assert.equal(await page.locator("#aryLoginForm").isVisible(),false,
          label+" Daftar akun must not show login inputs");
        assert.equal(await page.locator("#aryRegisterForm").isVisible(),true,
          label+" Daftar akun must show registration fields");
        await page.locator('#aryAuthTabs [data-auth-mode="login"]').click();
        await page.locator("#aryLoginIdentifier").waitFor({state:"visible",timeout:15000});
        assert.equal(await page.locator("#aryRegisterForm").isVisible(),false,
          label+" Masuk must hide registration fields");
        await page.locator("#aryForgotPassword").click();
        await page.locator("#aryResetEmail").waitFor({state:"visible",timeout:15000});
        assert.equal(await page.locator("#aryLoginForm").isVisible(),false,
          label+" Reset must not show login inputs");
        for (const id of ["#aryAuthCaptcha","#aryRegCaptchaAnswer","#aryLoginCaptchaAnswer"]){
          assert.equal(await page.locator(id).count(),0,
            label+" must not display or require CAPTCHA: "+id);
        }
        await page.locator("#aryAuthClose").click();
        await page.locator("#aryAuthGate").waitFor({state:"hidden",timeout:15000});
      }
    }
    // Guests must remain blocked from private AI inference. Only a genuinely
    // authenticated account should be expected to receive the private wallet
    // and model picker; never weaken the production gate to satisfy browser QA.
    await page.locator('nav.nav button[data-nav="allTools"]').click();
    await page.locator('#allTools [data-panel="aiStudio"]').click();
    await page.locator("#aiStudio").waitFor({state:"visible",timeout:15000});
    await page.waitForFunction(()=>window.ARYANZZAiWalletReady===true||document.querySelector("#aryAiStatus")?.dataset.error==="true",null,{timeout:30000});
    const walletState=await page.evaluate(async()=>{
      let httpStatus=0,apiOk=false,modelIds=[],apiError="";
      try{const response=await fetch("/api/ai/wallet",{credentials:"same-origin",cache:"no-store"});httpStatus=response.status;
        const data=await response.json();apiOk=data.ok===true;modelIds=(data.catalog?.models||[]).map(model=>model.id);apiError=String(data.error||"");}
      catch(error){apiError=String(error?.message||error);}
      return {ready:window.ARYANZZAiWalletReady===true,status:document.querySelector("#aryAiStatus")?.textContent||"",
        statusError:document.querySelector("#aryAiStatus")?.dataset.error||"",httpStatus,apiOk,modelCount:modelIds.length,
        modelIds,apiError};
    });
    if(identity.role==="guest"){
      assert.equal(walletState.httpStatus,403,label+" guest AI wallet must be denied by the server: "+JSON.stringify(walletState));
      assert.match(walletState.apiError,/akun terdaftar|registered account/i,label+" guest denial must explain registration requirement.");
      assert.ok(await page.locator("#aiStudio .ary-ai-access-gate").isVisible(),
        label+" guest must see the AI registration gate.");
      console.log("PASS "+label+" guest AI wallet remains locked; server returns 403 without exposing models.");
    }else{
      assert.ok(walletState.ready,"Authenticated AI wallet did not become ready: "+JSON.stringify(walletState));
      await page.locator("#aryAiModelTrigger").click();
      await page.locator("#aryAiModelMenu").waitFor({state:"visible",timeout:10000});
      const modelPickerQA=await page.evaluate(()=>{
        const root=document.querySelector("#aiStudio");
        const rows=[...root.querySelectorAll("#aryAiModelMenu .ary-ai-model-option")].map(el=>el.innerText);
        const native=root.querySelector("#aryAiModel");
        const menu=root.querySelector("#aryAiModelMenu");
        return {rows,label:root.querySelector("#aryAiModelLabel")?.textContent||"",
          nativeDisplay:getComputedStyle(native).display,menuHeight:menu.getBoundingClientRect().height};
      });
      assert.ok(modelPickerQA.label.includes("ARYANZZ 2.2"),label+" free model should default to ARYANZZ 2.2: "+JSON.stringify(modelPickerQA));
      assert.ok(modelPickerQA.rows.some(x=>x.includes("ARYANZZ 2.2")),label+" model picker must show ARYANZZ 2.2");
      assert.ok(!modelPickerQA.rows.some(x=>/ARYANZZ 1\.7|ARYANZZ 2\.0|Rollz|Early/.test(x)),label+" retired 1.7/2.0 must not appear");
      assert.ok(modelPickerQA.rows.some(x=>x.includes("Membership")),label+" paid model entries must explain Membership access");
      assert.equal(modelPickerQA.nativeDisplay,"none",label+" must not open the native full-screen select");
      assert.ok(modelPickerQA.menuHeight<=240,label+" mobile model menu must stay compact: "+JSON.stringify(modelPickerQA));
      console.log("PASS "+label+" authenticated ARYANZZ 2.2 model picker, retired IDs and Membership labels.");
    }
    await page.locator('nav.nav button[data-nav="home"]').click();
    await page.locator("#url").waitFor({ state: "visible", timeout: 15000 });
  } else {
    assert.equal(navigation.display, "flex", label + " should retain the desktop vertical sidebar.");
    assert.ok(navigation.tabs.every((t,i) => i===0 || t.top >= navigation.tabs[i-1].bottom - 2),
      label + " desktop navigation is not a vertical rail.");
    assert.ok(navigation.outer.left >= 0 && navigation.outer.left <= 42,
      label + " desktop navigation rail is not left-aligned.");
    // Privacy and notification controls are real desktop actions, not inert badges.
    await page.locator('nav.nav button[data-nav="privacy"]').click();
    await page.locator("#privacy").waitFor({ state: "visible", timeout: 15000 });
    assert.equal(await page.locator("#aryPrivacyHttps").innerText(), "HTTPS aktif", label + " Privacy should show HTTPS status.");
    await page.locator("#aryPrivacyRefreshSecurity").click();
    assert.equal(await page.locator('[data-ary-appearance-choice]').count(), 0, label + " removed light/dark switch must stay removed.");
    assert.equal(await page.locator("#aryPrivacyClearHistory").count(), 1, label + " Privacy must offer local history deletion.");
    assert.equal(await page.locator("#aryPrivacyNotifyEnabled").count(), 1, label + " Privacy must provide notification preference.");
    const desktopNotif=page.locator("nav.nav .ary-desktop-notif-trigger");
    const desktopNotifState=await page.evaluate(()=>{const button=document.querySelector("nav.nav .ary-desktop-notif-trigger"),nav=document.querySelector("nav.nav");if(!button||!nav)return null;const b=button.getBoundingClientRect(),n=nav.getBoundingClientRect(),style=getComputedStyle(button);return {innerWidth,bodyView:document.body.dataset.view,bodyClass:document.body.className,display:style.display,visibility:style.visibility,hidden:button.hidden,button:{left:b.left,right:b.right,top:b.top,bottom:b.bottom,width:b.width,height:b.height},nav:{top:n.top,bottom:n.bottom,scrollTop:nav.scrollTop,scrollHeight:nav.scrollHeight,clientHeight:nav.clientHeight}};});
    console.log("DESKTOP_NOTIFICATION_STATE",label,JSON.stringify(desktopNotifState));
    await page.evaluate(()=>window.aryanzzShowPanel?.("home"));
    await page.locator("#home").waitFor({state:"visible",timeout:10000});
    await desktopNotif.scrollIntoViewIfNeeded();
    await desktopNotif.click();
    await page.locator("#aryNotifications").waitFor({ state: "visible", timeout: 15000 });
    await page.locator("#aryNotifClose").click();
    assert.equal(await page.locator("#aryNotifications").isVisible(), false, label + " notification panel did not close.");
    await page.locator('nav.nav button[data-nav="home"]').click();

    const homeTypography = await page.evaluate(() => {
      const title=document.querySelector("#home .ary-v1-hero-title");
      const lines=[...(title?.querySelectorAll(".ary-v1-hero-line")||[])].map(el=>{
        const box=el.getBoundingClientRect();
        return {text:el.textContent.trim(),whiteSpace:getComputedStyle(el).whiteSpace,
          clientWidth:el.clientWidth,scrollWidth:el.scrollWidth,top:box.top,bottom:box.bottom};
      });
      const headline=document.querySelector("#aryWorkspaceHeadline");
      const platformTiles=[...document.querySelectorAll("#home .v736-platform")].slice(0,8).map(el=>{
        const logo=el.querySelector(".v736-logo")?.getBoundingClientRect();
        const card=el.getBoundingClientRect();
        return {top:card.top,height:card.height,logoWidth:logo?.width||0,logoHeight:logo?.height||0};
      });
      return {lines,headlineWidth:headline?.getBoundingClientRect().width||0,platformTiles};
    });
    assert.equal(homeTypography.lines.length,2,label+" desktop hero should contain exactly two intentional full-word lines.");
    assert.ok(homeTypography.lines.every(line=>line.whiteSpace==="nowrap"&&line.scrollWidth<=line.clientWidth+3),
      label+" hero is fragmented or clipped: "+JSON.stringify(homeTypography.lines));
    assert.ok(homeTypography.lines[1].top>=homeTypography.lines[0].bottom-2,
      label+" desktop hero lines overlap");
    assert.ok(homeTypography.headlineWidth>190,label+" downloader headline is compressed");
    assert.ok(homeTypography.platformTiles.length>=4&&homeTypography.platformTiles.every(t=>t.logoWidth>=28&&t.logoHeight>=28),
      label+" desktop platform icons are not sized consistently");

  }

  const startup=await page.evaluate(()=>{
    const n=performance.getEntriesByType("navigation")[0];
    const entries=performance.getEntriesByType("resource");
    return {
      ttfb:n?Math.round(n.responseStart-n.requestStart):null,
      domContentLoaded:n?Math.round(n.domContentLoadedEventEnd-n.startTime):null,
      load:n&&n.loadEventEnd?Math.round(n.loadEventEnd-n.startTime):null,
      css:entries.filter(r=>/\.css(?:\?|$)/.test(r.name)).length,
      js:entries.filter(r=>/\.js(?:\?|$)/.test(r.name)).length
    };
  });
  console.log("STARTUP "+label+" metrics: "+JSON.stringify(startup));
  console.log("PASS " + label + " layout: viewport=" + layout.width + "px, document=" + layout.documentWidth + "px, navigation and controls visible.");
  return page;
}

async function testDesktopSitePanels(browser,label,hasTouch){
 const context=await browser.newContext({
  viewport:{width:980,height:800},
  isMobile:hasTouch,hasTouch,
  deviceScaleFactor:hasTouch?2:1,
  serviceWorkers:"block",
  userAgent:hasTouch
   ?"Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"
   :undefined
 });
 try{
  const page=await context.newPage();
  await page.goto(WORKER_URL+"/",{waitUntil:"domcontentloaded",timeout:90000});
  await page.locator("#url").waitFor({state:"visible",timeout:90000});
  const build=await page.locator('meta[name="aryanzz-build-id"]').getAttribute("content");
  assert.equal(build,EXPECTED_BUILD_VERSION,label+" stale build");
  const views=[
   ["home",""],["allTools","allTools"],["history","history"],
   ["owner","owner"],["profile","profile"],["membership","membership"],
   ["privacy","privacy"]
  ];
  for(const [navKey,panelId] of views){
   await page.locator('nav.nav button[data-nav="'+navKey+'"]').click();
   if(panelId)await page.locator("#"+panelId).waitFor({state:"visible",timeout:30000});
   const geometry=await page.evaluate(panelId=>{
    const rect=el=>{const r=el.getBoundingClientRect();
      return {left:r.left,right:r.right,width:r.width,top:r.top,bottom:r.bottom}};
    const nav=rect(document.querySelector("nav.nav"));
    const shell=rect(document.querySelector(".app-shell.wrap"));
    const target=document.querySelector(panelId?"#"+panelId:"#home");
    const panel=rect(target);
    const headings=[...target.querySelectorAll("h1,h2")].filter(el=>el.getClientRects().length)
      .slice(0,3).map(el=>({text:(el.innerText||"").slice(0,45),...rect(el)}));
    return {nav,shell,panel,headings,viewport:innerWidth,documentWidth:document.documentElement.scrollWidth};
   },panelId);
   const minLeft=geometry.nav.right+5;
   assert.ok(geometry.nav.right<geometry.shell.left,
     label+" "+navKey+" sidebar overlaps app shell: "+JSON.stringify(geometry));
   assert.ok(geometry.panel.left>=minLeft&&geometry.panel.right<=geometry.viewport+2,
     label+" "+navKey+" panel is clipped/hidden behind sidebar: "+JSON.stringify(geometry));
   assert.ok(geometry.panel.width>500,
     label+" "+navKey+" content collapsed too narrow: "+JSON.stringify(geometry));
   assert.ok(geometry.headings.every(h=>h.left>=minLeft-2&&h.right<=geometry.viewport+2),
     label+" "+navKey+" headings are hidden or clipped: "+JSON.stringify(geometry));
   assert.ok(geometry.documentWidth<=geometry.viewport+3,
     label+" "+navKey+" document has horizontal overflow: "+JSON.stringify(geometry));
   console.log("PASS "+label+" "+navKey+" shell="+Math.round(geometry.shell.left)+
    " navRight="+Math.round(geometry.nav.right)+
    " panel="+Math.round(geometry.panel.left)+"-"+Math.round(geometry.panel.right));
  }
 }finally{await context.close();}
}

async function readServiceWorkerVersion(page) {
  return page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return "unsupported";
    const registration = await navigator.serviceWorker.ready;
    const worker = registration.active || navigator.serviceWorker.controller;
    if (!worker) return "no-active-worker";
    return new Promise(resolve => {
      const channel = new MessageChannel();
      const timeout = setTimeout(() => {
        channel.port1.close();
        resolve("timeout");
      }, 12000);
      channel.port1.onmessage = event => {
        clearTimeout(timeout);
        resolve(String(event.data?.buildId || "missing"));
        channel.port1.close();
      };
      worker.postMessage({ type: "ARYANZZ_GET_VERSION" }, [channel.port2]);
    });
  });
}

async function testDownload(page, test, deviceLabel) {
  await page.locator("#url").fill(test.url);
  await page.locator("#analyze").click();
  await page.waitForFunction(() => {
    const result = document.querySelector("#downloadResult");
    return !!result && !result.hidden && Array.from(result.querySelectorAll("button")).some(button => /Unduh file asli/i.test(button.textContent || ""));
  }, null, { timeout: 90000 });
  const resultText = await page.locator("#downloadResult").innerText();
  assert.ok(resultText.includes("File langsung"), deviceLabel + " " + test.name + " was not identified as a direct media file: " + resultText.slice(0, 500));
  const detectedMode = await page.locator("#aryMode").inputValue();
  assert.equal(detectedMode, test.mode, deviceLabel + " " + test.name + " selected the wrong media mode: " + detectedMode);
  const button = page.getByRole("button", { name: /Unduh file asli/i });
  await button.waitFor({ state: "visible", timeout: 30000 });
  // A reported UI error must fail this regression immediately. Previously
  // Chromium hung for 90s with no clue why a format (e.g. WebM) did not download.
  // Preserve the strict requirement for an actual browser download event.
  const mediaResponses=[];
  const onMediaResponse=response=>{
    try{
      if(new URL(response.url()).pathname==="/api/direct-file")
        mediaResponses.push({status:response.status(),type:response.headers()["content-type"]||"unknown"});
    }catch{}
  };
  page.on("response",onMediaResponse);
  const downloadPromise=page.waitForEvent("download",{timeout:90000});
  const uiFailurePromise=page.waitForFunction(()=>{
    const panel=document.querySelector("#downloadResult");
    return panel?.querySelector(".is-failed") ? (panel.innerText||"Download failed").slice(0,550) : false;
  },null,{timeout:90000}).then(async handle=>{
    throw new Error("UI rejected download: "+await handle.jsonValue());
  });
  // Both watchers can remain outstanding if the other wins the race.
  downloadPromise.catch(()=>{});
  uiFailurePromise.catch(()=>{});
  let download;
  try{
    await button.click();
    download=await Promise.race([downloadPromise,uiFailurePromise]);
  }catch(error){
    const state=await page.evaluate(()=>{
      const panel=document.querySelector("#downloadResult");
      const progress=panel?.querySelector('[role="progressbar"]');
      return {text:(panel?.innerText||"").slice(-700),progress:progress?.getAttribute("aria-valuenow")||null};
    }).catch(()=>({text:"Page unavailable"}));
    throw new Error(deviceLabel+" "+test.name+" browser download failed: "+String(error?.message||error).slice(0,750)+"; UI: "+JSON.stringify(state)+"; direct-file HTTP: "+JSON.stringify(mediaResponses.slice(-6)));
  }finally{
    page.off("response",onMediaResponse);
  }
  const filename = download.suggestedFilename();
  assert.ok(filename.toLowerCase().endsWith("." + test.ext), deviceLabel + " " + test.name + " filename extension mismatch: " + filename);
  const path = await download.path();
  assert.ok(path, deviceLabel + " " + test.name + " download did not produce a file.");
  const bytes = readFileSync(path);
  assert.ok(bytes.length > 0, deviceLabel + " " + test.name + " downloaded an empty file.");
  assert.ok(test.signature(bytes.subarray(0, 64)), deviceLabel + " " + test.name + " file signature mismatch.");
  console.log("PASS " + deviceLabel + " " + test.name + ": " + filename + " (" + bytes.length + " bytes, signature valid).");
}

async function testInvalidMedia(page) {
  await page.locator("#url").fill("https://httpbin.org/anything/not-a-video.mp4");
  await page.locator("#analyze").click();
  await page.waitForFunction(() => {
    const result = document.querySelector("#downloadResult");
    return !!result && !result.hidden && /bukan file media|tidak cocok dengan tanda tangan|tanda tangan.*media|file tidak cocok/i.test(result.innerText || "");
  }, null, { timeout: 90000 });
  const text = await page.locator("#downloadResult").innerText();
  const hasDownload = await page.getByRole("button", { name: /Unduh file asli/i }).count();
  assert.equal(hasDownload, 0, "A JSON/HTML response with an .mp4 suffix must not produce a download action.");
  assert.ok(/bukan file media|file tidak cocok|tanda tangan|tidak cocok|gagal|error/i.test(text), "Invalid media response did not show a useful rejection message: " + text.slice(0, 500));
  console.log("PASS invalid .mp4 URL: non-media response rejected before download.");
}

async function testPwaAndStorage(page) {
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    await registration.update();
  });
  const version = await readServiceWorkerVersion(page);
  assert.equal(version, EXPECTED_BUILD_VERSION, "Service Worker build mismatch: " + version);
  const installedStatic = await page.evaluate(async build => {
    const cache=await caches.open("aryanzz-build-"+build);
    const entry=await cache.match("/v674.css?v="+build);
    return !!entry && entry.ok && (entry.headers.get("content-type")||"").includes("text/css");
  }, EXPECTED_BUILD_VERSION);
  assert.ok(installedStatic,"Versioned static CSS must be installed for instant repeat visits.");
  const cacheNames = await page.evaluate(() => caches.keys());
  assert.ok(cacheNames.includes("aryanzz-build-" + EXPECTED_BUILD_VERSION), "Current versioned PWA cache is missing: " + cacheNames.join(", "));
  const marker = "qa-preserve-" + Date.now();
  await page.evaluate(async marker => {
    localStorage.setItem("aryanzz-qa-preserve", marker);
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("aryanzz-offline-v1", 1);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains("settings")) database.createObjectStore("settings", { keyPath: "key" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("IndexedDB open failed"));
    });
    if (!db.objectStoreNames.contains("settings")) throw new Error("PWA settings object store is missing.");
    await new Promise((resolve, reject) => {
      const transaction = db.transaction("settings", "readwrite");
      transaction.objectStore("settings").put({ key: marker, value: "preserved" });
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error("IndexedDB write failed"));
      transaction.onabort = () => reject(transaction.error || new Error("IndexedDB write aborted"));
    });
    db.close();
  }, marker);
  const idBeforeReload=await page.evaluate(()=>window.aryanzzAuthUser?.id||"");
  assert.match(idBeforeReload,/^ARY-[A-Z0-9]{10}$/,"PWA test requires the same verified public ID after refresh");
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.locator("#url").waitFor({ state: "visible", timeout: 90000 });
  // Unlike the initial invitation, an existing guest ID MUST NOT get a new
  // signup popup on refresh. This is a real UX assertion, not a test bypass.
  await page.waitForFunction(id=>window.aryanzzAuthUser?.id===id,idBeforeReload,{timeout:30000});
  await page.evaluate(async()=>{await window.aryanzzAuthReady;await window.aryanzzGuestReady;});
  assert.equal(await page.locator("#aryAuthGate").isVisible(),false,
    "Returning ARYANZZ guest received an unwanted signup/login overlay after refresh");
  const persisted = await page.evaluate(async marker => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("aryanzz-offline-v1", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("IndexedDB reopen failed"));
    });
    const value = await new Promise((resolve, reject) => {
      const transaction = db.transaction("settings", "readonly");
      const request = transaction.objectStore("settings").get(marker);
      request.onsuccess = () => resolve(request.result?.value || "");
      request.onerror = () => reject(request.error || new Error("IndexedDB read failed"));
    });
    db.close();
    return { local: localStorage.getItem("aryanzz-qa-preserve"), indexed: value };
  }, marker);
  assert.equal(persisted.local, marker, "localStorage marker was lost after reload.");
  assert.equal(persisted.indexed, "preserved", "IndexedDB marker was lost after reload.");
  const afterVersion = await readServiceWorkerVersion(page);
  assert.equal(afterVersion, EXPECTED_BUILD_VERSION, "Service Worker changed or became stale after reload: " + afterVersion);
  console.log("PASS PWA: active SW " + afterVersion + ", versioned cache present, localStorage and IndexedDB test records survived reload.");
}

const browser = await chromium.launch({ headless: true });
try {
  const desktop = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    acceptDownloads: true,
    serviceWorkers: "allow"
  });
  const desktopPage = await openHome(desktop, "Desktop Chromium");
  await testPwaAndStorage(desktopPage);
  for (const test of tests) await testDownload(desktopPage, test, "Desktop");
  await testInvalidMedia(desktopPage);
  await desktop.close();

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    acceptDownloads: true,
    serviceWorkers: "allow",
    userAgent: "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36"
  });
  const mobilePage = await openHome(mobile, "Android-like Chromium");
  await testDownload(mobilePage, tests[0], "Android-like");
  await testDownload(mobilePage, tests[3], "Android-like");
  await mobile.close();

  // Chrome "Desktop site" on portrait Android uses ~980 CSS px. Test both
  // touch and fine-pointer modes: pointer:coarse is not a reliable trigger.
  await testDesktopSitePanels(browser,"Android Desktop Site 980px",true);
  await testDesktopSitePanels(browser,"Desktop Browser 980px",false);

  // Additional narrow-screen QA for Android WebView sizes like the screenshot.
  const narrowMobile = await browser.newContext({
    viewport: { width: 360, height: 780 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    serviceWorkers: "allow"
  });
  await openHome(narrowMobile, "Narrow Android 360px");
  await narrowMobile.close();

  console.log("All live browser compatibility checks passed for build " + EXPECTED_BUILD_VERSION + ".");
} finally {
  await browser.close();
}
