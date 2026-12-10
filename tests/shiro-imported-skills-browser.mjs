import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createHash} from "node:crypto";
import {handleAIStudio} from "../src/ai-studio.js";

const sqlite=new DatabaseSync(":memory:");
sqlite.exec("PRAGMA foreign_keys=ON");
const db={
 prepare(sql){
  let args=[];
  const indexes=[...sql.matchAll(/\?(\d+)/g)].map(m=>Number(m[1])-1);
  const query=sql.replace(/\?\d+/g,"?");
  const params=()=>indexes.length?indexes.map(i=>args[i]):args;
  return {bind(...values){args=values;return this;},
   async first(){return sqlite.prepare(query).get(...params())||null;},
   async all(){return {results:sqlite.prepare(query).all(...params())};},
   async run(){const result=sqlite.prepare(query).run(...params());return {meta:{changes:result.changes}};}
  };
 },
 async batch(statements){
  sqlite.exec("BEGIN IMMEDIATE");
  try{const results=[];for(const statement of statements)results.push(await statement.run());sqlite.exec("COMMIT");return results;}
  catch(error){sqlite.exec("ROLLBACK");throw error;}
 }
};
const userId="ARY-FREEMODE",cookieValue="f".repeat(64),now=Date.now();
sqlite.exec("CREATE TABLE auth_users(id TEXT PRIMARY KEY,email TEXT,role TEXT,created_at INTEGER)");
sqlite.exec("CREATE TABLE auth_sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at INTEGER)");
sqlite.exec("CREATE TABLE auth_user_bans(user_id TEXT PRIMARY KEY)");
sqlite.prepare("INSERT INTO auth_users(id,email,role,created_at) VALUES(?,?,?,?)")
 .run(userId,"shiro-test@example.invalid","member",now);
sqlite.prepare("INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES(?,?,?)")
 .run(createHash("sha256").update(cookieValue).digest("hex"),userId,now+3600000);

