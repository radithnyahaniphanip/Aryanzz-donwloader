
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../public/youtube-app.html', import.meta.url), 'utf8');
const js = readFileSync(new URL('../public/aryanzz-music-web.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../public/aryanzz-music-web.css', import.meta.url), 'utf8');
const motionCss = readFileSync(new URL('../public/arya-premium-motion.css', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const privacy = readFileSync(new URL('../public/aryanzz-music-privacy.html', import.meta.url), 'utf8');

assert.ok(html.includes('name="robots" content="noindex,nofollow"'), 'Music must remain private while in development.');
assert.ok(html.includes('id="musicSearch"') && html.includes('id="musicResults"') && html.includes('id="musicAudio"'));
assert.ok(html.includes('id="musicOfficialFrame"') && html.includes('allow="autoplay; encrypted-media; picture-in-picture; fullscreen"'), 'The web player must host YouTube inside the app without redirecting to another application.');
assert.ok(html.includes('/aryanzz-music-web.css?v=__ARYANZZ_VERSION__') && html.includes('/aryanzz-music-web.js?v=__ARYANZZ_VERSION__'));
assert.ok(html.includes('/arya-premium-motion.css?v=__ARYANZZ_VERSION__') && html.includes('/arya-premium-motion.js?v=__ARYANZZ_VERSION__'), 'Music must load the shared premium visual and motion layer.');
assert.ok(sw.includes('/aryanzz-music-web.css?v=__ARYANZZ_VERSION__') && sw.includes('/aryanzz-music-web.js?v=__ARYANZZ_VERSION__'), 'The PWA shell must cache the private Music player assets.');
assert.ok(css.includes('backdrop-filter:blur') && css.includes('feTurbulence') === false, 'Glass UI is provided by the shared grain layer and local page styles.');
assert.ok(js.includes('https://api.audius.co/v1') && js.includes('https://api.openverse.org/v1/audio/'));
assert.ok(js.includes("fetch('/api/search'") && js.includes("https://www.youtube.com/iframe_api") && js.includes("host: 'https://www.youtube-nocookie.com'"), 'Copyrighted catalogue results must play through the official YouTube embed inside ARYANZZ, not extracted media URLs.');
assert.ok(js.includes("function playOfficialEmbed(track)") && js.includes("youtubePlayer.loadVideoById(track.embedVideoId)") && js.includes("youtubePlayer.seekTo"), 'The official embedded player must support track changes and in-app seek controls.');
assert.ok(js.includes('(!track.streamUrl && !track.embedVideoId)'), 'Official embed-only YouTube catalogue results must not be discarded by the direct-stream filter.');
assert.ok(privacy.includes('youtube-nocookie.com') && privacy.includes('policies.google.com/privacy') && privacy.includes('alamat IP'), 'The privacy notice must disclose YouTube embedded playback and third-party data processing.');
assert.ok(js.includes('https://archive.org/advancedsearch.php') && js.includes('https://commons.wikimedia.org/w/api.php'));
assert.ok(js.includes('Number(file.size || file.length)') && js.includes('item.runtime || (meta.metadata && meta.metadata.runtime)'), 'Internet Archive file byte size must never be mistaken for track duration.');
assert.ok(js.includes('lyricsToken') && js.includes('token !== state.lyricsToken'), 'Lyrics from a previous track must not overwrite the currently selected track.');
assert.ok(js.includes('https://lrclib.net/api/get') && js.includes('parseLyrics'));
assert.ok(js.includes('audio.play()') && js.includes('navigator.mediaSession'));
assert.ok(js.includes('function syncTrackState()') && js.includes("row.classList.toggle('is-playing', Boolean(playing))") && js.includes('aria-current'), 'The Music result list must show the selected track and its real playback state.');
assert.ok(motionCss.includes('.music-track-playing-indicator') && motionCss.includes('@keyframes aryaDiscSpin'), 'The Music player must animate its disc and active-track equalizer.');
assert.ok(js.includes('(rank[a.source] ?? 9) - (rank[b.source] ?? 9)'), 'Audius priority 0 must remain first instead of being treated as an unknown source.');
assert.ok(js.includes('state.shuffleBag') && js.includes('state.shuffleHistory') && js.includes('function refillShuffleBag(excludeIndex)'), 'Shuffle must consume a shuffled bag without repeating tracks until the queue is exhausted, and retain a back-history.');
assert.ok(js.includes('if (!state.repeat) { pauseCurrent(); return; }') && js.includes('refillShuffleBag(state.queue.length > 1 ? state.index : -1)'), 'Shuffle must stop after one pass unless repeat is enabled, including a single-track repeat queue.');
assert.ok(js.includes('Array.isArray(value) ? value.filter(item => typeof item === \'string\') : []'), 'Corrupt or unexpected favorite storage must not stop the player from loading.');
assert.ok(js.includes('Number(item.duration) > 30') && js.includes('audio.duration <= 30'), 'Preview-length recordings must not be represented as full tracks.');
assert.ok(js.includes('archiveLicenseAllowed') && js.includes('openverseLicenseAllowed') && js.includes('commonsLicenseAllowed'));
assert.ok(!js.includes('youtube.com/results?search_query=') && !js.includes('googlevideo.com'));
assert.ok(!html.includes('downloadButton'), 'The music player must not add a downloader action.');
console.log('PASS ARYANZZ Music web private player: responsive glass UI, native audio, open-license source filters, exact lyrics and preview-length guard.');
