import assert from "node:assert/strict";
import { MembershipStore } from "../src/membership-store.js";

const QA_IDS = ["ARY-QDXFE4EH3Z", "ARY-CHGMF8JNUF"];
const OTHER = "ARY-ZYXWVUTSRQ";
const token = "b".repeat(64);

function makeStore(accountId) {
  const storage = new Map();
  const backend = {
    prepare(query) {
      assert.match(query, /auth_device_lock_accounts/);
      return { bind: () => ({ first: async () => accountId ? { user_id: accountId } : null }) };
    }
  };
  const ctx = { storage: {
    get: async key => storage.get(key),
    put: async (key, value) => storage.set(key, value)
  }};
  const env = { AUTH_DB: backend, AUTH_SESSION_SECRET: "s".repeat(40) };
  return { store: new MembershipStore(ctx, env), storage };
}
const req = () => new Request("https://aryanzz.test/api/membership/me", {
  headers: { cookie: "aryanzz_device_lock=" + token }
});

// The Shiro trial is an AI-only temporary Credit allowance, not a paid
// MembershipStore plan. These IDs must still show Free here unless a
// separately stored, genuinely paid membership exists.
for (const id of QA_IDS) {
  const { store, storage } = makeStore(id);
  const response = await store.fetch(req());
  assert.equal(response.status, 200);
  const info = await response.json();
  assert.equal(info.user.id, id);
  assert.equal(info.membership.tier, "free");
  assert.equal(info.membership.status, "free");
  assert.equal(info.membership.testOnly, undefined);
  assert.equal(info.orders.length, 0);
  assert.equal(storage.size, 0, "Expired QA access must not create payment or membership records.");
}

const other = makeStore(OTHER);
const otherInfo = await (await other.store.fetch(req())).json();
assert.equal(otherInfo.membership.tier, "free");
assert.equal(otherInfo.membership.status, "free");

const unbound = makeStore(null);
const guestInfo = await (await unbound.store.fetch(req())).json();
assert.equal(guestInfo.membership.tier, "free", "Unbound device cookie cannot claim premium.");

const alreadyPaid = makeStore(QA_IDS[0]);
await alreadyPaid.storage.set("membership:" + QA_IDS[0], {
  tier: "max",
  planName: "MAX · Tahunan",
  status: "active",
  billingPeriod: "yearly",
  expiresAt: Date.now() + 10 * 86400000
});
const paid = await (await alreadyPaid.store.fetch(req())).json();
assert.equal(paid.membership.planName, "MAX · Tahunan", "A real active MAX membership must remain unchanged.");
assert.equal(paid.membership.testOnly, undefined);
console.log("PASS expired QA grants removed; former QA accounts, guests, and unpaid accounts receive no premium access.");
