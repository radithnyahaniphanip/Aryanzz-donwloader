import assert from "node:assert/strict";
import { handleDonghuaApi, parseCatalogCards, parseEpisodeList, parseSchedule, parsePlayerOptions } from "../src/donghua-catalog.js";

const catalogHtml = `
<article class="bs">
  <div class="bsx">
    <a class="tip" href="https://anichin.ro/anime/renegade-immortal" rel="23" title="Renegade Immortal Episode 168">
      <div class="limit">
        <div class="typez ONA">Donghua</div>
        <div class="bt"><span class="epx">Ep 168</span> <span class="sb Sub">Sub</span></div>
        <img alt="Renegade Immortal" src="/storage/media/2026/10/renegade-immortal.webp"/>
      </div>
      <div class="tt">Renegade Immortal<h2>Renegade Immortal Episode 168</h2></div>
    </a>
  </div>
</article>
<article class="bs">
  <a class="tip" href="https://anichin.ro/renegade-immortal-episode-168" rel="23" title="Renegade Immortal Episode 168">
    <div class="limit"><span class="epx">Ep 168</span><span class="sb Sub">Sub</span>
      <img src="/storage/media/2026/10/renegade-immortal.webp"/>
    </div>
    <div class="tt"><h2>Renegade Immortal Episode 168</h2></div>
  </a>
</article>`;

const catalog = parseCatalogCards(catalogHtml);
assert.equal(catalog.length, 2, "Both series and search-result cards must be parsed");
assert.equal(catalog[0].title, "Renegade Immortal");
assert.equal(catalog[0].latestTitle, "Renegade Immortal Episode 168");
assert.equal(catalog[0].episode, "Ep 168");
assert.equal(catalog[0].language, "Sub");
assert.equal(catalog[0].type, "Donghua");
assert.equal(catalog[0].image, "https://anichin.ro/storage/media/2026/10/renegade-immortal.webp");
assert.equal(catalog[0].seriesUrl, "https://anichin.ro/anime/renegade-immortal");
assert.equal(catalog[0].isEpisode, false);
assert.equal(catalog[1].isEpisode, true);
assert.equal(catalog[1].episodeUrl, "https://anichin.ro/renegade-immortal-episode-168");
assert.equal(catalog[1].seriesUrl, "https://anichin.ro/anime/renegade-immortal");

const seriesHtml = `
<article class="post-23">
  <div class="thumbook"><div class="thumb"><img src="/storage/media/2026/10/renegade-immortal.webp"/></div></div>
  <div class="infox"><h1 class="entry-title">Renegade Immortal</h1></div>
  <h2>Synopsis</h2><p>Wang Lin begins his cultivation journey.</p>
  <div><b>Status:</b> Ongoing <b>Released:</b> 2026 <b>Type:</b> Donghua <b>Rating:</b> 8.83</div>
  <a href="https://anichin.ro/genres/action" rel="tag">Action</a>
  <a href="https://anichin.ro/genres/fantasy" rel="tag">Fantasy</a>
  <div class="eplister"><ul>
    <li data-index="1"><a href="https://anichin.ro/renegade-immortal-episode-168">
      <div class="epl-num">168</div><div class="epl-title">Renegade Immortal Episode 168</div>
      <div class="epl-sub"><span class="status Sub">Sub</span></div><div class="epl-date">November 22, 2026</div>
    </a></li>
    <li data-index="2"><a href="https://anichin.ro/renegade-immortal-episode-167">
      <div class="epl-num">167</div><div class="epl-title">Renegade Immortal Episode 167</div>
      <div class="epl-sub"><span class="status Sub">Sub</span></div><div class="epl-date">November 15, 2026</div>
    </a></li>
  </ul></div>
</article>`;
const parsedSeries = parseEpisodeList(seriesHtml);
assert.equal(parsedSeries.title, "Renegade Immortal");
assert.equal(parsedSeries.image, "https://anichin.ro/storage/media/2026/10/renegade-immortal.webp");
assert.equal(parsedSeries.episodes.length, 2);
assert.equal(parsedSeries.episodes[0].number, "168");
assert.equal(parsedSeries.episodes[0].date, "November 22, 2026");
assert.equal(parsedSeries.episodes[0].url, "https://anichin.ro/renegade-immortal-episode-168");
assert.equal(parsedSeries.genres.map(x => x.name).join(","), "Action,Fantasy");
assert.equal(parsedSeries.synopsis, "Wang Lin begins his cultivation journey.");
assert.equal(parsedSeries.status, "Ongoing");
assert.equal(parsedSeries.year, "2026");
assert.equal(parsedSeries.type, "Donghua");

