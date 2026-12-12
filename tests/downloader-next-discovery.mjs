import assert from 'node:assert/strict';
import {findTitles} from '../public/next-discovery.js';
let requests=[],fixture={};
const previous=globalThis.fetch;
globalThis.fetch=async(path,options)=>{
  requests.push([path,options]);
  options.signal.throwIfAborted();
  assert.equal(options.credentials,'same-origin');
  assert.equal(options.redirect,'error');
  assert.ok(path.startsWith('/api/'));
  const response=fixture[path.split('?')[0]];
  if(!response)return Response.json({}, {status:503});
  return Response.json(response.body,{status:response.status||200});
};
try{
  fixture={
    '/api/social/search':{body:{results:[
      {title:'Creator clip',url:'https://www.tiktok.com/@artist/video/1234567890',platform:'incorrect'},
      {title:'Bad origin',url:'https://tiktok.com.bad.invalid/video/10'},
      {title:'Bad scheme',url:'javascript:alert(1)'},
      {title:'Duplicate YouTube',url:'https://www.youtube.com/watch?v=dQw4w9WgXcQ#track'}]}},
    '/api/search':{body:{results:[
      {title:'YouTube duplicate',url:'https://www.youtube.com/watch?v=dQw4w9WgXcQ'},
      {title:'YouTube second result',url:'https://youtu.be/C0DPdy98e4c'},
      {title:'Non-YouTube mislabeled',url:'https://vimeo.com/1234'}]}},
    '/api/open-video/search':{body:{results:[
      {title:'Original clip',originalOnly:true,downloadAuthorized:true,sourceUrl:'https://durian.blender.org/download/',mediaMode:'video',formats:[
        {downloadUrl:'/api/open-video/file?id=sintel-official-trailer&height=1080',bytes:14621544,sha256:'a'.repeat(64),mimeType:'video/mp4',height:1080},
        {downloadUrl:'//other.org/api/open-video/file?id=x',bytes:40,sha256:'a'.repeat(64),mimeType:'video/mp4',height:1080}
      ]}
    ]}}
  };
  const results=await findTitles('  Sintel trailer  ','video');
  assert.deepEqual(results.map(({title,platform})=>[title,platform]),[
    ['Original clip','original'],['Creator clip','tiktok'],['Duplicate YouTube','youtube'],['YouTube second result','youtube']
  ]);
  assert.equal(results[0].media.formats.length,1);
  assert.equal(JSON.parse(requests[0][1].body).mediaType,'video');
  fixture={'/api/social/search':{status:429,body:{}},'/api/search':{body:{results:[{title:'Backup',url:'https://youtu.be/C0DPdy98e4c'}]}}};
  assert.equal((await findTitles('test word','video'))[0].title,'Backup');
  await assert.rejects(findTitles('test word','audio'),/dibatasi/);
  fixture={'/api/image/search':{body:{results:[
    {title:'Image from TikTok',sourceUrl:'https://www.tiktok.com/@a/photo/1234567890',images:[]},
    {title:'Invalid image source',sourceUrl:'https://unrecognized-domain.org/a.jpg'}
  ]}}};
  assert.deepEqual((await findTitles('keyword','image')).map(x=>x.title),['Image from TikTok']);
  const ctl=new AbortController();ctl.abort();
  await assert.rejects(findTitles('abort me','video',ctl.signal),{name:'AbortError'});
  await assert.rejects(findTitles('https://tiktok.com/@a/photo/1234567890','video'),/Tempel Tautan/);
  console.log('PASS metadata candidates, curated file validation, 429 fallback, image kind, and cancellation.');
}finally{globalThis.fetch=previous;}
