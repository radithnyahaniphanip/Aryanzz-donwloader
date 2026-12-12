import test from "node:test";
import assert from "node:assert/strict";
import {
  catalogFtsExpression,
  classifyDj,
  decodeCatalogCursor,
  encodeCatalogCursor,
  isReusableLicense,
  normalizeTrack
} from "../src/velora-music-catalog.js";

test("FTS expression tokenizes safely and ignores punctuation", () => {
  assert.equal(catalogFtsExpression("DJ remix!!!"), '"dj"* AND "remix"*');
  assert.equal(catalogFtsExpression("!!!"), "");
  assert.equal(catalogFtsExpression('" OR *'), '"or"*');
  assert.equal(catalogFtsExpression("musik musik DJ"), '"musik"* AND "dj"*');
});

test("license gate accepts only explicit reusable CC and public-domain URLs", () => {
  assert.equal(isReusableLicense("by", "https://creativecommons.org/licenses/by/4.0/"), true);
  assert.equal(isReusableLicense("by-sa", "https://creativecommons.org/licenses/by-sa/4.0/"), true);
  assert.equal(isReusableLicense("cc0", "https://creativecommons.org/publicdomain/zero/1.0/"), true);
  assert.equal(isReusableLicense("pdm", "https://creativecommons.org/publicdomain/mark/1.0/"), true);
  assert.equal(isReusableLicense("by-nc", "https://creativecommons.org/licenses/by-nc/4.0/"), false);
  assert.equal(isReusableLicense("by-nd", "https://creativecommons.org/licenses/by-nd/4.0/"), false);
  assert.equal(isReusableLicense("by", "https://example.com/licenses/by/4.0/"), false);
  assert.equal(isReusableLicense("by", "http://creativecommons.org/licenses/by/4.0/"), false);
  assert.equal(isReusableLicense("by", "https://creativecommons.org/licenses/by/5.0/"), false);
});

test("DJ classification uses track metadata, not the search seed", () => {
  assert.equal(classifyDj("Breakbeat Party Mix", "DJ Arya", "Electronic"), true);
  assert.equal(classifyDj("Pop Song", "A Singer", "Pop", "acoustic"), false);
  assert.equal(classifyDj("Viral Nightcore Edit", "Producer", "Electronic"), true);
});

test("cursor round-trips Unicode provider IDs and rejects malformed cursors", () => {
  const row = { updated_at: 1734000000000, id: "internet_archive:musik/lagu-日本.mp3" };
  const encoded = encodeCatalogCursor(row);
  assert.ok(encoded);
  assert.deepEqual(decodeCatalogCursor(encoded), row);
  assert.equal(decodeCatalogCursor("not-a-cursor"), null);
  assert.equal(decodeCatalogCursor(""), null);
});

test("catalog normalizer rejects non-reusable and unsafe media URLs", () => {
  const base = {
    provider: "openverse", providerId: "track-1", title: "Open Song",
    artist: "Open Artist", durationMs: 90000,
    sourceUrl: "https://example.org/track/1",
    streamUrl: "https://cdn.example.org/audio/1.mp3",
    licenseCode: "by", licenseUrl: "https://creativecommons.org/licenses/by/4.0/"
  };
  const accepted = normalizeTrack(base, "DJ remix");
  assert.ok(accepted);
  assert.equal(accepted.isPlayable, 1);
  assert.equal(accepted.license, "CC BY 4.0");
  assert.equal(accepted.isDj, 0);
  assert.equal(accepted.searchText.includes("dj remix"), false);
  assert.equal(accepted.downloadable, undefined);
  assert.equal(normalizeTrack({...base, licenseCode:"by-nc",
    licenseUrl:"https://creativecommons.org/licenses/by-nc/4.0/"}, "open song"), null);
  assert.equal(normalizeTrack({...base, streamUrl:"http://cdn.example.org/audio/1.mp3"}, "open song"), null);
});

test("Audius public-stream metadata never asserts download permission", () => {
  const track = normalizeTrack({
    provider:"audius",providerId:"abc123",title:"Public DJ Mix",artist:"Creator",
    durationMs:120000,sourceUrl:"https://audius.co/creator/public-dj-mix",
    publicStream:true,genre:"Electronic"
  }, "DJ remix");
  assert.ok(track);
  assert.equal(track.streamUrl, "");
  assert.equal(track.license, "Streaming publik Audius (bukan lisensi unduh)");
  assert.equal(track.isDj, 1);
});
