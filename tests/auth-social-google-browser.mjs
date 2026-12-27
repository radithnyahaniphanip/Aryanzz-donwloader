import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { handleAuthRequest } from "../src/auth.js";

const { chromium } = await import(process.env.ARYANZZ_TAP_PLAYWRIGHT || "playwright");
const db = new DatabaseSync(":memory:");
db.exec("PRAGMA foreign_keys=ON");
const d1 = {
  async batch(stmts){db.exec("BEGIN");try{const out=[];for(const s of stmts)out.push(await s.run());db.exec("COMMIT");return out;}catch(e){db.exec("ROLLBACK");throw e;}},
  prepare(sql) {
  const indexes = [...sql.matchAll(/\?(\d+)/g)].map(match => Number(match[1]) - 1);
  const query = sql.replace(/\?\d+/g, "?");
  let args = [];
  const values = () => indexes.length ? indexes.map(i => args[i]) : args;
  return {
    bind(...bound) { args = bound; return this; },
    async first() { return db.prepare(query).get(...values()) || null; },
    async all() { return { results: db.prepare(query).all(...values()) }; },
    async run() { return { success: true, meta: { changes: db.prepare(query).run(...values()).changes } }; }
  };
}};
const env = { AUTH_DB:d1, AUTH_SESSION_SECRET:"d".repeat(64), ARYANZZ_D1_SCHEMA_BOOTSTRAP:"enabled",AUTH_SOCIAL_GOOGLE_ENABLED:"true",AUTH_SOCIAL_GITHUB_ENABLED:"true",AUTH_SOCIAL_FACEBOOK_ENABLED:"true",AUTH_SOCIAL_DISCORD_ENABLED:"true",AUTH_SOCIAL_AZURE_ENABLED:"true",AUTH_SOCIAL_PUBLISHABLE_KEY:"sb_publishable_test" };
globalThis.fetch=async url=>{assert.equal(new URL(url).pathname,"/auth/v1/settings");return Response.json({external:{google:true,github:true,facebook:false,discord:true,azure:true,gitlab:true,twitch:false,bitbucket:true}});};
const pub = path => readFileSync(new URL("../public/"+path, import.meta.url));
const html = pub("index.html").toString();
const panel = html.slice(html.indexOf('<div id="aryAuthGate"'), html.indexOf('<script src="/auth-gate.js'));
assert(panel.includes('id="aryForgotPassword"'));
const dangerStart = html.indexOf('<section class="ary-account-danger-zone"');
assert(dangerStart > 0);
const danger = html.slice(dangerStart, html.indexOf('</section>', dangerStart) + 10);
const testedStyles = ["auth-gate.css", "auth-profile-v1.css", "owner.css", "ary-neutral-surfaces.css", "membership.css"];
const versionedShell = pub("sw.js").toString();
for (const style of testedStyles.slice(0, 4)) {
  const url = "/" + style + "?v=__ARYANZZ_VERSION__";
  assert(html.includes(url), "Versioned HTML stylesheet: " + style);
  assert(versionedShell.includes(url), "Versioned service worker stylesheet: " + style);
}
assert(pub("auth-gate.css").toString().includes("input:-webkit-autofill"), "Chrome autofill contrast override");
const styleLinks = testedStyles.map(path => '<link href="/'+path+'" rel="stylesheet">').join("");
const profileFixture = html.slice(html.indexOf('<div class="panel card v25-profile-panel ary-profile-v2" id="profile">'),html.indexOf('<div class="panel owner-panel ary-owner-v2" id="owner">'));
const ownerFixture = '<article id="owner" class="panel ary-owner-v2"><div class="ary-owner2-admin"><input class="field"></div></article>';
const qrFixture = '<div class="ary-membership-qr">QR</div>';
const shiroFixture = '<div id="shiroDevelopmentNotice"><button>Hubungkan</button></div>';
const trail = [];
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, "https://aryanzz.test").pathname;
    if (path.startsWith("/api/auth/")) {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const headers = new Headers(req.headers);
      if (headers.has("origin")) headers.set("origin", "https://aryanzz.test");
      headers.set("cf-connecting-ip", "198.51.100.96");
      const worker = await handleAuthRequest(new Request("https://aryanzz.test"+path, {
        method:req.method, headers, ...(req.method==="POST"?{body:Buffer.concat(chunks)}:{})
      }), env);
      const body = await worker.text();
      trail.push({path,status:worker.status,code:JSON.parse(body).code});
      res.writeHead(worker.status, { "content-type":"application/json", "set-cookie":worker.headers.getSetCookie() });
      res.end(body); return;
    }
    const allowed = { "/auth-gate.js":"text/javascript", "/guest-access.js":"text/javascript", "/workspace-navigation.js":"text/javascript", ...Object.fromEntries(testedStyles.map(path=>["/"+path,"text/css"])) };
    if (allowed[path]) { res.writeHead(200, {"content-type":allowed[path]}); res.end(pub(path.slice(1))); return; }
    if (path !== "/" && path !== "/tools/my-profile") { res.writeHead(404).end(); return; }
    res.writeHead(200, {"content-type":"text/html; charset=utf-8"});
    res.end('<!doctype html><html data-ary-ui="glass"><meta name="viewport" content="width=device-width">'+styleLinks+'<main id="home">Home</main><nav class="nav"><button data-nav="home">Home</button><button data-nav="profile">Profile</button></nav><section id="toolsArea"><div id="toolGrid"><button class="tool" data-panel="profile"><b>Profil</b></button></div>'+profileFixture+ownerFixture+'</section>'+qrFixture+shiroFixture+panel+'<script src="/workspace-navigation.js"></script><script defer src="/auth-gate.js"></script><script defer src="/guest-access.js"></script>');
  } catch(error) { console.error(error); res.writeHead(500).end(); }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch({executablePath:process.env.ARYANZZ_TAP_CHROME||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
  const context = await browser.newContext({viewport:{width:393,height:852}, isMobile:true, hasTouch:true});
  let started=0,releaseStart;const startHold=new Promise(resolve=>{releaseStart=resolve});await context.route("**/*", async route=>{
 const u=new URL(route.request().url());
 if(u.pathname==="/api/auth/social/start"){assert.equal(route.request().method(),"POST");assert.deepEqual(route.request().postDataJSON(),{provider:"google",intent:"login"});started++;await startHold;return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({ok:true,url:"https://pvyronpfhuirngqvmuhy.supabase.co/auth/v1/authorize?provider=google"})});}
 if(u.hostname==="pvyronpfhuirngqvmuhy.supabase.co")return route.fulfill({status:200,contentType:"text/html",body:"<h1>Google test destination</h1>"});
 return u.hostname==="127.0.0.1"?route.continue():route.abort();
 });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(()=>window.ARYANZZAccount);
  for(const width of [320,393,1440]){
   await page.setViewportSize({width,height:852});
   await page.evaluate(()=>window.ARYANZZAccount.open("register"));
   const signup=page.locator("#aryRegisterForm [data-ary-google]");
   await signup.waitFor({state:"visible"});
   assert.equal(await page.locator("#aryRegisterForm [data-social-provider=github]").isVisible(),true);assert.equal(await page.locator("#aryRegisterForm [data-social-provider=facebook]").isVisible(),false);
   assert.equal(await page.locator("#aryRegisterForm [data-social-provider=discord]").isVisible(),true);assert.equal(await page.locator("#aryRegisterForm [data-social-provider=azure]").isVisible(),true);
   assert.equal(await page.locator("#aryRegisterForm [data-social-provider=gitlab]").isVisible(),true);assert.equal(await page.locator("#aryRegisterForm [data-social-provider=twitch]").isVisible(),false);assert.equal(await page.locator("#aryRegisterForm [data-social-provider=bitbucket]").isVisible(),true);
   assert(await page.locator("#aryRegisterForm .ary-social-options").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   assert.equal(await page.locator("#aryLoginForm [data-ary-google]").isVisible(),false);
   assert(await signup.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   await page.locator('[data-auth-mode="login"]').click();
   const signin=page.locator("#aryLoginForm [data-ary-google]");await signin.waitFor({state:"visible"});
   assert.equal(await page.locator("#aryRegisterForm [data-ary-google]").isVisible(),false);
   assert(await signin.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  await page.evaluate(()=>window.ARYANZZAccount.close());
  await page.goto(`http://127.0.0.1:${server.address().port}/tools/my-profile`);
  await page.locator("#aryProfileSocial").waitFor();
  assert.equal(await page.locator("#aryAuthGate").isVisible(),false,"Opening Profile never forces a signup modal");
  assert.equal(await page.locator("#aryProfileSocial button:visible").count(),6);
  assert.equal(await page.locator("#aryProfileSocial [data-social-provider=azure]").isVisible(),true);
  assert.equal(await page.locator("#aryProfileSocial [data-social-provider=gitlab]").isVisible(),true);
  assert.equal(await page.locator("#aryProfileSocial [data-social-provider=twitch]").isVisible(),false);
  assert.equal(await page.locator("#aryProfileSocial [data-social-provider=bitbucket]").isVisible(),true);assert.equal(await page.locator("#aryAccountOpen").isVisible(),false,"Ordinary profile has only configured social access.");
  assert.equal(await page.locator("#aryCompactSwitch").isVisible(),false);assert.equal(await page.locator("#aryCompactAdd").isVisible(),false);
  await page.locator("#aryProfileSocial [data-social-provider=google]").click();
  await page.waitForFunction(()=>document.querySelector("#aryProfileSocial [data-social-provider=discord]")?.disabled===true);
  await page.locator("#aryProfileSocial [data-social-provider=discord]").dispatchEvent("click");
  await page.locator("#aryProfileSocial [data-social-provider=github]").dispatchEvent("click");
  releaseStart();
  await page.getByRole("heading",{name:"Google test destination"}).waitFor();
  assert.equal(started,1);
  // The redirect server and provider are deliberately mocked. Exercise the
  // same browser scripts that were previously losing the social query.
  const base=`http://127.0.0.1:${server.address().port}`;
  const okContext=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true});
  await okContext.route("**/api/auth/me",route=>route.fulfill({json:{ok:true,user:{id:"ARY-ABCDEFG123",role:"member",fullName:"Social QA",email:"verified.social.user.with.long.email@example.test",username:"socialqa",age:21}}}));
  let returnedMember="ARY-ABCDEFG123",returnedPackage={status:"free",tier:"free"},holdMembership=null;
  await okContext.route("**/api/membership/me",async route=>{if(holdMembership)await holdMembership;return route.fulfill({json:{ok:true,user:{id:returnedMember},membership:returnedPackage}});});
  let sheetStarts=0,sheetReject=true;
  await okContext.route("**/api/auth/social/start",route=>{
    assert.deepEqual(route.request().postDataJSON(),{provider:"gitlab",intent:"login"});sheetStarts++;
    return sheetReject?route.fulfill({status:503,json:{ok:false,error:"Metode masuk ini belum aktif."}}):route.fulfill({json:{ok:true,url:"https://pvyronpfhuirngqvmuhy.supabase.co/auth/v1/authorize?provider=gitlab"}});
  });
  await okContext.route("https://pvyronpfhuirngqvmuhy.supabase.co/**",route=>route.fulfill({contentType:"text/html",body:"<h1>GitLab fixture destination</h1>"}));
  const okPage=await okContext.newPage();
  await okPage.goto(base+"/tools/my-profile?social=success");
  await okPage.waitForFunction(()=>document.getElementById("aryCompactName")?.textContent==="Social QA");
  await okPage.waitForFunction(()=>!new URL(location.href).searchParams.has("social")&&!document.getElementById("arySocialResult"));
  assert.equal(await okPage.locator("#arySocialResult").count(),0,"No redundant login-success notice");
  assert.equal(new URL(okPage.url()).pathname,"/tools/my-profile");
  assert.equal(new URL(okPage.url()).search,"");
  assert.equal(await okPage.locator("#home").evaluate(el=>el.hidden),true);
  assert.equal(await okPage.locator("#aryAuthGate").evaluate(el=>el.hidden),true);
  assert.equal(await okPage.locator("#aryCompactEmail").innerText(),"verified.social.user.with.long.email@example.test");
  assert.equal(await okPage.locator("#aryCompactAge").innerText(),"21 tahun");
  await okPage.waitForFunction(()=>document.getElementById("aryCompactMembershipStatus")?.textContent==="Free");
  for(const width of [320,360,393]){
    await okPage.setViewportSize({width,height:852});
    const measurements=await okPage.locator("#aryCompactMembership").evaluate(el=>{
      const rows=[...el.querySelectorAll(".ary-compact-row")].map(node=>({row:node.getBoundingClientRect().toJSON(),content:[...node.children].map(child=>child.getBoundingClientRect().toJSON())}));
      return {rowFit:rows.every(({row,content})=>content.every(c=>c.left>=row.left-1&&c.right<=row.right+1&&c.top>=row.top-1&&c.bottom<=row.bottom+1)),nonOverlap:rows.every(({row},i)=>!i||row.top>=rows[i-1].row.bottom-1),widthFits:el.scrollWidth<=el.clientWidth+1};
    });
    assert.deepEqual(measurements,{rowFit:true,nonOverlap:true,widthFits:true},"Profile row geometry "+width);
  }
  for(const width of [320,393,1440]){
    await okPage.setViewportSize({width,height:852});
    await okPage.locator("#aryCompactSwitch").click();
    assert.equal(await okPage.locator("#aryCompactSwitch").getAttribute("aria-expanded"),"true");
    assert.equal(await okPage.locator("#aryAccountSheet").isVisible(),true);
    assert.equal(await okPage.locator("#arySheetCurrent").isVisible(),true);
    assert.equal(await okPage.locator("#arySheetName").innerText(),"Social QA");
    assert.equal(await okPage.locator("#arySheetPackage").innerText(),"Free");
    assert.equal(await okPage.locator("#aryAccountSheet .ary-sheet-check").count(),1);
    assert.equal(await okPage.locator("#aryProfileSocial").isVisible(),false,"Providers require explicit Add account");
    assert.match(await okPage.locator("#aryCompactSwitchHint").innerText(),/3 akun tambahan/);
    await okPage.locator("#aryAccountSheet").evaluate(async el=>{await Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{})))});
    assert.ok(await okPage.locator("#aryAccountSheet").evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1&&el.scrollWidth<=el.clientWidth+1}),"Sheet fits viewport "+width);
    if(width===393&&process.env.ARYANZZ_SHEET_SCREENSHOTS)await okPage.screenshot({path:process.env.ARYANZZ_SHEET_SCREENSHOTS+"/account-current.png"});
    await okPage.locator("#arySheetAdd").click();
    if(width===393&&process.env.ARYANZZ_SHEET_SCREENSHOTS)await okPage.screenshot({path:process.env.ARYANZZ_SHEET_SCREENSHOTS+"/account-providers.png"});
    assert.equal(await okPage.locator("#arySheetTitle").innerText(),"Tambahkan akun");
    assert.equal(await okPage.locator("#arySheetCurrent").isVisible(),false);
    assert.equal(await okPage.locator("#aryProfileSocial").isVisible(),true);
    assert.equal(await okPage.locator("#aryProfileSocial [data-social-provider=twitch]").isVisible(),false);
    await okPage.locator("#arySheetBack").click();
    assert.equal(await okPage.locator("#arySheetCurrent").isVisible(),true);
    await okPage.keyboard.press("Escape");
    await okPage.locator("#aryAccountSheet").waitFor({state:"hidden"});
    await okPage.waitForFunction(()=>!history.state?.aryProfileSheet);
    assert.equal(await okPage.locator("#aryCompactSwitch").getAttribute("aria-expanded"),"false");
    assert.equal(await okPage.locator("#aryCompactName").innerText(),"Social QA","No logout when opening or closing account selector.");
    assert.equal(sheetStarts,0,"No OAuth request until provider button clicked.");
  }
  await okPage.setViewportSize({width:393,height:852});
  await okPage.locator("#aryCompactAdd").click();assert.equal(await okPage.locator("#aryProfileSocial").isVisible(),true);
  await okPage.goBack();await okPage.locator("#aryAccountSheet").waitFor({state:"hidden"});assert.equal(new URL(okPage.url()).pathname,"/tools/my-profile");
  returnedPackage={status:"active",tier:"pro",planName:"Pro",expiresAt:Date.now()+60000};
  await okPage.evaluate(()=>window.dispatchEvent(new Event("aryanzz:membership-updated")));
  await okPage.waitForFunction(()=>document.getElementById("aryCompactMembershipStatus")?.textContent==="Pro");
  await okPage.locator("#aryCompactSwitch").click();assert.equal(await okPage.locator("#arySheetPackage").innerText(),"Pro");
  let releaseMembership;holdMembership=new Promise(r=>{releaseMembership=r});returnedMember="OTHER-ACCOUNT";
  await okPage.evaluate(()=>window.dispatchEvent(new Event("aryanzz:membership-updated")));
  assert.equal(await okPage.locator("#arySheetPackage").innerText(),"Memeriksa paket…");
  releaseMembership();holdMembership=null;
  await okPage.waitForFunction(()=>document.getElementById("arySheetPackage")?.textContent==="Status belum tersedia");
  await okPage.locator("#arySheetClose").click();await okPage.waitForFunction(()=>!history.state?.aryProfileSheet);
  returnedMember="ARY-ABCDEFG123";
  await okPage.reload();await okPage.waitForFunction(()=>document.getElementById("aryCompactName")?.textContent==="Social QA");
  await okPage.locator("#aryCompactAdd").click();await okPage.locator("#aryProfileSocial [data-social-provider=gitlab]").click();
  await okPage.locator("#arySheetStatus").filter({hasText:"Metode masuk ini belum aktif."}).waitFor();
  assert.equal(await okPage.locator("#aryAccountSheet").isVisible(),true);
  sheetReject=false;await okPage.locator("#aryProfileSocial [data-social-provider=gitlab]").click();
  await okPage.getByRole("heading",{name:"GitLab fixture destination"}).waitFor();
  assert.equal(sheetStarts,2);
  console.log("PASS account selector 320/393/1440, explicit provider stage, Escape and Back, verified current account only, paid/mismatched/pending status and retryable provider failure.");
  await okContext.close();
  const weakContext=await browser.newContext({viewport:{width:320,height:852},isMobile:true,hasTouch:true});
  await weakContext.route(/\/(auth-profile-v1|auth-gate)\.css$/,route=>route.abort());
  await weakContext.route("**/api/auth/config",route=>route.fulfill({json:{ok:true,ready:true,registrationReady:true,publicAccess:true,socialProviders:{google:false,github:false,discord:false,gitlab:false,twitch:false,bitbucket:false,azure:false}}}));
  await weakContext.route("**/api/auth/me",route=>route.fulfill({json:{ok:true,user:{id:"ARY-ABCDEFG123",role:"member",fullName:"Weak profile fixture",age:25}}}));
  let weakRelease;const weakWait=new Promise(r=>{weakRelease=r});
  await weakContext.route("**/api/membership/me",async route=>{await weakWait;return route.fulfill({status:503,json:{ok:false}});});
  const weakPage=await weakContext.newPage();
  await weakPage.goto(base+"/tools/my-profile");await weakPage.waitForFunction(()=>document.querySelector("#aryCompactName")?.textContent==="Weak profile fixture");
  await weakPage.locator("#aryCompactSwitch").click();assert.equal(await weakPage.locator("#arySheetPackage").innerText(),"Memeriksa paket…");
  weakRelease();await weakPage.waitForFunction(()=>document.getElementById("arySheetPackage")?.textContent==="Status belum tersedia");
  await weakPage.locator("#arySheetAdd").click();assert.equal(await weakPage.locator("#arySheetUnavailable").isVisible(),true);
  assert.equal(await weakPage.locator("#aryProfileSocial button:visible").count(),0);
  await weakPage.locator("#arySheetClose").click();await weakContext.close();
  console.log("PASS weak-network sheet: CSS unavailable, membership 503, no provider configuration and no fake plan.");
  // Two distinct server-authenticated profiles in the same browser. The
  // provider callback is simulated, but the app's actual navigation, server
  // session display, remembered-list storage, and reauth controls run normally.
  const rememberContext=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true});
  const people={
    google:{id:"ARY-REMEMBER01",fullName:"Akun Satu",email:"alice@sample.test",role:"member",age:25,socialProvider:"google",rememberedProfileKey:"a".repeat(64)},
    gitlab:{id:"ARY-REMEMBER02",fullName:"Akun Dua",email:"bravo@fixture.test",role:"member",age:27,socialProvider:"gitlab",rememberedProfileKey:"b".repeat(64)}
  };
  let activeProvider="google",allowGoogle=true,rememberStarts=[],logoutGuest=false;
  const activePerson=()=>logoutGuest?{id:"ARY-GUESTTEST1",fullName:"Guest fixture",role:"guest",guest:true}:people[activeProvider];
  await rememberContext.route("**/api/auth/config",route=>route.fulfill({json:{ok:true,ready:true,registrationReady:true,socialProviders:{google:allowGoogle,gitlab:true,github:false,discord:false,azure:false,twitch:false,bitbucket:false}}}));
  await rememberContext.route("**/api/auth/me",route=>route.fulfill({json:{ok:true,user:activePerson()}}));
  await rememberContext.route("**/api/auth/guest/bootstrap",route=>route.fulfill({json:{ok:true,user:activePerson()}}));
  await rememberContext.route("**/api/membership/me",route=>route.fulfill({json:{ok:true,user:{id:activePerson().id},membership:activeProvider==="google"?{status:"active",tier:"pro",planName:"Pro",expiresAt:Date.now()+30000}:{status:"free",tier:"free"}}}));
  await rememberContext.route("**/api/auth/social/start",route=>{
    const data=route.request().postDataJSON();
    assert.equal(data.intent,"login");assert.ok(Object.hasOwn(people,data.provider));
    rememberStarts.push(data.provider);
    return route.fulfill({json:{ok:true,url:"https://pvyronpfhuirngqvmuhy.supabase.co/auth/v1/authorize?provider="+data.provider}});
  });
  await rememberContext.route("https://pvyronpfhuirngqvmuhy.supabase.co/**",route=>{
    const provider=new URL(route.request().url()).searchParams.get("provider");assert.ok(Object.hasOwn(people,provider));activeProvider=provider;logoutGuest=false;
    return route.fulfill({status:302,headers:{location:base+"/tools/my-profile?social=success"},body:""});
  });
  const rp=await rememberContext.newPage();
  await rp.goto(base+"/tools/my-profile?social=success");
  await rp.waitForFunction(()=>document.querySelector("#aryCompactName")?.textContent==="Akun Satu"&&document.querySelector("#aryCompactMembershipStatus")?.textContent==="Pro");
  await rp.locator("#aryCompactSwitch").click();
  assert.equal(await rp.locator("#arySheetRemembered").isVisible(),false);
  await rp.locator("#arySheetAdd").click();await rp.locator("#aryProfileSocial [data-social-provider=gitlab]").click();
  await rp.waitForFunction(()=>document.querySelector("#aryCompactName")?.textContent==="Akun Dua"&&document.querySelector("#aryCompactMembershipStatus")?.textContent==="Free");
  for(const width of [320,393,1440]){
    await rp.setViewportSize({width,height:852});
    await rp.locator("#aryCompactSwitch").click();
    assert.equal(await rp.locator("#arySheetName").innerText(),"Akun Dua");assert.equal(await rp.locator("#arySheetPackage").innerText(),"Free");
    const saved=rp.locator(".ary-sheet-remembered-row");
    assert.equal(await saved.count(),1);assert.equal(await saved.locator("b").innerText(),"Akun Satu");
    assert.match(await saved.innerText(),/Masuk kembali · Google/);
    assert.match(await saved.innerText(),/a•••@s•••\.test/);
    assert.ok(!(await saved.innerText()).includes("Pro"),"Inactive rows never carry paid entitlement");
    assert.equal(await rp.locator("#aryAccountSheet .ary-sheet-check").count(),1);
    assert.ok(await rp.locator("#aryAccountSheet").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await rp.locator("#arySheetClose").click();await rp.waitForFunction(()=>!history.state?.aryProfileSheet);
  }
  const retained=await rp.evaluate(()=>JSON.parse(localStorage.getItem("aryanzz.profile.remembered.v1")));
  assert.equal(retained.length,2);
  assert.ok(retained.every(x=>Object.keys(x).sort().join(",")==="emailHint,key,name,provider"));
  assert.ok(!JSON.stringify(retained).includes(people.google.email)&&!JSON.stringify(retained).includes(people.gitlab.email)&&!JSON.stringify(retained).includes(people.google.id)&&!JSON.stringify(retained).includes("Pro")&&!JSON.stringify(retained).includes("age"),"Only minimal masked local hints retained.");
  await rp.reload();await rp.waitForFunction(()=>document.querySelector("#aryCompactName")?.textContent==="Akun Dua");
  allowGoogle=false;await rp.reload();await rp.waitForFunction(()=>document.querySelector("#aryCompactName")?.textContent==="Akun Dua");
  await rp.locator("#aryCompactSwitch").click();
  assert.equal(await rp.locator(".ary-sheet-reauth").isDisabled(),true,"Disabled provider stays disabled on remembered row");assert.match(await rp.locator(".ary-sheet-reauth").innerText(),/belum tersedia/);
  await rp.locator("#arySheetClose").click();await rp.waitForFunction(()=>!history.state?.aryProfileSheet);
  assert.deepEqual(rememberStarts,["gitlab"]);
  allowGoogle=true;await rp.reload();await rp.waitForFunction(()=>document.querySelector("#aryCompactName")?.textContent==="Akun Dua");
  await rp.locator("#aryCompactSwitch").click();await rp.locator(".ary-sheet-reauth").click();
  await rp.waitForFunction(()=>document.querySelector("#aryCompactName")?.textContent==="Akun Satu"&&document.querySelector("#aryCompactMembershipStatus")?.textContent==="Pro");
  assert.deepEqual(rememberStarts,["gitlab","google"]);
  await rp.locator("#aryCompactSwitch").click();
  assert.equal(await rp.locator(".ary-sheet-remembered-row b").innerText(),"Akun Dua");
  await rp.locator(".ary-sheet-forget").click();assert.equal(await rp.locator("#arySheetRemembered").isVisible(),false);
  assert.equal(await rp.locator("#arySheetName").innerText(),"Akun Satu");assert.equal(await rp.locator("#arySheetPackage").innerText(),"Pro");
  assert.deepEqual(rememberStarts,["gitlab","google"],"Forget sends no provider flow");
  await rp.locator("#arySheetClose").click();await rp.waitForFunction(()=>!history.state?.aryProfileSheet);
  await rp.reload();await rp.waitForFunction(()=>document.querySelector("#aryCompactName")?.textContent==="Akun Satu");
  await rp.locator("#aryCompactSwitch").click();assert.equal(await rp.locator("#arySheetRemembered").isVisible(),false);
  await rp.locator("#arySheetClose").click();await rp.waitForFunction(()=>!history.state?.aryProfileSheet);
  logoutGuest=true;await rp.reload();await rp.waitForFunction(()=>document.querySelector("#aryCompactProfile")?.dataset.mode==="guest");
  assert.equal(await rp.locator("#aryCompactSwitch").isVisible(),false);assert.equal(await rp.locator("#arySheetRemembered").isVisible(),false,"No account hints shown to ordinary guests");
  console.log("PASS remembered profiles: two verified callbacks, browser reload, masked local hints only, inactive provider gating, provider reauthentication, current package isolation and local forget without server deletion.");
  await rememberContext.close();
  const failContext=await browser.newContext({viewport:{width:320,height:852},isMobile:true,hasTouch:true});
  const failPage=await failContext.newPage();
  await failPage.goto(base+"/?social=provider");
  await failPage.getByText("Penyedia akun menolak proses masuk. Silakan coba lagi.",{exact:true}).last().waitFor();
  assert.equal(new URL(failPage.url()).pathname,"/tools/my-profile");
  assert.equal(new URL(failPage.url()).search,"");
  assert.equal(await failPage.locator("#aryCompactProfile").getAttribute("data-mode"),"guest");
  await failPage.goto(base+"/tools/my-profile?social=success");
  await failPage.getByText("Browser tidak membawa sesi awal yang cocok. Buka ARYANZZ di tab Chrome yang sama, lalu mulai masuk kembali dari Profil. Jangan pindah aplikasi atau mode Samaran.",{exact:true}).last().waitFor();
  assert.equal(await failPage.locator("#aryCompactProfile").getAttribute("data-mode"),"guest");
  assert.equal(await failPage.locator("#arySocialResult").getAttribute("role"),"alert");
  await failContext.close();
  const linkContext=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true});
  let linked=false;
  await linkContext.route("**/api/auth/me",r=>linked?r.fulfill({json:{ok:true,user:{id:"ARY-ABCDEFG123",role:"member",fullName:"Linked Browser QA",username:"linkedqa",googleConnected:true}}}):r.fulfill({status:401,json:{ok:false,code:"NOT_AUTHENTICATED"}}));
  await linkContext.route("**/api/auth/login",r=>{
    const body=r.request().postDataJSON();assert.equal(body.linkSocial,true);assert.equal(body.identifier,"");assert.equal(body.password,"OldPassword!2026");
    linked=true;return r.fulfill({json:{ok:true,linkedSocial:true,user:{id:"ARY-ABCDEFG123",role:"member",fullName:"Linked Browser QA",username:"linkedqa"}}});
  });
  const linkPage=await linkContext.newPage();await linkPage.goto(base+"/tools/my-profile?social=link_required");
  await linkPage.locator("#arySocialRecoveryActions").waitFor();
  assert.equal(await linkPage.locator("#aryAuthGate").isVisible(),false,"Paid recovery is a choice, not a forced password page");
  await linkPage.locator("#arySocialRecoveryActions button").filter({hasText:"Pulihkan paket lama"}).click();
  await linkPage.locator("#aryLoginSubmit").filter({hasText:"Hubungkan & masuk"}).waitFor();
  assert.equal(await linkPage.locator("#aryAuthTitle").innerText(),"Pulihkan paket lama");
  assert.equal(await linkPage.locator("#aryRecoveryGlyph").isVisible(),true);
  assert.equal(await linkPage.locator("#aryCreateSocialAccount").innerText(),"Lanjut tanpa memulihkan");
  assert.equal(await linkPage.locator("#aryCreateSocialAccount").isVisible(),true);
  assert.equal(await linkPage.locator("#aryLoginIdentifier").isVisible(),false);
  assert.equal(await linkPage.locator("#aryLoginPassword").isVisible(),true);
  await linkPage.reload();await linkPage.locator("#arySocialRecoveryActions").waitFor();
  assert.equal(await linkPage.locator("#aryAuthGate").isVisible(),false);
  await linkPage.locator("#arySocialRecoveryActions button").filter({hasText:"Pulihkan paket lama"}).click();
  await linkPage.locator("#aryLoginSubmit").filter({hasText:"Hubungkan & masuk"}).waitFor();
  await linkPage.locator("#aryLoginPassword").fill("OldPassword!2026");await linkPage.locator("#aryLoginSubmit").click();
  await linkPage.waitForFunction(()=>window.aryanzzAuthUser?.id==="ARY-ABCDEFG123");
  assert.equal(new URL(linkPage.url()).search,"");assert.equal(await linkPage.locator("#aryAuthGate").isVisible(),false);
  assert.equal(await linkPage.locator("#arySocialResult").count(),0,"Stale paid-recovery notice is gone after authenticated login.");
  assert.equal(await linkPage.locator("#arySocialRecoveryActions").count(),0);
  await linkContext.close();
  // A locally instrumented widget confirms the compact/full-width rendering
  // variant and that no login request is made without a challenge token.
  // We never ask a human or the real Turnstile service to solve anything.
  const captchaContext=await browser.newContext({viewport:{width:320,height:852},isMobile:true,hasTouch:true});
  await captchaContext.addInitScript(()=>{
    window.qaCaptchaRenders=[];
    window.turnstile={
      render(target,options){
        window.qaCaptchaRenders.push({size:options.size,action:options.action,width:target.clientWidth});
        const child=document.createElement("div");child.style.width=options.size==="compact"?"150px":"300px";child.style.height=options.size==="compact"?"140px":"65px";child.textContent="Local CAPTCHA placeholder";target.append(child);return "fixture-id";
      },remove(){},reset(){}
    };
  });
  await captchaContext.route("**/api/auth/config",route=>route.fulfill({json:{ok:true,ready:true,registrationReady:true,publicAccess:true,captchaRequired:true,captchaSiteKey:"fixture-only-site-key",socialProviders:{google:true,github:true,discord:true}}}));
  let captchaLoginCalls=0;
  await captchaContext.route("**/api/auth/login",route=>{captchaLoginCalls++;return route.fulfill({status:403,json:{ok:false,code:"LOGIN_CAPTCHA_REQUIRED"}});});
  const captchaPage=await captchaContext.newPage();
  await captchaPage.goto(base+"/tools/my-profile");
  await captchaPage.evaluate(()=>window.aryanzzAuthReady);
  assert.equal(await captchaPage.locator("#aryAccountOpen").isVisible(),false,"Ordinary profile never advertises legacy password recovery.");
  await captchaPage.goto(base+"/tools/my-profile?recover=legacy");await captchaPage.locator("#aryAccountOpen").waitFor();
  await captchaPage.evaluate(()=>window.aryanzzAuthReady);
  assert.equal(await captchaPage.evaluate(()=>window.qaCaptchaRenders.length),0,"No challenge in closed dialog");
  await captchaPage.locator("#aryAccountOpen").click();
  await captchaPage.waitForFunction(()=>window.qaCaptchaRenders.length===1);
  const narrow=await captchaPage.evaluate(()=>window.qaCaptchaRenders[0]);
  assert.equal(narrow.action,"aryanzz_login");assert.equal(narrow.size,"compact");assert(narrow.width>0&&narrow.width<300,"Compact widget for measured sub-300px card");
  await captchaPage.locator("#aryLoginIdentifier").fill("legacy.fixture");
  await captchaPage.locator("#aryLoginPassword").fill("CaptchaFixture!2026");
  await captchaPage.locator("#aryLoginSubmit").click();
  await captchaPage.locator("#aryAuthMessage").filter({hasText:"Selesaikan verifikasi keamanan terlebih dahulu."}).waitFor();
  assert.equal(captchaLoginCalls,0);
  await captchaPage.locator("#aryAuthClose").click();
  await captchaPage.setViewportSize({width:393,height:852});
  await captchaPage.locator("#aryAccountOpen").click();
  await captchaPage.waitForFunction(()=>window.qaCaptchaRenders.length===2);
  const phone=await captchaPage.evaluate(()=>window.qaCaptchaRenders[1]);
  assert.equal(phone.action,"aryanzz_login");assert(phone.width>0);
  assert.equal(phone.size,phone.width<300?"compact":"flexible","Choose widget configuration by real available card width, not viewport width");
  await captchaPage.locator("#aryAuthClose").click();
  await captchaPage.setViewportSize({width:1440,height:852});
  await captchaPage.locator("#aryAccountOpen").click();
  await captchaPage.waitForFunction(()=>window.qaCaptchaRenders.length===3);
  const desktop=await captchaPage.evaluate(()=>window.qaCaptchaRenders[2]);
  assert.equal(desktop.action,"aryanzz_login");assert(desktop.width>=300,"Wide recovery card can fit flexible Turnstile");
  assert.equal(desktop.size,"flexible");
  await captchaContext.close();
  console.log("PASS responsive CAPTCHA options, no accidental login without token; measured compact "+narrow.width+"px at 320, "+phone.size+" "+phone.width+"px at 393 and flexible "+desktop.width+"px on wide desktop (local widget fixture).");
  console.log("PASS password-only pending social link UI, reload and explicit submission.");
  console.log("PASS Profile callback routing: verified member persists after reload; legacy Home failure and missing session remain visible on Profile.");
  console.log("PASS Google button: login and signup, 320/393/1440 widths, direct OAuth navigation without filling password; concurrent social-provider clicks blocked; provider mocked.");
} finally {await browser?.close();await new Promise(resolve=>server.close(resolve));}
