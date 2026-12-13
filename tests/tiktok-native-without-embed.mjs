import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const source=fs.readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
const a=source.indexOf("      const tiktokPhotoOnly="),b=source.indexOf("      if(info.isLive&&!hasVideoFormat&&!imageGallery)",a);
assert.ok(a>=0&&b>a);
function route({embed=false,photo=false,gallery=false,real=false,live=false,other=false}={}){
  const made=[],nodes=[];
  const original="https://www.tiktok.com/@qa/photo/123456789";
  const r=vm.runInNewContext("(function(){"+source.slice(a,b)+";return 'continue';})()",{
    isTikTokPhotoPost:photo,isTikTokResolvedPhotoPost:false,imageGallery:gallery,imageData:{},
    verifiedTikTokPhotoSource:()=>original,isTikTokPlatform:!other,hasAnyFormat:real,
    info:{title:"QA Media",embedUrl:embed?"https://www.tiktok.com/player/v1/123456789":"",isLive:live},
    url:{href:original},
    box:{replaceChildren:(...args)=>nodes.push(...args),append:(...args)=>nodes.push(...args)},
    make:(tag,_,text)=>{made.push(tag);return {tag,text}}
  });
  return {r,made,nodes};
}
for(const embed of [false,true]){
 const noFile=route({embed});
 assert.equal(noFile.r,undefined);
 assert.ok(noFile.nodes.some(n=>/Tidak ada MP4/.test(n.text)));
 assert.ok(!noFile.made.some(t=>t==="iframe"||t==="video"||t==="button"));
 const file=route({embed,real:true});
 assert.equal(file.r,"continue");
 assert.equal(file.made.length,0);
}
assert.equal(route({photo:true,embed:true}).nodes[0].text,"TikTok Photo Mode terdeteksi");
assert.ok(!route({photo:true,embed:true}).made.includes("iframe"));
assert.equal(route({photo:true,gallery:true}).r,"continue");
assert.equal(route({live:true,embed:true}).r,"continue");
assert.equal(route({other:true,embed:true}).r,"continue");
assert.ok(!source.includes("showTikTokOfficialPlayer"));
assert.ok(source.includes('isTikTokPlatform?"Putar video ":"Pratinjau video "'));
assert.ok(source.includes('const preview=make("video","v737-media-preview");'));
assert.ok(source.includes('source.origin!==location.origin||source.pathname!=="/api/social-file"'));
console.log("PASS: TikTok verified files keep native playback; empty, photo and player-error paths cannot use TikTok embed.");
