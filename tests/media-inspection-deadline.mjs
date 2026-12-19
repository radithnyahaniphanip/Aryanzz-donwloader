import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../src/index.js",import.meta.url),"utf8");
const start=source.indexOf("async function hybridYoutubeInfo(request)");
const end=source.indexOf("async function hybridYoutubeInfoUntil",start);
assert.ok(start>=0&&end>start);
const scope=source.slice(start,end);
let timed,cleared,workSignal;
function make(perform){
 return new Function("hybridYoutubeInfoUntil","json","setTimeout","clearTimeout",scope+"\nreturn hybridYoutubeInfo;")(
  async(r,signal)=>{workSignal=signal;return perform(r,signal);},
  data=>Response.json(data),
  (callback,ms)=>{assert.equal(ms,18000);timed=callback;cleared=false;return 1;},
  id=>{assert.equal(id,1);cleared=true;}
 );
}
const req=new Request("https://aryanzz.test/api/youtube/hybrid/info");
const good=make(()=>Response.json({providerReady:true,formats:[{mode:"video",height:1080}]}));
assert.equal((await (await good(req)).json()).formats[0].height,1080);
assert.equal(cleared,true);
const slow=make(()=>new Promise(()=>{}));
const waiting=slow(req);timed();
const output=await (await waiting).json();
assert.equal(workSignal.aborted,true);
assert.equal(output.code,"MEDIA_INSPECTION_TIMEOUT");
assert.equal(output.providerReady,false);
assert.deepEqual(output.formats,[]);
assert.equal(cleared,true);
console.log("PASS bounded source inspection: keeps valid formats, stops timeout and never fabricates a file.");
