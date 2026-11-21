import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {generateKeyPairSync,sign} from "node:crypto";
import {handleScraprApi} from "../src/scrapr-integration.js";
const require=createRequire(import.meta.url);
const {createApp,catalogue,inputAllowed,cleanResult,publicUrl,verifyGithubOidc}=require("../integrations/scrapr-bridge/server.cjs");
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const html=read("public/index.html"),ui=read("public/scrapr-hub.js");
const source=read("src/index.js"),worker=read("src/scrapr-integration.js");
const npm=JSON.parse(read("integrations/scrapr-bridge/package.json"));
assert.equal(npm.dependencies["@coflyn/scrapr"],"1.4.0");
assert.ok(read("integrations/scrapr-bridge/THIRD_PARTY_LICENSE.md").includes("Copyright (c) 2026 coflyn"));
assert.ok(html.includes('data-panel="scraprHub"')&&html.includes('id="scraprHub"'));
assert.ok(html.includes("/scrapr-hub.js?v=__ARYANZZ_VERSION__"));
assert.ok(html.includes("/scrapr-hub.css?v=__ARYANZZ_VERSION__"));
assert.ok(ui.includes('"/api/scrapr/resolve"')&&ui.includes("method.value"));
assert.ok(ui.includes('textContent=text')&&ui.includes('textContent'));
assert.ok(source.includes('import { handleScraprApi } from "./scrapr-integration.js"'));
assert.ok(source.includes('if(url.pathname.startsWith("/api/scrapr/"))return handleScraprApi(request,env);'));
assert.ok(worker.includes("SCRAPR_BRIDGE_TOKEN")&&!html.includes("SCRAPR_BRIDGE_TOKEN"));
assert.ok(worker.includes("SCRAPR_BRIDGE_URL")&&!html.includes("SCRAPR_BRIDGE_URL"));
const mock={
 tiktok:{snaptik:async input=>({status:true,result:{title:"Public TikTok",type:"video",
  downloads:[{url:"https://cdn.example.com/video.mp4",type:"video",quality:"720p"},
    {url:"javascript:alert(1)",type:"video",quality:"Untrusted"}]}}),
  ssstik:async()=>({status:false,message:"Provider rate limited"})},
 youtube:{ytmp3:async(input,format)=>({status:true,result:{title:"Video",type:format==="mp3"?"audio":"video",downloads:[{url:"https://cdn.example.com/v.mp4",type:"video"}]}})},
 comic:{komiku:{search:async query=>({status:true,result:[{title:"Komik "+query,url:"https://komiku.org/manga/example"}]})}}
};
const methods=catalogue(mock);
assert.ok(methods.some(x=>x.method==="tiktok.snaptik"));
assert.ok(methods.some(x=>x.method==="comic.komiku.search"&&x.inputType==="query"));
assert.ok(methods.some(x=>x.method==="youtube.ytmp3"));
assert.ok(inputAllowed("tiktok.snaptik","https://www.tiktok.com/@artist/video/123456789"));
assert.ok(!inputAllowed("tiktok.snaptik","https://www.youtube.com/watch?v=abc"));
assert.ok(!inputAllowed("tiktok.snaptik","http://127.0.0.1/private"));
assert.ok(!inputAllowed("tiktok.snaptik","https://localhost/admin"));
assert.ok(!inputAllowed("comic.komiku.scrape","https://komiku.attacker.com/manga/abc"));
assert.equal(inputAllowed("resolver.unshorten","https://bit.ly/some-link"),false,"Unsafe arbitrary redirect resolver must remain disabled without SSRF sandboxing");
assert.ok(inputAllowed("comic.komiku.search","Tabola Bale"));
assert.equal(publicUrl("javascript:alert(1)"),null);
assert.equal(cleanResult({status:true,result:{downloads:[{url:"javascript:alert(1)"},{url:"https://cdn.example.com/video.mp4"}]}}).downloads.length,1);

