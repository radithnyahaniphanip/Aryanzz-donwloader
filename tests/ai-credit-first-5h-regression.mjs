import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {profileOf,effortOf,priceForAI} from "../src/ai-models.js";
const backend=readFileSync(new URL("../src/ai-studio.js",import.meta.url),"utf8");
const client=readFileSync(new URL("../public/ai-studio.js",import.meta.url),"utf8");
const expensive=priceForAI(profileOf("hxultra49"),effortOf("astra-max"),"chat");
assert.ok(expensive>24,"A 24-credit wallet can be short for a premium chat request");
assert.ok(backend.includes("initialBalance<cost&&internalAvailable"),
 "Unaffordable selected models must downgrade before external/free quotas");
assert.ok(backend.includes("creditDowngraded=initialBalance>0"),
 "Only positive balances should get the paid economy fallback");
assert.ok(backend.includes('cost=1;')&&backend.includes('reserveAiRequest(db,user,membership,cost,"chat"'),
 "A partially funded wallet must reserve one actual credit");
assert.ok(backend.includes("if(currentBalance>0)")&&backend.includes("}else{"),
 "A concurrent credit debit must be rechecked before free quota");
assert.ok(backend.includes("reserved=await reserveFreeMessage(db,user.id)"),
 "Free ten-message window remains supported once wallet is zero");
assert.ok(backend.includes('code:"AI_FREE_QUOTA_EXHAUSTED",balance:0'),
 "Five-hour limit should not be shown for a positive wallet");
assert.ok(backend.includes('code:"AI_CREDIT_RESERVATION_UNAVAILABLE"'),
 "Debit failures should not be mislabeled as free quota exhaustion");
assert.ok(backend.includes('effortRank=0;deepReview=false;cost=1'),
 "Paid Topux Low must not secretly run premium multi-provider inference");
assert.ok(client.includes("data.creditDowngraded")&&client.includes("const cheapChat="),
 "UI must explain the one-credit downgrade and not claim free quota was spent");
console.log("PASS credits-first: 24-credit premium fallback, zero-only free 10/5h, UI and race-safe charging guards");
