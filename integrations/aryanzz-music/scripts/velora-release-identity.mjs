import fs from 'node:fs';
import assert from 'node:assert/strict';

const PACKAGE = 'app.aryanzz.velora.preview.lirava';
function digest(value) {
  const raw = String(value ?? '').trim();
  if (!/^(?:[0-9a-fA-F]{64}|(?:[0-9a-fA-F]{2}:){31}[0-9a-fA-F]{2})$/.test(raw)) throw Error('Invalid SHA-256 digest format');
  return raw.replaceAll(':', '').toLowerCase();
}
function signer(text) {
  const lines = [...text.matchAll(/^Signer #\d+ certificate SHA-256 digest:\s*([^\r\n]+)$/gm)];
  if (lines.length !== 1) throw Error('Expected exactly one APK signing certificate');
  return digest(lines[0][1]);
}
function identity(text, certText, apkSha) {
  const line = text.split(/\r?\n/).find(s => s.startsWith('package: '));
  if (!line) throw Error('APK package metadata missing');
  const field = key => new RegExp("(?:^|\\s)" + key + "='([^']*)'").exec(line)?.[1] ?? '';
  if (field('name') !== PACKAGE) throw Error('Unexpected APK package ID');
  const code = field('versionCode');
  const versionCode = Number(code);
  if (!/^\d+$/.test(code) || !Number.isSafeInteger(versionCode) || versionCode < 300000)
    throw Error('Invalid signed APK versionCode');
  const versionName = field('versionName');
  if (!versionName.trim()) throw Error('Missing APK versionName');
  return {versionCode, versionName, sha256: digest(apkSha), signerSha256: signer(certText)};
}
const [mode, ...args] = process.argv.slice(2);
if (mode === '--self-test') {
  const hash = 'ab'.repeat(32);
  const cert = 'Signer #1 certificate SHA-256 digest: ' + hash.toUpperCase().match(/../g).join(':');
  const good = "package: name='" + PACKAGE + "' versionCode='300005' versionName='2.0.5'";
  assert.deepEqual(identity(good,cert,hash),{versionCode:300005,versionName:'2.0.5',sha256:hash,signerSha256:hash});
  assert.throws(() => identity(good.replace(PACKAGE,'wrong.id'),cert,hash),/package ID/);
  assert.throws(() => identity(good.replace('300005','200005'),cert,hash),/versionCode/);
  assert.throws(() => signer(cert+'\n'+cert.replace('#1','#2')),/exactly one/);
  assert.throws(() => signer('missing'),/exactly one/);
  assert.throws(() => signer('Signer #1 certificate SHA-256 digest: bad'),/digest/);
  assert.throws(() => identity(good,cert,'broken'),/digest/);
  assert.equal(signer(cert.replaceAll(':AB', ':ab')+'\r\n'),hash);
  console.log('Velora release identity: 8 fixtures passed');
} else if (mode === '--certificate') {
  console.log(signer(fs.readFileSync(args[0] || 0,'utf8')));
} else if (mode === '--normalize-digest') {
  console.log(digest(args[0]));
} else if (mode === '--manifest') {
  const [badging, signing, sha, output] = args;
  const id = identity(fs.readFileSync(badging,'utf8'),fs.readFileSync(signing,'utf8'),sha);
  const tag = 'velora-lirava-' + id.versionCode;
  fs.writeFileSync(output, JSON.stringify({ok:true,product:'velora-lirava',packageName:PACKAGE,
    ...id,apkUrl:'https://github.com/radithnyahaniphanip/Aryanzz-donwloader/releases/download/'+tag+'/velora-lirava.apk',
    releaseNotes:'Velora Lirava update '+id.versionName,commit:process.env.GITHUB_SHA},null,2));
} else {
  throw Error('Unknown release identity command');
}
