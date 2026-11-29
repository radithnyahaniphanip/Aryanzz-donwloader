import assert from "node:assert/strict";
import { searchYouTubeChannels, youtubeChannelDetail } from "../src/index.js";

const originalFetch = globalThis.fetch;
const channelId = "UC1234567890123456789012";
const video = {
  videoRenderer: {
    videoId: "abcdefghijk",
    title: { simpleText: "MiawAug channel test video" },
    thumbnail: { thumbnails: [{ url: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg", width: 480 }] },
    ownerText: { simpleText: "MiawAug" },
    lengthText: { simpleText: "12:34" },
    descriptionSnippet: { simpleText: "Public video description for this channel upload" }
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
  assert.ok(first.channel.tabs.some(tab => /live/i.test(tab.title)), "Every channel profile must expose a Live tab even if YouTube omits it from the current page response");
  assert.equal(first.videos.length, 1);
  assert.equal(first.videos[0].title, "MiawAug channel test video");
  assert.equal(first.videos[0].description, "Public video description for this channel upload");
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

  // If public channel pages and InnerTube fail, the channel uploads tab falls
  // back to the official Data API and retains its continuation token.
  const apiChannel = {
    id: channelId,
    snippet: {
      title: "MiawAug",
      customUrl: "@MiawAug",
      thumbnails: { high: { url: "https://yt3.googleusercontent.com/api-avatar.jpg", width: 800 } }
    },
    contentDetails: { relatedPlaylists: { uploads: "UU12345678901234567890" } },
    statistics: { subscriberCount: "1000000", videoCount: "1200" },
    brandingSettings: { image: { bannerExternalUrl: "https://yt3.googleusercontent.com/api-banner.jpg" } }
  };
  const apiVideo = (id, title) => ({
    id,
    snippet: { title, description: "Official YouTube description for " + title, channelTitle: "MiawAug", thumbnails: { high: { url: "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg", width: 480 } } },
    contentDetails: { duration: "PT5M" },
    status: { privacyStatus: "public" }
  });
  globalThis.fetch = async (url) => {
    const address = String(url);
    if (address.startsWith("https://www.youtube.com/channel/" + channelId + "/videos")) {
      return new Response("<html><body>Consent page</body></html>", { status: 200, headers: { "content-type": "text/html" } });
    }
    if (address === "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false") {
      throw new Error("InnerTube channel browse unavailable");
    }
    if (address.startsWith("https://www.googleapis.com/youtube/v3/channels?")) {
      const endpoint = new URL(address);
      assert.equal(endpoint.searchParams.get("id"), channelId);
      assert.equal(endpoint.searchParams.get("key"), "test-data-api-key");
      return new Response(JSON.stringify({ items: [apiChannel] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (address.startsWith("https://www.googleapis.com/youtube/v3/playlistItems?")) {
      const endpoint = new URL(address);
      assert.equal(endpoint.searchParams.get("playlistId"), "UU12345678901234567890");
      return new Response(JSON.stringify({
        items: [{ contentDetails: { videoId: "abcdefghijk" } }],
        nextPageToken: "api-next-page"
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (address.startsWith("https://www.googleapis.com/youtube/v3/videos?")) {
      return new Response(JSON.stringify({ items: [apiVideo("abcdefghijk", "MiawAug API fallback video")] }), {
        status: 200, headers: { "content-type": "application/json" }
      });
    }
    throw new Error("Unexpected API fallback URL: " + address);
  };
  const apiFallbackResponse = await youtubeChannelDetail(new Request(
    "https://worker.test/api/youtube/channels/detail?url=" +
    encodeURIComponent("https://www.youtube.com/channel/" + channelId) + "&tab=videos"
  ), { YOUTUBE_DATA_API_KEY: "test-data-api-key" });
  const apiFallback = await apiFallbackResponse.json();
  assert.equal(apiFallbackResponse.status, 200);
  assert.equal(apiFallback.ok, true);
  assert.equal(apiFallback.provider, "YouTube Data API v3");
  assert.equal(apiFallback.videos[0].title, "MiawAug API fallback video");
  assert.equal(apiFallback.videos[0].duration, 300);
  assert.equal(apiFallback.videos[0].description, "Official YouTube description for MiawAug API fallback video");
  assert.equal(apiFallback.hasMore, true);
  assert.equal(apiFallback.continuation, "data-api:" + channelId + ":videos:api-next-page");

  globalThis.fetch = async (url) => {
    const address = String(url);
    if (address.startsWith("https://www.googleapis.com/youtube/v3/channels?")) {
      return new Response(JSON.stringify({ items: [apiChannel] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (address.startsWith("https://www.googleapis.com/youtube/v3/playlistItems?")) {
      const endpoint = new URL(address);
      assert.equal(endpoint.searchParams.get("pageToken"), "api-next-page");
      return new Response(JSON.stringify({ items: [{ contentDetails: { videoId: "lmnopqrstuv" } }] }), {
        status: 200, headers: { "content-type": "application/json" }
      });
    }
    if (address.startsWith("https://www.googleapis.com/youtube/v3/videos?")) {
      return new Response(JSON.stringify({ items: [apiVideo("lmnopqrstuv", "MiawAug API fallback page two")] }), {
        status: 200, headers: { "content-type": "application/json" }
      });
    }
    throw new Error("Unexpected API continuation URL: " + address);
  };
  const apiNextResponse = await youtubeChannelDetail(new Request(
    "https://worker.test/api/youtube/channels/detail?url=" +
    encodeURIComponent("https://www.youtube.com/channel/" + channelId) +
    "&tab=videos&continuation=" + encodeURIComponent(apiFallback.continuation)
  ), { YOUTUBE_DATA_API_KEY: "test-data-api-key" });
  const apiNext = await apiNextResponse.json();
  assert.equal(apiNextResponse.status, 200);
  assert.equal(apiNext.ok, true);
  assert.equal(apiNext.append, true);
  assert.equal(apiNext.videos[0].id, "lmnopqrstuv");
  assert.equal(apiNext.hasMore, false);

  // Shorts fallback is channel-scoped and paginates independently from uploads.
  const apiShortVideo = (id, title) => ({
    id,
    snippet: { title, channelTitle: "MiawAug", thumbnails: { high: { url: "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg", width: 480 } } },
    contentDetails: { duration: "PT1M30S" },
    status: { privacyStatus: "public" }
  });
  globalThis.fetch = async (url) => {
    const address = String(url);
    if (address.startsWith("https://www.youtube.com/channel/" + channelId + "/shorts")) {
      return new Response("<html><body>Consent page</body></html>", { status: 200, headers: { "content-type": "text/html" } });
    }
    if (address === "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false") {
      throw new Error("InnerTube Shorts browse unavailable");
    }
    if (address.startsWith("https://www.googleapis.com/youtube/v3/channels?")) {
      return new Response(JSON.stringify({ items: [apiChannel] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (address.startsWith("https://www.googleapis.com/youtube/v3/search?")) {
      const endpoint = new URL(address);
      assert.equal(endpoint.searchParams.get("channelId"), channelId);
      assert.equal(endpoint.searchParams.get("q"), "shorts");
      assert.equal(endpoint.searchParams.get("type"), "video");
      assert.equal(endpoint.searchParams.get("key"), "test-data-api-key");
      assert.equal(endpoint.searchParams.get("pageToken") || "", "");
      return new Response(JSON.stringify({
        items: [{ id: { videoId: "abcdefghijk" } }],
        nextPageToken: "shorts-next-page"
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (address.startsWith("https://www.googleapis.com/youtube/v3/videos?")) {
      return new Response(JSON.stringify({ items: [apiShortVideo("abcdefghijk", "MiawAug Shorts fallback video")] }), {
        status: 200, headers: { "content-type": "application/json" }
      });
    }
    throw new Error("Unexpected Shorts fallback URL: " + address);
  };
  const shortsFallbackResponse = await youtubeChannelDetail(new Request(
    "https://worker.test/api/youtube/channels/detail?url=" +
    encodeURIComponent("https://www.youtube.com/channel/" + channelId) + "&tab=shorts"
  ), { YOUTUBE_DATA_API_KEY: "test-data-api-key" });
  const shortsFallback = await shortsFallbackResponse.json();
  assert.equal(shortsFallbackResponse.status, 200);
  assert.equal(shortsFallback.ok, true);
  assert.equal(shortsFallback.videos[0].kind, "shorts");
  assert.equal(shortsFallback.videos[0].url, "https://www.youtube.com/shorts/abcdefghijk");
  assert.equal(shortsFallback.videos[0].duration, 90);
  assert.equal(shortsFallback.continuation, "data-api:" + channelId + ":shorts:shorts-next-page");

  globalThis.fetch = async (url) => {
    const address = String(url);
    if (address.startsWith("https://www.googleapis.com/youtube/v3/channels?")) {
      return new Response(JSON.stringify({ items: [apiChannel] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (address.startsWith("https://www.googleapis.com/youtube/v3/search?")) {
      const endpoint = new URL(address);
      assert.equal(endpoint.searchParams.get("pageToken"), "shorts-next-page");
      return new Response(JSON.stringify({ items: [{ id: { videoId: "lmnopqrstuv" } }] }), {
        status: 200, headers: { "content-type": "application/json" }
      });
    }
    if (address.startsWith("https://www.googleapis.com/youtube/v3/videos?")) {
      return new Response(JSON.stringify({ items: [apiShortVideo("lmnopqrstuv", "MiawAug Shorts fallback page two")] }), {
        status: 200, headers: { "content-type": "application/json" }
      });
    }
    throw new Error("Unexpected Shorts continuation URL: " + address);
  };
  const shortsNextResponse = await youtubeChannelDetail(new Request(
    "https://worker.test/api/youtube/channels/detail?url=" +
    encodeURIComponent("https://www.youtube.com/channel/" + channelId) +
    "&tab=shorts&continuation=" + encodeURIComponent(shortsFallback.continuation)
  ), { YOUTUBE_DATA_API_KEY: "test-data-api-key" });
  const shortsNext = await shortsNextResponse.json();
  assert.equal(shortsNextResponse.status, 200);
  assert.equal(shortsNext.ok, true);
  assert.equal(shortsNext.append, true);
  assert.equal(shortsNext.videos[0].kind, "shorts");
  assert.equal(shortsNext.videos[0].id, "lmnopqrstuv");
  assert.equal(shortsNext.hasMore, false);

  // Channel search falls back to the official Data API when YouTube's public
  // HTML/InnerTube endpoints do not return channel cards.
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.startsWith("https://www.youtube.com/results?search_query=MiawAug")) {
      return new Response("<html><body>Consent page</body></html>", {
        status: 200, headers: { "content-type": "text/html" }
      });
    }
    if (address === "https://www.youtube.com/youtubei/v1/search?prettyPrint=false") {
      throw new Error("Public InnerTube search unavailable in smoke test");
    }
    if (address.startsWith("https://www.googleapis.com/youtube/v3/search?")) {
      const endpoint = new URL(address);
      assert.equal(endpoint.searchParams.get("q"), "MiawAug");
      assert.equal(endpoint.searchParams.get("type"), "channel");
      assert.equal(endpoint.searchParams.get("regionCode"), "ID");
      assert.equal(endpoint.searchParams.get("key"), "test-data-api-key");
      return new Response(JSON.stringify({
        items: [{
          id: { kind: "youtube#channel", channelId },
          snippet: {
            title: "MiawAug",
            description: "Gaming Indonesia",
            thumbnails: {
              high: { url: "https://yt3.ggpht.com/miawaug-avatar.jpg" }
            }
          }
        }],
        nextPageToken: "data-api-next-page"
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    throw new Error("Unexpected channel-search URL: " + address);
  };
  const searchResponse = await searchYouTubeChannels(
    new Request("https://worker.test/api/youtube/channels/search", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: "MiawAug" })
    }),
    { YOUTUBE_DATA_API_KEY: "test-data-api-key" }
  );
  const search = await searchResponse.json();
  assert.equal(searchResponse.status, 200);
  assert.equal(search.ok, true);
  assert.equal(search.provider, "YouTube Data API v3 fallback");
  assert.equal(search.results.length, 1);
  assert.equal(search.results[0].title, "MiawAug");
  assert.equal(search.results[0].url, "https://www.youtube.com/channel/" + channelId);
  assert.equal(search.results[0].avatar, "https://yt3.ggpht.com/miawaug-avatar.jpg");
  assert.equal(search.continuation, "data-api-next-page");

  
  // The Live tab remains available and prioritizes active streams after checking archived broadcasts.
  globalThis.fetch = async (raw) => {
    const address = String(raw);
    if (address.startsWith("https://www.youtube.com/channel/" + channelId + "/streams")) {
      return new Response("<html><body>Consent page</body></html>", { status: 200, headers: { "content-type": "text/html" } });
    }
    if (address === "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false") {
      throw new Error("InnerTube Live browse unavailable");
    }
    if (address.startsWith("https://www.googleapis.com/youtube/v3/channels?")) {
      return new Response(JSON.stringify({ items: [apiChannel] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (address.startsWith("https://www.googleapis.com/youtube/v3/search?")) {
      const endpoint = new URL(address);
      assert.equal(endpoint.searchParams.get("channelId"), channelId);
      assert.equal(endpoint.searchParams.get("type"), "video");
      assert.equal(endpoint.searchParams.get("key"), "test-data-api-key");
      const eventType = endpoint.searchParams.get("eventType");
      if (eventType === "completed") return new Response(JSON.stringify({ items: [] }), { status: 200, headers: { "content-type": "application/json" } });
      assert.equal(eventType, "live");
      return new Response(JSON.stringify({ items: [{
        id: { videoId: "abcdefghijk" },
        snippet: {
          title: "MiawAug is live",
          description: "Current live stream description",
          channelTitle: "MiawAug",
          thumbnails: { high: { url: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg", width: 480 } }
        }
      }] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    throw new Error("Unexpected Live fallback URL: " + address);
  };
  const liveResponse = await youtubeChannelDetail(new Request(
    "https://worker.test/api/youtube/channels/detail?url=" +
    encodeURIComponent("https://www.youtube.com/channel/" + channelId) + "&tab=live"
  ), { YOUTUBE_DATA_API_KEY: "test-data-api-key" });
  const live = await liveResponse.json();
  assert.equal(liveResponse.status, 200);
  assert.equal(live.ok, true);
  assert.equal(live.videos[0].kind, "live");
  assert.equal(live.videos[0].liveStatus, "Sedang live");
  assert.equal(live.videos[0].description, "Current live stream description");
 
} finally {
  globalThis.fetch = originalFetch;
}

console.log("YouTube channel metadata, video/playlist/community parsing, and continuation pagination passed.");

// Validate official uploads pagination using a mock API, independent of public browse.
try {
  globalThis.fetch = async (raw) => {
    const u = new URL(String(raw));
    assert.equal(u.hostname, "www.googleapis.com");
    const endpoint = u.pathname.split("/").pop();
    if (endpoint === "channels") return Response.json({items:[{id:channelId,snippet:{title:"MiawAug"},contentDetails:{relatedPlaylists:{uploads:"UU1234567890123456789012"}}}]});
    if (endpoint === "playlistItems") return Response.json({items:[{contentDetails:{videoId:u.searchParams.has("pageToken")?"lmnopqrstuv":"abcdefghijk"}}],nextPageToken:u.searchParams.has("pageToken")?undefined:"next-upload"});
    if (endpoint === "videos") return Response.json({items:[{id:u.searchParams.get("id"),snippet:{title:"Official upload"},status:{privacyStatus:"public"},contentDetails:{duration:"PT12M34S"}}]});
    throw new Error("Unexpected endpoint "+endpoint);
  };
  const url = "https://worker.test/api/youtube/channels/detail?url="+encodeURIComponent("https://www.youtube.com/channel/"+channelId)+"&tab=videos";
  const env = {YOUTUBE_DATA_API_KEY:"test-key"};
  const first = await (await youtubeChannelDetail(new Request(url),env)).json();
  assert.equal(first.provider,"YouTube Data API v3");
  assert.equal(first.videos[0].duration,754);
  assert.equal(first.hasMore,true);
  const next = await (await youtubeChannelDetail(new Request(url+"&continuation="+encodeURIComponent(first.continuation)),env)).json();
  assert.equal(next.videos[0].id,"lmnopqrstuv");
  assert.equal(next.hasMore,false);
} finally { globalThis.fetch=originalFetch; }
