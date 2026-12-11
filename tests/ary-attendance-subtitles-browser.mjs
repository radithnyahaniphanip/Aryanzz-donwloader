import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
const source=readFileSync(new URL('../public/workspace-tools.js',import.meta.url),'utf8');
const b=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'}),args:['--no-sandbox']});
try{
 for(const width of [360,390,430]){
  const p=await b.newPage({viewport:{width,height:850},isMobile:true,hasTouch:true,acceptDownloads:true});
  const denied=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
   if(r.request().url()!=='http://127.0.0.1:7010/'){denied.push(r.request().url());return r.abort();}
   return r.fulfill({body:'<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><section id=toolsArea><div id=allTools class=active><h2 class=v674-tools-head>Alat</h2><div id=toolGrid></div></div></section>',contentType:'text/html'});
  });
  await p.goto('http://127.0.0.1:7010/');await p.addScriptTag({content:source});
  const work=p.locator('#aryDirectoryWork'),category=p.getByLabel('Kategori katalog',{exact:true});
  const status=work.getByRole('status'),download=work.getByRole('link',{name:'Unduh hasil',exact:true});
  const getFile=async name=>{const queued=p.waitForEvent('download');await download.click();const d=await queued;assert.equal(d.suggestedFilename(),name);return readFileSync(await d.path(),'utf8');};
  await category.selectOption('Guru');
  await p.getByRole('button',{name:/Gunakan di Aryanzz: Rekap kehadiran/}).click();
  const roster=work.getByLabel('Catatan kehadiran',{exact:true});
  await roster.fill('Hana;H;I;S;–\n=JAFAR;H;A;H;H\nBima;–;–;–;–');
  await work.getByRole('button',{name:'Hitung kehadiran'}).click();
  assert.match(await status.innerText(),/3 siswa · 4 hari · 4 hadir, 1 izin, 1 sakit, 1 alpa, 5 belum dicatat/);
  const csv=await getFile('rekap-kehadiran.csv');assert.ok(csv.startsWith('\ufeff'));assert.match(csv,/"Hana","1","1","1","0","1","33.33"/);
  assert.match(csv,/"'=JAFAR","3","0","0","1","0","75"/);assert.match(csv,/"Bima","0","0","0","0","4",""/);
  await work.locator('input[type=file]').setInputFiles({name:'kehadiran.csv',mimeType:'text/csv',buffer:Buffer.from('"Prasetya, Dewi",H,A\nNara,H,H')});
  await status.getByText('File dimuat di perangkat.').waitFor();
  await work.getByRole('button',{name:'Hitung kehadiran'}).click();
  assert.match(await getFile('rekap-kehadiran.csv'),/"Prasetya, Dewi","1","0","0","1","0","50"/);
  await roster.fill('Hana;H;Z');await work.getByRole('button',{name:'Hitung kehadiran'}).click();assert.match(await status.innerText(),/hari 2/);assert.equal(await download.count(),0);
  await work.getByRole('button',{name:'Tutup alat'}).click();await category.selectOption('Serbaguna');
  await p.getByRole('button',{name:/Gunakan di Aryanzz: Konversi subtitle SRT dan VTT/}).click();
  const direction=work.getByLabel('Arah konversi'), input=work.getByLabel('Isi subtitle',{exact:true});
  const srt='1\r\n00:00:00,500 --> 00:00:02,000\r\nSelamat datang!\r\nHujan di kota.\r\n\r\n2\r\n01:00:00,040 --> 01:00:03,000\r\nSampai jumpa.\r\n';
  await work.locator('input[type=file]').setInputFiles({name:'contoh.srt',mimeType:'application/x-subrip',buffer:Buffer.from(srt)});
  await status.getByText('File dimuat di perangkat.').waitFor();await work.getByRole('button',{name:'Konversi subtitle'}).click();
  const vtt=await getFile('subtitle.vtt');assert.equal(vtt,'WEBVTT\n\n00:00:00.500 --> 00:00:02.000\nSelamat datang!\nHujan di kota.\n\n01:00:00.040 --> 01:00:03.000\nSampai jumpa.\n');
  await direction.selectOption('VTT → SRT');await input.fill(vtt);await work.getByRole('button',{name:'Konversi subtitle'}).click();
  assert.equal(await getFile('subtitle.srt'),srt.replaceAll('\r\n','\n'));
  await input.fill('WEBVTT\n\nNOTE metadata\nnot a subtitle\n\nmy-cue\n00:03.000 --> 00:06.000 align:end\n<u>Teks</u>');
  await work.getByRole('button',{name:'Konversi subtitle'}).click();
  assert.equal(await getFile('subtitle.srt'),'1\n00:00:03,000 --> 00:00:06,000\n<u>Teks</u>\n');
  await input.fill('WEBVTT\n\n00:06.000 --> 00:03.000\nJangan diekspor');
  await work.getByRole('button',{name:'Konversi subtitle'}).click();assert.match(await status.innerText(),/waktu selesai harus sesudah/);assert.equal(await download.count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(denied,[]);
  console.log(width+' px: correct CSV, rejected invalid attendance, real SRT/VTT downloads, no network.');
  await p.close();
 }
}finally{await b.close();}
