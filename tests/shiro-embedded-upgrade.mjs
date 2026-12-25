import assert from "node:assert/strict";
import {isShiroCodingTask,shiroCodingStack,shiroCodingGuidance} from "../src/shiro-task-routing.js";
import {contextualTaskText} from "../src/ai-study-verification.js";
import {runChatInference,runLiveChat,assertTextCompletion} from "../src/ai-inference.js";
import {runFederatedChat} from "../src/aryanzz-provider-router.js";
const tasks=[
 ["Bisa ga kamu buat website toko dengan 4 halaman?","web"],
 ["tolong bikinin game Roblox memancing","roblox"],
 ["buat kode Luau untuk NPC","roblox"],
 ["Bikin game Unity C#","unity"],
 ["Buat project Unreal Engine 5 C++","unreal"],
 ["buat game Godot","godot"],
 ["buat scene Blender melalui bpy","blender"],
 ["buat aplikasi Android dengan Kotlin","android"],
 ["buat Android pakai Flutter","flutter"],
 ["buat Android React Native","react-native"],
 ["Buat aplikasi SwiftUI","ios"],["buat website Next.js","web-framework"],
 ["buat backend dengan FastAPI","backend"],["buat Python 3 validasi CSV","python"],
 ["buat kode C++","native"],["buat Java","native"],
 ["perbaiki kode ini\nFile: fishing.luau","roblox"],
 ["revisi file ini\nFile: app.py","python"]
];
for(const [q,stack] of tasks){assert.equal(shiroCodingStack(q),stack,q);if(!q.includes("File:"))assert.ok(isShiroCodingTask(q),q);assert.ok(shiroCodingGuidance(q).includes("["+stack+"]"));}
assert.equal(isShiroCodingTask("Apa kabar?"),false);
assert.equal(isShiroCodingTask("Apa itu website?"),false);
assert.equal(isShiroCodingTask("Tolong jelaskan sejarah Indonesia"),false);
assert.match(shiroCodingGuidance("buat website",{separateCode:true}),/index\.html, style\.css, script\.js/);
assert.doesNotMatch(shiroCodingGuidance("buat game Roblox",{separateCode:true}),/index\.html, style\.css/);
for(const q of ["lanjut woy","lnjut lg","lanjutin lah","lanjutkan dong","perbaiki lagi"])assert.match(contextualTaskText(q,[{role:"user",content:"ydh"},{role:"assistant",content:"ok"},{role:"user",content:"Buat game Roblox memancing"}]),/Buat game Roblox/);
assert.equal(contextualTaskText("Apa ibu kota Indonesia?",[{role:"user",content:"Buat website"}]),"Apa ibu kota Indonesia?");
for(const reason of ["content_filter","SAFETY","blocked","refusal","RECITATION","PROHIBITED_CONTENT"])assert.throws(()=>assertTextCompletion({finish_reason:reason}),e=>e.category==="SAFETY");
let calls=0,env={AI:{run:async()=>{calls++;return {response:"partial",finish_reason:"content_filter"};}}};
await assert.rejects(()=>runChatInference(env,"primary",{max_tokens:300}),e=>e.category==="SAFETY");assert.equal(calls,1,"Never retry blocked generation");
calls=0;env={AI:{run:async()=>{calls++;throw Object.assign(Error("quota"),{status:429});}}};
await assert.rejects(()=>runChatInference(env,"primary",{max_tokens:300}),e=>e.category==="QUOTA");assert.equal(calls,1);
let deltas=[];env={AI:{run:async()=>new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"blocked text"},"finish_reason":"content_filter"}]}\n\n'));c.close();}})}};
await assert.rejects(()=>runLiveChat(env,"primary",{},v=>deltas.push(v)),e=>e.category==="SAFETY");assert.deepEqual(deltas,[]);
let upstream=0;const save=globalThis.fetch;globalThis.fetch=async()=>{upstream++;throw Error("No real network allowed");};
try{await assert.rejects(()=>runFederatedChat({AI:{run(){}},ARYANZZ_EXTERNAL_AI_ENABLED:"true",GROQ_API_KEY:"fixture"},"aryanzz",[{role:"user",content:"fixture"}],{allowed:["aryanzz","groq"],local:async()=>{throw Object.assign(Error("stop"),{category:"SAFETY"})}}),e=>e.category==="SAFETY");assert.equal(upstream,0);}
finally{globalThis.fetch=save}
console.log("PASS embedded Shiro: 18 stack routes, context continuation, safety and quota gates, no external network.");
import {readFileSync} from "node:fs";
import vm from "node:vm";
const ctx={window:{}};vm.runInNewContext(readFileSync(new URL("../public/ai-rich-text.js",import.meta.url),"utf8"),ctx);
const rich=ctx.window.ARYANZZRichText;
for(const [label,ext] of [["luau","luau"],["lua","lua"],["csharp","cs"],["cpp","cpp"],["gdscript","gd"],["kotlin","kt"],["dart","dart"],["tsx","tsx"],["sql","sql"],["python","py"]]){
 const block=rich.splitReply("```"+label+"\nsource line\n```")[0],file=rich.downloadableCodePart(block,2);
 assert.equal(file.ext,ext);assert.equal(file.code,"source line\n");assert.equal(file.name,"shiro-source-2."+ext);
}
assert.equal(rich.downloadableCodePart(rich.splitReply("```lua\npartial")[0]),null);
assert.equal(rich.downloadableCodePart(rich.splitReply("```lua ../../evil.lua\nreturn true\n```")[0]).name,"shiro-source-1.lua");
assert.equal(rich.downloadableCodePart(rich.splitReply("```lua Fishing.lua\nreturn true\n```")[0]).name,"Fishing.lua");
console.log("PASS safe per-block source downloads in ten additional language fixtures, no execution and no incomplete export.");
