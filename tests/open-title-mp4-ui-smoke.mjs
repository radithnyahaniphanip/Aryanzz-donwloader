import assert from "node:assert/strict";
import {mountOpenTitleMp4,openTitleMp4Options} from "../public/open-title-mp4-ui.mjs";

const origin="https://aryanzz.example";
const sourceUrl="https://commons.wikimedia.org/wiki/File:Synthetic_owned_video.ogv";
const selected={url:sourceUrl,sourceUrl,title:"Owned fixture"};
const manifest={
 kind:"aryanzz.open-video-manifest.v1",expiresAt:Date.now()+55_000,
 id:"authorized-fixture-001",provider:"wikimedia-commons",sourceUrl,
 fileUrl:origin+"/api/open-video/file?id=authorized-fixture-001",
 downloadAuthorized:true,downloadRights:"verified-open-original",license:"CC0-1.0",
 container:"mp4",verifiedMp4:true,width:640,height:360,bytes:17920,duration:2,
 hasAudio:true,rotation:0,sampleAspectRatio:"1:1",sha256:"ab".repeat(32)
};
const opts={origin,deviceMemory:2};
assert.deepEqual(openTitleMp4Options(selected,undefined,opts),[]);
assert.deepEqual(openTitleMp4Options(selected,{...manifest,kind:undefined},opts),[]);
assert.deepEqual(openTitleMp4Options(selected,{...manifest,expiresAt:Date.now()-1},opts),[]);
assert.deepEqual(openTitleMp4Options(selected,{...manifest,expiresAt:Date.now()+100000},opts),[]);
assert.deepEqual(openTitleMp4Options(selected,{...manifest,downloadAuthorized:false},opts),[]);
assert.deepEqual(openTitleMp4Options(selected,{...manifest,license:"CC-BY-ND-4.0"},opts),[]);
assert.deepEqual(openTitleMp4Options({...selected,embedOnly:true},manifest,opts),[]);
assert.deepEqual(openTitleMp4Options({...selected,url:"https://commons.wikimedia.org/wiki/File:Other.ogv"},manifest,opts),[]);
assert.deepEqual(openTitleMp4Options({...selected,url:"https://www.youtube.com/watch?v=F0d8JJUNkqo"},manifest,opts),[]);
assert.deepEqual(openTitleMp4Options(selected,{...manifest,fileUrl:origin+"/api/social-file?url=other"},opts),[]);
assert.deepEqual(openTitleMp4Options(selected,{...manifest,fileUrl:origin+"/api/open-video/file?id=other-file-123"},opts),[]);
assert.deepEqual(openTitleMp4Options(selected,{...manifest,container:"webm"},opts),[]);
assert.deepEqual(openTitleMp4Options(selected,manifest,opts).map(x=>[x.height,x.kind]),[[360,"direct"]]);
assert.deepEqual(openTitleMp4Options(selected,manifest,{...opts,canEncode:true}).map(x=>[x.height,x.kind]),
 [[144,"convert"],[180,"convert"],[240,"convert"],[360,"direct"]]);
assert.deepEqual(openTitleMp4Options(selected,{...manifest,verifiedMp4:false,height:2160},{...opts,canEncode:true}),[]);

class TestElement{
 constructor(tag,doc){
  this.tagName=tag;this.ownerDocument=doc;this.children=[];this.attributes={};this.events={};
  this.hidden=false;this.disabled=false;this.value="";this.textContent="";
 }
 append(...nodes){for(const child of nodes){this.children.push(child);child.parentNode=this;}}
 addEventListener(name,fn){this.events[name]=fn;}
 remove(){this.parentNode.children=this.parentNode.children.filter(x=>x!==this);}
 setAttribute(k,v){this.attributes[k]=v;}
 removeAttribute(k){delete this.attributes[k];}
 fire(name){return this.events[name]();}
}
const doc={createElement:tag=>new TestElement(tag,doc)};
const container=doc.createElement("div");
assert.equal(mountOpenTitleMp4(container,{selection:selected,...opts,handoff(){assert.fail();}}),null);
assert.equal(container.children.length,0);
let engineCalls=0,sourceCalls=0;
const downloads=[];
const flow=mountOpenTitleMp4(container,{
 selection:selected,manifest,...opts,
 createEngine(){engineCalls++;throw Error("Fixture encoder unavailable");},
 fetchFile(){sourceCalls++;throw Error("Synthetic no-source");},
 handoff(value){downloads.push(value);return true;}
});
const [label,button,cancel,progress,status]=flow.element.children;
const select=label.children[0];
assert.equal(button.disabled,true);assert.equal(select.value,"");
assert.equal(engineCalls,0);assert.equal(sourceCalls,0);assert.equal(downloads.length,0);
select.value="360";select.fire("change");assert.equal(button.disabled,false);
await button.fire("click");
assert.equal(downloads.length,1);assert.equal(downloads[0].kind,"direct");
assert.equal(downloads[0].url,manifest.fileUrl);assert.equal(downloads[0].filename,"Owned fixture-360p.mp4");
assert.equal(engineCalls,0);assert.equal(sourceCalls,0);
assert.match(status.textContent,/diserahkan ke Chrome/);
assert.equal(progress.hidden,true);assert.equal(cancel.hidden,true);
select.value="240";select.fire("change");await button.fire("click");
assert.equal(downloads.length,1,"A failed lower resolution must not hand off the original");
assert.equal(sourceCalls,1);assert.equal(engineCalls,0);
assert.match(status.textContent,/Synthetic no-source/);assert.equal(progress.hidden,true);
flow.dispose();assert.equal(container.children.length,0);
console.log("PASS: MP4 title adapter defaults hidden without exact authorization, waits for an explicit choice, preserves direct MP4, and never substitutes quality.");
