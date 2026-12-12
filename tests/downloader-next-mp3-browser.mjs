import assert from "node:assert/strict";
import {existsSync,readFileSync,writeFileSync} from "node:fs";
import {resolve,basename,extname} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {verifyExactMp3Output} from "../public/next-exact-mp3.mjs";
const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT||"playwright");
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const fixture=readFileSync(process.env.NEXT_TEST_FLAC);
assert.equal(hash(fixture),"171d95acdb59882b4b8fb39cc1463920a859a78d3772bca532059c9ee02d48a6");
const manifest=JSON.parse(readFileSync(process.env.NEXT_TEST_MANIFEST));
const preview="https://aryanzz-next-preview.aryanz.workers.dev",offline="https://next-mp3-fixture.example";
const live=process.env.NEXT_TEST_LIVE==="1",origin=live?preview:offline;
const browser=await chromium.launch({executablePath:process.env.ARYANZZ_CHROMIUM_PATH,headless:true,args:["--no-sandbox","--disable-dev-shm-usage"],...(live?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
const sourceRoot=process.env.NEXT_TEST_ASSETS||"public";
try{
 const page=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,acceptDownloads:true,ignoreHTTPSErrors:true});
 page.on("pageerror",e=>console.log("PAGE",e.message));
 if(!live)await page.route("**/*",async route=>{
   const u=new URL(route.request().url());
   if(u.origin!==origin)return route.abort();
   if(u.pathname==="/api/open-audio/search")return route.fulfill({json:manifest});
   if(u.pathname==="/api/open-audio/file")return route.fulfill({contentType:"audio/flac",body:fixture});
   if(u.pathname.startsWith("/api/"))return route.fulfill({json:{ok:true,results:[],platforms:[]}});
   const path=resolve(sourceRoot,basename(u.pathname)||"downloader-next.html");
   if(!existsSync(path))return route.fulfill({status:404,body:""});
   const type={".js":"application/javascript",".mjs":"application/javascript",".html":"text/html",".css":"text/css",".txt":"text/plain"}[extname(path)];
   return route.fulfill({contentType:type,body:readFileSync(path)});
 });
 await page.goto(origin+"/",{waitUntil:"domcontentloaded",timeout:45000});
 await page.getByRole("button",{name:"Cari judul",exact:true}).tap();
 await page.locator("#kind").selectOption("audio");
 await page.locator("#query").fill("Sintel trailer audio");
 await page.locator("#submit").tap();
 await page.locator("#matches .entry").filter({hasText:"original"}).getByRole("button",{name:"Periksa",exact:true}).tap({timeout:25000});
 const options=await page.locator("#next-mp3-rate option").evaluateAll(os=>os.map(o=>Number(o.value)));
 assert.deepEqual(options,[128,192,256,320]);
 const rates=process.env.NEXT_TEST_RATES?process.env.NEXT_TEST_RATES.split(",").map(Number):options;
 for(const bitrate of rates){
   await page.locator("#next-mp3-rate").selectOption(String(bitrate));
   const download=page.waitForEvent("download",{timeout:95000}).catch(async e=>{throw Error((await page.locator("#notice").textContent())+" "+e.message);});
   await page.getByRole("button",{name:"Unduh MP3",exact:true}).tap();
   const file=await download;
   const bytes=new Uint8Array(readFileSync(await file.path()));
   assert.match(file.suggestedFilename(),new RegExp(bitrate+" kbps\\.mp3$"));
   const checked=verifyExactMp3Output(bytes,{bitrate,sampleRate:48000,durationSeconds:52});
   const path=resolve(process.env.NEXT_TEST_OUT||"/tmp","next-sintel-"+bitrate+".mp3");
   writeFileSync(path,bytes);
   execFileSync("ffmpeg",["-v","error","-xerror","-i",path,"-f","null","-"]);
   const p=JSON.parse(execFileSync("ffprobe",["-v","error","-show_entries","stream=codec_name,sample_rate,channels,bit_rate:format=duration:format_tags=title,artist,copyright","-of","json",path]));
   assert.equal(Number(p.streams[0].bit_rate),bitrate*1000);
   assert.match(p.format.tags.copyright,/CC BY 3.0/);
   console.log("PASS",live?"live":"browser fixture",bitrate,bytes.length,p.format.duration,checked.frames);
 }
}finally{await browser.close();}