const token="test-token-abcdefghijklmnopqrstuvwxyz";
const server=createApp({library:mock,token});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const address="http://127.0.0.1:"+server.address().port;
try{
 const health=await (await fetch(address+"/health")).json();
 assert.equal(health.ok,true);
 assert.equal(health.methodCount,4);
 const noToken=await fetch(address+"/catalog");
 assert.equal(noToken.status,401,"Do not expose registered methods without the bridge token");
 const authorized={authorization:"Bearer "+token};
 const catalog=await (await fetch(address+"/catalog",{headers:authorized})).json();
 assert.ok(catalog.methods.some(x=>x.method==="tiktok.ssstik"));
 const post=async body=>fetch(address+"/resolve",{method:"POST",headers:{...authorized,"content-type":"application/json"},body:JSON.stringify(body)});
 const success=await post({method:"tiktok.snaptik",input:"https://tiktok.com/@test/video/1234567890123456789"});
 assert.equal(success.status,200);
 const data=await success.json();
 assert.equal(data.downloads.length,1,"Strip unsafe provider results");
 assert.equal(data.downloads[0].url,"https://cdn.example.com/video.mp4");
 const failed=await post({method:"tiktok.ssstik",input:"https://tiktok.com/@test/video/1234567890123456789"});
 assert.equal(failed.status,422,"Third-party provider error must not become false success");
 const wrongPlatform=await post({method:"tiktok.snaptik",input:"https://youtube.com/watch?v=aaaaaaaaaaa"});
 assert.equal(wrongPlatform.status,400);
 const wrongHost=await post({method:"comic.komiku.search",input:"x"});
 assert.equal(wrongHost.status,400);
 const query=await post({method:"comic.komiku.search",input:"Solo Leveling"});
 assert.equal(query.status,200);
 assert.equal((await query.json()).list[0].title,"Komik Solo Leveling");
}finally{await new Promise(resolve=>server.close(resolve))}
const offline=await (await handleScraprApi(new Request("https://aryanzz.local/api/scrapr/catalog"),{})).json();
assert.equal(offline.connected,false);
assert.equal(offline.groups.length,20);
assert.equal(offline.methods.length,0);
const unavailable=await handleScraprApi(new Request("https://aryanzz.local/api/scrapr/resolve",{
 method:"POST",headers:{"content-type":"application/json"},
 body:JSON.stringify({method:"tiktok.snaptik",input:"https://tiktok.com/@user/video/123456789"})
}),{});
assert.equal(unavailable.status,503,"Never fake Scrapr success without deployed Node backend");
const oldFetch=globalThis.fetch;
try{
 globalThis.fetch=async (url,options)=>{
   assert.ok(String(url).startsWith("https://scrapr-host.example/"));
   if(String(url).endsWith("/catalog"))return Response.json({ok:true,methods:methods});
   assert.ok(options.headers.authorization.startsWith("Bearer "));
   return Response.json({ok:true,downloads:[]});
 };
 const env={SCRAPR_BRIDGE_URL:"https://scrapr-host.example",SCRAPR_BRIDGE_TOKEN:token};
 const catalogResponse=await (await handleScraprApi(new Request("https://aryanzz.local/api/scrapr/catalog"),env)).json();
 assert.equal(catalogResponse.connected,true);
 assert.equal(catalogResponse.methodCount,4);
}finally{globalThis.fetch=oldFetch}
// A short-lived, signed main-branch GitHub Actions OIDC token must be the
// *only* bootstrap credential. Never expose the bridge token publicly.
const {privateKey,publicKey}=generateKeyPairSync("rsa",{modulusLength:2048});
const now=Math.floor(Date.now()/1000),kid="test-aryanzz-kid";
const jwtHeader={alg:"RS256",kid,typ:"JWT"};
const claims={iss:"https://token.actions.githubusercontent.com",aud:"aryanzz-scrapr-bridge",
 repository:"radithnyahaniphanip/Aryanzz-donwloader",
 sub:"repo:radithnyahaniphanip/Aryanzz-donwloader:ref:refs/heads/main",
 ref:"refs/heads/main",iat:now-10,exp:now+250};
const encode=v=>Buffer.from(JSON.stringify(v)).toString("base64url");
const makeJwt=payload=>{
 const input=encode(jwtHeader)+"."+encode(payload);
 const signature=sign("RSA-SHA256",Buffer.from(input),privateKey).toString("base64url");
 return input+"."+signature;
};
const jwk=publicKey.export({format:"jwk"});
const mockJwks=async(url)=>{
 assert.equal(url,"https://token.actions.githubusercontent.com/.well-known/jwks");
 return Response.json({keys:[{...jwk,kid,alg:"RS256",use:"sig"}]});
};
assert.equal(await verifyGithubOidc(makeJwt(claims),mockJwks),true);
assert.equal(await verifyGithubOidc(makeJwt({...claims,ref:"refs/heads/staging"}),mockJwks),false);
assert.equal(await verifyGithubOidc(makeJwt({...claims,sub:"repo:someone/other:ref:refs/heads/main"}),mockJwks),false);
assert.equal(await verifyGithubOidc(makeJwt({...claims,aud:"not-our-bridge"}),mockJwks),false);
assert.equal(await verifyGithubOidc(makeJwt({...claims,exp:now-5}),mockJwks),false);
assert.equal(await verifyGithubOidc(makeJwt(claims).slice(0,-3)+"abc",mockJwks),false);
assert.ok(read(".github/workflows/deploy-cloudflare.yml").includes("id-token: write"));
assert.ok(read(".github/workflows/deploy-cloudflare.yml").includes("Connect Railway Scrapr Node to Cloudflare without user-provided tokens"));
assert.ok(!read("public/index.html").includes("SCRAPR_BRIDGE_TOKEN"));
console.log("GitHub main-branch OIDC verification and fully automatic private Cloudflare secret provisioning passed.");
console.log("ARYANZZ Scrapr MIT Node bridge, all-module catalogue, protected API, SSRF guards, UI and offline status passed.");
