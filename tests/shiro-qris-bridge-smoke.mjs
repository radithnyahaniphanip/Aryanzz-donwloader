import assert from "node:assert/strict";
import {shiroQrisBridge,shiroQrisInput} from "../src/shiro-qris-bridge.js";
const id="SHIR-12345678-1234-4234-8234-123456789abc";
const env={SHIRO_QRIS_BRIDGE_ENABLED:"true",KASKUY_QRIS_API_KEY:"qris_test_"+"x".repeat(48),KASKUY_QRIS_WEBHOOK_SECRET:"s".repeat(32)};
for(const [plan,amount] of Object.entries({sharing:78000,private:129000,email:260000}))assert.equal(shiroQrisInput({id,plan,amount:1}).amount,amount);
assert.throws(()=>shiroQrisInput({id:"DOWNLOADER-1",plan:"private"}));
assert.throws(()=>shiroQrisInput({id,plan:"admin"}));
assert.throws(()=>shiroQrisInput({id,plan:"sharing",transactionId:"PAY-12345",totalAmount:1},true));
let calls=0;
const bridge=shiroQrisBridge(env,{create:async(e,o)=>{calls++;return o},read:async(e,o)=>o});
assert.equal(bridge.status().ready,true);
assert.equal((await bridge.create({id,plan:"private",amount:1})).amount,129000);
assert.equal((await bridge.read({id,plan:"private",transactionId:"PAY-12345",totalAmount:129123})).totalAmount,129123);
for(const e of [{...env,SHIRO_QRIS_BRIDGE_ENABLED:"false"},{...env,KASKUY_QRIS_API_KEY:"qris_live_"+"x".repeat(48)}]){const b=shiroQrisBridge(e,{create:async()=>{throw Error("unexpected call")}});assert.equal(b.status().ready,false);await assert.rejects(()=>b.create({id,plan:"sharing"}),/NOT_READY/);}
assert.equal(calls,1);console.log("QRIS service bridge fixtures passed");
