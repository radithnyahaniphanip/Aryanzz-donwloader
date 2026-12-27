/* ARYANZZ V92.3 — owner profile reads the same profile store as Profile Studio */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const KEY = "aryanzz.owner.links.v28";
  const PROFILE_KEY = "aryanzz.profile.info.v25";
  const DESIGN_KEY = "aryanzz.profile.design.v25";
  const DEFAULTS = {
    whatsapp: "https://wa.me/6283163637190",
    github: "https://github.com/radithnyahaniphanip",
    tiktok: "https://www.tiktok.com/@azazeuu?_r=1&_t=ZS-9B2FU0QemSi",
    youtube: "https://www.youtube.com/@aryanz2855"
  };
  const safeRead = (key, fallback) => {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "null");
      return value && typeof value === "object" ? value : fallback;
    } catch { return fallback; }
  };
  // Client-side presentation only: the server still authorizes every moderation request.
  const verifiedOwner=()=>{const user=window.aryanzzAuthUser;return window.aryanzzIsDeveloper===true&&!!user&&!user.guest&&!user.localOnly&&String(user.role||"").toLowerCase()!=="guest";};
  function validLink(raw) {
    if (!raw) return "";
    try {
      const u = new URL(String(raw));
      return ["http:", "https:"].includes(u.protocol)&&!u.username&&!u.password ? u.href : "";
    } catch { return ""; }
  }
  function validImage(raw) {
    return typeof raw === "string" && /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(raw) ? raw : "";
  }
  function linksRead() {
    if(!verifiedOwner())return {...DEFAULTS};
    const stored = safeRead(KEY, {});
    const hasSavedWhatsapp = Object.prototype.hasOwnProperty.call(stored, "whatsapp");
    const savedWhatsapp = validLink(stored.whatsapp);
    // Replace only the known legacy number; preserve an intentionally cleared link.
    if (hasSavedWhatsapp && savedWhatsapp.includes("6282110767071")) {
      stored.whatsapp = DEFAULTS.whatsapp;
      try { localStorage.setItem(KEY, JSON.stringify(stored)); } catch {}
    }
    return Object.fromEntries(Object.keys(DEFAULTS).map(key => [
      key, Object.prototype.hasOwnProperty.call(stored,key) ? validLink(stored[key]) : DEFAULTS[key]
    ]));
  }
  function renderLinks() {
    const links = linksRead();
    const fields = {
      whatsapp: "ownerWhatsappUrl",
      github: "ownerGithubUrl",
      tiktok: "ownerTiktokUrl",
      youtube: "ownerYoutubeUrl"
    };
    Object.entries(fields).forEach(([key, id]) => {
      const input = $(id);
      if (input && document.activeElement !== input) input.value = links[key] || "";
    });
    document.querySelectorAll("[data-owner-link]").forEach(card => {
      const key = card.dataset.ownerLink;
      const href = validLink(links[key]);
      const action = card.querySelector(".owner-social-action");
      if (href) {
        card.href = href;
        card.target = "_blank";
        card.rel = "noopener noreferrer";
        card.classList.remove("is-unset");
        card.setAttribute("aria-disabled", "false");
        if (action) {
          action.textContent = key === "whatsapp"
            ? "Chat WhatsApp"
            : ({github:"Kunjungi GitHub",tiktok:"Follow di TikTok",youtube:"Kunjungi Kanal YouTube"})[key] || "Buka tautan";
        }
      } else {
        card.removeAttribute("href");
        card.removeAttribute("target");
        card.classList.add("is-unset");
        card.setAttribute("aria-disabled", "true");
        if (action) action.textContent = "Tautan belum diatur";
      }
    });
  }
  function renderOwnerProfile() {
    const owner=verifiedOwner();
    // Never label a visitor's local profile, avatar, bio or history as the public creator.
    const profile = owner?safeRead(PROFILE_KEY, safeRead("aryanzz.profile.v2", {})):{};
    const design = owner?safeRead(DESIGN_KEY, {}):{};
    const name = String(profile.name || "").trim() || "ARYANZZ";
    const bio = String(profile.bio || "").trim() || "Merancang, membangun, dan mengembangkan ekosistem digital ARYANZZ.";
    const nameNode = $("ownerName"), bioNode = $("ownerBio"), avatar = $("ownerAvatar"), cover = $("ownerCover");
    const developerBadge = $("ownerDeveloperBadge");
    if (developerBadge) {
      developerBadge.textContent = "♛ DEVELOPER WEBSITE";
      developerBadge.setAttribute("aria-label", "Developer Website · Pemilik ARYANZZ");
    }
    if (nameNode) nameNode.textContent = name;
    if (bioNode) bioNode.textContent = bio;
    const avatarData = validImage(design.avatar) || validImage(profile.photo);
    const bannerData = validImage(design.banner);
    if (avatar) {
      avatar.dataset.customArtwork = avatarData ? "yes" : "no";
      avatar.textContent = avatarData ? "" : (name.charAt(0) || "A").toUpperCase();
      avatar.style.backgroundImage = avatarData ? 'url("' + avatarData + '")' : "none";
      avatar.style.backgroundSize = "cover";
      avatar.style.backgroundPosition = "center";
    }
    if (cover) {
      cover.dataset.customArtwork = bannerData ? "yes" : "no";
      cover.style.backgroundImage = bannerData ? 'linear-gradient(120deg,rgba(45,59,51,.10),rgba(45,59,51,.22)),url("' + bannerData + '")' : "none";
      cover.style.backgroundSize = "cover";
      cover.style.backgroundPosition = "center";
    }
    const history = owner?safeRead("aryanzz.history.v2", safeRead("aryanzz-download-history-v1", [])):[];
    const historyCount=$("ownerHistoryCount");
    if(historyCount){historyCount.textContent=owner?(Array.isArray(history)?String(history.length):"0"):"—";historyCount.parentElement.hidden=!owner;}
    for(const id of ["ownerLinkEditor","securityCenter","ownerEditProfile"])if($(id))$(id).hidden=!owner;
    if ($("ownerToolsCount")) $("ownerToolsCount").textContent = document.querySelectorAll("#allTools .tool").length;
    if ($("ownerYear")) $("ownerYear").textContent = new Date().getFullYear();
  }
  function saveLinks() {
    if(!verifiedOwner())return;
    const values = {
      whatsapp: $("ownerWhatsappUrl")?.value.trim() || "",
      github: $("ownerGithubUrl")?.value.trim() || "",
      tiktok: $("ownerTiktokUrl")?.value.trim() || "",
      youtube: $("ownerYoutubeUrl")?.value.trim() || ""
    };
    for (const [key, value] of Object.entries(values)) {
      if (value && !validLink(value)) {
        const input = ({whatsapp:"ownerWhatsappUrl",github:"ownerGithubUrl",tiktok:"ownerTiktokUrl",youtube:"ownerYoutubeUrl"})[key];
        $(input)?.focus();
        alert("Tautan " + key + " harus berupa URL lengkap yang diawali https:// atau http://.");
        return;
      }
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(values));
      renderLinks();
      alert("Tautan sosial berhasil diperbarui.");
    } catch {
      alert("Penyimpanan browser penuh atau tidak tersedia. Kosongkan ruang lalu coba lagi.");
    }
  }
  async function initSecurityCenter() {
    const root = $("securityCenter");
    if (!root) return;
    const state = $("securityCenterState");
    const refresh = $("securityCenterRefresh");
    const draw = async () => {
      if(!verifiedOwner())return;
      if (refresh) refresh.disabled = true;
      try {
        const response = await fetch("/api/security/status", { cache: "no-store", headers: { accept: "application/json" } });
        const data = await response.json();
        if (!response.ok || data?.security?.active !== true) throw new Error("Status belum dapat diverifikasi");
        const events = data.security.events || {};
        const set = (id, value) => { const node = $(id); if (node) node.textContent = String(Number(value) || 0); };
        set("securityBlockedOrigin", events.blockedOrigin);
        set("securityRateLimited", events.rateLimited);
        set("securityOversized", events.oversizedRequest);
        set("securityMethods", events.blockedMethod);
        if (state) { state.textContent = "● Perlindungan Worker aktif"; state.classList.add("is-active"); state.classList.remove("is-warning"); }
      } catch {
        if (state) { state.textContent = "Status keamanan belum dapat diverifikasi"; state.classList.add("is-warning"); state.classList.remove("is-active"); }
      } finally {
        if (refresh) refresh.disabled = false;
      }
    };
    refresh?.addEventListener("click", draw);
    const banStatus=$("ownerBanStatus"),banId=$("ownerBanAccountId"),banReason=$("ownerBanReason");
    async function moderate(action){
      if(!verifiedOwner())return;
      const userId=String(banId?.value||"").trim().toUpperCase();
      if(!/^ARY-[A-Z0-9]{10}$/.test(userId)){if(banStatus)banStatus.textContent="Masukkan ID akun yang valid.";return;}
      const reason=String(banReason?.value||"").trim();
      if(action==="ban"&&reason.length<8){if(banStatus)banStatus.textContent="Alasan minimal 8 karakter.";return;}
      const button=$(action==="ban"?"ownerBanSubmit":"ownerUnbanSubmit");
      if(button)button.disabled=true;
      if(banStatus){banStatus.textContent="Memproses permintaan...";banStatus.dataset.error="";}
      try{
        const response=await fetch("/api/auth/admin/"+action,{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json","accept":"application/json"},body:JSON.stringify({userId,reason})});
        const result=await response.json().catch(()=>({}));
        if(!response.ok||!result.ok)throw new Error(result.error||"Permintaan moderasi ditolak.");
        if(banStatus)banStatus.textContent=result.message||"Berhasil.";
        if(action==="ban"&&banReason)banReason.value="";
      }catch(error){if(banStatus){banStatus.textContent=error.message;banStatus.dataset.error="1";}}
      finally{if(button)button.disabled=false;}
    }
    $("ownerBanSubmit")?.addEventListener("click",()=>moderate("ban"));
    $("ownerUnbanSubmit")?.addEventListener("click",()=>moderate("unban"));
    window.addEventListener("aryanzz:auth-change",()=>{if(verifiedOwner())void draw();});
    if(verifiedOwner())void draw();
  }
  function initMembersDashboard(){
    const panel=$("members"),admin=$("aryMembersAdmin"),rows=$("aryMembersRows");
    if(!panel||!admin||!rows)return;
    const state=$("aryVisitorConsentState"),status=$("aryMembersStatus"),filter=$("aryMembersFilter");
    const nextButton=$("aryMembersNext"),notice=$("aryMembersAccessNotice");
    const storageKey="aryanzz.visitor-device-consent.v1";
    let loaded=[],nextOffset=0,pending=false;
    const getConsent=()=>{try{return localStorage.getItem(storageKey)||"";}catch{return "";}};
    const saveConsent=value=>{try{localStorage.setItem(storageKey,value);}catch{}};
    const allowButton=$("aryVisitorConsentAllow"),revokeButton=$("aryVisitorConsentRevoke"),retryButton=$("aryVisitorConsentRetry");
    let consentQueue=Promise.resolve(),consentGeneration=0;
    const showConsent=()=>{
      const choice=getConsent();
      allowButton?.setAttribute("aria-pressed",String(choice==="allow"));
      revokeButton?.setAttribute("aria-pressed",String(choice==="revoke"));
      if(state)state.textContent=choice==="allow"?"Izin dipilih. Menunggu sinkronisasi.":choice==="revoke"?"Statistik perangkat tidak diizinkan.":"Belum memberi izin. Statistik perangkat tidak dikirim.";
    };
    function sendConsent(consent,manual=false){
      if(manual){saveConsent(consent?"allow":"revoke");showConsent();}
      const generation=++consentGeneration;
      if(retryButton)retryButton.hidden=true;
      if(state)state.textContent=consent?"Menyinkronkan izin perangkat…":"Menyinkronkan pencabutan izin…";
      // Wait for the shared identity initialization. Serialize consent writes so
      // a slow allow response can never overwrite a subsequent revoke choice.
      const run=async()=>{
        try{
          await window.aryanzzAuthReady;
          await window.aryanzzGuestReady;
          if(generation!==consentGeneration)return;
          let deviceModel="";
          if(consent&&navigator.userAgentData?.getHighEntropyValues){
            try{const hints=await navigator.userAgentData.getHighEntropyValues(["model"]);deviceModel=String(hints?.model||"").slice(0,50);}catch{}
          }
          if(generation!==consentGeneration)return;
          const perform=()=>fetch("/api/auth/visitor-device",{
            method:"POST",credentials:"same-origin",cache:"no-store",headers:{"content-type":"application/json"},
            body:JSON.stringify({consent,deviceModel}),signal:AbortSignal.timeout(12000)});
          let result=await perform();
          if(result.status===401&&generation===consentGeneration){
            // Use the canonical guest bootstrap rather than racing the auth
            // initializer or discarding its errors. Never invent a cookie.
            const restored=await window.ARYANZZGuestAccess?.restoreGuest?.();
            if(!restored?.ok)throw Error("Sesi belum tersambung.");
            if(generation!==consentGeneration)return;
            result=await perform();
          }
          const data=await result.json().catch(()=>({}));
          if(!result.ok||!data.ok)throw Error("Sinkronisasi server belum berhasil.");
          if(generation!==consentGeneration)return;
          if(state)state.textContent=consent?"Izin aktif · statistik perangkat tersinkron.":"Izin dicabut · catatan perangkat dihapus.";
        }catch{
          if(generation!==consentGeneration)return;
          if(state)state.textContent=consent?"Izin tersimpan di perangkat. Sinkronisasi belum berhasil.":"Izin tidak diberikan. Penghapusan catatan server belum terverifikasi.";
          if(retryButton)retryButton.hidden=false;
        }
      };
      consentQueue=consentQueue.then(run,run);
      return consentQueue;
    }
    const shortDate=value=>{
      const n=Number(value||0);return n>0?new Date(n).toLocaleString("id-ID",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}):"Belum ada kunjungan";
    };
    function renderRows(){
      rows.replaceChildren();
      const term=String(filter?.value||"").trim().toLowerCase();
      const selected=loaded.filter(v=>[v.id,v.name,v.role,v.plan,v.deviceType,v.operatingSystem,v.browser,v.model]
        .some(field=>String(field||"").toLowerCase().includes(term)));
      if(!selected.length){
        const tr=document.createElement("tr"),td=document.createElement("td");
        td.colSpan=6;td.textContent=term?"Tidak ada hasil pada akun yang telah dimuat.":"Belum ada akun yang tercatat.";tr.append(td);rows.append(tr);return;
      }
      for(const visitor of selected){
        const row=document.createElement("tr");
        const device=[visitor.deviceType,visitor.operatingSystem,visitor.model].filter(Boolean).join(" · ");
        const cells=[
          visitor.id+(visitor.role!=="guest"&&visitor.name?" · "+visitor.name:""),
          visitor.role==="guest"?"Pengunjung":"Anggota",
          visitor.plan||"free",device||"Belum tersedia",visitor.browser||"Tidak diketahui",shortDate(visitor.lastSeen)
        ];
        cells.forEach((text,index)=>{const cell=document.createElement("td");cell.textContent=text;
          if(index===0)cell.className="ary-members-visitor-id";row.append(cell);});
        rows.append(row);
      }
    }
    function clearAdmin(){
      loaded=[];nextOffset=0;rows.replaceChildren();admin.hidden=true;if(notice)notice.hidden=false;
      for(const id of ["aryMembersTotal","aryMembersGuests","aryMembersAccounts","aryMembersActive24","aryMembersActive7","aryMembersDevices","aryMembersDeviceBreakdown","aryMembersStatus"])if($(id))$(id).textContent="—";
    }
    async function loadAdmin(reset=false){
      if(!verifiedOwner()){clearAdmin();return;}
      const requestOwner=String(window.aryanzzAuthUser?.id||"");
      if(pending)return;
      const offset=reset?0:nextOffset;
      if(offset===null)return;
      pending=true;const reload=$("aryMembersRefresh");
      if(reload)reload.disabled=true;
      try{
        const response=await fetch("/api/auth/admin/visitors?offset="+encodeURIComponent(offset),{credentials:"same-origin",cache:"no-store",headers:{accept:"application/json"}});
        const data=await response.json().catch(()=>({}));
        if(!verifiedOwner()||String(window.aryanzzAuthUser?.id||"")!==requestOwner||response.status===401||response.status===403){clearAdmin();return;}
        if(!response.ok||!data.ok)throw Error(data.error||"Statistik belum tersedia.");
        admin.hidden=false;if(notice)notice.hidden=true;
        const security=$("securityCenter");if(security)security.hidden=false;
        const summary=data.counts||{};
        for(const [id,key] of [["aryMembersTotal","total"],["aryMembersGuests","guests"],["aryMembersAccounts","members"],["aryMembersActive24","active24"],["aryMembersActive7","active7"],["aryMembersDevices","trackedDevices"]]){
          const node=$(id);if(node)node.textContent=Number(summary[key]||0).toLocaleString("id-ID");
        }
        const breakdown=$("aryMembersDeviceBreakdown");
        if(breakdown)breakdown.textContent=(data.byDevice||[]).length?
          data.byDevice.map(v=>v.name+": "+Number(v.devices||0).toLocaleString("id-ID")).join(" · "):
          "Belum ada perangkat yang memberikan izin.";
        loaded=reset?data.visitors||[]:[...loaded,...(data.visitors||[])];
        nextOffset=data.nextOffset??null;
        if(nextButton)nextButton.hidden=nextOffset===null;
        renderRows();
        if(status)status.textContent="Memuat "+loaded.length+" akun terbaru dari "+Number(summary.total||0).toLocaleString("id-ID")+" ID. Hanya Admin yang dapat membaca daftar ini.";
      }catch(error){if(status)status.textContent="Dashboard gagal dimuat: "+error.message;}
      finally{pending=false;if(reload)reload.disabled=false;}
    }
    $("aryVisitorConsentAllow")?.addEventListener("click",()=>void sendConsent(true,true));
    $("aryVisitorConsentRevoke")?.addEventListener("click",()=>void sendConsent(false,true));
    retryButton?.addEventListener("click",()=>{const choice=getConsent();if(choice)void sendConsent(choice==="allow",false);});
    $("aryMembersRefresh")?.addEventListener("click",()=>void loadAdmin(true));
    nextButton?.addEventListener("click",()=>void loadAdmin(false));
    filter?.addEventListener("input",renderRows);
    document.addEventListener("click",event=>{
      if(event.target?.closest?.('[data-panel="members"]'))void loadAdmin(true);
    });
    window.addEventListener("aryanzz:auth-change",()=>{if(!verifiedOwner())clearAdmin();else if(panel.classList.contains("active"))void loadAdmin(true);});
    document.addEventListener("aryanzz:panel-opened",event=>{if(event.detail?.panelId==="members")void loadAdmin(true);});
    showConsent();
    if(getConsent()==="allow")void sendConsent(true,false);
    else if(getConsent()==="revoke")void sendConsent(false,false);
    void loadAdmin(true);
  }
  function init() {
    if (!$("owner")) return;
    renderOwnerProfile();
    renderLinks();
    initSecurityCenter();
    initMembersDashboard();
    $("ownerLinksSave")?.addEventListener("click", saveLinks);
    document.querySelectorAll("#owner .ary-owner2-social-card").forEach(card=>{
      card.addEventListener("click",()=>{
        if(card.getAttribute("aria-disabled")==="true"||!card.href)return;
        card.classList.remove("ary-social-activated");
        void card.offsetWidth;
        card.classList.add("ary-social-activated");
        window.setTimeout(()=>card.classList.remove("ary-social-activated"),1100);
      });
    });
    $("ownerEditProfile")?.addEventListener("click", () => window.aryanzzShowPanel?.("profile"));
    window.addEventListener("storage", event => {
      if (!event.key || [PROFILE_KEY, DESIGN_KEY, "aryanzz.profile.v2", "aryanzz.history.v2", "aryanzz-download-history-v1"].includes(event.key)) renderOwnerProfile();
      if (!event.key || event.key === KEY) renderLinks();
    });
    window.addEventListener("aryanzz:auth-change",()=>{renderOwnerProfile();renderLinks();});
    window.addEventListener("aryanzz:profile-assets-updated", renderOwnerProfile);
    window.addEventListener("aryanzz:history-updated", renderOwnerProfile);
    if(document.documentElement)document.documentElement.dataset.aryOwnerRuntime="ready";
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
