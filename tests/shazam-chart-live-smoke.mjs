import assert from "node:assert/strict";

const candidates = [
  ["Indonesia", "https://www.shazam.com/services/charts/csv/top-200/indonesia/"],
  ["Global", "https://www.shazam.com/services/charts/csv/top-200/world/"]
];
let selected = null;
for (const [label, address] of candidates) {
  try {
    const response = await fetch(address, {
      headers: { accept: "text/csv,text/plain,*/*", "user-agent": "ARYANZZMusic/1.0" },
      signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) continue;
    const csv = await response.text();
    const lines = csv.trim().split(/\r?\n/);
    if (lines.length < 3) continue;
    const header = lines[0].replace(/^\uFEFF/, "").toLowerCase();
    if (!header.includes("rank") || !header.includes("artist") || !header.includes("title")) continue;
    selected = { label, lines };
    break;
  } catch {}
}
assert.ok(selected, "Shazam must return Indonesia or global Top 200 CSV data");
assert.ok(selected.lines.length >= 10, "Shazam chart should contain multiple ranked songs");
console.log("PASS Shazam chart discovery:", selected.label, selected.lines.length - 1, "rows");
