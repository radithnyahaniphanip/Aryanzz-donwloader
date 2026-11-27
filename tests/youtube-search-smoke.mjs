import assert from "node:assert/strict";
import { searchYouTube, searchYouTubeChannels } from "../src/index.js";

const originalFetch = globalThis.fetch;
const video = (id, title) => ({
  videoRenderer: {
    videoId: id,
    title: { simpleText: title },
    thumbnail: { thumbnails: [{ url: "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg", width: 480 }] },
    ownerText: { simpleText: "ARYANZZ Test Channel" }
  }
});
const channel = (id, title, handle) => ({
  channelRenderer: {
    channelId: id,
    title: { simpleText: title },
    navigationEndpoint: {
      browseEndpoint: { browseId: id, canonicalBaseUrl: "/@" + handle }
    },
    thumbnail: { thumbnails: [{ url: "https://yt3.googleusercontent.com/" + handle + ".jpg", width: 88 }] }
  }
});
const short = {
  shortsLockupViewModel: {
    onTap: { innertubeCommand: { reelWatchEndpoint: { videoId: "short123456" } } },
    overlayMetadata: { primaryText: { content: "Shorts search result" }, secondaryText: { content: "1,2 jt x ditonton" } },
    thumbnail: { sources: [{ url: "https://i.ytimg.com/vi/short123456/oardefault.jpg", width: 720, height: 1280 }] }
  }
};
const firstVideoPage = {
  contents: { twoColumnSearchResultsRenderer: { primaryContents: {
    sectionListRenderer: { contents: [{ itemSectionRenderer: { contents: [
      video("abcdefghijk", "Video search page one"),
      short,
      {
        shortsLockupViewModel: {
          onTap: { innertubeCommand: { reelWatchEndpoint: { videoId: "noThumb1234" } } },
          overlayMetadata: { primaryText: { content: "Shorts without thumbnail" }, secondaryText: { content: "32 rb x ditonton" } },
          thumbnail: {}
        }
      },
      { continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token: "video-search-next" } } } }
    ] } }] }
  } } }
};
const secondVideoPage = {
  onResponseReceivedActions: [{ appendContinuationItemsAction: { continuationItems: [
    { itemSectionRenderer: { contents: [video("lmnopqrstuv", "Video search page two")] } }
  ] } }]
};
const firstChannelPage = {
  contents: { twoColumnSearchResultsRenderer: { primaryContents: {
    sectionListRenderer: { contents: [{ itemSectionRenderer: { contents: [
      channel("UC12345678901234567890", "MiawAug Channel search page one", "MiawAugOne"),
      { continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token: "channel-search-next" } } } }
    ] } }] }
  } } }
};
const secondChannelPage = {
  onResponseReceivedActions: [{ appendContinuationItemsAction: { continuationItems: [
    { itemSectionRenderer: { contents: [channel("UC09876543210987654321", "MiawAug Channel search page two", "MiawAugTwo")] } }
  ] } }]
};

try {
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address === "https://www.youtube.com/youtubei/v1/search?prettyPrint=false") {
      const payload = JSON.parse(options.body);
      if (payload.continuation === "video-search-next") {
        assert.equal(payload.query, undefined, "Continuation requests must use the opaque YouTube page token");
        return new Response(JSON.stringify(secondVideoPage), { status: 200, headers: { "content-type": "application/json" } });
      }
      assert.equal(payload.query, "MiawAug");
      return new Response(JSON.stringify(firstVideoPage), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (address.startsWith("https://www.youtube.com/results?")) {
      return new Response("HTML search disabled in this test", { status: 503 });
    }
    throw new Error("Unexpected search request: " + address);
  };

  const firstVideoResponse = await searchYouTube(new Request("https://worker.test/api/search", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ query: "MiawAug" })
  }), {});
  const firstVideo = await firstVideoResponse.json();
  assert.equal(firstVideoResponse.status, 200);
  assert.equal(firstVideo.ok, true);
  assert.equal(firstVideo.results[0].title, "Video search page one");
  assert.equal(firstVideo.results[1].title, "Shorts search result");
  assert.equal(firstVideo.results[1].isShort, true);
  assert.equal(firstVideo.results[1].url, "https://www.youtube.com/shorts/short123456");
  assert.equal(firstVideo.results[1].channel, "");
  assert.match(firstVideo.results[1].snippet, /1,2 jt x ditonton/);
  assert.match(firstVideo.results[1].thumbnail, /oardefault\.jpg$/);
  assert.equal(firstVideo.results[2].url, "https://www.youtube.com/shorts/noThumb1234");
  assert.equal(firstVideo.results[2].thumbnail, "https://i.ytimg.com/vi/noThumb1234/hqdefault.jpg");
  assert.equal(firstVideo.continuation, "video-search-next");
  assert.equal(firstVideo.hasMore, true);

  const secondVideoResponse = await searchYouTube(new Request("https://worker.test/api/search", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ query: "MiawAug", continuation: firstVideo.continuation })
  }), {});
  const secondVideo = await secondVideoResponse.json();
  assert.equal(secondVideoResponse.status, 200);
  assert.equal(secondVideo.results[0].title, "Video search page two");
  assert.equal(secondVideo.hasMore, false);

  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address === "https://www.youtube.com/youtubei/v1/search?prettyPrint=false") {
      const payload = JSON.parse(options.body);
      if (payload.continuation === "channel-search-next") {
        assert.equal(payload.query, undefined, "Channel continuation must not restart the search query");
        return new Response(JSON.stringify(secondChannelPage), { status: 200, headers: { "content-type": "application/json" } });
      }
      assert.equal(payload.query, "MiawAug");
      return new Response(JSON.stringify(firstChannelPage), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (address.startsWith("https://www.youtube.com/results?")) {
      return new Response("HTML search disabled in this test", { status: 503 });
    }
    throw new Error("Unexpected channel search request: " + address);
  };

  const firstChannelResponse = await searchYouTubeChannels(new Request("https://worker.test/api/youtube/channels/search", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ query: "MiawAug" })
  }));
  const firstChannel = await firstChannelResponse.json();
  assert.equal(firstChannelResponse.status, 200);
  assert.equal(firstChannel.ok, true);
  assert.equal(firstChannel.results[0].title, "MiawAug Channel search page one");
  assert.equal(firstChannel.continuation, "channel-search-next");
  assert.equal(firstChannel.hasMore, true);

  const secondChannelResponse = await searchYouTubeChannels(new Request("https://worker.test/api/youtube/channels/search", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ query: "MiawAug", continuation: firstChannel.continuation })
  }));
  const secondChannel = await secondChannelResponse.json();
  assert.equal(secondChannelResponse.status, 200);
  assert.equal(secondChannel.results[0].title, "MiawAug Channel search page two");
  assert.equal(secondChannel.hasMore, false);

  const invalid = await searchYouTube(new Request("https://worker.test/api/search", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ query: "MiawAug", continuation: "x".repeat(12001) })
  }), {});
  assert.equal(invalid.status, 400);
} finally {
  globalThis.fetch = originalFetch;
}

console.log("YouTube video and channel search continuation pagination passed.");
