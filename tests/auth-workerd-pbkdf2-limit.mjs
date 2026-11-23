/* Run the real auth SQLite lifecycles with the same native PBKDF2 ceiling
 * Cloudflare Workers enforces. Node does not impose this workerd limit.
 * This regression would have caught the 250000-iteration production failure.
 */
import assert from "node:assert/strict";
import {webcrypto} from "node:crypto";
import {readFileSync} from "node:fs";
const original=Object.getOwnPropertyDescriptor(globalThis,"crypto");
const native=webcrypto,subtle=native.subtle;
let deriveCalls=0;
const limitedCrypto={
 getRandomValues:native.getRandomValues.bind(native),
 subtle:{
  digest:subtle.digest.bind(subtle),
  importKey:subtle.importKey.bind(subtle),
  deriveBits:(params,...args)=>{
   if(String(params?.name||"").toUpperCase()==="PBKDF2"){
    deriveCalls++;
    if(Number(params.iterations)>100000)
     throw new DOMException("Pbkdf2 failed: iteration counts above 100000 are not supported","NotSupportedError");
   }
   return subtle.deriveBits(params,...args);
  }
 }
};
Object.defineProperty(globalThis,"crypto",{configurable:true,value:limitedCrypto});
try{
 await import("./auth-id-lifecycle-sqlite.mjs");
 await import("./auth-email-guest-lifecycle-sqlite.mjs");
 assert.ok(deriveCalls>=7,"Must exercise password hashing and verification, not only static checks");
 const server=readFileSync(new URL("../src/auth.js",import.meta.url),"utf8");
 assert.match(server,/const ITERATIONS = 100000;/);
 assert.match(server,/LEGACY_PASSWORD_RESET_REQUIRED/);
 assert.ok(!server.includes("const ITERATIONS = 250000;"),"Worker must never default to an unsupported work factor");
 const client=readFileSync(new URL("../public/auth-gate.js",import.meta.url),"utf8");
 assert.ok(client.includes("passwordHash(password, salt, 100000)"));
 console.log("PASS: "+deriveCalls+" PBKDF2 operations under strict workerd 100000 iteration ceiling across ID/email signup, login and reset");
}finally{
 if(original)Object.defineProperty(globalThis,"crypto",original);
 else delete globalThis.crypto;
}