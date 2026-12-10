import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
const read=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
const markup=await read("public/index.html");
const origin="https://aryanzz.test";
const browser=await chromium.launch();
try{
 for(const guest of [true,false]){
  const page=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,acceptDownloads:true});
  const errors=[],requests=[];page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",async route=>{
   const request=route.request();
   requests.push([request.method(),request.url()]);
   if(request.method()==="GET"&&request.url()===origin+"/")
    return route.fulfill({status:200,contentType:"text/html",body:'<meta name="viewport" content="width=device-width,initial-scale=1"><body></body>'});
   return route.abort();
  });
  await page.goto(origin);
  await page.evaluate(({html,guest})=>{
   const source=new DOMParser().parseFromString(html,"text/html"),root=source.getElementById("aiStudio");
   root.hidden=false;root.classList.add("active");
   document.body.append(root);
   const editor=source.getElementById("aryAiFileWorkspace");
   if(!document.getElementById("aryAiFileWorkspace"))document.body.append(editor);
   if(!guest)window.aryanzzAuthUser={id:"ARY-TEST123",role:"member"};
   window.recordedBlobTypes=[];
   const createURL=URL.createObjectURL.bind(URL);
   URL.createObjectURL=blob=>{window.recordedBlobTypes.push(blob.type);return createURL(blob);};
  },{html:markup,guest});
  for(const path of ["public/ai-studio.css","public/ai-registration-gate.css","public/ai-composer-plus.css","public/ai-file-workspace.css"])
   await page.addStyleTag({content:await read(path)});
  for(const path of ["public/ai-registration-gate.js","public/ai-composer-plus.js","public/ai-file-workspace.js"])
   await page.addScriptTag({content:await read(path)});
  if(guest){
   assert.equal(await page.locator("#aryAiSend").isDisabled(),true);
   await page.locator(".ary-ai-access-gate").getByRole("button",{name:"Buat file lokal",exact:true}).tap();
  }else{
   await page.evaluate(()=>window.ARYANZZFileWorkspace.fromUpload({name:"draft.txt",content:"Jangan timpa lampiran ini.",mimeType:"text/plain"}));
   await page.locator("#aryAiComposerPlus").tap();
   await page.locator("#aryAiComposerPlusMenu").getByRole("button",{name:/Buat file lokal/}).tap();
  }
  const dialog=page.getByRole("dialog",{name:"Buat file lokal"});
  await dialog.waitFor();
  const getFile=async name=>{
   const [download]=await Promise.all([page.waitForEvent("download"),dialog.getByRole("button",{name:"Unduh "+name.toUpperCase(),exact:true}).tap()]);
   assert.equal(await download.failure(),null);
   return {name:download.suggestedFilename(),bytes:await readFile(await download.path())};
  };
  await dialog.getByLabel("Nama file (tanpa ekstensi)").fill("catatan-uji");
  await dialog.getByLabel("Isi file").fill("Catatan dari HP\nKopi & teh 🍵");
  assert.deepEqual(await page.evaluate(()=>recordedBlobTypes),[],"Opening/editing a draft must not download anything");
  const txt=await getFile("txt");
  assert.equal(txt.name,"catatan-uji.txt");
  assert.equal(txt.bytes.toString("utf8"),"Catatan dari HP\nKopi & teh 🍵");
  await dialog.getByRole("button",{name:"CSV",exact:true}).tap();
  await dialog.getByLabel("Nama file (tanpa ekstensi)").fill("daftar-uji");
  await dialog.getByLabel("Isi file").fill('Barang;Jumlah;Catatan\nCokelat;2;  =1+1\nTeh "hijau";1;biasa');
  const csv=await getFile("csv");
  assert.equal(csv.name,"daftar-uji.csv");
  assert.equal(csv.bytes.toString("utf8"),'\uFEFF"Barang","Jumlah","Catatan"\r\n"Cokelat","2","\'  =1+1"\r\n"Teh ""hijau""","1","biasa"\r\n');
  assert.deepEqual(await page.evaluate(()=>recordedBlobTypes),["text/plain;charset=utf-8","text/csv;charset=utf-8"]);
  await dialog.getByRole("button",{name:"TXT",exact:true}).tap();
  assert.equal(await dialog.getByLabel("Isi file").inputValue(),"Catatan dari HP\nKopi & teh 🍵","Format selection preserves the draft.");
  await dialog.getByRole("button",{name:"Tutup",exact:true}).tap();
  assert.equal(await dialog.isVisible(),false);
  if(guest){assert.equal(await page.locator("#aryAiSend").isDisabled(),true);assert.equal(await page.evaluate(()=>window.ARYANZZFileWorkspace.current()),null);}
  else assert.equal(await page.evaluate(()=>window.ARYANZZFileWorkspace.current().content),"Jangan timpa lampiran ini.");
  assert.deepEqual(requests,[["GET",origin+"/"]],"Local files must never call an API, login or other external resource.");
  assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log("PASS mobile guest and signed-in Shiro file editor: actual local TXT/CSV downloads, exact bytes/MIME, no network, gated AI untouched.");
}finally{await browser.close();}
