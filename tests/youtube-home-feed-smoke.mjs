import assert from "node:assert/strict";
import { youtubeHomeFeed } from "../src/index.js";

const originalFetch = globalThis.fetch;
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

  const badMethod = await youtubeHomeFeed(new Request("https://worker.test/api/youtube/home-feed", { method: "POST" }));
  assert.equal(badMethod.status, 405);
  const badToken = await youtubeHomeFeed(new Request("https://worker.test/api/youtube/home-feed?continuation=" + "x".repeat(12001)));
  assert.equal(badToken.status, 400);
} finally {
  globalThis.fetch = originalFetch;
}

console.log("YouTube home feed initial browse, continuation pagination, and request validation passed.");
