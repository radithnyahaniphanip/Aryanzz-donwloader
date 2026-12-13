import { boundedHistory, MAX_INPUT, MAX_REPLY } from './contract.mjs';
const el=id=>document.getElementById(id);
const status=el('status'),enable=el('enable'),stop=el('stop'),form=el('compose'),prompt=el('prompt'),send=el('send'),reset=el('reset'),feed=el('feed');
let worker=null,state='idle',current=null,history=[],turn=0,timer=0;
const say=t=>{status.textContent=t};
function controls(){enable.disabled=state!=='idle';send.disabled=state!=='ready';stop.disabled=state!=='loading'&&state!=='running';reset.disabled=state!=='ready';}
function line(who,text){const li=document.createElement('li');li.textContent=who+': '+text;feed.append(li);while(feed.childElementCount>16)feed.firstElementChild.remove();}
function close(text,keepDraft=true){
 if(current?.prompt&&keepDraft)prompt.value=current.prompt;
 clearTimeout(timer);worker?.terminate();worker=null;current=null;state='idle';say(text);controls();
}
function dispatch(kind,payload,timeout){
 current={id:'task-'+(++turn),...payload};worker.postMessage({id:current.id,kind,...payload});
 timer=setTimeout(()=>close(kind==='load'?'Waktu unduhan habis. Coba aktifkan lagi dari Wi-Fi.':'Model terlalu lama menjawab. Pesan dikembalikan ke kolom ketik.'),timeout);
}
enable.onclick=()=>{
 if(state!=='idle')return;
 if(typeof Worker!=='function'||typeof WebAssembly!=='object'){say('Browser ini tidak mendukung mode CPU.');return;}
 try{
  worker=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});
  worker.onerror=()=>close('Mesin lokal berhenti. Coba aktifkan kembali.');
  worker.onmessage=({data:x})=>{
   if(!current||x?.id!==current.id)return;
   if(x.kind==='progress'&&state==='loading'&&typeof x.text==='string'){say(x.text.slice(0,140));return;}
   clearTimeout(timer);
   if(x.kind==='error'&&state==='loading'){close(x.text);return;}
   if(x.kind==='ready'&&state==='loading'){current=null;state='ready';say('Model CPU siap. Pesan berjalan di browser.');controls();return;}
   if((x.kind==='reply'||x.kind==='error')&&state==='running'){
    if(x.kind==='reply'&&typeof x.text==='string'&&x.text.trim()){
     const response=x.text.trim().slice(0,MAX_REPLY);line('Kamu',current.prompt);line('Shiro lokal',response);
     history=boundedHistory([...history,{role:'user',content:current.prompt},{role:'assistant',content:response}]);
     say('Jawaban lokal selesai.');
    }else{prompt.value=current.prompt;say(x.kind==='error'&&typeof x.text==='string'?x.text:'Jawaban kosong. Coba lagi.');}
    current=null;state='ready';controls();
   }
  };
  state='loading';say('Menyiapkan unduhan model…');controls();dispatch('load',{},300000);
 }catch{close('Model belum dapat diaktifkan.');}
};
stop.onclick=()=>close('Dibatalkan. Aktifkan model lagi untuk lanjut.');
reset.onclick=()=>{if(state==='ready'){history=[];feed.replaceChildren();prompt.value='';say('Chat baru. Model tetap siap.');}};
form.onsubmit=e=>{
 e.preventDefault();const text=prompt.value.trim();if(state!=='ready'||!text||text.length>MAX_INPUT)return;
 prompt.value='';state='running';say('Model CPU sedang menyusun jawaban…');controls();dispatch('chat',{prompt:text,history},120000);
};
controls();
