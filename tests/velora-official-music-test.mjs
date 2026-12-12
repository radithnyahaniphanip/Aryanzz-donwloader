import assert from "node:assert/strict";
import {selectOfficialMusic,handleVeloraOfficialMusic,handleVeloraOfficialPlayer} from "../src/velora-official-music.js";
const goodId="abcdefghijk",blockedId="lmnopqrstuv",privateId="12345678901",ageId="ABCDEFGHIJK",noEmbedId="ZYXWVUTSRQP";
const row=(id,overrides={})=>({id,snippet:{title:"Fixture DJ mix",channelTitle:"Fixture artist",categoryId:"10",liveBroadcastContent:"none"},status:{privacyStatus:"public",embeddable:true},contentDetails:{duration:"PT4M20S"},...overrides});
const entries=[row(goodId),row(blockedId,{contentDetails:{duration:"PT4M",regionRestriction:{blocked:["ID"]}}}),row(privateId,{status:{privacyStatus:"private",embeddable:true}}),row(ageId,{contentDetails:{duration:"PT4M",contentRating:{ytRating:"ytAgeRestricted"}}}),row(noEmbedId,{status:{privacyStatus:"public",embeddable:false}})];
assert.deepEqual(selectOfficialMusic(entries,entries.map(x=>x.id)).map(x=>x.id),[goodId]);
assert.equal(selectOfficialMusic(entries,[goodId])[0].durationMs,260000);
const request=new Request("https://example.com/api/velora/official-music?q=fixture+dj");
const env={VELORA_YOUTUBE_SEARCH_ENABLED:"true",YOUTUBE_API_KEY:"test-fixture-not-real"};
assert.equal((await handleVeloraOfficialMusic(request,{},()=>true)).status,503);
assert.equal((await handleVeloraOfficialMusic(request,env,()=>false)).status,429);
let calls=0;
const fake=async(url,init)=>{
  calls++;
  const u=new URL(url);
  assert.equal(u.hostname,"www.googleapis.com");
  assert.equal(init.headers["x-goog-api-key"],env.YOUTUBE_API_KEY);
  if(u.pathname.endsWith("/search")){
    assert.equal(u.searchParams.get("videoEmbeddable"),"true");
    assert.equal(u.searchParams.get("videoSyndicated"),"true");
    return Response.json({items:entries.map(x=>({id:{videoId:x.id}})),nextPageToken:"Next_2"});
  }
  return Response.json({items:entries});
};
const result=await handleVeloraOfficialMusic(request,env,()=>true,fake);
assert.equal(result.status,200);
const data=await result.json();
assert.equal(data.items.length,1);
assert.equal(data.nextPageToken,"Next_2");
assert.equal(data.items[0].playbackMode,"official_visible_video");
assert.ok(!JSON.stringify(data).includes(env.YOUTUBE_API_KEY));
assert.equal(calls,2);
const player=handleVeloraOfficialPlayer(new Request("https://example.com/api/velora/official-player?id="+goodId),env);
assert.equal(player.status,200);
const html=await player.text();
assert.ok(html.includes("https://www.youtube.com/embed/"+goodId));
assert.ok(!html.includes("autoplay=1"));
assert.equal(handleVeloraOfficialPlayer(new Request("https://example.com/api/velora/official-player?id=bad"),env).status,404);
console.log("Velora official music eligibility, quota, metadata and visible player fixtures passed");
