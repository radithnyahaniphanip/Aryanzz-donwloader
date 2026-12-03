import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {
 SHIRO_PROFILE_MUTES,isShiroProfileAction,classifyShiroProfileContent,
 classifyShiroAvatarAssessment,recordShiroProfileViolation,shiroProfileState
} from "../src/shiro-profile-moderation.js";
import {WORLD_CHAT_COST,classifyWorldChatMessage,handleWorldChat} from "../src/ai-world-chat.js";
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
const chatBefore=await (await handleWorldChat(new Request("https://aryanzz.test/api/ai/world-chat"),db,{id:"user-1",role:"member"})).json();
assert.equal(chatBefore.ok,true,"A permanently muted Shiro user must still be able to read World Chat.");
assert.equal(chatBefore.cost,5);
assert.equal(chatBefore.activePlayers,0,"Recent active-player count starts at zero.");
const chatPost=await handleWorldChat(new Request("https://aryanzz.test/api/ai/world-chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message:"Halo dunia!"})}),db,{id:"user-1",role:"member"});
assert.equal(chatPost.status,200);
const chatResult=await chatPost.json();
assert.equal(chatResult.ok,true);
assert.equal(chatResult.cost,5);
assert.equal(chatResult.balance,995,"Every successful World Chat message must debit exactly 5 Credits.");
const chatAfter=await (await handleWorldChat(new Request("https://aryanzz.test/api/ai/world-chat"),db,{id:"user-1",role:"member"})).json();
assert.equal(chatAfter.messages.length,1);
assert.equal(chatAfter.messages[0].message,"Halo dunia!");
assert.equal(chatAfter.messages[0].displayName,"Test User");
assert.equal(chatAfter.activePlayers,1,"A player who posted in the last five minutes appears in the lobby activity count.");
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
assert.ok(worldBrowser.includes('fetch("/api/ai/world-chat"')&&worldBrowser.includes("setInterval"),"World Chat must refresh new messages automatically.");
assert.ok(html.includes('data-panel="worldChat"')&&html.includes('id="worldChat"')&&html.includes('/world-chat.js'),"World Chat must be available from Tools and loaded.");
assert.ok(html.includes("ary-world-hud")&&html.includes("WORLD 01 · GLOBAL")&&html.includes('id="worldChatOnline"'),"World Chat must expose the MMORPG lobby HUD and player activity counter.");
assert.ok(worldBrowser.includes("updateOnlineCount")&&worldBrowser.includes("worldChatOnline")&&worldBrowser.includes("ary-world-chat-player-tag"),"Player badges and recent activity must render in the lobby.");
assert.ok(read("src/ai-world-chat.js").includes("activePlayers:Number(activity?.total||0)")&&read("src/ai-world-chat.js").includes("now-5*60*1000"),"The active count must mean users who posted in the last five minutes.");
assert.ok(css.includes("gap:20px")&&css.includes("min-height:54px")&&css.includes(".ary-world-chat[hidden]"),"Chat spacing and hidden panel styling must be present.");
console.log("PASS Shiro profile moderation escalation, avatar safety gate, 5-credit world chat and responsive chat UI.");
