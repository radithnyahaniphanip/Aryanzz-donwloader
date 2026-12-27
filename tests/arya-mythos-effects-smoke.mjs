import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const html=read("public/index.html"),shell=read("public/sw.js");
const effects=read("public/arya-effects-settings.js"),visual=read("public/arya-mythos-legend.css");
const globalEffects=read("public/effects-animation.js"),effectPage=read("public/effects-animation.html");
assert.ok(!html.includes('id="aryEffectHome"')&&html.includes('id="aryEffectMenu"'));
assert.ok(html.includes("/effects-animation.js?v=__ARYANZZ_VERSION__")&&shell.includes("/effects-animation.js?v=__ARYANZZ_VERSION__")&&effectPage.includes('id="globalEffectStatus"'));
assert.ok(globalEffects.includes("aryanzz.button-effect.v1")&&globalEffects.includes("event.isTrusted")&&globalEffects.includes("setTimeout(clearGlobal,1900)"));
assert.ok(!effects.includes("data-ary-click-fx"),"legacy generic bubble overlay must not compete with chosen effect");
const downloader=read("public/downloader.js"),photoStudio=read("public/image-studio.js");
const shiro=read("public/ai-studio.js"),mediaKinds=read("public/link-media-kinds.js");
assert.ok(html.includes('/arya-mythos-legend.css?v=__ARYANZZ_VERSION__'));
assert.ok(html.includes('/arya-effects-settings.js?v=__ARYANZZ_VERSION__'));
assert.ok(shell.includes('"/arya-mythos-legend.css?v=__ARYANZZ_VERSION__"'));
assert.ok(shell.includes('"/arya-effects-settings.js?v=__ARYANZZ_VERSION__"'));
assert.ok(html.includes('value="3d"')&&html.includes('value="mythos"')&&html.includes('value="legends"'));
assert.ok(shiro.includes('"3d":')&&shiro.includes('"mythos":')&&shiro.includes('"legends":'));
assert.ok(visual.includes('data-arya-effects="reduced"')&&visual.includes('backdrop-filter:none!important'));
assert.ok(effects.includes('localStorage.setItem(KEY,reduced?"reduced":"full")'));
assert.ok(!effects.includes("caches.delete(")&&!effects.includes("installControls("),"removed effects panel must not mount or clear caches");
assert.ok(!effects.includes('localStorage.clear(')&&!effects.includes('indexedDB.deleteDatabase'));
assert.ok(effects.includes('document.getElementById("aryCatalogEffects")?.remove()'));
assert.ok(html.includes('<b>Photo Studio</b>')&&html.includes('id="imageTools"')&&!html.includes('id="imageTools" data-membership-min="max"'));
assert.ok(photoStudio.includes('window.ARYANZZPhotoStudio = Object.freeze({ openRemoteImage })'));
assert.ok(photoStudio.includes('url.origin !== location.origin')&&photoStudio.includes('"/api/social-image-file"'));
assert.ok(downloader.includes('✎ Edit di Photo Studio')&&downloader.includes('window.ARYANZZPhotoStudio.openRemoteImage(downloadUrl.href)'));
for(const mode of ["video-live","video-photo","video-live-photo","video-slide","photo-mode","photo-slide","photo","photo-live","live-replay"])assert.ok(mediaKinds.includes('id:"'+mode+'"'),"Missing media type "+mode);
console.log("PASS: Mythos/Legends visual layer, device-driven reduced motion, no obsolete effects controls, Shiro 3D styles, and Photo Studio handoff.");


