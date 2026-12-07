const MODEL = "@cf/openai/whisper-large-v3-turbo";
const LRCLIB = "https://lrclib.net/api/";
const WAV_HEADER_BYTES = 44;
const MAX_AUDIO_BYTES = 600 * 1024;
const MIN_AUDIO_DATA_BYTES = 16000 * 2 * 6;
const MAX_AUDIO_DATA_BYTES = 16000 * 2 * 15;
const RATE_LIMIT_MS = 8000;
const lastRequestByIp = new Map();

const normalize = value => String(value || "")
  .toLowerCase()
  .normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/\[(?:verse|chorus|bridge|intro|outro)[^\]]*\]/gi, " ")
  .replace(/\s*\((?:feat\.?|ft\.?)[^)]*\)/gi, " ")
  .replace(/\s*\[(?:feat\.?|ft\.?)[^\]]*\]/gi, " ")
  .replace(/[^\p{L}\p{N}]+/gu, " ")
  .trim()
  .replace(/\s+/g, " ");

const tokens = value => normalize(value).split(" ").filter(Boolean);

function respond(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...extraHeaders
    }
  });
}

function inspectPcmWav(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < WAV_HEADER_BYTES) return null;
  const fourCc = offset => String.fromCharCode(
    bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]
  );
  if (fourCc(0) !== "RIFF" || fourCc(8) !== "WAVE"
    || fourCc(12) !== "fmt " || fourCc(36) !== "data") return null;

  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const dataBytes = header.getUint32(40, true);
  if (header.getUint32(4, true) !== bytes.length - 8
    || header.getUint32(16, true) !== 16
    || header.getUint16(20, true) !== 1
    || header.getUint16(22, true) !== 1
    || header.getUint32(24, true) !== 16000
    || header.getUint32(28, true) !== 32000
    || header.getUint16(32, true) !== 2
    || header.getUint16(34, true) !== 16
    || dataBytes !== bytes.length - WAV_HEADER_BYTES
    || dataBytes % 2 !== 0) return null;

  return { dataBytes };
}

function baseTitleForVersion(title) {
  return String(title || "").trim()
    .replace(/\s*[-–—|:]?\s*(?:\(|\[)?\s*(?:official\s+)?(?:dj\s+)?(?:remix|rework|bootleg|edit|slowed(?:\s*(?:\+|and)\s*reverb)?|sped\s*up|speed\s*up|nightcore|bass\s*boosted|funkot|breakbeat|koplo|phonk|house\s+mix|techno\s+mix|trance\s+mix)(?:\s+(?:version|edit|mix))?\s*(?:\)|\])?\s*$/i, "")
    .trim()
    .replace(/\s+/g, " ");
}

function isMultiTrackMix(title) {
  return /(?:\bdj\s*set\b|\bfull\s*mix\b|\bcontinuous\s*mix\b|\bnonstop\b|\bmashup\b|\bmega\s*remix\b|\bmegaremix\b|\bcompilation\b|\b(?:1|2|3)\s*(?:hour|hr)s?\b)/i
    .test(String(title || ""));
}

