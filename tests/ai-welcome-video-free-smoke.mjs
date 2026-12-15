import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CREDIT_COSTS,WELCOME_BONUS_CREDITS,WELCOME_BONUS_START,creditBalance,reserveCredits} from "../src/ai-enhancements.js";
import {AI_EFFORTS} from "../src/ai-models.js";
import {requestedVideoSettings} from "../src/ai-video-options.js";
const read=file=>readFileSync(new URL("../"+file,import.meta.url),"utf8");
class FakeD1 {
 constructor(){
  this.people=new Map([
   ["older",{createdAt:WELCOME_BONUS_START-3600000,role:"member"}],
   ["fresh",{createdAt:WELCOME_BONUS_START+3600000,role:"member"}],
   ["visitor",{createdAt:WELCOME_BONUS_START+3600000,role:"guest"}]
  ]);
  this.wallet=new Map();this.grants=new Map();this.ledger=new Map();
 }
 prepare(sql){
  const db=this;return {
   sql,args:[],
   bind(...args){this.args=args;return this;},
   async first(){
    const a=this.args;
    if(sql.includes("FROM sqlite_master"))return {c:4};
    if(sql.startsWith("SELECT created_at AS createdAt,role FROM auth_users"))return db.people.get(a[0])||null;
    if(sql.startsWith("SELECT balance FROM ai_credit_wallet"))return {balance:db.wallet.get(a[0])||0};
    throw Error("UNEXPECTED_SELECT: "+sql);
   },
   async run(){
    const a=this.args;let changes=0;
    if(sql.startsWith("INSERT OR IGNORE INTO ai_credit_wallet")){
     if(!db.wallet.has(a[0])){db.wallet.set(a[0],0);changes=1;}
    }else if(sql.startsWith("INSERT OR IGNORE INTO ai_welcome_grants")){
     if(!db.grants.has(a[0])){db.grants.set(a[0],{amount:a[1],appliedAt:null});changes=1;}
    }else if(sql.startsWith("UPDATE ai_credit_wallet SET balance=balance+")){
     if(sql.includes("EXISTS (SELECT 1 FROM ai_welcome_grants")){
      if(db.grants.get(a[2])?.appliedAt===null){db.wallet.set(a[2],db.wallet.get(a[2])+a[0]);changes=1;}
     }else if(db.wallet.has(a[2])&&(a.length<4||db.wallet.get(a[2])>=a[3])){
      db.wallet.set(a[2],db.wallet.get(a[2])+a[0]);changes=1;
     }
    }else if(sql.startsWith("UPDATE ai_welcome_grants SET applied_at")){
     const g=db.grants.get(a[1]);if(g&&g.appliedAt===null){g.appliedAt=a[0];changes=1;}
    }else if(sql.startsWith("INSERT OR IGNORE INTO ai_credit_ledger(")){
     if(sql.includes("SELECT 'welcome:'")){
      const g=db.grants.get(a[1]),id="welcome:"+a[1];
      if(g?.appliedAt!==null&&!db.ledger.has(id)){db.ledger.set(id,1000);changes=1;}
     }else{
      const key=a[0];if(!db.ledger.has(key)){db.ledger.set(key,a[2]);changes=1;}
     }
    }else if(sql.startsWith("INSERT INTO ai_credit_ledger(id,user_id,amount,reason,created_at) VALUES")){
     if(!db.ledger.has(a[0])){db.ledger.set(a[0],a[2]);changes=1;}
    }else throw Error("UNEXPECTED_RUN: "+sql);
    return {meta:{changes}};
   }
  };
 }
 async batch(statements){
  const old={wallet:new Map(this.wallet),grants:new Map([...this.grants].map(([key,g])=>[key,{...g}])),ledger:new Map(this.ledger)};
  try{const results=[];for(const s of statements)results.push(await s.run());return results;}
  catch(error){this.wallet=old.wallet;this.grants=old.grants;this.ledger=old.ledger;throw error;}
 }
}
assert.equal(CREDIT_COSTS.welcome,1000);
assert.equal(WELCOME_BONUS_CREDITS,1000);
const db=new FakeD1();
assert.equal(await creditBalance(db,"older"),1000,"Pre-existing activated account receives one-time retroactive bonus");
assert.equal(await creditBalance(db,"older"),1000,"Refresh must never duplicate a legacy account grant");
assert.equal(await creditBalance(db,"visitor"),0,"Disposable anonymous guest IDs must not earn 1000 credits");
assert.equal(await creditBalance(db,"fresh"),1000,"Eligible registered account must get its one-time bonus");
assert.equal(await creditBalance(db,"fresh"),1000,"Refresh/login must not award another 1000");
assert.equal(db.ledger.get("welcome:fresh"),1000,"Ledger must contain deterministic one-time welcome receipt");
assert.equal(db.ledger.size,2,"Existing and new activated accounts each have one grant receipt");
const reservation=await reserveCredits(db,"fresh",60,"test_video");
assert.ok(reservation);
assert.equal(await creditBalance(db,"fresh"),940);
await reservation.refund();
assert.equal(await creditBalance(db,"fresh"),1000);
db.people.get("visitor").role="member";
assert.equal(await creditBalance(db,"visitor"),1000,"Guest who registers after launch receives bonus once");
assert.equal(await creditBalance(db,"visitor"),1000);
assert.equal(db.ledger.size,5,"Retroactive/new/activated-guest grants and debit/refund entries must each be auditable");
for(const e of AI_EFFORTS){
 const clip=requestedVideoSettings({prompt:"A red cat",duration:5,aspectRatio:"9:16",effort:e.id});
 assert.ok(clip.ok,e.id);assert.equal(clip.ratio,"9:16");
 assert.ok(clip.credits>0);
 const twenty=requestedVideoSettings({prompt:"A red cat",duration:20,effort:e.id});
 assert.equal(twenty.credits,clip.credits*4);
}
assert.equal(requestedVideoSettings({prompt:"Buat video 9:16, tema bebas.",effort:"low"}).duration,5,"9:16 is not a clock duration");
assert.equal(requestedVideoSettings({prompt:"Video 9:16, mulai sampai menit 9:00",effort:"astra-max"}).code,"AI_VIDEO_LONG_REQUEST");
assert.equal(requestedVideoSettings({prompt:"Buat video 9 menit",effort:"low"}).ok,false);
assert.equal(requestedVideoSettings({prompt:"Video 16:9 selama 10 detik",duration:5,effort:"low"}).duration,10);
assert.equal(requestedVideoSettings({prompt:"Video 9:16 10 detik",effort:"low"}).ratio,"9:16");
const server=read("src/ai-studio.js"),ui=read("public/ai-studio.js"),html=read("public/index.html");
assert.ok(server.includes("chooseVideoModel(body,membership)")&&!server.includes('code:"AI_VIDEO_MEMBER_ONLY"'),
 "Video must be available to all membership tiers when credits suffice");
