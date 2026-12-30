// Offline contract checks. No network, secret, account or copyrighted media.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const src=fs.readFileSync(new URL('../server/index.js',import.meta.url),'utf8');
const base='https://www.tiktok.com/@abc/video/123456789012',photo=base.replace("video","photo");
let video={id:"123456789012",webpage_url:base,formats:[144,576,960,1280,1920].map(height=>({vcodec:"test",height}))};
let btn={id:video.id,allowDownload:true,videoControl:{allowDownload:true},imagePost:{images:[{imageURL:{urlList:['https://a.tiktokcdn.com/a.jpg']}},{imageURL:{urlList:['https://a.tiktokcdn.com/b.jpg']}}]}};
let called=0,ask=0,blocked=false,handler;
const context={
 app:{post:(p,auth,fn)=>handler=fn},requirePlatformToken(){},validateUrl:raw=>raw,
 run:async()=>JSON.stringify(video),URL,AbortSignal,Buffer,fetch:async(u,o)=>{
  assert.equal(o.redirect,'manual');
  if(o.method==='HEAD'){
   assert.equal(u.hostname,'a.tiktokcdn.com');ask++;
   return new Response(null,{headers:{'content-type':'image/jpeg'}})
  }
  assert.equal(u,photo);called++;
  if(blocked)return Response.redirect('https://www.tiktok.com/login');
  const page={__DEFAULT_SCOPE__:{'webapp.photo-detail':{statusCode:0,itemInfo:{itemStruct:btn}}}};
  return new Response('<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">'+JSON.stringify(page)+'</script>',{headers:{'content-type':'text/html'}})
 }};
vm.createContext(context);
vm.runInContext(src.slice(src.indexOf('function qualityHeight'),src.indexOf('\n',src.indexOf('function qualityHeight')))+'\n'+src.slice(src.indexOf('function sourcePolicy'),src.indexOf('async function handleMediaDownload')),context);
async function post(url){
 let status=200,out;
 await handler({body:{url}},{status(s){status=s;return this},json(d){out=JSON.parse(JSON.stringify(d))}});
 return {status,...out};
}
let q=await post(base);
assert.equal(q.downloadAllowed,null);assert.deepEqual(q.formats.map(x=>x.height),[144]);
video.downloadAllowed=true;q=await post(base);assert.deepEqual(q.formats.map(x=>x.height),[144,576,960,1280,1920]);
video.formats[1].has_drm=true;assert.equal((await post(base)).formats.some(x=>x.height===576),false);
video.downloadAllowed=false;assert.equal((await post(base)).status,403);
video.downloadAllowed=true;video.private=true;assert.equal((await post(base)).status,403);video.private=false;
assert.equal((await post(base+'0')).status,422);
q=await post(photo);assert.equal(q.images.length,2);assert.equal(q.formats.length,0);assert.equal(ask,2);
btn.videoControl.allowDownload=false;assert.equal((await post(photo)).status,403);assert.equal(ask,2);
btn.videoControl={};btn.allowDownload=null;assert.equal((await post(photo)).status,422);assert.equal(ask,2);
btn.allowDownload=true;btn.id='0178275678';assert.equal((await post(photo)).status,422);assert.equal(ask,2);
btn.id=video.id;btn.imagePost.images[0].imageURL.urlList=['https://untrusted.example/cover.jpg'];assert.equal((await post(photo)).status,422);assert.equal(ask,2);
blocked=true;assert.equal((await post(photo)).status,422);assert.equal(ask,2);
console.log('PASS: actual info callback on controlled source fixtures: allowed portrait variants and gallery, absent permissions, denial, identity, DRM, redirect, non-CDN.');
