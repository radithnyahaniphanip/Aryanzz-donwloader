import assert from "node:assert/strict";
import worker, { MembershipStore } from "../src/index.js";
const env = { TRAKTEER_WEBHOOK_TOKEN:"synthetic-local-secret" };
const store = new MembershipStore({storage:{}}, env);
env.MEMBERSHIP_STORE = { idFromName:()=>0, get:()=>store };
const base = "https://aryanzz-donwloader.aryanz.workers.dev";
async function verify(path, token) {
  return worker.fetch(new Request(base + path, {
    method:"POST", headers:{"content-type":"application/json","x-webhook-token":token},
    body:JSON.stringify({type:"tip", transaction_id:"test-short-webhook-alias"})
  }),env);
}
for (const path of ["/trakteer", "/api/membership/trakteer/webhook"]) {
  assert.equal((await verify(path,"wrong")).status,401);
  const ok = await verify(path,env.TRAKTEER_WEBHOOK_TOKEN);
  assert.equal(ok.status,200);
  assert.deepEqual(await ok.json(),{ok:true,test:true});
}
console.log("Short and original Trakteer URLs use the same authenticated webhook.");
