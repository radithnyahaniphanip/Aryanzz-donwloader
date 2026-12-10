import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium} from "playwright";
import worker from "../src/index.js";

const assets=(path)=>readFileSync(new URL("../public/"+path,import.meta.url));
const origin="https://aryanzz.test";
const code='<!doctype html><html><body><p data-result>Localized preview</p><script>document.body.dataset.ran="1";try{void parent.document.title;}catch{document.body.dataset.isolated="1";}</script></body></html>';
const html=assets("index.html").toString()
 .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,"")
 .replace("</head>",["workspace-navigation.js","apk-source-parser.js","ai-preview-runtime.js","code-to-apk.js","auth-gate.js","ai-studio.js"].map(file=>'<script defer src="/'+file+'"></script>').join("")+"</head>");
const env={ASSETS:{async fetch(request){
 const path=new URL(request.url).pathname;
 if(path==="/")return new Response(html,{headers:{"content-type":"text/html; charset=utf-8"}});
 const extension=path.split(".").pop();
 const type={js:"text/javascript",css:"text/css",svg:"image/svg+xml",webmanifest:"application/manifest+json"}[extension];
 if(!type)return new Response(null,{status:404});
 try{return new Response(assets(path.slice(1)),{headers:{"content-type":type}});}catch{return new Response(null,{status:404});}
}}};
const browser=await chromium.launch({channel:"chrome",args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 const page=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,serviceWorkers:"block"});
 page.setDefaultTimeout(6000);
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
  return route.abort();
 });
 await page.goto(origin+"/");
 assert.equal(await page.locator("#aryLoginCaptcha iframe").count(),0,"no Turnstile frame until account form opened");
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
 console.log("PASS Shiro sandboxed local preview");
 await page.locator("#aryAiPreviewClose").tap();
 await page.evaluate(()=>window.aryanzzShowPanel("codeToApk"));
 await page.locator("#aryApkSource").fill(code);
 await page.locator("#aryApkPreviewBtn").tap();
 await page.frameLocator("#aryApkPreview").locator("body[data-ran='1'][data-isolated='1']").getByText("Localized preview").waitFor();
 await page.locator("#aryApkExpand").tap();
 await page.frameLocator("#aryApkPreviewFull").locator("body[data-ran='1'][data-isolated='1']").getByText("Localized preview").waitFor();
 console.log("PASS Code to APK inline and expanded sandbox previews");
 await page.locator("#aryApkClosePreview").tap();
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
