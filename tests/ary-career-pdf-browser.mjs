import assert from 'node:assert/strict';
import {readFileSync,copyFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
const base=new URL('../public/',import.meta.url);
const jquery=readFileSync(new URL('workspace-tools.js',base),'utf8');
const pdf=readFileSync(new URL('ary-native-pdf-tools.js',base),'utf8');
const bundle=readFileSync(new URL('vendor/ary-native-pdf/pdf-lib-1.17.1.min.js',base),'utf8');
const b=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'}),args:['--no-sandbox']});
try{
 for(const width of [360,390,430]){
  const p=await b.newPage({viewport:{width,height:840},isMobile:true,hasTouch:true,acceptDownloads:true});
  const external=[],errors=[];p.on('pageerror',err=>errors.push(err.message));
  await p.route("**/*",r=>{
   const url=new URL(r.request().url());
   if(url.href==='http://127.0.0.1:7010/')return r.fulfill({body:'<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><section id=toolsArea><div id=allTools class=active><h2 class=v674-tools-head>Alat</h2><div id=toolGrid></div></div></section>',contentType:"text/html"});
   if(url.href==='http://127.0.0.1:7010/vendor/ary-native-pdf/pdf-lib-1.17.1.min.js')return r.fulfill({body:bundle,contentType:"application/javascript"});
   external.push(url.href);return r.abort();
  });
  await p.goto('http://127.0.0.1:7010/');await p.addScriptTag({content:pdf});await p.addScriptTag({content:jquery});
  await p.getByLabel('Kategori katalog',{exact:true}).selectOption('Khusus');
  const work=p.locator('#aryDirectoryWork'),get=name=>work.getByLabel(name,{exact:true}),status=work.getByRole('status');
  const make=work.getByRole('button',{name:'Buat PDF',exact:true});
  const d=work.getByRole('link',{name:'Unduh PDF',exact:true});
  async function download(name,preserve){
   const pending=p.waitForEvent('download');await d.click();const file=await pending;
   assert.equal(file.suggestedFilename(),name);
   const path=await file.path(),info=execFileSync('pdfinfo',[path],{encoding:'utf8'}),text=execFileSync('pdftotext',['-layout',path,'-'],{encoding:'utf8'});
   assert.ok(readFileSync(path).subarray(0,5).equals(Buffer.from('%PDF-')));
   assert.match(info,/Page size:\s+595(?:\.28)? x 841(?:\.89)? pts/);
   if(process.env.CAREER_QA_PREFIX&&preserve&&width===390)copyFileSync(path,process.env.CAREER_QA_PREFIX+name);
   return {info,text};
  }
  await p.getByRole('button',{name:'Gunakan di Aryanzz: Buat CV',exact:true}).click();
  await get('Nama lengkap').fill('Nadia Uji');
  await get('Judul profesional (opsional)').fill('Editor Konten');
  await make.click();await status.getByText(/minimal satu bagian/).waitFor();assert.equal(await d.count(),0);
  await get('Profil singkat').fill('Menulis catatan pengembangan dan panduan yang mudah dibaca.');
  await get('Kontak (opsional)').fill('nadia@example.invalid');
  await get('Pengalaman').fill('12 proyek dokumentasi sampel.\nApril 2024 — Oktober 2025.');
  await get('Pendidikan').fill('D3 Contoh');
  await get('Keahlian').fill('Penulisan, penyuntingan, dan pengujian.');
  await make.click();await d.waitFor({state:'visible'});
  const cv=await download('cv.pdf',true);assert.match(cv.info,/Pages:\s+1\b/);for(const x of [/Nadia Uji/,/Editor Konten/,/Keahlian/,/12 proyek/,/nadia@example.invalid/])assert.match(cv.text,x);
  await get('Pengalaman').fill(Array.from({length:85},(_,i)=>'Baris '+(i+1)+' contoh pengalaman.').join('\n'));
  assert.equal(await d.count(),0);await make.click();await d.waitFor({state:'visible'});
  const multi=await download('cv.pdf',false);assert.match(multi.info,/Pages:\s+[2-5]\b/);assert.match(multi.text,/Baris 85 contoh pengalaman/);
  await work.getByRole('button',{name:'Tutup alat',exact:true}).click();
  await p.getByRole('button',{name:'Gunakan di Aryanzz: Buat surat lamaran',exact:true}).click();
  await get('Nama lengkap').fill('Nadia Uji');await get('Kota dan tanggal').fill('Lamongan, 11 Desember 2026');await get('Perusahaan tujuan').fill('PT Contoh');await get('Posisi yang dilamar').fill('Editor');
  await make.click();await d.waitFor({state:'visible'});
  const simple=await download('surat-lamaran.pdf',true);
  assert.match(simple.text,/bermaksud melamar posisi Editor di PT Contoh/);assert.match(simple.text,/Lamongan, 11 Desember 2026/);assert.match(simple.text,/Hormat saya/);
  await get('Isi surat (opsional)').fill('Portofolio penyuntingan saya dapat dibaca saat wawancara.');
  await make.click();await d.waitFor({state:'visible'});
  const own=await download('surat-lamaran.pdf',false);assert.match(own.text,/Portofolio penyuntingan/);assert.doesNotMatch(own.text,/Saya bermaksud melamar/);
  await get('Isi surat (opsional)').fill('Contoh emoji 🧪');await make.click();await status.getByText(/huruf Latin/).waitFor();assert.equal(await d.count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(width+' px: local A4 CV / cover letter downloads, selectable text, pagination, validation and no outgoing requests.');
  await p.close();
 }
}finally{await b.close()}
