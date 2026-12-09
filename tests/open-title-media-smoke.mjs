import assert from "node:assert/strict";
import {searchOpenTitleMedia,resolveOpenTitleMedia,sameOpenArchiveAsset} from "../src/open-title-media.js";

const origin="https://archive.org";
const id="housebytheside_1201_librivox";
const title="The House by the Side of the Road";
const original={name:"housebytheside_foss_bm.mp3",source:"original",format:"VBR MP3",size:"2838702"};
const base={
  metadata:{identifier:id,title,mediatype:"audio",collection:["librivoxaudio","audio_bookspoetry"],
    uploader:"info@librivox.org",licenseurl:"http://creativecommons.org/publicdomain/mark/1.0/"},
  files:[{...original,name:"archive_64kb.mp3",source:"derivative"},original]
};
let calls=[];
function fixture({record=base, docs=[{identifier:id}], searchResponse}={}){
  calls=[];
  return async (raw, options)=>{
    const url=new URL(raw);
    assert.equal(url.origin,origin);
    assert.equal(options.redirect,"error");
    assert.equal(options.credentials,"omit");
    assert.ok(options.signal);
    calls.push(url);
    if(url.pathname==="/advancedsearch.php")return searchResponse??Response.json({response:{docs}});
    assert.match(url.pathname,/^\/metadata\/[A-Za-z0-9_-]+$/);
    return Response.json(record);
  };
}
function attempt(record){return searchOpenTitleMedia(title,"audio",{fetcher:fixture({record})});}
const [found]=await searchOpenTitleMedia(title+" LibriVox","audio",{fetcher:fixture()});
assert.deepEqual(found,{
  title,platform:"internetarchive",sourceUrl:origin+"/details/"+id,url:origin+"/details/"+id,
  mediaUrl:origin+"/download/"+id+"/"+original.name,mode:"audio",ext:"mp3",bytes:2838702,
  license:"Public Domain Mark 1.0",licenseUrl:"https://creativecommons.org/publicdomain/mark/1.0/",
  downloadRights:"verified-open-original",verified:false
});
assert.equal(found.downloadable,undefined);
assert.equal(found.height,undefined);
assert.equal(found.quality,undefined);
assert.equal(calls.length,2,"The adapter never probes or downloads the asset.");
assert.equal(calls[0].searchParams.get("rows"),"6");
assert.match(calls[0].searchParams.get("q"),/^collection:librivoxaudio AND mediatype:audio AND title:/);
const noVideo=fixture();
assert.deepEqual(await searchOpenTitleMedia("Sintel","video",{fetcher:noVideo}),[]);
assert.equal(calls.length,0,"No unvetted videos or commercial-provider inference.");
const variants=[
  {...base,metadata:{...base.metadata,licenseurl:undefined}},
  {...base,metadata:{...base.metadata,licenseurl:"https://creativecommons.org/licenses/by-nc/4.0/"}},
  {...base,metadata:{...base.metadata,licenseurl:"https://creativecommons.org.evil.test/publicdomain/mark/1.0/"}},
  {...base,metadata:{...base.metadata,licenseurl:[base.metadata.licenseurl,"https://example.test/all-rights-reserved"]}},
  {...base,metadata:{...base.metadata,uploader:"unknown@example.test"}},
  {...base,metadata:{...base.metadata,collection:"opensource_audio"}},
  {...base,metadata:{...base.metadata,identifier:"a-different-item"}},
  {...base,metadata:{...base.metadata,title:"A different authorized audiobook"}},
  {...base,metadata:{...base.metadata,"access-restricted-item":"true"}},
  {...base,is_dark:true},
  {...base,files:[{...original,private:"true"}]},
  {...base,files:[{...original,source:"derivative"}]},
  {...base,files:[{...original,name:"../fixture.mp3"}]},
  {...base,files:[{...original,name:"a%2Fb.mp3"}]},
  {...base,files:[{...original,name:"bad.mp4"}]},
  {...base,files:[{...original,size:100*1024*1024}]},
  {...base,files:[{...original,format:"HTML"}]}
];
for(const record of variants)assert.deepEqual(await attempt(record),[]);
const docs=[{identifier:"https://example.test/wrong"},{identifier:id},{identifier:id},
  {identifier:"fixture-other1"},{identifier:"fixture-other2"},{identifier:"fixture-other3"},{identifier:"fixture-other4"}];
assert.equal((await searchOpenTitleMedia(title,"audio",{fetcher:fixture({docs})})).length,1);
assert.equal(calls.length,4,"At most one lookup and three distinct metadata requests.");
assert.deepEqual(await searchOpenTitleMedia(title,"audio",{fetcher:fixture({searchResponse:Response.json({},{status:429})})}),[]);
assert.equal(calls.length,1,"No retry or fallback to a different host after denial.");
assert.deepEqual(await searchOpenTitleMedia(title,"audio",{fetcher:fixture({searchResponse:new Response(" ".repeat(35*1024),{headers:{"content-type":"application/json"}})})}),[]);
assert.equal(calls.length,1,"Oversized streamed search response discarded.");
const aborted=new AbortController();aborted.abort();
assert.deepEqual(await searchOpenTitleMedia(title,"audio",{fetcher:fixture(),signal:aborted.signal}),[]);
assert.equal(calls.length,0);
console.log("PASS bounded opt-in Internet Archive LibriVox selection, public-domain rights, original file and failure cases.");

const resolved=await resolveOpenTitleMedia(found.sourceUrl,{fetcher:fixture()});
assert.deepEqual(resolved,found);
assert.equal(calls.length,1);
assert.deepEqual(calls.map(u=>u.pathname),["/metadata/"+id]);
assert.equal(await resolveOpenTitleMedia("https://example.test/details/"+id,{fetcher:fixture()}),null);
assert.equal(calls.length,0);
assert.equal(await resolveOpenTitleMedia(found.sourceUrl,{fetcher:fixture({record:{...base,metadata:{...base.metadata,"access-restricted-item":"true"}}})}),null);
assert.equal(sameOpenArchiveAsset("https://dn710903.ca.archive.org/0/items/"+id+"/"+original.name,found.mediaUrl),true);
assert.equal(sameOpenArchiveAsset(found.mediaUrl,found.mediaUrl),true);
assert.equal(sameOpenArchiveAsset(found.mediaUrl.replace(id,"unrelated-item"),found.mediaUrl),false);
assert.equal(sameOpenArchiveAsset(found.mediaUrl.replace(original.name,"archive_64kb.mp3"),found.mediaUrl),false);
assert.equal(sameOpenArchiveAsset("https://notarchive.org/0/items/"+id+"/"+original.name,found.mediaUrl),false);
assert.equal(sameOpenArchiveAsset(found.mediaUrl+"?file=other",found.mediaUrl),false);
console.log("PASS scoped source re-resolution and same-item/same-original redirect binding.");
