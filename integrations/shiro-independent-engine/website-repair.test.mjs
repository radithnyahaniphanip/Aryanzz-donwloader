import test from "node:test";
import assert from "node:assert/strict";
import {revision,repairRequest,applyRepair} from "./website-repair.mjs";
const original=[{name:"index.html",text:'<link rel="stylesheet" href="style.css"><main>Hi</main>'},{name:"about.html",text:"<h1>About</h1>"}];
test("adds missing stylesheet without replacing unrelated files",()=>{
 const req=repairRequest(original);assert.equal(req.issues.length,1);
 const result=applyRepair(original,{revision:req.revision,changes:[{name:"style.css",baseSha:null,text:"main{color:green}"}]});
 assert.equal(result.report.staticPassed,true);assert.deepEqual(result.files.slice(0,2),original);assert.equal(result.runtimeVerified,false);
});
test("rejects stale proposal and path traversal",()=>{
 assert.throws(()=>applyRepair(original,{revision:"old",changes:[{name:"style.css",baseSha:null,text:""}]}),/STALE_REVISION/);
 assert.throws(()=>applyRepair(original,{revision:revision(original),changes:[{name:"../escape.js",baseSha:null,text:""}]}),/INVALID_PATH/);
});
test("rejects no improvement and new broken references",()=>{
 assert.throws(()=>applyRepair(original,{revision:revision(original),changes:[{name:"unrelated.css",baseSha:null,text:""}]}),/REPAIR_NOT_IMPROVED/);
 assert.throws(()=>applyRepair(original,{revision:revision(original),changes:[{name:"style.css",baseSha:null,text:"main{background:url(missing.png)}"}]}),/REPAIR_NOT_IMPROVED/);
});
