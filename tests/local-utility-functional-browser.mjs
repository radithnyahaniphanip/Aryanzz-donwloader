import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import pathUtil from 'node:path';
const standalone=process.env.ARYANZZ_STAGE_STANDALONE==='1';
const stageRoutes={'file-zip':'zip-creator-extractor','file-rename':'batch-file-renamer','file-duplicates':'duplicate-file-finder','file-split':'file-splitter-joiner','file-csv':'csv-viewer-filter','dev-jwt':'jwt-decoder','dev-regex':'regex-playground'};
import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const modulePath=process.env.PLAYWRIGHT_MODULE||require.resolve('playwright');
const pw=await import(pathToFileURL(modulePath).href);const {chromium}=pw.default||pw;
const scripts=['stage1-tools-core.js','stage1-file-tools.js','stage1-dev-tools.js','toolbox-100.js'];
const markup='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="v1LightTools"></div>'+scripts.map(s=>'<script defer src="/'+s+'"></script>').join('');
const srv=createServer((req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname.slice(1);
 if(standalone){const root=pathUtil.resolve('dist-aryanzz-tools');let file=pathUtil.resolve(root,path||'index.html');if(!existsSync(file)&&existsSync(file+'.html'))file+='.html';if(!file.startsWith(root+'/')||!existsSync(file)){res.writeHead(404);return res.end()}const ext=pathUtil.extname(file),types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp'};res.setHeader('Content-Type',types[ext]||'application/octet-stream');return res.end(readFileSync(file))}
 if(!path){res.setHeader('Content-Type','text/html');return res.end(markup);}
 if(path==='stage1-tools-panel.html'||scripts.includes(path)){res.setHeader('Content-Type',path.endsWith('.js')?'application/javascript':'text/html');return res.end(readFileSync(new URL('../public/'+path,import.meta.url)));}
 res.writeHead(404);res.end();
});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
const base='http://127.0.0.1:'+srv.address().port;
const fixture=(name,data)=>({name,mimeType:'application/octet-stream',buffer:Buffer.isBuffer(data)?data:Buffer.from(data)});
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
try{
 for(const mobile of [false,true]){
  const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile,acceptDownloads:true});
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  if(!standalone){await page.goto(base);await page.locator('#v1ltApp').waitFor({state:'attached'});}
  const open=async id=>{if(standalone){await page.goto(base+'/tools/'+stageRoutes[id]);await page.locator('[data-v1lt-view="'+id+'"]:not([hidden])').waitFor({state:'visible'});}else await page.evaluate(id=>window.ARYANZZStage1.open(id),id);};
  const status=async(id,state='success')=>{await page.locator('#'+id+'[data-state="'+state+'"]').waitFor();return page.locator('#'+id).innerText()};
  const download=async(button)=>{const [d]=await Promise.all([page.waitForEvent('download'),page.locator(button).click()]);assert.equal(await d.failure(),null);return {name:d.suggestedFilename(),data:readFileSync(await d.path())}};
  await open('file-zip');
  await page.locator('#v1ltZipFiles').setInputFiles([fixture('same.txt','a'),fixture('same.txt','b'),fixture('empty.txt','')]);
  const zip=await download('#v1ltZipCreate');await status('v1ltZipCreateStatus');
  await page.locator('#v1ltZipArchive').setInputFiles(fixture(zip.name,zip.data));
  await page.locator('#v1ltZipExtract').click();await status('v1ltZipExtractStatus');
  assert.match(await page.locator('#v1ltZipExtractList').innerText(),/same-2\.txt/);
  const [empty]=await Promise.all([page.waitForEvent('download'),page.locator('#v1ltZipExtractList .v1lt-file-row').filter({hasText:'empty.txt'}).locator('button').click()]);
  assert.equal(readFileSync(await empty.path()).length,0);
  await open('file-rename');await page.locator('#v1ltRenameFiles').setInputFiles([fixture('abc.txt','a'),fixture('ABC.TXT','b')]);
  await page.locator('#v1ltRenamePrefix').fill('test-');await page.locator('#v1ltRenameSuffix').fill('-final');assert.match(await page.locator('#v1ltRenameList').innerText(),/-2\.TXT/);
  const rename=await download('#v1ltRenameExport');await status('v1ltRenameStatus');assert.ok(rename.data.length>100);
  await open('file-duplicates');await page.locator('#v1ltDuplicateFiles').setInputFiles([fixture('a.txt','hello'),fixture('b.txt','hello'),fixture('c.txt','world')]);
  await page.locator('#v1ltDuplicateScan').click();assert.match(await status('v1ltDuplicateStatus'),/1 grup/);const report=await download('#v1ltDuplicateReport');assert.match(report.data.toString(),/duplicate-1/);
  await open('file-split');const original=Buffer.alloc(1024*1024+139,0xa7);
  await page.locator('#v1ltSplitFile').setInputFiles(fixture('large.bin',original));await page.locator('#v1ltSplitSize').selectOption('1');
  const split=await download('#v1ltSplitRun');assert.match(await status('v1ltSplitStatus'),/2 bagian/);
  await page.locator('#v1ltJoinFiles').setInputFiles(fixture(split.name,split.data));
  const merged=await download('#v1ltJoinRun');assert.match(await status('v1ltJoinStatus'),/SHA-256 terverifikasi/);assert.equal(merged.name,'large.bin');assert.deepEqual(merged.data,original);
  // Incomplete manifest cannot silently generate a truncated download.
  const broken=await page.evaluate(async bytes=>{const core=window.ARYANZZStage1Core;const z=await core.extractZip(new Blob([Uint8Array.from(bytes)]));const wrong=z.filter(e=>!e.name.endsWith('.part002'));return [...new Uint8Array(await (await core.createZip(wrong)).arrayBuffer())]},[...split.data]);
  await page.locator('#v1ltJoinFiles').setInputFiles(fixture('broken.zip',Buffer.from(broken)));await page.locator('#v1ltJoinRun').click();assert.match(await status('v1ltJoinStatus','error'),/belum lengkap/);
  // Single-part files also roundtrip.
  await page.locator('#v1ltSplitFile').setInputFiles(fixture('small.bin','hello'));const single=await download('#v1ltSplitRun');await status('v1ltSplitStatus');await page.locator('#v1ltJoinFiles').setInputFiles(fixture(single.name,single.data));assert.equal((await download('#v1ltJoinRun')).data.toString(),'hello');
  await open('file-csv');await page.locator('#v1ltCsvFile').setInputFiles(fixture('test.csv','\uFEFFid;name\r\n2;"Dina;B"\r\n1;Rani;extra'));
  assert.match(await status('v1ltCsvStatus'),/3 kolom/);assert.match(await page.locator('#v1ltCsvTable').innerText(),/extra/);
  await page.locator('#v1ltCsvSearch').fill('Rani');assert.match(await page.locator('#v1ltCsvPage').innerText(),/1 baris/);assert.match((await download('#v1ltCsvExport')).data.toString(),/Rani/);
  await page.locator('#v1ltCsvFile').setInputFiles(fixture('bad.csv','id,name\n1,"not closed'));assert.match(await status('v1ltCsvStatus','error'),/kutip/);assert.equal(await page.locator('#v1ltCsvExport').isDisabled(),true);
  await open('dev-jwt');await page.locator('#v1ltJwtInput').fill(b64({alg:'none'})+'.'+b64({sub:'test'})+'.');await page.locator('#v1ltJwtDecode').click();assert.match(await status('v1ltJwtStatus'),/TIDAK diverifikasi/);assert.match(await page.locator('#v1ltJwtClaims').innerText(),/tanpa tanda tangan/);
  await page.locator('#v1ltJwtInput').fill(b64({alg:'HS256'})+'.'+b64({sub:'test'})+'.');await page.locator('#v1ltJwtDecode').click();await status('v1ltJwtStatus','error');
  await open('dev-regex');await page.locator('#v1ltRegexPattern').fill('(?=.)');await page.locator('#v1ltRegexFlags').fill('gu');await page.locator('#v1ltRegexText').fill('😊a');await page.locator('#v1ltRegexRun').click();await status('v1ltRegexStatus');assert.match(await page.locator('#v1ltRegexSummary').innerText(),/2 kecocokan/);
  const toolbox=await page.evaluate(async()=>{const api=window.ARYANZZToolbox100;const fails=[];for(const i of api.catalog){try{const result=await api.run(i.id,i.example.input,i.example.arg);if(String(result).length===0)fails.push(i.id)}catch(e){fails.push(i.id+':'+e.message)}}return {count:api.catalog.length,fails,large:api.run('base-converter','9007199254740993','10,16'),bad:(()=>{try{api.run('base-converter','102','2,10');return false}catch{return true}})()}});
  assert.deepEqual(toolbox.fails,[]);assert.equal(toolbox.count,100);assert.equal(toolbox.large,'20000000000001');assert.ok(toolbox.bad);assert.deepEqual(errors,[]);
  console.log('PASS '+(mobile?'mobile':'desktop')+' 7 real tool workflows + 100 Toolbox examples; ZIP/CRC, empty file, split integrity, malformed CSV/JWT and Unicode regex verified');
  await ctx.close();
 }
}finally{await browser.close();await new Promise(r=>srv.close(r))}
