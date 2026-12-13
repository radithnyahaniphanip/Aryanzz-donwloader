import test from 'node:test';
import assert from 'node:assert/strict';
import {boundedWait,checkedLength,fetchDownloadHeaders} from '../public/next-core.js';
const url='https://example.invalid/file';
test('reject invalid or mismatched lengths before allocation',()=>{
 assert.equal(checkedLength('12',12),12);assert.equal(checkedLength(null,12),12);
 for(const raw of ['-1','0','1.5','Infinity','1e5','999999999999999999999'])assert.throws(()=>checkedLength(raw));
 assert.throws(()=>checkedLength('13',12));assert.throws(()=>checkedLength(null,0));assert.throws(()=>checkedLength('100663297'));
});
test('stalled body read ends even if stream ignores abort',async()=>{
 const s=new ReadableStream({pull(){return new Promise(()=>{});}});const reader=s.getReader();
 await assert.rejects(boundedWait(()=>reader.read(),null,15,'stalled'),{name:'TimeoutError'});
 void reader.cancel().catch(()=>{});reader.releaseLock();
});
test('cancellation interrupts outstanding read',async()=>{
 const ctl=new AbortController();const pending=boundedWait(()=>new Promise(()=>{}),ctl.signal,1000,'stalled');ctl.abort();await assert.rejects(pending,{name:'AbortError'});
});
test('retry transient response once and keep original GET',async()=>{
 let calls=0;const r=await fetchDownloadHeaders(url,{fetcher:async(target,opts)=>{assert.equal(target,url);assert.equal(opts.redirect,'error');return new Response('ok',{status:++calls===1?503:200});}});assert.equal(r.status,200);assert.equal(calls,2);
});
test('no retry on quota, Retry-After or authentication',async()=>{
 for(const [status,headers] of [[429,{}],[503,{'Retry-After':'5'}],[403,{}]]){let calls=0;const r=await fetchDownloadHeaders(url,{fetcher:async()=>{calls++;return new Response('',{status,headers});}});assert.equal(r.status,status);assert.equal(calls,1);}
});
test('header stall respects time budget',async()=>{
 let calls=0;await assert.rejects(fetchDownloadHeaders(url,{budgetMs:15,fetcher:()=>{calls++;return new Promise(()=>{});}}),{name:'TimeoutError'});assert.equal(calls,1);
});
