import assert from "node:assert/strict";
import { youtubeHomeFeed } from "../src/index.js";

const originalFetch = globalThis.fetch;
const originalCaches = globalThis.caches;
const makeVideo = (id, title) => ({
  videoRenderer: {
    videoId: id,
    title: { simpleText: title },
    thumbnail: { thumbnails: [{ url: "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg", width: 480 }] },
    ownerText: { simpleText: "ARYANZZ QA Channel" },
    lengthText: { simpleText: "12:34" }
  }
});
const firstPage = {
  contents: {
    richGridRenderer: {
      contents: [
        { richItemRenderer: { content: makeVideo("abcdefghijk", "Feed video one") } },
        { continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token: "feed-next-page-token" } } } }
      ]
    }
  }
};
const secondPage = {
  onResponseReceivedActions: [
    { appendContinuationItemsAction: { continuationItems: [{ richItemRenderer: { content: makeVideo("lmnopqrstuv", "Feed video two") } }] } }
  ]
};

try {
  let calls = 0;
  globalThis.fetch = async (url, options) => {
    calls++;
    assert.equal(String(url), "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false");
    assert.equal(options.method, "POST");
    assert.ok(options.headers["x-youtube-client-name"]);
    const payload = JSON.parse(options.body);
    assert.equal(payload.browseId, "FEwhat_to_watch");
    return new Response(JSON.stringify(firstPage), { status: 200, headers: { "content-type": "application/json" } });
  };
  const firstResponse = await youtubeHomeFeed(new Request("https://worker.test/api/youtube/home-feed"));
  const first = await firstResponse.json();
  assert.equal(firstResponse.status, 200);
  assert.equal(first.ok, true);
  assert.equal(first.results.length, 1);
  assert.equal(first.results[0].title, "Feed video one");
  assert.equal(first.continuation, "feed-next-page-token");
  assert.equal(first.hasMore, true);
  assert.ok(calls >= 1);

  globalThis.fetch = async (_url, options) => {
    const payload = JSON.parse(options.body);
    assert.equal(payload.continuation, "feed-next-page-token");
    assert.equal(payload.browseId, undefined);
    return new Response(JSON.stringify(secondPage), { status: 200, headers: { "content-type": "application/json" } });
  };
  const nextResponse = await youtubeHomeFeed(new Request("https://worker.test/api/youtube/home-feed?continuation=feed-next-page-token"));
  const next = await nextResponse.json();
  assert.equal(nextResponse.status, 200);
  assert.equal(next.ok, true);
  assert.equal(next.results[0].title, "Feed video two");

  let allowPopularFallback = true;
  let allowVideoLucu = false;
  let allowLoopedVideoLucu = false;
  let allowTravelFallback = false;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address === "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false") {
      return new Response("YouTube browse blocked", { status: 503 });
    }
    if (address === "https://www.youtube.com/youtubei/v1/search?prettyPrint=false") {
      const payload = JSON.parse(options.body);
      const isInitial = allowPopularFallback && payload.query === "podcast Indonesia full episode";
      const isSecondPageFallback = allowVideoLucu && payload.query === "dokumenter Indonesia lengkap";
      const isLoopedFallback = allowLoopedVideoLucu && payload.query === "gameplay Indonesia full episode";
      const isTravelFallback = allowTravelFallback && payload.query === "travel vlog Indonesia full";
      const title = isInitial
        ? "Video Populer Indonesia - Feed Fallback Test"
        : isLoopedFallback
          ? "Video Lucu Indonesia - Feed Fallback Loop Test"
          : isTravelFallback
            ? "Travel Indonesia - Feed Fallback Skip Test"
            : "Video Lucu Indonesia - Feed Fallback Test";
      const id = isInitial ? "zyxwvutsrqp" : (isLoopedFallback ? "ponmlkjihgf" : isTravelFallback ? "qwertyuiopa" : "abcdefghijk");
      const items = isInitial || isSecondPageFallback || isLoopedFallback || isTravelFallback ? [makeVideo(id, title)] : [];
      return new Response(JSON.stringify({
        contents: { twoColumnSearchResultsRenderer: { primaryContents: {
          sectionListRenderer: { contents: [{ itemSectionRenderer: { contents: items } }] }
        } } }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (address.startsWith("https://www.youtube.com/results")) {
      return new Response("YouTube HTML blocked", { status: 503 });
    }
    if (address.startsWith("https://raw.githubusercontent.com/TeamPiped/")) {
      return new Response("Piped directory unavailable", { status: 503 });
    }
    if (address.startsWith("https://api.invidious.io/")) {
      return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
    }
    return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
  };

  const fallbackResponse = await youtubeHomeFeed(new Request("https://worker.test/api/youtube/home-feed"));
  const fallback = await fallbackResponse.json();
  assert.equal(fallbackResponse.status, 200);
  assert.equal(fallback.ok, true);
  assert.equal(fallback.fallbackUsed, true);
  assert.equal(fallback.query, "podcast Indonesia full episode");
  assert.equal(fallback.results[0].title, "Video Populer Indonesia - Feed Fallback Test");
  assert.equal(fallback.continuation, "aryanzz-home-feed:1:1");
  assert.equal(fallback.hasMore, true);
  allowPopularFallback = false;

  allowVideoLucu = true;
  const fallbackNextResponse = await youtubeHomeFeed(new Request(
    "https://worker.test/api/youtube/home-feed?continuation=aryanzz-home-feed%3A1"
  ));
  const fallbackNext = await fallbackNextResponse.json();
  assert.equal(fallbackNextResponse.status, 200);
  assert.equal(fallbackNext.ok, true);
  assert.equal(fallbackNext.query, "dokumenter Indonesia lengkap");
  assert.equal(fallbackNext.results[0].title, "Video Lucu Indonesia - Feed Fallback Test");
  assert.equal(fallbackNext.continuation, "aryanzz-home-feed:2:1");
  allowVideoLucu = false;

  allowLoopedVideoLucu = true;
  const fallbackLoopResponse = await youtubeHomeFeed(new Request(
    "https://worker.test/api/youtube/home-feed?continuation=aryanzz-home-feed%3A9"
  ));
  const fallbackLoop = await fallbackLoopResponse.json();
  assert.equal(fallbackLoopResponse.status, 200);
  assert.equal(fallbackLoop.ok, true);
  assert.equal(fallbackLoop.query, "gameplay Indonesia full episode", "The fallback cursor must wrap around the category list after the final category");
  assert.equal(fallbackLoop.results[0].title, "Video Lucu Indonesia - Feed Fallback Loop Test");
  assert.equal(fallbackLoop.continuation, "aryanzz-home-feed:12:1");
  assert.equal(fallbackLoop.hasMore, true);
  allowLoopedVideoLucu = false;

  // If a whole three-query category batch has no long-form results, the feed
  // must skip forward to the next batch instead of returning HTTP 502.
  allowTravelFallback = true;
  const skippedEmptyBatchResponse = await youtubeHomeFeed(new Request(
    "https://worker.test/api/youtube/home-feed?continuation=aryanzz-home-feed%3A3"
  ));
  const skippedEmptyBatch = await skippedEmptyBatchResponse.json();
  assert.equal(skippedEmptyBatchResponse.status, 200);
  assert.equal(skippedEmptyBatch.ok, true);
  assert.equal(skippedEmptyBatch.query, "travel vlog Indonesia full");
  assert.equal(skippedEmptyBatch.results[0].title, "Travel Indonesia - Feed Fallback Skip Test");
  assert.equal(skippedEmptyBatch.continuation, "aryanzz-home-feed:7:1");
  allowTravelFallback = false;

  // If browse, InnerTube search, YouTube HTML, Piped and Invidious all fail,
  // Home must still use the same free public-search provider as title search.
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address === "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false"
      || address === "https://www.youtube.com/youtubei/v1/search?prettyPrint=false"
      || address.startsWith("https://www.youtube.com/results")) {
      return new Response("YouTube unavailable", { status: 503 });
    }
    if (address.startsWith("https://raw.githubusercontent.com/TeamPiped/")) {
      return new Response("Piped directory unavailable", { status: 503 });
    }
    if (address.startsWith("https://api.invidious.io/")) {
      return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
    }
    if (/^https:\/\/(?:pipedapi(?:-libre)?|piped-api|api\.piped)\./i.test(address)
      || /^https:\/\/(?:inv\.|invidious\.)/i.test(address)) {
      return new Response("Provider unavailable", { status: 503 });
    }
    if (address.startsWith("https://btch-downloader-api-green.vercel.app/api/download/youtube-search?")) {
      const query = new URL(address).searchParams.get("query") || "Home";
      return new Response(JSON.stringify({
        success: true,
        normalized: { items: [
          {
            title: "Playlist result must not appear in the video feed · " + query,
            url: "https://youtube.com/playlist?list=PL4fGSI1pDJn5QPpj0R4vVgRWk8sSq549G",
            thumbnail: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",
            channel: "ARYANZZ QA Channel"
          },
          {
            title: "Free public Home fallback · " + query,
            url: "https://youtube.com/watch?v=abcdefghijk",
            thumbnail: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",
            channel: "ARYANZZ QA Channel",
            meta: "12:34"
          },
          {
            title: "Unknown duration must not enter Home · " + query,
            url: "https://youtube.com/watch?v=unknowndur1",
            thumbnail: "https://i.ytimg.com/vi/unknowndur1/hqdefault.jpg",
            channel: "ARYANZZ QA Channel"
          },
          {
            title: "Short clip must not enter Home · " + query,
            url: "https://youtube.com/watch?v=shortdur123",
            thumbnail: "https://i.ytimg.com/vi/shortdur123/hqdefault.jpg",
            channel: "ARYANZZ QA Channel",
            meta: "1:30"
          }
        ] }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    throw new Error("Unexpected fallback request: " + address);
  };
  const freeFallbackResponse = await youtubeHomeFeed(new Request("https://worker.test/api/youtube/home-feed"));
  const freeFallback = await freeFallbackResponse.json();
  assert.equal(freeFallbackResponse.status, 200);
  assert.equal(freeFallback.ok, true);
  assert.equal(freeFallback.fallbackUsed, true);
  assert.equal(freeFallback.provider, "YouTube free public search");
  assert.equal(freeFallback.results.length, 1, "Playlist URLs must be excluded from the Home video feed");
  assert.equal(freeFallback.results[0].url, "https://youtube.com/watch?v=abcdefghijk");
  assert.match(freeFallback.results[0].title, /^Free public Home fallback/);
  assert.equal(freeFallback.results[0].searchOnly, true);
  assert.equal(freeFallback.results[0].duration, 754, "Public-search duration labels must be normalized to seconds for long-form video cards");
  assert.equal(freeFallback.results[0].durationSeconds, 754, "Home cards must expose verified duration seconds to Android and live QA");
  assert.ok(freeFallback.results.every(item => item.durationSeconds > 180 && !item.isShort), "Home must exclude Shorts and unknown-duration videos");
  assert.equal(freeFallback.continuation, "aryanzz-home-feed:1:1");

  // A browse page containing only Shorts and sub-three-minute clips must
  // fall through to a long-form search result instead of polluting Home.
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address === "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false") {
      const shortClip = makeVideo("shortclip12", "Fifteen second clip");
      shortClip.videoRenderer.lengthText = { simpleText: "0:15" };
      const shortsRenderer = {
        reelItemRenderer: {
          videoId: "shortreel12",
          title: { simpleText: "Shorts-only browse result" },
          lengthText: { simpleText: "0:20" },
          thumbnail: { thumbnails: [{ url: "https://i.ytimg.com/vi/shortreel12/hqdefault.jpg", width: 480 }] }
        }
      };
      return new Response(JSON.stringify({
        contents: { richGridRenderer: { contents: [
          { richItemRenderer: { content: shortClip } },
          { richItemRenderer: { content: shortsRenderer } }
        ] } }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (address === "https://www.youtube.com/youtubei/v1/search?prettyPrint=false") {
      const payload = JSON.parse(options.body);
      const results = payload.query === "podcast Indonesia full episode"
        ? [makeVideo("longvid1234", "Podcast Indonesia Full Episode")]
        : [];
      return new Response(JSON.stringify({
        contents: { twoColumnSearchResultsRenderer: { primaryContents: {
          sectionListRenderer: { contents: [{ itemSectionRenderer: { contents: results } }] }
        } } }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (address.startsWith("https://www.youtube.com/results")) {
      return new Response("YouTube HTML blocked", { status: 503 });
    }
    if (address.startsWith("https://raw.githubusercontent.com/TeamPiped/")) {
      return new Response("Piped directory unavailable", { status: 503 });
    }
    if (address.startsWith("https://api.invidious.io/")) {
      return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
    }
    if (/^https:\/\/(?:pipedapi(?:-libre)?|piped-api|api\.piped)\./i.test(address)
      || /^https:\/\/(?:inv\.|invidious\.)/i.test(address)) {
      return new Response("Provider unavailable", { status: 503 });
    }
    if (address.startsWith("https://btch-downloader-api-green.vercel.app/api/download/youtube-search?")) {
      return new Response(JSON.stringify({ success: false }), { status: 503 });
    }
    throw new Error("Unexpected long-form fallback request: " + address);
  };
  const longFormFallbackResponse = await youtubeHomeFeed(new Request("https://worker.test/api/youtube/home-feed"));
  const longFormFallback = await longFormFallbackResponse.json();
  assert.equal(longFormFallbackResponse.status, 200);
  assert.equal(longFormFallback.ok, true);
  assert.equal(longFormFallback.fallbackUsed, true);
  assert.equal(longFormFallback.query, "podcast Indonesia full episode");
  assert.equal(longFormFallback.results.length, 1);
  assert.equal(longFormFallback.results[0].title, "Podcast Indonesia Full Episode");
  assert.equal(longFormFallback.results[0].duration, 754);
  assert.equal(longFormFallback.results[0].kind, "video");

  // A tested Piped public instance is kept at the front of the failover
  // list so Home does not depend on a single Invidious search host.
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address === "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false"
      || address === "https://www.youtube.com/youtubei/v1/search?prettyPrint=false"
      || address.startsWith("https://www.youtube.com/results")) {
      return new Response("YouTube unavailable", { status: 503 });
    }
    if (address.startsWith("https://raw.githubusercontent.com/TeamPiped/")) {
      return new Response("Piped directory unavailable", { status: 503 });
    }
    if (address.startsWith("https://api.invidious.io/")) {
      return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
    }
    if (address.startsWith("https://pipedapi.ducks.party/search?")) {
      return new Response(JSON.stringify({ items: [{
        type: "stream",
        title: "Podcast Indonesia Full Episode · Piped Home failover",
        url: "/watch?v=abcdefghijk",
        thumbnail: "https://piped-proxy.ducks.party/vi/abcdefghijk/hqdefault.jpg",
        uploaderName: "Podcast Indonesia",
        duration: 754
      }] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (/^https:\/\/(?:pipedapi(?:-libre)?|piped-api|api\.piped)\./i.test(address)
      || /^https:\/\/(?:inv\.|invidious\.)/i.test(address)) {
      return new Response("Provider unavailable", { status: 503 });
    }
    if (address.startsWith("https://btch-downloader-api-green.vercel.app/api/download/youtube-search?")) {
      return new Response(JSON.stringify({ success: false }), { status: 503 });
    }
    throw new Error("Unexpected Piped failover request: " + address);
  };
  const pipedFallbackResponse = await youtubeHomeFeed(new Request("https://worker.test/api/youtube/home-feed"));
  const pipedFallback = await pipedFallbackResponse.json();
  assert.equal(pipedFallbackResponse.status, 200);
  assert.equal(pipedFallback.ok, true);
  assert.equal(pipedFallback.provider, "Piped public instances");
  assert.equal(pipedFallback.results[0].url, "https://www.youtube.com/watch?v=abcdefghijk");
  assert.equal(pipedFallback.results[0].durationSeconds, 754);

  // A continuation should request the next topic with bounded provider
  // fan-out; do not launch three topic searches at once against public mirrors.
  let activePipedContinuation = 0;
  let maxActivePipedContinuation = 0;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address === "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false"
      || address === "https://www.youtube.com/youtubei/v1/search?prettyPrint=false"
      || address.startsWith("https://www.youtube.com/results")) {
      return new Response("YouTube unavailable", { status: 503 });
    }
    if (address.startsWith("https://pipedapi.ducks.party/search?")) {
      activePipedContinuation++;
      maxActivePipedContinuation = Math.max(maxActivePipedContinuation, activePipedContinuation);
      const query = new URL(address).searchParams.get("q") || "";
      await new Promise(resolve => setTimeout(resolve, 10));
      activePipedContinuation--;
      return new Response(JSON.stringify({ items: [{
        type: "stream",
        title: query === "dokumenter Indonesia lengkap"
          ? "Dokumenter Indonesia lengkap · Piped continuation"
          : "Podcast Indonesia Full Episode · Piped continuation",
        url: "/watch?v=lmnopqrstuv",
        thumbnail: "https://piped-proxy.ducks.party/vi/lmnopqrstuv/hqdefault.jpg",
        uploaderName: "Podcast Indonesia",
        duration: 754
      }] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (address.startsWith("https://raw.githubusercontent.com/TeamPiped/")) {
      return new Response("Piped directory unavailable", { status: 503 });
    }
    if (address.startsWith("https://api.invidious.io/")) {
      return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
    }
    if (/^https:\/\/(?:pipedapi(?:-libre)?|piped-api|api\.piped)\./i.test(address)
      || /^https:\/\/(?:inv\.|invidious\.)/i.test(address)) {
      return new Response("Provider unavailable", { status: 503 });
    }
    if (address.startsWith("https://btch-downloader-api-green.vercel.app/api/download/youtube-search?")) {
      return new Response(JSON.stringify({ success: false }), { status: 503 });
    }
    throw new Error("Unexpected Piped continuation request: " + address);
  };
  const pipedContinuationResponse = await youtubeHomeFeed(new Request(
    "https://worker.test/api/youtube/home-feed?continuation=aryanzz-home-feed%3A1%3A1"
  ));
  const pipedContinuation = await pipedContinuationResponse.json();
  assert.equal(pipedContinuationResponse.status, 200);
  assert.equal(pipedContinuation.ok, true);
  assert.equal(pipedContinuation.query, "dokumenter Indonesia lengkap");
  assert.equal(pipedContinuation.results[0].title, "Dokumenter Indonesia lengkap · Piped continuation");
  assert.equal(maxActivePipedContinuation, 1, "Continuation should not fan out across multiple topic searches simultaneously");

  // Invidious publishes its canonical origin in metadata.uri while the
  // directory's tuple key is only a hostname. The resolver must retain that
  // healthy API instance and use it for real long-form Home results.
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address === "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false"
      || address === "https://www.youtube.com/youtubei/v1/search?prettyPrint=false"
      || address.startsWith("https://www.youtube.com/results")) {
      return new Response("YouTube unavailable", { status: 503 });
    }
    if (address.startsWith("https://raw.githubusercontent.com/TeamPiped/")) {
      return new Response("Piped directory unavailable", { status: 503 });
    }
    if (address.startsWith("https://api.invidious.io/")) {
      return new Response(JSON.stringify([["invidious.example.test", {
        uri: "https://invidious.example.test", api: true, cors: true,
        monitor: { down: false, last_status: 200 }
      }]]), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (address.startsWith("https://invidious.example.test/api/v1/search?")
      || address.startsWith("https://yt.chocolatemoo53.com/api/v1/search?")) {
      assert.ok(options.headers["user-agent"].includes("Mozilla/5.0"));
      const query = new URL(address).searchParams.get("q") || "";
      const videoId = query === "dokumenter Indonesia lengkap" ? "lmnopqrstuv" : "abcdefghijk";
      return new Response(JSON.stringify([{
        type: "video", title: "Video panjang QA · Invidious fallback",
        videoId, author: "ARYANZZ QA Channel", lengthSeconds: 754,
        videoThumbnails: [{ quality: "high", url: "https://invidious.example.test/vi/" + videoId + "/hqdefault.jpg" }]
      }]), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (address.startsWith("https://pipedapi.") || address.startsWith("https://pipedapi-libre.")
      || address.startsWith("https://piped-api.") || address.startsWith("https://api.piped.")
      || address.startsWith("https://inv.") || address.startsWith("https://invidious.")) {
      return new Response("Provider unavailable", { status: 503 });
    }
    if (address.startsWith("https://btch-downloader-api-green.vercel.app/api/download/youtube-search?")) {
      return new Response(JSON.stringify({ success: false }), { status: 503 });
    }
    throw new Error("Unexpected Invidious fallback request: " + address);
  };
  const invidiousResponse = await youtubeHomeFeed(new Request("https://worker.test/api/youtube/home-feed"));
  const invidiousFeed = await invidiousResponse.json();
  assert.equal(invidiousResponse.status, 200, "Invidious fallback payload: " + JSON.stringify(invidiousFeed));
  assert.equal(invidiousFeed.ok, true);
  assert.equal(invidiousFeed.provider, "Invidious public search");
  assert.equal(invidiousFeed.results[0].durationSeconds, 754);
  assert.equal(invidiousFeed.continuation, "aryanzz-home-feed:1:1");
  const invidiousNextResponse = await youtubeHomeFeed(new Request(
    "https://worker.test/api/youtube/home-feed?continuation=aryanzz-home-feed%3A1%3A1"
  ));
  const invidiousNext = await invidiousNextResponse.json();
  assert.equal(invidiousNextResponse.status, 200);
  assert.equal(invidiousNext.ok, true);
  assert.equal(invidiousNext.query, "dokumenter Indonesia lengkap");
  assert.equal(invidiousNext.provider, "Invidious public search");
  assert.equal(invidiousNext.results[0].durationSeconds, 754);

  // Cache a known-good page, force the normal cache to miss and all providers
  // to fail, then verify that the stale page is returned with HTTP 200.
  const cacheEntries = new Map();
  globalThis.caches = { default: {
    async match(request) {
      const key = request.url;
      if (!key.includes("/__cache/youtube-home-feed-stale")) return null;
      return cacheEntries.get(key)?.clone() || null;
    },
    async put(request, response) {
      cacheEntries.set(request.url, response.clone());
    }
  } };
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address === "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false") {
      return new Response(JSON.stringify(firstPage), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (address === "https://www.youtube.com/youtubei/v1/search?prettyPrint=false"
      || address.startsWith("https://www.youtube.com/results")
      || address.startsWith("https://raw.githubusercontent.com/TeamPiped/")
      || address.startsWith("https://pipedapi.")
      || address.startsWith("https://api.invidious.io/")
      || address.startsWith("https://inv.")
      || address.startsWith("https://invidious.")
      || address.startsWith("https://btch-downloader-api-green.vercel.app/api/download/youtube-search?")) {
      return new Response("Provider unavailable", { status: 503 });
    }
    throw new Error("Unexpected stale-cache request: " + address);
  };
  const cacheWarmResponse = await youtubeHomeFeed(new Request("https://worker.test/api/youtube/home-feed"));
  assert.equal(cacheWarmResponse.status, 200);
  assert.ok(cacheEntries.size >= 2, "Successful feed must populate fresh and stale cache entries");
  globalThis.fetch = async () => new Response("All providers unavailable", { status: 503 });
  const staleResponse = await youtubeHomeFeed(new Request("https://worker.test/api/youtube/home-feed"));
  const stalePayload = await staleResponse.json();
  assert.equal(staleResponse.status, 200);
  assert.equal(staleResponse.headers.get("x-aryanzz-home-feed-stale"), "1");
  assert.equal(stalePayload.ok, true);
  assert.equal(stalePayload.results[0].title, "Feed video one");

  // A fresh module instance verifies that healthy directory-discovered Piped hosts
  // are prioritized and that the third discovered host is not hidden by stale static entries.
  const { youtubeHomeFeed: dynamicPipedHomeFeed } = await import("../src/index.js?dynamic-piped-home-feed-regression");
  let dynamicPipedCalls = 0;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address === "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false"
      || address === "https://www.youtube.com/youtubei/v1/search?prettyPrint=false"
      || address.startsWith("https://www.youtube.com/results")) {
      return new Response("YouTube unavailable", { status: 503 });
    }
    if (address === "https://raw.githubusercontent.com/TeamPiped/documentation/main/content/docs/public-instances/index.md") {
      return new Response("https://pipedapi.dead-one.example\nhttps://pipedapi.dead-two.example\nhttps://pipedapi.current.example",
        { status: 200, headers: { "content-type": "text/plain" } });
    }
    if (address.startsWith("https://api.invidious.io/")) {
      return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
    }
    if (address.startsWith("https://pipedapi.current.example/search?")) {
      dynamicPipedCalls++;
      return new Response(JSON.stringify({ items: [{
        type: "stream",
        title: "Podcast Indonesia Full Episode · Dynamic Piped failover",
        url: "/watch?v=abcdefghijk",
        thumbnail: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",
        uploaderName: "Podcast Indonesia",
        duration: 754
      }] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (/^https:\/\/(?:pipedapi(?:-libre)?|piped-api|api\.piped)\./i.test(address)
      || /^https:\/\/(?:inv\.|invidious\.)/i.test(address)) {
      return new Response("Provider unavailable", { status: 503 });
    }
    if (address.startsWith("https://btch-downloader-api-green.vercel.app/api/download/youtube-search?")) {
      return new Response(JSON.stringify({ success: false }), { status: 503 });
    }
    throw new Error("Unexpected dynamic Piped failover request: " + address);
  };
  const dynamicPipedResponse = await dynamicPipedHomeFeed(new Request("https://worker.test/api/youtube/home-feed"));
  const dynamicPipedFeed = await dynamicPipedResponse.json();
  assert.equal(dynamicPipedResponse.status, 200, "Dynamic Piped fallback payload: " + JSON.stringify(dynamicPipedFeed));
  assert.equal(dynamicPipedFeed.ok, true);
  assert.equal(dynamicPipedFeed.provider, "Piped public instances");
  assert.equal(dynamicPipedFeed.results[0].durationSeconds, 754);
  assert.ok(dynamicPipedCalls >= 1, "Home must reach a healthy third Piped instance discovered from the live directory.");

  // The known-unhealthy legacy Invidious host must not be used as the first
  // search fallback when the public instance directory has healthy entries.
  const { youtubeHomeFeed: dynamicInvidiousHomeFeed } = await import("../src/index.js?dynamic-invidious-home-feed-regression");
  let staleInvidiousCalls = 0;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address === "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false"
      || address === "https://www.youtube.com/youtubei/v1/search?prettyPrint=false"
      || address.startsWith("https://www.youtube.com/results")) {
      return new Response("YouTube unavailable", { status: 503 });
    }
    if (address.startsWith("https://raw.githubusercontent.com/TeamPiped/")) {
      return new Response("Piped directory unavailable", { status: 503 });
    }
    if (address.startsWith("https://api.invidious.io/")) {
      return new Response(JSON.stringify([["invidious.example.test", {
        uri: "https://invidious.example.test", api: true, cors: true,
        monitor: { down: false, last_status: 200 }
      }]]), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (address.startsWith("https://invidious.example.test/api/v1/search?")) {
      const query = new URL(address).searchParams.get("q") || "";
      const id = query === "dokumenter Indonesia lengkap" ? "lmnopqrstuv" : "abcdefghijk";
      return new Response(JSON.stringify([{
        type: "video", title: "Video panjang QA · Healthy Invidious discovery",
        videoId: id, author: "ARYANZZ QA Channel", lengthSeconds: 754,
        videoThumbnails: [{ quality: "high", url: "https://invidious.example.test/vi/" + id + "/hqdefault.jpg" }]
      }]), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (address.startsWith("https://yt.chocolatemoo53.com/")) {
      staleInvidiousCalls++;
      return new Response("Known unhealthy instance", { status: 503 });
    }
    if (/^https:\/\/(?:pipedapi(?:-libre)?|piped-api|api\.piped)\./i.test(address)
      || /^https:\/\/(?:inv\.|invidious\.)/i.test(address)) {
      return new Response("Provider unavailable", { status: 503 });
    }
    if (address.startsWith("https://btch-downloader-api-green.vercel.app/api/download/youtube-search?")) {
      return new Response(JSON.stringify({ success: false }), { status: 503 });
    }
    throw new Error("Unexpected dynamic Invidious failover request: " + address);
  };
  const dynamicInvidiousResponse = await dynamicInvidiousHomeFeed(new Request("https://worker.test/api/youtube/home-feed"));
  const dynamicInvidiousFeed = await dynamicInvidiousResponse.json();
  assert.equal(dynamicInvidiousResponse.status, 200, "Dynamic Invidious fallback payload: " + JSON.stringify(dynamicInvidiousFeed));
  assert.equal(dynamicInvidiousFeed.ok, true);
  assert.equal(dynamicInvidiousFeed.provider, "Invidious public search");
  assert.equal(dynamicInvidiousFeed.results[0].durationSeconds, 754);
  assert.equal(staleInvidiousCalls, 0, "Do not try the known-unhealthy legacy Invidious instance.");

  const invalidFallbackToken = await youtubeHomeFeed(new Request(
    "https://worker.test/api/youtube/home-feed?continuation=aryanzz-home-feed%3Ainvalid"
  ));
  assert.equal(invalidFallbackToken.status, 400);

  const badMethod = await youtubeHomeFeed(new Request("https://worker.test/api/youtube/home-feed", { method: "POST" }));
  assert.equal(badMethod.status, 405);
  const badToken = await youtubeHomeFeed(new Request("https://worker.test/api/youtube/home-feed?continuation=" + "x".repeat(12001)));
  assert.equal(badToken.status, 400);
} finally {
  globalThis.fetch = originalFetch;
  if (originalCaches === undefined) delete globalThis.caches;
  else globalThis.caches = originalCaches;
}

console.log("YouTube home feed browse, public-search fallback, fallback pagination, and request validation passed.");
