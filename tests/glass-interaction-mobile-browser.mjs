/* Real shell interaction regression: native mobile tap highlight, focus,
   selection, route and refresh. No external auth login or account creation. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync,existsSync,statSync } from 'node:fs';
import { resolve,extname } from 'node:path';
const pub=resolve('public');
const types={'.html':'text/html','.css':'text/css','.js':'application/javascript','.json':'application/json','.svg':'image/svg+xml'};
const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path.startsWith('/api/')) {
    const out=path.endsWith('/auth/config')?{ok:true,loginReady:true,registrationReady:true,socialProviders:{discord:true}}:{ok:true,authenticated:false,user:null};
    res.writeHead(200,{'content-type':'application/json'});return res.end(JSON.stringify(out));
  }
  const file=resolve(pub,path==='/'||path.startsWith('/tools')?'index.html':'.'+path);
  if(!file.startsWith(pub+'/')||!existsSync(file)||!statSync(file).isFile()){res.writeHead(404);return res.end();}
  res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream','cache-control':'no-store'});res.end(readFileSync(file));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT||'playwright');
let browser;
try {
 browser=await chromium.launch({executablePath:process.env.ARYANZZ_TAP_CHROME||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const width of [320,393]){
 const context=await browser.newContext({viewport:{width,height:852},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 const page=await context.newPage();
 await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.ARYANZZAccount?.open);
 const styles=async selector=>page.locator(selector).evaluate(el=>{const s=getComputedStyle(el);return {bg:s.backgroundColor,img:s.backgroundImage,border:s.borderColor,color:s.color,tap:s.webkitTapHighlightColor,outline:s.outlineColor,selection:getComputedStyle(el,'::selection').backgroundColor,fill:s.webkitTextFillColor};});
 assert.equal((await styles('#homeBrandHeader .v674-brand')).tap,'rgba(233, 190, 160, 0.24)');
 await page.evaluate(()=>window.ARYANZZAccount.open('login'));
 const login='#aryAuthTabs [data-auth-mode="login"]',reg='#aryAuthTabs [data-auth-mode="register"]';
 await page.locator(login).waitFor({state:'visible'});
 assert.match(await page.locator('#aryAuthTabs').evaluate(el=>getComputedStyle(el,'::before').backgroundImage),/rgb\(255, 218, 185\)/);
 assert.equal((await styles(login)).tap,'rgba(233, 190, 160, 0.24)');
 await page.locator(reg).tap();
 await page.waitForTimeout(250);
 assert.equal(await page.locator(reg).getAttribute('aria-selected'),'true');
 assert.match(await page.locator('#aryAuthTabs').evaluate(el=>getComputedStyle(el,'::before').backgroundImage),/rgb\(255, 218, 185\)/);
 await page.locator(login).tap();
 await page.locator('#aryLoginPassword').tap();
 await page.waitForTimeout(250);
 const input=await styles('#aryLoginPassword');
 assert.equal(input.border,'rgb(255, 215, 184)');
 assert.equal(input.selection,'rgb(233, 190, 160)');
 assert.equal(input.tap,'rgba(233, 190, 160, 0.24)');
 const discord=page.locator('#aryLoginForm [data-social-provider=discord]');
 await discord.waitFor({state:'visible'});
 assert.equal((await styles('#aryLoginForm [data-social-provider=discord]')).tap,'rgba(233, 190, 160, 0.24)');
 // Force real browser CSS pressed state without issuing a social-auth request.
 const cdp=await context.newCDPSession(page);
 await cdp.send('DOM.enable');await cdp.send('CSS.enable');
 const {root}=await cdp.send('DOM.getDocument');
 const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:'#aryLoginForm [data-social-provider=discord]'});
 await cdp.send('CSS.forcePseudoState',{nodeId,forcedPseudoClasses:['active']});
 await page.waitForTimeout(250);
 assert.equal((await styles('#aryLoginForm [data-social-provider=discord]')).bg,'rgb(89, 73, 81)');
 await cdp.send('CSS.forcePseudoState',{nodeId,forcedPseudoClasses:[]});
 await page.evaluate(()=>window.ARYANZZAccount.close());
 await page.reload({waitUntil:'domcontentloaded'});
 assert.equal(await page.locator('html').getAttribute('data-ary-ui'),'glass');
 assert.equal((await styles('#homeBrandHeader .v674-brand')).tap,'rgba(233, 190, 160, 0.24)');
 await context.close();
 console.log('PASS mobile '+width+'px: Home brand, Login/Daftar selected/tapped, password focus/selection, reload stay warm Glass.');
 }
}finally{await browser?.close();server.closeAllConnections();server.close();}
