import assert from "node:assert/strict";
import {discoverOpenMedia} from "../src/open-media-discovery.js";
const rv={id:"rov-test",attributes:{title:"Video segment from DIVE09 recorded for 15 seconds",description:"recorded footage_TEST_ROVHD.mov recorded by the HD camera on the ROV at Wentworth Seamount between 1 m and 2 m. Keywords include: OCTOPUS;",links:[{linkUrl:"https://www.ncei.noaa.gov/data/oceans/oer/video/EX/Video/DIVE/Compressed/EX_ROVHD_Low.mp4"}]}};
const fetcher=async(raw,options)=>{
 assert.equal(options.redirect,"manual");
 const u=new URL(raw);
 if(u.hostname==="api.openverse.org"){
  assert.equal(u.searchParams.get("q"),"cat");assert.equal(u.searchParams.get("license"),"cc0,pdm");
  const image={id:"image",title:"Cat",creator:"Fixture",license:"cc0",provider:"flickr",source:"flickr",mature:false,url:"https://live.staticflickr.com/test/cat.jpg",foreign_landing_url:"https://www.flickr.com/photos/test"};
  return Response.json({results:[image,{...image,id:"wrong",title:"mountain"},{...image,id:"copyright",license:"by-nc"},{...image,id:"private",url:"http://127.0.0.1/cat.jpg"},{...image,id:"mature",mature:true}]});
 }
 if(u.hostname==="openaccess-api.clevelandart.org")return Response.json({data:[]});
 if(u.hostname==="collectionapi.metmuseum.org")return Response.json({objectIDs:[]});
 if(u.hostname==="librivox.org"){
  const book={id:"100",title:"Public domain novel",copyright_year:"1890",url_librivox:"https://librivox.org/public-domain-novel/",sections:[{id:"2",section_number:"2",title:"Chapter 2",playtime:"42",listen_url:"https://archive.org/download/book/ch2.mp3"},{id:"1",section_number:"1",title:"Chapter 1",listen_url:"https://archive.org/download/book/ch1.mp3"},{id:"3",section_number:"3",title:"Not media",listen_url:"https://untrusted.example/x.mp3"}]};
  return Response.json({books:[book,{...book,id:"101",copyright_year:"2020"},{...book,id:"102",title:"Different book"}]});
 }
 if(u.hostname==="api.inaturalist.org"&&u.pathname.endsWith("/autocomplete"))return Response.json({results:[{id:2,name:"Anura",preferred_common_name:"Frogs and Toads",iconic_taxon_name:"Amphibia"}]});
 if(u.hostname==="api.inaturalist.org")return Response.json({results:[{id:4,taxon:{id:4,ancestor_ids:[2],name:"Anura test",preferred_common_name:"Test frog"},sounds:[{id:5,license_code:"cc0",file_url:"https://static.inaturalist.org/sounds/5.m4a",hidden:false},{id:6,license_code:"cc0",secret_token:"private",file_url:"https://static.inaturalist.org/sounds/private.m4a"},{id:7,license_code:"cc-by-nc",file_url:"https://static.inaturalist.org/sounds/7.m4a"}]}]});
 if(u.hostname==="data.noaa.gov"){
  assert.equal(options.method,"POST");assert.match(JSON.parse(options.body).queries[0].value,/octopus AND Segment AND ROVHD/);
  return Response.json({data:[rv,{...rv,id:"highlight",attributes:{...rv.attributes,title:"Edited highlight"}},{...rv,id:"wrong-keyword",attributes:{...rv.attributes,description:rv.attributes.description.replace("OCTOPUS","OCTOPUSSY")}},{...rv,id:"wrong-host",attributes:{...rv.attributes,links:[{linkUrl:"https://other.example/x_ROVHD_Low.mp4"}]}}]});
 }
 throw Error("unexpected "+u);
};
const request=(query,kind)=>new Request("https://aryanzz.example/api/open-media/discover",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({query,kind})});
async function find(query,kind){const r=await discoverOpenMedia(request(query,kind),{fetcher});assert.equal(r.status,200);const d=await r.json();assert.equal(d.verifiedFile,false);return d.results;}
assert.equal((await find("cat","image")).length,1);
const audio=await find("Public domain novel","audio");assert.equal(audio.length,1);assert.match(audio[0].title,/Chapter 1/);
const playlists=await find("Public domain novel","playlist");assert.equal(playlists.length,1);assert.deepEqual(playlists[0].items.map(x=>x.section),[1,2]);
const frogs=await find("frog","audio");assert.equal(frogs.length,1);assert.equal(frogs[0].format,"M4A");
assert.equal((await find("octopus","video")).length,1);
assert.equal((await find("unrelated","audio")).length,0);
assert.equal((await discoverOpenMedia(request("https://example.com","video"),{fetcher})).status,400);
const noSignal=await discoverOpenMedia({method:"POST",json:async()=>({query:"cat",kind:"image"})},{fetcher});assert.equal((await noSignal.json()).results.length,1,"Worker without incoming request signal still searches");
const denied=await discoverOpenMedia(request("cat","image"),{fetcher:async()=>new Response("denied",{status:403})});assert.deepEqual((await denied.json()).providers.map(p=>p.reason),["source_http_403","source_http_403","source_http_403"]);
let redirects=0;
const redirect=await discoverOpenMedia(request("cat","image"),{fetcher:async(url,options)=>{redirects++;assert.equal(options.redirect,"manual");return new Response(null,{status:302,headers:{location:"https://untrusted.example/"}});}});assert.deepEqual((await redirect.json()).providers.map(p=>p.reason),["source_http_302","source_http_302","source_http_302"]);assert.equal(redirects,3,"Never follow an upstream redirect");
const metCalls=[];
const metFallback=await discoverOpenMedia(request("Wheat Field with Cypresses","image"),{fetcher:async(raw,opts)=>{
 const u=new URL(raw);metCalls.push(u);assert.equal(opts.redirect,"manual");
 if(u.hostname==="api.openverse.org")return new Response(null,{status:429});
 if(u.hostname==="openaccess-api.clevelandart.org")return Response.json({data:[]});
 if(u.pathname.endsWith("/v1.1/search")){
  assert.equal(u.searchParams.get("q"),"Wheat Field with Cypresses");
  assert.equal(u.searchParams.get("limit"),"6");
  return Response.json({objectIDs:[1,2,3,4,5,6,7]});
 }
 const id=Number(u.pathname.split("/").pop());
 const base={objectID:id,title:"Wheat Field with Cypresses",primaryImage:"https://images2.metmuseum.org/fixture.jpg",objectURL:"https://www.metmuseum.org/art/collection/search/"+id,isPublicDomain:true,artistDisplayName:"Fixture"};
 if(id===2)base.isPublicDomain=false;
 if(id===3)base.primaryImage="https://untrusted.example/image.jpg";
 if(id===4)base.title="Unrelated";
 if(id===5)base.objectID=999;
 if(id===6)base.objectURL="https://untrusted.example/object";
 return Response.json(base);
}});
const metData=await metFallback.json();
assert.equal(metFallback.status,200);assert.equal(metData.verifiedFile,false);
assert.deepEqual(metData.results.map(r=>r.id),["met-1"]);
assert.equal(metData.providers.find(p=>p.id==="openverse").reason,"source_http_429");
assert.equal(metData.providers.find(p=>p.id==="met").status,"available");
assert.equal(metCalls.filter(u=>u.pathname.includes("/objects/")).length,6,"Met detail lookups remain capped");
let primaryCalls=0;
const only=await discoverOpenMedia(request("Wheat Field with Cypresses","image"),{primary:true,fetcher:async(raw,opts)=>{
 primaryCalls++;const u=new URL(raw);assert.equal(u.hostname,"collectionapi.metmuseum.org");
 return Response.json({objectIDs:[]});
}});
const primaryData=await only.json();assert.deepEqual(primaryData.providers.map(x=>x.id),["met"]);
assert.equal(primaryCalls,1,"An empty primary image result must not request alternate catalogs");
console.log("PASS dynamic source filtering, exact query, CC0, rights, ordered chapter playlist, false results and raw video policy; metadata only");
