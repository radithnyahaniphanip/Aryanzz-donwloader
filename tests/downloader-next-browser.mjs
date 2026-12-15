import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {resolve,extname} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT||"playwright");
const clip=h=>execFileSync("ffmpeg",["-v","error","-f","lavfi","-i","color=s=640x"+h+":r=3","-t","1","-c:v","libx264","-movflags","frag_keyframe+empty_moov","-f","mp4","pipe:1"]);
const correct=clip(360),wrong=clip(180),sha=x=>createHash("sha256").update(x).digest("hex");
const origin="https://next-fixture.example",clipUrl="https://owned-fixture.example/sample.mp4";
const params={ext:"mp4",mimeType:"video/mp4",height:360,downloadUrl:origin+"/api/social-file?clip=1",mode:"video"};
const files=new Set(["downloader-next.html","next-core.js","next-discovery.js","next-app.js","next-playlist.js","next.css"]);
const browser=await chromium.launch({headless:true,executablePath:process.env.ARYANZZ_CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,acceptDownloads:true});
 const page=await ctx.newPage();page.setDefaultTimeout(12000);
 let scenario="direct",downloads=[],captures=[];
 page.on("download",d=>downloads.push(d));
 await page.route("**/*",async r=>{
  const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();
  const name=u.pathname.slice(1);
  if(files.has(name)&&existsSync(resolve("public",name)))return r.fulfill({contentType:{".js":"application/javascript",".html":"text/html",".css":"text/css"}[extname(name)],body:readFileSync(resolve("public",name))});
  const data=scenario==="wrong"?wrong:correct;
  if(u.pathname==="/api/direct-file"){
   const range=r.request().headers().range;
   if(range)return r.fulfill({status:206,contentType:"video/mp4",headers:{"content-range":"bytes 0-31/"+correct.length},body:correct.subarray(0,32)});
   return r.fulfill({status:200,contentType:"video/mp4",body:scenario==="truncated"?correct.subarray(0,-25):correct});
  }
  if(u.pathname==="/api/platform/info"){
   captures.push(r.request().postDataJSON().url);return r.fulfill({json:{ok:true,title:"Fixture publik",formats:[params]}});
  }
  if(u.pathname==="/api/social-file"){
   if(u.searchParams.get("probe")==="1")return r.fulfill({json:{ok:true,valid:true,signature:"valid",mimeType:"video/mp4",totalBytes:data.length}});
   return r.fulfill({contentType:"video/mp4",body:data});
  }
  if(u.pathname==="/api/open-video/search"){
    return r.fulfill({json:{ok:true,results:[{title:"Sintel Fixture",license:"CC BY 3.0",sourceUrl:"https://download.blender.org/fixture",mediaMode:"video",originalOnly:true,downloadAuthorized:true,formats:[{...params,bytes:correct.length,sha256:sha(correct),downloadUrl:"/api/open-video/file?id=sintel&height=360"}]}]}});
  }
  if(u.pathname==="/api/open-video/file")return r.fulfill({contentType:"video/mp4",body:correct});
  if(u.pathname==="/api/playlist/resolve")return r.fulfill({json:{ok:true,platform:"youtube",items:[{title:"Playlist Fixture",url:"https://www.youtube.com/watch?v=abcdefghijk"}]}});
  return r.fulfill({json:{ok:true,results:[],platforms:[]}});
 });
 const go=async input=>{await page.locator("#query").fill(input);await page.locator("#submit").click();};
 const save=async()=>{const wait=page.waitForEvent("download");await page.getByRole("button",{name:"Simpan",exact:true}).click();const file=await wait;assert.equal(sha(readFileSync(await file.path())),sha(correct));};
 await page.goto(origin+"/downloader-next.html");
 await go(clipUrl);await save();assert.match(await page.locator("#notice").textContent(),/Chrome/);
 scenario="truncated";await go(clipUrl);await page.getByRole("button",{name:"Simpan",exact:true}).click();await page.getByText(/Ukuran berubah|File terpotong/).waitFor();assert.equal(downloads.length,1);
 scenario="wrong";await go("https://www.youtube.com/watch?v=abcdefghijk");await page.getByRole("button",{name:"Simpan",exact:true}).click();await page.getByText("Resolusi file tidak sesuai pilihan.").waitFor();assert.equal(downloads.length,1);
 scenario="title";await page.getByRole("button",{name:"Cari judul",exact:true}).click();await go("Sintel official trailer");await page.getByRole("button",{name:"Periksa",exact:true}).click();await save();
 scenario="playlist";await page.getByRole("button",{name:"Playlist",exact:true}).click();await go("https://www.youtube.com/playlist?list=PLfixture123456");await page.getByRole("button",{name:"Periksa",exact:true}).click();await save();
 assert.equal(downloads.length,3);assert.equal(captures.at(-1),"https://www.youtube.com/watch?v=abcdefghijk");
 console.log("PASS: direct file, title manifest, playlist item, downloaded byte hashes, wrong-resolution rejection, and truncation rejection.");
}finally{await browser.close();}
