import assert from "node:assert/strict";
import { handleDonghuaApi, parseCatalogCards, parseEpisodeList } from "../src/donghua-catalog.js";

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

const originalFetch = globalThis.fetch;
try {
  let fetchedUrl = "";
  globalThis.fetch = async (url) => {
    fetchedUrl = String(url);
    return new Response(catalogHtml, { status: 200, headers: { "content-type": "text/html" } });
  };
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

  const episodesResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/episodes?url=" + encodeURIComponent("https://anichin.ro/anime/renegade-immortal")));
  const episodesJson = await episodesResponse.json();
  assert.equal(episodesResponse.status, 200);
  assert.equal(episodesJson.title, "Renegade Immortal");
  assert.equal(episodesJson.count, 2);
  assert.equal(new URL(fetchedUrl).pathname, "/anime/renegade-immortal");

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

console.log("Donghua catalogue, native search, episode parsing, source-host validation, and API smoke checks passed.");
