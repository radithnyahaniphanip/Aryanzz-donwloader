import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {handleAIStudio} from "../src/ai-studio.js";
const read=name=>readFileSync(new URL("../"+name,import.meta.url),"utf8");
const html=read("public/index.html"),client=read("public/ai-studio.js"),css=read("public/ai-studio.css"),api=read("src/index.js");
const wrangler=read("wrangler.toml"),mig=read("migrations/0009_ai_studio.sql");
assert.match(wrangler,/\[ai\]\s*binding\s*=\s*"AI"/);
assert.ok(wrangler.includes('binding = "AUTH_DB"'));
assert.ok(html.includes('id="aiStudio"')&&html.includes('data-panel="aiStudio"'));
for(const id of ["aryAiPrompt","aryAiForm","aryAiMode","aryAiMessages","aryAiFileFormat","aryAiExport","aryAiPrint"])
 assert.ok(html.includes('id="'+id+'"'),id+" missing");
assert.ok(html.includes("/ai-studio.js")&&html.includes("/ai-studio.css"));
assert.ok(api.includes('handleAIStudio(request,env)'));
assert.ok(client.includes('credentials:"same-origin"'));
assert.ok(client.includes("textContent="),"Never render model HTML as raw markup");
assert.ok(css.includes("#aiStudio"));
assert.ok(mig.includes("ai_threads")&&mig.includes("ai_messages")&&mig.includes("ai_daily_usage"));
const extras=read("src/ai-enhancements.js"),creditMigration=read("migrations/0010_ai_credits.sql");
assert.ok(creditMigration.includes("ai_credit_wallet")&&creditMigration.includes("ai_credit_ledger"));
assert.ok(creditMigration.includes("ai_persona_settings"),"AI profile must persist per account");
assert.ok(extras.includes("balance>=?4"),"Credits are debited atomically without negative balances");
assert.ok(extras.includes("refund_"),"Failed AI requests must refund credits");
assert.ok(extras.includes("gatewayId:\"default\""),"Internet search runs through Cloudflare AI Gateway");
const aiServer=read("src/ai-studio.js");
assert.ok(aiServer.includes('path==="/api/ai/wallet"')&&aiServer.includes('path==="/api/ai/profile"'),
 "Account AI profile and wallet routes belong to the AI module");
assert.ok(aiServer.includes("conversationContext(prior,"),"AI should use preceding turns with context budgets");
assert.ok(aiServer.includes('path==="/api/ai/settings"'),"Model preferences API must be account-owned");
assert.ok(aiServer.includes("chooseModel(body,membership)"),"Premium model settings must check active membership");
assert.ok(read("migrations/0012_ai_model_preferences.sql").includes("ai_model_preferences"),"Settings D1 table must be migrated");
assert.ok(client.includes('post("settings"'),"Model settings must save from the UI");
const context={window:{}};runInNewContext(read("public/ai-chat-intent.js"),context);
const intent=context.window.ARYANZZChatMediaIntent;
for(const [message,kind] of [
 ["Aku mau buat gambar kucing","image"],
 ["Tolong buatkan gambar rumah tanpa manusia","image"],
 ["Buat video kucing 10 detik","video"],
 ["Bikinkan animasi matahari terbit","video"],
 ["Buat musik original bernuansa pantai","music"],
 ["Buat lagu instrumental akustik","music"],
 ["Bacakan ini: Halo teman-teman!","voice"],
 ["Buat voice over MP3, teks: Selamat datang di ARYANZZ","voice"]
]){
 assert.equal(intent.detect(message)?.kind,kind,
  "A direct media request must be routed from Chat without clicking a mode: "+message);
}
assert.equal(intent.detect("Bacakan ini: Halo teman-teman!")?.voiceText,"Halo teman-teman!");
assert.equal(intent.detect("Buat voice over MP3, teks: Selamat datang di ARYANZZ")?.voiceText,"Selamat datang di ARYANZZ");
for(const text of [
 "Bagaimana cara buat gambar kucing?","Buat kode untuk membuat gambar kucing",
 "Buat storyboard video kucing","Cari video kucing dari YouTube",
 "Jelaskan fitur voice over MP3","Buat naskah voice over MP3","Halo apa kabar?"
])assert.equal(intent.detect(text),null,"Informational/coding tasks must remain normal chat: "+text);
assert.ok(html.indexOf('/ai-chat-intent.js')<html.indexOf('/ai-studio.js'),
 "Intent detection must load before AI Studio");
assert.ok(client.includes('window.ARYANZZChatMediaIntent?.detect(text)')&&
 client.includes('const selectedMode=automatic?.kind||mode.value'),
 "Chat mode must dispatch media commands through the existing authorized API routes");
assert.ok(client.includes('duration:videoRequestedDuration(text)'),
 "Natural-language video duration must reach the actual video endpoint");
assert.ok(client.includes('text:voiceScript')&&client.includes("voiceText"),
 "Voice media endpoint must receive the supplied script rather than spoken instructions");
assert.ok(client.includes("progress?.complete()")&&client.includes("progress?.fail(error.message)"),
 "Progress reaches 100 only on success; errors never show a successful completion");
assert.ok(client.includes("bukan progres render sebenarnya")&&
 css.includes("#aiStudio .ary-ai-progress-percent"),
 "Media progress must be accessible and disclosed as an estimate, not fabricated provider telemetry");


assert.ok(client.includes('id=')===false||client.includes('aryAiProfileOpen'),"AI profile has its own panel");

const db={prepare(sql){return {bind(){return this},async first(){return null},async all(){return {results:[]}},async run(){return {meta:{changes:1}}}};}};
const req=(path,init)=>new Request("https://aryanzz.test/api/ai/"+path,init);
const noBinding=await handleAIStudio(req("status"),{AUTH_DB:db});
assert.equal(noBinding.status,200);
assert.equal((await noBinding.json()).ready,false);
let calls=0;
const ai={run:async()=>{calls++;return {response:"SHOULD_NOT_RUN"};}};
for(const route of ["chat","image"]){
 const data=route==="chat"?{message:"test"}:{prompt:"cat"};
 const res=await handleAIStudio(req(route,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)}),{AUTH_DB:db,AI:ai});
 assert.equal(res.status,401,route+" must require secure account session");
}
assert.equal(calls,0);
console.log("ARYANZZ AI Studio secure D1 integration and menu smoke PASS");
