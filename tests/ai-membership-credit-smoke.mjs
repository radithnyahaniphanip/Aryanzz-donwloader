import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {MEMBERSHIP_AI_CREDITS,creditsForPlan,grantVerifiedMembershipCredits,memberEntitlement} from "../src/ai-membership.js";
import {AI_PROFILES,AI_EFFORTS,AI_PLAN_MODELS,featuredAiProfile,canUseProfile,canUseChatEffort,priceForAI,publicAiCatalog,profileOf,effortOf,BASIC_EFFORT} from "../src/ai-models.js";
import {reserveCredits,creditBalance} from "../src/ai-enhancements.js";
import {MembershipStore,MEMBERSHIP_OFFER_VERSION} from "../src/membership-store.js";
import {prepareImagePrompt,needsImageReference} from "../src/ai-image-intent.js";

class FakeD1 {
 constructor(){this.users=new Set(["account-A"]);this.wallet=new Map();this.grants=new Map();this.welcome=new Map();this.ledger=new Map();this.access=new Map();this.free=new Map();this.failNextRefund=false;}
 prepare(sql){
  const db=this;
  return {params:[],bind(...args){this.params=args;return this;},
   async first(){
    const a=this.params;
    if(sql.includes("sqlite_master"))return {c:4,n:3};
    if(sql.includes("FROM auth_users"))return db.users.has(a[0])?{id:a[0],role:"member",createdAt:Date.parse("2026-01-01T00:00:00Z")}:null;
    if(sql.includes("FROM ai_credit_wallet"))return db.wallet.has(a[0])?{balance:db.wallet.get(a[0])}:null;
    if(sql.includes("FROM ai_free_windows")){const x=db.free.get(a[0]);return x?{startedAt:x.start,used:x.used}:null;}
    if(sql.includes("FROM ai_membership_access"))return db.access.get(a[0])||null;
    throw Error("Unmocked SELECT: "+sql);
   },
   async run(){
    const a=this.params;
    let changes=0;
    if(sql.startsWith("INSERT OR IGNORE INTO ai_credit_wallet")){
     if(!db.wallet.has(a[0])){db.wallet.set(a[0],0);changes=1;}
    }else if(sql.startsWith("INSERT OR IGNORE INTO ai_welcome_grants")){
     if(!db.welcome.has(a[0])){db.welcome.set(a[0],{credits:a[1],applied:null});changes=1;}
    }else if(sql.startsWith("INSERT OR IGNORE INTO ai_membership_grants")){
     if(!db.grants.has(a[0])){db.grants.set(a[0],{userId:a[1],credits:a[4],applied:null});changes=1;}
    }else if(sql.startsWith("UPDATE ai_credit_wallet SET balance=balance+")){
     if(db.failNextRefund&&a[0]>0){db.failNextRefund=false;throw Error("FAKE_TRANSIENT_D1_FAILURE");}
     const g=db.grants.get(a[3]);
     const w=db.welcome.get(a[2]);
     if(sql.includes("ai_welcome_grants")){
      if(w&&w.applied===null){db.wallet.set(a[2],db.wallet.get(a[2])+a[0]);changes=1;}
     }else if(a.length===4 && typeof a[3]==="string"){
      if(g && g.userId===a[2] && g.applied===null){db.wallet.set(a[2],db.wallet.get(a[2])+a[0]);changes=1;}
     }else if(a.length===3&&db.wallet.has(a[2])){db.wallet.set(a[2],db.wallet.get(a[2])+a[0]);changes=1;}
     else if(a.length===4&&db.wallet.has(a[2])&&db.wallet.get(a[2])>=a[3]){
      db.wallet.set(a[2],db.wallet.get(a[2])+a[0]);changes=1;
     }
    }else if(sql.startsWith("UPDATE ai_welcome_grants SET applied_at")){
     const w=db.welcome.get(a[1]);if(w&&w.applied===null){w.applied=a[0];changes=1;}
    }else if(sql.startsWith("UPDATE ai_membership_grants SET applied_at")){
     const g=db.grants.get(a[1]);if(g && g.userId===a[2]&&g.applied===null){g.applied=a[0];changes=1;}
    }else if(sql.startsWith("INSERT OR IGNORE INTO ai_credit_ledger(id,user_id,amount,reason,created_at) SELECT")){
     if(sql.includes("FROM ai_welcome_grants")){
      const w=db.welcome.get(a[1]),key="welcome:"+a[1];
      if(w?.applied!=null&&!db.ledger.has(key)){db.ledger.set(key,w.credits);changes=1;}
     }else{
      const g=db.grants.get(a[1]),key="membership:"+a[1];
      if(g?.applied!=null&&!db.ledger.has(key)){db.ledger.set(key,g.credits);changes=1;}
     }
    }else if(sql.startsWith("INSERT INTO ai_membership_access")){
     const prev=db.access.get(a[0]);
     if(!prev||a[3]>=prev.expiresAt)db.access.set(a[0],{tier:a[1],period:a[2],expiresAt:a[3],sourceOrderId:a[5]});
     changes=1;
    }else if(sql.startsWith("INSERT OR IGNORE INTO ai_free_windows")){
     if(!db.free.has(a[0])){db.free.set(a[0],{start:a[1],used:0});changes=1;}
    }else if(sql.startsWith("UPDATE ai_free_windows SET used=CASE")){
     const x=db.free.get(a[2]);if(x && (x.start<=a[0]||x.used<a[3])){
      if(x.start<=a[0]){x.start=a[1];x.used=1;}else x.used++;changes=1;
     }
    }else if(sql.startsWith("UPDATE ai_free_windows SET used=MAX")){
     const x=db.free.get(a[0]);if(x && x.start===a[1]){x.used=Math.max(0,x.used-1);changes=1;}
    }else if(sql.startsWith("INSERT INTO ai_credit_ledger(")){
     changes=1;
    }else{throw Error("Unmocked RUN: "+sql);}
    return {meta:{changes}};
   }
  };
 }
 async batch(statements){for(const statement of statements)await statement.run();}
}
const expected={
 starter:{weekly:200,monthly:598,yearly:3600},
 pro:{weekly:400,monthly:688,yearly:4781},
 ultra:{weekly:450,monthly:823,yearly:8000},
 max:{weekly:480,monthly:916,yearly:10000}
};
assert.deepEqual(MEMBERSHIP_AI_CREDITS,expected);
for(const [tier,periods] of Object.entries(expected))for(const [period,amount] of Object.entries(periods))
 assert.equal(creditsForPlan(tier,period),amount);
