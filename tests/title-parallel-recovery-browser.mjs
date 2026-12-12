import assert from 'node:assert/strict';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT || 'playwright');
const root=resolve('public'),origin='https://aryanzz-title-fixture.example',q='Independent catalog fixture';
const mime={'.js':'application/javascript','.mjs':'application/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const browser=await chromium.launch({executablePath:process.env.ARYANZZ_CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true});
 page.setDefaultTimeout(14000);
 let primaryStarted=0,fallbackStarted=0,primaryFinished=false;
 await page.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!==origin)return route.abort();
   if(u.pathname==='/api/social/search'){
     primaryStarted++;
     await new Promise(res=>setTimeout(res,9000));
     primaryFinished=true;return route.fulfill({json:{ok:true,results:[]}}).catch(()=>{});
   }
   if(u.pathname==='/api/search'){
     fallbackStarted++;
     return route.fulfill({json:{ok:true,results:[{title:q,platform:'youtube',url:'https://www.youtube.com/watch?v=abcdefghijk',searchOnly:true}]}});
   }
   if(u.pathname.startsWith('/api/'))return route.fulfill({json:{ok:true,results:[]}});
   const file=resolve(root,u.pathname==='/'?'index.html':'.'+u.pathname);
   if(!file.startsWith(root+sep)||!existsSync(file)||!statSync(file).isFile())return route.fulfill({status:404,body:''});
   return route.fulfill({contentType:mime[extname(file)]||'application/octet-stream',body:readFileSync(file)});
 });
 await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
 const auth=page.locator('#aryAuthClose');if(await auth.isVisible())await auth.click();
 await page.locator('#downloadTitleMode').click();
 await page.evaluate(()=>window.aryanzzAutoSelectPlatform('all'));
 await page.locator('#titleSearch').fill(q);
 await page.locator('#titleSearchBtn').click();
 await page.locator('.v674-search-partial-notice').filter({hasText:'Menampilkan 1 hasil tambahan dari YouTube saja'}).waitFor();
 assert.equal(primaryStarted,1);
 assert.equal(fallbackStarted,1);
 assert.equal(primaryFinished,false,'YouTube results must not wait for the slow primary index');
 assert.ok(await page.locator('#titleSearchResults').getByText(q,{exact:true}).count());
 console.log('PASS parallel YouTube fallback with explicit partial results when the primary is stalled.');
}finally{await browser.close();}
