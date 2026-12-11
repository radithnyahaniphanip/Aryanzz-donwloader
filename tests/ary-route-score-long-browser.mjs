import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {chromium} from 'playwright';
const outputDir=mkdtempSync(join(tmpdir(),"ary-route-score-"));
const app=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:"chrome"}),args:['--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']});
try{
 const page=await app.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});
 const errors=[]; page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  const fill=CanvasRenderingContext2D.prototype.fillText,events=window.routeLabels=[];
  CanvasRenderingContext2D.prototype.fillText=function(text,...args){
   if(this.canvas.isConnected&&/^(Berangkat · |Melintasi |Mendekati · |Tiba · |[0-9]+%$)/.test(text)&&events.at(-1)!==text)events.push(text);
   return fill.call(this,text,...args);
  };
 });
 await page.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.hostname!=='127.0.0.1')return r.abort();
  return r.fulfill({body:u.pathname==='/'?'<meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><div id=work></div><script src="/route.js"></script><script>ARYRouteMotion.mount(document.getElementById("work"))</script>':readFileSync(new URL('../public/ary-native-route-motion.js',import.meta.url)),contentType:u.pathname==='/'?'text/html; charset=utf-8':'application/javascript'});
 });
 await page.goto('http://127.0.0.1:8288/');
 const from=page.getByLabel('Kota asal',{exact:true}),to=page.getByLabel('Kota tujuan',{exact:true});
 const duration=page.getByLabel('Durasi video',{exact:true});
 const make=page.getByRole('button',{name:'Buat video'}),cancel=page.getByRole('button',{name:'Batalkan rekaman'});
 const download=page.getByRole('link',{name:/Unduh video/});
 const status=page.getByRole('status');
 await from.waitFor({timeout:4000}); const cities=(await from.locator('option').count())-1;
 if(cities<60)console.log({cities,errors,dom:(await page.locator("body").innerText()).slice(0,600)}); assert.ok(cities>=60);
 const custom=async()=>{
  await from.selectOption('custom');
  await page.getByLabel('Nama kota asal',{exact:true}).fill('Ubud');
  await page.getByLabel('Lintang kota asal',{exact:true}).fill('91');
  await page.getByLabel('Bujur kota asal',{exact:true}).fill('115.26');
  assert.equal(await make.isEnabled(),false);
  await page.getByLabel('Lintang kota asal',{exact:true}).fill('-8.50');
  assert.equal(await make.isEnabled(),true);
  await to.selectOption('3');
 };
 const makeFile=async(name,limit)=>{
  await make.tap();
  try{await download.waitFor({timeout:limit});}
  catch(e){throw new Error(await status.innerText(),{cause:e});}
  const evt=page.waitForEvent('download');await download.tap();const f=await evt;
  const ext=f.suggestedFilename().split('.').at(-1);
  const path=join(outputDir,name+'.'+ext);await f.saveAs(path);
  const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',path],{encoding:'utf8'}));
  assert.equal(meta.streams.filter(s=>s.codec_type==='audio').length,1);
  const video=meta.streams.find(s=>s.codec_type==='video');
  assert.deepEqual([video.width,video.height],name==='jakarta-tokyo-music'?[960,540]:[540,960]);
  const nominal=name==='jakarta-tokyo-music'?6:30;
  let time=Number(meta.format.duration);
  if(!Number.isFinite(time)){
   const frames=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_packets','-show_entries','packet=pts_time,duration_time','-of','json',path],{encoding:'utf8'})).packets;
   time=Math.max(...frames.map(p=>Number(p.pts_time)+(Number(p.duration_time)||0)).filter(Number.isFinite));
  }
  assert.ok(time>nominal-.7&&time<nominal+2,`Wrong duration: ${time}`);
  assert.equal(spawnSync('ffmpeg',['-v','error','-xerror','-i',path,'-f','null','-']).status,0);
  if(process.env.ROUTE_QA_SAMPLE && name==='ubud-surabaya-30s')execFileSync('ffmpeg',['-v','error','-y','-i',path,'-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart',process.env.ROUTE_QA_SAMPLE]);
  const vol=spawnSync('ffmpeg',['-hide_banner','-v','info','-i',path,'-vn','-af','volumedetect','-f','null','-'],{encoding:'utf8'});
  assert.equal(vol.status,0); assert.ok(Number(/max_volume:\s*(-?\d+(?:\.\d+)?) dB/.exec(vol.stderr)?.[1])>-50,"The exported soundtrack must not be silent");
  assert.ok(meta.streams.some(s=>s.codec_type==='audio'&&['aac','opus'].includes(s.codec_name)));
  console.log('export:',name+'.'+ext,video.codec_name,meta.streams.find(s=>s.codec_type==='audio').codec_name,time);
 };
 assert.deepEqual(await duration.locator('option').evaluateAll(x=>x.map(o=>Number(o.value))),[3,6,10,15,20,30]);
 await duration.selectOption('6');
 await page.getByLabel('Musik video',{exact:true}).selectOption('Piano lembut');
 await makeFile('jakarta-tokyo-music',16000);
 await custom();
 await page.getByLabel('Ukuran video',{exact:true}).selectOption('portrait');
 await page.getByLabel('Musik video',{exact:true}).selectOption('Elektronik halus');
 await duration.selectOption('30');
 await page.evaluate(()=>window.routeLabels.length=0);
 await makeFile('ubud-surabaya-30s',44000);
 const events=await page.evaluate(()=>window.routeLabels);
 const marks=events.filter(x=>/^\d+%$/.test(x)).map(x=>parseInt(x,10));
 assert.ok(marks.length>60&&marks[0]===0&&marks.at(-1)===100);
 assert.ok(marks.every((x,i)=>!i||x>=marks[i-1]),'Progress never resets during recording');
 const departure=events.indexOf('Berangkat · Ubud'),transit=events.findIndex(x=>x.startsWith('Melintasi ')),arrival=events.indexOf('Tiba · Surabaya');
 assert.ok(departure>=0&&departure<transit&&transit<arrival,JSON.stringify(events.filter(x=>!x.includes('%')).slice(-18)));
 assert.ok(!events.slice(transit).includes('Berangkat · Ubud')&&!events.slice(arrival).some(x=>x.startsWith('Melintasi ')));
 assert.deepEqual(errors,[]);
 console.log('PASS',cities,'cities; 30s maximum; monotonic departure, transit and arrival; original audio');
}finally{await app.close();rmSync(outputDir,{recursive:true,force:true});}

