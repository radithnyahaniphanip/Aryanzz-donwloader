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
const onlineLabel=document.getElementById("worldChatOnlineCount");
const accessLabel=document.getElementById("worldChatAccess");
const channelName=document.getElementById("worldChatChannelName");
const feedChannel=document.getElementById("worldChatFeedChannel");
if(!feed||!form||!input||!sendButton||!status||!balanceLabel)return;
const known=new Set(),roomLabels={global:"GLOBAL LOBBY",lounge:"LOUNGE",party:"PARTY CHANNEL",guild:"GUILD CHANNEL"};
let ownUserId="",poller=null,loading=false,sending=false,firstLoad=true,unreadCount=0,currentRoom="global",canSend=true,currentAccess=null,currentBalance=null;
const COST=5,MAX_VISIBLE_MESSAGES=100;
function say(message,bad=false){status.textContent=String(message||"");status.classList.toggle("is-error",!!bad);}
function setConnection(online){
 if(connection){connection.textContent=online?"TERHUBUNG":"TERPUTUS";connection.classList.toggle("is-offline",!online);}
 const pulse=root.querySelector(".ary-world-chat-pulse");if(pulse)pulse.classList.toggle("is-offline",!online);
}
function updateJumpButton(){if(!jumpButton)return;jumpButton.hidden=unreadCount<=0;jumpButton.textContent="↓ "+unreadCount+" pesan baru";}
function scrollToLatest(){feed.scrollTop=feed.scrollHeight;unreadCount=0;updateJumpButton();}
function updateComposerState(){
 const length=input.value.length;
 if(charCount){charCount.textContent=length+"/500";charCount.classList.toggle("is-near-limit",length>450);}
 input.disabled=sending||!canSend;
 if(!sending){sendButton.disabled=!input.value.trim()||!canSend;sendButton.textContent=canSend?(currentAccess?.isFree?"Kirim pesan · Gratis":"Kirim pesan · 5 Credits"):"Chat terkunci";}
}
function renderBalance(){
 if(!Number.isFinite(currentBalance))return;
 const price=currentAccess?.isFree?"Gratis · tanpa Credits":COST+" Credits/pesan";
 balanceLabel.textContent="Saldo: "+currentBalance.toLocaleString("id-ID")+" Credits · "+price;
}
function updateBalance(value){
 const balance=Number(value);if(!Number.isFinite(balance))return;
 currentBalance=balance;renderBalance();
 const aiBalance=document.getElementById("aryAiBalance"),profileBalance=document.getElementById("aryAiProfileBalance");
 if(aiBalance)aiBalance.textContent=String(balance);if(profileBalance)profileBalance.textContent=String(balance);
 window.dispatchEvent(new CustomEvent("aryanzz:ai-wallet-updated",{detail:{balance,source:"world-chat"}}));
}
function applyAccess(access){
 if(!access){canSend=true;currentAccess=null;updateComposerState();renderBalance();return;}
 currentAccess=access;canSend=access.canSend!==false;renderBalance();
 if(access.isFree){
  const used=Number(access.daily?.used||0),remaining=Number(access.daily?.remaining||0),max=Number(access.daily?.max||10);
  const open=!!access.window?.open;
  if(accessLabel)accessLabel.textContent=open?
   "GRATIS · 04.00–18.00 WIB · "+remaining+"/"+max+" pesan tersisa · reset 00.00":
   "GRATIS · chat dibuka 04.00–18.00 WIB · reset 00.00";
  if(!open)say("Jam chat gratis sudah tutup. Kuota direset pukul 00.00 WIB; akses dibuka kembali pukul 04.00 WIB.",true);
  else if(remaining<=0)say("Batas 10 pesan gratis hari ini sudah habis. Kuota direset pukul 00.00 WIB; akses kembali pukul 04.00 WIB.",true);
  else if(status.classList.contains("is-error"))say("Akses gratis aktif. "+remaining+" dari "+max+" pesan tersisa hari ini.");
 }else{
  if(accessLabel)accessLabel.textContent="MEMBER · akses aktif tanpa jadwal chat gratis";
 }
 updateComposerState();
}
function updatePresence(value){if(onlineLabel)onlineLabel.textContent=Math.max(0,Number(value)||0).toLocaleString("id-ID");}
function timeLabel(value){return new Intl.DateTimeFormat("id-ID",{hour:"2-digit",minute:"2-digit"}).format(new Date(Number(value)||Date.now()));}
function appendMessage(message){
 const id=String(message?.id||"");if(!id||known.has(id))return;known.add(id);
 feed.querySelector(".ary-world-chat-empty")?.remove();
 const article=document.createElement("article"),own=String(message.userId||"")===ownUserId;
 article.className="ary-world-chat-message"+(own?" is-own":"");article.dataset.messageId=id;
 const avatar=document.createElement("span");avatar.className="ary-world-chat-avatar";avatar.setAttribute("aria-hidden","true");
 avatar.textContent=(String(message.displayName||"P").trim().charAt(0)||"P").toUpperCase();
 const body=document.createElement("div");body.className="ary-world-chat-message-body";
 const meta=document.createElement("div");meta.className="ary-world-chat-meta";
 const name=document.createElement("strong");name.textContent=String(message.displayName||"Pengguna ARYANZZ").slice(0,60);
 const time=document.createElement("time");time.dateTime=new Date(Number(message.createdAt)||Date.now()).toISOString();time.textContent=timeLabel(message.createdAt);
 meta.append(name,time);
 const bubble=document.createElement("p");bubble.className="ary-world-chat-bubble";bubble.textContent=String(message.message||"").slice(0,500);
 body.append(meta,bubble);article.append(avatar,body);
 const shouldFollow=feed.scrollHeight-feed.clientHeight-feed.scrollTop<90;feed.append(article);
 if(shouldFollow||firstLoad)scrollToLatest();else{unreadCount+=1;updateJumpButton();}
 while(feed.querySelectorAll(".ary-world-chat-message").length>MAX_VISIBLE_MESSAGES){
  const oldest=feed.querySelector(".ary-world-chat-message");if(!oldest)break;
  const oldId=String(oldest.dataset.messageId||"");if(oldId)known.delete(oldId);oldest.remove();
 }
}
async function request(method="GET",body){
 const url="/api/ai/world-chat"+(method==="GET"?"?room="+encodeURIComponent(currentRoom):"");
 const payload=body?{...body,room:currentRoom}:undefined;
 const response=await fetch(url,{method,credentials:"same-origin",cache:"no-store",
  headers:payload?{"content-type":"application/json"}:{},body:payload?JSON.stringify(payload):undefined});
 const data=await response.json().catch(()=>({}));
 if(!response.ok||data.ok===false){
  const error=new Error(data.error||"Obrolan Dunia tidak dapat diakses.");
  error.code=data.code||"WORLD_CHAT_FAILED";error.status=response.status;error.balance=data.balance;error.access=data.access;
  throw error;
 }
 return data;
}
async function load(){
 if(loading||document.hidden)return;loading=true;
 try{
  const data=await request();setConnection(true);ownUserId=String(data.ownUserId||ownUserId);
  for(const message of Array.isArray(data.messages)?data.messages:[])appendMessage(message);
  updateBalance(data.balance);applyAccess(data.access);updatePresence(data.onlineCount);
  if(firstLoad&&!known.size){const empty=document.createElement("p");empty.className="ary-world-chat-empty";empty.textContent="Belum ada pesan di kanal ini. Mulai percakapan pertama!";feed.replaceChildren(empty);}
  firstLoad=false;
 }catch(error){
  setConnection(!!error.status);if(error.access)applyAccess(error.access);
  if(error.status===401||error.status===403)say(error.message||"Masuk ke akun ARYANZZ untuk menggunakan Obrolan Dunia.",true);
  else say(error.message||"Gagal memuat pesan.",true);
 }finally{loading=false;}
}
function setPolling(active){
 const shouldPoll=!!active&&!document.hidden;
 if(shouldPoll&&!poller){void load();poller=setInterval(()=>void load(),5000);}
 else if(!shouldPoll&&poller){clearInterval(poller);poller=null;}
}
function panelVisible(){if(root.hidden)return false;return root.classList.contains("active")||getComputedStyle(root).display!=="none";}
function chooseRoom(room){
 if(!roomLabels[room]||room===currentRoom)return;
 currentRoom=room;known.clear();unreadCount=0;firstLoad=true;feed.replaceChildren();
 root.querySelectorAll("[data-world-room]").forEach(button=>{
  const selected=button.dataset.worldRoom===room;button.classList.toggle("active",selected);button.setAttribute("aria-pressed",String(selected));
 });
 const label=roomLabels[room];if(channelName)channelName.textContent=label;if(feedChannel)feedChannel.textContent=label;
 if(accessLabel)accessLabel.textContent="Memeriksa akses kanal…";say("Beralih ke "+label.toLowerCase()+"…");updateJumpButton();void load();
}
root.querySelectorAll("[data-world-room]").forEach(button=>button.addEventListener("click",()=>chooseRoom(button.dataset.worldRoom)));
form.addEventListener("submit",async event=>{
 event.preventDefault();const message=input.value.trim();if(!message||sending)return;
 if(!canSend){say("Akses chat gratis sedang terkunci. Periksa jadwal dan kuota harian.",true);return;}
 if(message.length>500){say("Pesan maksimal 500 karakter.",true);return;}
 sending=true;updateComposerState();sendButton.textContent="Mengirim…";say("Mengirim pesan…");
 try{
  const data=await request("POST",{message});setConnection(true);appendMessage(data.message);
  updateBalance(data.balance);updatePresence(data.onlineCount);applyAccess(data.access);
  input.value="";input.style.height="54px";
  if(data.access?.isFree&&!data.access?.canSend)applyAccess(data.access);
  else say(data.access?.isFree?"Pesan terkirim. Tidak menggunakan Credits.":"Pesan terkirim. 5 Credits digunakan.");
  scrollToLatest();
 }catch(error){
  setConnection(!!error.status);if(Number.isFinite(Number(error.balance)))updateBalance(error.balance);
  if(error.access)applyAccess(error.access);say(error.message||"Pesan gagal dikirim.",true);
 }finally{sending=false;updateComposerState();if(canSend)input.focus();}
});
input.addEventListener("input",()=>{input.style.height="auto";input.style.height=Math.min(140,Math.max(54,input.scrollHeight))+"px";updateComposerState();});
input.addEventListener("keydown",event=>{if(event.key==="Enter"&&!event.shiftKey&&!event.isComposing){event.preventDefault();if(!sendButton.disabled)form.requestSubmit();}});
feed.addEventListener("scroll",()=>{if(feed.scrollHeight-feed.clientHeight-feed.scrollTop<50&&unreadCount){unreadCount=0;updateJumpButton();}});
jumpButton?.addEventListener("click",scrollToLatest);refreshButton?.addEventListener("click",()=>void load());
updateComposerState();window.addEventListener("online",()=>void load());window.addEventListener("offline",()=>setConnection(false));
const observer=new MutationObserver(()=>setPolling(panelVisible()));observer.observe(root,{attributes:true,attributeFilter:["class","hidden"]});
document.addEventListener("visibilitychange",()=>setPolling(panelVisible()));setPolling(panelVisible());
})();