assert.ok(!server.includes("reserveFreeMessage(db,user.id)")&&!server.includes("unmeteredChat")&&!server.includes("freeMode"),
 "No free chat entitlement or retired rolling quota may be reachable.");
const chatRoute=server.slice(server.indexOf('if(path==="/api/ai/chat"'),server.indexOf('if(path==="/api/ai/image"'));
assert.ok(chatRoute.includes("chatEntitlementFor(membership)")&&!chatRoute.includes("if(!membership.active&&!membership.testOnly)return reply(membershipRequired(),403)"),
 "Chat Shiro must require Credits but not an active membership.");
assert.ok(server.includes("function chooseVideoModel(input,entitlement)")&&
 server.includes("if(!entitlement?.active&&!entitlement?.testOnly)return membershipRequired()"),
 "Video generation keeps its separate membership requirement.");
assert.ok(server.includes("duration,resolution,aspect_ratio:ratio"),"Backend must pass duration and 9:16 ratio to Pruna");
assert.ok(server.includes('["extreme","hard-extreme","ultra-extreme","astra-max"].includes(effort.id)?"1080p":"720p"'),
 "Ultra Extreme and Astra Max must not reduce resolution below Extreme");
assert.ok(ui.includes("videoCostNow()")&&ui.includes("isLongVideoRequest(text)"),"Frontend must show correct clip costs and reject long video");
assert.ok(ui.includes("duration:videoRequestedDuration(text)")&&ui.includes("videoRatio.value")&&ui.includes("Number(videoDuration?.value||5)"),"Video UI must send both manually selected duration and natural-language override to the server");
assert.ok(html.includes('id="aryAiVideoDuration"')&&html.includes('id="aryAiVideoRatio"')&&html.includes('id="aryAiVideoStyle"'));
assert.ok(server.includes('localVisualOnly:env.ARYANZZ_LOCAL_VISUAL_ONLY==="true"'),
 "Status API must tell the browser whether it is in local-only mode.");
assert.ok(ui.includes("function isVideoReferenceRequest(text)")&&ui.includes("function videoPromptFromReference(request,analysis)"),
 "Shiro must recognize an uploaded video reference and prepare an original render prompt from sampled frames.");
assert.ok(ui.includes("videoReferenceIntent?15+videoCostNow():15")&&ui.includes("15+videoCostNow()"),
 "Reference video must disclose and pre-check both frame-analysis and MP4-render credits.");
assert.ok(ui.includes('post("vision",{images:samples.frames.map(x=>x.image),message:question,threadId:requestedThread})')&&ui.includes('post("video",{prompt:renderPrompt'),
 "Reference video generation must analyze sampled frames first and only then request a real MP4 render.");
assert.ok(ui.includes("Do not recreate the reference shot-for-shot"),
 "Reference rendering must create a distinct original scene rather than copying the source video.");
assert.ok(ui.includes("function videoStylePrompt(text)")&&ui.includes("VIDEO_STYLE_GUIDES"),
 "Shiro must turn the selected 2D/3D/anime/horror/game style into actual generation instructions.");
assert.ok(ui.includes("const styledPrompt=videoStylePrompt(text)")&&ui.includes("prompt:styledPrompt")&&ui.includes("videoContinuityPrompt(styledText"),
 "Both single clips and stitched long videos must use the selected style.");
assert.ok(ui.includes("Mode video tanpa kredit belum tersedia")&&ui.includes("Generator video belum aktif")
 &&!ui.includes("offerCreativeFallback")&&!ui.includes('post("creative/jobs"'),
 "Shiro must not advertise the removed free creative renderer; free requests are rejected before billing.");
assert.ok(server.includes('path==="/api/ai/creative/plan"')&&server.includes('path==="/api/ai/creative/capabilities"')&&
  !server.includes('path.startsWith("/api/ai/creative/')&&!server.includes('path==="/api/ai/creative/jobs"'),
 "Only the bounded no-cost creative planner and capability metadata are exposed; retired renderer fallback endpoints remain unimplemented.");
console.log("PASS welcome 1000 only once/new registered IDs; debit/refund; credit-only Shiro chat; membership-gated video 1–20s and 9:16");
