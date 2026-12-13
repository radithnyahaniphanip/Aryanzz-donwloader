import test from "node:test";
import assert from "node:assert/strict";
import {auditProject,projectBrief} from "./website-preflight.mjs";
const f=(name,text)=>({name,text});
test("multi-page website with local SVG and nested CSS passes",()=>{
 const r=auditProject([f("index.html",'<meta name="viewport" content="width=device-width"><link rel="stylesheet" href="assets/main.css"><a href="pages/about.html">About</a><img src="assets/logo.svg">'),f("pages/about.html",'<a href="../index.html">Home</a>'),f("assets/main.css",'.hero{background:url(logo.svg)}'),f("assets/logo.svg","<svg/>")]);
 assert.equal(r.staticPassed,true);assert.equal(r.pages.length,2);assert.equal(r.runtimeVerified,false);
});
test("missing modules, CSS assets and dependencies produce explicit issues",()=>{
 const r=auditProject([f("package.json",'{"dependencies":{"react":"18.3.1"}}'),f("src/App.jsx",'import React from "react";\nimport {motion} from "motion/react";\nimport "./missing.css";'),f("src/style.css",'a{background:url(no.svg)}')],{stack:"React"});
 assert.equal(r.staticPassed,false);
 assert.deepEqual(r.issues.map(x=>x.code).sort(),["MISSING_ASSET","MISSING_MODULE","UNDECLARED_DEPENDENCY"]);
});
test("rejects traversal, case collisions and files over limit",()=>{
 assert.throws(()=>auditProject([f("../index.html","")]),/INVALID_PATH/);
 assert.throws(()=>auditProject([f("INDEX.html",""),f("index.html","")]),/INVALID_PATH/);
 assert.throws(()=>auditProject(Array.from({length:41},(_,i)=>f(i+".html",""))),/FILE_COUNT/);
 assert.equal(auditProject(Array.from({length:40},(_,i)=>f(i+".html",""))).fileCount,40);
});
test("design brief preserves prompt and runtime claims stay honest",()=>{
 const r=projectBrief("Buat museum 3D dengan navigasi interaktif");
 assert.equal(r.fileLimit,40);assert.equal(r.prompt,"Buat museum 3D dengan navigasi interaktif");
 assert.equal(auditProject([f("index.html","<p>Hi</p>")],{stack:"Next.js"}).staticPassed,false);
});
