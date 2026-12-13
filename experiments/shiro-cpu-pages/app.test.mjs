import test from 'node:test';
import assert from 'node:assert/strict';
class Node {
 constructor(){this.children=[];this.value='';this.textContent='';this.disabled=false;}
 append(x){this.children.push(x);}replaceChildren(...x){this.children=x;}get childElementCount(){return this.children.length;}
}
const ids=['status','enable','stop','compose','prompt','send','reset','feed'];
const dom=Object.fromEntries(ids.map(k=>[k,new Node()]));
const workers=[];
globalThis.document={getElementById:id=>dom[id],createElement:()=>new Node()};
globalThis.Worker=class {constructor(){this.sent=[];workers.push(this);}postMessage(x){this.sent.push(x);}terminate(){this.terminated=true;} emit(data){this.onmessage({data});}};
test('No download before opt-in, preserve draft on cancellation, validate reply IDs',async()=>{
 await import('./app.mjs');
 assert.equal(workers.length,0);
 assert.equal(dom.send.disabled,true);
 dom.enable.onclick();const w=workers[0];assert.equal(w.sent.length,1);assert.equal(w.sent[0].kind,'load');
 w.emit({id:w.sent[0].id,kind:'ready'});assert.equal(dom.send.disabled,false);
 dom.prompt.value='Tes satu';dom.compose.onsubmit({preventDefault(){}});assert.equal(w.sent[1].prompt,'Tes satu');
 w.emit({id:'stale',kind:'reply',text:'Ini tidak boleh muncul'});assert.equal(dom.feed.children.length,0);
 dom.stop.onclick();assert.equal(w.terminated,true);assert.equal(dom.prompt.value,'Tes satu');assert.equal(dom.send.disabled,true);
 dom.enable.onclick();const again=workers[1];again.emit({id:again.sent[0].id,kind:'ready'});
 dom.compose.onsubmit({preventDefault(){}});
 again.emit({id:again.sent[1].id,kind:'reply',text:'<img src=x>'});
 assert.equal(dom.feed.children[1].textContent,'Shiro lokal: <img src=x>');
 assert.equal(dom.send.disabled,false);
 dom.reset.onclick();assert.equal(dom.feed.children.length,0);assert.equal(dom.send.disabled,false);
});
