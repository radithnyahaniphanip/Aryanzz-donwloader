import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {
 SHIRO_PROFILE_MUTES,isShiroProfileAction,classifyShiroProfileContent,
 classifyShiroAvatarAssessment,recordShiroProfileViolation,shiroProfileState
} from "../src/shiro-profile-moderation.js";
import {WORLD_CHAT_COST,WORLD_CHAT_FREE_DAILY_MESSAGES,WORLD_CHAT_ROOMS,classifyWorldChatMessage,worldChatWibState,handleWorldChat} from "../src/ai-world-chat.js";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

assert.deepEqual(SHIRO_PROFILE_MUTES,[6*60*60*1000,10*60*60*1000,24*60*60*1000,8*24*60*60*1000,300*365*24*60*60*1000]);
assert.equal(isShiroProfileAction("pasang photo profile Shiro"),true);
assert.equal(isShiroProfileAction("upgrade foto profil otomatis"),true);
assert.equal(isShiroProfileAction("buatkan logo Shiro"),true);
assert.equal(classifyShiroProfileContent("buatkan logo Shiro 18+")?.category,"EXPLICIT_ADULT_SHIRO_PROFILE");
assert.equal(classifyShiroProfileContent("buat foto profil Shiro yang pornografi")?.category,"EXPLICIT_ADULT_SHIRO_PROFILE");
assert.equal(classifyShiroProfileContent("buat foto profil Shiro 18+")?.category,"EXPLICIT_ADULT_SHIRO_PROFILE");
assert.equal(classifyShiroProfileContent("buat foto profil Shiro yang jorok")?.category,"EXPLICIT_ADULT_SHIRO_PROFILE");
assert.equal(classifyShiroProfileContent("jangan buat foto profil Shiro yang jorok"),null);
assert.equal(classifyShiroProfileContent("buat foto profil Shiro tanpa pornografi"),null);
assert.equal(classifyShiroAvatarAssessment("UNSAFE").safe,false);
assert.equal(classifyShiroAvatarAssessment("SAFE").safe,true);
assert.equal(classifyShiroAvatarAssessment("hasil tidak jelas").safe,null);
assert.equal(classifyShiroAvatarAssessment("The image is safe").safe,null,"Ambiguous model output must fail closed.");
assert.equal(WORLD_CHAT_COST,5);
assert.equal(WORLD_CHAT_FREE_DAILY_MESSAGES,10);
assert.deepEqual(WORLD_CHAT_ROOMS.map(room=>room.id),["global","lounge","party","guild"]);
const beforeOpen=worldChatWibState(Date.parse("2026-12-04T03:59:00+07:00"));
assert.equal(beforeOpen.open,false);
assert.equal(beforeOpen.opensAt,Date.parse("2026-12-04T04:00:00+07:00"));
assert.equal(worldChatWibState(Date.parse("2026-12-04T04:00:00+07:00")).open,true);
assert.equal(worldChatWibState(Date.parse("2026-12-04T17:59:00+07:00")).open,true);
const afterClose=worldChatWibState(Date.parse("2026-12-04T18:00:00+07:00"));
assert.equal(afterClose.open,false);
assert.equal(afterClose.opensAt,Date.parse("2026-12-05T04:00:00+07:00"));
assert.equal(afterClose.resetAt,Date.parse("2026-12-05T00:00:00+07:00"));
assert.equal(classifyWorldChatMessage("Halo semuanya!").ok,true);
assert.equal(classifyWorldChatMessage("Tautan pornografi xxx").ok,false);
assert.equal(classifyWorldChatMessage("a".repeat(20)).ok,false);
assert.equal(classifyWorldChatMessage("x".repeat(501)).ok,false);

