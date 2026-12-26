import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const source=readFileSync(new URL("../public/workspace-library.js",import.meta.url),"utf8");
const nodes=new Map(), values=new Map();
function node(id=""){
 const listeners={};
 const n={id,children:[],dataset:{},style:{},classList:{toggle(){}},value:"",textContent:"",attrs:{},hidden:false,
 addEventListener(k,fn){listeners[k]=fn},fire(k,event={}){return listeners[k]?.({target:n,currentTarget:n,preventDefault(){},...event})},
 append(...x){this.children.push(...x);for(const c of x){if(c.id)nodes.set(c.id,c);c.parentElement=this}},
 replaceChildren(){this.children=[]},querySelector(){return null},setAttribute(k,v){this.attrs[k]=v},focus(){this.focused=true}};
 if(id)nodes.set(id,n);
 return n;
}
const history=node("historyList"),favorites=node("favoriteList");
for(const box of [history,favorites]){const heading=node();box.parentElement={querySelector(){return heading}};}
for(const id of ["aryLibraryHistoryTab","aryLibraryFavoriteTab","aryLibraryHistoryView","aryLibraryFavoriteView","aryLibrarySearch","aryLibraryMediaFilter","aryLibrarySort","aryLibraryClearSearch","aryLibraryHistoryCount","aryLibraryFavoriteCount","aryLibraryHistoryBadge","aryLibraryFavoriteBadge"])node(id);
nodes.get("aryLibraryMediaFilter").value="all";
nodes.get("aryLibrarySort").value="newest";
const records=[{name:"A Video",url:"https://example.test/a.mp4",mode:"mp4",at:1},{name:"Z Audio",url:"https://example.test/z",mode:"mp3",at:3},{name:"M Foto",url:"https://example.test/m",mode:"image",at:2}];
const keys=["aryanzz.history.v2","aryanzz.favorites.v2"];
values.set(keys[0],JSON.stringify(records));values.set(keys[1],JSON.stringify(records.slice(1)));
let writes=0;
const document={getElementById:id=>nodes.get(id),createElement:()=>node(),addEventListener(){}};
const window={addEventListener(){},dispatchEvent(){}};
vm.runInNewContext(source,{document,window,URL,localStorage:{getItem:k=>values.get(k),setItem(k,v){writes++;values.set(k,v)}},Event:class{}});
assert.equal(history.children.length,3);assert.equal(nodes.get("aryLibraryHistoryResults").textContent,"3 dari 3 item");
assert.equal(nodes.get("aryLibraryFavoriteResults").textContent,"2 dari 2 item");
assert.equal(history.children[0].dataset.mediaType,"audio");
nodes.get("aryLibrarySort").value="name-desc";nodes.get("aryLibrarySort").fire("change");
assert.equal(history.children[0].children[1].children[0].textContent,"Z Audio");
nodes.get("aryLibraryMediaFilter").value="image";nodes.get("aryLibraryMediaFilter").fire("change");
assert.equal(history.children.length,1);assert.equal(history.children[0].dataset.mediaType,"image");
assert.equal(nodes.get("aryLibraryHistoryResults").textContent,"1 dari 3 item");
nodes.get("aryLibrarySearch").value="tidak cocok";nodes.get("aryLibrarySearch").fire("input");
assert.equal(nodes.get("aryLibraryHistoryResults").textContent,"0 dari 3 item");
nodes.get("aryLibraryHistoryTab").fire("keydown",{key:"ArrowRight"});
assert.equal(nodes.get("aryLibraryFavoriteView").hidden,false);assert.equal(nodes.get("aryLibraryHistoryView").hidden,true);
assert.equal(nodes.get("aryLibraryFavoriteTab").focused,true);
nodes.get("aryLibraryClearSearch").fire("click");assert.equal(history.children.length,3);
assert.equal(writes,0);assert.equal(values.get(keys[0]),JSON.stringify(records));
const owner=readFileSync(new URL("../public/owner.js",import.meta.url),"utf8");
assert.match(owner,/const profile = owner\?safeRead/);
assert.match(owner,/const design = owner\?safeRead/);
assert.match(owner,/\.hidden=!owner/);
const css=readFileSync(new URL("../public/owner.css",import.meta.url),"utf8");
assert.ok(css.includes('#ownerAvatar:not([data-custom-artwork="yes"])'));
console.log("Owner/library sage smoke passed: storage unchanged, filters, sort, keyboard tabs, owner gates");
