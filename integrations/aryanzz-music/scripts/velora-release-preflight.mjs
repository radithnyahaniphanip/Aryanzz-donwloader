import path from "node:path";
import { pathToFileURL } from "node:url";

const candidatePackage = "app.aryanzz.velora.music";
const maxVersionCode = 2_100_000_000;
const channels = new Set(["play", "direct-apk"]);

function versionCode(value, name, minimum) {
  if (typeof value !== "string" || !/^(?:0|[1-9][0-9]*)$/u.test(value)) {
    throw new Error(name + " must use whole decimal digits.");
  }
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < minimum || n > maxVersionCode) {
    throw new Error(name + " is outside Android's release version-code range.");
  }
  return n;
}

function publicFingerprint(value) {
  if (typeof value !== "string") throw new Error("A public certificate SHA-256 fingerprint is required.");
  const raw = value.trim();
  if (!/^(?:[a-f0-9]{64}|[a-f0-9]{2}(?::[a-f0-9]{2}){31})$/iu.test(raw)) {
    throw new Error("Expected a public certificate SHA-256 fingerprint, not a key or credential.");
  }
  const hex = raw.toLowerCase().replaceAll(":", "");
  if (new Set(hex.match(/.{2}/gu)).size === 1) throw new Error("Certificate fingerprint cannot be a placeholder.");
}

export function validateReleasePlan({ packageId, channel, code, precedingCode, fingerprint }) {
  if (packageId !== candidatePackage) throw new Error("Expected the separate, proposed Velora release package.");
  if (!channels.has(channel)) throw new Error("Choose either Play or direct APK distribution.");
  const version = versionCode(code, "Candidate version", 1);
  const previous = versionCode(precedingCode, "Previous version", 0);
  if (version <= previous) throw new Error("Candidate version must exceed the previous version.");
  publicFingerprint(fingerprint);
  // The preflight validates format/consistency only. No signer or availability is established.
  return Object.freeze({ packageId, channel, version, previous, buildEnabled: false, publicationEnabled: false });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const result = validateReleasePlan({
      packageId: process.env.VELORA_PREFLIGHT_PACKAGE,
      channel: process.env.VELORA_PREFLIGHT_CHANNEL,
      code: process.env.VELORA_PREFLIGHT_VERSION,
      precedingCode: process.env.VELORA_PREFLIGHT_PREVIOUS_VERSION,
      fingerprint: process.env.VELORA_PREFLIGHT_PUBLIC_CERT_SHA256,
    });
    console.log("Velora release metadata preflight passed.");
    console.log(JSON.stringify(result));
    console.log("Signing, release builds and publication remain disabled. No APK was generated.");
  } catch (error) {
    console.error("Velora preflight blocked:", error.message);
    process.exitCode = 1;
  }
}
