import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {playlistApi} from "../src/playlist-workspace.js";
const read=x=>readFileSync(new URL("../"+x,import.meta.url),"utf8");
const config=read(".github/workflows/deploy-cloudflare.yml");
const publicHtml=read("public/index.html");
const statusUrl="https://aryanzz.example/api/playlist/status";
for(const key of ["YOUTUBE_DATA_API_KEY","SPOTIFY_CLIENT_ID","SPOTIFY_CLIENT_SECRET"]){
 const mapped=key==="YOUTUBE_DATA_API_KEY"
  ? config.includes('YOUTUBE_DATA_API_KEY: ${{ secrets.YOUTUBE_DATA_API_KEY || secrets.YOUTUBE_API_KEY }}')
  : config.includes(key+": $"+ "{{ secrets."+key+" }}");
 assert.ok(mapped,"Optional GitHub secret "+key+" must be mapped without exposing it to the APK.");
 assert.ok(config.includes("wrangler secret put"),"Worker secrets must never be exported to frontend");
 assert.ok(!publicHtml.includes(key),"Provider secrets must not be exposed in HTML");
}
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