function parseSegments(result) {
  if (Array.isArray(result?.segments)) {
    return result.segments.map(segment => ({
      start: Number(segment?.start),
      end: Number(segment?.end),
      text: String(segment?.text || "").trim()
    })).filter(segment => Number.isFinite(segment.start)
      && Number.isFinite(segment.end) && segment.end > segment.start && segment.text);
  }

  const vtt = String(result?.vtt || "");
  const segments = [];
  const blocks = vtt.replace(/\r/g, "").split(/\n\s*\n/);
  for (const block of blocks) {
    const match = block.match(/(\d{2}):(\d{2}):(\d{2})[.,](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[.,](\d{3})\s*\n([\s\S]+)/);
    if (!match) continue;
    const seconds = (h, m, s, ms) =>
      Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000;
    segments.push({
      start: seconds(match[1], match[2], match[3], match[4]),
      end: seconds(match[5], match[6], match[7], match[8]),
      text: match[9].trim().replace(/\s+/g, " ")
    });
  }
  return segments;
}

function transcriptText(result, segments) {
  const text = String(result?.text || result?.transcription_info?.text || "").trim();
  return text || segments.map(segment => segment.text).join(" ").trim();
}

function longestCommonRun(left, right) {
  if (!left.length || !right.length) return { length: 0, leftStart: -1, rightStart: -1 };
  let previous = new Array(right.length + 1).fill(0);
  let best = { length: 0, leftStart: -1, rightStart: -1 };
  for (let i = 1; i <= left.length; i++) {
    const current = new Array(right.length + 1).fill(0);
    for (let j = 1; j <= right.length; j++) {
      if (left[i - 1] !== right[j - 1]) continue;
      current[j] = previous[j - 1] + 1;
      if (current[j] > best.length) {
        best = {
          length: current[j],
          leftStart: i - current[j],
          rightStart: j - current[j]
        };
      }
    }
    previous = current;
  }
  return best;
}

function longestCommonSubsequence(left, right) {
  if (!left.length || !right.length) return {words: [], rightPositions: []};
  const boundedRight = right.slice(0, 2500);
  const rows = Array.from({length: left.length + 1},
    () => new Uint16Array(boundedRight.length + 1));
  for (let i = 1; i <= left.length; i++) {
    for (let j = 1; j <= boundedRight.length; j++) {
      rows[i][j] = left[i - 1] === boundedRight[j - 1]
        ? rows[i - 1][j - 1] + 1
        : Math.max(rows[i - 1][j], rows[i][j - 1]);
    }
  }
  const words = [];
  const rightPositions = [];
  let i = left.length;
  let j = boundedRight.length;
  while (i > 0 && j > 0) {
    if (left[i - 1] === boundedRight[j - 1]) {
      words.push(left[i - 1]);
      rightPositions.push(j - 1);
      i--;
      j--;
    } else if (rows[i - 1][j] >= rows[i][j - 1]) {
      i--;
    } else {
      j--;
    }
  }
  return {
    words: words.reverse(),
    rightPositions: rightPositions.reverse()
  };
}

function verifyTranscript(transcript, lyrics) {
  const heard = tokens(transcript);
  const printed = tokens(lyrics);
  if (heard.length < 6 || printed.length < 6) return { verified: false, score: 0 };
  // Permit small Whisper omissions, but require a substantial, ordered phrase
  // clustered within the actual lyric text rather than scattered common words.
  const alignment = longestCommonSubsequence(heard, printed);
  const matched = alignment.words;
  const ratio = matched.length / heard.length;
  const unique = new Set(matched).size;
  const first = alignment.rightPositions[0] ?? -1;
  const last = alignment.rightPositions[alignment.rightPositions.length - 1] ?? -1;
  const cohesion = first >= 0 && last >= first
    ? matched.length / (last - first + 1) : 0;
  const verified = matched.length >= 6 && ratio >= 0.30
    && unique >= 5 && cohesion >= 0.40;
  return {
    verified,
    score: Math.max(0, Math.min(100, Math.round(ratio * 100))),
    matchedWords: matched.length,
    heardWords: heard.length
  };
}

function lyricsText(record) {
  const plain = String(record?.plainLyrics || "").trim();
  if (plain) return plain;
  return String(record?.syncedLyrics || "")
    .replace(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]/g, " ")
    .replace(/\r/g, "\n");
}

function durationMatches(trackDurationMs, recordDurationSeconds, versionFallback) {
  const wanted = Number(trackDurationMs);
  const actual = Number(recordDurationSeconds) * 1000;
  if (!(wanted > 0) || !(actual > 0)) return true;
  const difference = Math.abs(wanted - actual);
  return versionFallback ? difference <= 90000 : difference <= 8000;
}

function artistMatches(wanted, candidate) {
  const a = normalize(wanted);
  const b = normalize(candidate);
  return !!a && !!b && (a === b || a.includes(b) || b.includes(a));
}

