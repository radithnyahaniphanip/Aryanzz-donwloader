import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const EXAMPLE_KINDS = new Set(["metadata-aggregator", "plugin-client", "self-hosted-backend", "account-client"]);
const CLEAN = /^[^\x00-\x1f\x7f]+$/u;

export function readInventory() {
  return JSON.parse(readFileSync(new URL("../docs/catalog-source-evidence.json", import.meta.url), "utf8"));
}

function invariant(ok, message) {
  if (!ok) throw new Error(message);
}
function safeLink(value) {
  try {
    const url = new URL(value);
    return typeof value === "string" && CLEAN.test(value) && url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function summarizeInventory({ snapshot, entries } = {}) {
  invariant(snapshot && /^[a-f0-9]{64}$/.test(snapshot.apkSha256) && /^[a-f0-9]{40}$/.test(snapshot.buildCommit),
    "Expected an exact verified APK and commit path");
  invariant(/^\d+\.\d+\.\d+$/.test(snapshot.apkVersion) && /^\d{4}-\d{2}-\d{2}$/.test(snapshot.testedAt)
    && Number.isInteger(snapshot.android) && CLEAN.test(snapshot.scope ?? ""), "Invalid APK test context");
  invariant(Array.isArray(entries) && entries.length > 0, "Expected source entries");
  const ids = new Set(), hosts = new Set(), jobs = new Set();
  const verifiedSources = [], references = [], unverifiedSources = [];
  for (const { id, name, kind, host, reference, note, sample } of entries) {
    invariant(/^[a-z0-9-]+$/.test(id ?? "") && !ids.has(id), "Missing or duplicate source ID");
    ids.add(id);
    invariant(typeof name === "string" && CLEAN.test(name) && typeof note === "string" && CLEAN.test(note)
      && safeLink(reference), "Invalid source details");
    if (EXAMPLE_KINDS.has(kind)) {
      invariant(sample === undefined && host === undefined, "A reference cannot claim verified playback");
      references.push(name);
      continue;
    }
    invariant(kind === "direct-catalog", "Unknown source kind");
    invariant(typeof host === "string" && /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(host), "Invalid catalog host");
    const normalizedHost = host.replace(/^www\./, "");
    invariant(![...hosts].some(known => known === normalizedHost
      || known.endsWith("." + normalizedHost) || normalizedHost.endsWith("." + known)), "Duplicate catalog host");
    hosts.add(normalizedHost);
    if (sample === undefined) {
      unverifiedSources.push(name);
      continue;
    }
    invariant(sample && safeLink(sample.job) && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/actions\/runs\/\d+\/job\/\d+$/.test(sample.job)
      && !jobs.has(sample.job) && sample.keyRequired === false && sample.accountRequired === false
      && sample.nativePlaybackStarted === true && typeof sample.recordingId === "string" && CLEAN.test(sample.recordingId)
      && /^(?:CC BY(?:-SA)? [1-4]\.0|CC0 1\.0)$/.test(sample.license), "Invalid or incomplete playback evidence");
    jobs.add(sample.job);
    verifiedSources.push(name);
  }
  return { verifiedSources, unverifiedSources, references };
}

export function formatSummary(inventory) {
  const { verifiedSources, unverifiedSources, references } = summarizeInventory(inventory);
  const { snapshot } = inventory;
  return [
    `Velora ${snapshot.apkVersion}, Android ${snapshot.android}, ${snapshot.testedAt}`,
    `Verified sample playback without key/account: ${verifiedSources.length} (${verifiedSources.join(", ")})`,
    `Direct catalogs without an exact APK proof: ${unverifiedSources.length}`,
    `Architecture/discovery references not counted: ${references.length}`,
    snapshot.scope,
  ].join("\n");
}

if (import.meta.url.startsWith("file:") && process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(formatSummary(readInventory()));
}
