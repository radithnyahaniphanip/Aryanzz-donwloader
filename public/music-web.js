(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const AUDIO = $("audioPlayer");
  const STORE = {
    favorites: "aryanzz.music.web.favorites.v1",
    playlists: "aryanzz.music.web.playlists.v1",
    history: "aryanzz.music.web.history.v1"
  };
  const state = {
    view: "discover",
    results: [],
    queue: [],
    current: null,
    currentIndex: -1,
    favorites: readStore(STORE.favorites, []),
    playlists: readStore(STORE.playlists, {}),
    history: readStore(STORE.history, []),
    repeat: false,
    shuffle: false,
    lyrics: [],
    lyricMode: "none",
    activeLyricIndex: -1,
    toastTimer: 0,
    searchGeneration: 0,
    playbackGeneration: 0,
    failedPlaybackKeys: new Set(),
    sleepTimerId: 0,
    sleepAtEnd: false,
    eqContext: null,
    eqSource: null,
    eqFilters: null,
    eqPreset: "flat"
  };

  function readStore(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "null");
      return value == null ? fallback : value;
    } catch { return fallback; }
  }
  function writeStore(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch { toast("Penyimpanan lokal penuh atau tidak tersedia."); }
  }
  function text(value, limit = 220) {
    return String(value == null ? "" : value).replace(/\s+/g, " ").trim().slice(0, limit);
  }
  function secureUrl(value) {
    try {
      const url = new URL(String(value || ""));
      if (url.protocol !== "https:" || url.username || url.password) return "";
      return url.href;
    } catch { return ""; }
  }
  function safeStreamUrl(value, local = false) {
    const raw = String(value || "");
    if (local && raw.startsWith("blob:")) return raw;
    return secureUrl(raw);
  }
  function encode(value) { return encodeURIComponent(String(value || "")); }
  function timeLabel(seconds) {
    const n = Number(seconds);
    if (!Number.isFinite(n) || n < 0) return "0:00";
    const whole = Math.floor(n);
    return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
  }
  function toast(message) {
    const box = $("toast");
    box.textContent = text(message, 220);
    box.classList.add("is-visible");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => box.classList.remove("is-visible"), 2600);
  }
  async function fetchJson(url, options = {}, timeout = 14000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers: { accept: "application/json", ...(options.headers || {}) },
        cache: "no-store"
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      return await response.json();
    } finally { clearTimeout(timer); }
  }
  function displayArtist(data) {
    const artist = text(data.artist || data.creator || data.channel || "", 160);
    if (!artist || /^(audius|openverse|internet archive|wikimedia commons|apple music|spotify|youtube)(?: official player)?$/i.test(artist)) {
      return "Artis tidak diketahui";
    }
    return artist;
  }
  function makeTrack(data) {
    return {
      id: text(data.id || data.url || data.title, 160),
      title: text(data.title || "Untitled", 180),
      artist: displayArtist(data),
      artwork: secureUrl(data.artwork || data.thumbnail || ""),
      source: text(data.source || "unknown", 32),
      provider: text(data.provider || data.source || "Music source", 80),
      streamUrl: safeStreamUrl(data.streamUrl || "", Boolean(data.local)),
      sourceUrl: secureUrl(data.sourceUrl || data.url || ""),
      embedUrl: secureUrl(data.embedUrl || ""),
      duration: Math.max(0, Number(data.duration) || 0),
      license: text(data.license || "", 90),
      licenseUrl: secureUrl(data.licenseUrl || ""),
      attribution: text(data.attribution || "", 500),
      playable: Boolean(data.streamUrl || data.embedUrl),
      kind: text(data.kind || "track", 30),
      local: Boolean(data.local)
    };
  }
  function trackKey(track) { return track.source + ":" + track.id; }
  function normalizeTrackMatch(value) {
    return text(value, 180).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\b(?:feat(?:uring)?|ft)\.?\b.*$/g, " ")
      .replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
  }
  function isPreviewDuration(seconds) {
    const duration = Number(seconds) || 0;
    return duration > 0 && duration <= 30;
  }
  function exactPlayableAlternative(requested, candidate) {
    if (!requested || !candidate || trackKey(requested) === trackKey(candidate)
        || !candidate.streamUrl || candidate.local || isPreviewDuration(candidate.duration)) return false;
    const wantedTitle = normalizeTrackMatch(requested.title);
    const candidateTitle = normalizeTrackMatch(candidate.title);
    const wantedArtist = normalizeTrackMatch(requested.artist);
    const candidateArtist = normalizeTrackMatch(candidate.artist);
    if (!wantedTitle || wantedTitle !== candidateTitle || !wantedArtist || !candidateArtist
        || wantedArtist === "unknown artist" || candidateArtist === "unknown artist") return false;
    return wantedArtist === candidateArtist
      || wantedArtist.includes(candidateArtist)
      || candidateArtist.includes(wantedArtist);
  }
  function isFavorite(track) {
    return state.favorites.some(item => trackKey(item) === trackKey(track));
  }
  function safeYouTubeId(raw) {
    try {
      const url = new URL(String(raw || ""));
      const host = url.hostname.toLowerCase();
      if (host === "youtu.be" || host === "www.youtu.be") return url.pathname.split("/").filter(Boolean)[0] || "";
      if (!["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"].includes(host)) return "";
      if (url.pathname === "/watch") return url.searchParams.get("v") || "";
      const parts = url.pathname.split("/").filter(Boolean);
      if (["embed", "shorts", "live"].includes(parts[0])) return parts[1] || "";
      return "";
    } catch { return ""; }
  }
  function allowedLicense(code, licenseUrl) {
    const value = String(code || "").toLowerCase().replace(/[^a-z0-9-]/g, "");
    const url = String(licenseUrl || "").toLowerCase();
    if (value === "cc0" || value === "publicdomain" || value === "public-domain") return true;
    if (value === "by" || value === "ccby" || value === "by-sa" || value === "ccby-sa") return true;
    return /creativecommons\.org\/licenses\/by(?:-sa)?\/|creativecommons\.org\/publicdomain\//.test(url)
      && !/by-nc|by-nd|non.?commercial|no.?derivatives/.test(url);
  }
  function isArchiveLicense(value) {
    const url = String(value || "").toLowerCase();
    return /creativecommons\.org\/licenses\/by\/|creativecommons\.org\/licenses\/by-sa\/|creativecommons\.org\/publicdomain\//.test(url)
      && !/by-nc|by-nd/.test(url);
  }
  function stripHtml(value) {
    return text(String(value || "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " "), 400);
  }

  async function searchAudius(query, trending = false) {
    const path = trending ? "/tracks/trending?limit=18" : "/tracks/search?query=" + encode(query) + "&limit=24&sort_method=relevant";
    const hosts = ["https://api.audius.co/v1", "https://discoveryprovider.audius.co/v1"];
    let lastError;
    for (const host of hosts) {
      try {
        const payload = await fetchJson(host + path + (path.includes("?") ? "&" : "?") + "app_name=ARYANZZMusic");
        const rows = Array.isArray(payload.data) ? payload.data : [];
        const tracks = rows.filter(item => item && item.id && item.is_streamable !== false
          && Number(item.duration) > 30)
          .map(item => {
            const art = item.artwork || {};
            const artwork = art._480x480 || art["480x480"] || art._150x150 || "";
            const streamUrl = host + "/tracks/" + encode(item.id) + "/stream?app_name=ARYANZZMusic";
            return makeTrack({
              id: item.id, title: item.title, artist: item.user && (item.user.name || item.user.handle) || item.artist,
              artwork, streamUrl, sourceUrl: item.permalink ? (String(item.permalink).startsWith("http") ? item.permalink : "https://audius.co" + item.permalink) : "",
              duration: item.duration, source: "audius", provider: "Audius"
            });
          });
        if (tracks.length) return tracks;
      } catch (error) { lastError = error; }
    }
    if (lastError) throw lastError;
    return [];
  }

  async function searchOpenverse(query, sourceFilter = "") {
    const params = new URLSearchParams({ q: String(query || ""), category: "music", filter_dead: "true", page_size: "16" });
    if (sourceFilter) params.set("source", sourceFilter);
    const url = "https://api.openverse.org/v1/audio/?" + params.toString();
    const payload = await fetchJson(url);
    const rows = Array.isArray(payload.results) ? payload.results : [];
    return rows.flatMap(item => {
      const duration = Number(item.duration) || 0;
      if (duration > 0 && duration <= 30) return [];
      const media = secureUrl(item.url);
      const landing = secureUrl(item.foreign_landing_url);
      const licenseUrl = secureUrl(item.license_url);
      const license = text(item.license, 40);
      if (!media || !landing || !licenseUrl || !allowedLicense(license, licenseUrl)) return [];
      return [makeTrack({
        id: item.id, title: item.title, artist: item.creator, artwork: item.thumbnail, streamUrl: media,
        sourceUrl: landing, source: "openverse", provider: item.provider || item.source || "Openverse",
        duration: Number(item.duration) || 0, license: (license.toUpperCase() + (item.license_version ? " " + item.license_version : "")),
        licenseUrl, attribution: item.attribution
      })];
    });
  }

  async function searchArchive(query) {
    const clean = text(query, 100).replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim();
    if (!clean) return [];
    const lucene = "mediatype:audio AND licenseurl:http* AND (title:\"" + clean + "\" OR creator:\"" + clean + "\" OR subject:\"" + clean + "\")";
    const address = "https://archive.org/advancedsearch.php?q=" + encode(lucene)
      + "&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=creator&fl%5B%5D=licenseurl&fl%5B%5D=access-restricted-item&rows=8&page=1&output=json";
    const payload = await fetchJson(address, {}, 18000);
    const docs = payload.response && Array.isArray(payload.response.docs) ? payload.response.docs : [];
    const candidates = docs.filter(doc => doc && doc.identifier && isArchiveLicense(Array.isArray(doc.licenseurl) ? doc.licenseurl[0] : doc.licenseurl)
      && String(doc["access-restricted-item"] || "").toLowerCase() !== "true").slice(0, 6);
    const rows = await Promise.allSettled(candidates.map(async doc => {
      const id = String(doc.identifier);
      const metadata = await fetchJson("https://archive.org/metadata/" + encode(id) + "/files?start=0&count=80", {}, 16000);
      const files = Array.isArray(metadata.result) ? metadata.result : Array.isArray(metadata.files) ? metadata.files : [];
      const playable = files.find(file => {
        const name = String(file.name || "").toLowerCase();
        const format = String(file.format || "").toLowerCase();
        return /\.(mp3|m4a|ogg|oga|opus|flac|wav)$/i.test(name)
          && !/sample|preview|thumbnail|spectrogram/.test(name)
          && !(Number(file.length) > 0 && Number(file.length) <= 30)
          && !/metadata|archive bit torrent/.test(format);
      });
      if (!playable || !playable.name) return null;
      const licenseUrl = secureUrl(Array.isArray(doc.licenseurl) ? doc.licenseurl[0] : doc.licenseurl);
      return makeTrack({
        id: id + ":" + playable.name, title: doc.title, artist: Array.isArray(doc.creator) ? doc.creator[0] : doc.creator,
        artwork: "https://archive.org/services/img/" + encode(id),
        streamUrl: "https://archive.org/download/" + encode(id) + "/" + encode(playable.name),
        sourceUrl: "https://archive.org/details/" + encode(id), source: "archive", provider: "Internet Archive",
        duration: Number(playable.length) || 0, license: "Open license", licenseUrl,
        attribution: text(doc.title) + " — " + text(Array.isArray(doc.creator) ? doc.creator[0] : doc.creator) + ". Source: Internet Archive."
      });
    }));
    return rows.filter(item => item.status === "fulfilled" && item.value).map(item => item.value);
  }

  async function searchWikimedia(query) {
    const url = "https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrsearch="
      + encode("filetype:audio " + text(query, 100)) + "&gsrnamespace=6&gsrlimit=24&prop=imageinfo&iiprop=url%7Cextmetadata";
    const payload = await fetchJson(url, {}, 16000);
    const pages = payload.query && payload.query.pages ? Object.values(payload.query.pages) : [];
    return pages.flatMap(page => {
      const info = page.imageinfo && page.imageinfo[0];
      if (!info) return [];
      const media = secureUrl(info.url);
      if (!/\.(mp3|m4a|ogg|oga|opus|flac|wav)(?:$|\?)/i.test(media)) return [];
      const meta = info.extmetadata || {};
      const license = stripHtml(meta.LicenseShortName && meta.LicenseShortName.value || "");
      const licenseUrl = secureUrl(stripHtml(meta.LicenseUrl && meta.LicenseUrl.value || ""));
      if (!allowedLicense(license, licenseUrl)) return [];
      const title = stripHtml(meta.ObjectName && meta.ObjectName.value || page.title || "").replace(/^File:/i, "");
      const artist = stripHtml(meta.Artist && meta.Artist.value || meta.Credit && meta.Credit.value || "Wikimedia contributor");
      const pageId = page.pageid;
      if (!title || !pageId) return [];
      return [makeTrack({
        id: "commons-" + pageId, title, artist, streamUrl: media,
        sourceUrl: "https://commons.wikimedia.org/?curid=" + pageId, source: "wikimedia",
        provider: "Wikimedia Commons", license, licenseUrl,
        attribution: stripHtml(meta.Credit && meta.Credit.value || artist)
      })];
    }).slice(0, 16);
  }

  async function searchApple(query) {
    const payload = await fetchJson("https://itunes.apple.com/search?term=" + encode(query) + "&entity=song&limit=18");
    return (payload.results || []).flatMap(item => {
      const sourceUrl = secureUrl(item.trackViewUrl);
      if (!sourceUrl) return [];
      const parsed = new URL(sourceUrl);
      if (!/(^|\.)music\.apple\.com$|(^|\.)itunes\.apple\.com$/.test(parsed.hostname)) return [];
      const embedUrl = "https://embed.music.apple.com" + parsed.pathname + parsed.search;
      const artwork = String(item.artworkUrl100 || "").replace(/100x100bb/i, "600x600bb");
      return [makeTrack({
        id: item.trackId || sourceUrl, title: item.trackName, artist: item.artistName,
        artwork, sourceUrl, embedUrl, source: "apple", provider: "Apple Music",
        duration: Math.round((Number(item.trackTimeMillis) || 0) / 1000)
      })];
    });
  }

  function spotifyResource(rawUrl) {
    const sourceUrl = secureUrl(rawUrl);
    if (!sourceUrl) return null;
    try {
      const parsed = new URL(sourceUrl);
      if (parsed.hostname !== "open.spotify.com") return null;
      const parts = parsed.pathname.split("/").filter(Boolean);
      const index = parts.findIndex(part => ["track", "album", "playlist", "episode", "show"].includes(part));
      if (index < 0 || !/^[A-Za-z0-9]{22}$/.test(parts[index + 1] || "")) return null;
      return { type: parts[index], id: parts[index + 1], sourceUrl: "https://open.spotify.com/" + parts[index] + "/" + parts[index + 1] };
    } catch { return null; }
  }

  async function spotifyTrackFromUrl(rawUrl) {
    const resource = spotifyResource(rawUrl);
    if (!resource) return null;
    let metadata = {};
    try {
      metadata = await fetchJson("https://open.spotify.com/oembed?url=" + encode(resource.sourceUrl), {}, 12000);
    } catch {}
    return makeTrack({
      id: resource.id, title: metadata.title || "Spotify " + resource.type,
      artist: metadata.author_name || "Artis tidak diketahui",
      artwork: metadata.thumbnail_url || "",
      sourceUrl: resource.sourceUrl,
      embedUrl: "https://open.spotify.com/embed/" + resource.type + "/" + resource.id + "?theme=0",
      source: "spotify", provider: "Spotify official player", kind: resource.type
    });
  }

  async function searchSpotify(query) {
    const direct = await spotifyTrackFromUrl(query);
    if (direct) return [direct];
    let payload;
    try {
      payload = await fetchJson("/api/music/search?query=" + encode(query), { credentials: "same-origin" });
    } catch (error) {
      if (/HTTP 503/.test(String(error?.message || error))) {
        throw new Error("Pencarian judul Spotify memerlukan akses API resmi. Tempel tautan Spotify untuk membuka pemutar resminya.");
      }
      throw error;
    }
    const rows = Array.isArray(payload.results) ? payload.results : Array.isArray(payload.items) ? payload.items : [];
    return rows.flatMap(item => {
      const resource = spotifyResource(item.url);
      if (!resource || resource.type !== "track") return [];
      return [makeTrack({
        id: resource.id, title: item.title, artist: item.artist || item.channel || "Artis tidak diketahui",
        artwork: item.thumbnail, sourceUrl: resource.sourceUrl,
        embedUrl: "https://open.spotify.com/embed/track/" + resource.id + "?theme=0",
        source: "spotify", provider: "Spotify official player",
        duration: Number(item.duration) || 0
      })];
    });
  }

  async function searchYouTube(query) {
    const payload = await fetchJson("/api/social/search", {
      method: "POST", credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ platform: "youtube", query: query, mediaType: "video" })
    }, 18000);
    const rows = Array.isArray(payload.results) ? payload.results : Array.isArray(payload.items) ? payload.items : [];
    return rows.flatMap(item => {
      const sourceUrl = secureUrl(item.url);
      const id = safeYouTubeId(sourceUrl);
      if (!id) return [];
      return [makeTrack({
        id, title: item.title, artist: item.channel || "Artis tidak diketahui",
        artwork: item.thumbnail || "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg",
        sourceUrl, embedUrl: "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&playsinline=1&controls=1&rel=0",
        source: "youtube", provider: "YouTube official player", kind: "video"
      })];
    });
  }

  function sourceTasks(query) {
    const tasks = {
      audius: () => searchAudius(query),
      openverse: () => searchOpenverse(query),
      archive: () => searchArchive(query),
      wikimedia: () => searchWikimedia(query),
      apple: () => searchApple(query),
      spotify: () => searchSpotify(query),
      youtube: () => searchYouTube(query)
    };
    return Object.entries(tasks);
  }

  async function runSearch(query) {
    const clean = text(query, 120);
    if (clean.length < 2) { toast("Masukkan minimal dua karakter untuk mencari."); return; }
    const generation = ++state.searchGeneration;
    state.view = "search";
    state.results = [];
    setViewLabels("search");
    renderResults();
    $("searchStatus").textContent = "Mencari musik…";
    const tasks = sourceTasks(clean);
    const settled = await Promise.allSettled(tasks.map(async ([source, task]) => ({ source, rows: await task() })));
    if (generation !== state.searchGeneration) return;
    const collected = [];
    const failures = [];
    for (let i = 0; i < settled.length; i++) {
      const item = settled[i];
      if (item.status === "fulfilled") collected.push(...item.value.rows);
      else failures.push(tasks[i][0]);
    }
    const unique = new Map();
    for (const track of collected) {
      const key = trackKey(track);
      if (!unique.has(key)) unique.set(key, track);
    }
    state.results = Array.from(unique.values()).sort((a, b) => Number(b.playable && b.streamUrl) - Number(a.playable && a.streamUrl));
    $("searchStatus").textContent = state.results.length
      ? state.results.length + " hasil ditemukan." + (failures.length ? " Beberapa katalog belum merespons." : "")
      : "Belum ada hasil. Coba judul atau nama artis lain.";
    $("resultsTitle").textContent = "Hasil untuk “" + clean + "”";
    renderResults();
  }

  async function loadDiscover() {
    const generation = ++state.searchGeneration;
    state.view = "discover";
    setViewLabels("discover");
    $("searchStatus").textContent = "Memuat pilihan musik…";
    const settled = await Promise.allSettled([
      searchAudius("", true),
      searchOpenverse("instrumental music")
    ]);
    if (generation !== state.searchGeneration) return;
    const rows = [];
    for (const item of settled) if (item.status === "fulfilled") rows.push(...item.value);
    const unique = new Map();
    rows.forEach(track => { if (!unique.has(trackKey(track))) unique.set(trackKey(track), track); });
    state.results = Array.from(unique.values());
    $("searchStatus").textContent = state.results.length
      ? "Pilihan musik untukmu."
      : "Katalog belum merespons. Gunakan pencarian untuk mencoba lagi.";
    $("resultsTitle").textContent = "Pilihan untuk dijelajahi";
    renderResults();
  }

  function setViewLabels(view) {
    const labels = {
      discover: ["DISCOVER", "Temukan musik"],
      search: ["SEARCH", "Hasil pencarian"],
      favorites: ["YOUR LIBRARY", "Favorit"],
      playlists: ["YOUR PLAYLISTS", "Playlist"],
      queue: ["UP NEXT", "Antrean"],
      history: ["RECENTLY PLAYED", "Riwayat"],
      settings: ["PREFERENCES", "Pengaturan"]
    };
    const item = labels[view] || labels.discover;
    $("viewEyebrow").textContent = item[0];
    $("viewTitle").textContent = item[1];
    document.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("is-active", button.dataset.view === view));
    const featureGrid = $("featureGrid");
    if (featureGrid) featureGrid.hidden = view !== "discover";
    if ($("homeHero")) $("homeHero").hidden = view !== "discover";
    if ($("searchPanel")) $("searchPanel").hidden = view !== "discover" && view !== "search";
    if ($("resultsArea")) $("resultsArea").hidden = view === "settings";
    if ($("settingsView")) $("settingsView").hidden = view !== "settings";
  }

  function renderResults() {
    const root = $("results");
    root.replaceChildren();
    let rows = state.results;
    if (state.view === "favorites") rows = state.favorites;
    if (state.view === "queue") rows = state.queue;
    if (state.view === "history") rows = state.history;
    if (state.view === "playlists") {
      renderPlaylists(root);
      $("resultCount").textContent = Object.keys(state.playlists).length + " playlist";
      return;
    }
    $("resultCount").textContent = rows.length + " hasil";
    if (!rows.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      const icon = document.createElement("span"); icon.textContent = "♫";
      const title = document.createElement("strong");
      const description = document.createElement("p");
      if (state.view === "favorites") {
        title.textContent = "Belum ada favorit"; description.textContent = "Simpan lagu dengan tombol ♡ untuk menemukannya lagi.";
      } else if (state.view === "queue") {
        title.textContent = "Antrean masih kosong"; description.textContent = "Tambahkan lagu dari hasil pencarian.";
      } else if (state.view === "history") {
        title.textContent = "Belum ada riwayat"; description.textContent = "Lagu yang diputar akan muncul di sini.";
      } else {
        title.textContent = "Belum ada hasil"; description.textContent = "Cari judul lagu atau nama artis lain.";
      }
      empty.append(icon, title, description); root.append(empty); return;
    }
    rows.forEach((track, index) => {
      const card = renderTrackCard(track);
      if (index === 0) card.classList.add("is-featured");
      else if (index === 1) card.classList.add("is-secondary");
      root.append(card);
    });
  }

  function renderPlaylists(root) {
    const names = Object.keys(state.playlists);
    if (!names.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      const icon = document.createElement("span"); icon.textContent = "▤";
      const title = document.createElement("strong"); title.textContent = "Belum ada playlist";
      const description = document.createElement("p"); description.textContent = "Putar lagu, lalu gunakan tombol Playlist untuk membuat koleksi.";
      empty.append(icon, title, description); root.append(empty); return;
    }
    names.forEach(name => {
      const card = document.createElement("article"); card.className = "track-card playlist-card";
      const art = document.createElement("div"); art.className = "track-art"; art.textContent = "▤";
      const info = document.createElement("div"); info.className = "track-info";
      const title = document.createElement("strong"); title.textContent = name;
      const desc = document.createElement("p"); desc.textContent = state.playlists[name].length + " lagu";
      info.append(title, desc);
      const actions = document.createElement("div"); actions.className = "track-actions";
      const play = document.createElement("button"); play.type = "button"; play.textContent = "Buka";
      play.addEventListener("click", () => {
        state.results = state.playlists[name];
        state.view = "playlist-detail";
        $("viewEyebrow").textContent = "PLAYLIST";
        $("viewTitle").textContent = name;
        $("resultsTitle").textContent = name;
        renderResultsForRows(state.playlists[name]);
      });
      const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "Hapus";
      remove.addEventListener("click", () => {
        if (!confirm("Hapus playlist “" + name + "”?")) return;
        delete state.playlists[name]; writeStore(STORE.playlists, state.playlists); updateCounts(); renderResults();
      });
      actions.append(play, remove); card.append(art, info, actions); root.append(card);
    });
  }

  function renderResultsForRows(rows) {
    const root = $("results"); root.replaceChildren();
    $("resultCount").textContent = rows.length + " lagu";
    if (!rows.length) { renderResults(); return; }
    rows.forEach(track => root.append(renderTrackCard(track)));
  }

  function renderTrackCard(track) {
    const card = document.createElement("article"); card.className = "track-card";
    const art = document.createElement("div"); art.className = "track-art";
    const imageUrl = secureUrl(track.artwork);
    if (imageUrl) {
      const image = document.createElement("img"); image.src = imageUrl; image.alt = "Sampul " + track.title; image.loading = "lazy";
      image.onerror = () => { image.remove(); art.insertAdjacentText("afterbegin", "♫"); };
      art.append(image);
    } else art.textContent = "♫";
    const info = document.createElement("div"); info.className = "track-info";
    const title = document.createElement("strong"); title.textContent = track.title;
    const artist = document.createElement("p"); artist.textContent = track.artist;
    info.append(title, artist);
    if (track.license) { const license = document.createElement("span"); license.className = "track-license"; license.textContent = track.license; info.append(license); }
    const actions = document.createElement("div"); actions.className = "track-actions";
    const play = document.createElement("button"); play.type = "button"; play.textContent = "▶ Putar";
    play.addEventListener("click", () => playTrack(track));
    const add = document.createElement("button"); add.type = "button"; add.textContent = "＋ Antrean";
    add.addEventListener("click", () => addToQueue(track));
    const fav = document.createElement("button"); fav.type = "button"; fav.textContent = isFavorite(track) ? "♥" : "♡"; fav.setAttribute("aria-label", "Favorit");
    fav.addEventListener("click", () => toggleFavorite(track));
    actions.append(play, add, fav);
    card.append(art, info, actions);
    return card;
  }

  function addToQueue(track) {
    if (!track) return;
    if (!state.queue.some(item => trackKey(item) === trackKey(track))) state.queue.push(track);
    updateCounts(); renderQueue();
    toast("Ditambahkan ke antrean.");
  }

  async function findPlayableFallback(requested) {
    const cached = [...state.results, ...state.queue, ...state.favorites, ...state.history]
      .find(candidate => exactPlayableAlternative(requested, candidate)
        && !state.failedPlaybackKeys.has(trackKey(candidate)));
    if (cached) return cached;
    const query = text(requested.title + " " + requested.artist, 180);
    if (!query) return null;
    const tasks = [
      () => searchAudius(query),
      () => searchOpenverse(query),
      () => searchOpenverse(query, "jamendo"),
      () => searchOpenverse(query, "soundcloud"),
      () => searchArchive(query),
      () => searchWikimedia(query)
    ];
    const settled = await Promise.allSettled(tasks.map(task => task()));
    const unique = new Map();
    for (const result of settled) {
      if (result.status !== "fulfilled" || !Array.isArray(result.value)) continue;
      for (const candidate of result.value) {
        if (!exactPlayableAlternative(requested, candidate)
            || state.failedPlaybackKeys.has(trackKey(candidate))) continue;
        if (!unique.has(trackKey(candidate))) unique.set(trackKey(candidate), candidate);
      }
    }
    const priority = { audius: 0, openverse: 1, archive: 2, wikimedia: 3 };
    return Array.from(unique.values()).sort((a, b) =>
      (priority[a.source] ?? 9) - (priority[b.source] ?? 9))[0] || null;
  }

  async function handlePlaybackFailure(track, generation, reason = "stream-error") {
    if (!track || track.local || !track.streamUrl
        || generation !== state.playbackGeneration
        || !state.current || trackKey(state.current) !== trackKey(track)) return;
    const failedKey = trackKey(track);
    if (state.failedPlaybackKeys.has(failedKey)) return;
    state.failedPlaybackKeys.add(failedKey);
    AUDIO.pause();
    if (state.failedPlaybackKeys.size > 6) {
      toast("Semua jalur audio yang cocok sudah dicoba. Tidak ada stream penuh yang tersedia.");
      return;
    }
    toast(reason === "short-preview"
      ? "Sumber hanya menyediakan cuplikan. Mencari versi penuh yang cocok…"
      : "Sumber audio gagal. Mencari jalur streaming lain…");
    const fallback = await findPlayableFallback(track);
    if (generation !== state.playbackGeneration
        || !state.current || trackKey(state.current) !== failedKey) return;
    if (!fallback) {
      AUDIO.removeAttribute("src"); AUDIO.load();
      $("playButton").disabled = true;
      $("seekBar").disabled = true;
      $("volumeBar").disabled = true;
      $("searchStatus").textContent = "Tidak ditemukan stream penuh dengan judul dan artis yang cocok. Preview pendek tidak digunakan sebagai pengganti.";
      toast("Versi penuh yang cocok belum ditemukan. Lagu lain tidak akan dipakai sebagai pengganti.");
      return;
    }
    const failedIndex = state.currentIndex;
    if (failedIndex >= 0 && state.queue[failedIndex]
        && trackKey(state.queue[failedIndex]) === failedKey) {
      state.queue[failedIndex] = fallback;
    } else {
      state.queue = [fallback];
      state.currentIndex = 0;
    }
    state.history = state.history.filter(item => trackKey(item) !== failedKey);
    writeStore(STORE.history, state.history);
    updateCounts(); renderQueue();
    toast("Versi penuh dengan judul dan artis yang cocok ditemukan. Memutar…");
    await playTrack(fallback, true, state.failedPlaybackKeys.size);
  }

  async function playTrack(track, fromQueue = false, fallbackDepth = 0) {
    if (!track) return;
    if (!fromQueue || (state.current && trackKey(state.current) !== trackKey(track) && fallbackDepth === 0)) {
      state.failedPlaybackKeys.clear();
    }
    if (!fromQueue) {
      const existing = state.queue.findIndex(item => trackKey(item) === trackKey(track));
      if (existing >= 0) state.currentIndex = existing;
      else {
        const context = Array.isArray(state.results) ? state.results : [];
        const contextIndex = context.findIndex(item => trackKey(item) === trackKey(track));
        if (contextIndex >= 0) { state.queue = context.slice(); state.currentIndex = contextIndex; }
        else { state.queue = [track]; state.currentIndex = 0; }
      }
    }
    state.playbackGeneration += 1;
    const generation = state.playbackGeneration;
    state.current = track;
    state.lyrics = [];
    state.lyricMode = "none";
    state.activeLyricIndex = -1;
    $("lyricsContent").textContent = "Lirik belum dimuat untuk lagu ini.";
    if (!track.local) {
      state.history = [track, ...state.history.filter(item => trackKey(item) !== trackKey(track))].slice(0, 40);
      writeStore(STORE.history, state.history);
    }
    updateDock(); updatePanel();
    $("playerPanel").hidden = false;
    $("queuePanel").hidden = true;
    $("lyricsPanel").hidden = false;
    renderQueue();
    if (track.streamUrl) {
      $("officialPlayer").hidden = true;
      $("officialFrame").removeAttribute("src");
      AUDIO.pause();
      if (state.eqSource) AUDIO.crossOrigin = "anonymous";
      if (!track.local && isPreviewDuration(track.duration)) {
        $("playButton").disabled = true;
        $("seekBar").disabled = true;
        $("volumeBar").disabled = true;
        toast("Sumber ini hanya menyediakan preview. Mencari versi penuh…");
        void handlePlaybackFailure(track, generation, "short-preview");
        renderResults();
        return;
      }
      AUDIO.src = track.streamUrl;
      AUDIO.load();
      $("playButton").disabled = false;
      $("seekBar").disabled = false;
      $("volumeBar").disabled = false;
      try {
        await AUDIO.play();
        if (generation !== state.playbackGeneration) return;
        $("playButton").textContent = "Ⅱ";
        toast("Memutar " + track.title);
      } catch (error) {
        if (generation !== state.playbackGeneration) return;
        $("playButton").textContent = "▶";
        if (error && error.name !== "NotAllowedError") {
          void handlePlaybackFailure(track, generation, "stream-error");
        } else {
          toast("Tekan tombol putar untuk memulai audio.");
        }
      }
    } else if (track.embedUrl) {
      AUDIO.pause(); AUDIO.removeAttribute("src"); AUDIO.load();
      $("officialPlayer").hidden = true;
      $("officialFrame").removeAttribute("src");
      $("playButton").disabled = true;
      $("playButton").textContent = "⌕";
      $("seekBar").disabled = true;
      $("volumeBar").disabled = true;
      $("elapsedTime").textContent = "—";
      $("durationTime").textContent = "—";
      $("searchStatus").textContent = "Mencari stream penuh dengan judul dan artis yang sama…";
      const nativeAlternative = await findPlayableFallback(track);
      if (generation !== state.playbackGeneration
          || !state.current || trackKey(state.current) !== trackKey(track)) return;
      if (nativeAlternative) {
        const selectedIndex = state.currentIndex;
        if (selectedIndex >= 0 && state.queue[selectedIndex]
            && trackKey(state.queue[selectedIndex]) === trackKey(track)) {
          state.queue[selectedIndex] = nativeAlternative;
        } else {
          state.queue = [nativeAlternative];
          state.currentIndex = 0;
        }
        updateCounts(); renderQueue();
        toast("Versi audio penuh yang cocok ditemukan. Memutar di ARYANZZ…");
        await playTrack(nativeAlternative, true, 1);
        return;
      }
      $("officialPlayer").hidden = false;
      $("officialFrame").src = track.embedUrl;
      $("playButton").textContent = "▣";
      $("searchStatus").textContent = "Stream native penuh yang cocok tidak ditemukan. Pemutar resmi dibuka di dalam ARYANZZ; akses mengikuti akun, wilayah, dan ketentuan penyedia.";
    } else {
      $("playButton").disabled = true;
      $("seekBar").disabled = true;
      $("volumeBar").disabled = true;
      toast("Katalog ini hanya menyediakan pemutar tertanam, bukan stream langsung.");
    }
    renderResults();
  }

  function nextTrack() {
    if (!state.queue.length) return;
    let next = state.currentIndex + 1;
    if (state.shuffle && state.queue.length > 1) {
      next = Math.floor(Math.random() * state.queue.length);
      if (next === state.currentIndex) next = (next + 1) % state.queue.length;
    } else if (next >= state.queue.length) {
      if (state.repeat) next = 0;
      else { toast("Antrean selesai."); return; }
    }
    state.currentIndex = next;
    void playTrack(state.queue[next], true);
  }
  function previousTrack() {
    if (!state.queue.length) return;
    if (AUDIO.currentTime > 3) { AUDIO.currentTime = 0; return; }
    state.currentIndex = Math.max(0, state.currentIndex - 1);
    void playTrack(state.queue[state.currentIndex], true);
  }

  function updateDock() {
    const track = state.current;
    $("dockTitle").textContent = track ? track.title : "Belum ada lagu diputar";
    $("dockArtist").textContent = track ? track.artist : "Pilih musik dari katalog";
    $("dockFavorite").disabled = !track;
    $("dockFavorite").textContent = track && isFavorite(track) ? "♥" : "♡";
    $("previousButton").disabled = !state.queue.length;
    $("nextButton").disabled = !state.queue.length;
    if (track && track.artwork) {
      $("dockArtwork").src = track.artwork; $("dockArtwork").hidden = false; $("dockPlaceholder").hidden = true;
      $("panelArtwork").src = track.artwork; $("panelArtwork").hidden = false; $("panelPlaceholder").hidden = true;
    } else {
      $("dockArtwork").hidden = true; $("dockPlaceholder").hidden = false;
      $("panelArtwork").hidden = true; $("panelPlaceholder").hidden = false;
    }
    $("dockArtwork").onerror = () => { $("dockArtwork").hidden = true; $("dockPlaceholder").hidden = false; };
    $("panelArtwork").onerror = () => { $("panelArtwork").hidden = true; $("panelPlaceholder").hidden = false; };
    updateCounts();
  }
  function updatePanel() {
    const track = state.current;
    $("panelTitle").textContent = track ? track.title : "Belum ada lagu";
    $("panelArtist").textContent = track ? track.artist : "Pilih musik untuk memulai";
    $("panelFavorite").disabled = !track;
    $("addPlaylistButton").disabled = !track;
    $("loadLyricsButton").disabled = !track;
    $("panelFavorite").textContent = track && isFavorite(track) ? "♥ Favorit" : "♡ Favorit";
    $("panelHeading").textContent = track ? "Now Playing" : "Pemutar ARYANZZ";
  }
  function updateCounts() {
    $("favoriteCount").textContent = state.favorites.length;
    $("playlistCount").textContent = Object.keys(state.playlists).length;
    $("historyCount").textContent = state.history.length;
    $("queueCount").textContent = state.queue.length;
  }
  function toggleFavorite(track) {
    if (!track) return;
    if (track.local) { toast("File lokal hanya tersedia selama sesi ini."); return; }
    if (isFavorite(track)) state.favorites = state.favorites.filter(item => trackKey(item) !== trackKey(track));
    else state.favorites.unshift(track);
    writeStore(STORE.favorites, state.favorites);
    updateDock(); updatePanel(); updateCounts(); renderResults();
  }
  function renderQueue() {
    const root = $("queueList"); root.replaceChildren();
    if (!state.queue.length) {
      const p = document.createElement("p"); p.textContent = "Antrean kosong."; p.className = "lyrics-content"; root.append(p); return;
    }
    state.queue.forEach((track, index) => {
      const row = document.createElement("div"); row.className = "queue-row";
      if (track.artwork) {
        const img = document.createElement("img"); img.src = track.artwork; img.alt = ""; row.append(img);
      } else {
        const art = document.createElement("span"); art.className = "queue-art"; art.textContent = "♫"; row.append(art);
      }
      const details = document.createElement("div");
      const title = document.createElement("strong"); title.textContent = track.title;
      const artist = document.createElement("small"); artist.textContent = track.artist;
      details.append(title, artist);
      const play = document.createElement("button"); play.type = "button"; play.textContent = index === state.currentIndex ? "Ⅱ" : "▶";
      play.setAttribute("aria-label", "Putar " + track.title);
      play.addEventListener("click", () => { state.currentIndex = index; void playTrack(track, true); });
      const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "×"; remove.setAttribute("aria-label", "Hapus dari antrean");
      remove.addEventListener("click", () => {
        state.queue.splice(index, 1);
        if (index < state.currentIndex) state.currentIndex--;
        if (state.currentIndex >= state.queue.length) state.currentIndex = state.queue.length - 1;
        updateCounts(); renderQueue(); renderResults();
      });
      row.append(details, play, remove); root.append(row);
    });
  }

  function parseLrc(source) {
    const rows = [];
    String(source || "").split(/\r?\n/).forEach(line => {
      const matches = Array.from(line.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g));
      const value = line.replace(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g, "").trim();
      if (!value) return;
      matches.forEach(match => {
        const fraction = String(match[3] || "0");
        const ms = fraction.length === 1 ? Number(fraction) * 100 : fraction.length === 2 ? Number(fraction) * 10 : Number(fraction);
        rows.push({ time: Number(match[1]) * 60 + Number(match[2]) + ms / 1000, text: value });
      });
    });
    return rows.sort((a, b) => a.time - b.time);
  }
  function renderLyrics(plain, synced) {
    const root = $("lyricsContent"); root.replaceChildren();
    state.lyrics = parseLrc(synced);
    if (state.lyrics.length) {
      state.lyricMode = "synced";
      state.lyrics.forEach((line, index) => {
        const node = document.createElement("span"); node.className = "lyric-line"; node.dataset.index = index; node.textContent = line.text; root.append(node);
      });
      return;
    }
    state.lyricMode = "plain";
    const p = document.createElement("p"); p.textContent = plain || "Lirik tersinkron belum tersedia untuk lagu ini."; root.append(p);
  }
  async function loadLyrics() {
    const track = state.current;
    if (!track) return;
    $("lyricsContent").textContent = "Mencari lirik yang cocok…";
    const params = new URLSearchParams({ track_name: track.title, artist_name: track.artist });
    if (track.duration > 0) params.set("duration", String(Math.round(track.duration)));
    try {
      let item = null;
      try {
        item = await fetchJson("https://lrclib.net/api/get?" + params.toString(), {}, 10000);
      } catch {}
      if (!item) {
        const search = await fetchJson("https://lrclib.net/api/search?q=" + encode(track.title + " " + track.artist), {}, 12000);
        const candidates = Array.isArray(search) ? search : [];
        item = candidates.find(candidate => {
          const titleMatch = text(candidate.trackName, 180).toLowerCase() === track.title.toLowerCase();
          const artistMatch = text(candidate.artistName, 160).toLowerCase() === track.artist.toLowerCase();
          const durationMatch = !track.duration || !candidate.duration || Math.abs(Number(candidate.duration) - track.duration) <= 6;
          return titleMatch && artistMatch && durationMatch;
        }) || null;
      }
      if (!item || (item.trackName && item.trackName.toLowerCase() !== track.title.toLowerCase())
        || (item.artistName && item.artistName.toLowerCase() !== track.artist.toLowerCase())) {
        renderLyrics("", ""); toast("Lirik yang cocok belum ditemukan."); return;
      }
      const synced = track.streamUrl ? (item.syncedLyrics || "") : "";
      const plain = item.plainLyrics || (item.syncedLyrics ? parseLrc(item.syncedLyrics).map(line => line.text).join("\n") : "");
      renderLyrics(plain, synced);
      if (!track.streamUrl && item.syncedLyrics) {
        toast("Lirik dimuat. Sinkron otomatis tidak tersedia pada pemutar resmi.");
      } else {
        toast(state.lyricMode === "synced" ? "Lirik tersinkron dimuat." : "Lirik teks dimuat.");
      }
    } catch {
      renderLyrics("", ""); toast("Layanan lirik sedang tidak tersedia.");
    }
  }
  function updateActiveLyric() {
    if (state.lyricMode !== "synced" || !state.lyrics.length) return;
    const current = AUDIO.currentTime;
    let active = -1;
    for (let i = 0; i < state.lyrics.length; i++) {
      if (state.lyrics[i].time <= current) active = i; else break;
    }
    if (active === state.activeLyricIndex) return;
    state.activeLyricIndex = active;
    document.querySelectorAll(".lyric-line").forEach(node => node.classList.toggle("is-active", Number(node.dataset.index) === active));
    if (active >= 0) {
      const node = document.querySelector('.lyric-line[data-index="' + active + '"]');
      if (node) node.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }

  function stopForSleepTimer() {
    clearTimeout(state.sleepTimerId);
    state.sleepTimerId = 0;
    state.sleepAtEnd = false;
    AUDIO.pause();
    $("officialFrame").removeAttribute("src");
    $("officialPlayer").hidden = true;
    $("playButton").textContent = "▶";
    $("sleepTimerSelect").value = "off";
    $("sleepTimerStatus").textContent = "Pemutaran dihentikan oleh sleep timer.";
    toast("Sleep timer selesai. Pemutaran dihentikan.");
  }

  function configureSleepTimer(value) {
    clearTimeout(state.sleepTimerId);
    state.sleepTimerId = 0;
    state.sleepAtEnd = false;
    if (value === "off") {
      $("sleepTimerStatus").textContent = "Sleep timer nonaktif.";
      return;
    }
    if (value === "end") {
      if (state.current && !state.current.streamUrl) {
        $("sleepTimerSelect").value = "off";
        $("sleepTimerStatus").textContent = "Mode akhir lagu hanya tersedia untuk audio langsung.";
        return;
      }
      state.sleepAtEnd = true;
      $("sleepTimerStatus").textContent = "Pemutar berhenti saat lagu langsung selesai.";
      return;
    }
    const minutes = Number(value);
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 180) return;
    state.sleepTimerId = setTimeout(stopForSleepTimer, minutes * 60 * 1000);
    $("sleepTimerStatus").textContent = "Pemutar akan berhenti dalam " + minutes + " menit.";
  }

  const EQ_PRESETS = {
    flat: { bass: 0, mid: 0, treble: 0, label: "Flat" },
    bass: { bass: 6, mid: 1, treble: -1, label: "Bass Boost" },
    vocal: { bass: -2, mid: 4, treble: 2, label: "Vocal" },
    treble: { bass: -1, mid: 1, treble: 5, label: "Treble" }
  };

  async function applyEqualizer() {
    const track = state.current;
    if (!track || !track.streamUrl) {
      $("eqStatus").textContent = "Pilih audio langsung terlebih dahulu. Pemutar tertanam tidak mendukung equalizer ARYANZZ.";
      return;
    }
    try {
      if (!state.eqSource) {
        const probe = await fetch(track.streamUrl, {
          headers: { Range: "bytes=0-0" }, mode: "cors", cache: "no-store"
        });
        if (!probe.ok) throw new Error("Sumber audio tidak mengizinkan akses equalizer.");
        if (probe.body) await probe.body.cancel().catch(() => {});
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) throw new Error("Browser tidak mendukung Web Audio.");
        const context = new AudioContextClass();
        const source = context.createMediaElementSource(AUDIO);
        const bass = context.createBiquadFilter(); bass.type = "lowshelf"; bass.frequency.value = 180;
        const mid = context.createBiquadFilter(); mid.type = "peaking"; mid.frequency.value = 1000; mid.Q.value = 0.9;
        const treble = context.createBiquadFilter(); treble.type = "highshelf"; treble.frequency.value = 8000;
        source.connect(bass); bass.connect(mid); mid.connect(treble); treble.connect(context.destination);
        state.eqContext = context; state.eqSource = source; state.eqFilters = { bass, mid, treble };
        const position = AUDIO.currentTime, wasPlaying = !AUDIO.paused;
        AUDIO.pause(); AUDIO.crossOrigin = "anonymous"; AUDIO.src = track.streamUrl; AUDIO.load();
        await new Promise((resolve, reject) => {
          const done = () => { cleanup(); resolve(); };
          const fail = () => { cleanup(); reject(new Error("Audio tidak dapat dimuat ulang untuk equalizer.")); };
          const cleanup = () => { AUDIO.removeEventListener("loadedmetadata", done); AUDIO.removeEventListener("error", fail); clearTimeout(timer); };
          const timer = setTimeout(done, 8000);
          AUDIO.addEventListener("loadedmetadata", done, { once: true });
          AUDIO.addEventListener("error", fail, { once: true });
        });
        if (Number.isFinite(AUDIO.duration) && AUDIO.duration > 0) AUDIO.currentTime = Math.min(position, Math.max(0, AUDIO.duration - 0.25));
        if (wasPlaying) await AUDIO.play();
        await context.resume();
      }
      const preset = EQ_PRESETS[$("eqPreset").value] || EQ_PRESETS.flat;
      state.eqPreset = $("eqPreset").value;
      state.eqFilters.bass.gain.value = preset.bass;
      state.eqFilters.mid.gain.value = preset.mid;
      state.eqFilters.treble.gain.value = preset.treble;
      $("eqStatus").textContent = "Equalizer aktif: " + preset.label + ".";
      toast("Equalizer " + preset.label + " diterapkan.");
    } catch (error) {
      $("eqStatus").textContent = text(error.message || "Equalizer tidak tersedia untuk sumber ini.", 180);
    }
  }

  function setView(view) {
    state.view = view;
    setViewLabels(view);
    if (view === "favorites") { state.results = state.favorites.slice(); $("resultsTitle").textContent = "Lagu favorit"; renderResults(); }
    else if (view === "queue") { state.results = state.queue.slice(); $("resultsTitle").textContent = "Antrean pemutaran"; renderResults(); }
    else if (view === "history") { state.results = state.history.slice(); $("resultsTitle").textContent = "Terakhir diputar"; renderResults(); }
    else if (view === "playlists") { $("resultsTitle").textContent = "Koleksi pribadi"; renderResults(); }
    else if (view === "discover") void loadDiscover();
    else if (view === "search") { renderResults(); $("searchInput").focus(); }
    else if (view === "settings") renderResults();
  }

  $("searchForm").addEventListener("submit", event => {
    event.preventDefault();
    void runSearch($("searchInput").value);
  });
  document.querySelectorAll(".nav-item").forEach(button => button.addEventListener("click", () => setView(button.dataset.view)));
  $("refreshButton").addEventListener("click", () => {
    if (state.view === "discover") void loadDiscover();
    else if (state.view === "search") void runSearch($("searchInput").value);
    else renderResults();
  });
  $("localFileButton").addEventListener("click", () => $("localFileInput").click());
  $("localFileInput").addEventListener("change", event => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    if (!file.type.startsWith("audio/") && !/\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i.test(file.name)) { toast("Pilih file audio yang didukung."); return; }
    const url = URL.createObjectURL(file);
    const track = makeTrack({ id: "local-" + file.name + "-" + file.size, title: file.name.replace(/\.[^.]+$/, ""), artist: "File lokal", streamUrl: url, sourceUrl: "", source: "local", provider: "File lokal", local: true });
    state.queue = [track]; state.currentIndex = 0; void playTrack(track, true);
    event.target.value = "";
  });
  $("dockFavorite").addEventListener("click", () => toggleFavorite(state.current));
  $("panelFavorite").addEventListener("click", () => toggleFavorite(state.current));
  $("addPlaylistButton").addEventListener("click", () => {
    const track = state.current; if (!track) return;
    if (track.local) { toast("File lokal tidak disimpan ke playlist."); return; }
    const existing = Object.keys(state.playlists);
    const name = prompt("Nama playlist:", existing[0] || "Favoritku");
    if (!name || !name.trim()) return;
    const clean = text(name, 60);
    if (!state.playlists[clean]) state.playlists[clean] = [];
    if (!state.playlists[clean].some(item => trackKey(item) === trackKey(track))) state.playlists[clean].push(track);
    writeStore(STORE.playlists, state.playlists); updateCounts(); toast("Disimpan ke playlist " + clean + ".");
  });
  $("sleepTimerSelect").addEventListener("change", event => configureSleepTimer(event.target.value));
  $("eqApplyButton").addEventListener("click", () => void applyEqualizer());
  $("eqPreset").addEventListener("change", () => {
    if (state.eqSource) void applyEqualizer();
  });
  $("loadLyricsButton").addEventListener("click", () => void loadLyrics());
  $("lyricsButton").addEventListener("click", () => {
    $("playerPanel").hidden = false; $("lyricsPanel").hidden = false; $("queuePanel").hidden = true;
    if (state.current && !state.lyrics.length) void loadLyrics();
  });
  $("queueButton").addEventListener("click", () => {
    $("playerPanel").hidden = false; $("queuePanel").hidden = false; $("lyricsPanel").hidden = true; renderQueue();
  });
  $("closePanel").addEventListener("click", () => $("playerPanel").hidden = true);
  $("clearQueueButton").addEventListener("click", () => {
    state.queue = state.current ? [state.current] : []; state.currentIndex = state.current ? 0 : -1;
    renderQueue(); renderResults(); updateCounts(); toast("Antrean dibersihkan.");
  });
  $("playButton").addEventListener("click", async () => {
    if (AUDIO.paused && AUDIO.src) {
      try { await AUDIO.play(); } catch { toast("Audio belum dapat diputar."); }
    } else AUDIO.pause();
  });
  $("previousButton").addEventListener("click", previousTrack);
  $("nextButton").addEventListener("click", nextTrack);
  $("shuffleButton").addEventListener("click", () => {
    state.shuffle = !state.shuffle; $("shuffleButton").classList.toggle("is-active", state.shuffle); toast(state.shuffle ? "Acak aktif." : "Acak nonaktif.");
  });
  $("repeatButton").addEventListener("click", () => {
    state.repeat = !state.repeat; $("repeatButton").classList.toggle("is-active", state.repeat); toast(state.repeat ? "Ulangi antrean aktif." : "Ulangi antrean nonaktif.");
  });
  $("volumeBar").addEventListener("input", event => { AUDIO.volume = Number(event.target.value) / 100; });
  $("seekBar").addEventListener("input", event => {
    if (AUDIO.duration && Number.isFinite(AUDIO.duration)) AUDIO.currentTime = AUDIO.duration * Number(event.target.value) / 1000;
  });
  AUDIO.volume = 0.8;
  AUDIO.addEventListener("play", () => { $("playButton").textContent = "Ⅱ"; });
  AUDIO.addEventListener("pause", () => { $("playButton").textContent = "▶"; });
  AUDIO.addEventListener("timeupdate", () => {
    $("elapsedTime").textContent = timeLabel(AUDIO.currentTime);
    $("durationTime").textContent = timeLabel(AUDIO.duration);
    if (Number.isFinite(AUDIO.duration) && AUDIO.duration > 0) $("seekBar").value = Math.round(AUDIO.currentTime / AUDIO.duration * 1000);
    updateActiveLyric();
  });
  AUDIO.addEventListener("loadedmetadata", () => {
    const track = state.current;
    const duration = Number(AUDIO.duration);
    if (track && track.streamUrl && !track.local && duration > 0 && duration <= 30) {
      const generation = state.playbackGeneration;
      toast("Stream yang ditemukan hanya preview pendek. Mencari versi penuh…");
      void handlePlaybackFailure(track, generation, "short-preview");
      return;
    }
    $("durationTime").textContent = timeLabel(AUDIO.duration);
    $("seekBar").disabled = false;
  });
  AUDIO.addEventListener("ended", () => {
    if (state.sleepAtEnd) { stopForSleepTimer(); return; }
    nextTrack();
  });
  AUDIO.addEventListener("error", () => {
    const track = state.current;
    if (track && track.streamUrl && !track.local) {
      void handlePlaybackFailure(track, state.playbackGeneration, "stream-error");
    } else {
      toast("Sumber audio tidak dapat diputar. Coba hasil lain.");
    }
  });
  updateCounts();
  renderQueue();
  void loadDiscover();
})();