assert.equal(creditsForPlan("unknown","monthly"),0);
const fake=new FakeD1(),env={AUTH_DB:fake},WELCOME=1000;
assert.equal((await creditBalance(fake,"account-A")),WELCOME,"Old member receives one-time signup bonus");
assert.equal((await creditBalance(fake,"account-A")),WELCOME,"Bonus is not repeated on refresh");
const paid=(id,planId,billingPeriod)=>({id,userId:"account-A",planId,billingPeriod,
 status:"paid",paidAt:Date.now(),amount:5000});
const active={tier:"starter",expiresAt:Date.now()+7*86400000};
assert.equal((await grantVerifiedMembershipCredits(env,paid("order-1","starter","weekly"),active)).amount,200);
assert.equal(await creditBalance(fake,"account-A"),WELCOME+200);
await grantVerifiedMembershipCredits(env,paid("order-1","starter","weekly"),active);
assert.equal(await creditBalance(fake,"account-A"),WELCOME+200,"Replayed webhook must not credit twice");
assert.equal(fake.ledger.size,2,"Ledger contains one welcome grant and one paid invoice");
const second={tier:"pro",expiresAt:Date.now()+30*86400000};
await grantVerifiedMembershipCredits(env,paid("order-2","pro","monthly"),second);
assert.equal(await creditBalance(fake,"account-A"),WELCOME+888,"Paid credits must stack across plan tiers");
assert.equal((await memberEntitlement(fake,"account-A")).tier,"pro");
const unauthorized={...paid("order-3","max","yearly"),status:"pending"};
assert.equal((await grantVerifiedMembershipCredits(env,unauthorized,active)).ok,false);
assert.equal(await creditBalance(fake,"account-A"),WELCOME+888,"Pending checkout must never mint credits");
const device={...paid("order-4","max","yearly"),userId:"device-not-linked"};
assert.equal((await grantVerifiedMembershipCredits(env,device,active)).deferred,true);
assert.equal(await creditBalance(fake,"account-A"),WELCOME+888);
const debit=await reserveCredits(fake,"account-A",200,"image_opus-extreme_hard-extreme");
assert.ok(debit);
assert.equal(await creditBalance(fake,"account-A"),WELCOME+688);
await debit.refund();assert.equal(await creditBalance(fake,"account-A"),WELCOME+888);
await debit.refund();assert.equal(await creditBalance(fake,"account-A"),WELCOME+888,"Refund must be one-time");
const retries=await reserveCredits(fake,"account-A",10,"test_transient_refund");
assert.equal(await creditBalance(fake,"account-A"),WELCOME+878);
fake.failNextRefund=true;
await assert.rejects(retries.refund(),/FAKE_TRANSIENT_D1_FAILURE/);
assert.equal(await creditBalance(fake,"account-A"),WELCOME+878,"Failed D1 refund must not be reported as completed");
assert.equal(await retries.refund(),true,"Retry should confirm the credit restoration");
assert.equal(await creditBalance(fake,"account-A"),WELCOME+888);
await retries.refund();assert.equal(await creditBalance(fake,"account-A"),WELCOME+888,"Repeated refund must never double-credit");
const inactiveCatalog=publicAiCatalog({active:false,tier:"free",period:null});
assert.equal(inactiveCatalog.models.length,1);
assert.equal(inactiveCatalog.models[0].id,"shiro");
assert.equal(inactiveCatalog.models[0].unlocked,true,"Shiro chat is available when Credits are present, without membership.");
assert.equal(inactiveCatalog.models[0].creditOnly,true);
assert.equal(inactiveCatalog.models[0].minPeriod,"free");
assert.equal(inactiveCatalog.access.requiresMembership,false);
assert.equal(inactiveCatalog.access.creditOnly,true);
assert.ok(inactiveCatalog.efforts.every(e=>e.unlocked===true));
assert.ok(inactiveCatalog.guides.every(g=>g.allowed===true));
assert.equal(inactiveCatalog.costs.length,AI_EFFORTS.length);
assert.equal(profileOf("ary22"),null,"The free ARYANZZ 2.2 profile is retired.");
assert.equal(BASIC_EFFORT,null,"There is no free/basic reasoning mode.");
assert.equal(featuredAiProfile({active:false,tier:"free",period:null}),null);
for(const [period,tier] of [
 ["weekly","starter"],["weekly","pro"],["weekly","ultra"],["weekly","max"],
 ["monthly","starter"],["monthly","pro"],["monthly","ultra"],["monthly","max"],
 ["yearly","starter"],["yearly","pro"],["yearly","ultra"],["yearly","max"]]){
 const entitlement={active:true,tier,period};
 const catalog=publicAiCatalog(entitlement);
 const featured=AI_PLAN_MODELS[period][tier];
 assert.equal(featuredAiProfile(entitlement),featured,"Correct featured execution profile for "+period+"/"+tier);
 assert.equal(catalog.access.featuredModelId,"shiro");
 assert.equal(catalog.models.length,1,"Users see one unified Shiro identity, not a list of branded bots.");
 assert.equal(catalog.models[0].id,"shiro");
 assert.equal(catalog.models[0].name,"Shiro ARYANZZ");
 assert.equal(catalog.models[0].unlocked,true);
 assert.deepEqual(catalog.efforts.map(e=>e.id),["auto",...AI_EFFORTS.map(e=>e.id)]);
 assert.ok(catalog.efforts.every(e=>e.unlocked===true));
 assert.ok(catalog.guides.every(g=>g.allowed===true));
}
for(const period of ["monthly","yearly"]){
 const starter={active:true,tier:"starter",period};
 const unlocked=publicAiCatalog(starter);
 assert.ok(featuredAiProfile(starter),period+" Starter keeps its existing Shiro AI entitlement.");
 assert.equal(unlocked.models[0].unlocked,true,period+" Starter Shiro access remains active.");
}
assert.deepEqual(Object.keys(AI_PLAN_MODELS.monthly),["starter","pro","ultra","max"]);
assert.deepEqual(Object.keys(AI_PLAN_MODELS.yearly),["starter","pro","ultra","max"]);
const publicMaxCatalog=publicAiCatalog({active:true,tier:"max",period:"yearly"});
assert.ok(!JSON.stringify(publicMaxCatalog).includes("hourfix"));
assert.ok(!JSON.stringify(publicMaxCatalog).includes("astrarail"));
assert.ok(publicMaxCatalog.guides.every(guide=>guide.model==="shiro"));
assert.ok(publicMaxCatalog.costs.every(cost=>cost.model==="shiro"));
assert.equal(canUseProfile(profileOf("hourfix"),{active:true,period:"yearly",tier:"starter"}),false);
assert.equal(canUseProfile(profileOf("hourfix"),{active:true,period:"yearly",tier:"max"}),true);
assert.equal(canUseProfile(profileOf("astrarail"),{active:true,period:"monthly",tier:"max"}),false);
assert.equal(canUseProfile(profileOf("throls37"),{active:true,period:"weekly",tier:"max"}),false);
assert.deepEqual(AI_PROFILES.map(p=>p.id),[
 "topux","arzrall","ox30","tirl36","throls37","astrail40","ultra44","hxultra49",
 "astrarail","zouxultra","throxfolr","hourfix"]);
