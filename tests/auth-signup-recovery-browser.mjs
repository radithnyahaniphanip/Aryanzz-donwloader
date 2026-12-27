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
const env = { AUTH_DB:d1, AUTH_SESSION_SECRET:"d".repeat(64), ARYANZZ_D1_SCHEMA_BOOTSTRAP:"enabled" };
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
const ownerFixture = '<section id="toolsArea"><article id="owner" class="ary-owner-v2 active"><div class="ary-owner2-admin"><input class="field"></div></article></section>';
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
    const allowed = { "/auth-gate.js":"text/javascript", "/guest-access.js":"text/javascript", ...Object.fromEntries(testedStyles.map(path=>["/"+path,"text/css"])) };
    if (allowed[path]) { res.writeHead(200, {"content-type":allowed[path]}); res.end(pub(path.slice(1))); return; }
    if (path !== "/" && path !== "/tools/my-profile") { res.writeHead(404).end(); return; }
    res.writeHead(200, {"content-type":"text/html; charset=utf-8"});
    res.end('<!doctype html><html data-ary-ui="glass"><meta name="viewport" content="width=device-width">'+styleLinks+profileFixture+ownerFixture+qrFixture+shiroFixture+panel+'<script defer src="/auth-gate.js"></script><script defer src="/guest-access.js"></script>');
  } catch(error) { console.error(error); res.writeHead(500).end(); }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch({executablePath:process.env.ARYANZZ_TAP_CHROME||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
  const context = await browser.newContext({viewport:{width:393,height:852}, isMobile:true, hasTouch:true});
  await context.route("**/*", route => new URL(route.request().url()).hostname==="127.0.0.1" ? route.continue() : route.abort());
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const pass = "BrowserQA!2026Safe";
  const noticed = text=>page.locator("#aryAuthMessage").filter({hasText:text}).waitFor();
  const auth = role => page.waitForFunction(role => window.aryanzzAuthUser?.role===role,role);
  await page.locator("#aryCompactProfile").waitFor();
  await page.evaluate(()=>window.ARYANZZAccount.close());
  assert.equal(await page.locator("#aryCompactName").textContent(),"Selamat datang");
  assert.equal(await page.locator("#aryAccountOpen").isVisible(),false);
  assert.equal(await page.locator(".ary-profile-jump-nav").count(),0);
  assert.equal(await page.locator("#profileBanner").isVisible(),false);
  assert.equal(await page.locator("#profileName").isVisible(),false);
  for(const width of [320,360,393,430,1440]){
    await page.setViewportSize({width,height:852});
    assert(await page.locator("#aryCompactProfile").evaluate(el=>el.scrollWidth<=el.clientWidth+1),"Compact profile no overflow at "+width);
  }
  await page.setViewportSize({width:393,height:852});
  if(process.env.ARYANZZ_QA_SCREENSHOTS)await page.screenshot({path:process.env.ARYANZZ_QA_SCREENSHOTS+"/profile-guest.png"});
  await page.goto(`http://127.0.0.1:${server.address().port}/tools/my-profile?recover=legacy`);
  await page.locator("#aryAccountOpen").waitFor({state:"visible"});
  await page.locator("#aryAccountOpen").tap();assert.equal(await page.locator("#aryAuthTabs").isVisible(),false,"Old-account recovery hides signup/login tabs");
  assert.equal(await page.locator("#aryAuthTitle").innerText(),"Pulihkan akun lama");
  assert.equal(await page.locator("#aryRecoveryGlyph").isVisible(),true);
  assert.equal(await page.locator(".ary-auth-aside .g-sculpture").isVisible(),false);
  assert.equal(await page.locator(".ary-auth-brand b").isVisible(),false);
  assert.equal(await page.locator("#aryLoginIdentifier").isVisible(),true);
  assert.equal(await page.locator("#aryLoginPassword").getAttribute("type"),"password");
  assert.equal(await page.locator("#aryForgotPassword").isVisible(),true);
  for(const width of [320,360,390,1440]){
    await page.setViewportSize({width,height:852});
    await page.waitForFunction(()=>document.getAnimations().filter(a=>a.playState==="running"&&a.effect?.target?.closest("#aryAuthGate")).length===0);
    const layout=await page.locator("#aryAuthGate .ary-auth-shell").evaluate(el=>{
      const r=el.getBoundingClientRect(),glyph=el.querySelector("#aryRecoveryGlyph").getBoundingClientRect(),close=el.querySelector("#aryAuthClose").getBoundingClientRect();
      return {fits:r.left>=-1&&r.right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1,centered:Math.abs(r.x+r.width/2-innerWidth/2)<2,visualCentered:Math.abs(glyph.x+glyph.width/2-r.x-r.width/2)<2,accessibleClose:close.width>=38&&close.height>=38&&close.right<=r.right};
    });
    assert.deepEqual(layout,{fits:true,centered:true,visualCentered:true,accessibleClose:true},"Recovery centered and fits "+width);
  }
  await page.setViewportSize({width:320,height:852});
  await page.emulateMedia({reducedMotion:"reduce"});
  assert.equal(await page.locator("#aryAuthGate .ary-auth-shell").evaluate(el=>getComputedStyle(el).animationName),"none");
  assert.equal(await page.locator("#aryRecoveryGlyph").evaluate(el=>getComputedStyle(el).animationName),"none");
  await page.locator("#aryLoginPassword").fill("PasswordFixture!2026");
  await page.locator("#aryLoginEye").tap();assert.equal(await page.locator("#aryLoginPassword").getAttribute("type"),"text");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#aryAuthGate").isVisible(),false);
  assert.equal(await page.locator("#aryAccountOpen").evaluate(el=>document.activeElement===el),true);
  await page.locator("#aryAccountOpen").tap();
  assert.equal(await page.locator("#aryLoginPassword").inputValue(),"");
  assert.equal(await page.locator("#aryLoginPassword").getAttribute("type"),"password");
  await page.locator("#aryForgotPassword").tap();
  assert.equal(await page.locator("#aryResetStartForm").isVisible(),true);
  assert.equal(await page.locator("#aryAuthTitle").innerText(),"Atur ulang password");
  assert.equal(await page.locator("#aryResetEmail").isVisible(),true);
  assert.equal(await page.locator("#aryResetEmailHint").isVisible(),true);
  await page.locator("#aryBackToLogin").tap();
  assert.equal(await page.locator("#aryAuthTitle").innerText(),"Pulihkan akun lama");
  await page.evaluate(()=>window.aryanzzGuestReady);
  const guestId=await page.evaluate(()=>window.aryanzzAuthUser?.id);
  assert.match(guestId,/^ARY-[A-Z0-9]{10}$/);
  const memberCount=db.prepare("SELECT COUNT(*) n FROM auth_users WHERE role='member'").get().n;
  await page.locator("#aryLoginIdentifier").fill(guestId);await page.locator("#aryLoginPassword").fill("Fixture!2026");
  await page.locator("#aryLoginSubmit").tap();
  await noticed(/ID pengunjung bukan akun lama/);
  assert.equal(await page.locator("#aryRegisterForm").isVisible(),false,"Guest login cannot open signup from the dedicated legacy recovery route");
  assert.equal(db.prepare("SELECT COUNT(*) n FROM auth_users WHERE role='member'").get().n,memberCount,"Recovery route cannot activate a guest or grant account rights");
  await page.evaluate(()=>window.ARYANZZAccount.open("register"));
  assert.equal(await page.locator("#aryRegisterForm").isVisible(),false,"Even explicit register mode remains recovery-only on this route");
  await page.locator("#aryAuthClose").tap();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(()=>window.aryanzzGuestReady);
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.setViewportSize({width:393,height:852});
  console.log("PASS compact Recovery centered at 320/360/390/1440, keyboard close/restore, reduced motion, password conceal/clear and reset navigation.");
  await page.evaluate(()=>window.ARYANZZAccount.open("register"));
  await page.waitForFunction(() => /^ARY-[A-Z0-9]{10}$/.test(document.querySelector("#aryRegAssignedId")?.value));
  const paint = (selector, prop) => page.locator(selector).first().evaluate((el, prop) => getComputedStyle(el)[prop], prop);
  for (const legacy of [false, true]) {
    await page.evaluate(legacy => { if(legacy) document.body.dataset.theme = "light"; else delete document.body.dataset.theme; }, legacy);
    await page.evaluate(() => { document.body.dataset.view = "owner"; });
    assert.equal(await paint("#aryAuthTabs", "backgroundColor"), "rgba(23, 20, 27, 0.533)");
    assert.equal(await paint("#aryRegName", "backgroundColor"), "rgba(25, 22, 30, 0.53)");
    assert.equal(await paint(".ary-account-danger-zone", "backgroundColor"), "rgb(76, 69, 78)");
    assert.equal(await paint(".ary-account-danger-zone p", "color"), "rgb(255, 200, 206)");
    assert.equal(await paint(".ary-owner2-admin .field", "backgroundColor"), "rgb(61, 57, 65)");
    assert.equal(await paint("#shiroDevelopmentNotice button", "backgroundColor"), "rgb(96, 78, 81)");
    assert.equal(await paint(".ary-membership-qr", "backgroundColor"), "rgb(255, 255, 255)");
  }
  await page.evaluate(()=>{ delete document.body.dataset.theme; delete document.body.dataset.view; });
  console.log("PASS Glass account/panel paints with fresh and legacy themes; preserved white QR; versioned CSS and autofill rule");
  if(process.env.ARYANZZ_QA_SCREENSHOTS)await page.screenshot({path:process.env.ARYANZZ_QA_SCREENSHOTS+"/signup.png"});
  const id = await page.locator("#aryRegAssignedId").inputValue();
  assert.equal(await page.locator("#aryRegAssignedIdWrap").isVisible(),false);
  assert.equal(await page.locator(".ary-auth-aside .g-sculpture").count(),1);
  for(const [node,value] of [["aryRegName","Isolated Browser QA"],["aryRegUsername","qa.glass"],["aryRegPassword",pass],["aryRegPasswordConfirm",pass]])
    await page.locator("#"+node).fill(value);
  await page.locator("#aryRegisterSubmit").tap();
  await auth("member");
  assert.equal(await page.evaluate(()=>window.aryanzzAuthUser.username),"qa.glass");
  assert.equal(await page.evaluate(()=>window.aryanzzAuthUser.id),id);
  assert((await context.cookies()).some(c=>c.name==="aryanzz_session"&&c.secure&&c.httpOnly));
  assert.equal(await page.locator("#aryCompactName").textContent(),"Isolated Browser QA");
  assert.equal(await page.locator("#aryCompactHandle").textContent(),"@qa.glass");
  assert.equal(await page.locator("#aryAccountOpen").isVisible(),false);
  if(process.env.ARYANZZ_QA_SCREENSHOTS)await page.screenshot({path:process.env.ARYANZZ_QA_SCREENSHOTS+"/profile-member.png"});
  await page.locator("#aryCompactSecurity summary").tap();
  await page.locator("#accountLogout").tap();
  await page.waitForFunction(()=>!window.aryanzzAuthUser||window.aryanzzAuthUser.role!=="member");
  await page.reload();
  await page.evaluate(()=>window.aryanzzGuestReady);
  await page.evaluate(()=>window.ARYANZZAccount.open("register"));
  await noticed(/Daftar akun baru di perangkat ini/);
  assert.equal(await page.locator("#aryRegisterForm").isVisible(),true,"Previously registered browser must not force the Login tab");
  assert.equal(await page.locator("#aryLoginForm").isVisible(),false);
  const secondPass="BrowserSecondQA!2026";
  for(const [node,value] of [["aryRegName","Isolated Second QA"],["aryRegUsername","qa.second"],["aryRegPassword",secondPass],["aryRegPasswordConfirm",secondPass]])await page.locator("#"+node).fill(value);
  await page.locator("#aryRegisterSubmit").tap();await auth("member");
  const secondId=await page.evaluate(()=>window.aryanzzAuthUser.id);assert.notEqual(secondId,id);
  assert.equal(db.prepare("SELECT role FROM auth_users WHERE id=?").get(id).role,"member","Old registered account remains intact.");
  await page.locator("#aryCompactSecurity summary").tap();await page.locator("#accountLogout").tap();
  await page.waitForFunction(()=>!window.aryanzzAuthUser||window.aryanzzAuthUser.role!=="member");
  await page.evaluate(()=>window.ARYANZZAccount.open("login"));
  assert.equal(await page.locator("#aryLoginIdentifier").inputValue(),"");
  await page.locator("#aryForgotPassword").tap();
  await page.locator("#aryResetStartForm").waitFor();
  await page.evaluate(()=>window.ARYANZZAccount.open("login"));
  await page.locator("#aryLoginIdentifier").fill("qa.glass");
  await page.locator("#aryLoginPassword").fill(pass);
  await page.locator("#aryLoginSubmit").tap();
  await auth("member");
  assert.equal(await page.evaluate(()=>window.aryanzzAuthUser.id),id);
  assert.equal(trail.filter(row=>row.path.endsWith("/claim")).length,2);
  assert(trail.some(row=>row.path.endsWith("/guest/new")&&row.status===200));
  assert(trail.some(row=>row.code==="ACCOUNT_LOGIN_REQUIRED"&&row.status===401));
  assert(trail.some(row=>row.path.endsWith("/login")&&row.status===200));
  console.log("PASS 393px touch Chromium with isolated D1: auto ID, one signup, HttpOnly/Secure session, logout, new registration remains on Daftar, fresh account, preserved old ID, password account switch");
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
  db.close();
}
