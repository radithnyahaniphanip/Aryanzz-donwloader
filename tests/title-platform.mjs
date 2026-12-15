import assert from 'node:assert/strict';
import {getTitlePlatforms,findTitles} from '../public/next-discovery.js';
let fixture={},requests=[];
const statuses=[
 {id:'youtube',name:'YouTube',domains:['youtube.com','youtu.be'],searchModes:['video','audio'],titleSearch:true},
 {id:'tiktok',name:'TikTok',domains:['tiktok.com'],searchModes:['video','image'],titleSearch:true},
 {id:'tiktoklite',aliasOf:'tiktok',name:'TikTok Lite',domains:['tiktok.com'],searchModes:['video'],titleSearch:true},
 {id:'instagram',name:'Instagram',domains:['instagram.com'],searchModes:['image'],titleSearch:true},
 {id:'example',name:'No title support',domains:['example.net'],searchModes:['video'],titleSearch:false}
];
const original=globalThis.fetch;
globalThis.fetch=async(url,options)=>{
 const path=url.split('?')[0];
 requests.push({path,payload:options.body?JSON.parse(options.body):null});
 assert.equal(options.credentials,'same-origin');
 assert.equal(options.redirect,'error');
 options.signal.throwIfAborted();
 let data=path==='/api/platform/status'?{body:{ok:true,platforms:statuses}}:fixture[path];
 data??={body:{ok:false},status:503};
 return Response.json(data.body,{status:data.status??200});
};
const item=(title,url,platform)=>({title,url,platform});
const yt=item('YT','https://www.youtube.com/watch?v=ABCDEFGHIJK','tiktok');
const tt=item('TikTok','https://www.tiktok.com/@demo/video/123456789','youtube');
try{
 const platforms=await getTitlePlatforms();
 assert.deepEqual(platforms.map(p=>p.id),['youtube','tiktok','instagram']);
 assert.deepEqual(platforms[1],{id:'tiktok',name:'TikTok',modes:['video','image']});
 requests=[];
 fixture['/api/search']={body:{results:[yt,tt]}};
 assert.deepEqual((await findTitles('judul uji','video',null,'youtube')).map(x=>x.platform),['youtube']);
 assert.deepEqual(requests,[{path:'/api/search',payload:{query:'judul uji'}}]);
 requests=[];
 fixture['/api/social/search']={body:{results:[yt,tt,item('Fake','https://tiktok.com.bad.com/@demo/video/58189','tiktok')]}};
 assert.deepEqual((await findTitles('judul uji','video',null,'tiktok')).map(x=>x.platform),['tiktok']);
 assert.deepEqual(requests,[{path:'/api/social/search',payload:{query:'judul uji',platform:'tiktok',mediaType:'video'}}]);
 await assert.rejects(findTitles('judul uji','audio',null,'tiktok'),/belum didukung/);
 fixture['/api/image/search']={body:{results:[{title:'TikTok photo',sourceUrl:'https://www.tiktok.com/@demo/photo/581891231'},{title:'IG photo',sourceUrl:'https://www.instagram.com/p/abc'}]}};
 assert.deepEqual((await findTitles('judul uji','image',null,'instagram')).map(x=>x.platform),['instagram']);
 fixture['/api/open-video/search']={body:{results:[]}};
 fixture['/api/social/search']={body:{},status:429};
 const partial=await findTitles('judul uji','video');
 assert.deepEqual(partial.map(x=>x.platform),['youtube']);
 assert.match(partial.warnings[0],/Hasil sebagian.*dibatasi/);
 await assert.rejects(findTitles('judul uji','video',null,'tiktok'),/dibatasi/);
 fixture['/api/social/search']={body:{results:[]}};
 const empty=await findTitles('judul uji','video',null,'tiktok');
 assert.equal(empty.length,0);
 assert.deepEqual(empty.warnings,[]);
 const cancel=new AbortController();cancel.abort();
 await assert.rejects(findTitles('judul uji','video',cancel.signal,'youtube'),{name:'AbortError'});
 console.log('PASS catalogue modes, cached status, chosen provider, host filtering, image type, partial, outage, empty and cancellation');
}finally{globalThis.fetch=original;}
