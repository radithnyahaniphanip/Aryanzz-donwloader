(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const HISTORY_KEYS = ["aryanzz.history.v2", "aryanzz-download-history-v1"];
  const FAVORITE_KEYS = ["aryanzz.favorites.v2", "aryanzz.favorites.v1", "aryanzz-library-favorites-v1"];
  const HISTORY_LIMIT = 50;
  const FAVORITE_LIMIT = 80;

  function readList(keys, limit) {
    const items = [];
    const seen = new Set();
    for (const key of keys) {
      try {
        const value = JSON.parse(localStorage.getItem(key) || "[]");
        if (!Array.isArray(value)) continue;
        for (const raw of value) {
          if (!raw || typeof raw !== "object") continue;
          const item = { ...raw };
          const url = String(item.url || item.link || item.mediaUrl || "").trim();
          const identity = url || String(item.id || item.name || JSON.stringify(item));
          if (!identity || seen.has(identity)) continue;
          seen.add(identity);
          if (url) item.url = url;
          items.push(item);
        }
      } catch {}
    }
    items.sort((a, b) => Number(b.savedAt || b.at || 0) - Number(a.savedAt || a.at || 0));
    return items.slice(0, limit);
  }

  function writeKeys(keys, items) {
    let saved = true;
    for (const key of keys) {
      try { localStorage.setItem(key, JSON.stringify(items)); }
      catch { saved = false; }
    }
    return saved;
  }

  function notifyLibraryChanged() {
    window.dispatchEvent(new Event("aryanzz:history-updated"));
    window.dispatchEvent(new Event("aryanzz:library-updated"));
  }

  function readHistory() { return readList(HISTORY_KEYS, HISTORY_LIMIT); }
  function readFavorites() { return readList(FAVORITE_KEYS, FAVORITE_LIMIT); }

  function saveHistory(item) {
    if (!item || typeof item !== "object") return false;
    const url = safeLink(item.url || item.link || item.mediaUrl);
    if (!url) return false;
    const next = [{ ...item, url, at: Number(item.at || Date.now()) }, ...readHistory().filter(entry => entry.url !== url)].slice(0, HISTORY_LIMIT);
    const saved = writeKeys(HISTORY_KEYS, next);
    renderHistory();
    renderLibrary();
    notifyLibraryChanged();
    return saved;
  }

  function safeLink(value) {
    try {
      const input = String(value || "").trim();
      if (!input) return "";
      const url = new URL(input);
      return (url.protocol === "https:" || url.protocol === "http:")&&!url.username&&!url.password ? url.href : "";
    } catch { return ""; }
  }

  function renderHistory() {
    const box = $("historyBox");
    if (!box) return;
    const history = readHistory();
    box.replaceChildren();
    if (!history.length) { box.hidden = true; return; }
    box.hidden = false;
    const heading = document.createElement("b");
    heading.textContent = "Riwayat unduhan di perangkat ini";
    const list = document.createElement("div");
    list.id = "historyItems";
    history.slice(0, 12).forEach(item => {
      const row = document.createElement("div");
      row.style.cssText = "padding:8px 0;border-bottom:1px solid #263852;overflow-wrap:anywhere";
      const link = document.createElement("a");
      const href = safeLink(item.url);
      link.href = href || "#";
      link.textContent = item.name || item.title || item.url || "Media";
      link.style.color = "#8ec5ff";
      if (href) { link.target = "_blank"; link.rel = "noopener noreferrer"; }
      const small = document.createElement("div");
      small.className = "muted";
      small.textContent = item.at ? new Date(item.at).toLocaleString("id-ID") : "Disimpan di perangkat ini";
      row.append(link, small);
      list.append(row);
    });
    const clear = document.createElement("button");
    clear.id = "clearHistory";
    clear.type = "button";
    clear.className = "tag";
    clear.style.marginTop = "9px";
    clear.textContent = "Hapus riwayat";
    clear.addEventListener("click", () => {
      if (!confirm("Hapus semua riwayat pada perangkat ini?")) return;
      HISTORY_KEYS.forEach(key => { try { localStorage.removeItem(key); } catch {} });
      renderHistory();
      renderLibrary();
      notifyLibraryChanged();
    });
    box.append(heading, list, clear);
  }

  function writeFavorites(items) {
    const normalized = items.slice(0, FAVORITE_LIMIT);
    const saved = writeKeys(FAVORITE_KEYS, normalized);
    renderLibrary();
    notifyLibraryChanged();
    return saved;
  }

  function toggleFavorite(item) {
    if (!item || typeof item !== "object") return false;
    const url = safeLink(item.url || item.link || item.mediaUrl);
    if (!url) return false;
    const current = readFavorites();
    const exists = current.some(saved => saved.url === url);
    writeFavorites(exists ? current.filter(saved => saved.url !== url) : [{ ...item, url, savedAt: Date.now() }, ...current]);
    return !exists;
  }

  function mediaCategory(item) {
    const explicit=String(item.mode||item.type||item.mediaType||"").toLowerCase();
    if(["audio","video","image"].includes(explicit))return explicit;
    if (/^(audio\/|mp3$|m4a$|aac$|wav$|flac$|ogg$|opus$)/.test(explicit)) return "audio";
    if (/^(video\/|mp4$|m4v$|webm$|mov$|mkv$)/.test(explicit)) return "video";
    if (/^(image\/|jpg$|jpeg$|png$|webp$|gif$|avif$)/.test(explicit)) return "image";
    const kind = [item.type,item.mediaType,item.ext,item.name,item.title,item.url].filter(Boolean).join(" ").toLowerCase();
    if (/audio|mp3|m4a|wav|flac|ogg|spotify|soundcloud/.test(kind)) return "audio";
    if (/image|photo|jpg|jpeg|png|webp|gif|pic|picture/.test(kind)) return "image";
    return "video";
  }
  async function copyMediaLink(value) {
    const url=safeLink(value);
    if (!url) return false;
    try { await navigator.clipboard.writeText(url); return true; }
    catch { return false; }
  }

  function renderLibrary() {
    const history = readHistory(), favorites = readFavorites();
    const historyCount = $("aryLibraryHistoryCount"), favoriteCount = $("aryLibraryFavoriteCount");
    const historyBadge = $("aryLibraryHistoryBadge"), favoriteBadge = $("aryLibraryFavoriteBadge");
    if (historyCount) historyCount.textContent = history.length;
    if (favoriteCount) favoriteCount.textContent = favorites.length;
    if (historyBadge) historyBadge.textContent = history.length;
    if (favoriteBadge) favoriteBadge.textContent = favorites.length;

    const query = String($("aryLibrarySearch")?.value || "").trim().toLocaleLowerCase("id-ID");
    const category = String($("aryLibraryMediaFilter")?.value || "all");
    const sort = String($("aryLibrarySort")?.value || "newest");
    const draw = (id, items, kind) => {
      const box = $(id);
      if (!box) return;
      box.replaceChildren();
      const visible = items.filter(item => {
        if (category !== "all" && mediaCategory(item) !== category) return false;
        return !query || [item.name,item.title,item.url,item.platform,item.uploader].some(value => String(value||"").toLocaleLowerCase("id-ID").includes(query));
      }).sort((a,b) => {
        if(sort === "name" || sort === "name-desc") return (sort === "name" ? 1 : -1) * String(a.name||a.title||"").localeCompare(String(b.name||b.title||""),"id");
        const at = Number(a.savedAt||a.at||0), bt = Number(b.savedAt||b.at||0);
        return sort === "oldest" ? at-bt : bt-at;
      });
      const statusId = kind === "history" ? "aryLibraryHistoryResults" : "aryLibraryFavoriteResults";
      let status = $(statusId);
      const heading = box.parentElement?.querySelector(".ary-library-section-head > div");
      if (!status && heading) {
        status = document.createElement("p"); status.id=statusId; status.className="ary-library-result-count";
        status.setAttribute("role","status"); status.setAttribute("aria-live","polite"); heading.append(status);
      }
      if (status) { const message = `${visible.length} dari ${items.length} item`; if (status.textContent !== message) status.textContent=message; }
      if (!visible.length) {
        const empty = document.createElement("div");
        empty.className = "ary-library-empty-state";
        const icon = document.createElement("span");
        icon.className = "ary-library-empty-icon";
        icon.textContent = items.length ? "⌕" : kind === "history" ? "◷" : "♡";
        const title = document.createElement("b");
        title.textContent = items.length ? "Tidak ada hasil yang cocok" : kind === "history" ? "Belum ada riwayat" : "Belum ada favorit";
        const note = document.createElement("small");
        note.textContent = items.length ? "Coba kata kunci lain atau hapus pencarian." : kind === "history" ? "Aktivitas media yang kamu periksa atau unduh akan muncul di sini." : "Tekan ikon bintang pada riwayat untuk menyimpan item favorit.";
        empty.append(icon, title, note);
        box.append(empty);
        return;
      }
      visible.forEach(item => {
        const row = document.createElement("div");
        row.className = "ary-library-item";
        row.dataset.mediaType = mediaCategory(item);
        row.dataset.collection = kind;
        const icon = document.createElement("span");
        icon.className = "ary-library-item-icon";
        const mediaType = mediaCategory(item);
        icon.textContent = mediaType === "audio" ? "♫" : mediaType === "image" ? "▧" : "▶";
        const main = document.createElement("div");
        main.className = "ary-library-item-main";
        const link = document.createElement("a");
        const href = safeLink(item.url);
        link.href = href || "#";
        link.textContent = item.name || item.title || item.url || "Media";
        link.title = item.name || item.title || item.url || "";
        if (href) { link.target = "_blank"; link.rel = "noopener noreferrer"; }
        const meta = document.createElement("small");
        const details = [item.platform || "", item.uploader || item.author || "", item.at ? new Date(item.at).toLocaleString("id-ID") : "Disimpan di perangkat ini"].filter(Boolean);
        meta.textContent = details.join(" · ");
        main.append(link, meta);
        const actions = document.createElement("div");
        actions.className = "ary-library-item-actions";
        const button = (label, title, onClick) => {
          const el = document.createElement("button");
          el.type="button";
          el.className="ary-library-item-action";
          el.title=title;
          el.setAttribute("aria-label",title);
          el.textContent=label;
          el.addEventListener("click",onClick);
          actions.append(el);
          return el;
        };
        if(kind === "history") {
          const selected=favorites.some(saved=>saved.url===item.url);
          button(selected?"★":"☆","Tambah atau hapus favorit",()=>toggleFavorite(item)).setAttribute("aria-pressed",String(selected));
        }
        button("⧉","Salin tautan",async event => {
          const target=event.currentTarget;
          const ok=await copyMediaLink(item.url);
          target.textContent=ok?"✓":"!";
          target.title=ok?"Tautan disalin":"Browser memblokir penyalinan";
          target.setAttribute("aria-label",target.title);if(ok)window.ARYANZZGlassCopySuccess?.(target);
        });
        button("×",kind === "history"?"Hapus satu riwayat":"Hapus dari favorit",()=>{
          if(kind === "history") {
            writeKeys(HISTORY_KEYS,readHistory().filter(entry=>entry.url!==item.url));
            renderHistory();renderLibrary();notifyLibraryChanged();
          } else writeFavorites(readFavorites().filter(entry=>entry.url!==item.url));
        });
        row.append(icon, main, actions);
        box.append(row);
      });
    };
    draw("historyList", history, "history");
    draw("favoriteList", favorites, "favorite");
  }

  function setLibraryTab(tab) {
    const historyActive = tab === "history";
    const historyTab = $("aryLibraryHistoryTab"), favoriteTab = $("aryLibraryFavoriteTab");
    const historyView = $("aryLibraryHistoryView"), favoriteView = $("aryLibraryFavoriteView");
    historyTab?.classList.toggle("active", historyActive);
    favoriteTab?.classList.toggle("active", !historyActive);
    historyTab?.setAttribute("aria-selected", String(historyActive));
    favoriteTab?.setAttribute("aria-selected", String(!historyActive));
    historyView?.classList.toggle("active", historyActive);
    favoriteView?.classList.toggle("active", !historyActive);
    if (historyTab) historyTab.tabIndex=historyActive?0:-1;
    if (favoriteTab) favoriteTab.tabIndex=historyActive?-1:0;
    if (historyView) historyView.hidden = !historyActive;
    if (favoriteView) favoriteView.hidden = historyActive;
  }

  function sanitizeBackupEntries(value,limit) {
    if(!Array.isArray(value))return [];
    return value.slice(0,Math.max(limit,150)).flatMap(item=>{
      if(!item||typeof item!=="object")return [];
      const url=safeLink(item.url||item.link||item.mediaUrl);
      if(!url)return [];
      const clipped=(text,max)=>String(text||"").slice(0,max);
      const at=Number(item.at||item.savedAt||Date.now());
      return [{
        url,
        name:clipped(item.name||item.title,240),
        title:clipped(item.title||item.name,240),
        platform:clipped(item.platform,70),
        uploader:clipped(item.uploader||item.author,120),
        type:clipped(item.mode||item.type||item.mediaType,32),
        ...(item.status==="handoff"?{status:"handoff"}:{}),
        ...(Number.isFinite(Number(item.quality))&&Number(item.quality)>0?{quality:Number(item.quality)}:{}),
        at:Number.isFinite(at)?at:Date.now()
      }];
    }).slice(0,limit);
  }

  function libraryBackupStatus(message) {
    const status=$("aryLibraryBackupStatus");
    if(status)status.textContent=message;
  }

  $("aryLibraryExport")?.addEventListener("click",()=>{
    const content=JSON.stringify({
      format:"aryanzz-library-backup",version:1,createdAt:new Date().toISOString(),
      history:sanitizeBackupEntries(readHistory(),HISTORY_LIMIT),favorites:sanitizeBackupEntries(readFavorites(),FAVORITE_LIMIT)
    },null,2);
    const blob=new Blob([content],{type:"application/json;charset=utf-8"});
    const url=URL.createObjectURL(blob),link=document.createElement("a");
    link.href=url;link.download="ARYANZZ-Pustaka-"+new Date().toISOString().slice(0,10)+".json";
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    libraryBackupStatus("Cadangan Pustaka dibuat dan disimpan melalui browser.");
  });

  $("aryLibraryImport")?.addEventListener("change",async event=>{
    const file=event.target?.files?.[0];
    if(!file)return;
    try{
      if(file.size>2*1024*1024)throw new Error("Cadangan maksimal 2 MB.");
      const data=JSON.parse(await file.text());
      if(data?.format!=="aryanzz-library-backup"||Number(data.version)!==1||!Array.isArray(data.history)||!Array.isArray(data.favorites))throw new Error("Format cadangan ARYANZZ tidak valid.");
      const importedHistory=sanitizeBackupEntries(data.history,HISTORY_LIMIT);
      const importedFavorites=sanitizeBackupEntries(data.favorites,FAVORITE_LIMIT);
      const merge=(a,b,limit)=>{
        const seen=new Set();
        return [...a,...b].filter(item=>{
          const key=String(item.url||"");
          if(!key||seen.has(key))return false;
          seen.add(key);return true;
        }).slice(0,limit);
      };
      const history=merge(readHistory(),importedHistory,HISTORY_LIMIT);
      const favorites=merge(readFavorites(),importedFavorites,FAVORITE_LIMIT);
      if(!writeKeys(HISTORY_KEYS,history)||!writeKeys(FAVORITE_KEYS,favorites))throw new Error("Penyimpanan browser penuh atau tidak tersedia.");
      renderHistory();renderLibrary();notifyLibraryChanged();
      libraryBackupStatus("Berhasil memulihkan "+importedHistory.length+" riwayat dan "+importedFavorites.length+" favorit. Data lama tetap dipertahankan.");
    }catch(error){
      libraryBackupStatus("Cadangan gagal dipulihkan: "+String(error?.message||error));
    }finally{event.target.value="";}
  });

  const sortPicker=$("aryLibrarySort");
  if(sortPicker && !sortPicker.querySelector('option[value="name-desc"]')) {const option=document.createElement("option");option.value="name-desc";option.textContent="Nama Z–A";sortPicker.append(option);}
  for(const tabId of ["aryLibraryHistoryTab","aryLibraryFavoriteTab"]){
    $(tabId)?.addEventListener("keydown",event=>{
      if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
      event.preventDefault();
      const tab=event.key==="Home"?"history":event.key==="End"?"favorite":tabId==="aryLibraryHistoryTab"?"favorite":"history";
      setLibraryTab(tab);$(tab==="history"?"aryLibraryHistoryTab":"aryLibraryFavoriteTab")?.focus();
    });
  }
  setLibraryTab("history");
  $("aryLibraryHistoryTab")?.addEventListener("click", () => setLibraryTab("history"));
  $("aryLibraryFavoriteTab")?.addEventListener("click", () => setLibraryTab("favorite"));
  $("aryLibrarySearch")?.addEventListener("input", renderLibrary);
  // Mobile Chromium may replace native select controls while opening its picker.
  // Keep the direct listeners and delegate as a fallback so the visible control
  // always refreshes the filtered list after a selection.
  const rerenderLibraryFilters = event => {
    if (event?.target?.matches?.("#aryLibraryMediaFilter,#aryLibrarySort")) renderLibrary();
  };
  ["aryLibraryMediaFilter","aryLibrarySort"].forEach(id => {
    $(id)?.addEventListener("input", renderLibrary);
    $(id)?.addEventListener("change", renderLibrary);
  });
  document.addEventListener("input", rerenderLibraryFilters);
  document.addEventListener("change", rerenderLibraryFilters);
  $("aryLibraryClearSearch")?.addEventListener("click",()=>{
    if($("aryLibrarySearch"))$("aryLibrarySearch").value="";
    if($("aryLibraryMediaFilter"))$("aryLibraryMediaFilter").value="all";
    if($("aryLibrarySort"))$("aryLibrarySort").value="newest";
    renderLibrary();$("aryLibrarySearch")?.focus();
  });
  $("clearHistoryV2")?.addEventListener("click", () => {
    if (!confirm("Hapus semua riwayat pada perangkat ini?")) return;
    HISTORY_KEYS.forEach(key => { try { localStorage.removeItem(key); } catch {} });
    renderHistory();
    renderLibrary();
    notifyLibraryChanged();
  });
  $("clearFavoritesV2")?.addEventListener("click", () => {
    if (!confirm("Hapus semua favorit pada perangkat ini?")) return;
    ["aryanzz.favorites.v2", "aryanzz.favorites.v1", "aryanzz-library-favorites-v1"].forEach(key => { try { localStorage.removeItem(key); } catch {} });
    renderLibrary();
    notifyLibraryChanged();
  });

  // Same-tab writers do not produce a StorageEvent. Refresh after the actual
  // downloader changes history/favorites and when users return to Pustaka.
  const refreshLocal=()=>{renderHistory();renderLibrary();};
  window.addEventListener("aryanzz:history-updated",refreshLocal);
  document.addEventListener("aryanzz:panel-opened",event=>{if(event.detail?.panelId==="history")refreshLocal();});
  window.addEventListener("storage", event => {
    if (!event.key || [...HISTORY_KEYS, ...FAVORITE_KEYS].includes(event.key)) {
      renderHistory();
      renderLibrary();
    }
  });

  window.ARYANZZLibrary = Object.freeze({ saveHistory, toggleFavorite, renderHistory, renderLibrary, readHistory, readFavorites });
  renderHistory();
  renderLibrary();
  if(document.documentElement)document.documentElement.dataset.aryLibraryRuntime="ready";
})();