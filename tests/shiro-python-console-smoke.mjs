import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext,Script} from "node:vm";
const listeners=new Map(),timers=new Map(),observers=[];let timerId=0,consent=false,posts=[],frame;
class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.attributes={};this.style={};this.isConnected=true;this.value="";this.textContent="";this.disabled=false;}
 append(...items){this.children.push(...items);}
 setAttribute(name,value){this.attributes[name]=value;}
 querySelector(selector){return this.children.find(x=>"."+x.className?.split(" ").at(-1)===selector)||null;}
 remove(){this.isConnected=false;}
}
const document={body:new Element("body"),createElement(tag){const el=new Element(tag);if(tag==="iframe"){frame=el;el.contentWindow={postMessage(data){posts.push(data);}};}return el;}};
const window={addEventListener(name,fn){listeners.set(name,fn);},removeEventListener(name,fn){if(listeners.get(name)===fn)listeners.delete(name);}};
const context={window,document,crypto:{randomUUID:()=>"run-token"},confirm:()=>consent,MutationObserver:class{constructor(fn){this.fn=fn;observers.push(this);}observe(){this.active=true;}disconnect(){this.active=false;}},setTimeout:(fn,ms)=>{timers.set(++timerId,{fn,ms});return timerId;},clearTimeout:id=>timers.delete(id)};
const source=readFileSync("public/shiro-python-console.js","utf8");
runInNewContext(source,context);
const card=new Element("article");
window.ShiroPythonConsole.open(card,"print(2+2)");
const panel=card.children[0],editor=panel.children[1],start=panel.children[2],stop=panel.children[3],output=panel.children[4];
assert.equal(posts.length,0);
start.onclick();assert.equal(frame,undefined,"Declining consent prevents runtime download");
consent=true;start.onclick();assert.equal(frame.attributes.sandbox,"allow-scripts");
assert.ok(!frame.attributes.sandbox.includes("allow-same-origin"));
assert.equal(editor.disabled,true);assert.equal(stop.disabled,false);
assert.match(frame.srcdoc,/connect-src https:\/\/cdn\.jsdelivr\.net\/pyodide\/v0\.29\.4\/full\//);
const inline=frame.srcdoc.match(/<script>([\s\S]*)<\/script>/)[1];
new Script(inline);
editor.value="print(999)";frame.onload();
assert.equal(posts[0].code,"print(2+2)","Run only the reviewed source");
const message=listeners.get("message");
message({source:{},origin:"null",data:{token:"run-token",kind:"done",output:"forged"}});
assert.equal(stop.disabled,false);
message({source:frame.contentWindow,origin:"https://evil.example",data:{token:"run-token",kind:"done",output:"forged"}});
assert.equal(stop.disabled,false);
message({source:frame.contentWindow,origin:"null",data:{token:"wrong",kind:"done",output:"forged"}});
assert.equal(stop.disabled,false);
message({source:frame.contentWindow,origin:"null",data:{token:"run-token",kind:"ready"}});
assert.ok([...timers.values()].some(t=>t.ms===15000));
message({source:frame.contentWindow,origin:"null",data:{token:"run-token",kind:"done",output:"4"}});
assert.match(output.textContent,/Eksekusi selesai.\n4/);
assert.equal(frame.isConnected,false);assert.equal(listeners.size,0);assert.equal(timers.size,0);
start.onclick();stop.onclick();assert.match(output.textContent,/dihentikan/);assert.equal(listeners.size,0);
start.onclick();[...timers.values()][0].fn();assert.match(output.textContent,/90 detik/);assert.equal(frame.isConnected,false);
// No browser runtime or Python is evaluated in these lifecycle checks.
function assertIdle(){
 assert.equal(frame.isConnected,false);
 assert.equal(listeners.size,0);
 assert.equal(timers.size,0);
 assert.equal(observers.some(item=>item.active),false);
 assert.equal(editor.disabled,false);assert.equal(start.disabled,false);assert.equal(stop.disabled,true);
}
const otherCard=new Element("article");
window.ShiroPythonConsole.open(otherCard,"print(1)");
const otherPanel=otherCard.children[0];
start.onclick();
const firstFrame=frame;
otherPanel.children[2].onclick();
assert.equal(frame,firstFrame,"A second card cannot start a parallel run.");
assert.match(otherPanel.children[4].textContent,/Hentikan eksekusi Python lain/);
const postCount=posts.length;
stop.onclick();firstFrame.onload();
assert.equal(posts.length,postCount,"A cancelled frame cannot receive reviewed code after a late load.");
assertIdle();

start.onclick();frame.onload();
listeners.get("message")({source:frame.contentWindow,origin:"null",data:{token:"run-token",kind:"ready"}});
assert.equal([...timers.values()].some(timer=>timer.ms===90000),false);
[...timers.values()].find(timer=>timer.ms===15000).fn();
assert.match(output.textContent,/Batas eksekusi 15 detik/);
assertIdle();

start.onclick();frame.onload();
listeners.get("message")({source:frame.contentWindow,origin:"null",data:{token:"run-token",kind:"done",output:"x".repeat(16000),truncated:true}});
assert.match(output.textContent,/\[Output dibatasi\]$/);
assert.ok(output.textContent.length<=18100);
assertIdle();

start.onclick();panel.remove();
for(const observer of observers)if(observer.active)observer.fn();
assert.match(output.textContent,/Eksekusi dihentikan/);
assertIdle();
assert.throws(()=>window.ShiroPythonConsole.open(new Element("article"),"x".repeat(20001)),/20.000/);
const studio=readFileSync("public/ai-studio.js","utf8");
assert.match(studio,/artifact\.ext==="py"\)action\("Jalankan Python"/);
assert.match(readFileSync("public/index.html","utf8"),/shiro-python-console\.js/);
console.log("PASS local Python console consent, code snapshot, sandbox configuration, message isolation, timeout and cancellation (mock DOM; runtime not loaded)");
