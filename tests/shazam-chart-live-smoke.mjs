import assert from "node:assert/strict";

const shazamCandidates = [
  ["Indonesia", "https://www.shazam.com/services/charts/csv/top-200/indonesia/"],
  ["Global", "https://www.shazam.com/services/charts/csv/top-200/world/"]
];
for (const [label, address] of shazamCandidates) {
  try {
    const response = await fetch(address, {
      headers: {
        accept: "*/*",
        "accept-language": "en-US",
        "x-shazam-platform": "IPHONE",
        "x-shazam-appversion": "14.1.0",
        "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
      },
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) continue;
    const csv = await response.text();
    const lines = csv.trim().split(/\r?\n/);
    const header = (lines[0] || "").replace(/^\uFEFF/, "").toLowerCase();
    if (lines.length >= 10 && header.includes("rank") && header.includes("artist") && header.includes("title")) {
      console.log("PASS Shazam chart discovery:", label, lines.length - 1, "rows");
      process.exit(0);
    }
  } catch {}
}

let selectedCountry = "";
let tracks = [];
for (const country of ["id", "us"]) {
  try {
    const response = await fetch(
      "https://rss.marketingtools.apple.com/api/v2/" + country + "/music/most-played/50/songs.json",
      {
        headers: { accept: "application/json", "user-agent": "ARYANZZMusic/1.0" },
        signal: AbortSignal.timeout(20000)
      }
    );
    if (!response.ok) continue;
    const payload = await response.json();
    const rows = payload?.feed?.results;
    if (Array.isArray(rows) && rows.length >= 10) {
      selectedCountry = country;
      tracks = rows;
      break;
    }
  } catch {}
}
assert.ok(selectedCountry && tracks.length >= 10,
  "Apple Music Indonesia or US chart fallback must include at least 10 chart tracks");
assert.ok(
  tracks.some(track =>
    typeof track?.name === "string" &&
    typeof track?.artistName === "string" &&
    typeof track?.url === "string" && track.url.startsWith("https://")
  ),
  "Apple Music chart fallback must include official store links"
);
console.log("PASS chart discovery fallback: Apple Music "
  + (selectedCountry === "id" ? "Indonesia" : "US")
  + " Top 50", tracks.length, "songs (Shazam endpoint unavailable)");
