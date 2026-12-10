import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const read = name => readFile(new URL("../" + name, import.meta.url), "utf8");
const html = await read("public/index.html");
const traffic = [], stream = [];
const firstThread = "11111111-1111-1111-1111-111111111111";
const replyPlan = (duration, mode = "4d") => JSON.stringify({ mode, shape:"square", color:"#a08fed", motion:"slide", direction:"left", duration });
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  const json = body => { res.writeHead(200, { "content-type":"application/json" }); res.end(JSON.stringify({ ok:true, ...body })); };
  if (path === "/") {
    res.writeHead(200, { "content-type":"text/html; charset=utf-8" });
    res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><body></body>');
  } else if (path === "/api/ai/chat" && req.method === "POST") {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    const request = JSON.parse(Buffer.concat(chunks));
    traffic.push(request);
    res.writeHead(200, { "content-type":"application/x-ndjson", "cache-control":"no-store" });
    const line = event => res.write(JSON.stringify(event) + "\n");
    line({ type:"delta", text:replyPlan(4) });
    const number = stream.length + 1;
    stream.push({
      request,
      finish(content, patch = {}) {
        line({type:"done", data: {ok:true, threadId:request.threadId || firstThread, userMessageId:"user-" + number,
          message:{role:"assistant",id:"answer-" + number,content},credits:100,...patch}});
        res.end();
      }
    });
  } else if (path === "/api/ai/status") json({ready:true,providers:{auto:true,aryanzz:true,anthropic:true},videoEnabled:true});
  else if (path === "/api/ai/wallet") json({balance:100,membership:{active:false}});
  else if (path === "/api/ai/threads") json({threads:[]});
  else if (path === "/api/ai/settings") json({allowedProviders:["aryanzz"],providers:{auto:true,aryanzz:true}});
  else if (path === "/api/auth/guest/bootstrap" || path === "/api/membership/me") json({});
  else { res.writeHead(404);res.end(); }
});
await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch();
try {
  const p = await browser.newPage({ viewport:{width:393,height:852}, isMobile:true, hasTouch:true, reducedMotion:"reduce" });
  const errors = [], offOrigin = [];
  p.on("pageerror",e => errors.push(e.message));
  await p.route("**/*", route => {
    if (!route.request().url().startsWith(origin + "/")) { offOrigin.push(route.request().url()); return route.abort(); }
    return route.continue();
  });
  await p.goto(origin);
  await p.evaluate(markup => {
    const doc = new DOMParser().parseFromString(markup,"text/html");
    const root = doc.querySelector("#aiStudio");
    document.body.append(root);
    root.hidden=false; root.classList.add("active");
  },html);
  await p.addStyleTag({ content:await read("public/ai-studio.css") });
  await p.addStyleTag({ content:await read("public/shiro-animation.css") });
  for (const src of ["public/ai-auto-artifacts.js","public/ai-composer-plus.js","public/shiro-animation.js","public/ai-studio.js"]) {
    await p.addScriptTag({content:await read(src)});
  }
  await p.waitForFunction(() => window.ARYANZZAiWalletReady === true && document.querySelector("#aryAiStatus").textContent.includes("Siap"));
  const composer = p.locator("#aryAiPrompt"), form = p.locator("#aryAiForm");
  const dialog = p.getByRole("dialog",{name:"Studio Animasi Shiro"});
  const offers = p.getByRole("button",{name:"Pakai rencana di Animasi"});
  const terminal = n => p.locator('#aryAiMessages [data-message-id="answer-' + n + '"]');
  const waitStream = async n => {
    for (let i = 0; i < 80 && stream.length < n; i++) await new Promise(resolve => setTimeout(resolve,50));
    if(stream.length!==n)console.error("SEND FIXTURE",await p.evaluate(()=>({status:document.querySelector("#aryAiStatus").textContent,focused:document.activeElement.id,prompt:document.querySelector("#aryAiPrompt").value.slice(0,75),disabled:document.querySelector("#aryAiSend").disabled})));
    assert.equal(stream.length,n);
    return stream[n-1];
  };
  const activate = async element => { await element.focus(); await p.keyboard.press("Enter"); };
  const stage = async (text) => {
    await composer.fill("");
    await activate(p.locator("#aryAiComposerPlus"));
    const animation = p.locator("#aryAiPlusAnimation");
    await animation.waitFor({state:"visible"});
    await activate(animation);
    await dialog.getByRole("textbox",{name:"Ide animasi"}).fill(text);
    if (!(await dialog.getByRole("button",{name:"Isi chat untuk minta rencana JSON"}).isVisible()))
      await activate(dialog.getByText("Rencana animasi dari chat",{exact:true}));
    await activate(dialog.getByRole("button",{name:"Isi chat untuk minta rencana JSON"}));
    await dialog.waitFor({state:"hidden"});
    await p.waitForFunction(() => document.activeElement.id === "aryAiPrompt");
    assert.match(await composer.inputValue(),/^Jawab langsung di chat dengan satu objek JSON valid/);
  };
  const send = async () => {
    await p.waitForFunction(() => !document.querySelector("#aryAiSend").disabled);
    // The application provides this trusted shortcut on the focused composer.
    // Actual touch Send is independently exercised against the full layout.
    await composer.press("Control+Enter");
  };
  const apply = async (n,duration) => {
    await activate(terminal(n).getByRole("button",{name:"Pakai rencana di Animasi"}));
    await dialog.waitFor();
    assert.equal(await dialog.getByRole("slider").getAttribute("max"),String(duration));
    const close = dialog.getByRole("button",{name:"Tutup Studio Animasi"});
    if(n===1){
      const hit = await close.evaluate(el => { const r=el.getBoundingClientRect(); return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el; });
      assert.equal(hit,true,"mobile Close button center must be reachable");
    }
    // Hidden alone can precede the native close event and our focus restoration.
    // Observe that completion before starting the next keyboard sequence.
    await dialog.evaluate(el => {
      delete el.dataset.terminalCloseObserved;
      el.addEventListener("close", () => { el.dataset.terminalCloseObserved = "yes"; }, {once:true});
    });
    await p.keyboard.press("Escape");
    await dialog.waitFor({state:"hidden"});
    await p.waitForFunction(() => document.getElementById("shiroMotion").dataset.terminalCloseObserved === "yes"
      && document.activeElement?.id === "aryAiComposerPlus");
  };

  await stage("4D Klip pertama");
  assert.equal(traffic.length,0);
  await form.evaluate(node => node.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true})));
  assert.match(await p.locator("#aryAiStatus").textContent(),/Kirim sendiri/);
  assert.equal(traffic.length,0);
  await send();
  const one = await waitStream(1);
  assert.equal(one.request.provider,"auto");
  assert.equal(one.request.scenePlan,true);
  assert.equal(one.request.file,undefined);
  await p.locator(".ary-ai-live-reply").waitFor();
  assert.equal(await offers.count(),0);
  one.finish(replyPlan(7));
  await terminal(1).waitFor();
  await apply(1,7); // Terminal payload differs from valid JSON in untrusted delta.

  await stage("2D Klip kedua"); await send();
  const two = await waitStream(2); assert.equal(two.request.threadId,firstThread);
  two.finish(replyPlan(13,"2d")); await terminal(2).waitFor();
  assert.equal(await offers.count(),2);
  await apply(2,13); await apply(1,7); // Earlier card keeps its own immutable result.

  await stage("Klip dengan balasan prosa"); await send();
  (await waitStream(3)).finish("Tidak ada rencana JSON untuk pertanyaan ini.");
  await terminal(3).waitFor(); assert.equal(await offers.count(),2);

  await stage("Klip dengan balasan file"); await send();
  (await waitStream(4)).finish(replyPlan(10),{partial:true});
  await terminal(4).waitFor(); assert.equal(await offers.count(),2);

  await stage("Klip dengan JSON di luar skema"); await send();
  (await waitStream(5)).finish(replyPlan(100));
  await terminal(5).waitFor(); assert.equal(await offers.count(),2);

  await composer.fill("Pertanyaan biasa tanpa menu animasi."); await send();
  const ordinary=await waitStream(6);assert.equal(ordinary.request.scenePlan,undefined);
  ordinary.finish(replyPlan(11));
  await terminal(6).waitFor(); assert.equal(await offers.count(),2);

  await stage("Klip dari percakapan lama"); await send();
  const older = await waitStream(7);
  await activate(p.locator("#aryAiNewTop"));
  assert.equal(await offers.count(),0);
  older.finish(replyPlan(12));
  await p.locator("#aryAiSend").waitFor();
  await p.waitForFunction(() => !document.querySelector("#aryAiSend").disabled);
  assert.equal(await terminal(7).count(),0);
  assert.equal(await offers.count(),0);
  assert.equal(traffic.length,7);
  assert.deepEqual(offOrigin, []);
  assert.deepEqual(errors, []);
  console.log("PASS actual Shiro composer and NDJSON: trusted Send, terminal-only offer, per-card plan identity, partial/prose/ordinary/stale isolation, no external API.");
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
