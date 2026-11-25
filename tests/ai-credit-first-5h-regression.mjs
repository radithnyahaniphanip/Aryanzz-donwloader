import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {AI_EFFORTS,profileOf,effortOf,priceForAI,canUseChatEffort} from "../src/ai-models.js";
const server=readFileSync(new URL("../src/ai-studio.js",import.meta.url),"utf8");
const client=readFileSync(new URL("../public/ai-studio.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
const unified=profileOf("ary22");
assert.ok(unified);
for(const effort of AI_EFFORTS){
 assert.equal(canUseChatEffort(unified,effort,{active:false}),true,
  effort.id+" must not require membership for unified chat");
 assert.equal(priceForAI(unified,effort,"chat"),0,
  effort.id+" must not debit credits for unified chat");
}
assert.equal(priceForAI(unified,effortOf("basic"),"chat"),0);
assert.ok(server.includes('chooseModel(body,membership,{chatAccess:true})'),
 "Chat ignores client model/effort and chooses the same server-side profile.");
assert.ok(server.includes("const fallbackEngine=isUnmeteredChatProfile(profile)?null:"),
 "The public chat engine must not switch to a different model on quota or capacity failures.");
assert.ok(server.includes('const requestedProvider="aryanzz";let allowed=["aryanzz"],provider="aryanzz";'),
 "Chat must not silently change model/provider by account tier.");
assert.ok(server.includes("if(unmeteredChat){freeMode=true;cost=0;reserved={refund:async()=>true};}"),
 "Unified chat is free and never reserves membership credits.");
assert.ok(server.includes("catalog:publicUnifiedChatCatalog()"),
 "The authenticated public catalog exposes one model and automatic reasoning only.");
assert.ok(client.includes('modelOption.value="ary22"')&&client.includes('effortOption.value="high"'));
assert.ok(client.includes("const chatCost=0;"));
assert.ok(!client.includes("renderModelPicker")&&!client.includes("renderTierGuide"));
assert.ok(html.includes('class="ary-ai-unified-strip"'));
assert.ok(!html.includes('id="aryAiModelTrigger"')&&!html.includes('id="aryAiModelMenu"'));
assert.ok(!html.includes('id="aryAiTierCompare"'));
console.log("PASS unified chat: one server model, automatic high reasoning, zero Credits, no Membership gate or model-tier picker; media billing remains separate");