assert.equal(parsedSeries.rating, "8.83");

// A real document starts with a DOCTYPE and may wrap the synopsis paragraph.
// Metadata parsing must not mistake the word "DOCTYPE" for the series type.
const livePageLikeHtml = `<!doctype html>
<html lang="en">
<head><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body>
  <h1 class="entry-title">Renegade Immortal</h1>
  <div class="info"><b>Status:</b> Ongoing <b>Released:</b> Sep 25, 2023 <b>Type:</b> Donghua <b>Rating:</b> 8.83</div>
  <h2>Synopsis</h2><div class="synopsis-content"><p>Wang Lin begins his cultivation journey.</p></div>
  <a href="https://www.anichin.ro/genres/action">Action</a>
</body></html>`;
const livePageMetadata = parseEpisodeList(livePageLikeHtml);
assert.equal(livePageMetadata.type, "Donghua");
assert.equal(livePageMetadata.year, "2023");
assert.equal(livePageMetadata.status, "Ongoing");
assert.equal(livePageMetadata.rating, "8.83");
assert.equal(livePageMetadata.synopsis, "Wang Lin begins his cultivation journey.");
assert.equal(livePageMetadata.genres[0].name, "Action");

// Production markup can put an icon inside the Synopsis heading and the
// rating value inside the same strong tag as its label.
const productionMetadataHtml = `<!doctype html>
<html><body>
  <h1 class="entry-title">Renegade Immortal</h1>
  <h2><i class="fa fa-book"></i> Synopsis</h2>
  <div class="entry-content"><p>Wang Lin begins his journey toward true immortality.</p></div>
  <div class="info">
    <strong>Status:</strong> Ongoing
    <strong>Rating 8.83</strong>
    <strong>Released:</strong> Sep 25, 2023
    <strong>Type:</strong> Donghua
  </div>
</body></html>`;
const productionMetadata = parseEpisodeList(productionMetadataHtml);
assert.equal(productionMetadata.synopsis, "Wang Lin begins his journey toward true immortality.");
assert.equal(productionMetadata.rating, "8.83");
assert.equal(productionMetadata.year, "2023");
assert.equal(productionMetadata.status, "Ongoing");
assert.equal(productionMetadata.type, "Donghua");

// Anichin's current episode page has no "Synopsis" heading. The description
// is rendered in .desc.mindes and the rating value shares its <strong> tag.
const actualAnichinHtml = `<article class="hentry">
  <h1 class="entry-title">Renegade Immortal Episode 168</h1>
  <div class="single-info bixbox">
    <div class="infox">
      <div class="rating"><strong>Rating 8.83</strong></div>
      <div class="info-content">
        <div class="spe">
          <span><b>Status:</b> Ongoing</span>
          <span><b>Released:</b> Sep 25, 2023</span>
          <span><b>Type:</b> Donghua</span>
        </div>
        <div class="desc mindes">Renegade Immortal – Wang Lin begins his journey toward true immortality and discovers the limits of his cultivation talent.<span class="colap"></span></div>
      </div>
    </div>
  </div>
</article>`;
const actualAnichinMetadata = parseEpisodeList(actualAnichinHtml);
assert.match(actualAnichinMetadata.synopsis, /Wang Lin begins his journey/);
assert.equal(actualAnichinMetadata.rating, "8.83");
assert.equal(actualAnichinMetadata.year, "2023");
assert.equal(actualAnichinMetadata.status, "Ongoing");
assert.equal(actualAnichinMetadata.type, "Donghua");

