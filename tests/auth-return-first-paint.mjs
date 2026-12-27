import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {runInNewContext} from 'node:vm';
import path from 'node:path';
const root=fileURLToPath(new URL('../public/',import.meta.url));
const html=await readFile(path.join(root,'index.html'),'utf8');
const sw=await readFile(path.join(root,'sw.js'),'utf8');
let listener,reads=0,network=0;
const begin=sw.indexOf('self.addEventListener("fetch",e=>{');
const end=sw.indexOf('// Cache-first ONLY',begin);
const fixture=sw.slice(begin,end)+'});';
runInNewContext(fixture,{
 self:{addEventListener:(type,fn)=>listener=fn},location:{origin:'https://test.invalid'},URL,Response,AbortController,
 Request:class{},
 AGE_GATE_REQUIRED:false,
 fetch:async()=>{network++;throw Error('slow network')},
 setTimeout,clearTimeout,
 getReleaseProof:async()=>{reads++;return {cache:{match:async()=>new Response('old shell')}}}
});
for(const route of ['/tools/my-profile','/tools/membership-aryanzz','/?social=expired','/?code=fixture','/?error=access_denied','/?error_description=fixture']){
 let result;listener({request:{url:'https://test.invalid'+route,method:'GET',mode:'navigate'},respondWith:p=>result=p});
 assert.equal((await result).status,504,route);
}
assert.equal(reads,0);assert.equal(network,6);
let offline;listener({request:{url:'https://test.invalid/',method:'GET',mode:'navigate'},respondWith:p=>offline=p});
assert.equal(await(await offline).text(),'old shell');assert.equal(reads,1);
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp'};
const server=createServer(async(req,res)=>{try{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname.startsWith('/api/')){const data=pathname==='/api/auth/config'?{ok:true,ready:true,loginReady:true,registrationReady:true}:{ok:true,items:[],results:[],data:[]};res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(data));return;}
 const name=pathname==='/'||pathname.startsWith('/tools/')?'index.html':pathname.slice(1),file=path.resolve(root,name);if(!file.startsWith(root))throw Error();
 const data=await readFile(file);res.setHeader('content-type',mime[path.extname(file)]||'application/octet-stream');res.end(name==='index.html'?data.toString().replaceAll('__ARYANZZ_VERSION__','2.0.8824'):data);
}catch{res.statusCode=404;res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try{for(const width of [320,393,430]){
 const ctx=await b.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 // Simulate a failed newest visual stylesheet, not an account or network bypass.
 await ctx.route('**/*',r=>!r.request().url().startsWith(origin)||/\/(ary-neutral-surfaces|auth-gate)\.css(?:\?|$)/.test(r.request().url())?r.abort():r.continue());
 const p=await ctx.newPage();await p.goto(origin+'/tools/my-profile?social=expired');await p.locator('#profile').waitFor({state:'visible'});
 const colors=await p.evaluate(()=>({body:getComputedStyle(document.body).backgroundColor,nav:getComputedStyle(document.querySelector('nav.nav [data-nav].active')).backgroundColor,profile:getComputedStyle(document.querySelector('#profile')).backgroundColor,home:document.querySelector('#home').getBoundingClientRect().height,critical:!!document.querySelector('#aryGlassCriticalShell')}));
 assert.equal(colors.body,'rgb(56, 52, 59)');assert.match(colors.nav,/^rgba?\(233, 190, 160(?:, [\d.]+)?\)$/);assert.equal(colors.home,0);assert.equal(colors.critical,true);
 await p.waitForFunction(()=>window.ARYANZZAccount);
 await p.evaluate(()=>window.ARYANZZAccount.open('login'));
 await p.locator('#aryLoginForm').waitFor({state:'visible'});
 for(const mode of ['login','register']){
  if(mode==='register')await p.locator('#aryAuthTabs [data-auth-mode="register"]').click();
  const form=p.locator(mode==='login'?'#aryLoginForm':'#aryRegisterForm');
  await form.waitFor({state:'visible'});
  const authColors=await form.evaluate(el=>({main:getComputedStyle(el.closest('.ary-auth-main')).backgroundColor,tab:getComputedStyle(document.querySelector('#aryAuthTabs button.active')).backgroundColor,input:getComputedStyle(el.querySelector('input:not([type=hidden])')).backgroundColor,submit:getComputedStyle(el.querySelector('.ary-auth-submit')).backgroundColor}));
  assert.equal(authColors.main,'rgb(69, 64, 72)');assert.equal(authColors.tab,'rgb(233, 190, 160)');assert.equal(authColors.input,'rgb(56, 52, 59)');assert.equal(authColors.submit,'rgb(233, 190, 160)');
 }
 console.log('PASS',width,'warm OAuth return, login and signup with visual CSS unavailable',colors);
 await ctx.close();
}}finally{await b.close();await new Promise(r=>server.close(r))}