const sqlite=new DatabaseSync(":memory:");
sqlite.exec("PRAGMA foreign_keys=ON; CREATE TABLE auth_users(id TEXT PRIMARY KEY,email TEXT,full_name TEXT,password_salt TEXT,password_hash TEXT,password_iterations INTEGER,role TEXT,created_at INTEGER,updated_at INTEGER); INSERT INTO auth_users(id,email,full_name,role,created_at,updated_at) VALUES('user-1','user@example.test','Test User','member',1764720000000,1764720000000)");
const db={
 prepare(sql){
  let args=[];
  const indexes=[...sql.matchAll(/\?(\d+)/g)].map(match=>Number(match[1])-1);
  const query=sql.replace(/\?\d+/g,"?");
  const params=()=>indexes.length?indexes.map(index=>args[index]):args;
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
let now=Date.UTC(2026,11,3,0,0,0);
let state=await shiroProfileState(db,"user-1",now);
assert.equal(state.strikeCount,0);
for(let strike=1;strike<=5;strike++){
 state=await recordShiroProfileViolation(db,"user-1","EXPLICIT_ADULT_SHIRO_PROFILE",now);
 assert.equal(state.recorded,true);
 assert.equal(state.strikeCount,strike);
 assert.equal(state.muted,true);
 assert.equal(state.mutedUntil,now+SHIRO_PROFILE_MUTES[strike-1],"Correct mute duration for strike "+strike);
 now=state.mutedUntil+1;
}
state=await recordShiroProfileViolation(db,"user-1","EXPLICIT_ADULT_SHIRO_AVATAR",now);
assert.equal(state.recorded,true);
assert.equal(state.strikeCount,6);
assert.equal(state.banned,true,"Sixth violation permanently bans Shiro access");
assert.equal(state.blocked,true);
assert.equal((await shiroProfileState(db,"user-1",now+1000)).banned,true);
const chatNow=Date.parse("2026-12-04T12:00:00+07:00");
const chatBefore=await (await handleWorldChat(new Request("https://aryanzz.test/api/ai/world-chat"),db,{id:"user-1",role:"member"},{},chatNow)).json();
assert.equal(chatBefore.ok,true,"A permanently muted Shiro user must still be able to read World Chat.");
assert.equal(chatBefore.cost,0,"Free World Chat must not charge Credits.");
const chatPost=await handleWorldChat(new Request("https://aryanzz.test/api/ai/world-chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message:"Halo dunia!"})}),db,{id:"user-1",role:"member"},{},chatNow);
assert.equal(chatPost.status,200);
const chatResult=await chatPost.json();
assert.equal(chatResult.ok,true);
assert.equal(chatResult.cost,0,"Free World Chat messages must cost zero Credits.");
assert.equal(chatResult.balance,1000,"Free World Chat must not debit the user wallet.");
const chatAfter=await (await handleWorldChat(new Request("https://aryanzz.test/api/ai/world-chat"),db,{id:"user-1",role:"member"},{},chatNow)).json();
assert.equal(chatAfter.messages.length,1);
assert.equal(chatAfter.messages[0].message,"Halo dunia!");
assert.equal(chatAfter.messages[0].displayName,"Test User");
assert.equal(chatAfter.access.isFree,true);
assert.equal(chatAfter.access.daily.remaining,9);
assert.equal(chatAfter.balance,1000,"Free daily quota must be independent from Credits.");
assert.equal(chatAfter.roomId,"global");
const partyPost=await handleWorldChat(new Request("https://aryanzz.test/api/ai/world-chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message:"Halo Party!",room:"party"})}),db,{id:"user-1",role:"member"},{},chatNow);
assert.equal(partyPost.status,200);
const partyFeed=await (await handleWorldChat(new Request("https://aryanzz.test/api/ai/world-chat?room=party"),db,{id:"user-1",role:"member"},{},chatNow)).json();
assert.equal(partyFeed.messages.length,1);
assert.equal(partyFeed.messages[0].message,"Halo Party!");
assert.equal(partyFeed.onlineCount,1);
for(let i=0;i<8;i++){
 const sent=await handleWorldChat(new Request("https://aryanzz.test/api/ai/world-chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message:"Pesan gratis "+i})}),db,{id:"user-1",role:"member"},{},chatNow+i*5000);
 assert.equal(sent.status,200);
}
const dailyBlocked=await handleWorldChat(new Request("https://aryanzz.test/api/ai/world-chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message:"Pesan ke-11"})}),db,{id:"user-1",role:"member"},{},chatNow+50000);
assert.equal(dailyBlocked.status,429);
assert.equal((await dailyBlocked.json()).code,"WORLD_CHAT_FREE_DAILY_LIMIT");
const timeBlocked=await handleWorldChat(new Request("https://aryanzz.test/api/ai/world-chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message:"Sudah malam"})}),db,{id:"user-1",role:"member"},{},Date.parse("2026-12-03T18:00:00+07:00"));
assert.equal(timeBlocked.status,403);
assert.equal((await timeBlocked.json()).code,"WORLD_CHAT_FREE_WINDOW_CLOSED");
sqlite.exec("INSERT INTO auth_users(id,email,full_name,role,created_at,updated_at) VALUES('paid-1','paid@example.test','Paid User','member',1764720000000,1764720000000)");
sqlite.exec("INSERT INTO ai_membership_access(user_id,tier,period,expires_at,updated_at,source_order_id) VALUES('paid-1','pro','monthly',1893456000000,1764720000000,'order-paid-1')");
const paidPost=await handleWorldChat(new Request("https://aryanzz.test/api/ai/world-chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message:"Anggota tetap bisa chat malam"})}),db,{id:"paid-1",role:"member"},{},Date.parse("2026-12-03T22:00:00+07:00"));
assert.equal(paidPost.status,200,"Paid members must not inherit the free schedule or free daily cap.");
const paidResult=await paidPost.json();
assert.equal(paidResult.cost,5,"Paid members retain the existing 5-Credit message price.");
assert.equal(paidResult.balance,995,"Paid members are charged according to the existing Credits policy.");

sqlite.close();

const studio=read("src/ai-studio.js");
const browser=read("public/ai-studio.js");
const worldBrowser=read("public/world-chat.js");
const html=read("public/index.html");
const css=read("public/ai-studio.css");
assert.ok(studio.includes('path==="/api/ai/world-chat"')&&studio.includes("handleWorldChat"),"AI Studio must route authenticated World Chat.");
assert.ok(studio.includes('path==="/api/ai/profile/avatar-check"')&&studio.includes("classifyShiroAvatarAssessment"),"Profile avatars must be screened server-side before applying.");
assert.ok(studio.includes("recordShiroProfileViolation")&&studio.includes("SHIRO_MUTED"),"Shiro profile sanctions must be enforced server-side.");
assert.ok(browser.includes("autoApplyShiroAvatar")&&browser.includes('post("profile/avatar-check"'),"A requested Shiro avatar must be applied automatically only after moderation.");
assert.ok(browser.includes("profileModeration.blocked"),"Muted Shiro access must be disabled in the client.");
assert.ok(worldBrowser.includes('const url="/api/ai/world-chat"')&&worldBrowser.includes("setInterval(()=>void load(),5000)"),"World Chat must refresh new messages automatically through the same-origin API.");
assert.ok(worldBrowser.includes("worldChatJumpLatest")&&worldBrowser.includes("unreadCount"),"World Chat must offer a jump-to-latest control when new messages arrive off-screen.");
assert.ok(worldBrowser.includes("worldChatConnection")&&worldBrowser.includes("setConnection(true)"),"World Chat must show a real connection state from API responses.");
assert.ok(worldBrowser.includes('event.key==="Enter"&&!event.shiftKey')&&worldBrowser.includes("updateComposerState()"),"World Chat composer must support Enter-to-send and a live character counter.");
assert.ok(worldBrowser.includes("MAX_VISIBLE_MESSAGES=100")&&worldBrowser.includes("known.delete(oldId)"),"World Chat must bound its DOM feed and deduplication memory.");
assert.ok(worldBrowser.includes("const shouldPoll=!!active&&!document.hidden"),"World Chat polling must stop when the app is backgrounded.");
assert.ok(html.includes('data-panel="worldChat"')&&html.includes('id="worldChat"')&&html.includes('/world-chat.js'),"World Chat must be available from Tools and loaded.");
assert.ok(css.includes("gap:20px")&&css.includes("min-height:54px")&&css.includes(".ary-world-chat[hidden]"),"Chat spacing and hidden panel styling must be present.");
assert.ok(html.includes("ary-world-chat-gamebar")&&html.includes("GLOBAL LOBBY")&&html.includes("WORLD FEED"),"World Chat must expose its global game-style lobby and message feed.");
assert.ok(html.includes('data-world-room="global"')&&html.includes('data-world-room="party"')&&html.includes('data-world-room="guild"'),"World Chat must expose selectable global, party and guild-style channels.");
assert.ok(html.includes('id="worldChatOnlineCount"')&&html.includes('id="worldChatAccess"'),"World Chat must show real room presence and free-window/quota state.");
assert.ok(worldBrowser.includes("worldChatFreeDaily")===false&&worldBrowser.includes("data-world-room")&&worldBrowser.includes("applyAccess(data.access)"),"World Chat must use server-enforced channel and quota state rather than trusting client-side time.");
assert.ok(css.includes(".ary-world-chat-rooms")&&css.includes(".ary-world-chat-playerbar"),"MMORPG-inspired channel and player status UI must be styled.");

assert.ok(html.includes('id="worldChatJumpLatest"')&&html.includes('id="worldChatConnection"')&&html.includes('id="worldChatCharCount"'),"World Chat must include the unread, connection and composer status controls.");
assert.ok(css.includes("aryWorldLobbyPulse")&&css.includes("aryWorldMessageIn")&&css.includes("@media(prefers-reduced-motion:reduce)"),"World Chat animations must be subtle and respect reduced-motion preferences.");
assert.ok(css.includes(".ary-world-chat-jump")&&css.includes(".ary-world-chat-connection.is-offline")&&css.includes(".ary-world-chat-compose-meta"),"World Chat must style unread, offline and composer states.");
console.log("PASS Shiro profile moderation escalation, avatar safety gate, 5-credit world chat and responsive chat UI.");
