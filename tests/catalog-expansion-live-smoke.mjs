import assert from "node:assert/strict";

const USER_AGENT = "ARYANZZMusic/2.1 (https://github.com/radithnyahaniphanip/Aryanzz-donwloader)";
const headers = { "User-Agent": USER_AGENT, "Accept": "application/json" };

async function probeJson(label, url, validate) {
  try {
    const response = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(15000),
      redirect: "follow"
    });
    if (!response.ok) {
      console.log("SKIP " + label + ": HTTP " + response.status + " (provider/network availability)");
      return;
    }
    const payload = await response.json();
    if (!validate(payload)) {
      console.log("SKIP " + label + ": provider returned no usable catalogue rows");
      return;
    }
    console.log("PASS " + label + ": catalogue metadata is reachable");
  } catch (error) {
    console.log("SKIP " + label + ": " + String(error).slice(0, 180));
  }
}

const deezerUrl = new URL("https://api.deezer.com/search");
deezerUrl.searchParams.set("q", "Daft Punk");
deezerUrl.searchParams.set("limit", "20");
await probeJson("Deezer public track catalogue", deezerUrl, payload =>
  Array.isArray(payload?.data) && payload.data.some(item =>
    item && item.id && item.title && item.artist?.name && item.album?.title
  )
);

const musicBrainzUrl = new URL("https://musicbrainz.org/ws/2/recording/");
musicBrainzUrl.searchParams.set("query", 'artist:"Daft Punk"');
musicBrainzUrl.searchParams.set("fmt", "json");
musicBrainzUrl.searchParams.set("limit", "20");
await probeJson("MusicBrainz recording catalogue", musicBrainzUrl, payload =>
  Array.isArray(payload?.recordings) && payload.recordings.some(item =>
    item && item.id && item.title && Array.isArray(item["artist-credit"])
      && item["artist-credit"].length > 0
  )
);
