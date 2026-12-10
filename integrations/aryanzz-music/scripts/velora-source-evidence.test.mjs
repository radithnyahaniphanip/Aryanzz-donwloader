import assert from "node:assert/strict";
import { test } from "node:test";
import { formatSummary, readInventory, summarizeInventory } from "./velora-source-evidence.mjs";

test("counts four keyless samples on the exact APK, not projects or aggregators", () => {
  const data = readInventory();
  const summary = summarizeInventory(data);
  assert.deepEqual(summary.verifiedSources, ["Wikimedia Commons", "Audius", "ccMixter", "Funkwhale (open.audio)"]);
  assert.equal(summary.references.length, 7);
  assert.match(formatSummary(data), /Verified sample playback without key\/account: 4/);
  assert.match(formatSummary(data), /does not prove playback to EOF on Android/);
});

test("does not count an untested direct catalog", () => {
  const data = readInventory();
  delete data.entries[0].sample;
  assert.equal(summarizeInventory(data).verifiedSources.length, 3);
  assert.deepEqual(summarizeInventory(data).unverifiedSources, ["Wikimedia Commons"]);
});

test("rejects applying a playback credential to a reference or gated sample", () => {
  const data = readInventory();
  data.entries.find(row => row.id === "openverse").sample = data.entries[0].sample;
  assert.throws(() => summarizeInventory(data), /reference cannot claim/);
  const gated = readInventory();
  gated.entries[0].sample.accountRequired = true;
  assert.throws(() => summarizeInventory(gated), /incomplete playback evidence/);
});

test("rejects duplicate catalog hosts, source IDs and duplicate job evidence", () => {
  const data = readInventory();
  data.entries.push({ ...data.entries[1], id: "other-id", host: "www.audius.co" });
  assert.throws(() => summarizeInventory(data), /Duplicate catalog host/);
  const alias = readInventory();
  alias.entries.push({ ...alias.entries[1], id: "mirror-id", host: "discoveryprovider.audius.co" });
  assert.throws(() => summarizeInventory(alias), /Duplicate catalog host/);
  const duplicateId = readInventory();
  duplicateId.entries.push(duplicateId.entries[1]);
  assert.throws(() => summarizeInventory(duplicateId), /duplicate source ID/);
  const duplicateJob = readInventory();
  duplicateJob.entries[1].sample.job = duplicateJob.entries[0].sample.job;
  assert.throws(() => summarizeInventory(duplicateJob), /incomplete playback evidence/);
});