async function fetchJson(url, fetcher) {
  const response = await fetcher(url, {
    headers: {
      accept: "application/json",
      "Lrclib-Client": "ARYANZZ-Music-AI-Lyrics/1.0"
    },
    signal: AbortSignal.timeout(9000)
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Katalog lirik tidak tersedia (HTTP " + response.status + ").");
  const text = await response.text();
  if (text.length > 1_500_000) throw new Error("Respons katalog lirik terlalu besar.");
  return JSON.parse(text);
}

function phraseContained(haystack, phrase) {
  const whole = " " + normalize(haystack) + " ";
  const part = normalize(phrase);
  return !!part && whole.includes(" " + part + " ");
}

function scoreLyricsCandidate(track, option, item) {
  const candidateTitle = normalize(item?.trackName);
  const queryTitle = normalize(option.title);
  const metadata = [track.title, track.artist, track.album].filter(Boolean).join(" ");
  const candidateArtist = normalize(item?.artistName);
  if (!candidateTitle || !candidateArtist || !lyricsText(item).trim()) return -1;
  if (!(queryTitle === candidateTitle || phraseContained(queryTitle, candidateTitle))) return -1;
  if (candidateTitle.split(" ").length < 2 && queryTitle !== candidateTitle) return -1;
  if (!durationMatches(track.durationMs, item.duration,
    option.versionFallback || track.fingerprintVerified)) return -1;

  const directArtist = artistMatches(track.artist, item.artistName);
  const artistEmbeddedInMetadata = phraseContained(metadata, item.artistName);
  if (!directArtist && !artistEmbeddedInMetadata) return -1;

  let score = queryTitle === candidateTitle ? 100 : 70;
  score += directArtist ? 45 : 30;
  if (normalize(track.album) && normalize(item.albumName)
    && normalize(track.album) === normalize(item.albumName)) score += 8;
  if (item.syncedLyrics) score += 5;
  if (track.durationMs > 0 && Number(item.duration) > 0) {
    const delta = Math.abs(track.durationMs - Number(item.duration) * 1000);
    score += Math.max(0, 8 - Math.floor(delta / 1000));
  }
  return score;
}

async function findLyrics(track, fetcher) {
  const titles = [{ title: track.title, versionFallback: false }];
  const base = baseTitleForVersion(track.title);
  if (base && normalize(base) !== normalize(track.title) && !isMultiTrackMix(track.title)) {
    titles.push({ title: base, versionFallback: true });
  }

  for (const option of titles) {
    const exactUrl = new URL("get", LRCLIB);
    exactUrl.searchParams.set("track_name", option.title);
    exactUrl.searchParams.set("artist_name", track.artist);
    if (track.album) exactUrl.searchParams.set("album_name", track.album);
    if (!option.versionFallback && !track.fingerprintVerified && track.durationMs > 0) {
      exactUrl.searchParams.set("duration", String(Math.round(track.durationMs / 1000)));
    }

    let exact = null;
    try {
      exact = await fetchJson(exactUrl, fetcher);
    } catch {
      // Continue to the bounded catalogue search if the exact endpoint is unavailable.
    }
    if (exact && normalize(exact.trackName) === normalize(option.title)
      && artistMatches(track.artist, exact.artistName)
      && durationMatches(track.durationMs, exact.duration,
        option.versionFallback || track.fingerprintVerified)
      && lyricsText(exact).trim()) {
      return { record: exact, versionFallback: option.versionFallback };
    }

    // Some streaming catalogues put the performer at the end of the title and
    // put an uploader/channel name in the artist field. Search the full title,
    // title alone, and album context; accept an alternate artist only when its
    // complete name is actually present in the supplied track metadata.
    const queries = [...new Set([
      [option.title, track.artist].filter(Boolean).join(" "),
      option.title,
      [option.title, track.album].filter(Boolean).join(" ")
    ].map(value => value.trim()).filter(Boolean))];

    let best = null;
    let bestScore = -1;
    for (const query of queries) {
      const searchUrl = new URL("search", LRCLIB);
      searchUrl.searchParams.set("q", query);
      const records = await fetchJson(searchUrl, fetcher);
      if (!Array.isArray(records)) continue;
      for (const item of records) {
        const score = scoreLyricsCandidate(track, option, item);
        if (score > bestScore) {
          best = item;
          bestScore = score;
        }
      }
    }
    if (best && bestScore >= 100) {
      return { record: best, versionFallback: option.versionFallback };
    }
  }
  return null;
}

function timedTokens(segments, offsetMs) {
  const result = [];
  for (const segment of segments) {
    const words = tokens(segment.text);
    if (!words.length) continue;
    for (let i = 0; i < words.length; i++) {
      const fraction = (i + 0.15) / words.length;
      result.push({
        word: words[i],
        timeMs: Math.max(0, Math.round(offsetMs + (segment.start
          + (segment.end - segment.start) * fraction) * 1000))
      });
    }
  }
  return result;
}

function alignPlainLyrics(plainLyrics, segments, positionMs) {
  const heard = timedTokens(segments, positionMs);
  if (heard.length < 5) return "";
  const output = [];
  const used = new Set();
  const lines = String(plainLyrics || "").replace(/\r/g, "").split("\n");
  for (const rawLine of lines) {
    const line = rawLine.trim();
    const wanted = tokens(line);
    if (wanted.length < 3) continue;
    const match = longestCommonRun(wanted, heard.map(item => item.word));
    const coverage = match.length / wanted.length;
    if (match.length < 3 || coverage < 0.55 || match.rightStart < 0) continue;
    const timeMs = heard[match.rightStart].timeMs;
    const dedupe = normalize(line);
    if (used.has(dedupe)) continue;
    used.add(dedupe);
    const centiseconds = Math.floor(timeMs / 10);
    const minutes = Math.floor(centiseconds / 6000);
    const seconds = Math.floor((centiseconds % 6000) / 100);
    const fraction = centiseconds % 100;
    output.push({
      timeMs,
      lrc: "[" + String(minutes).padStart(2, "0") + ":"
        + String(seconds).padStart(2, "0") + "."
        + String(fraction).padStart(2, "0") + "]" + line
    });
  }
  output.sort((a, b) => a.timeMs - b.timeMs);
  return output.length ? output.map(item => item.lrc).join("\n") : "";
}

export async function handleMusicAiLyrics(request, env, { fetcher = fetch } = {}) {
  if (request.method !== "POST") return respond({ ok: false, error: "Gunakan POST." }, 405);
  if (!env?.AI || typeof env.AI.run !== "function") {
    return respond({ ok: false, error: "Layanan AI Lyrics belum diaktifkan pada Worker ini." }, 503);
  }

  const url = new URL(request.url);
  const title = String(url.searchParams.get("title") || "").trim().slice(0, 180);
  const artist = String(url.searchParams.get("artist") || "").trim().slice(0, 160);
  const album = String(url.searchParams.get("album") || "").trim().slice(0, 160);
  const durationMs = Math.max(0, Math.min(24 * 60 * 60 * 1000,
    Number(url.searchParams.get("durationMs") || 0) || 0));
  const positionMs = Math.max(0, Math.min(24 * 60 * 60 * 1000,
    Number(url.searchParams.get("positionMs") || 0) || 0));
  const source = String(url.searchParams.get("source") || "").trim().slice(0, 32);
  const fingerprintVerified = url.searchParams.get("fingerprintVerified") === "true";

  if (title.length < 2 || artist.length < 2) {
    return respond({ ok: false, error: "Judul dan artis lagu harus tersedia untuk pencocokan." }, 400);
  }
  if (isMultiTrackMix(title)) {
    return respond({
      ok: false,
      error: "Ini terdeteksi sebagai DJ set atau mashup multi-lagu. AI tidak akan memasangkan satu lembar lirik ke seluruh mix."
    }, 422);
  }

  const contentType = String(request.headers.get("content-type") || "")
    .split(";")[0].trim().toLowerCase();
  if (!["audio/wav", "audio/x-wav", "application/octet-stream"].includes(contentType)) {
    return respond({ ok: false, error: "Cuplikan audio harus berupa WAV PCM." }, 415);
  }

  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > MAX_AUDIO_BYTES) {
    return respond({ ok: false, error: "Cuplikan audio melebihi batas 600 KB." }, 413);
  }
  let bytes;
  try {
    const reader = request.body?.getReader();
    if (!reader) return respond({ ok: false, error: "Audio tidak ditemukan." }, 400);
    const chunks = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_AUDIO_BYTES) {
        await reader.cancel();
        return respond({ ok: false, error: "Cuplikan audio melebihi batas 600 KB." }, 413);
      }
      chunks.push(value);
    }
    bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
  } catch {
    return respond({ ok: false, error: "Cuplikan audio gagal dibaca." }, 400);
  }
  if (bytes.length > MAX_AUDIO_BYTES) {
    return respond({ ok: false, error: "Cuplikan audio melebihi batas 600 KB." }, 413);
  }
  const wav = inspectPcmWav(bytes);
  if (!wav) {
    return respond({ ok: false, error: "Header WAV tidak valid. Audio harus PCM mono 16 kHz 16-bit." }, 415);
  }
  if (wav.dataBytes < MIN_AUDIO_DATA_BYTES) {
    return respond({ ok: false, error: "Cuplikan audio harus berisi sedikitnya 6 detik WAV PCM." }, 400);
  }
  if (wav.dataBytes > MAX_AUDIO_DATA_BYTES) {
    return respond({ ok: false, error: "Cuplikan audio tidak boleh lebih dari 15 detik." }, 413);
  }

  const ip = String(request.headers.get("cf-connecting-ip") || "unknown").slice(0, 64);
  const now = Date.now();
  const last = lastRequestByIp.get(ip) || 0;
  if (now - last < RATE_LIMIT_MS) {
    const retryAfterSeconds = Math.max(1, Math.ceil((RATE_LIMIT_MS - (now - last)) / 1000));
    return respond({
      ok: false,
      error: "AI Lyrics sedang memproses. Tunggu " + retryAfterSeconds + " detik sebelum mencoba lagi.",
      retryAfterSeconds
    }, 429, {"retry-after": String(retryAfterSeconds)});
  }
  lastRequestByIp.set(ip, now);
  if (lastRequestByIp.size > 1000) {
    for (const [key, timestamp] of lastRequestByIp) {
      if (now - timestamp > 60_000) lastRequestByIp.delete(key);
    }
  }

  let recognition;
  try {
    recognition = await env.AI.run(MODEL, {
      audio: Array.from(bytes),
      task: "transcribe",
      condition_on_previous_text: false,
      beam_size: 3,
      no_speech_threshold: 0.6
    });
  } catch (error) {
    console.warn("[MUSIC_AI_LYRICS] transcription_failed",
      error instanceof Error ? error.name : "unknown");
    return respond({ ok: false, error: "AI belum dapat membaca vokal pada cuplikan ini. Coba lagi saat bagian penyanyi terdengar." }, 503);
  }

  const segments = parseSegments(recognition);
  const transcript = transcriptText(recognition, segments);
  if (tokens(transcript).length < 5) {
    return respond({
      ok: false,
      error: "Vokal belum cukup jelas untuk dikenali. Coba lagi saat penyanyi sedang bernyanyi, bukan pada bagian instrumental."
    }, 422);
  }

  let candidate;
  try {
    candidate = await findLyrics({ title, artist, album, durationMs, fingerprintVerified }, fetcher);
  } catch (error) {
    console.warn("[MUSIC_AI_LYRICS] catalogue_lookup_failed",
      error instanceof Error ? error.name : "unknown");
    return respond({ ok: false, error: "Katalog lirik sedang tidak tersedia. AI belum akan menampilkan lirik yang belum terverifikasi." }, 503);
  }
  if (!candidate) {
    return respond({
      ok: false,
      error: "AI mengenali vokal, tetapi lirik katalog yang cocok belum tersedia."
    }, 404);
  }

  const record = candidate.record;
  const plain = lyricsText(record);
  const verification = verifyTranscript(transcript, plain);
  if (!verification.verified) {
    return respond({
      ok: false,
      error: "Audio yang terdengar belum cocok kuat dengan lirik katalog. Lirik tidak ditampilkan agar tidak salah."
    }, 422);
  }

  const recordDurationMs = Math.round(Number(record.duration || 0) * 1000);
  const durationClose = durationMatches(durationMs, record.duration, false);
  const providerSynced = String(record.syncedLyrics || "").trim();
  let syncedLyrics = "";
  let syncMode = "ai-snippet";
  let note = "AI memverifikasi audio. Baris lirik akan diberi waktu saat bagian vokalnya terdengar.";

  if (!candidate.versionFallback && durationClose && providerSynced) {
    syncedLyrics = providerSynced;
    syncMode = "provider";
    note = "AI memverifikasi audio; lirik tersinkronisasi berasal dari katalog untuk rekaman yang sama.";
  } else {
    syncedLyrics = alignPlainLyrics(plain, segments, positionMs);
    if (syncedLyrics) {
      note = "AI menyelaraskan baris yang terdengar. Baris lain akan diselaraskan bertahap saat musik berjalan.";
    }
  }

  const sampleDurationMs = Math.round(wav.dataBytes / 32000 * 1000);
  return respond({
    ok: true,
    verified: true,
    title: String(record.trackName || title),
    artist: String(record.artistName || artist),
    durationMs: recordDurationMs || durationMs,
    provider: "LRCLIB",
    matchScore: verification.score,
    syncedLyrics,
    plainLyrics: syncMode === "ai-snippet" ? plain : "",
    syncMode,
    sampleStartMs: positionMs,
    sampleDurationMs,
    sampleEndMs: positionMs + sampleDurationMs,
    note,
    source
  });
}
