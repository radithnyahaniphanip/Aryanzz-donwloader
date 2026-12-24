import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {playlistApi} from "../src/playlist-workspace.js";
const read=x=>readFileSync(new URL("../"+x,import.meta.url),"utf8");
const config=read(".github/workflows/deploy-cloudflare.yml");
const publicHtml=read("public/index.html");
const playlistUi=read("public/playlist-workspace.js");
const worker=read("src/index.js");
assert.ok(worker.includes('url.pathname==="/api/music/search"&&request.method==="GET"')
 && worker.includes("SPOTIFY_PUBLIC_TRACK_SEARCH_FALLBACK")
 && worker.includes('searchSocial(fallbackRequest,env)')
 && worker.includes('https://open.spotify.com/track/') && worker.includes('track\\/([A-Za-z0-9]{22})')
 && worker.includes('https://open.spotify.com/embed/track/')
 && worker.includes("mp3ExportFromSpotify:false"),
 "Spotify title search must fall back to real public track URLs and official in-app embeds when API credentials are unavailable, without advertising MP3 export.");
assert.ok(worker.includes('url.pathname==="/api/playlist/search"&&request.method==="GET"&&String(url.searchParams.get("platform")||"").toLowerCase()==="spotify"')
 && worker.includes("SPOTIFY_PUBLIC_PLAYLIST_SEARCH_FALLBACK")
 && worker.includes('searchSocial(fallbackRequest,env)')
 && worker.includes("(playlist|album)")
 && worker.includes("([A-Za-z0-9]{22})")
 && worker.includes('url:"https://open.spotify.com/"+type+"/"+id'),
 "Spotify playlist and album title search must fall back to real public Spotify URLs when official metadata credentials are unavailable.");
assert.ok(worker.includes('canonicalPlatform==="spotify"') && worker.includes('["site:open.spotify.com/track","site:open.spotify.com/playlist","site:open.spotify.com/album"]'), "Spotify title search must target real track, playlist and album pages rather than generic artist pages.");
assert.ok(worker.includes('canonicalPlatform==="spotify"&&desiredMode==="audio"')
 && worker.includes("selectedResultScore=item=>spotifyAudioSearch")
 && worker.includes('publicSearchRelevance(query,(String(item?.title||"")+" "+String(item?.snippet||"")).replace(/\\blo[\\s-]+fi\\b/gi,"lofi"))')
 && worker.includes("selectedResultThreshold=spotifyAudioSearch?(/(?:playlist|album)/i.test(query)?0.6:0.72):0.7"),
 "Spotify audio title search must match the complete public result, including artist/album snippets, rather than requiring genre words in the track title.");
assert.ok(worker.includes('url.pathname==="/api/playlist/search"&&request.method==="GET"')
 && worker.includes("PLAYLIST_PUBLIC_SEARCH_FALLBACK")
 && worker.includes("searchYouTubePlaylists(fallbackRequest,env)")
 && worker.includes("fallbackUsed:true"),
 "YouTube playlist title search must fall back to the independently verified public/Data API search when the primary playlist provider fails.");
const statusUrl="https://aryanzz.example/api/playlist/status";
for(const key of ["YOUTUBE_DATA_API_KEY","SPOTIFY_CLIENT_ID","SPOTIFY_CLIENT_SECRET"]){
 const mapped=key==="YOUTUBE_DATA_API_KEY"
  ? config.includes('YOUTUBE_DATA_API_KEY: ${{ secrets.YOUTUBE_DATA_API_KEY || secrets.YOUTUBE_API_KEY }}')
  : config.includes(key+": $"+ "{{ secrets."+key+" }}");
 assert.ok(mapped,"Optional GitHub secret "+key+" must be mapped without exposing it to the APK.");
 assert.ok(config.includes("wrangler secret put"),"Worker secrets must never be exported to frontend");
 assert.ok(!publicHtml.includes(key),"Provider secrets must not be exposed in HTML");
}
assert.ok(playlistUi.includes('"/api/media/playlist-search"')&&playlistUi.includes('if(chosen!=="youtube")throw primaryError'),
 "YouTube title search must retry through the independent public-search route when the primary playlist provider fails.");
assert.ok(playlistUi.includes('url.hostname==="www.youtube.com"')&&playlistUi.includes('url.pathname==="/playlist"')&&playlistUi.includes('searchParams.get("list")'),
 "Fallback playlist cards must accept only validated public YouTube playlist URLs.");
assert.ok(playlistUi.includes('usedFallback?" · hasil cadangan":""'),
 "The interface must disclose when playlist results come from the fallback provider.");
const publicStatus=await (await playlistApi(new Request(statusUrl),{})).json();
assert.equal(publicStatus.ok,true);
assert.equal(publicStatus.youtube.officialApi,false);
assert.equal(publicStatus.spotify.officialMetadataApi,false);
assert.equal(publicStatus.spotify.mp3ExportFromSpotify,false);
const env={YOUTUBE_DATA_API_KEY:"do-not-leak-test-value",
 SPOTIFY_CLIENT_ID:"spotify-do-not-leak-client-id",
 SPOTIFY_CLIENT_SECRET:"spotify-do-not-leak-secret"};
const response=await playlistApi(new Request(statusUrl),env);
assert.equal(response.status,200);
const raw=await response.text();
assert.equal(JSON.parse(raw).youtube.officialApi,true);
assert.equal(JSON.parse(raw).spotify.officialMetadataApi,true);
for(const key of Object.values(env))assert.ok(!raw.includes(key),"Status must return booleans only");
const other=await playlistApi(new Request("https://aryanzz.example/api/playlist/status",{method:"POST"}),env);
assert.equal(other.status,405);
console.log("Optional GitHub playlist API secret sync, no secret leakage and public provider readiness passed");