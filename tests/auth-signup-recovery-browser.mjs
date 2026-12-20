import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { handleAuthRequest } from "../src/auth.js";

const { chromium } = await import(process.env.ARYANZZ_TAP_PLAYWRIGHT || "playwright");
const db = new DatabaseSync(":memory:");
db.exec("PRAGMA foreign_keys=ON");
const d1 = { prepare(sql) {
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
    const allowed = { "/auth-gate.js":"text/javascript", "/guest-access.js":"text/javascript","/auth-gate.css":"text/css" };
    if (allowed[path]) { res.writeHead(200, {"content-type":allowed[path]}); res.end(pub(path.slice(1))); return; }
    if (path !== "/") { res.writeHead(404).end(); return; }
    res.writeHead(200, {"content-type":"text/html; charset=utf-8"});
    res.end('<!doctype html><meta name="viewport" content="width=device-width"><link href="/auth-gate.css" rel="stylesheet"><button id="aryAccountOpen">Masuk / Daftar</button><button id="accountLogout" hidden>Keluar</button><output id="profileRandomId"></output>'+panel+'<script defer src="/auth-gate.js"></script><script defer src="/guest-access.js"></script>');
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
  // The public downloader is guest-first; signup is opened explicitly from the account control.
  await page.locator("#aryAccountOpen").tap();
  await page.locator('#aryAuthTabs [data-auth-mode="register"]').tap();
  await page.waitForFunction(() => /^ARY-[A-Z0-9]{10}$/.test(document.querySelector("#aryRegAssignedId")?.value));
  const id = await page.locator("#aryRegAssignedId").inputValue();
  for(const [node,value] of [["aryRegName","Isolated Browser QA"],["aryRegPassword",pass],["aryRegPasswordConfirm",pass]])
    await page.locator("#"+node).fill(value);
  await page.locator("#aryRegisterSubmit").tap();
  await auth("member");
  assert.equal(await page.evaluate(()=>window.aryanzzAuthUser.id),id);
  assert((await context.cookies()).some(c=>c.name==="aryanzz_session"&&c.secure&&c.httpOnly));
  await page.locator("#accountLogout").tap();
  await page.waitForFunction(()=>!window.aryanzzAuthUser||window.aryanzzAuthUser.role!=="member");
  await page.reload();
  await page.evaluate(()=>window.aryanzzGuestReady);
  await page.locator("#aryAccountOpen").tap();
  await page.locator('#aryAuthTabs [data-auth-mode="register"]').tap();
  await noticed(/Masuk dengan ID dan password akunmu/);
  await page.locator("#aryLoginForm").waitFor();
  assert.equal(await page.locator("#aryRegisterForm").isVisible(),false);
  assert.equal(await page.locator("#aryLoginIdentifier").inputValue(),"");
  await page.locator("#aryForgotPassword").tap();
  await page.locator("#aryResetStartForm").waitFor();
  await page.evaluate(()=>window.ARYANZZAccount.open("login"));
  await page.locator("#aryLoginIdentifier").fill(id);
  await page.locator("#aryLoginPassword").fill(pass);
  await page.locator("#aryLoginSubmit").tap();
  await auth("member");
  assert.equal(await page.evaluate(()=>window.aryanzzAuthUser.id),id);
  assert.equal(trail.filter(row=>row.path.endsWith("/claim")).length,1);
  assert(trail.some(row=>row.code==="ACCOUNT_LOGIN_REQUIRED"&&row.status===401));
  assert(trail.some(row=>row.path.endsWith("/login")&&row.status===200));
  console.log("PASS 393px touch Chromium with isolated D1: auto ID, one signup, HttpOnly/Secure session, logout, bound Daftar → Masuk/reset, actual login with same ID");
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
  db.close();
}
