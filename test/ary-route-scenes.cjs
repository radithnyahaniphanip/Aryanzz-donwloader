const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname,'../public/ary-route-scenes.js'),'utf8');
const layers = [];
function mock() {
  const log=[];
  return new Proxy({log,globalAlpha:1},{get(c,k){
    if(k in c)return c[k];
    return (...args)=>{log.push([k,...args]);if(k==='createLinearGradient')return {addColorStop:(...a)=>log.push(['stop',...a])};};
  }});
}
const box={document:{createElement(){const c=mock();const canvas={log:c.log,getContext(){return c;}};layers.push(canvas);return canvas;}}};
const draw=vm.runInNewContext(source+'\ndrawJourneyVignette',box);
const ctx=mock();
const arg={city:['Jakarta',0,0],width:540,height:960,route:'Jakarta–Tokyo',style:'Senja',phase:'departure'};
draw(ctx,arg);
assert.equal(layers.length,1);
assert.equal(layers[0].width,400);
assert.ok(layers[0].log.some(r=>r[0]==='fillRect'&&r[3]>6&&r[4]===1));
assert.ok(ctx.log.some(r=>r[0]==='clip'));
assert.equal(ctx.log.filter(r=>r[0]==='arc').length,5);
const firstFrame=ctx.log.filter(r=>r[0]==='arc');
ctx.log.length=0;
draw(ctx,{...arg,t:1});
assert.equal(layers.length,1,'one static layer reused per journey and phase');
assert.notDeepEqual(ctx.log.filter(r=>r[0]==='arc'),firstFrame,'people change position with time');
draw(ctx,{...arg,city:'Tokyo',phase:'arrival'});
assert.equal(layers.length,2);
assert.notDeepEqual(layers[0].log,layers[1].log,'different endpoint designs');
draw(ctx,{...arg,alpha:0});
assert.equal(layers.length,2);
console.log('route scenery: cached static detail, per-city geometry, moving people, opacity guard');