// Snapshot of the current Anichin series-page structure (rating block,
// .infox/.spe metadata, .genxed genres and .desc description).
const actualSeriesPageHtml = `<!doctype html><html><body>
  <div class="rating"><strong>Rating 8.83</strong>
    <div class="rating-prc"><meta content="8.83" itemprop="ratingValue"></div>
  </div>
  <div class="infox">
    <h1 class="entry-title">Renegade Immortal</h1>
    <div class="ninfo">
      <span class="alter">仙逆</span>
      <div class="info-content">
        <div class="spe">
          <span><b>Status:</b> Ongoing</span>
          <span class="split"><b>Released:</b> Sep 25, 2023</span>
          <span><b>Type:</b> Donghua</span>
        </div>
        <div class="genxed">
          <a href="https://anichin.ro/genres/action" rel="tag">Action</a>
          <a href="https://anichin.ro/genres/adventure" rel="tag">Adventure</a>
          <a href="https://anichin.ro/genres/drama" rel="tag">Drama</a>
        </div>
        <div class="desc">Watch streaming <b>Renegade Immortal English Subbed</b> on Anichin. You can also download free Renegade Immortal Eng Sub.</div>
      </div>
    </div>
  </div>
</body></html>`;
const actualSeriesMetadata = parseEpisodeList(actualSeriesPageHtml);
assert.equal(actualSeriesMetadata.title, "Renegade Immortal");
assert.equal(actualSeriesMetadata.synopsis,
  "Watch streaming Renegade Immortal English Subbed on Anichin. You can also download free Renegade Immortal Eng Sub.");
assert.equal(actualSeriesMetadata.rating, "8.83");
assert.equal(actualSeriesMetadata.status, "Ongoing");
assert.equal(actualSeriesMetadata.year, "2023");
assert.equal(actualSeriesMetadata.type, "Donghua");
assert.deepEqual(actualSeriesMetadata.genres.map(item => item.name), ["Action", "Adventure", "Drama"]);

const playerHtml = `
<ul id="playeroptionsul">
  <li><a href="https://embed-one.example/watch/against-65" title="Server 1">Server 1</a></li>
  <li data-embed="https://embed-two.example/e/against-65"><span>Server 2</span></li>
  <li data-server="Server 3" data-src="/embed/against-65">Server 3</li>
</ul>`;
const playerOptions = parsePlayerOptions(playerHtml, "https://anichin.ro/against-the-gods-episode-65");
assert.equal(playerOptions.length, 3);
assert.equal(playerOptions[0].url, "https://embed-one.example/watch/against-65");
assert.equal(playerOptions[1].url, "https://embed-two.example/e/against-65");
assert.equal(playerOptions[2].url, "https://anichin.ro/embed/against-65");
assert.equal(playerOptions[2].requiresClick, false);


const scheduleHtml = `
<div class="bixbox schedulepage sch_monday">
  <div class="bs"><div class="bsx"><a href="https://anichin.ro/anime/spirit-realm-walker" title="Spirit Realm Walker">
    <div class="bt"><span class="epx cndwn" data-rlsdt="1795608660">12:11</span><span class="sb Sub">14</span></div>
    <img src="/storage/media/2026/10/spirit-realm-walker.webp"/><div class="tt">Spirit Realm Walker</div>
  </a></div></div>
</div><div class="clear"></div>
<div class="bixbox schedulepage sch_tuesday">
  <div class="bs"><div class="bsx"><a href="https://anichin.ro/anime/renegade-immortal" title="Renegade Immortal">
    <div class="bt"><span class="epx cndwn" data-rlsdt="1796083200">00:00</span><span class="sb Sub">168</span></div>
    <img src="/storage/media/2026/10/renegade-immortal.webp"/><div class="tt">Renegade Immortal</div>
  </a></div></div>
</div><div class="clear"></div>`;
const schedule = parseSchedule(scheduleHtml);
assert.equal(schedule.length, 7, "Schedule must always include all seven days");
assert.equal(schedule[0].day, "Monday");
assert.equal(schedule[0].items.length, 1);
assert.equal(schedule[0].items[0].title, "Spirit Realm Walker");
assert.equal(schedule[0].items[0].episode, "14");
assert.equal(schedule[0].items[0].releaseAt, 1795608660);
assert.equal(schedule[0].items[0].image, "https://anichin.ro/storage/media/2026/10/spirit-realm-walker.webp");
assert.equal(schedule[1].day, "Tuesday");
assert.equal(schedule[1].items[0].title, "Renegade Immortal");


