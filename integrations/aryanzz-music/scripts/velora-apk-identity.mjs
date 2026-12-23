import fs from 'node:fs';
import assert from 'node:assert/strict';
export function certificateDigest(report) {
  const digests = [...report.matchAll(/^\s*Signer #([1-9]\d*) certificate SHA-256 digest:\s*([a-f\d:]+)\s*$/gim)];
  if (digests.length !== 1 || digests[0][1] !== '1') throw new Error('Expected exactly one APK signing certificate');
  const normalized = digests[0][2].replaceAll(':','').toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(normalized)) throw new Error('Invalid signing certificate digest');
  return normalized;
}
export function packageIdentity(report) {
  const line = report.split(/\r?\n/).find(l => l.startsWith('package:')) || '';
  const value = name => line.match(new RegExp('(?:^|\\s)'+name+"='([^']*)'"))?.[1];
  const packageName = value('name'), versionCode=Number(value('versionCode')), versionName=value('versionName');
  if (packageName!=='app.aryanzz.velora.preview.lirava') throw new Error('Unexpected Velora package');
  if (!Number.isSafeInteger(versionCode)||versionCode<300000||!versionName) throw new Error('Invalid signed Velora version');
  return {packageName,versionCode,versionName};
}
if(process.argv[2]==='--self-test'){
  const hash='Ab'.repeat(32);
  const line='Signer #1 certificate SHA-256 digest: '+hash;
  assert.equal(certificateDigest(line),hash.toLowerCase());
  assert.equal(certificateDigest(line.replace(hash,hash.match(/../g).join(':'))),hash.toLowerCase());
  assert.throws(()=>certificateDigest('')); assert.throws(()=>certificateDigest(line+'\n'+line.replace('#1','#2')));
  assert.deepEqual(packageIdentity("package: name='app.aryanzz.velora.preview.lirava' versionCode='300005' versionName='2.0.5' platformBuildVersionName='15'"),{packageName:'app.aryanzz.velora.preview.lirava',versionCode:300005,versionName:'2.0.5'});
  assert.throws(()=>packageIdentity("package: name='app.aryanzz.tube' versionCode='300005' versionName='2.0.5'"));
  assert.throws(()=>packageIdentity("package: name='app.aryanzz.velora.preview.lirava' versionCode='200005' versionName='2.0.5'"));
  console.log('Velora APK identity checks passed');
}else if(process.argv[2]==='--cert'){
  console.log(certificateDigest(fs.readFileSync(process.argv[3],'utf8')));
}else if(process.argv[2]==='--identity'){
  console.log(JSON.stringify(packageIdentity(fs.readFileSync(process.argv[3],'utf8'))));
}
