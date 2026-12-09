import assert from "node:assert/strict";
import {searchOpenTitleVideo} from "../src/open-title-video.js";

const origin="https://commons.wikimedia.org", upload="https://upload.wikimedia.org";
const sourceUrl=origin+"/wiki/File:Sintel_trailer-1080p.ogv";
const mediaUrl=upload+"/wikipedia/commons/0/06/Sintel_trailer-1080p.ogv";
const meta={
  LicenseUrl:{value:"https://creativecommons.org/licenses/by/3.0"},Restrictions:{value:""},
  AttributionRequired:{value:"true"},Artist:{value:'<a href="http://www.sintel.org/">Durian Open Movie project</a>'}
};
const info={width:1920,height:1080,duration:52.25,size:44448221,mime:"application/ogg",
  descriptionurl:sourceUrl,url:mediaUrl+"?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original",extmetadata:meta};
const page={title:"File:Sintel trailer-1080p.ogv",ns:6,imagerepository:"local",imageinfo:[info]};
let count;
function mock(pages=[page],response=null){
  count=0;
  return async (input,options)=>{
    count++;
    const url=new URL(input);
    assert.equal(url.origin+url.pathname,origin+"/w/api.php");
    assert.equal(url.searchParams.get("gsrlimit"),"4");
    assert.equal(url.searchParams.get("iilimit"),"1");
    assert.equal(url.searchParams.get("gsrnamespace"),"6");
    assert.equal(options.redirect,"error");
    assert.equal(options.credentials,"omit");
    assert.ok(options.signal);
    return response||Response.json({query:{pages}});
  };
}
const [result]=await searchOpenTitleVideo("Sintel trailer",{fetcher:mock()});
assert.equal(count,1,"One official lookup includes license and original metadata.");
assert.deepEqual(result,{
  title:"Sintel trailer-1080p",platform:"wikimediacommons",sourceUrl,url:sourceUrl,mediaUrl,
  mode:"video",ext:"ogv",mimeType:"application/ogg",bytes:44448221,
  providerReportedDimensions:{width:1920,height:1080},providerReportedDuration:52.25,
  license:"CC BY 3.0",licenseUrl:"https://creativecommons.org/licenses/by/3.0/",
  attribution:"Durian Open Movie project",downloadRights:"verified-open-original",originalOnly:true,verified:false
});
assert.equal(result.quality,undefined);
assert.equal(result.height,undefined);
assert.equal(result.downloadable,undefined);
const large={...info,size:100*1024*1024};
const unsupported=[
  {...page,imagerepository:"shared"},
  {...page,ns:0},
  {...page,title:"File:A different film.ogv"},
  ...[
    {...info,mime:"video/mp4"},large,{...info,duration:0},{...info,height:0},
    {...info,url:"https://upload.wikimedia.org.evil.test/wikipedia/commons/0/06/Sintel_trailer-1080p.ogv"},
    {...info,url:upload+"/wikipedia/commons/transcoded/0/06/Sintel_trailer-1080p.ogv/720p.mp4"},
    {...info,url:mediaUrl+"?utm_content=transcoded"},
    {...info,url:mediaUrl+"?utm_content=original&utm_content=other"},
    {...info,descriptionurl:"https://example.test/wiki/File:Sintel_trailer-1080p.ogv"},
    {...info,descriptionurl:origin+"/wiki/File:Different.ogv"},
    {...info,extmetadata:{}},
    {...info,extmetadata:{...meta,Restrictions:{value:"personality rights"}}},
    {...info,extmetadata:{...meta,LicenseUrl:{value:"https://creativecommons.org/licenses/by-nc/4.0/"}}},
    {...info,extmetadata:{...meta,LicenseUrl:{value:"https://creativecommons.org.evil.test/licenses/by/3.0/"}}},
    {...info,extmetadata:{...meta,Artist:{value:"unknown"}}}
  ].map(image=>({...page,imageinfo:[image]}))
];
for(const candidate of unsupported)assert.deepEqual(await searchOpenTitleVideo("Sintel trailer",{fetcher:mock([candidate])}),[]);
assert.equal((await searchOpenTitleVideo("Sintel trailer",{fetcher:mock([page,page,page,page,page])})).length,4);
assert.deepEqual(await searchOpenTitleVideo("Sintel trailer",{fetcher:mock([],Response.json({},{status:429}))}),[]);
assert.equal(count,1,"Do not retry or try unvetted hosts after provider denial.");
assert.deepEqual(await searchOpenTitleVideo("Sintel trailer",{fetcher:mock([],new Response(" ".repeat(97*1024),{headers:{"content-type":"application/json"}}))}),[]);
const aborted=new AbortController();aborted.abort();
assert.deepEqual(await searchOpenTitleVideo("Sintel trailer",{fetcher:mock(),signal:aborted.signal}),[]);
assert.equal(count,0);
console.log("PASS bounded Wikimedia Commons original-only video discovery, required attribution, and denial cases.");