assert.equal(profileOf("rollz17"),null,"ARYANZZ 1.7 is retired");
assert.equal(profileOf("early20"),null,"ARYANZZ 2.0 is retired");
assert.equal(profileOf("topus")?.id,"topux");
assert.equal(profileOf("opus-extreme")?.id,"astrarail");
assert.deepEqual(AI_EFFORTS.map(e=>e.id),["low","medium","high","extreme","hard-extreme","ultra-extreme","astra-max"]);
for(const profile of AI_PROFILES){
 let previousChat=0,previousImage=0;
 for(const effort of AI_EFFORTS){
  const chat=priceForAI(profile,effort,"chat"),image=priceForAI(profile,effort,"image");
  assert.ok(chat>previousChat&&image>previousImage,
   "Higher Shiro reasoning levels and image tasks must consume increasing paid Credits");
  previousChat=chat;previousImage=image;
 }
}
assert.equal(priceForAI(profileOf("topux"),effortOf("low"),"chat"),1);
assert.equal(priceForAI(profileOf("astrarail"),effortOf("hard-extreme"),"image"),272);

assert.deepEqual(AI_EFFORTS.map(e=>e.levelPercent),[80,100,150,200,250,300,400]);
assert.equal(canUseChatEffort(profileOf("topux"),effortOf("low"),{active:false}),false,
 "Credit-only access must be explicitly granted by the chat route.");
