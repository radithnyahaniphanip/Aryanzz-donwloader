(()=>{"use strict";
const panel=document.getElementById("worldChat");
if(!panel)return;
const $=id=>document.getElementById(id);
const feed=$("worldChatMessages"),form=$("worldChatForm"),input=$("worldChatInput");
const send=$("worldChatSend"),refreshButton=$("worldChatRefresh");
const moderationBox=$("worldChatModeration"),connection=$("worldChatConnection");
const balanceBox=$("worldChatBalance");
let cursorTime=0,cursorId="",loading=false,sending=false,timer=null,observer=null;
const escapeTime=value=>{
 const date=new Date(Number(value)||0);
 return Number.isFinite(date.getTime())?date.toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}):"";
};
function setConnection(message,bad=false){
 connection.textContent=message;
 connection.dataset.error=bad?"true":"false";
}
function updateBalance(value){
 if(value!==null&&value!==undefined&&value!==""&&Number.isFinite(Number(value)))balanceBox.textContent="Saldo: "+Math.max(0,Number(value)).toLocaleString("id-ID")+" Credits";
}
function updateModeration(state){
 if(!state)return;
 if(state.permanentBanned){
  moderationBox.textContent="Peringatan 6/6 · Akses Shiro dan Obrolan Dunia diblokir permanen. Hubungi admin untuk peninjauan.";
  moderationBox.dataset.level="danger";
  input.disabled=true;send.disabled=true;
  return;
 }
 input.disabled=false;send.disabled=sending;
 if(state.muted){
  moderationBox.textContent="Shiro sedang dibisukan sampai "+new Date(Number(state.mutedUntil)).toLocaleString("id-ID")+
   " · Peringatan "+Number(state.warnings||0)+"/6. Obrolan Dunia tetap dapat digunakan.";
  moderationBox.dataset.level="muted";
 }else if(Number(state.warnings||0)>0){
  moderationBox.textContent="Peringatan konten "+Number(state.warnings||0)+"/6. Jaga percakapan tetap aman dan sopan.";
  moderationBox.dataset.level="warning";
 }else{
  moderationBox.textContent="Ruang publik: jangan kirim konten seksual eksplisit, pornografi, spam, atau data pribadi.";
  moderationBox.dataset.level="normal";
 }
}
function appendMessage(row){
 if(!row?.id||[...feed.querySelectorAll(".ary-world-chat-message")].some(node=>node.dataset.messageId===String(row.id)))return;
 feed.querySelector(".ary-world-chat-empty")?.remove();
 const nearBottom=feed.scrollHeight-feed.clientHeight-feed.scrollTop<100;
 const card=document.createElement("article");
 card.className="ary-world-chat-message"+(row.isMine?" is-mine":"");
 card.dataset.messageId=String(row.id);
 const meta=document.createElement("header");
 const name=document.createElement("strong");name.textContent=String(row.displayName||"Pengguna ARYANZZ");
 const time=document.createElement("time");time.textContent=escapeTime(row.createdAt);
 meta.append(name,time);
 const text=document.createElement("p");text.textContent=String(row.content||"");
 card.append(meta,text);feed.append(card);
 if(nearBottom)feed.scrollTop=feed.scrollHeight;
}
function showEmpty(){
 if(feed.querySelector(".ary-world-chat-message"))return;
 if(!feed.querySelector(".ary-world-chat-empty")){
  const empty=document.createElement("div");empty.className="ary-world-chat-empty";
  empty.textContent="Belum ada pesan. Mulai percakapan pertama!";
  feed.append(empty);
 }
}
async function request(path,options={}){
 const response=await fetch("/api/ai/world-chat"+path,{
  credentials:"same-origin",cache:"no-store",
  ...options,
  ...(options.body?{headers:{"content-type":"application/json",...options.headers}}:{})
 });
 const data=await response.json().catch(()=>({ok:false,error:"Respons server tidak dapat dibaca."}));
 if(!response.ok||data.ok===false){
  const error=new Error(String(data.error||"Obrolan Dunia belum tersedia."));
  error.status=response.status;error.data=data;throw error;
 }
 return data;
}
async function refresh(initial=false){
 if(panel.hidden||loading||document.visibilityState==="hidden")return;
 loading=true;
 if(initial){cursorTime=0;cursorId="";feed.replaceChildren();setConnection("Memuat pesan terbaru…");}
 try{
  const query=cursorTime?"?after="+encodeURIComponent(cursorTime)+"&afterId="+encodeURIComponent(cursorId):"";
  const data=await request(query);
  if(initial)feed.replaceChildren();
  for(const row of data.messages||[])appendMessage(row);
  if(data.cursor){cursorTime=Number(data.cursor.createdAt)||cursorTime;cursorId=String(data.cursor.id||cursorId);}
  showEmpty();updateBalance(data.credits);updateModeration(data.moderation);
  setConnection("Terhubung · pembaruan otomatis setiap 5 detik");
 }catch(error){
  const data=error.data||{};
  if(data.permanentBanned||data.code==="AI_PERMANENT_BAN"){
   updateModeration({permanentBanned:true,warnings:6});setConnection("Akses komunitas diblokir.",true);
  }else if(error.status===401||data.code==="AI_LOGIN_REQUIRED"){
   setConnection("Masuk ke akun ARYANZZ untuk membuka Obrolan Dunia.",true);
  }else setConnection(error.message||"Koneksi obrolan terputus.",true);
 }finally{loading=false;}
}
async function sendMessage(event){
 event.preventDefault();
 const message=input.value.trim();
 if(!message||sending)return;
 if(message.length>500){setConnection("Pesan maksimal 500 karakter.",true);return;}
 sending=true;send.disabled=true;send.textContent="Mengirim…";setConnection("Mengirim pesan…");
 try{
  const data=await request("",{method:"POST",body:JSON.stringify({message})});
  input.value="";input.style.height="";
  appendMessage(data.message);updateBalance(data.credits);
  if(data.message){cursorTime=Math.max(cursorTime,Number(data.message.createdAt)||0);cursorId=String(data.message.id||cursorId);}
  setConnection("Pesan terkirim · 5 Credits digunakan");
  await refreshModerationOnly();
 }catch(error){
  const data=error.data||{};
  if(data.code==="AI_PERMANENT_BAN"){
   updateModeration({permanentBanned:true,warnings:6});
  }else if(data.warnings||data.mutedUntil){
   moderationBox.textContent=data.error||("Peringatan "+Number(data.warnings||0)+"/6.");
   moderationBox.dataset.level="warning";
   await refreshModerationOnly();
  }
  setConnection(error.message||"Pesan gagal dikirim.",true);
 }finally{
  sending=false;send.textContent="Kirim · 5 Credits";send.disabled=!!input.disabled;
 }
}
async function refreshModerationOnly(){
 try{
  const data=await request("");
  updateBalance(data.credits);updateModeration(data.moderation);
 }catch{}
}
function start(){
 if(timer)clearInterval(timer);
 void refresh(true);
 timer=setInterval(()=>void refresh(false),5000);
}
function stop(){
 if(timer){clearInterval(timer);timer=null;}
}
form?.addEventListener("submit",sendMessage);
input?.addEventListener("input",()=>{
 input.style.height="auto";
 input.style.height=Math.min(input.scrollHeight,120)+"px";
});
input?.addEventListener("keydown",event=>{
 if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();form.requestSubmit();}
});
refreshButton?.addEventListener("click",()=>void refresh(true));
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&!panel.hidden)void refresh(false);});
if(typeof MutationObserver==="function"){
 observer=new MutationObserver(()=>{
  if(panel.hidden)stop();
  else if(!timer)start();
 });
 observer.observe(panel,{attributes:true,attributeFilter:["hidden","class"]});
}
if(!panel.hidden)start();
})();
