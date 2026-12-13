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

export function patch(source) {
  const anchor = 'function researchRequest(text,last=null){\n if(localConversationReply(text))return null;';
  assert.equal(source.split(anchor).length, 2, 'Expected exactly one Shiro research router');
  const replacement = isChatReference.toString() + '\n' + anchor.replace(
    'if(localConversationReply(text))',
    'if(localConversationReply(text)||isChatReference(text))',
  );
  return source.replace(anchor, () => replacement);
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
  console.log('PASS: 4 chat references remain in chat; 3 public lookups stay enabled.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [input, output] = process.argv.slice(2);
  assert.ok(input && output && resolve(input) !== resolve(output) && !existsSync(output),
    'Usage: node standalone-context-routing.mjs shiro.js new-candidate.js');
  const candidate = patch(readFileSync(input, 'utf8'));
  test(candidate);
  writeFileSync(output, candidate, { flag: 'wx' });
}