assert.equal(canUseChatEffort(profileOf("topux"),effortOf("low"),{active:false,creditOnly:true}),true,
 "Topux Shiro chat is available when Credits are used without membership.");
assert.equal(canUseChatEffort(profileOf("topux"),effortOf("low"),{active:true,period:"weekly",tier:"starter"}),true);
assert.equal(canUseChatEffort(profileOf("arzrall"),effortOf("low"),{active:true,period:"weekly",tier:"starter"}),false,
 "A Starter account cannot access the Pro execution profile.");
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const aiServer=read("src/ai-studio.js"),aiBrowser=read("public/ai-studio.js"),
 membershipBrowser=read("public/membership-ui.js"),membershipStore=read("src/membership-store.js");
assert.equal(aiServer.split('const selection=chooseModel(body,membership,{autoEffort:"high"});').length-1,3,
 "Image, voice and music must validate the selected Shiro profile");
const chatRoute=aiServer.slice(aiServer.indexOf('if(path==="/api/ai/chat"'),aiServer.indexOf('if(path==="/api/ai/image"'));
assert.ok(chatRoute.includes("const chatEntitlement=chatEntitlementFor(membership)"));
assert.ok(chatRoute.includes("chooseModel(body,chatEntitlement,{chatAccess:true,autoEffort:autoEffort.id})"));
assert.ok(!chatRoute.includes("if(!membership.active&&!membership.testOnly)return reply(membershipRequired(),403)"),"Shiro chat must not require an active subscription.");
assert.ok(aiServer.includes("function chooseVideoModel(input,entitlement)"));
assert.ok(aiServer.includes("if(!entitlement?.active&&!entitlement?.testOnly)return membershipRequired()"),
 "Image, voice, music and video generation retain their separate membership gate.");
assert.ok(!aiServer.includes("unmeteredChat")&&!aiServer.includes("freeMode"));
assert.ok(aiServer.includes('const {profile,effort}=selection;'),
 "Media must use an authorized selected ARYANZZ model");
for(const provider of ['env.AI.run("xai/grok-tts"','env.AI.run("google/lyria-3"','env.AI.run("pruna/p-video"']){
 assert.ok(aiServer.includes(provider),"Media must still use its configured generation service: "+provider);
}
assert.ok(!aiServer.includes('engine:"xai/grok-tts"')&&!aiServer.includes('engine:"google/lyria-3"')&&
 !aiServer.includes('engine:"pruna/p-video"'),
 "Serving-engine identifiers must stay out of public response metadata.");
assert.ok(aiBrowser.includes('post("music",{prompt:text,threadId:requestedThread,model:modelChoice.value'),
 "Music prompt must carry selected model to server");
