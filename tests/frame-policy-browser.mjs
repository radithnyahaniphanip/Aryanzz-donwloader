import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:"playwright");
import worker from "../src/index.js";
import {MembershipStore} from "../src/membership-store.js";
const frameCatalog=await(await new MembershipStore({storage:{}},{}).fetch(new Request("https://fixture.invalid/api/membership/catalog"))).json();

const assets=(path)=>readFileSync(new URL("../public/"+path,import.meta.url));
const origin="https://aryanzz.test";
const code='<!doctype html><html><body><p data-result>Localized preview</p><script>document.body.dataset.ran="1";try{void parent.document.title;}catch{document.body.dataset.isolated="1";}</script></body></html>';
const html=assets("index.html").toString()
 .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,"")
 .replace("</head>",["workspace-layout.js","workspace-navigation.js","apk-source-parser.js","ai-preview-runtime.js","code-to-apk.js","auth-gate.js","ai-studio.js","music-finder-players.js","v25.js","membership-ui.js"].map(file=>'<script defer src="/'+file+'"></script>').join("")+"</head>");
const env={ASSETS:{async fetch(request){
 const path=new URL(request.url).pathname;
 if(path==="/")return new Response(html,{headers:{"content-type":"text/html; charset=utf-8"}});
 const extension=path.split(".").pop();
 const type={js:"text/javascript",css:"text/css",svg:"image/svg+xml",webmanifest:"application/manifest+json"}[extension];
 if(!type)return new Response(null,{status:404});
 try{return new Response(assets(path.slice(1)),{headers:{"content-type":type}});}catch{return new Response(null,{status:404});}
}}};
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:"chrome"}),args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 const page=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,serviceWorkers:"block"});
 page.setDefaultTimeout(6000);
 await page.addInitScript(()=>{
  window.manualLocationCalls=0;
  window.aryanzzGuestReady=Promise.resolve();
  const coords={latitude:-6.2,longitude:106.8,accuracy:9};
  localStorage.setItem("aryanzz.device.location.v26",JSON.stringify({...coords,at:Date.now()}));
  localStorage.setItem("aryanzz.apk.sourceDraft.v2",'<!doctype html><html><body>Saved preview fixture</body></html>');
  Object.defineProperty(navigator,"permissions",{value:{query:async()=>({state:"granted",addEventListener(){}})}});
  Object.defineProperty(navigator,"geolocation",{value:{getCurrentPosition(callback){
   window.manualLocationCalls++;callback({coords});
  }}});
 });
 const attempted=[], fixtures=[];
 await page.route("**/*",async route=>{
  const url=new URL(route.request().url()), path=url.pathname;
  if(url.origin===origin){
   if(path.startsWith("/api/")){
    const body={ok:true,...({
      "/api/auth/config":{loginReady:true,registrationReady:true,captchaRequired:true,captchaSiteKey:"isolated-test-key"},
      "/api/ai/status":{ready:true,providers:{auto:true,aryanzz:true}},
      "/api/ai/wallet":{balance:100,membership:{active:false}},
      "/api/ai/threads":{threads:[{id:"local-preview",title:"Fixture preview"}]},
      "/api/membership/catalog":frameCatalog,
      "/api/membership/me":{membership:{tier:"pro",status:"active"}},
      "/api/search":{results:[{url:"https://www.youtube.com/watch?v=aqz-KE-bpKQ",title:"Local media candidate"}]},
      "/api/ai/thread":{thread:{id:"local-preview"},messages:[{role:"assistant",id:"fixture-code",content:code}]}
    }[path]||{})};
    return route.fulfill({json:body});
   }
   const response=await worker.fetch(new Request(url),env);
   return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
  }
  attempted.push(url.origin);
  if(url.origin==="https://challenges.cloudflare.com"&&path==="/turnstile/v0/api.js"){
   fixtures.push("turnstile-script");
   return route.fulfill({contentType:"text/javascript",body:'window.turnstile={render(target){const frame=document.createElement("iframe");frame.title="Verification widget fixture";frame.src="https://challenges.cloudflare.com/qa-fixture";target.append(frame);return "fixture-widget";},remove(){}};'});
  }
  if(url.origin==="https://challenges.cloudflare.com"&&path==="/qa-fixture"){
   fixtures.push("turnstile-frame");
   return route.fulfill({contentType:"text/html",body:"<p>Local verification widget fixture</p>"});
  }
  if(url.origin==="https://www.youtube-nocookie.com"&&path==="/qa-fixture"){
   fixtures.push("official-player");
   return route.fulfill({contentType:"text/html",body:"<p>Local approved player fixture</p>"});
  }
  if(url.origin==="https://www.youtube-nocookie.com"&&path==="/embed/aqz-KE-bpKQ"){
   return route.fulfill({contentType:"text/html",body:"<p>Local YouTube player fixture</p>"});
  }
  if(url.origin==="https://open.spotify.com"&&path==="/embed/track/1234567890123456789012"){
   return route.fulfill({contentType:"text/html",body:"<p>Local Spotify player fixture</p>"});
  }
  if(url.origin==="https://www.openstreetmap.org"&&path==="/export/embed.html"){
   assert.equal(url.searchParams.get("marker"),"-6.2,106.8");
   return route.fulfill({contentType:"text/html",body:"<p>Local saved map fixture</p>"});
  }
  return route.abort();
 });
 await page.goto(origin+"/");
 assert.equal(await page.locator("iframe").count(),0,"No iframe placeholder runs on a fresh home, even with a saved preview and previously granted test location");
 assert.equal(await page.evaluate(()=>window.manualLocationCalls),0);
 assert.equal(attempted.filter(origin=>origin==="https://www.openstreetmap.org").length,0);
 await page.evaluate(()=>window.aryanzzShowPanel("profile"));
 await page.locator("#profile.active").waitFor();
 await page.waitForFunction(()=>!!window.ARYANZZAccount?.open);
 await page.evaluate(()=>window.ARYANZZAccount.open("login"));
 await page.frameLocator("#aryLoginCaptcha iframe").getByText("Local verification widget fixture").waitFor();
 assert(fixtures.includes("turnstile-script")&&fixtures.includes("turnstile-frame"));
 console.log("PASS real sign-in UI initialized the isolated Turnstile widget");
 await page.locator("#aryAuthClose").tap();
 await page.evaluate(()=>window.aryanzzShowPanel("aiStudio"));
 await page.locator("#aryAiThreads button[title='Fixture preview']").evaluate(el=>el.click());
 await page.getByRole("button",{name:"▶ Preview",exact:true}).tap();
 const shiro=page.frameLocator("#aryAiPreviewFrame");
 await shiro.locator("body[data-ran='1'][data-isolated='1']").getByText("Localized preview").waitFor();
 const sandbox="allow-scripts allow-pointer-lock allow-modals allow-forms";
 assert.equal(await page.locator("#aryAiPreviewFrame").getAttribute("sandbox"),sandbox);
 console.log("PASS Shiro sandboxed local preview");
 await page.locator("#aryAiPreviewClose").tap();
 assert.equal(await page.locator("#aryAiPreviewFrame").count(),0);
 await page.evaluate(()=>window.aryanzzShowPanel("codeToApk"));
 await page.frameLocator("#aryApkPreview").getByText("Saved preview fixture").waitFor();
 await page.locator("#aryApkSource").fill(code);
 await page.locator("#aryApkPreviewBtn").tap();
 await page.frameLocator("#aryApkPreview").locator("body[data-ran='1'][data-isolated='1']").getByText("Localized preview").waitFor();
 await page.locator("#aryApkExpand").tap();
 await page.frameLocator("#aryApkPreviewFull").locator("body[data-ran='1'][data-isolated='1']").getByText("Localized preview").waitFor();
 for(const id of ["#aryApkPreview","#aryApkPreviewFull"])assert.equal(await page.locator(id).getAttribute("sandbox"),sandbox);
 console.log("PASS Code to APK inline and expanded sandbox previews");
 await page.locator("#aryApkClosePreview").tap();
 assert.equal(await page.locator("#aryApkPreviewFull").count(),0);
 await page.waitForFunction(()=>window.ARYANZZMembership?.canAccess("pro")===true);
 await page.evaluate(()=>window.aryanzzShowPanel("musicFinder"));
 assert.equal(await page.locator("#aryApkPreview").count(),0);
 assert.equal(await page.locator("#musicYoutubeFrame,#musicSpotifyFrame").count(),0);
 await page.evaluate(()=>window.ARYANZZMusicPlayers.search("Local media candidate"));
 await page.getByRole("button",{name:"▶ Putar di sini",exact:true}).tap();
 await page.frameLocator("#musicYoutubeFrame").getByText("Local YouTube player fixture").waitFor();
 await page.locator("#musicYoutubeClose").tap();
 assert.equal(await page.locator("#musicYoutubeFrame").count(),0);
 await page.locator("#musicSpotifyLink").fill("https://open.spotify.com/track/1234567890123456789012");
 await page.locator("#musicSpotifyPlay").tap();
 await page.frameLocator("#musicSpotifyFrame").getByText("Local Spotify player fixture").waitFor();
 assert.equal(await page.locator("#musicSpotifyFrame").getAttribute("allow"),"autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture");
 await page.locator("#musicSpotifyLink").fill("Not a link");
 await page.locator("#musicSpotifyPlay").tap();
 assert.equal(await page.locator("#musicSpotifyFrame").count(),0);
 await page.evaluate(()=>window.aryanzzShowPanel("profile"));
 assert.equal(await page.locator("#deviceMapFrame").count(),0);
 // Compact Profile deliberately removed the legacy device section.
 // The safe current behavior is that the old location controls remain
 // hidden and even a previously granted permission never mounts a map.
 for(const id of ["#deviceShowSavedLocation","#deviceRemoveLocation","#deviceGetLocation"])
  assert.equal(await page.locator(id).isVisible(),false,id+" must not reappear in compact Profile");
 assert.equal(await page.locator("#deviceMapFrame").count(),0);
 assert.equal(await page.evaluate(()=>window.manualLocationCalls),0);
 assert.equal(attempted.filter(origin=>origin==="https://www.openstreetmap.org").length,0);
 console.log("PASS approved media and sandbox frames mount only on intended actions; compact profile never mounts the retired location panel or accesses location");
 await page.evaluate(()=>{
  window.framePolicyViolations=[];
  document.addEventListener("securitypolicyviolation",event=>window.framePolicyViolations.push([event.effectiveDirective,event.blockedURI]));
  for(const [id,src] of [["allowed-frame-fixture","https://www.youtube-nocookie.com/qa-fixture"],["blocked-frame-fixture","https://example.invalid/"]]){
   const frame=document.createElement("iframe");frame.id=id;frame.src=src;document.body.append(frame);
  }
 });
 await page.frameLocator("#allowed-frame-fixture").getByText("Local approved player fixture").waitFor();
 await page.waitForFunction(()=>window.framePolicyViolations.some(item=>item[0]==="frame-src"&&item[1].startsWith("https://example.invalid")));
 assert(!attempted.includes("https://example.invalid"),"blocked frame never starts a network request");
 assert(fixtures.includes("official-player"));
 console.log("PASS mobile Chromium: Shiro/Code to APK sandboxed srcdoc run locally; official media and Turnstile origins can initialize controlled fixture frames; unlisted external origin blocked before network.");
}finally{await browser.close();}
