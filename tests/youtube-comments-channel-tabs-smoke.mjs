import assert from "node:assert/strict";
import { youtubeVideoComments, youtubeChannelDetail } from "../src/index.js";

const originalFetch = globalThis.fetch;
const videoId = "abcdefghijk";
const channelId = "UC1234567890123456789012";
const channelUrl = "https://worker.test/api/youtube/channels/detail?url=" +
  encodeURIComponent("https://www.youtube.com/channel/" + channelId) + "&tab=live";

try {
  const missingKey = await youtubeVideoComments(
    new Request("https://worker.test/api/youtube/comments?videoId=" + videoId),
    {}
  );
  assert.equal(missingKey.status, 503);
  assert.equal((await missingKey.json()).ok, false);

  globalThis.fetch = async raw => {
    const endpoint = new URL(String(raw));
    assert.equal(endpoint.hostname, "www.googleapis.com");
    assert.equal(endpoint.pathname, "/youtube/v3/commentThreads");
    assert.equal(endpoint.searchParams.get("videoId"), videoId);
    assert.equal(endpoint.searchParams.get("maxResults"), "30");
    assert.equal(endpoint.searchParams.get("textFormat"), "plainText");
    assert.equal(endpoint.searchParams.get("key"), "test-key");
    return Response.json({
      items: [{
        id: "comment-1",
        snippet: {
          totalReplyCount: 2,
          topLevelComment: { snippet: {
            authorDisplayName: "Penonton",
            authorProfileImageUrl: "https://yt3.ggpht.com/avatar.jpg",
            textDisplay: "Video ini sangat menarik.",
            likeCount: 12,
            publishedAt: "2026-11-28T00:00:00Z"
          } }
        }
      }]
    });
  };
  const commentsResponse = await youtubeVideoComments(
    new Request("https://worker.test/api/youtube/comments?videoId=" + videoId),
    { YOUTUBE_DATA_API_KEY: "test-key" }
  );
  const comments = await commentsResponse.json();
  assert.equal(commentsResponse.status, 200);
  assert.equal(comments.ok, true);
  assert.equal(comments.comments.length, 1);
  assert.equal(comments.comments[0].author, "Penonton");
  assert.equal(comments.comments[0].text, "Video ini sangat menarik.");
  assert.equal(comments.comments[0].likeCount, 12);
  assert.equal(comments.comments[0].replyCount, 2);

  // Channel Live must include completed broadcasts, not only a stream that is
  // live right now. The continuation must retain the selected event type.
  let liveSearchCalls = 0;
  globalThis.fetch = async raw => {
    const endpoint = new URL(String(raw));
    if (endpoint.pathname === "/youtube/v3/channels") {
      return Response.json({ items: [{
        id: channelId,
        snippet: { title: "MiawAug", customUrl: "@MiawAug", thumbnails: {} },
        contentDetails: { relatedPlaylists: { uploads: "UU1234567890123456789012" } },
        statistics: { videoCount: "1200" }
      }] });
    }
    if (endpoint.pathname === "/youtube/v3/search") {
      liveSearchCalls++;
      assert.equal(endpoint.searchParams.get("eventType"), "completed");
      if (liveSearchCalls === 2) assert.equal(endpoint.searchParams.get("pageToken"), "completed-next");
      return Response.json({
        items: [{ id: { videoId: liveSearchCalls === 1 ? videoId : "lmnopqrstuv" }, snippet: {
          title: liveSearchCalls === 1 ? "Live stream archive" : "Next live stream archive",
          channelTitle: "MiawAug",
          thumbnails: { high: { url: "https://i.ytimg.com/vi/" + (liveSearchCalls === 1 ? videoId : "lmnopqrstuv") + "/hqdefault.jpg" } }
        } }],
        ...(liveSearchCalls === 1 ? { nextPageToken: "completed-next" } : {})
      });
    }
    throw new Error("Unexpected live channel request: " + endpoint.href);
  };
  const liveFirst = await (await youtubeChannelDetail(new Request(channelUrl), {
    YOUTUBE_DATA_API_KEY: "test-key"
  })).json();
  assert.equal(liveFirst.provider, "YouTube Data API v3");
  assert.equal(liveFirst.videos[0].kind, "live");
  assert.equal(liveFirst.videos[0].title, "Live stream archive");
  assert.match(liveFirst.continuation, /completed\|completed-next$/);
  const liveNext = await (await youtubeChannelDetail(new Request(
    channelUrl + "&continuation=" + encodeURIComponent(liveFirst.continuation)
  ), { YOUTUBE_DATA_API_KEY: "test-key" })).json();
  assert.equal(liveNext.videos[0].id, "lmnopqrstuv");
  assert.equal(liveNext.hasMore, false);

  // New YouTube channel layouts can expose the community feed at /posts.
  const postData = {
    metadata: { channelMetadataRenderer: {
      title: "MiawAug", externalId: channelId,
      vanityChannelUrl: "https://www.youtube.com/@MiawAug",
      description: "Gaming Indonesia",
      avatar: { thumbnails: [{ url: "https://yt3.ggpht.com/avatar.jpg" }] }
    } },
    header: { c4TabbedHeaderRenderer: { title: "MiawAug", channelId } },
    contents: { twoColumnBrowseResultsRenderer: { tabs: [
      { tabRenderer: { title: "Postingan", endpoint: { browseEndpoint: { browseId: channelId, params: "posts-param" } } } }
    ] } },
    content: { backstagePostThreadRenderer: { post: { backstagePostRenderer: {
      postId: "UgkxCommunityPost",
      contentText: { runs: [{ text: "Pengumuman terbaru dari channel." }] },
      publishedTimeText: { simpleText: "1 jam yang lalu" }
    } } } }
  };
  globalThis.fetch = async (raw, options = {}) => {
    const address = String(raw);
    if (address === "https://www.youtube.com/@MiawAug/posts") {
      return new Response("<html><script>var ytInitialData = " + JSON.stringify(postData) +
        ";</script></html>", { status: 200, headers: { "content-type": "text/html" } });
    }
    if (address === "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false") {
      assert.equal(options.method, "POST");
      throw new Error("InnerTube community browse unavailable");
    }
    throw new Error("Unexpected community request: " + address);
  };
  const communityUrl = "https://worker.test/api/youtube/channels/detail?url=" +
    encodeURIComponent("https://www.youtube.com/@MiawAug") + "&tab=community";
  const community = await (await youtubeChannelDetail(new Request(communityUrl))).json();
  assert.equal(community.ok, true);
  assert.equal(community.posts.length, 1);
  assert.equal(community.posts[0].text, "Pengumuman terbaru dari channel.");
} finally {
  globalThis.fetch = originalFetch;
}

console.log("YouTube comments, archived Live channel pagination, and /posts community fallback passed.");