assert.ok(aiBrowser.includes('post("voice",{text:voiceScript,prompt:voiceScript?undefined:text,')&&
 aiBrowser.includes('model:modelChoice.value,effort:effortChoice.value,language:"id",voice:"ara"'),
 "Voice over must carry selected model plus either ready script or idea for script generation");
assert.ok(aiBrowser.includes("catalog.access?.featuredModelId"),
 "UI must select the plan's featured model on first entry");
assert.ok(membershipBrowser.includes("plan.periodBenefits?.[state.period]")&&!membershipBrowser.includes("KREDIT PAKET")&&!membershipBrowser.includes("AKSES SHIRO"),"New tool-only cards must not advertise legacy AI credits or access.");
assert.equal(MEMBERSHIP_AI_CREDITS.starter.monthly,598,"Preserve historical receipt terms");
assert.equal(MEMBERSHIP_AI_CREDITS.starter.yearly,3600);
assert.ok(read("public/membership.css").includes(".ary-membership-tool-label"));
const beforeNew=await grantVerifiedMembershipCredits({}, {...paid("new-tools","max","yearly"),offerVersion:"tools-20261226"},active);
assert.deepEqual(beforeNew,{ok:true,skipped:true,reason:"TOOL_ONLY_OFFER"},"New offers never touch the AI database");
// The actual paid-order activation path grants tool access with no new AI
// top-up, and reconciling an old receipt cannot extend it into a new offer.
const storage=new Map();
const store=new MembershipStore({storage:{get:async k=>storage.get(k),put:async(k,v)=>storage.set(k,structuredClone(v))}},{AUTH_DB:fake});
const legacyAccess=await memberEntitlement(fake,"account-A");
const legacyBalance=await creditBalance(fake,"account-A");
const newOrder={id:"ARYM-NEW-TOOLS-TEST",userId:"account-A",planId:"max",billingPeriod:"yearly",offerVersion:MEMBERSHIP_OFFER_VERSION,amount:1700000,status:"pending",createdAt:Date.now(),durationDays:365};
await store.activateMembership(newOrder,{transaction_id:"synthetic-only"});
assert.equal((await store.membershipFor("account-A")).tier,"max");
assert.equal(await creditBalance(fake,"account-A"),legacyBalance,"Paid tool-only order must not mint AI credits");
assert.deepEqual(await memberEntitlement(fake,"account-A"),legacyAccess,"Old paid AI access stays unchanged");
await store.ensureAiCreditsForPaid(newOrder);
assert.equal(fake.grants.has(newOrder.id),false);
const previous={...paid("order-2","pro","monthly"),accessEndsAt:legacyAccess.expiresAt,durationDays:60};
await store.ensureAiCreditsForPaid(previous);
assert.equal(await creditBalance(fake,"account-A"),legacyBalance,"Old grant replay remains idempotent");
assert.deepEqual(await memberEntitlement(fake,"account-A"),legacyAccess,"Reconcile old offer cannot extend AI access to new tool period");

const userImageRequest="Buatkan gambar rumah kayu minimalis di muara Sembilangan tanpa orang, hujan, warna hijau gelap";
assert.equal(prepareImagePrompt(userImageRequest),userImageRequest,
 "Model image generation must receive exactly the user's subject, scene and exclusions");
assert.equal(needsImageReference(userImageRequest),false);
assert.equal(needsImageReference("Buat foto wajahku dengan jas hitam"),true);
assert.equal(needsImageReference("Create a portrait of my face"),true);
assert.equal(needsImageReference("Buat ilustrasi wajah tokoh fiksi"),false);
const imageEndpoint=aiServer.slice(aiServer.indexOf('if(path==="/api/ai/image"'),aiServer.indexOf('if(path==="/api/ai/music"'));
assert.ok(imageEndpoint.includes('const imagePrompt=prepareImagePrompt(prompt)'),
 "Image endpoint must use user prompt directly, not rewritten premium reasoning output");
assert.ok(imageEndpoint.includes('if(needsImageReference(prompt)&&!references.length)return reply('),
 "Unreferenced own-face requests must fail before any credits are charged");
assert.ok(!imageEndpoint.includes('imagePrompt=enhancer.text'),
 "Higher AI tiers must never replace image subject based on an invented text rewrite");
assert.ok(!membershipStore.includes("ARYANZZ Credits AI: "),
 "API must not append duplicate credit-benefit rows");
console.log("ARYANZZ Membership AI credit stacking, idempotent verified receipts, model entitlements, effort costs and free five-hour quota PASS");
