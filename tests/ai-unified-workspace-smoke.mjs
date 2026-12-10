import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {generateImageWithFallback,FAST_IMAGE_MODEL,IMAGE_FALLBACK_MODEL} from "../src/ai-image-providers.js";
import {runFederatedChat} from "../src/aryanzz-provider-router.js";
import {validateAiChatDocument} from "../src/ai-upload-validation.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const png=new Uint8Array(96);png.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);
const jpg=new Uint8Array(96);jpg.set([255,216,255,224]);
const webp=new Uint8Array(96);webp.set([82,73,70,70,70,0,0,0,87,69,66,80]);
const streamFrom=bytes=>new ReadableStream({start(controller){
 controller.enqueue(bytes.slice(0,37));controller.enqueue(bytes.slice(37));controller.close();
}});
const pngOutput=await generateImageWithFallback({run:async()=>streamFrom(png)},"Kucing di taman");
assert.equal(pngOutput.engine,FAST_IMAGE_MODEL);
assert.equal(pngOutput.mimeType,"image/png");assert.match(pngOutput.base64,/^iVBORw/);
const responseOutput=await generateImageWithFallback({run:async()=>new Response(jpg)},"Sebuah kucing");
assert.equal(responseOutput.format,"jpeg");assert.equal(responseOutput.usingFallback,false);
let count=0;
const byteFallback=await generateImageWithFallback({run:async()=>{
 count++;if(count===1)throw Error("Model temporarily busy");
 return webp;
}},"Kucing oranye", {premium:false});
assert.equal(byteFallback.format,"webp");assert.equal(byteFallback.engine,IMAGE_FALLBACK_MODEL);
const base64Output=await generateImageWithFallback({run:async()=>({image:Buffer.from(png).toString("base64")})},"Gambar");
assert.equal(base64Output.format,"png");
await assert.rejects(generateImageWithFallback({run:async()=>new Uint8Array(96).fill(65)},"Rusak"),
 error=>error.category==="INFERENCE");
const orig=globalThis.fetch;let hits=[];
globalThis.fetch=async(url,options)=>{
 hits.push({url:String(url),body:JSON.parse(options.body)});
 if(String(url).includes("groq.com"))return Response.json({
  choices:[{message:{content:"```html\n<html><body><script>broken()"},finish_reason:"length"}],
  model:"openai/gpt-oss-20b"});
 if(String(url).includes("generativelanguage.googleapis.com"))return Response.json({
  candidates:[{content:{parts:[{text:"```html\n<!doctype html><html><body><h1>Game selesai</h1><script>document.body.onclick=()=>{};<\\/script></body></html>\n```"}]}}]});
 throw Error("Unexpected paid endpoint: "+url);
};
try{
 const env={ARYANZZ_EXTERNAL_AI_ENABLED:"true",GROQ_API_KEY:"dummy",GEMINI_API_KEY:"dummy",AI:{run(){throw Error("Should not use local")}}};
 const result=await runFederatedChat(env,"groq",[{role:"user",content:"Buat game HTML"}],{
  allowed:["groq","gemini"],system:"Berikan game lengkap",maxTokens:5500,freeOnly:false,
  validate:row=>!!row.text&&!(/^```html/.test(row.text)&&!/\n```$/.test(row.text))&&
   !["length","max_tokens"].includes(row.finishReason)
 });
 assert.equal(result.provider,"gemini");assert.equal(result.fallback,true);
 assert.equal(hits.length,2);
 assert.equal(hits[0].body.max_tokens,5500,"Coding answers must not be truncated to 2200 tokens");
}finally{globalThis.fetch=orig;}
const html=read("public/index.html"),client=read("public/ai-studio.js"),
 server=read("src/ai-studio.js"),editor=read("public/ai-file-workspace.js"),plugin=read("public/ai-plugin-hub.js"),
 service=read("public/sw.js");
for(const id of ["aryAiPlusNewFile","aryAiPlusEditFile","aryAiFileWorkspace","aryAiFileName","aryAiFileContent","aryAiFileAttach","aryAiFileDownload","aryAiFileChip"])
 assert.ok(html.includes('id="'+id+'"'),"File workspace UI missing: "+id);
assert.ok(html.includes("/ai-file-workspace.js")&&service.includes("/ai-file-workspace.js"));
assert.ok(editor.includes("URL.createObjectURL(new Blob(")&&editor.includes("newFile(file.name,raw)"),"Local editor must create and download files");
assert.ok(editor.includes("window.ARYANZZFileWorkspace=Object.freeze"));
assert.ok(client.includes("window.ARYANZZFileWorkspace?.current()")&&client.includes("file:file||undefined"));
assert.ok(!client.includes("if(file)window.ARYANZZFileWorkspace?.clear();") && client.includes("Keep the explicitly attached local file available for follow-up turns"), "Attached files remain available for multi-turn follow-up until the user removes the local attachment");
assert.ok(editor.includes('remove.addEventListener("click",()=>{attached=false;sync();})'), "The user must be able to remove a retained file attachment explicitly");
const openThreadBlock=client.slice(client.indexOf("async function openThread"),client.indexOf("function newChat"));
const newChatBlock=client.slice(client.indexOf("function newChat"),client.indexOf("function createMediaProgress"));
assert.ok(openThreadBlock.includes("ARYANZZFileWorkspace?.clear()") && newChatBlock.includes("ARYANZZFileWorkspace?.clear()"), "Changing or starting a conversation must clear the previous thread's local file attachment");
assert.ok(client.includes('action("✎ Edit file"'),"Every generated code answer must offer editor action");
assert.ok(server.includes("const fileContext=file?")&&server.includes("body?.file??null"));
const singleDocument={name:"Catatan.txt",mimeType:"text/plain",content:"x".repeat(12000)};
assert.equal(validateAiChatDocument(singleDocument).valid,true);
assert.equal(validateAiChatDocument({...singleDocument,content:singleDocument.content+"x"}).valid,false);
const chatIngress=server.slice(server.indexOf('if(path==="/api/ai/chat"'),server.indexOf('const filePromptAttack='));
assert.match(chatIngress,/validateAiChatDocument\(file\)/);
assert.match(chatIngress,/AI_FILE_INVALID/);
assert.doesNotMatch(chatIngress,/await charge\(|reserveAiRequest\(/);
assert.ok(server.includes("file.name")&&server.includes("konten tidak disimpan"));
assert.ok(plugin.includes("Alat ARYANZZ · langsung dipakai")&&plugin.includes("openNative(item)"));
assert.ok(plugin.includes("OpenRouter"),"Discover still describes the built-in inference router");
assert.ok(plugin.includes('tool.href="/download-video"')&&!plugin.includes("GitLab")&&!plugin.includes("Notion"),"Connectors exposes only the real same-origin tool, not pretend external connections");
assert.ok(server.includes("tierGenerationBudget(profile,effort,{quickTask,codeTask})")&&server.includes("validate:result=>"));
console.log("PASS: image binary stream/response/jpeg/webp/base64, broken game recovery, longer tokens, local files, native plugin routing");