const originalFetch = globalThis.fetch;
try {
  let fetchedUrl = "";
  globalThis.fetch = async (url) => {
    fetchedUrl = String(url);
    return new Response(catalogHtml, { status: 200, headers: { "content-type": "text/html" } });
  };
  const genreResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/catalog?genre=action&page=2"));
  const genreJson = await genreResponse.json();
  assert.equal(genreResponse.status, 200);
  assert.equal(genreJson.ok, true);
  assert.equal(genreJson.genre, "action");
  assert.equal(new URL(fetchedUrl).pathname, "/genres/action");
  assert.equal(new URL(fetchedUrl).searchParams.get("page"), "2");

  const genresResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/genres"));
  const genresJson = await genresResponse.json();
  assert.equal(genresResponse.status, 200);
  assert.ok(genresJson.genres.some(item => item.slug === "martial-arts"));

  const searchResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/catalog?q=Renegade%20Immortal"));
  const searchJson = await searchResponse.json();
  assert.equal(searchResponse.status, 200);
  assert.equal(searchJson.ok, true);
  assert.equal(searchJson.items.length, 2);
  assert.equal(new URL(fetchedUrl).pathname, "/search", "Search must use the source's actual search route");
  assert.equal(new URL(fetchedUrl).searchParams.get("s"), "Renegade Immortal", "Search must use the source's native search query");

  globalThis.fetch = async (url) => {
    fetchedUrl = String(url);
    return new Response(catalogHtml, { status: 200, headers: { "content-type": "text/html" } });
  };
  const pageTwoResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/catalog?q=the&page=2"));
  const pageTwoJson = await pageTwoResponse.json();
  assert.equal(pageTwoResponse.status, 200);
  assert.equal(pageTwoJson.ok, true);
  assert.equal(new URL(fetchedUrl).pathname, "/search");
  assert.equal(new URL(fetchedUrl).searchParams.get("s"), "the");
  assert.equal(new URL(fetchedUrl).searchParams.get("page"), "2", "Search pagination must preserve the query and use the source's page parameter");

  globalThis.fetch = async (url) => {
    fetchedUrl = String(url);
    return new Response(seriesHtml, { status: 200, headers: { "content-type": "text/html" } });
  };
  globalThis.fetch = async (url) => {
    fetchedUrl = String(url);
    return new Response(seriesHtml, { status: 200, headers: { "content-type": "text/html" } });
  };
  const slugEpisodesResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/episodes?slug=renegade-immortal"));
  const slugEpisodesJson = await slugEpisodesResponse.json();
  assert.equal(slugEpisodesResponse.status, 200, "A canonical series slug must resolve an episode list");
  assert.equal(slugEpisodesJson.ok, true);
  assert.equal(slugEpisodesJson.count, 2);
  assert.equal(new URL(fetchedUrl).pathname, "/anime/renegade-immortal", "A slug must resolve only under the allowlisted /anime/ path");

  const requestedPaths = [];
  globalThis.fetch = async (url) => {
    const parsed = new URL(String(url));
    requestedPaths.push(parsed.pathname);
    if (parsed.pathname === "/renegade-immortal-episode-168") {
      return new Response('<meta property="og:image" content="https://anichin.moe/wp-content/uploads/2026/11/renegade-immortal-episode-168.webp"/>', { status: 200, headers: { "content-type": "text/html" } });
    }
    return new Response(seriesHtml, { status: 200, headers: { "content-type": "text/html" } });
  };
  const thumbnailResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/episodes?slug=renegade-immortal&page=1&limit=1&thumbnails=1"));
  const thumbnailJson = await thumbnailResponse.json();
  assert.equal(thumbnailResponse.status, 200);
  assert.equal(thumbnailJson.count, 1);
  assert.equal(thumbnailJson.total, 2);
  assert.equal(thumbnailJson.hasMore, true);
  assert.equal(thumbnailJson.episodes[0].thumbnail, "https://anichin.moe/wp-content/uploads/2026/11/renegade-immortal-episode-168.webp", "Episode cards must use their own public Open Graph thumbnail when available");
  assert.ok(requestedPaths.includes("/renegade-immortal-episode-168"), "Only the requested episode page should be fetched for its thumbnail");

  const episodesResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/episodes?url=" + encodeURIComponent("https://anichin.ro/anime/renegade-immortal")));
  const episodesJson = await episodesResponse.json();
  assert.equal(episodesResponse.status, 200);
  assert.equal(episodesJson.title, "Renegade Immortal");
  assert.equal(episodesJson.count, 2);
  assert.equal(new URL(fetchedUrl).pathname, "/anime/renegade-immortal");

  globalThis.fetch = async (url) => {
    fetchedUrl = String(url);
    return new Response(scheduleHtml, { status: 200, headers: { "content-type": "text/html" } });
  };
  const scheduleResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/schedule"));
  const scheduleJson = await scheduleResponse.json();
  assert.equal(scheduleResponse.status, 200);
  assert.equal(scheduleJson.ok, true);
  assert.equal(scheduleJson.total, 2);
  assert.equal(new URL(fetchedUrl).pathname, "/schedule");

  let redirectCount = 0;
  globalThis.fetch = async () => {
    redirectCount++;
    if (redirectCount === 1) {
      return new Response("", { status: 302, headers: { location: "https://anichin.care/anime?order=update" } });
    }
    return new Response(catalogHtml, { status: 200, headers: { "content-type": "text/html" } });
  };
  const approvedDomainRedirect = await handleDonghuaApi(new Request("https://worker.test/api/donghua/catalog"));
  const approvedDomainJson = await approvedDomainRedirect.json();
  assert.equal(approvedDomainRedirect.status, 200, "The official .care landing domain may redirect to the allowlisted current .moe/.care source");
  assert.equal(approvedDomainJson.ok, true);
  assert.equal(approvedDomainJson.items.length, 2);


  globalThis.fetch = async (url) => {
    fetchedUrl = String(url);
    return new Response(playerHtml, { status: 200, headers: { "content-type": "text/html" } });
  };
  const serverResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/servers?url=" + encodeURIComponent("https://anichin.ro/against-the-gods-episode-65")));
  const serverJson = await serverResponse.json();
  assert.equal(serverResponse.status, 200);
  assert.equal(serverJson.ok, true);
  assert.equal(serverJson.count, 3);
  assert.equal(serverJson.servers[0].url, "https://embed-one.example/watch/against-65");

  const dynamicHashes = [
    "NTk5MTEuNGYwOTJkYzFlNmEzZjQ5ZDhhZDUxOWMzYjAyODZlOWQ",
    "NTk5MTMuODQ4N2Q1ODQ0ODUxMGVjMGNiOGNkMmI3YzZkMjUwZWQ"
  ];
  const dynamicServerHtml = dynamicHashes.map((hash, index) =>
    '<div class="server-item"><a class="btn" data-hash="' + hash + '">' +
    (index === 0 ? "OK.ru" : "Rumble") + '</a></div>'
  ).join("");
  const dynamicFetchPaths = [];
  globalThis.fetch = async url => {
    const parsed = new URL(String(url));
    dynamicFetchPaths.push(parsed.pathname + parsed.search);
    if (parsed.pathname === "/renegade-immortal-episode-168") {
      return new Response('<div id="as-servers" data-episode="7939"></div>', {
        status: 200, headers: { "content-type": "text/html" }
      });
    }
    if (parsed.pathname === "/api/theme/episode/servers") {
      return new Response(JSON.stringify({ status: true, html: dynamicServerHtml }), {
        status: 200, headers: { "content-type": "application/json" }
      });
    }
    if (parsed.pathname === "/api/theme/episode/source") {
      return new Response(JSON.stringify({
        status: true, url: "https://ok.ru/videoembed/16625392290482", type: "iframe"
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    return new Response("Not found", { status: 404 });
  };
  const dynamicServerResponse = await handleDonghuaApi(new Request(
    "https://worker.test/api/donghua/servers?url=" +
    encodeURIComponent("https://anichin.ro/renegade-immortal-episode-168")
  ));
  const dynamicServerJson = await dynamicServerResponse.json();
  assert.equal(dynamicServerResponse.status, 200);
  assert.equal(dynamicServerJson.ok, true);
  assert.equal(dynamicServerJson.episodeId, "7939");
  assert.equal(dynamicServerJson.count, 2, "Dynamic Anichin server HTML must be parsed from its JSON API");
  assert.equal(dynamicServerJson.servers[0].label, "OK.ru");
  assert.equal(dynamicServerJson.servers[0].hash, dynamicHashes[0]);
  assert.equal(dynamicServerJson.servers[0].requiresClick, true);
  assert.ok(dynamicFetchPaths.some(path => path === "/api/theme/episode/servers?episodeId=7939"),
    "The Worker must call the official same-origin episode server API");

  const resolvedServerResponse = await handleDonghuaApi(new Request(
    "https://worker.test/api/donghua/server-source?hash=" + encodeURIComponent(dynamicHashes[0])
  ));
  const resolvedServerJson = await resolvedServerResponse.json();
  assert.equal(resolvedServerResponse.status, 200);
  assert.equal(resolvedServerJson.ok, true);
  assert.equal(resolvedServerJson.url, "https://ok.ru/videoembed/16625392290482");
  assert.equal(resolvedServerJson.type, "iframe");
  assert.ok(dynamicFetchPaths.some(path => path.startsWith("/api/theme/episode/source?get=")),
    "The Worker must resolve the selected hash through the official source endpoint");

  const invalidServerHash = await handleDonghuaApi(new Request(
    "https://worker.test/api/donghua/server-source?hash=" + encodeURIComponent("javascript:alert(1)")
  ));
  assert.equal(invalidServerHash.status, 400, "Server-source resolution must reject non-token input");

  globalThis.fetch = async () => new Response(new Uint8Array([0x52, 0x49, 0x46, 0x46]), {
    status: 200, headers: { "content-type": "image/webp" }
  });
  const imageResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/image?url=" + encodeURIComponent("https://anichin.ro/storage/media/test.webp")));
  assert.equal(imageResponse.status, 200);
  assert.equal(imageResponse.headers.get("content-type"), "image/webp");

  const rejectedImage = await handleDonghuaApi(new Request("https://worker.test/api/donghua/image?url=" + encodeURIComponent("https://evil.example/test.webp")));
  assert.equal(rejectedImage.status, 400, "Image proxy must reject untrusted hosts");

  const rejectedSlug = await handleDonghuaApi(new Request("https://worker.test/api/donghua/episodes?slug=../evil.example"));
  assert.equal(rejectedSlug.status, 400, "Episode API must reject malformed series slugs");

  const rejected = await handleDonghuaApi(new Request("https://worker.test/api/donghua/episodes?url=" + encodeURIComponent("https://evil.example/anime/renegade-immortal")));
  assert.equal(rejected.status, 400, "Episode API must reject untrusted source domains");

  globalThis.fetch = async () => new Response("<html></html>", { status: 302, headers: { location: "https://evil.example/redirect" } });
  const redirect = await handleDonghuaApi(new Request("https://worker.test/api/donghua/catalog"));
  assert.equal(redirect.status, 502, "Source API must reject redirects outside the configured host");
} finally {
  globalThis.fetch = originalFetch;
}

console.log("Donghua catalogue, genres, episode metadata, schedule parsing, source-host validation, and API smoke checks passed.");
