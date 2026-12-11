import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium} from "playwright";

const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:"chrome"}),args:["--no-sandbox","--disable-dev-shm-usage"]});
const app=new URL("../public/",import.meta.url);
const origin="http://127.0.0.1:8268";
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});
 const outbound=[];
 await page.route("**/*",route=>{
  const url=new URL(route.request().url());
  if(url.origin!==origin){outbound.push(url.href); return route.abort();}
  const body=url.pathname==="/"?"<!doctype html><meta name=viewport content='width=device-width, initial-scale=1'><link rel=stylesheet href='/workspace-tools.css'><section id=allTools><h2 class=v674-tools-head>Alat</h2><div id=toolGrid></div></section><script src='/workspace-tools.js'></script>":readFileSync(new URL(url.pathname.slice(1),app));
  return route.fulfill({body,contentType:url.pathname==="/"?"text/html; charset=utf-8":url.pathname.endsWith(".css")?"text/css":"application/javascript; charset=utf-8"});
 });
 await page.goto(origin);
 const gallery=page.locator("#aryToolCatalog");
 await gallery.getByRole("searchbox",{name:"Cari di katalog alat"}).fill("rubrik");
 const card=gallery.locator('[data-catalog-slug="rubrik"]');
 assert.equal(await card.getAttribute("data-catalog-ready"),"true");
 const cover=card.locator('svg');
 assert.equal(await cover.locator(".ary-cover-subject").count(),1);
 assert.equal(await cover.locator(".ary-cover-detail").count(),1);
 await card.getByRole("button", {name:"Gunakan di Aryanzz: Buat rubrik penilaian"}).tap();
 const work=gallery.locator("#aryDirectoryWork");
 await work.getByRole("button",{name:"Tambah kriteria"}).tap();
 let row=work.locator("fieldset");
 for (const [i,title,weight] of [[0,"Isi, Akurat","49,5"],[1,"=Bukan rumus","25"]]){
  await row.nth(i).getByLabel("Nama kriteria").fill(title);
  await row.nth(i).getByLabel("Bobot (%)").fill(weight);
  for (const [label,val] of [["4 · Sangat baik",'Lebih "jelas"'],["3 · Baik","Jelas"],["2 · Cukup","Sebagian"],["1 · Perlu bimbingan","Perlu arahan"]])
   await row.nth(i).getByLabel(label,{exact:true}).fill(val);
 }
 const submit=work.getByRole("button",{name:"Buat tabel rubrik"});
 await submit.tap();
 assert.match(await work.getByRole("status").innerText(),/74,5%/);
 assert.equal(await work.getByRole("link",{name:"Unduh rubrik CSV"}).isVisible(),false);
 await row.nth(1).getByLabel("Bobot (%)").fill("50,5");
 await submit.tap();
 assert.match(await work.getByRole("status").innerText(),/2 kriteria · total bobot 100%/);
 assert.equal(await work.getByRole("table",{name:"Pratinjau rubrik"}).locator("tbody tr").count(),2);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 const downloadPromise=page.waitForEvent("download");
 await work.getByRole("link",{name:"Unduh rubrik CSV"}).tap();
 const download=await downloadPromise;
 assert.equal(download.suggestedFilename(),"aryanzz-rubrik.csv");
 const file=readFileSync(await download.path(),"utf8");
 assert.ok(file.startsWith('\uFEFF"Kriteria","Bobot (%)"'));
 assert.ok(file.includes('"Isi, Akurat","49.5","Lebih ""jelas"""'));
 assert.ok(file.includes(`"'=Bukan rumus","50.5"`));
 await row.nth(1).getByRole("button",{name:"Hapus kriteria 2"}).tap();
 assert.equal(await work.getByRole("link",{name:"Unduh rubrik CSV"}).isVisible(),false);
 assert.deepEqual(outbound,[]);
 console.log("PASS Chrome 390px: native Rubrik card, exact weight validation, CSV bytes, no overflow or uploads.");
}finally{await browser.close();}
