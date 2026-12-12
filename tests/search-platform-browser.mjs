import assert from "node:assert/strict";
import {createServer} from "node:http";
import {existsSync,readFileSync} from "node:fs";
import {basename,extname,resolve} from "node:path";
const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT||"playwright");
const live=process.env.NEXT_TEST_LIVE==="1";
const statuses=[
 {id:"youtube",name:"YouTube",domains:["www.youtube.com","youtube.com","youtu.be"],searchModes:["video","audio"],titleSearch:true},
 {id:"tiktok",name:"TikTok",domains:["tiktok.com"],searchModes:["video","image"],titleSearch:true},
 {id:"instagram",name:"Instagram",domains:["instagram.com"],searchModes:["image"],titleSearch:true},
 {id:"vimeo",name:"Vimeo",domains:["vimeo.com"],searchModes:[],titleSearch:false}];
const seen=[];
const types={".js":"application/javascript",".html":"text/html",".css":"text/css"};
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,"http://localhost"),p=url.pathname;let data="",body;
 if(req.method==="POST"){for await(const chunk of req)data+=chunk;body=JSON.parse(data);}
 const json=(x,status=200)=>{res.writeHead(status,{"content-type":"application/json"});res.end(JSON.stringify(x));};
 if(p==="/api/platform/status")return json({ok:true,platforms:statuses});
 if(p==="/api/social/search"){
  seen.push([p,body.platform,body.mediaType]);return json({ok:true,results:[
  {title:"TikTok fixture matching",url:"https://www.tiktok.com/@demo/video/1234567890123456"},
  {title:"Unrelated YouTube",url:"https://www.youtube.com/watch?v=abcdefghijk"}]});
 }
 if(p==="/api/playlist/search"){
  const platform=url.searchParams.get("platform");seen.push([p,platform]);
  if(platform==="spotify")return json({ok:false,error:"Akses API Spotify belum terhubung."},503);
  return json({ok:true,items:[{title:"Official Blender Open Movies Fixture",url:"https://www.youtube.com/playlist?list=PL6B3937A5D230E335"}]});
 }
 if(p==="/api/playlist/resolve")return json({ok:true,platform:"youtube",items:[{title:"Blender Playlist Item",url:"https://www.youtube.com/watch?v=abcdefghijk"}]});
 if(p.startsWith("/api/"))return json({ok:true,results:[]});
 const file=resolve("public",basename(p)||"downloader-next.html"),mime=types[extname(file)];
 if(mime&&existsSync(file)){res.writeHead(200,{"content-type":mime});return res.end(readFileSync(file));}
 res.writeHead(404).end();
});
if(!live)await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin=live?"https://aryanzz-next-preview.aryanz.workers.dev/":"http://127.0.0.1:"+server.address().port+"/";
const b=await chromium.launch({executablePath:process.env.ARYANZZ_CHROMIUM_PATH,headless:true,args:["--no-sandbox","--disable-dev-shm-usage"],...(live?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
try{
 const page=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,ignoreHTTPSErrors:true});
 page.setDefaultTimeout(17000);await page.goto(origin,{waitUntil:"domcontentloaded",timeout:35000});
 const go=async q=>{await page.locator("#query").fill(q);await page.locator("#submit").tap();};
 await page.getByRole("button",{name:"Cari judul",exact:true}).tap();
 await page.locator('#platform option[value="tiktok"]').waitFor({state:"attached"});
 assert.equal(await page.locator('#platform option[value="vimeo"]').count(),0);
 if(!live){
  await page.locator("#platform").selectOption("tiktok");await go("judul fixture");
  await page.getByText("TikTok fixture matching",{exact:true}).waitFor();
  assert.equal(await page.getByText("Unrelated YouTube",{exact:true}).count(),0);
  assert.deepEqual(seen[0],["/api/social/search","tiktok","video"]);
 }
 await page.locator("#kind").selectOption("audio");
 assert.equal(await page.locator('#platform option[value="tiktok"]').count(),0);
 assert.equal(await page.locator('#platform option[value="youtube"]').count(),1);
 await page.getByRole("button",{name:"Playlist",exact:true}).tap();
 await go("Blender Open Movies");
 await page.locator("#matches .search-warning").filter({hasText:"Spotify"}).waitFor();
 const item=page.locator("#matches .entry").filter({hasText:/Blender Open Movies/}).first();
 await item.getByRole("button",{name:"Buka",exact:true}).tap();
 await page.locator("#matches .entry").first().waitFor();
 await page.locator("#platform").selectOption("spotify");await go("lofi");
 await page.locator("#notice").filter({hasText:/Spotify/}).waitFor();
 assert.equal(await page.locator("#matches .entry").count(),0);
 console.log("PASS",live?"live Chromebook/phone-width UI":"fixture","source filtering, cross-provider isolation, YouTube playlist opening and honest Spotify outage.");
}finally{await b.close();if(!live)await new Promise(r=>server.close(r));}
