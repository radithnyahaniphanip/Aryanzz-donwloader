import test from "node:test";
import assert from "node:assert/strict";
import { fetchVeloraJamendoCatalog } from "./velora-jamendo-catalog.mjs";

const fakeId = "fixture_private_123";
const env = {
  JAMENDO_CLIENT_ID: fakeId,
  VELORA_JAMENDO_CATALOG_ENABLED: "1",
  VELORA_JAMENDO_TERMS_APPROVED: "1",
};
const TODAY = "2026-12-10";
function row(id, overrides = {}) {
  return {
    id, artist_id: "25", name: "Karya " + id, artist_name: "Musisi Contoh", duration: 125,
    audio: "https://prod-1.storage.jamendo.com/?trackid=" + id + "&format=mp32&from=app-fixture",
    audiodownload: "https://untrusted.example.invalid/download/" + id, audiodownload_allowed: false,
    album_image: "https://untrusted.example.invalid/cover/" + id,
    shareurl: "https://www.jamendo.com/track/" + id,
    license_ccurl: "http://creativecommons.org/licenses/by-sa/4.0/",
    releasedate: "2026-12-01", musicinfo: { lang: "id" }, ...overrides,
  };
}
function response(rows) {
  return new Response(JSON.stringify({ headers: { status: "success", code: 0 }, results: rows }), {
    headers: { "content-type": "application/json" },
  });
}

test("disabled unless operator ID and both policy switches are present; no network", async () => {
  let called = false;
  for (const cfg of [{}, { JAMENDO_CLIENT_ID: fakeId }, {
    ...env, VELORA_JAMENDO_CATALOG_ENABLED: "0",
  }, { ...env, VELORA_JAMENDO_TERMS_APPROVED: "0" }, { ...env, JAMENDO_CLIENT_ID: "" }]) {
    const result = await fetchVeloraJamendoCatalog({ env: cfg, fetcher: async () => { called = true; } });
    assert.deepEqual(result, { status: "disabled", tracks: [] });
  }
  assert.equal(called, false);
});

test("official latest query and exact playable-candidate output; streams even if provider downloads are off", async () => {
  const rows = [
    row("72"), row("73", {
      releasedate: "2026-12-09", license_ccurl: "https://creativecommons.org/publicdomain/zero/1.0/",
      audiodownload_allowed: true,
    }),
    row("74", { releasedate: "2026-12-09", license_ccurl: "https://creativecommons.org/licenses/by/4.0/" }),
  ];
  const res = await fetchVeloraJamendoCatalog({ env, today: TODAY, language: "id", fetcher: async (input, opts) => {
    const url = new URL(input);
    assert.equal(url.origin + url.pathname, "https://api.jamendo.com/v3.0/tracks/");
    assert.equal(url.searchParams.get("client_id"), fakeId);
    assert.equal(url.searchParams.get("order"), "releasedate_desc");
    assert.equal(url.searchParams.get("lang"), "id");
    assert.equal(url.searchParams.get("include"), "musicinfo");
    assert.equal(opts.redirect, "error");
    return response(rows);
  } });
  assert.equal(res.status, "candidates");
  assert.equal(res.label, "Rilisan terbaru di Jamendo");
  assert.deepEqual(res.tracks.map(x => x.id), ["73", "74", "72"]);
  assert.deepEqual(res.tracks.map(x => x.license), ["CC0 1.0", "CC BY 4.0", "CC BY-SA 4.0"]);
  const track = res.tracks.at(-1);
  assert.equal(track.streamUrl, "https://prod-1.storage.jamendo.com/?trackid=72&format=mp32");
  assert.equal(track.sourceUrl, "https://www.jamendo.com/track/72");
  assert.equal(track.licenseUrl, "https://creativecommons.org/licenses/by-sa/4.0/");
  assert.match(track.attribution, /Karya 72 · Musisi Contoh · Jamendo/);
  for (const candidate of res.tracks) assert.equal(candidate.downloadable, false);
  assert.doesNotMatch(JSON.stringify(res), /fixture_private|untrusted\.example\.invalid|app-fixture/);
});

test("rejects wrong IDs, source, language, dates, stream redirects/track mismatches and incompatible licenses", async () => {
  const rows = [
    row("0"), row("801", { artist_id: "" }), row("802", { shareurl: "https://www.jamendo.com/track/803" }),
    row("803", { audio: "https://prod-1.storage.jamendo.com/?trackid=1&format=mp32" }),
    row("804", { audio: "https://prod-1.storage.jamendo.com.evil.example/?trackid=804&format=mp32" }),
    row("805", { audio: "https://prod-1.storage.jamendo.com/download/track/805/mp32/" }),
    row("806", { audio: "https://prod-1.storage.jamendo.com/?trackid=806&trackid=9&format=mp32" }),
    row("807", { audio: "https://prod-1.storage.jamendo.com/?trackid=807&format=mp32&token=" + fakeId }),
    row("808", { license_ccurl: "https://creativecommons.org/licenses/by-nc/4.0/" }),
    row("809", { license_ccurl: "https://creativecommons.org/licenses/by-nd/4.0/" }),
    row("810", { license_ccurl: "https://creativecommons.org/publicdomain/mark/1.0/" }),
    row("811", { license_ccurl: "https://creativecommons.org/licenses/by/4.0/deed.id" }),
    row("812", { musicinfo: { lang: "en" } }), row("813", { musicinfo: {} }),
    row("814", { releasedate: "2026-12-11" }), row("815", { releasedate: "2026-02-31" }),
    row("816", { name: "" }), row("817", { artist_name: fakeId }), row("900"), row("900"),
  ];
  const result = await fetchVeloraJamendoCatalog({ env, today: TODAY, language: "id", fetcher: async () => response(rows) });
  assert.deepEqual(result.tracks.map(x => x.id), ["900"]);
});

test("popular preserves eligible weekly provider ranking, not release-date or global chart ordering", async () => {
  const result = await fetchVeloraJamendoCatalog({ env, today: TODAY, mode: "popular", fetcher: async input => {
    const url = new URL(input);
    assert.equal(url.searchParams.get("order"), "popularity_week_desc");
    assert.equal(url.searchParams.get("lang"), null);
    return response([row("93"), row("96", { releasedate: "2026-12-09", musicinfo: { lang: "en" } })]);
  } });
  assert.deepEqual(result.tracks.map(x => x.id), ["93", "96"]);
  assert.equal(result.label, "Populer minggu ini di Jamendo");
});

test("suspended, unsafe response or transport errors fail closed without disclosing server credentials", async () => {
  for (const fetcher of [
    async () => new Response(JSON.stringify({ headers: { status: "failed", code: 11 }, results: [] }), {
      headers: { "content-type": "application/json" },
    }),
    async () => new Response("not json"),
    async () => new Response(" ".repeat(512 * 1024 + 1), { headers: { "content-type": "application/json" } }),
    async () => { throw new Error("secret query: " + fakeId); },
  ]) await assert.rejects(fetchVeloraJamendoCatalog({ env, fetcher }), { message: "Jamendo catalog unavailable" });
  await assert.rejects(fetchVeloraJamendoCatalog({ env, language: "en&limit=1000" }), {
    message: "Invalid Jamendo catalog request",
  });
});
