// Local synthetic media fixture, never contacts TikTok/YouTube or any media provider.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {readFileSync,statSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT||'playwright');
const publicDir=resolve('public');
const clip=execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=1280x720:r=3','-f','lavfi','-i','sine=frequency=440','-t','2','-c:v','libx264','-c:a','aac','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1']);
const short='https://vt.tiktok.com/ZFIXTURE12/',canonical='https://www.tiktok.com/@licensefixture/video/1234567890123456789';
const types={'.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml'};
const png=execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=16x16','-frames:v','1','-threads','1','-c:v','png','-f','image2pipe','pipe:1']);
let scenario='slow',info=0,probes=0,aborted=0,hybrid=0;
const send=(res,body)=>{if(!res.destroyed)res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(body));};
const server=createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');req.resume();
 if(u.pathname==='/api/youtube/hybrid/info'){
  hybrid++;
  if(scenario==='yt-denied'){res.writeHead(403,{'content-type':'application/json'}).end(JSON.stringify({ok:false,error:'Fixture access denied',code:'SECURITY_VERIFICATION_REQUIRED'}));return;}
  res.once('close',()=>{if(!res.writableEnded)aborted++});
  const pending=setTimeout(()=>send(res,{ok:true,providerReady:false,formats:[],title:'Local metadata fixture'}),5000);
  res.once('close',()=>clearTimeout(pending));return;
 }
 if(u.pathname==='/api/platform/info'||u.pathname==='/api/info'){
  info++;res.once('close',()=>{if(!res.writableEnded)aborted++});
  const delay=scenario==='slow'?16000:5000;
  const pending=setTimeout(()=>send(res,{ok:true,platform:'tiktok',title:'Synthetic authorized source',canonicalUrl:canonical,type:'video',duration:2,formats:[{mode:'video',ext:'mp4',mimeType:'video/mp4',width:1280,height:720,filesize:clip.length,downloadUrl:origin+'/api/social-file?fixture=1'}]}),delay);
  res.once('close',()=>clearTimeout(pending));return;
 }
 if(u.pathname==='/api/social-file'){
  if(u.searchParams.get('probe')==='1'){
   probes++;
   const t=setTimeout(()=>send(res,{ok:true,valid:true,extension:'mp4',mimeType:'video/mp4',signature:'valid',bytes:clip.length}),scenario==='slow'?8000:20);
   res.once('close',()=>clearTimeout(t));return;
  }
  res.writeHead(200,{'content-type':'video/mp4','content-length':clip.length,'x-aryanzz-media-validation':'signature-ok','content-disposition':'attachment; filename=fixture.mp4'});res.end(clip);return;
 }
 if(u.pathname==='/api/image/search')return send(res,{ok:true,results:[{platform:'pinterest',images:[{platform:'pinterest',sourceUrl:'https://www.pinterest.com/pin/123456789/',title:'Synthetic original image',width:16,height:16,filename:'fixture.png',previewUrl:'/api/image/file?fixture=1',downloadUrl:'/api/image/file?fixture=1&download=1'}]}]});
 if(u.pathname==='/api/image/file'){res.writeHead(200,{'content-type':'image/png','content-length':png.length,...(u.searchParams.has('download')?{'content-disposition':'attachment; filename=fixture.png'}:{})}).end(png);return;}
 if(u.pathname.startsWith('/api/'))return send(res,{ok:true,results:[]});
 const file=resolve(publicDir,u.pathname==='/'?'index.html':'.'+u.pathname);
 if(!file.startsWith(publicDir+sep)){res.writeHead(404).end();return;}
 try{if(!statSync(file).isFile())return res.writeHead(404).end();res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream'}).end(readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.ARYANZZ_CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true,serviceWorkers:'block'});
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 try{
  const page=await ctx.newPage();await page.goto(origin,{waitUntil:'domcontentloaded'});
  if(await page.locator('#aryAuthClose').isVisible())await page.locator('#aryAuthClose').click();
  await page.evaluate(async()=>{await window.aryanzzAuthReady});
  await page.locator('#url').fill(short);await page.locator('#analyze').click();
  const result=page.locator('#downloadResult');
  await result.getByRole('button',{name:'Batalkan pemeriksaan',exact:true}).waitFor();
  await result.locator('#aryQuality').waitFor({timeout:36000});
  assert.equal(info,1,'Slow but valid fast result must not duplicate provider request');
  assert.equal(aborted,0,'A 16s result must not be canceled at 11.5s');
  assert.ok(probes>=1,'A slow valid signature must be verified');
  const start=result.getByRole('button',{name:'⬇ Unduh MP4',exact:true});
  await start.waitFor();
  const done=page.waitForEvent('download',{timeout:35000});
  await start.click();
  const saved=await done;
  assert.equal(await saved.failure(),null);
  const hash=b=>createHash('sha256').update(b).digest('hex');
  assert.equal(hash(readFileSync(await saved.path())),hash(clip),'Actual bytes are unchanged');
  console.log('PASS 16s fast metadata + 8s MP4 signature probe + actual downloaded bytes');

  scenario='cancel';info=0;probes=0;aborted=0;
  await page.locator('#url').fill(short);await page.locator('#analyze').click();
  await result.getByRole('button',{name:'Batalkan pemeriksaan',exact:true}).waitFor();
  for(let i=0;info===0&&i<100;i++)await page.waitForTimeout(50);
  assert.equal(info,1);
  await result.getByRole('button',{name:'Batalkan pemeriksaan',exact:true}).click();
  await result.getByText(/Pemeriksaan dibatalkan/).waitFor();
  await page.waitForTimeout(700);
  assert.equal(await page.locator('#analyze').isEnabled(),true);
  assert.equal(probes,0);assert.equal(info,1);assert.ok(aborted>=1);
  assert.equal(await result.getByRole('button',{name:'⬇ Unduh MP4',exact:true}).count(),0);
  console.log('PASS explicit cancellation aborts the pending inspection and unlocks retry without late output');
  // Use only a mocked synthetic ID. The restriction is terminal; neither
  // the shared inspection controller nor a fallback can bypass it.
  const yt='https://youtu.be/ABCDef12345';
  scenario='yt-cancel';info=0;hybrid=0;aborted=0;
  await page.locator('#url').fill(yt);await page.locator('#analyze').click();
  await result.getByRole('button',{name:'Batalkan pemeriksaan',exact:true}).waitFor();
  for(let i=0;hybrid===0&&i<100;i++)await page.waitForTimeout(50);
  assert.equal(hybrid,1);
  await result.getByRole('button',{name:'Batalkan pemeriksaan',exact:true}).click();
  await result.getByText(/Pemeriksaan dibatalkan/).waitFor();
  await page.waitForTimeout(350);
  assert.ok(aborted>=1,'Cancel aborts the YouTube hybrid HTTP request');
  assert.equal(info,0,'Canceled request cannot start another provider request');
  scenario='yt-denied';info=0;hybrid=0;
  await page.locator('#url').fill(yt);await page.locator('#analyze').click();
  await page.waitForFunction(()=>!document.getElementById('analyze').disabled);
  assert.equal(hybrid,1);
  await page.waitForTimeout(250);
  assert.equal(info,0,'Explicit 403 restriction must not start the older fallback');
  assert.equal(await result.getByRole('button',{name:'⬇ Unduh MP4',exact:true}).count(),0);
  console.log('PASS YouTube hybrid cancellation and terminal 403 with no fallback');

  await page.locator('#downloadTitleMode').click();
  await page.evaluate(()=>window.aryanzzAutoSelectPlatform('all'));
  await page.locator('#titleSearchType').selectOption('image');
  await page.locator('#titleSearch').fill('Synthetic original image');
  await page.locator('#titleSearchBtn').click();
  const imageCard=page.locator('.aryanzz-inline-image-card');
  await imageCard.waitFor();
  await page.waitForFunction(()=>{const img=document.querySelector('.aryanzz-inline-image-card img');return img?.complete&&img.naturalWidth===16;});
  const imageDownload=page.waitForEvent('download',{timeout:10000});
  await imageCard.getByRole('link',{name:'↓ Unduh gambar'}).click();
  const savedImage=await imageDownload;assert.equal(await savedImage.failure(),null);
  assert.equal(hash(readFileSync(await savedImage.path())),hash(png));
  console.log('PASS title image search renders original fixture and downloads the exact PNG bytes');
 }finally{await ctx.close();}
}finally{await browser.close();await new Promise(r=>server.close(r));}
