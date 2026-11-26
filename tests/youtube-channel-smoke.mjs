import assert from "node:assert/strict";
import { youtubeChannelDetail } from "../src/index.js";

const originalFetch = globalThis.fetch;
const channelId = "UC1234567890123456789012";
const video = {
  videoRenderer: {
    videoId: "abcdefghijk",
    title: { simpleText: "MiawAug channel test video" },
    thumbnail: { thumbnails: [{ url: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg", width: 480 }] },
    ownerText: { simpleText: "MiawAug" },
    lengthText: { simpleText: "12:34" }
  }
};
const pageData = {
  metadata: {
    channelMetadataRenderer: {
      title: "MiawAug",
      externalId: channelId,
      vanityChannelUrl: "https://www.youtube.com/@MiawAug",
      description: "Public channel description",
      avatar: { thumbnails: [{ url: "https://yt3.googleusercontent.com/avatar.jpg", width: 88 }] }
    }
  },
  header: {
    c4TabbedHeaderRenderer: {
      title: "MiawAug",
      channelId,
      subscriberCountText: { simpleText: "10 juta subscriber" },
      videosCountText: { simpleText: "1.200 video" },
      banner: { thumbnails: [{ url: "https://yt3.googleusercontent.com/banner.jpg", width: 1024 }] },
      badges: [{ metadataBadgeRenderer: { style: "BADGE_STYLE_TYPE_VERIFIED" } }]
    }
  },
  contents: {
    twoColumnBrowseResultsRenderer: {
      tabs: [
        { tabRenderer: { title: "Beranda", endpoint: { browseEndpoint: { browseId: channelId } } } },
        { tabRenderer: { title: "Video", selected: true, endpoint: { browseEndpoint: { browseId: channelId, params: "videos-param" } } } },
        { tabRenderer: { title: "Shorts", endpoint: { browseEndpoint: { browseId: channelId, params: "shorts-param" } } } },
        { tabRenderer: { title: "Playlist", endpoint: { browseEndpoint: { browseId: channelId, params: "playlists-param" } } } },
        { tabRenderer: { title: "Postingan", endpoint: { browseEndpoint: { browseId: channelId, params: "community-param" } } } }
      ]
    }
  }
};
const firstBrowse = {
  contents: {
    richGridRenderer: {
      contents: [
        { richItemRenderer: { content: video } },
        { richItemRenderer: { content: { playlistRenderer: {
          playlistId: "PL1234567890",
          title: { simpleText: "Playlist game MiawAug" },
          videoCountText: { simpleText: "25 video" },
          thumbnail: { thumbnails: [{ url: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg", width: 480 }] }
        } } } },
        { richItemRenderer: { content: { backstagePostThreadRenderer: { post: { backstagePostRenderer: {
          postId: "UgkxChannelPost",
          contentText: { runs: [{ text: "Postingan komunitas MiawAug" }] },
          publishedTimeText: { simpleText: "2 hari yang lalu" }
        } } } } } },
        { continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token: "channel-next-page-token" } } } }
      ]
    }
  }
};
const secondBrowse = {
  onResponseReceivedActions: [
    { appendContinuationItemsAction: { continuationItems: [
      { richItemRenderer: { content: { videoRenderer: {
        videoId: "lmnopqrstuv",
        title: { simpleText: "MiawAug second page video" },
        thumbnail: { thumbnails: [{ url: "https://i.ytimg.com/vi/lmnopqrstuv/hqdefault.jpg", width: 480 }] }
      } } } }
    ] } }
  ]
};

try {
  let browseCalls = 0;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.startsWith("https://www.youtube.com/@MiawAug/videos")) {
      return new Response(
        "<html><script>var ytInitialData = " + JSON.stringify(pageData) + ";</script></html>",
        { status: 200, headers: { "content-type": "text/html" } }
      );
    }
    if (address === "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false") {
      browseCalls++;
      assert.equal(options.method, "POST");
      const payload = JSON.parse(options.body);
      assert.equal(payload.browseId, channelId);
      assert.equal(payload.params, "videos-param");
      return new Response(JSON.stringify(firstBrowse), { status: 200, headers: { "content-type": "application/json" } });
    }
    throw new Error("Unexpected URL: " + address);
  };

  const firstResponse = await youtubeChannelDetail(new Request(
    "https://worker.test/api/youtube/channels/detail?url=" +
    encodeURIComponent("https://www.youtube.com/@MiawAug") + "&tab=videos"
  ));
  const first = await firstResponse.json();
  assert.equal(firstResponse.status, 200);
  assert.equal(first.ok, true);
  assert.equal(first.channel.id, channelId);
  assert.equal(first.channel.title, "MiawAug");
  assert.equal(first.channel.avatar, "https://yt3.googleusercontent.com/avatar.jpg");
  assert.equal(first.channel.banner, "https://yt3.googleusercontent.com/banner.jpg");
  assert.equal(first.channel.videoCount, "1.200 video");
  assert.equal(first.videos.length, 1);
  assert.equal(first.videos[0].title, "MiawAug channel test video");
  assert.equal(first.playlists.length, 1);
  assert.equal(first.playlists[0].id, "PL1234567890");
  assert.equal(first.posts.length, 1);
  assert.equal(first.posts[0].text, "Postingan komunitas MiawAug");
  assert.equal(first.continuation, "channel-next-page-token");
  assert.equal(first.hasMore, true);
  assert.ok(browseCalls >= 1);

  globalThis.fetch = async (url, options = {}) => {
    assert.equal(String(url), "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false");
    const payload = JSON.parse(options.body);
    assert.equal(payload.continuation, "channel-next-page-token");
    assert.equal(payload.browseId, undefined);
    return new Response(JSON.stringify(secondBrowse), { status: 200, headers: { "content-type": "application/json" } });
  };
  const nextResponse = await youtubeChannelDetail(new Request(
    "https://worker.test/api/youtube/channels/detail?url=" +
    encodeURIComponent("https://www.youtube.com/@MiawAug") +
    "&tab=videos&continuation=channel-next-page-token"
  ));
  const next = await nextResponse.json();
  assert.equal(nextResponse.status, 200);
  assert.equal(next.ok, true);
  assert.equal(next.append, true);
  assert.equal(next.videos.length, 1);
  assert.equal(next.videos[0].id, "lmnopqrstuv");
  assert.equal(next.hasMore, false);

  const invalid = await youtubeChannelDetail(new Request(
    "https://worker.test/api/youtube/channels/detail?url=" + encodeURIComponent("https://evil.example/@MiawAug")
  ));
  assert.equal(invalid.status, 400);
} finally {
  globalThis.fetch = originalFetch;
}

console.log("YouTube channel metadata, video/playlist/community parsing, and continuation pagination passed.");
