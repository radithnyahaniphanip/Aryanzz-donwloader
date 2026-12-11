import assert from "node:assert/strict";
import {copyFileSync,mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createRequire} from "node:module";
import {chromium} from "playwright";
const assets=new URL("../public/",import.meta.url);
const origin="http://127.0.0.1:8272";
// The shipped browser UMD bundle lives within a type:module package.
const tmp=mkdtempSync(join(tmpdir(),"ary-cover-"));
const libPath=join(tmp,"pdf-lib.cjs");
let lib;
try {
 copyFileSync(new URL("vendor/ary-native-pdf/pdf-lib-1.17.1.min.js",assets),libPath);
 lib=createRequire(import.meta.url)(libPath);
}finally{rmSync(tmp,{recursive:true,force:true});}
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:"chrome"}),args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});
 const foreign=[];
 await page.route("**/*",route=>{
  const u=new URL(route.request().url());
  if(u.origin!==origin){foreign.push(u.href);return route.abort();}
  const body=u.pathname==="/"
   ?"<meta name=viewport content='width=device-width, initial-scale=1'><section id=allTools><h2 class=v674-tools-head>Alat</h2><div id=toolGrid></div></section><script src='/ary-native-pdf-tools.js'></script><script src='/workspace-tools.js'></script>"
   :readFileSync(new URL(u.pathname.slice(1),assets));
  return route.fulfill({body,contentType:u.pathname==="/"?"text/html; charset=utf-8":"application/javascript; charset=utf-8"});
 });
 await page.goto(origin);
 const menu=page.locator("#aryToolCatalog");
 await menu.getByRole("searchbox",{name:"Cari di katalog alat"}).fill("Sampul makalah");
 const card=menu.locator('[data-catalog-slug="cover-makalah"]');
 await card.getByRole("button",{name:"Buat sampul makalah di Aryanzz"}).tap();
 assert.equal(await card.locator(".ary-cover-detail").count(),1);
 const work=menu.locator("#aryDirectoryWork");
 for(const [label,value] of [["Judul makalah","Pelestarian Hutan Mangrove"],["Mata pelajaran","IPA"],["Nama penyusun","Siswa Uji"],["Kelas","VII A"],["Nama sekolah","Sekolah Uji"],["Tahun ajaran","2026/2027"]])
   await work.getByLabel(label,{exact:true}).fill(value);
 const input=work.getByLabel("Logo sekolah (opsional)");
 const run=work.getByRole("button",{name:"Buat sampul A4"});
 const save=work.getByRole("link",{name:"Unduh sampul PDF"});
 await input.setInputFiles({name:"salah.png",mimeType:"image/png",buffer:Buffer.from("bukan gambar")});
 await run.tap();
 await work.getByText("Logo harus berisi gambar JPG atau PNG yang valid.").waitFor();
 assert.equal(await save.isVisible(),false);
 const data=await page.evaluate(()=>{const c=document.createElement("canvas");c.width=48;c.height=24;const ctx=c.getContext("2d");ctx.fillStyle="green";ctx.fillRect(0,0,48,24);return c.toDataURL("image/png").split(",")[1];});
 await input.setInputFiles({name:"uji.png",mimeType:"image/png",buffer:Buffer.from(data,"base64")});
 await run.tap();
 const waiting=page.waitForEvent("download");
 await save.tap();
 const result=await waiting;
 assert.equal(result.suggestedFilename(),"aryanzz-sampul-makalah.pdf");
 const pdf=await lib.PDFDocument.load(readFileSync(await result.path()));
 assert.equal(pdf.getPageCount(),1);
 assert.equal(pdf.getTitle(),"Pelestarian Hutan Mangrove");
 const generated=pdf.getPage(0);
 assert.deepEqual([generated.getWidth(),generated.getHeight()],lib.PageSizes.A4);
 assert.ok(generated.node.Resources().has(lib.PDFName.of("XObject")),"PDF embeds the chosen logo");
 await work.getByLabel("Nama penyusun",{exact:true}).fill("Nama baru");
 assert.equal(await save.isVisible(),false);
 assert.deepEqual(foreign,[]);
 console.log("PASS Chrome 390px: Menu Alat -> Sampul Makalah -> actual one-page A4 PDF, local logo and invalid logo rejection.");
}finally{await browser.close();}
