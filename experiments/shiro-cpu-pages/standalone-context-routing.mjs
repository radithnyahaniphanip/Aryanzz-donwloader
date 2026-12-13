import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';

// Referencing the current conversation isn't an implicit request for external lookup.
export function isChatReference(input) {
  const s = String(input ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ');
  return /^(?:siapa(?:kah)?|apa(?:kah)?)\s+(?:nama(?:\s+(?:panggilan|lengkap))?|julukan)\s+(?:saya|aku)(?=\s|[?!.,;:]|$)/i.test(s)
    || /\b(?:yang\s+(?:tadi\s+)?(?:aku|saya|kamu)\s+(?:sebut(?:kan)?|bilang|tulis|katakan)|(?:pesan|obrolan|percakapan)\s+(?:ini|tadi|sebelumnya))\b/i.test(s);
}

// Answers only exact self-recall questions, using explicit names from user turns in this thread.
export function recallName(input, turns, view) {
  if(view !== 'chat' || !/^(?:siapa(?:kah)?|apa(?:kah)?)\s+(?:nama(?:\s+(?:panggilan|lengkap))?|julukan)\s+(?:saya|aku)(?:[?!.,\s]|$)/i.test(String(input).trim())) return null;
  const question = String(input).split(/[?!.]/, 1)[0].trim();
  if (!/^(?:siapa(?:kah)?|apa(?:kah)?)\s+(?:nama(?:\s+panggilan)?|julukan)\s+(?:saya|aku)(?:\s+(?:(?:yang\s+)?(?:aku|saya)\s+(?:sebut(?:kan)?|tulis|bilang)(?:\s+(?:di\s+(?:pesan|obrolan)\s+sebelumnya|tadi))?|tadi|sebelumnya))?$/i.test(question)) return null;
  const forms = /^(?:(?:halo|hai)[,\s]+)?(?:nama(?:\s+panggilan)?\s+(?:aku|saya)\s*(?:(?:adalah|itu)\s+|:\s*)?|panggil\s+(?:aku|saya)\s+)([\p{L}\p{M}][\p{L}\p{M}'’ -]{0,43})(?=[.!?,;\n]|$)/iu;
  for (const t of (Array.isArray(turns) ? turns : []).slice(-24).reverse()) {
    if (t?.view !== view || t.role !== 'user' || typeof t.content !== 'string') continue;
    if (/^\s*(?:jangan ingat|lupakan)\s+nama(?:\s+panggilan)?\s+(?:aku|saya)\b/i.test(t.content)) break;
    const name = forms.exec(t.content.trim())?.[1]?.trim();
    if (!name || !/^[\p{Lu}][\p{L}\p{M}'’-]*(?:[ -][\p{Lu}][\p{L}\p{M}'’-]*){0,3}$/u.test(name)) continue;
    return 'Di obrolan ini, kamu menyebut namamu ' + name + '.';
  }
  return 'Aku belum menemukan nama yang kamu sebut di obrolan ini.';
}

export function patch(source) {
  const anchor = 'function researchRequest(text,last=null){\n if(localConversationReply(text))return null;';
  assert.equal(source.split(anchor).length, 2, 'Expected exactly one Shiro research router');
  const replacement = isChatReference.toString() + '\n' + anchor.replace(
    'if(localConversationReply(text))',
    'if(localConversationReply(text)||isChatReference(text))',
  );
  const submit = 'const local=!attachedCount()&&localConversationReply(text);';
  assert.equal(source.split(submit).length, 2, 'Expected exactly one chat submit handler');
  return source.replace(anchor, () => recallName.toString() + '\n' + replacement)
    .replace(submit, 'const local=!attachedCount()&&(recallName(text,convo,mode)||localConversationReply(text));');
}

export function test(patched) {
  const a = patched.indexOf('function cleanSubject(');
  const b = patched.indexOf('const lastLookup=', a);
  assert.ok(a >= 0 && b > a, 'Expected published chat routing boundaries');
  const route = vm.runInNewContext(patched.slice(a, b) + '\nresearchRequest', {
    cleanSearchSpeech: text => text,
  });
  for (const prompt of [
    'Siapa nama panggilan saya yang saya sebut di pesan sebelumnya? Jawab singkat.',
    'Siapa nama aku?',
    'Apa nama lengkap saya?',
    'Siapa penulis yang kamu sebut tadi?',
  ]) assert.equal(route(prompt), null, prompt);
  assert.equal(route('Siapa B. J. Habibie?').source, 'identity');
  assert.equal(route('Cari di Wikipedia tentang Jakarta').source, 'wiki');
  assert.equal(route('Apa berita terbaru Indonesia hari ini?').source, 'all');
  const recall = vm.runInNewContext(patched.slice(a,b) + '\nrecallName');
  const question = 'Siapa nama panggilan saya yang saya sebut di pesan sebelumnya? Jawab singkat.';
  const says = (content, view='chat', role='user') => ({content,view,role});
  const rani = says('Halo, nama panggilan saya Rani. Tolong sapa saya dengan nama itu.');
  assert.equal(recall(question,[rani],'chat'),'Di obrolan ini, kamu menyebut namamu Rani.');
  assert.equal(recall(question,[rani,says('Panggil aku Nara.','chat')],'chat'),'Di obrolan ini, kamu menyebut namamu Nara.');
  for (const turns of [[],[says('Nama saya Rani.','tasks')],[says('Nama saya Rani.','chat','assistant')],[rani,says('lupakan nama saya')],[says('Nama saya siapa?')]]) {
    assert.equal(recall(question,turns,'chat'),'Aku belum menemukan nama yang kamu sebut di obrolan ini.');
  }
  assert.equal(recall('Siapa B. J. Habibie?',[rani],'chat'),null);
  assert.equal(recall(question,[rani],'tasks'),null);
  assert.ok(patched.includes('const local=!attachedCount()&&(recallName(text,convo,mode)||localConversationReply(text));'));
  const start = patched.indexOf('$("#compose").addEventListener("submit",e=>{');
  const stop = patched.indexOf('\n});',start)+4;
  assert.ok(start>=0 && stop>start);
  let submitHandler, persisted, prevented=false;
  const output=[];
  const empty=()=>null, noop=()=>{};
  const page={
    $:()=>({addEventListener:(_,fn)=>{submitHandler=fn;}}), busy:false,
    prompt:{value:question,dispatchEvent:noop}, Event:class {},
    attachedCount:()=>0, lastLookup:{chat:null}, mode:'chat', workIntent:empty, mediaCaptureIntent:empty,
    scultaIntent:empty, window:{}, naturalMediaIntent:empty, storyIntent:empty, motionRequest:empty,
    shiroCurrentWebsite:null, shiroWebIntent:empty, projectBuildIntent:empty, craftNormalize:x=>x,
    convo:[rani], researchRequest:()=>{throw Error('The submit must not call search');},
    talk:()=>{throw Error('The submit must not call the model');},
    line:(role,value)=>output.push([role,value]), appendReplyActions:noop,
    saveTurn:(mode,_,reply)=>{persisted=[mode,reply];},
  };
  vm.runInNewContext(patched.slice(a,b)+'\n'+patched.slice(start,stop),page);
  submitHandler({preventDefault:()=>{prevented=true;}});
  assert.ok(prevented);
  assert.equal(page.prompt.value,'');
  assert.deepEqual(output,[['user',question],['assistant','Di obrolan ini, kamu menyebut namamu Rani.']]);
  assert.deepEqual(persisted,['chat','Di obrolan ini, kamu menyebut namamu Rani.']);
  console.log('PASS: 21 checks, including simulated form submit without search or model calls.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [input, output] = process.argv.slice(2);
  assert.ok(input && output && resolve(input) !== resolve(output) && !existsSync(output),
    'Usage: node standalone-context-routing.mjs shiro.js new-candidate.js');
  const candidate = patch(readFileSync(input, 'utf8'));
  test(candidate);
  writeFileSync(output, candidate, { flag: 'wx' });
}
