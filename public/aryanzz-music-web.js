
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const audio = $('musicAudio');
  if (!audio) return;

  const state = {
    results: [], queue: [], index: -1, current: null,
    favorites: new Set(readFavorites()), lyrics: [], lyricNodes: [],
    searching: false, searchToken: 0, repeat: false, shuffle: false, embedPlaying: false,
    shuffleBag: [], shuffleHistory: [], lyricActiveIndex: -1, lyricsToken: 0
  };
  let youtubeApiPromise = null;
  let youtubePlayer = null;
  let embedSyncTimer = null;

  function readFavorites() {
    try {
      const value = JSON.parse(localStorage.getItem('aryanzz.music.favorites') || '[]');
      return Array.isArray(value) ? value.filter(item => typeof item === 'string') : [];
    } catch (_) { return []; }
  }
  function saveFavorites() {
    try { localStorage.setItem('aryanzz.music.favorites', JSON.stringify(Array.from(state.favorites))); }
    catch (_) {}
  }
  function cleanText(value, fallback) {
    const text = String(value == null ? '' : value).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
    return text || fallback || '';
  }
  function safeHttps(value) {
    try { const url = new URL(String(value || '')); return url.protocol === 'https:' ? url.href : ''; }
    catch (_) { return ''; }
  }
  function normalize(value) {
    return cleanText(value, '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function durationText(seconds) {
    const n = Math.max(0, Math.floor(Number(seconds) || 0));
    return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
  }
  function trackKey(track) { return track.source + ':' + track.id; }
  function setStatus(message) { $('musicStatus').textContent = message; }
  function setBusy(busy) {
    state.searching = busy;
    $('musicSearchButton').disabled = busy;
    $('musicSearchButton').textContent = busy ? 'Mencari…' : 'Cari musik';
  }
  function imageFor(track) {
    return safeHttps(track.artwork) || '';
  }
  function makeTrack(data) {
    return {
      id: String(data.id || ''),
      title: cleanText(data.title, 'Tanpa judul'),
      artist: cleanText(data.artist, 'Artis tidak diketahui'),
      album: cleanText(data.album, ''),
      artwork: safeHttps(data.artwork),
      streamUrl: safeHttps(data.streamUrl),
      source: data.source,
      sourceUrl: safeHttps(data.sourceUrl),
      embedVideoId: /^[A-Za-z0-9_-]{11}$/.test(String(data.embedVideoId || '')) ? String(data.embedVideoId) : '',
      duration: Number(data.duration) || 0,
      license: cleanText(data.license, ''),
      licenseUrl: safeHttps(data.licenseUrl),
      attribution: cleanText(data.attribution, '')
    };
  }
  async function getJson(url, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs || 16000);
    try {
      const response = await fetch(url, { headers: { accept: 'application/json' }, signal: controller.signal, cache: 'no-store' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return await response.json();
    } finally { clearTimeout(timer); }
  }
  async function searchAudius(query) {
    const hosts = ['https://api.audius.co/v1', 'https://discoveryprovider.audius.co/v1'];
    for (const host of hosts) {
      try {
        const url = new URL(host + '/tracks/search');
        url.searchParams.set('query', query);
        url.searchParams.set('limit', '25');
        url.searchParams.set('sort_method', 'relevant');
        url.searchParams.set('app_name', 'ARYANZZMusic');
        const payload = await getJson(url.href, 18000);
        const items = Array.isArray(payload.data) ? payload.data : [];
        const tracks = items.filter(item => item && item.id && item.is_streamable !== false && Number(item.duration) > 30)
          .map(item => makeTrack({
            id: item.id, title: item.title, artist: item.user && item.user.name,
            album: item.album && item.album.title,
            artwork: item.artwork && (item.artwork['480x480'] || item.artwork['150x150'] || item.artwork['1000x1000']),
            streamUrl: host + '/tracks/' + encodeURIComponent(item.id) + '/stream?app_name=ARYANZZMusic',
            source: 'audius', sourceUrl: item.permalink, duration: item.duration,
            license: 'Hak dan ketersediaan mengikuti kreator Audius', attribution: item.user && item.user.name
          }));
        if (tracks.length) return tracks;
      } catch (_) {}
    }
    return [];
  }
  function openverseLicenseAllowed(item) {
    const license = String(item.license || '').toLowerCase();
    const url = String(item.license_url || '').toLowerCase();
    if (license.includes('nc') || license.includes('nd') || url.includes('/by-nc') || url.includes('/by-nd')) return false;
    return ['cc0', 'publicdomain', 'by', 'by-sa'].includes(license) ||
      url.includes('creativecommons.org/publicdomain/') ||
      url.includes('creativecommons.org/licenses/by/') ||
      url.includes('creativecommons.org/licenses/by-sa/');
  }
  async function searchOpenverse(query) {
    const url = new URL('https://api.openverse.org/v1/audio/');
    url.searchParams.set('q', query);
    url.searchParams.set('category', 'music');
    url.searchParams.set('filter_dead', 'true');
    url.searchParams.set('page', '1');
    url.searchParams.set('page_size', '20');
    const payload = await getJson(url.href, 18000);
    const rows = Array.isArray(payload.results) ? payload.results : [];
    return rows.filter(item => item && item.id && item.title && Number(item.duration) > 30 &&
      safeHttps(item.url) && safeHttps(item.foreign_landing_url) && safeHttps(item.license_url) && openverseLicenseAllowed(item))
      .map(item => makeTrack({
        id: item.id, title: item.title, artist: item.creator, artwork: item.thumbnail,
        streamUrl: item.url, source: 'openverse', sourceUrl: item.foreign_landing_url,
        duration: item.duration, license: String(item.license || '').toUpperCase() + (item.license_version ? ' ' + item.license_version : ''),
        licenseUrl: item.license_url, attribution: item.attribution
      }));
  }
  function archiveLicenseAllowed(value) {
    const url = String(Array.isArray(value) ? value[0] || '' : value || '').toLowerCase().replace(/^http:/, 'https:');
    return (url.startsWith('https://creativecommons.org/licenses/by/') || url.startsWith('https://creativecommons.org/licenses/by-sa/') ||
      url.startsWith('https://creativecommons.org/publicdomain/')) && !url.includes('/by-nc') && !url.includes('/by-nd');
  }
  function parseArchiveDuration(value) {
    const raw = String(value == null ? '' : value).trim();
    if (raw.includes(':')) return raw.split(':').reduce((total, part) => total * 60 + (Number(part) || 0), 0);
    return Number(raw) || 0;
  }
  async function searchArchive(query) {
    const safe = query.replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 6);
    if (!safe.length) return [];
    const clauses = safe.map(term => '(title:"' + term + '" OR creator:"' + term + '" OR subject:"' + term + '")').join(' AND ');
    const url = new URL('https://archive.org/advancedsearch.php');
    url.searchParams.set('q', 'mediatype:audio AND licenseurl:http* AND (' + clauses + ')');
    ['identifier','title','creator','licenseurl','access-restricted-item','runtime'].forEach(field => url.searchParams.append('fl[]', field));
    url.searchParams.set('rows', '12');
    url.searchParams.set('page', '1');
    url.searchParams.append('sort[]', 'downloads desc');
    url.searchParams.set('output', 'json');
    const payload = await getJson(url.href, 20000);
    const docs = payload && payload.response && Array.isArray(payload.response.docs) ? payload.response.docs : [];
    const selected = [];
    for (const item of docs.slice(0, 8)) {
      if (!item.identifier || !item.title || !archiveLicenseAllowed(item.licenseurl) || ['true','1','yes'].includes(String(item['access-restricted-item'] || '').toLowerCase())) continue;
      try {
        const meta = await getJson('https://archive.org/metadata/' + encodeURIComponent(item.identifier) + '/files?start=0&count=80', 14000);
        const files = Array.isArray(meta.result) ? meta.result : (Array.isArray(meta.files) ? meta.files : []);
        const file = files.find(entry => {
          const name = String(entry.name || '').toLowerCase();
          return !['true','1','yes'].includes(String(entry.private || 'false').toLowerCase()) &&
            /\.(mp3|m4a|ogg|oga|opus|flac|wav)$/.test(name) &&
            !/encrypted|metadata|thumbnail/i.test(String(entry.format || ''));
        });
        if (!file) continue;
        const fileName = String(file.name || '');
        const fileBytes = Number(file.size || file.length) || 0;
        if (fileBytes > 0 && fileBytes < 64000) continue;
        const duration = parseArchiveDuration(item.runtime || (meta.metadata && meta.metadata.runtime));
        selected.push(makeTrack({
          id: item.identifier + ':' + fileName, title: item.title,
          artist: Array.isArray(item.creator) ? item.creator.join(', ') : item.creator,
          artwork: 'https://archive.org/services/img/' + encodeURIComponent(item.identifier),
          streamUrl: 'https://archive.org/download/' + encodeURIComponent(item.identifier) + '/' + encodeURIComponent(fileName),
          source: 'internet_archive', sourceUrl: 'https://archive.org/details/' + encodeURIComponent(item.identifier),
          duration, license: String(Array.isArray(item.licenseurl) ? item.licenseurl[0] : item.licenseurl),
          licenseUrl: String(Array.isArray(item.licenseurl) ? item.licenseurl[0] : item.licenseurl)
        }));
      } catch (_) {}
    }
    return selected;
  }
  function metadataValue(metadata, key) {
    const item = metadata && metadata[key];
    return cleanText(item && (item.value || item), '');
  }
  function commonsLicenseAllowed(name, url) {
    const n = String(name || '').toLowerCase(), u = String(url || '').toLowerCase();
    if (n.includes('noncommercial') || n.includes('no derivatives') || u.includes('/by-nc') || u.includes('/by-nd')) return false;
    return n.includes('cc0') || n.includes('public domain') || n.includes('cc by') || n.includes('cc by-sa') ||
      u.includes('creativecommons.org/licenses/by/') || u.includes('creativecommons.org/licenses/by-sa/') ||
      u.includes('creativecommons.org/publicdomain/');
  }
  async function searchWikimedia(query) {
    const url = new URL('https://commons.wikimedia.org/w/api.php');
    url.searchParams.set('action', 'query');
    url.searchParams.set('format', 'json');
    url.searchParams.set('origin', '*');
    url.searchParams.set('generator', 'search');
    url.searchParams.set('gsrsearch', 'filetype:audio ' + query);
    url.searchParams.set('gsrnamespace', '6');
    url.searchParams.set('gsrlimit', '25');
    url.searchParams.set('prop', 'imageinfo');
    url.searchParams.set('iiprop', 'url|extmetadata');
    const payload = await getJson(url.href, 18000);
    const pages = payload && payload.query && payload.query.pages ? Object.values(payload.query.pages) : [];
    return pages.flatMap(page => {
      const info = page.imageinfo && page.imageinfo[0];
      if (!info || !safeHttps(info.url) || !/\.(mp3|ogg|oga|opus|flac|wav)$/i.test(info.url)) return [];
      const meta = info.extmetadata || {};
      const license = metadataValue(meta, 'LicenseShortName');
      const licenseUrl = safeHttps(metadataValue(meta, 'LicenseUrl'));
      if (!licenseUrl || !commonsLicenseAllowed(license, licenseUrl)) return [];
      const title = metadataValue(meta, 'ObjectName') || String(page.title || '').replace(/^File:/i, '');
      return [makeTrack({
        id: String(page.pageid || info.url), title, artist: metadataValue(meta, 'Artist') || metadataValue(meta, 'Credit') || 'Kontributor Wikimedia Commons',
        artwork: '', streamUrl: info.url, source: 'wikimedia_commons',
        sourceUrl: 'https://commons.wikimedia.org/?curid=' + encodeURIComponent(page.pageid),
        license, licenseUrl, attribution: metadataValue(meta, 'Credit')
      })];
    });
  }
  async function searchOfficialYouTube(query) {
    try {
      const response = await fetch('/api/search', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ query }),
        signal: AbortSignal.timeout(16000),
        cache: 'no-store'
      });
      if (!response.ok) return [];
      const data = await response.json();
      const rows = Array.isArray(data.results) ? data.results : [];
      return rows.slice(0, 20).map(item => {
        const raw = safeHttps(item.url);
        if (!raw || item.isShort === true) return null;
        let videoId = '';
        try {
          const url = new URL(raw);
          if (['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com'].includes(url.hostname.toLowerCase())) {
            videoId = url.searchParams.get('v') || (url.pathname.match(/^\/(?:shorts|live|embed)\/([A-Za-z0-9_-]{11})(?:\/|$)/) || [])[1] || '';
          } else if (['youtu.be','www.youtu.be'].includes(url.hostname.toLowerCase())) {
            videoId = url.pathname.split('/').filter(Boolean)[0] || '';
          }
        } catch (_) {}
        if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
        const duration = Number(item.duration) || 0;
        if (duration > 0 && duration <= 30) return null;
        const title = cleanText(item.title, '');
        if (!title) return null;
        const artist = cleanText(item.channel || item.uploader || item.author, 'YouTube');
        return {
          id: videoId, embedVideoId: videoId, title, artist, album: '',
          artwork: safeHttps(item.thumbnail), streamUrl: '',
          source: 'youtube_official', sourceUrl: 'https://www.youtube.com/watch?v=' + videoId,
          duration, license: 'Pemutar resmi YouTube · hak konten tetap milik pemiliknya',
          licenseUrl: 'https://www.youtube.com/t/terms',
          attribution: 'Pemutaran berlangsung di dalam ARYANZZ melalui pemutar resmi YouTube. Akses, iklan, wilayah, akun, dan hak tiap konten mengikuti YouTube serta pemilik konten.'
        };
      }).filter(Boolean);
    } catch (_) { return []; }
  }
  function renderResults() {
    const host = $('musicResults');
    host.replaceChildren();
    $('musicCount').textContent = state.results.length + ' hasil';
    if (!state.results.length) {
      const empty = document.createElement('div');
      empty.className = 'music-empty';
      empty.textContent = 'Belum ada audio full-length yang dapat diputar dari sumber yang tersedia. Coba judul atau artis lain.';
      host.append(empty);
      return;
    }
    state.results.forEach((track, index) => {
      const row = document.createElement('article');
      row.className = 'music-track';
      const img = document.createElement('img');
      img.className = 'music-cover';
      img.alt = '';
      img.src = imageFor(track) || 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 80 80%22%3E%3Crect width=%2280%22 height=%2280%22 rx=%2214%22 fill=%22%23182b48%22/%3E%3Ctext x=%2240%22 y=%2250%22 text-anchor=%22middle%22 font-size=%2232%22 fill=%22%2362e2d8%22%3E%E2%99%AB%3C/text%3E%3C/svg%3E';
      img.addEventListener('error', () => { img.src = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 80 80%22%3E%3Crect width=%2280%22 height=%2280%22 rx=%2214%22 fill=%22%23182b48%22/%3E%3Ctext x=%2240%22 y=%2250%22 text-anchor=%22middle%22 font-size=%2232%22 fill=%22%2362e2d8%22%3E%E2%99%AB%3C/text%3E%3C/svg%3E'; }, { once: true });
      const copy = document.createElement('div');
      copy.className = 'music-track-copy';
      const title = document.createElement('div');
      title.className = 'music-track-title';
      title.textContent = track.title;
      const meta = document.createElement('div');
      meta.className = 'music-track-meta';
      meta.textContent = track.artist + ' · ' + (track.duration ? durationText(track.duration) : 'durasi tidak tersedia');
      const license = document.createElement('div');
      license.className = 'music-license';
      license.textContent = track.license ? track.license : 'Sumber: ' + track.source.replace(/_/g, ' ');
      copy.append(title, meta, license);
      const actions = document.createElement('div');
      actions.className = 'music-track-actions';
      const favorite = document.createElement('button');
      favorite.className = 'favorite';
      favorite.type = 'button';
      favorite.textContent = state.favorites.has(trackKey(track)) ? '♥' : '♡';
      favorite.setAttribute('aria-label', 'Simpan favorit');
      favorite.addEventListener('click', () => toggleFavorite(track));
      const play = document.createElement('button');
      play.className = 'play';
      play.type = 'button';
      play.textContent = '▶';
      play.setAttribute('aria-label', 'Putar ' + track.title);
      play.addEventListener('click', () => {
        state.shuffleBag = [];
        state.shuffleHistory = [];
        playTrack(track, index);
        if (state.shuffle) refillShuffleBag(index);
      });
      const playingMark = document.createElement('span');
      playingMark.className = 'music-track-playing-indicator';
      playingMark.setAttribute('aria-hidden', 'true');
      playingMark.innerHTML = '<i></i><i></i><i></i>';
      actions.append(playingMark, favorite, play);
      row.append(img, copy, actions);
      host.append(row);
    });
    syncTrackState();
  }
  function syncTrackState() {
    const rows = $('musicResults').querySelectorAll('.music-track');
    rows.forEach((row, index) => {
      const track = state.results[index];
      const current = Boolean(track && state.current && trackKey(track) === trackKey(state.current));
      const playing = current && (track.embedVideoId ? state.embedPlaying : !audio.paused && !audio.ended);
      row.classList.toggle('is-current', current);
      row.classList.toggle('is-playing', Boolean(playing));
      if (current) row.setAttribute('aria-current', 'true'); else row.removeAttribute('aria-current');
      const play = row.querySelector('.play');
      if (play && track) {
        play.textContent = playing ? 'Ⅱ' : '▶';
        play.setAttribute('aria-label', (playing ? 'Jeda ' : 'Putar ') + track.title);
      }
    });
  }
  function toggleFavorite(track) {
    const key = trackKey(track);
    if (state.favorites.has(key)) state.favorites.delete(key); else state.favorites.add(key);
    saveFavorites();
    renderResults();
    if (state.current && trackKey(state.current) === key) $('musicFavoriteButton').textContent = state.favorites.has(key) ? '♥' : '♡';
  }
  function updatePlayer() {
    const track = state.current;
    const officialEmbed = Boolean(track && track.embedVideoId);
    $('musicOfficialFrame').hidden = !officialEmbed;
    $('musicNowArt').hidden = officialEmbed;
    $('musicNowTitle').textContent = track ? track.title : 'Belum ada lagu diputar';
    $('musicNowArtist').textContent = track ? track.artist : 'Pilih lagu dari hasil pencarian';
    $('musicMiniTitle').textContent = track ? track.title : 'Aryanzz Music';
    $('musicMiniArtist').textContent = track ? track.artist : 'Pemutar musik';
    const cover = imageFor(track || {});
    $('musicNowArt').src = cover || $('musicNowArt').dataset.placeholder;
    $('musicMiniCover').src = cover || $('musicMiniCover').dataset.placeholder;
    $('musicNowArt').onerror = () => { $('musicNowArt').src = $('musicNowArt').dataset.placeholder; };
    $('musicMiniCover').onerror = () => { $('musicMiniCover').src = $('musicMiniCover').dataset.placeholder; };
    $('musicFavoriteButton').textContent = track && state.favorites.has(trackKey(track)) ? '♥ Favorit' : '♡ Favorit';
    $('musicNowSource').textContent = track ? (officialEmbed ? 'Pemutar resmi YouTube · tanpa pengalihan aplikasi' : 'Sumber: ' + track.source.replace(/_/g, ' ')) : 'Streaming legal dan file audio milik sendiri';
    $('musicSourceLink').href = track && track.sourceUrl ? track.sourceUrl : '#';
    $('musicLicenseLink').href = track && track.licenseUrl ? track.licenseUrl : '#';
    $('musicAttribution').textContent = track ? (track.attribution || track.license || 'Periksa halaman sumber untuk detail hak penggunaan.') : '';
    $('musicAttributionBox').hidden = !track;
    $('musicPlayButton').textContent = (officialEmbed ? !state.embedPlaying : audio.paused) ? '▶' : 'Ⅱ';
    $('musicMiniPlay').textContent = (officialEmbed ? !state.embedPlaying : audio.paused) ? '▶' : 'Ⅱ';
    syncTrackState();
    const playing = officialEmbed ? state.embedPlaying : !audio.paused && !audio.ended;
    document.body.classList.toggle('arya-music-playing', Boolean(playing));
    window.dispatchEvent(new CustomEvent('aryanzz:music-playback-state', { detail: { playing: Boolean(playing), source: officialEmbed ? 'official-embed' : 'direct-audio' } }));
  }
  function updateProgress() {
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    const current = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
    $('musicProgress').max = duration || 1;
    $('musicProgress').value = Math.min(current, duration || 1);
    $('musicElapsed').textContent = durationText(current);
    $('musicDuration').textContent = durationText(duration);
    syncLyrics(current * 1000);
  }
  function parseLyrics(source) {
    const lines = [];
    String(source || '').split(/\r?\n/).forEach(line => {
      const stamps = Array.from(line.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g));
      const text = line.replace(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g, '').trim();
      if (!text) return;
      stamps.forEach(match => {
        const fraction = String(match[3] || '0');
        const millis = fraction.length === 1 ? Number(fraction) * 100 : fraction.length === 2 ? Number(fraction) * 10 : Number(fraction);
        lines.push({ time: (Number(match[1]) * 60 + Number(match[2])) * 1000 + millis, text });
      });
    });
    return lines.sort((a, b) => a.time - b.time);
  }
  async function loadLyrics(track, token) {
    if (token !== state.lyricsToken) return;
    state.lyrics = [];
    state.lyricActiveIndex = -1;
    $('musicLyricsLines').textContent = 'Mencari lirik yang cocok…';
    const exact = new URL('https://lrclib.net/api/get');
    exact.searchParams.set('track_name', track.title);
    exact.searchParams.set('artist_name', track.artist);
    if (track.album) exact.searchParams.set('album_name', track.album);
    if (track.duration) exact.searchParams.set('duration', String(Math.round(track.duration)));
    let item = null;
    try {
      const response = await fetch(exact.href, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
      if (response.ok) item = await response.json();
    } catch (_) {}
    if (token !== state.lyricsToken) return;
    if (!item) {
      try {
        const search = new URL('https://lrclib.net/api/search');
        search.searchParams.set('q', track.title + ' ' + track.artist);
        const response = await fetch(search.href, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
        if (response.ok) {
          const rows = await response.json();
          item = (Array.isArray(rows) ? rows : []).find(candidate =>
            normalize(candidate.trackName) === normalize(track.title) &&
            normalize(candidate.artistName) === normalize(track.artist) &&
            (!track.duration || !candidate.duration || Math.abs(Number(candidate.duration) - track.duration) <= 6)
          ) || null;
        }
      } catch (_) {}
    }
    if (token !== state.lyricsToken) return;
    if (!item) { $('musicLyricsLines').textContent = 'Lirik yang cocok belum tersedia.'; return; }
    const synced = parseLyrics(item.syncedLyrics);
    if (synced.length) {
      state.lyrics = synced;
      renderLyrics();
    } else if (item.plainLyrics) {
      $('musicLyricsLines').textContent = item.plainLyrics;
    } else $('musicLyricsLines').textContent = 'Lirik yang cocok belum tersedia.';
  }
  function renderLyrics() {
    const host = $('musicLyricsLines');
    host.replaceChildren();
    state.lyricActiveIndex = -1;
    state.lyricNodes = state.lyrics.map(line => {
      const node = document.createElement('p');
      node.className = 'music-lyric-line';
      node.textContent = line.text;
      host.append(node);
      return node;
    });
  }
  function syncLyrics(time) {
    if (!state.lyrics.length) return;
    let active = -1;
    for (let i = 0; i < state.lyrics.length; i++) {
      if (state.lyrics[i].time <= time) active = i; else break;
    }
    if (active === state.lyricActiveIndex) return;
    state.lyricActiveIndex = active;
    state.lyricNodes.forEach((node, i) => node.classList.toggle('active', i === active));
    if (active >= 0 && state.lyricNodes[active] && state.lyricNodes[active].parentElement) {
      state.lyricNodes[active].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }
  function updateMediaSession(track) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title, artist: track.artist, album: track.album || 'ARYANZZ Music',
        artwork: imageFor(track) ? [{ src: imageFor(track), sizes: '512x512', type: 'image/jpeg' }] : []
      });
      navigator.mediaSession.setActionHandler('play', playCurrent);
      navigator.mediaSession.setActionHandler('pause', pauseCurrent);
      navigator.mediaSession.setActionHandler('previoustrack', previousTrack);
      navigator.mediaSession.setActionHandler('nexttrack', nextTrack);
    } catch (_) {}
  }
  function stopEmbedSync() {
    if (embedSyncTimer) clearInterval(embedSyncTimer);
    embedSyncTimer = null;
  }
  function updateEmbedProgress() {
    if (!youtubePlayer || !state.current || !state.current.embedVideoId) return;
    try {
      const current = Math.max(0, Number(youtubePlayer.getCurrentTime()) || 0);
      const duration = Math.max(0, Number(youtubePlayer.getDuration()) || Number(state.current.duration) || 0);
      if (duration > 0) {
        $('musicProgress').max = duration;
        $('musicProgress').value = Math.min(current, duration);
        $('musicElapsed').textContent = durationText(current);
        $('musicDuration').textContent = durationText(duration);
      }
      syncLyrics(current * 1000);
    } catch (_) {}
  }
  function startEmbedSync() {
    stopEmbedSync();
    updateEmbedProgress();
    embedSyncTimer = setInterval(updateEmbedProgress, 500);
  }
  function loadYouTubeIframeApi() {
    if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
    if (youtubeApiPromise) return youtubeApiPromise;
    youtubeApiPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        document.querySelector('script[data-aryanzz-youtube-api]')?.remove();
        reject(new Error('Pemutar YouTube belum merespons.'));
      }, 15000);
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof previous === 'function') { try { previous(); } catch (_) {} }
        clearTimeout(timeout);
        resolve(window.YT);
      };
      let script = document.querySelector('script[data-aryanzz-youtube-api]');
      if (!script) {
        script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.async = true;
        script.dataset.aryanzzYoutubeApi = '1';
        script.onerror = () => { clearTimeout(timeout); script.remove(); reject(new Error('API pemutar YouTube gagal dimuat.')); };
        document.head.append(script);
      }
    }).catch(error => {
      youtubeApiPromise = null;
      throw error;
    });
    return youtubeApiPromise;
  }
  async function playOfficialEmbed(track) {
    const api = await loadYouTubeIframeApi();
    if (!state.current || state.current.embedVideoId !== track.embedVideoId) return;
    $('musicOfficialFrame').hidden = false;
    $('musicNowArt').hidden = true;
    const onStateChange = event => {
      if (!state.current || !state.current.embedVideoId) return;
      if (event.data === 1) {
        state.embedPlaying = true;
        startEmbedSync();
        updatePlayer();
      } else if (event.data === 0) {
        state.embedPlaying = false;
        stopEmbedSync();
        nextTrack();
      } else if (event.data === 2 || event.data === -1 || event.data === 5) {
        state.embedPlaying = false;
        stopEmbedSync();
        updatePlayer();
      }
    };
    if (!youtubePlayer) {
      youtubePlayer = new api.Player('musicOfficialFrame', {
        width: '100%', height: '220', videoId: track.embedVideoId,
        host: 'https://www.youtube-nocookie.com',
        playerVars: { autoplay: 1, controls: 1, playsinline: 1, rel: 0, modestbranding: 1, origin: location.origin },
        events: {
          onReady: event => {
            const currentId = state.current && state.current.embedVideoId;
            event.target.setVolume(Math.round(Number($('musicVolume').value) * 100));
            if (currentId) event.target.loadVideoById(currentId);
          },
          onStateChange
        }
      });
    } else {
      youtubePlayer.setVolume(Math.round(Number($('musicVolume').value) * 100));
      youtubePlayer.loadVideoById(track.embedVideoId);
      state.embedPlaying = true;
      updatePlayer();
    }
  }
  function playCurrent() {
    if (state.current && state.current.embedVideoId) {
      try { youtubePlayer?.playVideo(); } catch (_) {}
    } else audio.play().catch(() => {});
  }
  function pauseCurrent() {
    if (state.current && state.current.embedVideoId) {
      try { youtubePlayer?.pauseVideo(); } catch (_) {}
    } else audio.pause();
  }
  async function playTrack(track, index) {
    if (!track || (!track.streamUrl && !track.embedVideoId)) return;
    state.queue = state.results.slice();
    state.index = index;
    state.current = track;
    state.embedPlaying = false;
    const lyricToken = ++state.lyricsToken;
    updatePlayer();
    $('musicLyricsLines').textContent = 'Mencari lirik yang cocok…';
    updateMediaSession(track);
    if (track.embedVideoId) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      try {
        await playOfficialEmbed(track);
        loadLyrics(track, lyricToken);
        setStatus('Memutar melalui pemutar resmi YouTube di dalam ARYANZZ. Ketersediaan durasi penuh mengikuti akun, wilayah, iklan, dan pemilik konten.');
      } catch (error) {
        setStatus('Pemutar resmi YouTube tidak dapat dimuat: ' + cleanText(error.message, 'coba lagi atau pilih sumber lain') + '.');
      }
      updatePlayer();
      return;
    }
    stopEmbedSync();
    if (youtubePlayer) { try { youtubePlayer.stopVideo(); } catch (_) {} }
    $('musicOfficialFrame').hidden = true;
    $('musicNowArt').hidden = false;
    audio.src = track.streamUrl;
    audio.load();
    try {
      await audio.play();
      updatePlayer();
      loadLyrics(track, lyricToken);
    } catch (error) {
      setStatus('Stream tidak dapat diputar: ' + cleanText(error.message, 'sumber sedang tidak tersedia') + '. Coba lagu lain.');
    }
  }
  function refillShuffleBag(excludeIndex) {
    const bag = state.queue.map((_, index) => index).filter(index => index !== excludeIndex);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    state.shuffleBag = bag;
  }
  function nextTrack() {
    if (!state.queue.length) return;
    let next;
    if (state.shuffle) {
      if (!state.shuffleBag.length) {
        if (!state.repeat) { pauseCurrent(); return; }
        refillShuffleBag(state.queue.length > 1 ? state.index : -1);
      }
      next = state.shuffleBag.shift();
      if (typeof next !== 'number') { audio.pause(); return; }
      state.shuffleHistory.push(state.index);
    } else {
      next = state.index + 1;
      if (next >= state.queue.length) next = state.repeat ? 0 : -1;
    }
    if (next < 0) { pauseCurrent(); return; }
    state.index = next;
    playTrack(state.queue[next], next);
  }
  function previousTrack() {
    if (state.current && state.current.embedVideoId && youtubePlayer) {
      try { if (Number(youtubePlayer.getCurrentTime()) > 3) { youtubePlayer.seekTo(0, true); return; } } catch (_) {}
    } else if (audio.currentTime > 3) { audio.currentTime = 0; return; }
    if (!state.queue.length) return;
    if (state.shuffle && state.shuffleHistory.length) {
      const previous = state.shuffleHistory.pop();
      state.shuffleBag.unshift(state.index);
      state.index = previous;
      playTrack(state.queue[previous], previous);
      return;
    }
    let previous = state.index - 1;
    if (previous < 0) previous = state.repeat ? state.queue.length - 1 : 0;
    state.index = previous;
    playTrack(state.queue[previous], previous);
  }
  async function runSearch() {
    if (state.searching) return;
    const query = cleanText($('musicSearch').value, '');
    if (!query) { setStatus('Masukkan judul lagu atau nama artis.'); return; }
    const token = ++state.searchToken;
    setBusy(true);
    setStatus('Mencari lagu yang memiliki stream full-length…');
    $('musicResults').innerHTML = '<div class="music-empty">Menghubungkan katalog musik…</div>';
    const tasks = await Promise.allSettled([searchOfficialYouTube(query), searchAudius(query), searchOpenverse(query), searchArchive(query), searchWikimedia(query)]);
    if (token !== state.searchToken) return;
    const results = [];
    tasks.forEach(result => { if (result.status === 'fulfilled' && Array.isArray(result.value)) results.push(...result.value); });
    const seen = new Set();
    state.results = results.filter(track => {
      const key = normalize(track.title) + '|' + normalize(track.artist);
      if ((!track.streamUrl && !track.embedVideoId) || seen.has(key)) return false;
      seen.add(key); return true;
    }).sort((a, b) => {
      const rank = { youtube_official: 0, audius: 1, openverse: 2, internet_archive: 3, wikimedia_commons: 4 };
      return (rank[a.source] ?? 9) - (rank[b.source] ?? 9);
    });
    renderResults();
    const count = state.results.length;
    setStatus(count ? count + ' hasil musik ditemukan. Pemutaran mengikuti sumber: stream langsung atau pemutar resmi di dalam ARYANZZ.' :
      'Belum ada hasil yang dapat diputar dari sumber yang tersedia. Katalog komersial tidak akan disamarkan sebagai file audio.');
    setBusy(false);
  }
  $('musicSearchButton').addEventListener('click', runSearch);
  $('musicSearch').addEventListener('keydown', event => { if (event.key === 'Enter') runSearch(); });
  $('musicPlayButton').addEventListener('click', () => (state.current && state.current.embedVideoId) ? (state.embedPlaying ? pauseCurrent() : playCurrent()) : (audio.paused ? playCurrent() : pauseCurrent()));
  $('musicMiniPlay').addEventListener('click', () => (state.current && state.current.embedVideoId) ? (state.embedPlaying ? pauseCurrent() : playCurrent()) : (audio.paused ? playCurrent() : pauseCurrent()));
  $('musicNext').addEventListener('click', nextTrack);
  $('musicPrevious').addEventListener('click', previousTrack);
  $('musicMiniNext').addEventListener('click', nextTrack);
  $('musicProgress').addEventListener('input', () => {
    if (state.current && state.current.embedVideoId && youtubePlayer) { try { youtubePlayer.seekTo(Number($('musicProgress').value), true); } catch (_) {} }
    else if (Number.isFinite(audio.duration)) audio.currentTime = Number($('musicProgress').value);
  });
  $('musicVolume').addEventListener('input', () => {
    if (state.current && state.current.embedVideoId && youtubePlayer) { try { youtubePlayer.setVolume(Math.round(Number($('musicVolume').value) * 100)); } catch (_) {} }
    else audio.volume = Number($('musicVolume').value);
  });
  $('musicFavoriteButton').addEventListener('click', () => { if (state.current) toggleFavorite(state.current); });
  $('musicShuffle').addEventListener('click', () => {
    state.shuffle = !state.shuffle;
    state.shuffleHistory = [];
    if (state.shuffle) refillShuffleBag(state.index); else state.shuffleBag = [];
    $('musicShuffle').classList.toggle('active', state.shuffle);
  });
  $('musicRepeat').addEventListener('click', () => { state.repeat = !state.repeat; $('musicRepeat').classList.toggle('active', state.repeat); });
  audio.volume = 0.85;
  audio.addEventListener('play', updatePlayer);
  audio.addEventListener('pause', updatePlayer);
  audio.addEventListener('timeupdate', updateProgress);
  audio.addEventListener('loadedmetadata', () => {
    updateProgress();
    if (Number.isFinite(audio.duration) && audio.duration > 0 && audio.duration <= 30) {
      audio.pause();
      setStatus('Sumber ini hanya menyediakan preview singkat; tidak ditampilkan sebagai lagu full-length.');
      nextTrack();
    }
  });
  audio.addEventListener('ended', nextTrack);
  audio.addEventListener('error', () => {
    if (state.current) setStatus('Stream sumber ini gagal dimuat. Coba lagu lain dari katalog.');
  });
  $('musicPrivacyLink').href = '/aryanzz-music-privacy.html';
  updatePlayer();
})();
