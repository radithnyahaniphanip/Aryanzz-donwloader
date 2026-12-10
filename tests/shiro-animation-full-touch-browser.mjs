import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { chromium } from "playwright";

const read = name => readFile(new URL("../" + name, import.meta.url), "utf8");
const html = await read("public/index.html");
const traffic = [], stream = [], writes = [];
const firstThread = "11111111-1111-1111-1111-111111111111";
const replyPlan = (duration, mode = "4d") => JSON.stringify({ mode, shape:"square", color:"#a08fed", motion:"slide", direction:"left", duration });
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  if(req.method==="POST" && !["/api/auth/guest/bootstrap"].includes(path))writes.push(path);
  const json = body => { res.writeHead(200, { "content-type":"application/json" }); res.end(JSON.stringify({ ok:true, ...body })); };
  if (path === "/") {
    res.writeHead(200, { "content-type":"text/html; charset=utf-8" });
    // Full release HTML and styles; scripts are started explicitly so unrelated APIs cannot run.
    res.end(html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,"").replaceAll("__ARYANZZ_VERSION__","touch-fixture"));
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
  } else if (path === "/api/ai/status") json({ready:true,providers:{auto:true,aryanzz:true,anthropic:true},videoEnabled:true,localVisualOnly:false});
  else if (path === "/api/ai/wallet") json({balance:100,membership:{active:false}});
  else if (path === "/api/ai/threads") json({threads:[]});
  else if (path === "/api/ai/settings") json({allowedProviders:["aryanzz"],providers:{auto:true,aryanzz:true}});
  else if (path === "/api/auth/guest/bootstrap" || path === "/api/membership/me") json({});
  else if (/\.(css|png|webp|jpg|jpeg|svg|woff2?|ico|webmanifest)$/i.test(path)) {
    const pub = resolve("public"), file = resolve(pub, "." + path);
    if (!file.startsWith(pub + sep)) { res.writeHead(404); res.end(); return; }
    try {
      const type = {css:"text/css",svg:"image/svg+xml",png:"image/png",webp:"image/webp",jpg:"image/jpeg",jpeg:"image/jpeg",woff2:"font/woff2",woff:"font/woff",ico:"image/x-icon",webmanifest:"application/manifest+json"}[path.split(".").pop().toLowerCase()];
      const bytes = await readFile(file);
      res.writeHead(200,{"content-type":type});res.end(bytes);
    }catch{res.writeHead(404);res.end();}
  } else { res.writeHead(404);res.end(); }
});
await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch(process.env.SHIRO_CHROME_CHANNEL ? {channel:process.env.SHIRO_CHROME_CHANNEL} : {});
try {
  const p = await browser.newPage({ viewport:{width:393,height:852}, isMobile:true, hasTouch:true, reducedMotion:"reduce" });
  const errors = [], offOrigin = [];
  p.on("pageerror",e => errors.push(e.message));
  await p.route("**/*", route => {
    if (!route.request().url().startsWith(origin + "/")) { offOrigin.push(route.request().url()); return route.abort(); }
    return route.continue();
  });
  await p.goto(origin + "/?open=shiro", {waitUntil:"load"});
  for (const src of ["public/workspace-navigation.js","public/text-protection.js","public/ai-auto-artifacts.js","public/ai-composer-plus.js","public/shiro-animation.js","public/ai-studio.js"]) {
    await p.addScriptTag({content:await read(src)});
  }
  await p.locator("#aiStudio.active").waitFor();
  assert.equal(await p.locator("#shiroMotion").evaluate(dialog => getComputedStyle(dialog).position), "fixed");
  assert.ok(await p.locator('link[href^="/ai-studio.css"]').evaluate(link => !!link.sheet),"Shiro stylesheet loaded in complete site layout");
  await p.waitForFunction(() => window.ARYANZZAiWalletReady === true && document.querySelector("#aryAiStatus").textContent.includes("Siap"));
  const composer = p.locator("#aryAiPrompt"), form = p.locator("#aryAiForm");
  const dialog = p.getByRole("dialog",{name:"Studio Animasi Shiro"});
  const offers = p.getByRole("button",{name:"Pakai rencana di Animasi"});
  const terminal = n => p.locator('#aryAiMessages [data-message-id="answer-' + n + '"]');
  const waitStream = async n => {
    for (let i = 0; i < 80 && stream.length < n; i++) await new Promise(resolve => setTimeout(resolve,50));
    assert.equal(stream.length,n);
    return stream[n-1];
  };
  const activate = async (element, label) => {
    try { await element.tap({timeout:6000}); }
    catch (error) {
      const geometry = await element.evaluate(el => {
        const rect = el.getBoundingClientRect(), x=rect.x+rect.width/2, y=rect.y+rect.height/2;
        const hit = document.elementFromPoint(x,y), view=window.visualViewport, modal=el.closest("dialog");
        return { target:el.outerHTML.slice(0,180), rect:rect.toJSON(), hit:hit?.outerHTML.slice(0,180),
          visual:[view.width,view.height,view.offsetLeft,view.offsetTop,view.scale],
          pageScroll:[window.scrollX,window.scrollY], modal:modal?[modal.scrollTop,modal.clientHeight,modal.scrollHeight]:null };
      });
      console.error("TOUCH " + label + " " + JSON.stringify(geometry));
      throw error;
    }
  };
  const stage = async (text) => {
    await composer.fill("");
    await activate(p.locator("#aryAiComposerPlus"));
    await activate(p.locator("#aryAiPlusAnimation"));
    await dialog.getByRole("textbox",{name:"Ide animasi"}).fill(text);
    if (!(await dialog.getByRole("button",{name:"Isi chat untuk minta rencana JSON"}).isVisible()))
      await activate(dialog.getByText("Rencana animasi dari chat",{exact:true}));
    await activate(dialog.getByRole("button",{name:"Isi chat untuk minta rencana JSON"}),"scene request " + text);
    await dialog.waitFor({state:"hidden"});
    assert.match(await composer.inputValue(),/^Jawab langsung di chat dengan satu objek JSON valid/);
  };
  const send = () => activate(p.locator("#aryAiSend"));
  const apply = async (n,duration) => {
    await activate(terminal(n).getByRole("button",{name:"Pakai rencana di Animasi"}));
    await dialog.waitFor();
    assert.equal(await dialog.getByRole("slider").getAttribute("max"),String(duration));
    const close = dialog.getByRole("button",{name:"Tutup Studio Animasi"});
    if(n===1){
      const hit = await close.evaluate(el => { const r=el.getBoundingClientRect(); return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el; });
      assert.equal(hit,true,"mobile Close button center must be reachable");
    }
    await activate(close,"close " + n);
    await dialog.waitFor({state:"hidden"});
  };

  // Send the user's exact example through the full composer on a non-member fixture.
  const pickMode=async kind=>{
   await activate(p.locator("#aryAiModeTrigger"),"open real mode menu");
   await activate(p.locator('[data-ai-mode="'+kind+'"]'),"select "+kind);
   assert.equal(await p.locator("#aryAiMode").inputValue(),kind);
  };
  await pickMode("video");
  const paid="buatkan video animasi horror 3D dengan audio";
  await composer.fill(paid);await send();
  assert.match(await p.locator("#aryAiStatus").textContent(),/Draf belum dikirim.*membership/);
  assert.equal(await composer.inputValue(),paid);
  assert.equal(await p.locator("#aryAiMessages").getByText(paid,{exact:true}).count(),0);
  assert.deepEqual(writes,[]);
  const tooLong="buatkan video animasi horror 3D durasi 61 detik";
  await composer.fill(tooLong);await send();
  assert.match(await p.locator("#aryAiStatus").textContent(),/2–60 detik per file/);
  assert.equal(await composer.inputValue(),tooLong);
  assert.deepEqual(writes,[]);
  const exact = "buatkan video animasi horror 3D 15 detik";
  await composer.fill(exact);
  assert.match(await p.locator("#aryAiCost").textContent(),/0 Credits · animasi lokal/);
  await send();
  await dialog.waitFor();
  assert.equal(await dialog.getByRole("textbox",{name:"Ide animasi"}).inputValue(),exact);
  assert.equal(await dialog.getByRole("slider").getAttribute("max"),"15");
  const horrorCanvas=dialog.locator("canvas");
  assert.ok(await horrorCanvas.isVisible());
  assert.match(await dialog.locator("[data-status]").textContent(),/Lorong horor 3D siap.*bayangan berjalan/);
  const start=await horrorCanvas.evaluate(c=>c.toDataURL());
  const end=await dialog.getByRole("slider").evaluate(n=>{
   n.value="1.7";n.dispatchEvent(new Event("input",{bubbles:true}));
   return n.closest("dialog").querySelector("canvas").toDataURL();
  });
  assert.notEqual(start,end);
  assert.equal(await p.locator("#aryAiMessages").getByText(exact,{exact:true}).count(),1);
  assert.equal(await p.locator("#aryAiMessages").getByText(/membership/i).count(),0);
  assert.deepEqual(writes,[]);
  const durationControl=dialog.getByRole("combobox",{name:"Durasi klip"});
  assert.equal(await durationControl.locator("option").count(),4);
  await durationControl.selectOption("30");
  assert.equal(await dialog.getByRole("slider").getAttribute("max"),"30");
  await durationControl.selectOption("");
  assert.equal(await dialog.getByRole("slider").getAttribute("max"),"15");
  const mp4 = dialog.getByRole("button",{name:"Buat file MP4"});
  if(process.env.SHIRO_REQUIRE_MP4){
   await p.evaluate(()=>{
    const Native=window.MediaRecorder;
    window.MediaRecorder=class extends Native{
     constructor(stream,options){
      super(stream,options);
      const seen=window.shTestRecorder={requested:options.mimeType,afterConstructor:this.mimeType,chunks:[]};
      this.addEventListener("start",()=>seen.afterStart=this.mimeType);
      this.addEventListener("dataavailable",async e=>seen.chunks.push([e.data.size,e.data.type,[...new Uint8Array(await e.data.slice(0,64).arrayBuffer())]]));
      this.addEventListener("error",e=>seen.error=e.error?.message);
      this.addEventListener("stop",()=>seen.afterStop=this.mimeType);
     }
    };
   });
   await activate(mp4,"start true MP4 export");
   const link=dialog.getByRole("link",{name:"Unduh MP4"});
   try{await link.waitFor({timeout:26000});}catch(error){
    console.error("MP4 fixture diagnostic",await dialog.locator("[data-export-status]").textContent(),await dialog.evaluate(d=>({open:d.open,visibility:document.visibilityState,actual:window.shTestRecorder||null})));
    throw error;
   }
   const received=p.waitForEvent("download");
   await activate(link,"download true MP4");
   const transfer=await received;
   assert.equal(transfer.suggestedFilename(),"Animasi-Shiro.mp4");
   const path=await transfer.path();
   const probe=JSON.parse(execFileSync("ffprobe",["-v","error","-count_frames","-show_streams","-show_format","-of","json",path],{encoding:"utf8"}));
   assert.match(probe.format.format_name,/\bmp4\b/);
   assert.equal(probe.streams.length,1);
   assert.equal(probe.streams[0].codec_name,"h264");
   assert.deepEqual([probe.streams[0].width,probe.streams[0].height],[480,270]);
   assert.ok(Number(probe.streams[0].nb_read_frames)>100);
   assert.ok(Number(probe.format.duration)>14&&Number(probe.format.duration)<16.5);
   const frames=execFileSync("ffmpeg",["-v","error","-i",path,"-an","-f","framemd5","-"],{encoding:"utf8"});
   assert.ok(new Set(frames.split("\n").filter(l=>/^\d/.test(l)).map(l=>l.split(",").at(-1).trim())).size>8);
   console.log("PASS real mobile UI MP4: 480×270 silent H.264, changed FFmpeg-decoded frames, duration",probe.format.duration);
  }
  if(process.env.SHIRO_REQUIRE_MP4){
   await durationControl.selectOption("60");
   const timeline60=dialog.getByRole("slider");
   assert.equal(await timeline60.getAttribute("max"),"60");
   await activate(mp4,"start 60-second textured corridor export");
   await dialog.locator("[data-export-status]").filter({hasText:/5 \/ 60 dtk/}).waitFor({timeout:18000});
   const link=dialog.getByRole("link",{name:"Unduh MP4"});
   await link.waitFor({timeout:75000});
   const received=p.waitForEvent("download");
   await activate(link,"download 60-second MP4");
   const download=await received;
   assert.equal(download.suggestedFilename(),"Animasi-Shiro.mp4");
   const path=await download.path();
   const probe=JSON.parse(execFileSync("ffprobe",["-v","error","-count_frames","-show_streams","-show_format","-of","json",path],{encoding:"utf8"}));
   assert.match(probe.format.format_name,/\bmp4\b/);
   assert.equal(probe.streams.length,1);
   assert.equal(probe.streams[0].codec_name,"h264");
   assert.ok(Number(probe.format.duration)>58.5&&Number(probe.format.duration)<62);
   assert.ok(Number(probe.streams[0].nb_read_frames)>400);
   const lateFrames=execFileSync("ffmpeg",["-v","error","-ss","53","-i",path,"-an","-f","framemd5","-"],{encoding:"utf8"});
   assert.ok(new Set(lateFrames.split("\n").filter(l=>/^\d/.test(l)).map(l=>l.split(",").at(-1).trim())).size>10);
   console.log("PASS real 60-second textured corridor H.264 export, changing FFmpeg-decoded frames after 53s:",probe.format.duration);
  }
  await p.evaluate(()=>{
   const native=window.MediaRecorder.isTypeSupported.bind(window.MediaRecorder);
   window.MediaRecorder.isTypeSupported=type=>!type.startsWith("video/mp4")&&native(type);
  });
  await activate(dialog.getByRole("button",{name:"Buat pratinjau"}),"check WebM fallback");
  assert.equal(await mp4.count(),0);
  assert.ok(await dialog.getByRole("button",{name:"Buat file WebM"}).isVisible());
  assert.deepEqual(writes,[]);
  assert.equal(await p.evaluate(()=>window.ARYANZZShiroMotionBridge.localPromptMode("buatkan video animasi 2D sinematik dengan audio")),"");
  assert.equal(await p.evaluate(()=>window.ARYANZZShiroMotionBridge.localPromptMode("bagaimana cara buat animasi 2D?")),"");
  await activate(dialog.getByRole("button",{name:"Tutup Studio Animasi"}),"close direct local result");
  await dialog.waitFor({state:"hidden"});

  await pickMode("chat");
  for(const unsupported of [
   "buatkan animasi 2D 9:16 selama 6 detik, harimau berlari dari banjir",
   "buatkan animasi 2D dengan karakter dan suara hujan",
   "buatkan animasi 2D kucing lari"
  ]){
   await composer.fill(unsupported);
   assert.match(await p.locator("#aryAiCost").textContent(),/periksa detail/);
   await send();
   await p.locator("#aryAiStatus").filter({hasText:/Draf belum dikirim/}).waitFor({state:"visible"});
   assert.equal(await composer.inputValue(),unsupported);
   assert.equal(await dialog.isVisible(),false);
   assert.equal(await p.locator("#aryAiMessages").getByText(unsupported,{exact:true}).count(),0);
   assert.deepEqual(writes,[]);
   assert.equal(traffic.length,0);
  }
  await composer.fill("buatkan animasi 2D: bintang biru meluncur ke kiri selama 6 detik");
  await send();
  await dialog.waitFor();
  assert.equal(await dialog.getByRole("slider").getAttribute("max"),"6");
  await activate(dialog.getByRole("button",{name:"Tutup Studio Animasi"}),"close explicit shape preview");
  await dialog.waitFor({state:"hidden"});
  console.log("PASS unsupported animation briefs retain original draft and do not open renderer or charge; simple explicit shape still renders.");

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

  assert.equal(traffic.length,2);
  assert.deepEqual(errors, []);
  console.log("PASS complete Shiro mobile layout: actual open=shiro entry, two touch request/Send/reply-apply/close cycles and independent plan identity.");
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
