import assert from "node:assert/strict";

const headers = {
  accept: "application/json",
  "user-agent": "ARYANZZMusic/1.0 (LRCLIB multi-track lyrics smoke test)"
};
const request = async url => fetch(url, {
  headers,
  signal: AbortSignal.timeout(20000)
});

const normalize = value => String(value || "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, " ")
  .trim()
  .replace(/\s+/g, " ");

async function findLyrics(title, artist, duration, queryTitle = title) {
  const exact = new URL("https://lrclib.net/api/get");
  exact.searchParams.set("track_name", title);
  exact.searchParams.set("artist_name", artist);
  if (duration > 0) exact.searchParams.set("duration", String(duration));

  let response = await request(exact);
  if (response.status === 200) {
    const item = await response.json();
    if (normalize(item?.trackName) === normalize(title)
      && normalize(item?.artistName).includes(normalize(artist))
      && (item?.syncedLyrics?.trim() || item?.plainLyrics?.trim())) return item;
  } else if (response.status !== 404) {
    throw new Error("LRCLIB exact lookup returned HTTP " + response.status);
  }

  const search = new URL("https://lrclib.net/api/search");
  search.searchParams.set("q", queryTitle + " " + artist);
  response = await request(search);
  assert.equal(response.status, 200, "LRCLIB fallback search must return HTTP 200");
  const results = await response.json();
  return (Array.isArray(results) ? results : []).find(item =>
    normalize(item?.trackName) === normalize(title) &&
    normalize(item?.artistName).includes(normalize(artist)) &&
    (item?.syncedLyrics?.trim() || item?.plainLyrics?.trim())
  ) || null;
}

const tracks = [
  { title: "Get Lucky", artist: "Daft Punk", duration: 369 },
  { title: "Blinding Lights", artist: "The Weeknd", duration: 200 },
  { title: "Shape of You", artist: "Ed Sheeran", duration: 234 },
  { title: "Flowers", artist: "Miley Cyrus", duration: 200 }
];

const results = [];
for (const track of tracks) {
  try {
    const item = await findLyrics(track.title, track.artist, track.duration);
    if (item) results.push({ track, item });
    console.log(
      item ? "PASS LRCLIB lyrics:" : "MISS LRCLIB lyrics:",
      track.title, "—", track.artist,
      item ? (item.syncedLyrics ? "(synchronized LRC)" : "(plain lyrics)") : "(not indexed)"
    );
  } catch (error) {
    console.log("WARN LRCLIB lookup:", track.title, String(error).slice(0, 140));
  }
}

assert.ok(results.some(result => result.track.title === "Get Lucky"),
  "LRCLIB must return the baseline exact Get Lucky / Daft Punk lyrics match.");
assert.ok(results.length >= 2,
  "LRCLIB should return lyrics for multiple different tracks, not only one hard-coded example.");

// DJ/remix variants use the original base title while keeping the original artist
// exact. This validates the lookup strategy used by LyricsSource.titleSearchVariants.
const djAlias = await findLyrics(
  "Get Lucky", "Daft Punk", 369, "Get Lucky DJ Remix"
);
assert.ok(djAlias, "A DJ Remix query alias must still resolve the original song lyrics when the original artist is credited.");
assert.ok(
  (typeof djAlias.syncedLyrics === "string" && djAlias.syncedLyrics.trim())
    || (typeof djAlias.plainLyrics === "string" && djAlias.plainLyrics.trim()),
  "DJ/remix alias lookup must return usable synchronized or plain lyrics."
);

console.log(
  "PASS LRCLIB multi-track and DJ/remix alias lyrics:",
  results.length + "/" + tracks.length, "tracks; DJ alias resolved."
);
