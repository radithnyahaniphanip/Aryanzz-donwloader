import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {handleAuthRequest} from "../src/auth.js";

// Signup email OTP is retired. Verify that old routes cannot initiate it.
const source=readFileSync(new URL("../src/auth.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
const client=readFileSync(new URL("../public/auth-gate.js",import.meta.url),"utf8");
assert.ok(source.includes('code:"SIGNUP_OTP_RETIRED"'));
assert.ok(source.includes('path === "/api/auth/guest/claim"'));
assert.ok(!html.includes('id="aryRegEmail"'));
assert.ok(!html.includes('id="aryRegisterVerifyForm"'));
assert.ok(client.includes('post("/api/auth/guest/claim"'));
const db={prepare(){return {all:async()=>({results:[]})};}};
const req=endpoint=>new Request("https://aryanzz.example/api/auth/"+endpoint,{
 method:"POST",headers:{"content-type":"application/json"},
 body:JSON.stringify({})});
const env={AUTH_DB:db,AUTH_SESSION_SECRET:"a".repeat(64)};
for(const endpoint of ["register/start","register/verify"]){
 const response=await handleAuthRequest(req(endpoint),env);
 assert.equal(response.status,410);
 assert.equal((await response.json()).code,"SIGNUP_OTP_RETIRED");
}
console.log("PASS email OTP signup is retired; protected guest claim remains the only manual registration route");