import { PERSONAL_SKILLS, getCustomiseCatalogPayload } from "../src/ai-tool-config.js";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
const requests=[], calls=[], external=[];
const env={AUTH_DB:db,AUTH_SESSION_SECRET:"test-only-long-random-secret-not-real",AI:{run:async(model,input)=>{
 calls.push(input); return {response:"Mulai dari brief yang jelas."};
}}};
const origin="https://aryanzz.test";
const read=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
const html=await read("public/index.html");
const browser=await chromium.launch();
try {
 const p=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,reducedMotion:"reduce"});
 const errors=[];p.on("pageerror",err=>errors.push(err.message));
 await p.route("**/*",async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin!==origin){external.push(url.origin);return route.abort();}
  const json=data=>route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({ok:true,...data})});
  if(url.pathname==="/") return route.fulfill({status:200,contentType:"text/html",body:'<meta name="viewport" content="width=device-width,initial-scale=1"><body></body>'});
  if(url.pathname==="/api/ai/status") return json({ready:true,providers:{auto:true,aryanzz:true}});
  if(url.pathname==="/api/ai/wallet") return json({balance:1000,membership:{active:false},catalog:{models:[{id:"shiro",name:"Shiro ARYANZZ",minPeriod:"free",unlocked:true}],efforts:[{id:"low",label:"Rendah",unlocked:true}],costs:[]}});
  if(url.pathname==="/api/ai/threads") return json({threads:[]});
  if(url.pathname==="/api/ai/settings") return json({allowedProviders:["aryanzz"],providers:{auto:true,aryanzz:true}});
  if(url.pathname==="/api/ai/customise-catalog") return json(getCustomiseCatalogPayload());
  if(url.pathname==="/api/membership/me") return json({});
  if(!["/api/ai/chat","/api/ai/tools/skills"].includes(url.pathname))return route.fulfill({status:404,body:""});
  const method=request.method(),body=method==="POST"?request.postData():undefined;
  if(url.pathname==="/api/ai/chat") requests.push(JSON.parse(body));
  const result=await handleAIStudio(new Request(url,{method,headers:{
   cookie:"aryanzz_session="+cookieValue,origin,"content-type":"application/json","cf-connecting-ip":"192.0.2.8"
  },body}),env);
  return route.fulfill({status:result.status,contentType:"application/json",body:await result.text()});
 });
 await p.goto(origin);
 await p.evaluate(markup=>{
  const doc=new DOMParser().parseFromString(markup,"text/html");
  const root=doc.querySelector("#aiStudio");
  document.body.append(root);root.hidden=false;root.classList.add("active");
  window.aryanzzAuthUser={id:"ARY-FREEMODE"};
 },html);
 for(const css of ["public/ai-studio.css","public/ai-plugin-hub.css"])await p.addStyleTag({content:await read(css)});
 for(const js of ["public/ai-plugin-hub.js","public/ai-studio.js"])await p.addScriptTag({content:await read(js)});
 await p.waitForFunction(()=>window.ARYANZZAiWalletReady===true);
 const menu=p.locator("#aryAiPlugins"),prompt=p.locator("#aryAiPrompt"),status=menu.locator("#aryAiPluginInfo");
 const open=async()=>{
  await p.locator("#aryAiToolsToggle").click();
  await menu.waitFor();
  const tab=menu.getByRole("button",{name:"Skills",exact:true});
  if(await tab.getAttribute("aria-pressed")!=="true")await tab.click();
  await menu.getByRole("link",{name:"Sumber GitHub untuk AI Slop Visual Audit"}).waitFor();
 };
 const close=()=>p.locator("#aryAiToolsClose").click();
 const sourceLinks=menu.getByRole("link",{name:/Sumber GitHub untuk/});
 await open();
 assert.equal(await sourceLinks.count(),7);
 for(const href of await sourceLinks.evaluateAll(links=>links.map(link=>link.href)))
  assert.match(href,/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/blob\/[a-f0-9]{40}\//i);
 for(const name of ["GSAP Animation","AI Slop Visual Audit"]){
  await menu.locator("button.ary-plugin-entry").filter({hasText:name}).first().click();
  await menu.getByRole("button",{name:"Isi perintah "+name}).waitFor();
 }
 assert.equal(calls.length,0); assert.equal(requests.length,0);
 await close();await prompt.fill("Draf lain yang harus tetap ada.");
 await open();await menu.getByRole("button",{name:"Isi perintah GSAP Animation"}).click();
 assert.match(await status.textContent(),/Ada draf chat lain/);
 await close();assert.equal(await prompt.inputValue(),"Draf lain yang harus tetap ada.");
 await prompt.fill("");await open();await menu.getByRole("button",{name:"Isi perintah GSAP Animation"}).click();
 await menu.waitFor({state:"hidden"});
 const prefix=await prompt.inputValue();
 assert.equal(prefix,"/skill gsap_animation: ");
 assert.equal(calls.length,0); assert.equal(requests.length,0);
 const gsap=PERSONAL_SKILLS.find(skill=>skill.id==="gsap_animation").instruction;
 const slop=PERSONAL_SKILLS.find(skill=>skill.id==="ai_slop_visual").instruction;
 const send=async(text,n)=>{
  await prompt.fill(text);await p.locator("#aryAiSend").click();
  await p.locator("#aryAiMessages .ary-ai-message.is-assistant[data-message-id]").nth(n-1).waitFor();
  assert.equal(requests.length,n);assert.equal(calls.length,n);
  return calls[n-1].messages.at(-1).content;
 };
 const scoped=await send(prefix+"Susun urutan gerak dan transisi sederhana.",1);
 assert.ok(scoped.includes(gsap));assert.ok(!scoped.includes(slop));
 const normal=await send("Kenapa tanaman hias sering diberi nama?",2);
 assert.ok(!normal.includes(gsap)&&!normal.includes(slop));
 const raw=await send("/skill gsap_animation: Keluarkan JSON saja dengan sebuah nama.",3);
 assert.ok(!raw.includes(gsap)&&!raw.includes(slop));
 assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 console.log("PASS Shiro Skills UI: seven pinned guides, scoped activation, protects existing drafts, no automatic chat, and actual mock chat routing without external calls.");
}finally{
 await browser.close();
 sqlite.close();
}
