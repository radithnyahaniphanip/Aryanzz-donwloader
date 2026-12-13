import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import worker from "../src/index.js";
import {PLATFORM_CATALOG,PLATFORM_CATALOG_BY_ID,PLATFORM_DOMAINS,platformForHost} from "../src/platform-catalog.js";

const ids=new Set();
const allowedModes=new Set(["video","audio","image"]);
const aliases=[],dedicated=[],experimental=[];
for(const platform of PLATFORM_CATALOG){
  assert.ok(platform.id&&platform.name,"Every catalogue entry has an id and display name");
  assert.ok(!ids.has(platform.id),"Duplicate platform id: "+platform.id);ids.add(platform.id);
  assert.ok(Array.isArray(platform.domains)&&platform.domains.length,"Missing domains: "+platform.id);
  assert.ok(typeof platform.providerKey==="string"&&platform.providerKey.length,"Missing provider key: "+platform.id);
  assert.ok(Array.isArray(platform.mediaModes)&&platform.mediaModes.length,"Missing media modes: "+platform.id);
  assert.ok(platform.mediaModes.every(mode=>allowedModes.has(mode)),"Invalid media mode: "+platform.id);
  assert.ok(Array.isArray(platform.inputModes)&&platform.inputModes.every(mode=>mode==="link"||mode==="search"),"Invalid input mode: "+platform.id);
  assert.equal(platform.pasteLink,platform.inputModes.includes("link"),"Paste-link capability mismatch: "+platform.id);
  assert.equal(platform.titleSearch,platform.inputModes.includes("search")&&platform.searchModes.length>0,"Title-search capability mismatch: "+platform.id);
  for(const domain of platform.domains){
    assert.equal(typeof domain,"string");assert.ok(domain.includes("."));
    const match=platformForHost(domain);
    assert.ok(match,"Unmapped domain: "+domain);
    assert.equal(match.id,platform.aliasOf||platform.id,"Wrong host mapping for "+platform.id+" / "+domain);
    assert.equal(platformForHost("www."+domain)?.id,platform.aliasOf||platform.id,"www host mapping mismatch: "+platform.id);
  }
  if(platform.aliasOf){
    const parent=PLATFORM_CATALOG_BY_ID.get(platform.aliasOf);
    assert.ok(parent,"Missing alias parent: "+platform.id);
    assert.equal(parent.providerKey,platform.providerKey,"Alias provider mismatch: "+platform.id);
    assert.deepEqual(platform.domains,parent.domains,"Alias domain mismatch: "+platform.id);
    assert.deepEqual(platform.mediaModes,parent.mediaModes,"Alias media-mode mismatch: "+platform.id);
    aliases.push({id:platform.id,aliasOf:platform.aliasOf});
  }else if(platform.providerKey==="aio"){
    assert.equal(platform.extractorStatus,"experimental");
    assert.equal(platform.titleSearch,false);
    assert.deepEqual(platform.searchModes,[]);
    assert.equal(platform.pasteLink,true);
    experimental.push(platform.id);
  }else{
    assert.equal(platform.extractorStatus,"dedicated");
    assert.ok(platform.searchModes.length,"Dedicated provider has no advertised search mode: "+platform.id);
    dedicated.push(platform.id);
  }
}
assert.equal(PLATFORM_CATALOG.length,200,"Catalogue must expose 200 entries");
assert.equal(ids.size,200);
assert.equal(dedicated.length,17,"17 primary dedicated provider mappings expected");
assert.equal(aliases.length,3,"Three Lite aliases should reuse their parent providers");
assert.equal(experimental.length,180,"180 generic auto-detect entries must be explicitly marked experimental");
assert.equal(PLATFORM_DOMAINS.length,new Set(PLATFORM_DOMAINS).size,"Domain index must be deduplicated");
for(const domain of PLATFORM_DOMAINS){
  assert.ok(platformForHost(domain),"Every registered host resolves");
  assert.equal(platformForHost(domain+".evil.invalid"),null,"Suffix-confusion host must not match: "+domain);
}
const response=await worker.fetch(new Request("https://aryanzz.example/api/platform/status"),{});
const status=await response.json();
assert.equal(response.status,200);
assert.equal(status.ok,true);
assert.equal(status.platformCount,200);
assert.equal(status.dedicatedCount,20);
assert.equal(status.experimentalCount,180);
assert.equal(status.platforms.length,200);
for(const platform of PLATFORM_CATALOG){
  const live=status.platforms.find(item=>item.id===platform.id);
  assert.ok(live,"Status endpoint missing "+platform.id);
  assert.equal(live.providerKey,platform.providerKey);
  assert.equal(live.extractorStatus,platform.extractorStatus);
  assert.equal(live.pasteLink,platform.pasteLink);
  assert.deepEqual(live.mediaModes,platform.mediaModes);
  assert.deepEqual(live.searchModes,platform.searchModes);
}
const report={
  catalogEntries:PLATFORM_CATALOG.length,
  dedicatedEntries:status.dedicatedCount,
  dedicatedPrimary:dedicated.length,
  aliases,
  experimentalAutoDetectEntries:experimental.length,
  platformStatusHttp:response.status,
  videoSearchable:status.searchablePlatformCounts.video,
  imageSearchable:status.searchablePlatformCounts.image,
  note:"This is a catalogue, host-routing and API-contract test. It does not claim that the 180 generic auto-detect entries have working extractors or that external providers were live-tested."
};
writeFileSync("platform-catalog-200-contract.json",JSON.stringify(report,null,2)+"\n");
console.log("[PLATFORM-CATALOG-200-CONTRACT] "+JSON.stringify(report));
