(()=>{"use strict";
const STORAGE="aryanzz.support.promo.v1",DAY=24*60*60*1000;
const SNOOZE_DAYS=30,SHOW_INTERVAL_DAYS=7;
const read=()=>{try{const x=JSON.parse(localStorage.getItem(STORAGE)||"null");return x&&typeof x==="object"?x:{}}catch{return {}}};
const save=state=>{try{localStorage.setItem(STORAGE,JSON.stringify(state))}catch{}};
const now=()=>Date.now();
function dismiss(){
 const state=read();
 state.dismissUntil=now()+SNOOZE_DAYS*DAY;
 save(state);
 document.getElementById("arySupportPromo")?.remove();
}
window.ARYANZZSupportPromo=Object.freeze({dismiss});
function shouldShow(){
 const state=read(),current=now();
 if(Number(state.dismissUntil)>current)return false;
 if(Number(state.lastShown)>current-SHOW_INTERVAL_DAYS*DAY)return false;
 return true;
}
function mount(){
 if(!shouldShow())return;
 const home=document.getElementById("home"),hero=document.getElementById("v89Welcome");
 if(!home||!hero||!hero.parentElement||document.getElementById("arySupportPromo"))return;
 const card=document.createElement("aside");
 card.id="arySupportPromo";card.className="ary-support-promo";
 card.setAttribute("aria-label","Promosi dukungan pembuat ARYANZZ");
 card.innerHTML=`<div class="ary-support-promo-top"><span class="ary-support-label">PROMOSI · DUKUNG PEMBUAT</span><button type="button" id="arySupportDismiss" aria-label="Jangan tampilkan promosi ini selama 30 hari">Jangan tampilkan ini</button></div>
 <div class="ary-support-promo-body"><div class="ary-support-promo-symbol" aria-hidden="true">✦</div><div class="ary-support-promo-copy"><h2>Dukung ARYANZZ tetap gratis</h2><p>Bagikan ARYANZZ ke temanmu atau jelajahi marketplace pilihan. Tautan di bawah menuju situs resmi, bukan klaim sponsor atau kerja sama afiliasi.</p></div></div>
 <div class="ary-support-promo-actions"><button type="button" class="ary-support-share" id="arySupportShare">Bagikan ARYANZZ</button><a href="https://shopee.co.id/" target="_blank" rel="noopener noreferrer">Jelajahi Shopee</a><a href="https://www.lazada.co.id/" target="_blank" rel="noopener noreferrer">Jelajahi Lazada</a></div>
 <p class="ary-support-promo-foot" id="arySupportPromoStatus" role="status">Promosi ini dibatasi maksimal sekali setiap 7 hari. Tautan marketplace saat ini bukan tautan afiliasi; tidak ada komisi yang dijanjikan.</p>`;
 (home.querySelector(".v674-download")||hero).after(card);
 const state=read();state.lastShown=now();save(state);
 document.getElementById("arySupportDismiss").addEventListener("click",dismiss);
 document.getElementById("arySupportShare").addEventListener("click",async()=>{
  const url=location.origin+"/",status=document.getElementById("arySupportPromoStatus");
  try{
   if(navigator.share){await navigator.share({title:"ARYANZZ V2",text:"Coba ARYANZZ V2",url});status.textContent="Tautan siap dibagikan.";return}
   await navigator.clipboard.writeText(url);status.textContent="Tautan ARYANZZ disalin. Terima kasih sudah membantu membagikan website ini.";
  }catch(error){
   if(error?.name==="AbortError"){status.textContent="Berbagi dibatalkan.";return}
   status.textContent="Salin tautan ARYANZZ dari bilah alamat browser untuk membagikannya.";
  }
 });
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})();