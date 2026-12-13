import test from "node:test";
import assert from "node:assert/strict";
import {createAdmission} from "./admission.mjs";

test("bounded queue, FIFO, capacity recovery and idempotent release",async()=>{
 const gate=createAdmission({concurrency:1,maxQueue:2,waitMs:1000});
 const release=await gate.acquire();
 const next=gate.acquire(),last=gate.acquire();
 await assert.rejects(gate.acquire(),{code:"QUEUE_FULL"});
 assert.deepEqual(gate.stats(),{active:1,queued:2,concurrency:1,maxQueue:2});
 release();release();
 const release2=await next;assert.equal(gate.stats().queued,1);
 release2();const release3=await last;release3();
 assert.equal(gate.stats().active,0);
});
test("cancelled waiter does not consume capacity",async()=>{
 const gate=createAdmission({concurrency:1,maxQueue:2,waitMs:1000}),release=await gate.acquire(),ctrl=new AbortController();
 const p=gate.acquire(ctrl.signal);ctrl.abort();await assert.rejects(p,{code:"ABORTED"});
 assert.equal(gate.stats().queued,0);release();
});
test("queue timeout removes abandoned work",async()=>{
 const gate=createAdmission({concurrency:1,maxQueue:1,waitMs:10}),release=await gate.acquire();
 await assert.rejects(gate.acquire(),{code:"QUEUE_TIMEOUT"});
 assert.equal(gate.stats().queued,0);release();
});
