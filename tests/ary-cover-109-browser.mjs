import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {chromium} from 'playwright';
const root=new URL('../public/',import.meta.url),src=readFileSync(new URL('workspace-tools.js',root),'utf8');
const css=readFileSync(new URL('workspace-tools.css',root),'utf8'), motion=readFileSync(new URL('ary-tool-cover-motion.js',root),'utf8');
const catalog=vm.runInNewContext(src.slice(src.indexOf('const sections=['),src.indexOf('/* Open the existing menu button'))+'; ({sections,extraTools})');
const rows=catalog.sections.flatMap(([group,entries])=>entries.map(([slug,title])=>({group,slug,title}))).concat(catalog.extraTools.map(([slug,title])=>({group:'Serbaguna',slug,title})));
assert.equal(rows.length,109);assert.equal(new Set(rows.map(x=>x.slug)).size,109);
const b=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'}),args:['--no-sandbox']});
try{
 for(const width of [360,390,430]){
  const p=await b.newPage({viewport:{width,height:880},isMobile:true,hasTouch:true});
  const pageErrors=[];p.on('pageerror',e=>pageErrors.push(e.message));
  await p.setContent('<html data-arya-effects="full"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body data-motion="on"><section id="toolsArea"><div id="allTools" class="active" data-arya-directory="catalog"><div id="toolGrid"></div><div id="aryToolCatalog"><ul class="ary-catalog-list"></ul></div></div></section></body></html>');
  await p.evaluate(rows=>{const list=document.querySelector('.ary-catalog-list'), ready=new Set(['kompres-gambar','gabung-pdf','rute-perjalanan']);window.opens=0;
   for(const {group,slug,title} of rows){
    const card=document.createElement('li');card.className='ary-catalog-card';card.dataset.catalogSlug=slug;card.dataset.catalogGroup=group;card.dataset.catalogReady=String(ready.has(slug));
    const label=document.createElement('strong');label.textContent=title;card.append(label); list.append(card);
    if(ready.has(slug)){const button=document.createElement('button');button.textContent='Buka';card.append(button);
     button.addEventListener('click',()=>{if(card.dispatchEvent(new CustomEvent('ary:tool-cover-activate',{bubbles:true,cancelable:true,detail:{activate:()=>window.opens++}})))window.opens++;});}
   }
  },rows);
  await p.addStyleTag({content:css});await p.addScriptTag({content:src.slice(src.indexOf('/* Original vector covers'))});await p.addScriptTag({content:motion});
  const stats=await p.evaluate(()=>{const all=[...document.querySelectorAll('.ary-catalog-card .ary-tool-cover')],colors=new Set(['fill','stroke','stroke-width','opacity','class']);
   const fingerprints=all.map(x=>[...x.querySelectorAll('g > *')].map(y=>[y.tagName,...[...y.attributes].filter(a=>!colors.has(a.name)).map(a=>a.name+':'+a.value)].join('|')).join(';'));
   return {count:all.length, bespoke:all.filter(x=>x.dataset.coverScene).length, geometries:new Set(fingerprints).size, textures:new Set(all.map(x=>x.dataset.coverMaterial)).size,
    actualTextures:new Set(all.map(x=>getComputedStyle(x.firstElementChild).backgroundImage)).size,
    models:all.filter(x=>x.dataset.coverModel==="layered"&&x.querySelector('[data-cover-layer="stage"]')&&x.querySelector('[data-cover-layer="props"]')&&x.querySelector('[data-cover-layer="depth"]')&&x.querySelector('pattern')).length,
    stageVariants:new Set(all.map(x=>x.querySelector('[data-cover-layer="stage"]>path')?.getAttribute('d'))).size,
    modelIds:new Set(all.flatMap(x=>[...x.querySelectorAll('defs [id]')].map(a=>a.id))).size,
    objectGrain:all.filter(x=>[...x.querySelectorAll('g.ary-cover-subject [fill],g.ary-cover-detail [fill]')].some(s=>s.getAttribute('fill').includes('-texture'))).length,
    text:document.querySelectorAll('.ary-tool-cover svg text').length,
    external:document.querySelectorAll('.ary-tool-cover image, .ary-tool-cover foreignObject, .ary-tool-cover a').length,
    scrollWidth:document.documentElement.scrollWidth,hidden:all.filter(x=>!x.getBoundingClientRect().width).length};
  });
  const {objectGrain,...baseStats}=stats;
  assert.deepEqual(baseStats,{count:109,bespoke:109,geometries:109,textures:5,actualTextures:5,models:109,stageVariants:5,modelIds:436,text:0,external:0,scrollWidth:width,hidden:0});
  assert.ok(objectGrain>=95, 'Material should sit on the modeled objects, not only the floor: '+objectGrain);
  const ready=p.locator('[data-catalog-slug="kompres-gambar"]'),notReady=p.locator('[data-catalog-slug="mockup"]');
  await notReady.scrollIntoViewIfNeeded();assert.equal(await notReady.locator('button, a').count(),0);assert.equal(await notReady.locator('.ary-tool-cover').getAttribute('data-cover-motion'),null);
  await ready.locator('button').tap();assert.equal(await ready.locator('.ary-tool-cover').getAttribute('data-cover-motion'),'once');
  await p.waitForFunction(()=>window.opens===1);
  await p.emulateMedia({reducedMotion:'reduce'});await p.waitForFunction(()=>!document.querySelector('[data-catalog-slug=kompres-gambar] .ary-tool-cover').hasAttribute('data-cover-motion'));
  await ready.locator('button').tap();assert.equal(await ready.locator('.ary-tool-cover').getAttribute('data-cover-motion'),null);assert.equal(await p.evaluate(()=>window.opens),2);
  assert.deepEqual(pageErrors,[]);
  if(process.env.COVER_QA_IMAGE&&width===390){
   const keys=['hapus-background','foto-produk','pdf-ke-jpg','perbaiki-pdf','voiceover','mockup','dieline','rute-perjalanan'];
   await p.evaluate(keys=>document.querySelectorAll('.ary-catalog-card').forEach(x=>{if(!keys.includes(x.dataset.catalogSlug))x.remove();}),keys);
   await p.locator('#aryToolCatalog').screenshot({path:process.env.COVER_QA_IMAGE});
  }
  console.log(width+' px: 109 layered miniatures, five material finishes, no external links, touch and reduced motion passed.');
  await p.close();
 }
}finally{await b.close();}