function checkMotionSettings({systemReduced=false, initial={}}={}){
  const events={}, mediaEvents={}, winEvents={}, store=new Map(Object.entries(initial));
  const nodes={},dispatched=[];
  function node(tag){
    const el={tag,nodeType:1,dataset:{},attrs:{},handlers:{},children:[],classList:{toggle(){}},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,fn){this.handlers[k]=fn},append(...kids){this.children.push(...kids)},after(child){this.children.push(child)}};
    Object.defineProperty(el,"id",{get(){return this._id},set(id){this._id=id;nodes[id]=this}});
    return el;
  }
  const root=node("html"), body=node("body"), heading=node("header");
  const tools=node("section");tools.id="allTools";tools.querySelector=()=>heading;
  const switchNode=node("input");switchNode.id="aryMotionToggle";
  const label=node("span");label.id="aryMotionState";
  const media={matches:systemReduced,addEventListener(n,fn){mediaEvents[n]=fn}};
  const context={Event:class {constructor(type){this.type=type}},window:{matchMedia:()=>media,addEventListener(n,fn){winEvents[n]=fn},dispatchEvent(event){dispatched.push(event.type);return true}},document:{readyState:"complete",documentElement:root,body,getElementById:id=>nodes[id],createElement:node,addEventListener(n,fn){events[n]=fn}},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}};
  runInNewContext(effects,context);
  return {root,body,switchNode,label,store,events,media,mediaEvents,winEvents,nodes,dispatched};
}
const moving=checkMotionSettings({initial:{"aryanzz.motion.enabled.v3":"0"}});
assert.equal(moving.root.dataset.aryaEffects,"reduced");
assert.equal(moving.body.dataset.motion,"off");
assert.equal(moving.nodes.aryaEffectsToggle,undefined);
assert.equal(moving.nodes.aryCatalogEffects,undefined);
moving.switchNode.checked=true;
moving.events.change({target:moving.switchNode});
assert.equal(moving.root.dataset.aryaEffects,"full");
assert.equal(moving.body.dataset.motion,"on");
assert.equal(moving.dispatched.at(-1),"aryanzz:visual-effects-changed");
assert.equal(moving.switchNode.checked,true);
assert.equal(moving.store.get("aryanzz.motion.enabled.v3"),"1");
moving.switchNode.checked=false;
moving.events.change({target:moving.switchNode});
assert.equal(moving.root.dataset.aryaEffects,"reduced");
assert.equal(moving.store.get("aryanzz:visual-effects:v1"),"reduced");
const system=checkMotionSettings({systemReduced:true,initial:{"aryanzz:visual-effects:v1":"full"}});
assert.equal(system.root.dataset.aryaEffects,"reduced");
assert.equal(system.label.textContent,"Dibatasi perangkat");
system.media.matches=false;
system.mediaEvents.change();
assert.equal(system.root.dataset.aryaEffects,"full");
for(const surface of ["#home:not([hidden]) .v674-download","#toolsArea:not([hidden]) .v674-tools-head",".v674-tool-grid>.tool:nth-child(-n+8)","#downloadResult:not([hidden])"])assert.ok(visual.includes(surface));
assert.ok(visual.includes("@media(prefers-reduced-motion:no-preference)"));
console.log("PASS: synchronized full/reduced settings, device accessibility, and visible surfaces");

// Photo Studio's two real subviews get finite motion only when activated.
const studioMarkup=html.slice(html.indexOf('id="imageTools"'),html.indexOf('id="pdfTools"'));
assert.match(studioMarkup,/class="image-studio-view active" id="imageEditView"/);
assert.match(studioMarkup,/class="image-studio-view" id="imageDownloadView"/);
const photoRule=visual.match(/html\[data-arya-effects="full"\] body:not\(\[data-motion="off"\]\) #imageTools\.panel\.active \.image-studio-view\.active\{\s*animation:aryaPhotoViewEnter \.32s [^}]+\}/)?.[0];
assert.ok(photoRule&&!photoRule.includes("infinite"));
assert.ok(visual.indexOf(photoRule)>visual.indexOf("@media(prefers-reduced-motion:no-preference)"));
assert.match(visual,/@keyframes aryaPhotoViewEnter\{\s*from\{opacity:\.84;transform:perspective\(900px\) translateY\(5px\) rotateX\(2deg\)\}/);
