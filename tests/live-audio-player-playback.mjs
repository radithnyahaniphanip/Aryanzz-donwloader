import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const modulePath = process.env.PLAYWRIGHT_MODULE || '/tmp/aryanzz-audio-qa/node_modules/playwright/index.mjs';
const { chromium } = await import(pathToFileURL(modulePath).href);
const WORKER_URL = String(process.env.WORKER_URL || 'https://aryanzz-donwloader.aryanz.workers.dev').replace(/\/+$/, '');
const AUDIO_JOB_ID = String(process.env.AUDIO_JOB_ID || '').trim();
const AUDIO_SOURCE_URL = String(process.env.AUDIO_SOURCE_URL || '').trim();
assert.match(AUDIO_JOB_ID, /^[a-f0-9-]{36}$/i, 'A real completed public MP3 job ID is required.');
assert.ok(/^https:\/\/soundcloud\.com\//i.test(AUDIO_SOURCE_URL), 'The playback QA source must be the public SoundCloud test track.');
const previewUrl = WORKER_URL + '/api/scrapr/public/audio/jobs/' + AUDIO_JOB_ID + '/file?inline=1';

async function testDevice(browser, label, options) {
  const context = await browser.newContext({ ...options, acceptDownloads: true });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    await page.goto(WORKER_URL + '/', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.locator('#url').waitFor({ state: 'visible', timeout: 90000 });
    await page.waitForFunction(() => typeof window.ARYANZZAudioMP3?.mountInlinePlayer === 'function', null, { timeout: 30000 });
    await page.waitForFunction(() => Boolean(window.aryanzzAuthUser?.id), null, { timeout: 30000 });
    await page.evaluate(async () => { await window.aryanzzAuthReady; await window.aryanzzGuestReady; });
    const gate = page.locator('#aryAuthGate');
    if (await gate.isVisible().catch(() => false)) {
      const close = page.locator('#aryAuthClose');
      if (await close.isVisible().catch(() => false)) {
        await close.click();
        await gate.waitFor({ state: 'hidden', timeout: 15000 });
      }
    }
    await page.evaluate(({ source, preview }) => {
      const host = document.createElement('div');
      host.id = 'qa-audio-player';
      host.style.cssText = 'position:relative;z-index:99999;max-width:640px;margin:24px auto;padding:12px;background:#07152a;border-radius:16px';
      document.body.append(host);
      const mounted = window.ARYANZZAudioMP3.mountInlinePlayer(host, source, {
        title: 'QA · SoundCloud public MP3', platform: 'SoundCloud', verified: true, previewUrl: preview
      });
      if (!mounted) throw new Error('Inline player could not be mounted.');
    }, { source: AUDIO_SOURCE_URL, preview: previewUrl });
    const launch = page.locator('#qa-audio-player .ary-inline-official-play');
    await launch.waitFor({ state: 'visible' });
    assert.equal((await launch.innerText()).trim(), '▶ Putar di sini', label + ' must use the requested in-page play label.');
    await launch.click();
    const player = page.locator('#qa-audio-player .ary-native-audio-player');
    await player.waitFor({ state: 'visible', timeout: 15000 });
    const metadata = await page.waitForFunction(() => {
      const audio = document.querySelector('#qa-audio-player audio');
      return audio && audio.readyState >= 1 && Number.isFinite(audio.duration) && audio.duration > 0;
    }, null, { timeout: 45000 });
    const initial = await page.evaluate(() => {
      const audio = document.querySelector('#qa-audio-player audio');
      const clocks = [...document.querySelectorAll('#qa-audio-player .ary-native-audio-clock')].map(el => el.textContent);
      return { duration: audio.duration, paused: audio.paused, clocks, playLabel: document.querySelector('#qa-audio-player .ary-native-audio-play')?.getAttribute('aria-label') };
    });
    assert.ok(initial.duration > 1 && initial.duration < 600, label + ' did not load a plausible MP3 duration: ' + JSON.stringify(initial));
    assert.notEqual(initial.clocks.at(-1), '--:--', label + ' duration clock did not render.');
    assert.equal(initial.playLabel, 'Putar audio', label + ' play button initial state is incorrect.');
    const play = page.locator('#qa-audio-player .ary-native-audio-play');
    const seek = page.locator('#qa-audio-player .ary-native-audio-controls input[type=range]');
    const speed = page.locator('#qa-audio-player .ary-native-audio-controls select');
    await play.click();
    await page.waitForFunction(() => {
      const audio = document.querySelector('#qa-audio-player audio');
      return audio && !audio.paused && audio.currentTime > 0.35;
    }, null, { timeout: 25000 });
    const playing = await page.evaluate(() => ({
      time: document.querySelector('#qa-audio-player audio').currentTime,
      progress: Number(document.querySelector('#qa-audio-player .ary-native-audio-controls input[type=range]').value),
      playLabel: document.querySelector('#qa-audio-player .ary-native-audio-play').getAttribute('aria-label')
    }));
    assert.ok(playing.time > 0.35 && playing.progress > 0, label + ' playback timeline did not advance: ' + JSON.stringify(playing));
    assert.equal(playing.playLabel, 'Jeda audio', label + ' play button did not switch to pause.');
    await play.click();
    await page.waitForFunction(() => document.querySelector('#qa-audio-player audio')?.paused === true, null, { timeout: 10000 });
    await seek.evaluate(el => { el.value = '500'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.waitForFunction(() => {
      const audio = document.querySelector('#qa-audio-player audio');
      return audio && Math.abs(audio.currentTime - audio.duration * 0.5) < 2.5;
    }, null, { timeout: 15000 });
    const midpoint = await page.evaluate(() => document.querySelector('#qa-audio-player audio').currentTime);
    await speed.selectOption('1.25');
    await page.waitForFunction(() => document.querySelector('#qa-audio-player audio')?.playbackRate === 1.25, null, { timeout: 5000 });
    await play.click();
    await page.waitForFunction(target => {
      const audio = document.querySelector('#qa-audio-player audio');
      return audio && !audio.paused && audio.currentTime > target + 0.25;
    }, midpoint, { timeout: 15000 });
    await play.click();
    await page.waitForFunction(() => document.querySelector('#qa-audio-player audio')?.paused === true, null, { timeout: 10000 });
    const final = await page.evaluate(() => ({
      time: document.querySelector('#qa-audio-player audio').currentTime,
      duration: document.querySelector('#qa-audio-player audio').duration,
      speed: document.querySelector('#qa-audio-player audio').playbackRate,
      status: document.querySelector('#qa-audio-player .ary-native-audio-message')?.textContent || ''
    }));
    assert.equal(final.speed, 1.25, label + ' playback speed control did not apply.');
    assert.equal(final.status, '', label + ' player reported a media error: ' + final.status);
    console.log('PASS ' + label + ' real MP3 player: duration=' + Math.round(final.duration) + 's, timeline advanced, play/pause, 50% seek and 1.25x speed verified.');
    const downloadUrl = WORKER_URL + '/api/scrapr/public/audio/jobs/' + AUDIO_JOB_ID + '/file';
    const downloadResponse = await page.request.get(downloadUrl, { headers: { range: 'bytes=0-31' } });
    assert.equal(downloadResponse.status(), 206, label + ' MP3 download endpoint must support byte-range downloads.');
    assert.match(downloadResponse.headers()['content-type'] || '', /audio\/mpeg/i, label + ' download response must be audio/mpeg.');
    assert.match(downloadResponse.headers()['content-disposition'] || '', /^attachment;/i, label + ' download response must instruct Chrome to download, not display inline.');
    const downloadButton = await page.evaluate((source) => {
      const button = document.createElement('button');
      button.id = 'qa-download-mp3';
      button.type = 'button';
      button.textContent = '⬇ Download MP3';
      button.style.cssText = 'position:fixed;top:12px;left:12px;z-index:2147483647;padding:14px;background:#176b43;color:white;border:0;border-radius:10px';
      const status = document.createElement('div');
      status.id = 'qa-download-status';
      status.style.cssText = 'position:fixed;top:70px;left:12px;z-index:2147483647;background:#07152a;color:white;padding:8px';
      button.addEventListener('click', () => {
        void window.ARYANZZAudioMP3.downloadSmart({ url: source, title: 'QA SoundCloud Download', platform: 'SoundCloud' }, button, status, 128);
      });
      document.body.append(button, status);
      return button.id;
    }, AUDIO_SOURCE_URL);
    assert.equal(downloadButton, 'qa-download-mp3');
    const downloadEvent = page.waitForEvent('download', { timeout: 60000 });
    await page.locator('#qa-download-mp3').click();
    const downloaded = await downloadEvent;
    assert.match(downloaded.suggestedFilename(), /Winterwell\.mp3$/i, label + ' Chrome download must keep the original track filename: ' + downloaded.suggestedFilename());
    assert.equal(await downloaded.failure(), null, label + ' Chrome download failed.');
    const downloadedPath = await downloaded.path();
    const { stat } = await import('node:fs/promises');
    assert.ok((await stat(downloadedPath)).size > 100000, label + ' downloaded MP3 is unexpectedly empty or truncated.');
    console.log('PASS ' + label + ' actual ARYANZZ MP3 button: background job completed and Chrome automatic download produced ' + downloaded.suggestedFilename() + '.');
    const youtubeHost = await page.evaluate(() => {
      const host = document.createElement('div');
      host.id = 'qa-youtube-player';
      host.style.cssText = 'position:fixed;top:110px;left:8px;right:8px;z-index:2147483647;max-width:640px;margin:0 auto;padding:12px;background:#07152a;border-radius:16px';
      document.body.append(host);
      const mounted = window.ARYANZZAudioMP3.mountInlinePlayer(host, 'https://www.youtube.com/watch?v=YE7VzlLtp-4', { title: 'QA YouTube audio', platform: 'YouTube' });
      if (!mounted) throw new Error('YouTube in-page player could not be mounted.');
      return true;
    });
    assert.equal(youtubeHost, true);
    const youtubeLaunch = page.locator('#qa-youtube-player .ary-inline-official-play');
    assert.equal((await youtubeLaunch.innerText()).trim(), '▶ Putar di sini', label + ' YouTube results must use the same in-page play label.');
    await youtubeLaunch.click();
    const youtubeFrame = page.locator('#qa-youtube-player iframe');
    await youtubeFrame.waitFor({ state: 'visible', timeout: 15000 });
    const youtubeFrameUrl = await youtubeFrame.getAttribute('src');
    assert.ok(youtubeFrameUrl.includes('youtube-nocookie.com/embed/YE7VzlLtp-4') && youtubeFrameUrl.includes('controls=1'), label + ' YouTube result must open its official player with timeline controls: ' + youtubeFrameUrl);
    assert.ok((await page.locator('#qa-youtube-player .ary-inline-official-note').innerText()).includes('kontrol play dan progress'), label + ' YouTube player must explain its in-player controls.');
    console.log('PASS ' + label + ' YouTube official embed and in-player timeline controls verified.');
    await page.close();
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch({ headless: true });
try {
  await testDevice(browser, 'Desktop Chromium', { viewport: { width: 1366, height: 900 }, serviceWorkers: 'block' });
  await testDevice(browser, 'Android-like Chromium 390px', {
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, serviceWorkers: 'block',
    userAgent: 'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'
  });
  console.log('All live in-page MP3 playback checks passed.');
} finally {
  await browser.close();
}
