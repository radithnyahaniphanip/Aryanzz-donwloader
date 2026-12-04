(()=>{"use strict";
const root=document.getElementById("worldChat");
if(!root)return;
const feed=document.getElementById("worldChatFeed");
const form=document.getElementById("worldChatForm");
const input=document.getElementById("worldChatInput");
const sendButton=document.getElementById("worldChatSend");
const refreshButton=document.getElementById("worldChatRefresh");
const status=document.getElementById("worldChatStatus");
const balanceLabel=document.getElementById("worldChatBalance");
const connection=document.getElementById("worldChatConnection");
const jumpButton=document.getElementById("worldChatJumpLatest");
const charCount=document.getElementById("worldChatCharCount");
if(!feed||!form||!input||!sendButton||!status||!balanceLabel)return;
const known=new Set();
let ownUserId="",poller=null,loading=false,sending=false,firstLoad=true,unreadCount=0;
const COST=5;
const sendButtonLabel=sendButton.textContent||"Kirim pesan · 5 Credits";
const MAX_VISIBLE_MESSAGES=100;
function say(message,bad=false){status.textContent=String(message||"");status.classList.toggle("is-error",!!bad);}
function setConnection(online){
 if(connection){
  connection.textContent=online?"TERHUBUNG":"TERPUTUS";
  connection.classList.toggle("is-offline",!online);
 }
 const pulse=root.querySelector(".ary-world-chat-pulse");
 if(pulse)pulse.classList.toggle("is-offline",!online);
}
function updateJumpButton(){
 if(!jumpButton)return;
 jumpButton.hidden=unreadCount<=0;
 jumpButton.textContent="↓ "+unreadCount+" pesan baru";
}
function scrollToLatest(){
 feed.scrollTop=feed.scrollHeight;
 unreadCount=0;
 updateJumpButton();
}
function updateComposerState(){
 const length=input.value.length;
 if(charCount){
  charCount.textContent=length+"/500";
  charCount.classList.toggle("is-near-limit",length>450);
 }
 if(!sending)sendButton.disabled=!input.value.trim();
}
function updateBalance(value){
 const balance=Number(value);
 if(!Number.isFinite(balance))return;
 balanceLabel.textContent="Saldo: "+balance.toLocaleString("id-ID")+" Credits · "+COST+" Credits/pesan";
 const aiBalance=document.getElementById("aryAiBalance");
 const profileBalance=document.getElementById("aryAiProfileBalance");
 if(aiBalance)aiBalance.textContent=String(balance);
 if(profileBalance)profileBalance.textContent=String(balance);
 window.dispatchEvent(new CustomEvent("aryanzz:ai-wallet-updated",{detail:{balance,source:"world-chat"}}));
}
function timeLabel(value){
 const date=new Date(Number(value)||Date.now());
 return new Intl.DateTimeFormat("id-ID",{hour:"2-digit",minute:"2-digit"}).format(date);
}
function appendMessage(message){
 const id=String(message?.id||"");
 if(!id||known.has(id))return;
 known.add(id);
 feed.querySelector(".ary-world-chat-empty")?.remove();
 const article=document.createElement("article");
 const own=String(message.userId||"")===ownUserId;
 article.className="ary-world-chat-message"+(own?" is-own":"");
 article.dataset.messageId=id;
 const avatar=document.createElement("span");
 avatar.className="ary-world-chat-avatar";
 avatar.setAttribute("aria-hidden","true");
 avatar.textContent=(String(message.displayName||"P").trim().charAt(0)||"P").toUpperCase();
 const body=document.createElement("div");
 body.className="ary-world-chat-message-body";
 const meta=document.createElement("div");
 meta.className="ary-world-chat-meta";
 const name=document.createElement("strong");
 name.textContent=String(message.displayName||"Pengguna ARYANZZ").slice(0,60);
 const time=document.createElement("time");
 time.dateTime=new Date(Number(message.createdAt)||Date.now()).toISOString();
 time.textContent=timeLabel(message.createdAt);
 meta.append(name,time);
 const bubble=document.createElement("p");
 bubble.className="ary-world-chat-bubble";
 bubble.textContent=String(message.message||"").slice(0,500);
 body.append(meta,bubble);
 article.append(avatar,body);
 const shouldFollow=feed.scrollHeight-feed.clientHeight-feed.scrollTop<90;
 feed.append(article);
 if(shouldFollow||firstLoad)scrollToLatest();
 else{unreadCount+=1;updateJumpButton();}
 while(feed.querySelectorAll(".ary-world-chat-message").length>MAX_VISIBLE_MESSAGES){
  const oldest=feed.querySelector(".ary-world-chat-message");
  if(!oldest)break;
  const oldId=String(oldest.dataset.messageId||"");
  if(oldId)known.delete(oldId);
  oldest.remove();
 }
}
async function request(method="GET",body){
 const response=await fetch("/api/ai/world-chat",{method,credentials:"same-origin",cache:"no-store",
  headers:body?{"content-type":"application/json"}:{},body:body?JSON.stringify(body):undefined});
 const data=await response.json().catch(()=>({}));
 if(!response.ok||data.ok===false){
  const error=new Error(data.error||"Obrolan Dunia tidak dapat diakses.");
  error.code=data.code||"WORLD_CHAT_FAILED";error.status=response.status;error.balance=data.balance;
  throw error;
 }
 return data;
}
async function load(){
 if(loading||document.hidden)return;
 loading=true;
 try{
  const data=await request();
  setConnection(true);
  ownUserId=String(data.ownUserId||ownUserId);
  for(const message of Array.isArray(data.messages)?data.messages:[])appendMessage(message);
  updateBalance(data.balance);
  if(firstLoad&&!known.size){const empty=document.createElement("p");empty.className="ary-world-chat-empty";empty.textContent="Belum ada pesan. Mulai percakapan dunia pertama!";feed.replaceChildren(empty);}
  firstLoad=false;
  if(data.messages?.length)say("Pesan diperbarui otomatis. Semua pengguna dapat ikut membalas.");
 }catch(error){
  setConnection(!!error.status);
  if(error.status===401||error.status===403)say("Masuk ke akun ARYANZZ untuk menggunakan Obrolan Dunia.",true);
  else say(error.message||"Gagal memuat pesan.",true);
 }finally{loading=false;}
}
function setPolling(active){
 const shouldPoll=!!active&&!document.hidden;
 if(shouldPoll&&!poller){void load();poller=setInterval(()=>void load(),4000);}
 else if(!shouldPoll&&poller){clearInterval(poller);poller=null;}
}
function panelVisible(){
 if(root.hidden)return false;
 return root.classList.contains("active")||getComputedStyle(root).display!=="none";
}
form.addEventListener("submit",async event=>{
 event.preventDefault();
 const message=input.value.trim();
 if(!message||sending)return;
 if(message.length>500){say("Pesan maksimal 500 karakter.",true);return;}
 sending=true;sendButton.disabled=true;input.disabled=true;
 sendButton.textContent="Mengirim…";
 say("Mengirim pesan…");
 try{
  const data=await request("POST",{message});
  setConnection(true);
  appendMessage(data.message);
  updateBalance(data.balance);
  input.value="";
  input.style.height="54px";
  say("Pesan terkirim. 5 Credits digunakan.");
  scrollToLatest();
 }catch(error){
  setConnection(!!error.status);
  if(Number.isFinite(Number(error.balance)))updateBalance(error.balance);
  say(error.message||"Pesan gagal dikirim.",true);
 }finally{
  sending=false;input.disabled=false;sendButton.textContent=sendButtonLabel;
  updateComposerState();input.focus();
 }
});
input.addEventListener("input",()=>{
 input.style.height="auto";
 input.style.height=Math.min(140,Math.max(54,input.scrollHeight))+"px";
 updateComposerState();
});
input.addEventListener("keydown",event=>{
 if(event.key==="Enter"&&!event.shiftKey&&!event.isComposing){
  event.preventDefault();
  if(!sendButton.disabled)form.requestSubmit();
 }
});
feed.addEventListener("scroll",()=>{
 if(feed.scrollHeight-feed.clientHeight-feed.scrollTop<50&&unreadCount){
  unreadCount=0;updateJumpButton();
 }
});
jumpButton?.addEventListener("click",scrollToLatest);
refreshButton?.addEventListener("click",()=>void load());
updateComposerState();
window.addEventListener("online",()=>void load());
window.addEventListener("offline",()=>setConnection(false));
const observer=new MutationObserver(()=>setPolling(panelVisible()));
observer.observe(root,{attributes:true,attributeFilter:["class","hidden"]});
document.addEventListener("visibilitychange",()=>setPolling(panelVisible()));
setPolling(panelVisible());
})();