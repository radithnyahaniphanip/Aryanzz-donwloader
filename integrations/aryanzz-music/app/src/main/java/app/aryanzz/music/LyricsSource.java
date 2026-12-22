package app.aryanzz.music;

import android.net.Uri;
import android.util.Base64;
import android.util.Xml;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.StringReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.xmlpull.v1.XmlPullParser;

/**
 * Lyrics catalogue and AI-verification adapters for the track currently playing in Media3.
 *
 * Public providers return only metadata-matched plain or synchronized lyrics.
 * The optional AI path sends a short, in-memory WAV sample to the Auralys Worker,
 * which verifies the vocal transcript against a matching catalogue entry.
 * Manual LRC/TXT import and display transforms are handled by their own app classes.
 */
public final class LyricsSource {
    private static final String AI_ENDPOINT =
            BuildConfig.MUSIC_API_BASE_URL + "/api/music/lyrics-ai";
    private static final String LRCLIB_ENDPOINT = "https://lrclib.net/api/";
    private static final int CONNECT_TIMEOUT_MS = 10000;
    private static final int READ_TIMEOUT_MS = 45000;
    private static final int MAX_RESPONSE_CHARS = 1_000_000;
    private static final Pattern TIMESTAMP = Pattern.compile(
            "\\[(\\d{1,3}):(\\d{2})(?:[.:](\\d{1,3}))?\\]"
    );
    private static final Pattern WORD_TIMESTAMP = Pattern.compile(
            "<(\\d{1,3}):(\\d{2})(?:[.:](\\d{1,3}))?>"
    );
    private static final Pattern OFFSET = Pattern.compile(
            "\\[offset:([+-]?\\d+)\\]", Pattern.CASE_INSENSITIVE
    );
    private static final int MAX_EXTERNAL_LYRICS_BYTES = 1024 * 1024;
    private static final String[] LYRICS_PLUS_MIRRORS = {
            "https://lyricsplus.prjktla.my.id",
            "https://lyricsplus.binimum.org"
    };

    private LyricsSource() {}

    public static final class LyricsException extends IOException {
        public final int statusCode;
        public final long retryAfterMs;

        LyricsException(int statusCode, String message, long retryAfterMs) {
            super(message);
            this.statusCode = statusCode;
            this.retryAfterMs = Math.max(1000L, Math.min(60000L, retryAfterMs));
        }

        public boolean shouldRetry() {
            return statusCode == 429 || statusCode >= 500;
        }
    }

    private static long retryAfterMillis(String value) {
        try {
            return Math.max(1000L, Math.min(60000L, Long.parseLong(value.trim()) * 1000L));
        } catch (Exception ignored) {
            return 10000L;
        }
    }

    private static String fetchCatalogBodyWithRetry(String address, boolean stopOnRefusal) throws Exception {
        for (int attempt = 0; attempt < 3; attempt++) {
            try {
                return fetchCatalogBody(address, stopOnRefusal);
            } catch (LyricsException error) {
                if (!error.shouldRetry() || attempt == 2) throw error;
                long delayMs = Math.min(5000L, Math.max(1000L, error.retryAfterMs));
                try {
                    Thread.sleep(delayMs);
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                    throw interrupted;
                }
            }
        }
        return null;
    }

    /**
     * Fast, metadata-matched catalogue lookup used before the optional AI audio path.
     * It never guesses a remix match: title, artist and (when known) duration must agree.
     */
    public static LyricsResult findCatalogLyrics(MusicTrack track) throws Exception {
        return findCatalogLyrics(track, false);
    }

    static LyricsResult findCatalogLyrics(MusicTrack track, boolean stopOnRefusal) throws Exception {
        if (track == null || track.title.trim().isEmpty() || track.artist.trim().isEmpty()) {
            return null;
        }

        Uri.Builder exact = Uri.parse(LRCLIB_ENDPOINT + "get").buildUpon()
                .appendQueryParameter("track_name", track.title)
                .appendQueryParameter("artist_name", track.artist);
        if (!track.album.trim().isEmpty()) {
            exact.appendQueryParameter("album_name", track.album);
        }
        if (track.durationMs > 0L) {
            exact.appendQueryParameter("duration", String.valueOf(Math.round(track.durationMs / 1000.0)));
        }

        JSONObject record = null;
        String exactBody = fetchCatalogBodyWithRetry(exact.build().toString(), stopOnRefusal);
        if (exactBody != null) {
            try { record = new JSONObject(exactBody); } catch (Exception ignored) {}
        }
        if (!isCatalogMatch(track,record) || cleanLyricText(record.optString("syncedLyrics","")).isEmpty()) {
            Uri search = Uri.parse(LRCLIB_ENDPOINT + "search").buildUpon()
                    .appendQueryParameter("q", track.title + " " + track.artist).build();
            String searchBody;
            try { searchBody=fetchCatalogBodyWithRetry(search.toString(), stopOnRefusal); }
            catch(Exception unavailable) {
                if(unavailable instanceof InterruptedException)throw unavailable;
                if(!isCatalogMatch(track,record)||cleanLyricText(record.optString("plainLyrics","")).trim().isEmpty())throw unavailable;
                searchBody=null;
            }
            JSONArray candidates=null;
            if(searchBody!=null)try { candidates=new JSONArray(searchBody); }catch(Exception invalid){}
            record=bestCatalogCandidate(track,record,candidates);
        }

        if (!isCatalogMatch(track, record)) return null;
        String synced = cleanLyricText(record.optString("syncedLyrics", ""));
        String plain = cleanLyricText(record.optString("plainLyrics", ""));
        if (synced.trim().isEmpty() && plain.trim().isEmpty()) return null;
        long durationMs = Math.round(record.optDouble("duration", 0.0) * 1000.0);
        String mode = synced.trim().isEmpty() ? "plain" : "provider";
        return new LyricsResult(
                record.optString("trackName", track.title),
                record.optString("artistName", track.artist),
                synced,
                plain,
                durationMs > 0L ? durationMs : track.durationMs,
                "LRCLIB",
                "Lirik cocok berdasarkan metadata katalog; audio belum diverifikasi oleh AI. Sinkronisasi mengikuti timestamp LRCLIB jika tersedia.",
                false,
                0,
                mode,
                0L
        );
    }

    /** Title-only fallback: never sends an uploader email. Match exact title and ±2 s,
     * and decline ambiguous artists or conflicting lyric text. */
    static LyricsResult findUniqueTitleLyrics(MusicTrack track) throws Exception {
        if(track==null || track.durationMs<=0 || VeloraDisplayMetadata.explicitInstrumental(track.title)) return null;
        String title=VeloraDisplayMetadata.title(track.title);
        Uri search=Uri.parse(LRCLIB_ENDPOINT+"search").buildUpon().appendQueryParameter("track_name",title).build();
        String body=fetchCatalogBodyWithRetry(search.toString(),true);
        if(body==null)return null;
        JSONObject record=uniqueTitleCandidate(title,track.durationMs,new JSONArray(body));
        if(record==null)return null;
        String synced=record.optString("syncedLyrics",""),plain=record.optString("plainLyrics","");
        if("null".equals(synced))synced="";
        if("null".equals(plain))plain="";
        return new LyricsResult(record.optString("trackName",title),record.optString("artistName",""),
                synced,plain,Math.round(record.optDouble("duration",0)*1000),"LRCLIB",
                "Kecocokan berdasarkan judul dan durasi.",false,0,synced.isEmpty()?"plain":"provider",0L);
    }

    static JSONObject uniqueTitleCandidate(String title,long duration,JSONArray results) {
        if(duration<=0||results==null)return null;
        JSONObject selected=null;
        String credit="",plain="";
        for(int i=0;i<results.length();i++){
            JSONObject record=results.optJSONObject(i);
            if(record==null || !normalizeCatalogText(title).equals(normalizeCatalogText(record.optString("trackName","")))
                    || record.optDouble("duration",0)<=0
                    || Math.abs(duration-Math.round(record.optDouble("duration",0)*1000))>2000)continue;
            if(record.optBoolean("instrumental",false))return null;
            String artist=normalizeCatalogText(record.optString("artistName",""));
            String p=record.optString("plainLyrics",""),sy=record.optString("syncedLyrics","");
            if("null".equals(p))p="";if("null".equals(sy))sy="";
            if(artist.isEmpty()||(p.trim().isEmpty()&&sy.trim().isEmpty()))continue;
            if(selected==null){selected=record;credit=artist;plain=p;}
            else {
                if(!credit.equals(artist)||plain.isEmpty()||!plain.equals(p))return null;
                if(selected.optString("syncedLyrics","").isEmpty()&&!sy.isEmpty())selected=record;
            }
        }
        return selected;
    }

    private static String cleanLyricText(String value) {
        return value==null || "null".equalsIgnoreCase(value.trim()) ? "" : value;
    }

    static JSONObject bestCatalogCandidate(MusicTrack track, JSONObject exact, JSONArray candidates) {
        JSONObject best=null;long bestScore=Long.MIN_VALUE;
        int count=candidates==null?0:candidates.length();
        for(int i=-1;i<count;i++){
            JSONObject item=i<0?exact:candidates.optJSONObject(i);
            if(!isCatalogMatch(track,item))continue;
            boolean synced=!cleanLyricText(item.optString("syncedLyrics","")).trim().isEmpty();
            boolean plain=!cleanLyricText(item.optString("plainLyrics","")).trim().isEmpty();
            if(!synced&&!plain)continue;
            long duration=Math.round(item.optDouble("duration",0)*1000);
            long delta=track.durationMs>0&&duration>0?Math.abs(duration-track.durationMs):12001L;
            // Prefer near-exact recording duration, then actual timed lines over plain text.
            long quality=(delta<=2000?100000L:0L)+(synced?30000L:0L)-Math.min(delta,12001L);
            if(best==null||quality>bestScore){best=item;bestScore=quality;}
        }
        return best;
    }

    private static boolean isCatalogMatch(MusicTrack track, JSONObject record) {
        if (track == null || record == null || record.optBoolean("instrumental",false)) return false;
        String wantedTitle = normalizeCatalogText(track.title);
        String foundTitle = normalizeCatalogText(record.optString("trackName", ""));
        String wantedArtist = normalizeCatalogText(track.artist);
        String foundArtist = normalizeCatalogText(record.optString("artistName", ""));
        if (wantedTitle.isEmpty() || !wantedTitle.equals(foundTitle)
                || wantedArtist.isEmpty() || foundArtist.isEmpty()) return false;
        if (!wantedArtist.equals(foundArtist)) return false;
        if (track.durationMs > 0L && record.optDouble("duration", 0.0) > 0.0) {
            long candidateMs = Math.round(record.optDouble("duration", 0.0) * 1000.0);
            if (Math.abs(track.durationMs - candidateMs) > 12000L) return false;
        }
        return true;
    }

    private static String normalizeCatalogText(String value) {
        if (value == null) return "";
        return value.toLowerCase(Locale.ROOT)
                .replaceAll("\\s*\\((feat\\.?|ft\\.?)[^)]*\\)", "")
                .replaceAll("\\s*\\[(feat\\.?|ft\\.?)[^]]*\\]", "")
                .replaceAll("\\s*\\((official\\s+(music\\s+)?video|official\\s+audio|lyrics?|audio|visualizer|mv|remaster(?:ed)?|radio\\s+edit)\\)", "")
                .replaceAll("\\s*\\[(official\\s+(music\\s+)?video|official\\s+audio|lyrics?|audio|visualizer|mv|remaster(?:ed)?|radio\\s+edit)\\]", "")
                .replaceAll("\\s+(feat\\.?|ft\\.?)\\s+.*$", "")
                .replaceAll("[^\\p{L}\\p{N}]+", " ")
                .trim().replaceAll("\\s+", " ");
    }

    private static String fetchCatalogBody(String address, boolean stopOnRefusal) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(8000);
        connection.setReadTimeout(12000);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("Lrclib-Client", "Auralys/2.2");
        connection.setRequestProperty("User-Agent", "Auralys/2.2 (catalog lyrics)");
        try {
            int status = connection.getResponseCode();
            if (status == 404) return null;
            if (status == 429 || status >= 500) {
                throw new LyricsException(status,
                        status == 429
                                ? "Katalog LRCLIB sedang membatasi permintaan. Coba lagi sebentar."
                                : "Layanan katalog lirik sedang tidak tersedia.",
                        retryAfterMillis(connection.getHeaderField("Retry-After")));
            }
            if (status >= 400 && status < 500) {
                // A refusal is not a no-match and must not hit the alternate search in Velora.
                if (stopOnRefusal) throw new LyricsException(status,
                        "Katalog lirik tidak mengizinkan permintaan ini.", 1000L);
                // Legacy multi-provider lookup treats authorization errors as a miss at this source.
                return null;
            }
            if (status < 200 || status >= 300) {
                throw new IOException("Katalog LRCLIB sementara tidak dapat diakses.");
            }
            InputStream stream = connection.getInputStream();
            if (stream == null) throw new IOException("Katalog LRCLIB tidak memberikan respons.");
            StringBuilder body = new StringBuilder();
            try (InputStream input = stream;
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line);
                    if (body.length() > MAX_RESPONSE_CHARS) {
                        throw new IOException("Respons LRCLIB terlalu besar.");
                    }
                }
            }
            return body.toString();
        } finally {
            connection.disconnect();
        }
    }

    /**
     * Tries enabled public lyrics providers in the caller's saved priority order.
     * Each provider is isolated: an outage or malformed response does not block
     * the remaining providers. No provider is allowed to invent timestamps.
     */
    public static LyricsResult findWithProviders(MusicTrack track, List<String> providerOrder)
            throws Exception {
        if (track == null || track.title.trim().isEmpty() || track.artist.trim().isEmpty()) return null;
        if (providerOrder != null && providerOrder.isEmpty()) return null;
        List<String> order = providerOrder == null
                ? java.util.Arrays.asList("Zemer", "BetterLyrics", "LRCLIB", "LyricsPlus", "KuGou", "Paxsenix", "YouTubeMusic", "YouTubeSubtitle")
                : providerOrder;
        Exception lastFailure = null;
        LyricsResult bestResult = null;
        int bestQuality = 0;
        for (String provider : order) {
            if (Thread.currentThread().isInterrupted()) {
                throw new java.io.InterruptedIOException("Pencarian lirik dibatalkan.");
            }
            if (provider == null) continue;
            String normalized = provider.trim().replace(" ", "").toLowerCase(Locale.ROOT);
            try {
                LyricsResult result;
                if ("betterlyrics".equals(normalized)) {
                    result = findBetterLyrics(track);
                } else if ("lrclib".equals(normalized)) {
                    result = findCatalogLyrics(track);
                } else if ("kugou".equals(normalized)) {
                    result = findKuGouLyrics(track);
                } else if ("lyricsplus".equals(normalized)) {
                    result = findLyricsPlus(track);
                } else if ("paxsenix".equals(normalized)) {
                    result = findPaxsenixLyrics(track);
                } else if ("zemer".equals(normalized)) {
                    result = findZemerLyrics(track);
                } else if ("youtubemusic".equals(normalized) || "youtube".equals(normalized)) {
                    result = findYouTubeMusicLyrics(track);
                } else if ("youtubesubtitle".equals(normalized)) {
                    result = findYouTubeSubtitleLyrics(track);
                } else {
                    continue;
                }
                if (result != null && result.hasLyrics()) {
                    int quality = 1;
                    if (!result.syncedLyrics.trim().isEmpty()) quality = 2;
                    for (TimedLine line : result.timedLines) {
                        if (!line.words.isEmpty()) {
                            quality = 3;
                            break;
                        }
                    }
                    if (quality > bestQuality) {
                        bestQuality = quality;
                        bestResult = result;
                    }
                    if (quality >= 3) return result;
                }
            } catch (Exception error) {
                if (!(error instanceof LyricsException)
                        || ((LyricsException) error).shouldRetry()) {
                    lastFailure = error;
                }
                // Non-retryable provider authorization failures are treated as a miss.
            }
        }
        if (bestResult != null) return bestResult;
        if (lastFailure != null) throw lastFailure;
        return null;
    }

    private static LyricsResult findBetterLyrics(MusicTrack track) throws Exception {
        Uri.Builder address = Uri.parse("https://lyrics-api.boidu.dev/getLyrics").buildUpon()
                .appendQueryParameter("s", track.title)
                .appendQueryParameter("a", track.artist);
        if (track.durationMs > 0L) {
            address.appendQueryParameter("d", String.valueOf(Math.round(track.durationMs / 1000.0)));
        }
        if (!track.album.trim().isEmpty()) {
            address.appendQueryParameter("al", track.album);
        }
        String body = fetchExternalLyricsBody(address.build().toString());
        if (body == null) return null;
        JSONObject response = new JSONObject(body);
        String ttml = response.optString("ttml", "");
        if (ttml.trim().isEmpty()) return null;

        List<TimedLine> lines = parseTtmlLyrics(ttml);
        if (lines.isEmpty()) return null;
        if (track.durationMs > 0L) {
            for (TimedLine line : lines) {
                if (line.timeMs != Long.MAX_VALUE && line.timeMs > track.durationMs + 45000L) return null;
            }
        }
        StringBuilder plain = new StringBuilder();
        for (TimedLine line : lines) {
            if (plain.length() > 0) plain.append('\n');
            plain.append(line.text);
        }
        String synced = toLrc(lines);
        return new LyricsResult(track.title, track.artist, synced,
                synced.isEmpty() ? plain.toString() : "", track.durationMs,
                "Better Lyrics", "Sumber Better Lyrics. Sinkronisasi dan timestamp kata hanya ditampilkan jika disediakan oleh TTML.",
                false, 0, synced.isEmpty() ? "plain" : "provider", 0L, lines);
    }

    private static LyricsResult findKuGouLyrics(MusicTrack track) throws Exception {
        StringBuilder keyword = new StringBuilder(track.title).append(" - ").append(track.artist);
        if (!track.album.trim().isEmpty()) keyword.append(' ').append(track.album);
        Uri.Builder searchAddress = Uri.parse("https://lyrics.kugou.com/search").buildUpon()
                .appendQueryParameter("ver", "1")
                .appendQueryParameter("man", "yes")
                .appendQueryParameter("client", "pc")
                .appendQueryParameter("keyword", keyword.toString());
        if (track.durationMs > 0L) {
            searchAddress.appendQueryParameter("duration", String.valueOf(track.durationMs));
        }
        String searchBody = fetchExternalLyricsBody(searchAddress.build().toString());
        if (searchBody == null) return null;
        JSONArray candidates = new JSONObject(searchBody).optJSONArray("candidates");
        if (candidates == null || candidates.length() == 0) return null;

        long bestId = -1L;
        String bestAccessKey = "";
        long bestDifference = Long.MAX_VALUE;
        for (int i = 0; i < candidates.length(); i++) {
            JSONObject candidate = candidates.optJSONObject(i);
            if (candidate == null) continue;
            long id = candidate.optLong("id", -1L);
            String accessKey = candidate.optString("accesskey", "");
            long duration = candidate.optLong("duration", 0L);
            if (id <= 0L || accessKey.trim().isEmpty()) continue;
            long candidateMs = duration > 0L && duration < 10000L ? duration * 1000L : duration;
            long difference = track.durationMs > 0L && candidateMs > 0L
                    ? Math.abs(track.durationMs - candidateMs) : 0L;
            if (difference < bestDifference) {
                bestDifference = difference;
                bestId = id;
                bestAccessKey = accessKey;
            }
        }
        if (bestId <= 0L || (track.durationMs > 0L && bestDifference > 12000L)) return null;

        Uri downloadAddress = Uri.parse("https://lyrics.kugou.com/download").buildUpon()
                .appendQueryParameter("fmt", "lrc")
                .appendQueryParameter("charset", "utf8")
                .appendQueryParameter("client", "pc")
                .appendQueryParameter("ver", "1")
                .appendQueryParameter("id", String.valueOf(bestId))
                .appendQueryParameter("accesskey", bestAccessKey)
                .build();
        String downloadBody = fetchExternalLyricsBody(downloadAddress.toString());
        if (downloadBody == null) return null;
        String encoded = new JSONObject(downloadBody).optString("content", "");
        if (encoded.trim().isEmpty()) return null;
        byte[] decoded = Base64.decode(encoded, Base64.DEFAULT);
        String lrc = new String(decoded, StandardCharsets.UTF_8);
        List<TimedLine> lines = parseSyncedLyrics(lrc);
        if (lines.isEmpty()) return null;
        return new LyricsResult(track.title, track.artist, lrc, "", track.durationMs,
                "KuGou", "Lirik tersinkronisasi dari KuGou; pemilihan kandidat dibatasi oleh durasi rekaman.",
                false, 0, "provider", 0L, lines);
    }

    private static LyricsResult findLyricsPlus(MusicTrack track) throws Exception {
        Exception lastFailure = null;
        for (String host : LYRICS_PLUS_MIRRORS) {
            try {
                Uri.Builder address = Uri.parse(host + "/v2/lyrics/get").buildUpon()
                        .appendQueryParameter("title", track.title)
                        .appendQueryParameter("artist", track.artist);
                if (track.durationMs > 0L) {
                    address.appendQueryParameter("duration", String.valueOf(track.durationMs / 1000L));
                }
                if (!track.album.trim().isEmpty()) address.appendQueryParameter("album", track.album);
                String body = fetchExternalLyricsBody(address.build().toString());
                if (body == null) continue;
                JSONObject root = new JSONObject(body);
                JSONObject metadata = root.optJSONObject("metadata");
                if (metadata != null) {
                    String returnedTitle = metadata.optString("title", "");
                    String returnedArtist = metadata.optString("artist", "");
                    if ((!returnedTitle.isEmpty()
                            && !normalizeLyricsMetadata(returnedTitle).equals(normalizeLyricsMetadata(track.title)))
                            || (!returnedArtist.isEmpty()
                            && !normalizeLyricsMetadata(returnedArtist).equals(normalizeLyricsMetadata(track.artist)))) {
                        continue;
                    }
                }
                JSONArray lyrics = root.optJSONArray("lyrics");
                if (lyrics == null && root.optJSONObject("data") != null) {
                    lyrics = root.optJSONObject("data").optJSONArray("lyrics");
                }
                List<TimedLine> lines = new ArrayList<>();
                if (lyrics != null) {
                    for (int i = 0; i < lyrics.length(); i++) {
                        JSONObject item = lyrics.optJSONObject(i);
                        if (item == null) continue;
                        long start = item.optLong("time", -1L);
                        if (start < 0L) continue;
                        long duration = Math.max(0L, item.optLong("duration", 0L));
                        JSONArray syllabus = item.optJSONArray("syllabus");
                        List<TimedWord> words = new ArrayList<>();
                        if (syllabus != null) {
                            for (int j = 0; j < syllabus.length(); j++) {
                                JSONObject word = syllabus.optJSONObject(j);
                                if (word == null) continue;
                                String wordText = word.optString("text", "");
                                long wordStart = word.optLong("time", -1L);
                                long wordDuration = Math.max(0L, word.optLong("duration", 0L));
                                if (!wordText.trim().isEmpty() && wordStart >= 0L) {
                                    words.add(new TimedWord(wordStart,
                                            wordDuration > 0L ? wordStart + wordDuration : -1L,
                                            wordText));
                                }
                            }
                        }
                        String text = item.optString("text", "");
                        if (text.trim().isEmpty() && !words.isEmpty()) {
                            StringBuilder joined = new StringBuilder();
                            for (TimedWord word : words) joined.append(word.text);
                            text = joined.toString().trim();
                        }
                        if (!text.trim().isEmpty()) {
                            lines.add(new TimedLine(start,
                                    duration > 0L ? start + duration : -1L,
                                    text, words));
                        }
                    }
                }
                if (!lines.isEmpty()) {
                    Collections.sort(lines, Comparator.comparingLong(line -> line.timeMs));
                    String synced = toLrc(lines);
                    return new LyricsResult(track.title, track.artist, synced, "",
                            track.durationMs, "LyricsPlus",
                            "Lirik dari LyricsPlus; timestamp kata dipakai hanya jika disediakan oleh provider.",
                            false, 0, "provider", 0L, lines);
                }
                String plain = root.optString("plain", "");
                if (plain.trim().isEmpty()) plain = root.optString("text", "");
                if (!plain.trim().isEmpty()) {
                    return new LyricsResult(track.title, track.artist, "", plain,
                            track.durationMs, "LyricsPlus",
                            "LyricsPlus menyediakan teks tanpa timestamp untuk rekaman ini.",
                            false, 0, "plain", 0L);
                }
            } catch (Exception error) {
                lastFailure = error;
            }
        }
        if (lastFailure != null) throw lastFailure;
        return null;
    }

    // Based on Lirava LyricsRepository.kt (MIT, copyright (c) 2026 vanxx).
    private static final String[] LIRAVA_LYRICS_MIRRORS = {
        "https://lyricsplus.prjktla.my.id", "https://lyricsplus.atomix.one",
        "https://lyricsplus.binimum.org", "https://lyricsplus.prjktla.workers.dev"
    };

    private static LyricsResult fetchLiravaMirror(MusicTrack track, String host) throws Exception {
                Uri.Builder address = Uri.parse(host + "/v2/lyrics/get").buildUpon()
                        .appendQueryParameter("title", track.title)
                        .appendQueryParameter("artist", track.artist);
                if (track.durationMs > 0L) {
                    address.appendQueryParameter("duration", String.valueOf(track.durationMs / 1000L));
                }
                if (!track.album.trim().isEmpty()) address.appendQueryParameter("album", track.album);
                String body = fetchLiravaLyricsBody(address.build().toString());
                return parseLiravaMirror(track, body);
    }

    static LyricsResult parseLiravaMirror(MusicTrack track, String body) throws Exception {
                if (track == null || body == null || body.length() > MAX_EXTERNAL_LYRICS_BYTES) return null;
                JSONObject root = new JSONObject(body);
                JSONObject metadata = root.optJSONObject("metadata");
                if (metadata == null && root.optJSONObject("data") != null) metadata = root.optJSONObject("data").optJSONObject("metadata");
                if (metadata != null) {
                    String returnedTitle = metadata.optString("title", "");
                    String returnedArtist = metadata.optString("artist", "");
                    double durationSeconds = metadata.optDouble("duration", 0);
                    if (track.durationMs > 0 && durationSeconds > 0 && durationSeconds < 86400
                            && Math.abs(track.durationMs - durationSeconds * 1000) > 12000) return null;
                    if ((!returnedTitle.isEmpty()
                            && !normalizeLyricsMetadata(returnedTitle).equals(normalizeLyricsMetadata(track.title)))
                            || (!returnedArtist.isEmpty()
                            && !normalizeLyricsMetadata(returnedArtist).equals(normalizeLyricsMetadata(track.artist)))) {
                        return null;
                    }
                }
                JSONArray lyrics = root.optJSONArray("lyrics");
                if (lyrics == null && root.optJSONObject("data") != null) {
                    lyrics = root.optJSONObject("data").optJSONArray("lyrics");
                }
                List<TimedLine> lines = new ArrayList<>();
                if (lyrics != null) {
                    for (int i = 0; i < lyrics.length(); i++) {
                        JSONObject item = lyrics.optJSONObject(i);
                        if (item == null) continue;
                        long start = item.optLong("time", -1L);
                        long maxTime = track.durationMs > 0L ? Math.min(86400000L, track.durationMs) + 12000L : 86400000L;
                        if (start < 0L || start > maxTime) continue;
                        long duration = Math.min(maxTime-start, Math.max(0L, item.optLong("duration", 0L)));
                        JSONArray syllabus = item.optJSONArray("syllabus");
                        List<TimedWord> words = new ArrayList<>();
                        if (syllabus != null) {
                            for (int j = 0; j < syllabus.length(); j++) {
                                JSONObject word = syllabus.optJSONObject(j);
                                if (word == null) continue;
                                String wordText = word.optString("text", "");
                                long wordStart = word.optLong("time", -1L);
                                long wordDuration = Math.min(maxTime, Math.max(0L, word.optLong("duration", 0L)));
                                if (!wordText.trim().isEmpty() && wordStart >= 0L && wordStart <= maxTime && wordDuration <= maxTime-wordStart) {
                                    words.add(new TimedWord(wordStart,
                                            wordDuration > 0L ? wordStart + wordDuration : -1L,
                                            wordText));
                                }
                            }
                        }
                        String text = item.optString("text", "");
                        if (text.trim().isEmpty() && !words.isEmpty()) {
                            StringBuilder joined = new StringBuilder();
                            for (TimedWord word : words) joined.append(word.text);
                            text = joined.toString().trim();
                        }
                        if (!text.trim().isEmpty()) {
                            lines.add(new TimedLine(start,
                                    duration > 0L ? start + duration : -1L,
                                    text, words));
                        }
                    }
                }
                if (!lines.isEmpty()) {
                    Collections.sort(lines, Comparator.comparingLong(line -> line.timeMs));
                    String synced = toLrc(lines);
                    return new LyricsResult(track.title, track.artist, synced, "",
                            track.durationMs, "LyricsPlus",
                            "Lirik dari LyricsPlus; timestamp kata dipakai hanya jika disediakan oleh provider.",
                            false, 0, "provider", 0L, lines);
                }
                String plain = root.optString("plain", "");
                if (plain.trim().isEmpty()) plain = root.optString("text", "");
                if (!plain.trim().isEmpty()) {
                    return new LyricsResult(track.title, track.artist, "", plain,
                            track.durationMs, "LyricsPlus",
                            "LyricsPlus menyediakan teks tanpa timestamp untuk rekaman ini.",
                            false, 0, "plain", 0L);
                }

        return null;
    }

    private static String fetchLiravaLyricsBody(String address) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(address).openConnection();
        c.setConnectTimeout(4000);
        c.setReadTimeout(5000);
        c.setInstanceFollowRedirects(false);
        c.setRequestProperty("Accept", "application/json");
        c.setRequestProperty("User-Agent", "Velora/2.0 (lyrics lookup)");
        try {
            if (c.getResponseCode() != 200) return null;
            StringBuilder b = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = r.readLine()) != null) {
                    if (Thread.currentThread().isInterrupted()) throw new java.io.InterruptedIOException();
                    b.append(line);
                    if (b.length() > MAX_EXTERNAL_LYRICS_BYTES) throw new IOException("Lyrics response too large");
                }
            }
            return b.toString();
        } finally { c.disconnect(); }
    }

    private static LyricsResult raceLiravaLyrics(MusicTrack track) throws Exception {
        java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(4);
        java.util.concurrent.CompletionService<LyricsResult> completion = new java.util.concurrent.ExecutorCompletionService<>(pool);
        List<java.util.concurrent.Future<LyricsResult>> jobs = new ArrayList<>();
        LyricsResult plain = null;
        try {
            for (String host : LIRAVA_LYRICS_MIRRORS) jobs.add(completion.submit(() -> fetchLiravaMirror(track, host)));
            long deadline = System.nanoTime() + java.util.concurrent.TimeUnit.SECONDS.toNanos(8);
            for (int i = 0; i < jobs.size(); i++) {
                long remain = deadline - System.nanoTime();
                if (remain <= 0) break;
                java.util.concurrent.Future<LyricsResult> job = completion.poll(remain, java.util.concurrent.TimeUnit.NANOSECONDS);
                if (job == null) break;
                try {
                    LyricsResult r = job.get();
                    if (r != null && r.hasLyrics()) {
                        if (liravaLyricsRank(r) == 3) return r;
                        if (plain == null || liravaLyricsRank(r) > liravaLyricsRank(plain)) plain = r;
                    }
                } catch (java.util.concurrent.ExecutionException ignored) {}
            }
            return plain;
        } finally {
            for (java.util.concurrent.Future<?> job : jobs) job.cancel(true);
            pool.shutdownNow();
        }
    }

    /** Independent provider jobs: one slow or unavailable source cannot block the others. */
    public static LyricsResult findLiravaLyrics(MusicTrack track, List<String> providers) throws Exception {
        if (track == null || providers == null || providers.isEmpty()) return null;
        List<java.util.concurrent.Callable<LyricsResult>> tasks = new ArrayList<>();
        for (String provider : new java.util.LinkedHashSet<>(providers)) {
            if ("LyricsPlus".equals(provider)) tasks.add(() -> raceLiravaLyrics(track));
            else if ("BetterLyrics".equals(provider)) tasks.add(() -> findBetterLyrics(track));
            else if ("LRCLIB".equals(provider)) tasks.add(() -> findCatalogLyrics(track, true));
            else if ("KuGou".equals(provider)) tasks.add(() -> findKuGouLyrics(track));
            else if ("Paxsenix".equals(provider)) tasks.add(() -> findPaxsenixLyrics(track));
            else if ("Zemer".equals(provider)) tasks.add(() -> findZemerLyrics(track));
            else if ("YouTubeMusic".equals(provider)) tasks.add(() -> findYouTubeMusicLyrics(track));
            else if ("YouTubeSubtitle".equals(provider)) tasks.add(() -> findYouTubeSubtitleLyrics(track));
        }
        if (tasks.isEmpty()) return null;
        java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(tasks.size());
        java.util.concurrent.CompletionService<LyricsResult> completion = new java.util.concurrent.ExecutorCompletionService<>(pool);
        List<java.util.concurrent.Future<LyricsResult>> jobs = new ArrayList<>();
        LyricsResult best = null;
        Exception failure = null;
        try {
            for (java.util.concurrent.Callable<LyricsResult> task : tasks) jobs.add(completion.submit(task));
            long deadline = System.nanoTime() + java.util.concurrent.TimeUnit.SECONDS.toNanos(17);
            for (int i = 0; i < jobs.size(); i++) {
                long remain = deadline - System.nanoTime();
                if (remain <= 0) { failure = new java.net.SocketTimeoutException("Lyrics lookup deadline"); break; }
                java.util.concurrent.Future<LyricsResult> job = completion.poll(remain, java.util.concurrent.TimeUnit.NANOSECONDS);
                if (job == null) { failure = new java.net.SocketTimeoutException("Lyrics lookup deadline"); break; }
                try {
                    LyricsResult result = job.get();
                    if (result != null && result.hasLyrics()
                            && (best == null || liravaLyricsRank(result) > liravaLyricsRank(best))) best = result;
                    if (best != null && liravaLyricsRank(best) == 3) return best;
                } catch (java.util.concurrent.ExecutionException error) {
                    Throwable cause = error.getCause();
                    if (cause instanceof Exception) {
                        Exception next = (Exception) cause;
                        // Prefer a retryable failure if any provider had a temporary outage.
                        if (failure == null || failure instanceof LyricsException
                                && !((LyricsException) failure).shouldRetry()) failure = next;
                    }
                }
            }
            if (best != null) return best;
            if (failure != null) throw failure;
            return null;
        } finally {
            for (java.util.concurrent.Future<?> job : jobs) job.cancel(true);
            pool.shutdownNow();
        }
    }

    static int liravaLyricsRank(LyricsResult result) {
        if (result == null || !result.hasLyrics()) return 0;
        for (TimedLine line : result.timedLines) if (!line.words.isEmpty()) return 3;
        return result.syncedLyrics.trim().isEmpty() ? 1 : 2;
    }

    private static LyricsResult findPaxsenixLyrics(MusicTrack track) throws Exception {
        String query = (track.title + " " + track.artist).trim();
        List<MusicTrack> candidates = AppleMusicSource.search(query, 20);
        MusicTrack best = null;
        for (MusicTrack candidate : candidates) {
            if (candidate == null || candidate.id.trim().isEmpty()) continue;
            if (!normalizeLyricsMetadata(candidate.title).equals(normalizeLyricsMetadata(track.title))) continue;
            if (!normalizeLyricsMetadata(candidate.artist).equals(normalizeLyricsMetadata(track.artist))) continue;
            if (track.durationMs > 0L && candidate.durationMs > 0L
                    && Math.abs(track.durationMs - candidate.durationMs) > 12000L) continue;
            best = candidate;
            break;
        }
        if (best == null) return null;

        Uri address = Uri.parse("https://lyrics.paxsenix.org/apple-music/lyrics").buildUpon()
                .appendQueryParameter("id", best.id)
                .build();
        String body = fetchExternalLyricsBody(address.toString());
        if (body == null) return null;
        JSONObject response = new JSONObject(body);
        String ttml = response.optString("ttmlContent", "");
        if (!ttml.trim().isEmpty()) {
            List<TimedLine> lines = parseTtmlLyrics(ttml);
            if (!lines.isEmpty()) {
                String synced = toLrc(lines);
                String plain = "";
                if (synced.isEmpty()) {
                    StringBuilder joined = new StringBuilder();
                    for (TimedLine line : lines) {
                        if (joined.length() > 0) joined.append('\n');
                        joined.append(line.text);
                    }
                    plain = joined.toString();
                }
                return new LyricsResult(track.title, track.artist, synced, plain,
                        track.durationMs, "Paxsenix",
                        "Lirik Apple Music dari Paxsenix; metadata katalog dicocokkan sebelum mengambil lirik.",
                        false, 0, synced.isEmpty() ? "plain" : "provider", 0L, lines);
            }
        }

        String enhanced = response.optString("elrcMultiPerson", "");
        if (enhanced.trim().isEmpty()) enhanced = response.optString("elrc", "");
        if (!enhanced.trim().isEmpty()) {
            enhanced = enhanced.replaceAll("(?m)(\\[\\d{1,3}:\\d{2}(?:[.:]\\d{1,3})?\\])v\\d+:\\s*", "$1");
            List<TimedLine> lines = parseSyncedLyrics(enhanced);
            if (!lines.isEmpty()) {
                return new LyricsResult(track.title, track.artist, enhanced, "",
                        track.durationMs, "Paxsenix",
                        "Lirik tersinkronisasi dari Paxsenix.",
                        false, 0, "provider", 0L, lines);
            }
        }

        JSONArray content = response.optJSONArray("content");
        List<TimedLine> contentLines = parsePaxsenixContent(content);
        if (!contentLines.isEmpty()) {
            String synced = toLrc(contentLines);
            return new LyricsResult(track.title, track.artist, synced, "",
                    track.durationMs, "Paxsenix",
                    "Lirik Paxsenix dengan timestamp baris dan kata jika tersedia.",
                    false, 0, "provider", 0L, contentLines);
        }

        String plain = response.optString("plain", "");
        if (!plain.trim().isEmpty()) {
            return new LyricsResult(track.title, track.artist, "", plain,
                    track.durationMs, "Paxsenix",
                    "Lirik Paxsenix berupa teks tanpa timestamp.",
                    false, 0, "plain", 0L);
        }
        return null;
    }

    private static String findMatchingYouTubeVideoId(MusicTrack track) throws Exception {
        if ("youtube_music".equals(track.source)
                && track.id != null && track.id.matches("[A-Za-z0-9_-]{11}")) return track.id;
        List<MusicTrack> candidates = YouTubeMusicSource.searchSongs(
                (track.title + " " + track.artist).trim(), 16);
        for (MusicTrack candidate : candidates) {
            if (candidate == null || candidate.id == null
                    || !candidate.id.matches("[A-Za-z0-9_-]{11}")) continue;
            if (!normalizeLyricsMetadata(candidate.title).equals(normalizeLyricsMetadata(track.title))
                    || !normalizeLyricsMetadata(candidate.artist).equals(normalizeLyricsMetadata(track.artist))) continue;
            if (track.durationMs > 0L && candidate.durationMs > 0L
                    && Math.abs(track.durationMs - candidate.durationMs) > 12000L) continue;
            return candidate.id;
        }
        return "";
    }

    private static LyricsResult findZemerLyrics(MusicTrack track) throws Exception {
        // Zemer is videoId-keyed. For other catalogues, resolve only an exact title/artist
        // match and reject a different cut when duration is known.
        String videoId = findMatchingYouTubeVideoId(track);
        if (videoId.isEmpty()) return null;

        Uri resolveUrl = Uri.parse("https://search.zemer.io/lyrics/resolve").buildUpon()
                .appendQueryParameter("videoId", videoId).build();
        String body = fetchZemerResolveBody(resolveUrl.toString());
        if (body == null) return null;
        JSONObject resolved = new JSONObject(body);
        JSONArray sources = resolved.optJSONArray("sources");
        if (sources == null || sources.length() == 0) return null;
        JSONObject lineTimes = resolved.optJSONObject("lineTimes");

        List<JSONObject> ordered = new ArrayList<>();
        for (int i = 0; i < sources.length(); i++) {
            JSONObject source = sources.optJSONObject(i);
            if (source != null) ordered.add(source);
        }
        Collections.sort(ordered, Comparator
                .comparingInt((JSONObject source) -> zemerIsSynced(source, lineTimes) ? 0 : 1)
                .thenComparingInt(source -> zemerIsInline(source) ? 0 : 1)
                .thenComparingInt(LyricsSource::zemerSourceRank));

        for (JSONObject source : ordered) {
            String type = source.optString("type", "").trim().toLowerCase(Locale.ROOT);
            try {
                String inline = source.optString("richSync", "");
                if (inline.trim().isEmpty()) inline = source.optString("syncedLrc", "");
                if (inline.trim().isEmpty()) inline = source.optString("plain", "");
                if (!inline.trim().isEmpty()) {
                    LyricsResult result = zemerResult(track, inline, type, lineTimes);
                    if (result != null) return result;
                }

                if ("lrclib".equals(type)) {
                    long id = source.optLong("trackId", -1L);
                    if (id > 0L) {
                        String lrclib = fetchExternalLyricsBody("https://lrclib.net/api/get/" + id);
                        LyricsResult result = zemerLrclibResult(track, lrclib, lineTimes);
                        if (result != null) return result;
                    }
                } else if ("kugou".equals(type)) {
                    String hash = source.optString("hash", "");
                    long krcId = source.optLong("krcId", -1L);
                    if (!hash.trim().isEmpty() && krcId > 0L) {
                        LyricsResult result = zemerKugouResult(track, hash, krcId);
                        if (result != null) return result;
                    }
                } else if ("simpmusic".equals(type)) {
                    String catalogVideoId = source.optString("videoId", videoId);
                    String entryId = source.optString("entryId", "");
                    if (!entryId.trim().isEmpty()) {
                        LyricsResult result = zemerSimpMusicResult(track, catalogVideoId,
                                entryId, source.optBoolean("synced", false), lineTimes);
                        if (result != null) return result;
                    }
                } else if ("zingmusic".equals(type)) {
                    long trackId = source.optLong("trackId", -1L);
                    if (trackId > 0L) {
                        String zing = fetchZemerZingLyrics(trackId);
                        LyricsResult result = zemerResult(track, zing, type, lineTimes);
                        if (result != null) return result;
                    }
                } else if ("jyrics".equals(type) || "shironet".equals(type)
                        || "tab4u".equals(type) || "zemirotdb".equals(type)) {
                    String pageUrl = source.optString("url", "");
                    if (!pageUrl.trim().isEmpty()) {
                        String page = fetchExternalLyricsBody(pageUrl);
                        String plain;
                        if ("jyrics".equals(type)) plain = ZemerLyricsPageParser.parseJyrics(page);
                        else if ("shironet".equals(type)) plain = ZemerLyricsPageParser.parseShironet(page);
                        else if ("tab4u".equals(type)) plain = ZemerLyricsPageParser.parseTab4u(page);
                        else plain = ZemerLyricsPageParser.parseZemirotDb(page);
                        LyricsResult result = zemerResult(track, plain, type, lineTimes);
                        if (result != null) return result;
                    }
                } else if ("lyricstranslate".equals(type)) {
                    String pageUrl = source.optString("url", "");
                    if (!pageUrl.trim().isEmpty()) {
                        String page = fetchExternalLyricsBody(pageUrl);
                        String plain = ZemerLyricsPageParser.parseLyricsTranslate(page);
                        LyricsResult result = zemerResult(track, plain, type, lineTimes);
                        if (result != null) return result;
                    }
                } else if ("youtube".equals(type)) {
                    String browseId = source.optString("browseId", "");
                    if (browseId.startsWith("MPLYt")) {
                        JSONObject browse = YouTubeMusicSource.getLyricsBrowseResponse(browseId);
                        LyricsResult result = zemerYouTubeResult(track, browse, lineTimes);
                        if (result != null) return result;
                    }
                } else if ("apple".equals(type)) {
                    String catalogId = source.optString("catalogId", "");
                    if (!catalogId.trim().isEmpty()) {
                        Uri appleUrl = Uri.parse("https://lyrics.paxsenix.org/apple-music/lyrics")
                                .buildUpon().appendQueryParameter("id", catalogId).build();
                        String apple = fetchExternalLyricsBody(appleUrl.toString());
                        LyricsResult result = zemerAppleResult(track, apple);
                        if (result != null) return result;
                    }
                } else if ("jkaraoke".equals(type)) {
                    String feedUrl = source.optString("feedUrl", "");
                    long songId = source.optLong("songId", -1L);
                    if (!feedUrl.isEmpty() && songId > 0L) {
                        String feed = fetchExternalLyricsBody(feedUrl);
                        LyricsResult result = zemerJkaraokeResult(track, feed, songId,
                                source.optDouble("offsetSec", 0.0));
                        if (result != null) return result;
                    }
                }
            } catch (Exception ignored) {
                // Zemer returns independent public source pointers; one unavailable pointer
                // must not prevent the next server-vouched source from being tried.
            }
        }
        return null;
    }

    private static String fetchZemerResolveBody(String address) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(8000);
        connection.setReadTimeout(15000);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("X-Zemer-Lyrics-Client", "2");
        connection.setRequestProperty("User-Agent", "Auralys/2.2 (Zemer lyrics)");
        try {
            int status = connection.getResponseCode();
            if (status == 404 || status == 204) return null;
            if (status == 429 || status >= 500) {
                throw new LyricsException(status,
                        "Zemer sedang tidak tersedia untuk pencarian lirik.",
                        retryAfterMillis(connection.getHeaderField("Retry-After")));
            }
            if (status < 200 || status >= 300) return null;
            InputStream stream = connection.getInputStream();
            if (stream == null) return null;
            StringBuilder body = new StringBuilder();
            try (InputStream input = stream;
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line);
                    if (body.length() > MAX_EXTERNAL_LYRICS_BYTES) {
                        throw new IOException("Respons Zemer terlalu besar.");
                    }
                }
            }
            return body.toString();
        } finally {
            connection.disconnect();
        }
    }

    private static boolean zemerIsSynced(JSONObject source, JSONObject lineTimes) {
        return source.optBoolean("synced", false)
                || !source.optString("richSync", "").trim().isEmpty()
                || !source.optString("syncedLrc", "").trim().isEmpty()
                || (lineTimes != null && source.optString("type", "")
                .equalsIgnoreCase(lineTimes.optString("type", "")));
    }

    private static boolean zemerIsInline(JSONObject source) {
        return !source.optString("richSync", "").trim().isEmpty()
                || !source.optString("syncedLrc", "").trim().isEmpty()
                || !source.optString("plain", "").trim().isEmpty();
    }

    private static int zemerSourceRank(JSONObject source) {
        switch (source.optString("type", "").toLowerCase(Locale.ROOT)) {
            case "zemer": return 0;
            case "jkaraoke": case "apple": return 1;
            case "lrclib": case "kugou": case "simpmusic": case "youtube": return 2;
            case "jyrics": case "shironet": case "zingmusic": case "tab4u":
            case "zemirotdb": case "lyricstranslate": return 3;
            case "booklet": case "manual": case "canonical": case "community": return 4;
            default: return 9;
        }
    }

    private static LyricsResult zemerResult(MusicTrack track, String body, String type,
                                              JSONObject lineTimes) throws Exception {
        if (body == null || body.trim().isEmpty()) return null;
        List<TimedLine> lines = parseSyncedLyrics(body);
        String syncedBody = body;
        if (lines.isEmpty() && lineTimes != null
                && type.equalsIgnoreCase(lineTimes.optString("type", ""))) {
            String measured = applyZemerLineTimes(body, lineTimes);
            if (measured != null) {
                lines = parseSyncedLyrics(measured);
                if (!lines.isEmpty()) syncedBody = measured;
            }
        }
        String label = "zemer".equalsIgnoreCase(type) ? "Zemer" : "Zemer · " + type;
        if (!lines.isEmpty()) {
            return new LyricsResult(track.title, track.artist, syncedBody, "", track.durationMs,
                    label, "Lirik disediakan melalui resolver Zemer untuk video YouTube yang cocok.",
                    false, 0, "provider", 0L, lines);
        }
        if (countNonEmptyLines(body) >= 4) {
            return new LyricsResult(track.title, track.artist, "", body, track.durationMs,
                    label, "Teks lirik disediakan melalui resolver Zemer; tidak tersedia timestamp.",
                    false, 0, "plain", 0L);
        }
        return null;
    }

    /** Port of Zemer's text-free SHA-1 line-key alignment; only server-measured line times are applied. */
    private static String applyZemerLineTimes(String plain, JSONObject lineTimes) throws Exception {
        JSONArray keys = lineTimes.optJSONArray("keys");
        JSONArray times = lineTimes.optJSONArray("times");
        if (keys == null || times == null) return null;
        int timed = Math.min(keys.length(), times.length());
        if (timed < 4) return null;
        List<String> lines = new ArrayList<>();
        for (String raw : String.valueOf(plain).replace("\r", "").split("\n")) {
            String line = raw.trim();
            if (!line.isEmpty()) lines.add(line);
        }
        if (lines.isEmpty()) return null;

        Double[] assigned = new Double[lines.size()];
        int next = 0;
        int matched = 0;
        for (int i = 0; i < lines.size(); i++) {
            String key = zemerLineKey(lines.get(i));
            for (int j = next; j < timed; j++) {
                if (!key.equals(keys.optString(j, ""))) continue;
                double seconds = times.optDouble(j, Double.NaN);
                if (!Double.isFinite(seconds) || seconds < 0.0) break;
                assigned[i] = seconds;
                matched++;
                next = j + 1;
                break;
            }
        }
        if (matched < Math.ceil(0.85 * lines.size())) return null;
        Double first = null;
        for (Double value : assigned) if (value != null) { first = value; break; }
        if (first == null) return null;

        double current = first;
        StringBuilder lrc = new StringBuilder();
        for (int i = 0; i < lines.size(); i++) {
            if (assigned[i] != null) current = assigned[i];
            long centiseconds = Math.max(0L, Math.round(current * 100.0));
            long minutes = centiseconds / 6000L;
            long seconds = (centiseconds / 100L) % 60L;
            long fraction = centiseconds % 100L;
            lrc.append(String.format(Locale.ROOT, "[%02d:%02d.%02d] %s%n",
                    minutes, seconds, fraction, lines.get(i)));
        }
        return lrc.toString().trim();
    }

    private static String zemerLineKey(String line) throws Exception {
        String normalized = Normalizer.normalize(line, Normalizer.Form.NFC)
                .replaceAll("[\\u0591-\\u05C7]", "").toLowerCase(Locale.ROOT);
        StringBuilder kept = new StringBuilder(normalized.length());
        for (int offset = 0; offset < normalized.length();) {
            int codePoint = normalized.codePointAt(offset);
            int type = Character.getType(codePoint);
            if (type == Character.UPPERCASE_LETTER || type == Character.LOWERCASE_LETTER
                    || type == Character.TITLECASE_LETTER || type == Character.MODIFIER_LETTER
                    || type == Character.OTHER_LETTER || type == Character.DECIMAL_DIGIT_NUMBER
                    || type == Character.LETTER_NUMBER || type == Character.OTHER_NUMBER) {
                kept.appendCodePoint(codePoint);
            }
            offset += Character.charCount(codePoint);
        }
        byte[] digest = MessageDigest.getInstance("SHA-1")
                .digest(kept.toString().getBytes(StandardCharsets.UTF_8));
        StringBuilder hex = new StringBuilder(40);
        for (byte value : digest) hex.append(String.format(Locale.ROOT, "%02x", value & 0xff));
        return hex.substring(0, 8);
    }

    private static LyricsResult zemerSimpMusicResult(MusicTrack track, String videoId,
                                                       String entryId, boolean synced,
                                                       JSONObject lineTimes) throws Exception {
        if (videoId == null || !videoId.matches("[A-Za-z0-9_-]{11}")) return null;
        Uri address = Uri.parse("https://api-lyrics.simpmusic.org/v1/")
                .buildUpon().appendPath(videoId).build();
        String body = fetchExternalLyricsBody(address.toString());
        if (body == null) return null;
        JSONArray data = new JSONObject(body).optJSONArray("data");
        if (data == null) return null;
        JSONObject entry = null;
        for (int i = 0; i < data.length(); i++) {
            JSONObject candidate = data.optJSONObject(i);
            if (candidate != null && entryId.equals(candidate.optString("id", ""))) {
                entry = candidate;
                break;
            }
        }
        if (entry == null) return null;
        if (synced) {
            String rich = entry.optString("richSyncLyrics", "");
            String lrc = rich.trim().isEmpty() ? entry.optString("syncedLyrics", "") : rich;
            List<TimedLine> lines = parseSyncedLyrics(lrc);
            if (lines.isEmpty()) return null;
            return new LyricsResult(track.title, track.artist, lrc, "", track.durationMs,
                    "Zemer · simpmusic", "Lirik sinkronisasi berasal dari entri audio-terverifikasi Zemer.",
                    false, 0, "provider", 0L, lines);
        }
        String plain = entry.optString("plainLyric", "");
        if (countNonEmptyLines(plain) < 4) return null;
        return zemerResult(track, plain, "simpmusic", lineTimes);
    }

    private static LyricsResult zemerKugouResult(MusicTrack track, String hash, long krcId)
            throws Exception {
        Uri search = Uri.parse("https://krcs.kugou.com/search").buildUpon()
                .appendQueryParameter("ver", "1").appendQueryParameter("man", "yes")
                .appendQueryParameter("client", "mobi").appendQueryParameter("keyword", "")
                .appendQueryParameter("hash", hash).build();
        String searchBody = fetchExternalLyricsBody(search.toString());
        if (searchBody == null) return null;
        JSONArray candidates = new JSONObject(searchBody).optJSONArray("candidates");
        if (candidates == null) return null;
        String accessKey = "";
        for (int i = 0; i < candidates.length(); i++) {
            JSONObject candidate = candidates.optJSONObject(i);
            if (candidate != null && candidate.optLong("id", -1L) == krcId) {
                accessKey = candidate.optString("accesskey", "");
                break;
            }
        }
        if (accessKey.trim().isEmpty()) return null;
        Uri download = Uri.parse("https://lyrics.kugou.com/download").buildUpon()
                .appendQueryParameter("ver", "1").appendQueryParameter("client", "pc")
                .appendQueryParameter("id", String.valueOf(krcId))
                .appendQueryParameter("accesskey", accessKey)
                .appendQueryParameter("fmt", "lrc").appendQueryParameter("charset", "utf8").build();
        String downloadBody = fetchExternalLyricsBody(download.toString());
        if (downloadBody == null) return null;
        String encoded = new JSONObject(downloadBody).optString("content", "");
        if (encoded.trim().isEmpty()) return null;
        String lrc = new String(Base64.decode(encoded, Base64.DEFAULT), StandardCharsets.UTF_8);
        List<TimedLine> lines = parseSyncedLyrics(lrc);
        if (lines.size() < 4) return null;
        return new LyricsResult(track.title, track.artist, lrc, "", track.durationMs,
                "Zemer · kugou", "Lirik KuGou dipilih berdasarkan hash dan ID KRC yang diverifikasi resolver.",
                false, 0, "provider", 0L, lines);
    }

    private static String fetchZemerZingLyrics(long trackId) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL("https://jewishmusic.fm:8443/graphql").openConnection();
        connection.setRequestMethod("POST");
        connection.setConnectTimeout(8000);
        connection.setReadTimeout(15000);
        connection.setDoOutput(true);
        connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
        connection.setRequestProperty("Accept", "application/json");
        String payload = "{\"query\":\"{ track(where:{id:" + trackId + "}){ heLyrics enLyrics } }\"}";
        byte[] bytes = payload.getBytes(StandardCharsets.UTF_8);
        connection.setFixedLengthStreamingMode(bytes.length);
        try {
            try (OutputStream output = connection.getOutputStream()) { output.write(bytes); }
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) return null;
            InputStream stream = connection.getInputStream();
            if (stream == null) return null;
            StringBuilder responseBody = new StringBuilder();
            try (InputStream input = stream;
                 BufferedReader reader = new BufferedReader(new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    responseBody.append(line);
                    if (responseBody.length() > MAX_EXTERNAL_LYRICS_BYTES) return null;
                }
            }
            JSONObject trackData = new JSONObject(responseBody.toString())
                    .optJSONObject("data");
            JSONObject record = trackData == null ? null : trackData.optJSONObject("track");
            if (record == null) return null;
            String html = record.optString("heLyrics", "");
            if (html.trim().isEmpty()) html = record.optString("enLyrics", "");
            return html.trim().isEmpty() ? null : android.text.Html
                    .fromHtml(html, android.text.Html.FROM_HTML_MODE_LEGACY).toString().trim();
        } finally {
            connection.disconnect();
        }
    }

    private static int countNonEmptyLines(String text) {
        int count = 0;
        for (String line : String.valueOf(text).replace("\r", "").split("\n")) {
            if (!line.trim().isEmpty()) count++;
        }
        return count;
    }

    private static LyricsResult zemerLrclibResult(MusicTrack track, String body,
                                                       JSONObject lineTimes) throws Exception {
        if (body == null || body.trim().isEmpty()) return null;
        JSONObject record = new JSONObject(body);
        if (record.optBoolean("instrumental", false)) return null;
        String synced = record.optString("syncedLyrics", "");
        if (!synced.trim().isEmpty()) {
            List<TimedLine> lines = parseSyncedLyrics(synced);
            if (!lines.isEmpty()) {
                return new LyricsResult(track.title, track.artist, synced, "", track.durationMs,
                        "Zemer · LRCLIB", "Rekaman LRCLIB dipilih oleh resolver Zemer.",
                        false, 0, "provider", 0L, lines);
            }
        }
        return zemerResult(track, record.optString("plainLyrics", ""), "lrclib", lineTimes);
    }

    private static LyricsResult zemerYouTubeResult(MusicTrack track, JSONObject browse,
                                                        JSONObject lineTimes) throws Exception {
        JSONArray timedData = findTimedLyricsArray(browse);
        List<TimedLine> lines = new ArrayList<>();
        if (timedData != null) {
            for (int i = 0; i < timedData.length(); i++) {
                JSONObject item = timedData.optJSONObject(i);
                if (item == null) continue;
                String text = item.optString("lyricLine", "").trim();
                JSONObject cue = item.optJSONObject("cueRange");
                long start = cue == null ? -1L : cue.optLong("startTimeMilliseconds", -1L);
                long end = cue == null ? -1L : cue.optLong("endTimeMilliseconds", -1L);
                if (!text.isEmpty() && start >= 0L) {
                    lines.add(new TimedLine(start, end, text, Collections.emptyList()));
                }
            }
        }
        if (!lines.isEmpty()) {
            Collections.sort(lines, Comparator.comparingLong(line -> line.timeMs));
            String synced = toLrc(lines);
            return new LyricsResult(track.title, track.artist, synced, "", track.durationMs,
                    "Zemer · YouTube Music", "Tab lirik YouTube Music ditautkan oleh resolver Zemer.",
                    false, 0, "provider", 0L, lines);
        }
        return zemerResult(track, findYouTubeLyricsDescription(browse), "youtube", lineTimes);
    }

    private static LyricsResult zemerAppleResult(MusicTrack track, String body) throws Exception {
        if (body == null || body.trim().isEmpty()) return null;
        JSONObject response = new JSONObject(body);
        String replyType = response.optString("type", "");
        String plain = response.optString("plain", "");
        if ("None".equalsIgnoreCase(replyType)) {
            String cleanPlain = cleanZemerApplePlain(plain);
            return countNonEmptyLines(cleanPlain) >= 4
                    ? new LyricsResult(track.title, track.artist, "", cleanPlain, track.durationMs,
                    "Zemer · Apple Music", "Apple Music menandai teks ini tanpa sinkronisasi; timestamp tidak dibuat.",
                    false, 0, "plain", 0L) : null;
        }
        String lrc = response.optString("lrc", "");
        if ("Line".equalsIgnoreCase(replyType) && !lrc.trim().isEmpty()) {
            LyricsResult result = zemerResult(track, lrc, "apple", null);
            if (result != null) return result;
        }
        String ttml = response.optString("ttmlContent", "");
        if ("Line".equalsIgnoreCase(replyType) && !ttml.trim().isEmpty()) {
            List<TimedLine> lines = parseTtmlLyrics(ttml);
            if (lines.size() >= 4) {
                String synced = toLrc(lines);
                if (!synced.isEmpty()) {
                    return new LyricsResult(track.title, track.artist, synced, "", track.durationMs,
                            "Zemer · Apple Music", "Timestamp baris berasal dari TTML Apple Music.",
                            false, 0, "provider", 0L, lines);
                }
            }
        }
        String cleanPlain = cleanZemerApplePlain(plain);
        return countNonEmptyLines(cleanPlain) >= 4
                ? new LyricsResult(track.title, track.artist, "", cleanPlain, track.durationMs,
                "Zemer · Apple Music", "Apple Music menyediakan teks tanpa timestamp.",
                false, 0, "plain", 0L) : null;
    }

    private static String cleanZemerApplePlain(String plain) {
        List<String> lines = new ArrayList<>();
        for (String raw : String.valueOf(plain).replace("\r", "").split("\n")) {
            String line = raw.trim();
            if (line.isEmpty() || line.matches("^\\[[^\\]]*]$")) continue;
            lines.add(line);
        }
        StringBuilder joined = new StringBuilder();
        for (String line : lines) {
            if (joined.length() > 0) joined.append('\n');
            joined.append(line);
        }
        return joined.toString();
    }

    private static LyricsResult zemerJkaraokeResult(MusicTrack track, String body,
                                                     long songId, double offsetSeconds)
            throws Exception {
        if (body == null || body.trim().isEmpty() || !Double.isFinite(offsetSeconds)
                || Math.abs(offsetSeconds) > 10.0) return null;
        JSONArray songs = new JSONObject(body).optJSONArray("data");
        if (songs == null) return null;
        JSONObject song = null;
        for (int i = 0; i < songs.length(); i++) {
            JSONObject candidate = songs.optJSONObject(i);
            if (candidate != null && candidate.optLong("id", -1L) == songId) {
                song = candidate;
                break;
            }
        }
        if (song == null) return null;
        JSONArray lyrics = song.optJSONArray("lyrics");
        if (lyrics == null || lyrics.length() < 4) return null;
        List<TimedLine> lines = new ArrayList<>();
        long previous = -1L;
        for (int i = 0; i < lyrics.length(); i++) {
            JSONObject item = lyrics.optJSONObject(i);
            if (item == null) continue;
            String text = item.optString("text", "").trim();
            double startSeconds = item.optDouble("start", -1.0);
            if (text.isEmpty() || startSeconds < 0.0 || !Double.isFinite(startSeconds)) continue;
            long start = Math.max(0L, Math.round((startSeconds + offsetSeconds) * 1000.0));
            if (start < previous) return null;
            previous = start;
            lines.add(new TimedLine(start, -1L, text, Collections.emptyList()));
        }
        long durationSeconds = song.optLong("duration", 0L);
        if (lines.size() < 4 || (durationSeconds > 0L
                && lines.get(lines.size() - 1).timeMs > (durationSeconds + 2L) * 1000L)) return null;
        String synced = toLrc(lines);
        return new LyricsResult(track.title, track.artist, synced, "", track.durationMs,
                "Zemer · jkaraoke", "Timestamp baris berasal dari feed jkaraoke yang diverifikasi Zemer.",
                false, 0, "provider", 0L, lines);
    }

    private static LyricsResult findYouTubeMusicLyrics(MusicTrack track) throws Exception {
        String videoId = findMatchingYouTubeVideoId(track);
        if (videoId.isEmpty()) return null;
        JSONObject next = YouTubeMusicSource.getNextResponse(videoId);
        String browseId = findLyricsBrowseId(next);
        if (browseId.isEmpty()) return null;
        JSONObject browse = YouTubeMusicSource.getLyricsBrowseResponse(browseId);
        JSONArray timedData = findTimedLyricsArray(browse);
        List<TimedLine> lines = new ArrayList<>();
        if (timedData != null) {
            for (int i = 0; i < timedData.length(); i++) {
                JSONObject item = timedData.optJSONObject(i);
                if (item == null) continue;
                String text = item.optString("lyricLine", "").trim();
                if (text.isEmpty()) continue;
                JSONObject cue = item.optJSONObject("cueRange");
                long start = cue == null ? -1L : cue.optLong("startTimeMilliseconds", -1L);
                long end = cue == null ? -1L : cue.optLong("endTimeMilliseconds", -1L);
                if (start >= 0L) lines.add(new TimedLine(start, end, text, Collections.emptyList()));
            }
        }
        if (!lines.isEmpty()) {
            Collections.sort(lines, Comparator.comparingLong(line -> line.timeMs));
            return new LyricsResult(track.title, track.artist, toLrc(lines), "",
                    track.durationMs, "YouTube Music",
                    "Lirik tersinkronisasi dari tab Lyrics video YouTube Music yang cocok.",
                    false, 0, "provider", 0L, lines);
        }
        String plain = findYouTubeLyricsDescription(browse);
        if (plain.trim().isEmpty()) return null;
        return new LyricsResult(track.title, track.artist, "", plain,
                track.durationMs, "YouTube Music",
                "Lirik teks dari tab Lyrics YouTube Music; tidak tersedia timestamp baris.",
                false, 0, "plain", 0L);
    }

    private static String findLyricsBrowseId(Object node) {
        if (node instanceof JSONObject) {
            JSONObject object = (JSONObject) node;
            String id = object.optString("browseId", "");
            if (id.startsWith("MPLYt")) return id;
            java.util.Iterator<String> keys = object.keys();
            while (keys.hasNext()) {
                String found = findLyricsBrowseId(object.opt(keys.next()));
                if (!found.isEmpty()) return found;
            }
        } else if (node instanceof JSONArray) {
            JSONArray array = (JSONArray) node;
            for (int i = 0; i < array.length(); i++) {
                String found = findLyricsBrowseId(array.opt(i));
                if (!found.isEmpty()) return found;
            }
        }
        return "";
    }

    private static JSONArray findTimedLyricsArray(Object node) {
        if (node instanceof JSONObject) {
            JSONObject object = (JSONObject) node;
            JSONArray data = object.optJSONArray("timedLyricsData");
            if (data != null) return data;
            java.util.Iterator<String> keys = object.keys();
            while (keys.hasNext()) {
                JSONArray found = findTimedLyricsArray(object.opt(keys.next()));
                if (found != null) return found;
            }
        } else if (node instanceof JSONArray) {
            JSONArray array = (JSONArray) node;
            for (int i = 0; i < array.length(); i++) {
                JSONArray found = findTimedLyricsArray(array.opt(i));
                if (found != null) return found;
            }
        }
        return null;
    }

    private static String findYouTubeLyricsDescription(Object node) {
        if (node instanceof JSONObject) {
            JSONObject object = (JSONObject) node;
            JSONObject shelf = object.optJSONObject("musicDescriptionShelfRenderer");
            if (shelf != null) {
                JSONObject description = shelf.optJSONObject("description");
                JSONArray runs = description == null ? null : description.optJSONArray("runs");
                if (runs != null) {
                    StringBuilder text = new StringBuilder();
                    for (int i = 0; i < runs.length(); i++) {
                        JSONObject run = runs.optJSONObject(i);
                        if (run != null) text.append(run.optString("text", ""));
                    }
                    if (text.length() > 0) return text.toString().trim();
                }
            }
            java.util.Iterator<String> keys = object.keys();
            while (keys.hasNext()) {
                String found = findYouTubeLyricsDescription(object.opt(keys.next()));
                if (!found.isEmpty()) return found;
            }
        } else if (node instanceof JSONArray) {
            JSONArray array = (JSONArray) node;
            for (int i = 0; i < array.length(); i++) {
                String found = findYouTubeLyricsDescription(array.opt(i));
                if (!found.isEmpty()) return found;
            }
        }
        return "";
    }

    private static LyricsResult findYouTubeSubtitleLyrics(MusicTrack track) throws Exception {
        String videoId = findMatchingYouTubeVideoId(track);
        if (videoId.isEmpty()) return null;

        JSONObject player = YouTubeMusicSource.getPlayerResponse(videoId);
        JSONObject captions = player.optJSONObject("captions");
        JSONObject trackList = captions == null ? null
                : captions.optJSONObject("playerCaptionsTracklistRenderer");
        JSONArray advertised = trackList == null ? null : trackList.optJSONArray("captionTracks");
        if (advertised == null || advertised.length() == 0) return null;

        JSONObject selected = null;
        for (int i = 0; i < advertised.length(); i++) {
            JSONObject candidate = advertised.optJSONObject(i);
            if (candidate == null) continue;
            String language = candidate.optString("languageCode", "").toLowerCase(Locale.ROOT);
            String kind = candidate.optString("kind", "");
            if (!"asr".equalsIgnoreCase(kind) && language.startsWith("id")) {
                selected = candidate;
                break;
            }
            if (selected == null && !"asr".equalsIgnoreCase(kind)) selected = candidate;
        }
        if (selected == null) selected = advertised.optJSONObject(0);
        if (selected == null) return null;
        String baseUrl = selected.optString("baseUrl", "");
        if (baseUrl.trim().isEmpty() || !baseUrl.startsWith("https://")) return null;
        Uri captionsUrl = Uri.parse(baseUrl).buildUpon()
                .appendQueryParameter("fmt", "json3").build();
        String body = fetchExternalLyricsBody(captionsUrl.toString());
        if (body == null) return null;

        JSONArray events = new JSONObject(body).optJSONArray("events");
        if (events == null) return null;
        List<TimedLine> lines = new ArrayList<>();
        for (int i = 0; i < events.length(); i++) {
            JSONObject event = events.optJSONObject(i);
            if (event == null) continue;
            long start = event.optLong("tStartMs", -1L);
            if (start < 0L) continue;
            long duration = Math.max(0L, event.optLong("dDurationMs", 0L));
            JSONArray segments = event.optJSONArray("segs");
            if (segments == null || segments.length() == 0 || segments.length() > 256) continue;

            boolean hasWordOffsets = false;
            for (int j = 0; j < segments.length(); j++) {
                JSONObject segment = segments.optJSONObject(j);
                if (segment != null && segment.optLong("tOffsetMs", 0L) > 0L) {
                    hasWordOffsets = true;
                    break;
                }
            }
            StringBuilder lineText = new StringBuilder();
            List<TimedWord> words = new ArrayList<>();
            for (int j = 0; j < segments.length(); j++) {
                JSONObject segment = segments.optJSONObject(j);
                if (segment == null) continue;
                String value = segment.optString("utf8", "");
                if (lineText.length() + value.length() > 4096) break;
                lineText.append(value);
                if (hasWordOffsets && !value.trim().isEmpty()) {
                    long offset = Math.max(0L, segment.optLong("tOffsetMs", 0L));
                    long nextOffset = -1L;
                    for (int k = j + 1; k < segments.length(); k++) {
                        JSONObject next = segments.optJSONObject(k);
                        if (next != null && next.optLong("tOffsetMs", 0L) > offset) {
                            nextOffset = next.optLong("tOffsetMs", 0L);
                            break;
                        }
                    }
                    long wordStart = start + offset;
                    long wordEnd = nextOffset > offset ? start + nextOffset
                            : duration > 0L ? start + duration : -1L;
                    String wordText = value.replace('\n', ' ').trim();
                    if (!wordText.isEmpty() && !wordText.equals("♪") && !wordText.equals("♫")) {
                        words.add(new TimedWord(wordStart, wordEnd, wordText));
                    }
                }
            }
            String clean = lineText.toString().replace('\n', ' ')
                    .replace("♪", "").replace("♫", "")
                    .replaceAll("\\s+", " ").trim();
            if (!clean.isEmpty()) {
                lines.add(new TimedLine(start, duration > 0L ? start + duration : -1L,
                        clean, words));
            }
        }
        if (lines.isEmpty()) return null;
        Collections.sort(lines, Comparator.comparingLong(line -> line.timeMs));
        String synced = toLrc(lines);
        return new LyricsResult(track.title, track.artist, synced, "", track.durationMs,
                "YouTube Subtitle",
                "Subtitle diambil dari video YouTube Music yang judul, artis, dan durasinya cocok.",
                false, 0, "provider", 0L, lines);
    }

    private static List<TimedLine> parsePaxsenixContent(JSONArray content) {
        List<TimedLine> lines = new ArrayList<>();
        if (content == null) return lines;
        for (int i = 0; i < content.length(); i++) {
            JSONObject item = content.optJSONObject(i);
            if (item == null || item.optBoolean("background", false)) continue;
            long start = item.optLong("timestamp", -1L);
            if (start < 0L) continue;
            long end = item.optLong("endtime", -1L);
            if (end <= start) {
                long duration = item.optLong("duration", 0L);
                end = duration > 0L ? start + duration : -1L;
            }
            JSONArray wordsJson = item.optJSONArray("text");
            List<TimedWord> words = new ArrayList<>();
            StringBuilder text = new StringBuilder();
            if (wordsJson != null) {
                for (int j = 0; j < wordsJson.length(); j++) {
                    JSONObject word = wordsJson.optJSONObject(j);
                    if (word == null) continue;
                    String value = word.optString("text", "");
                    long wordStart = word.optLong("timestamp", -1L);
                    long wordEnd = word.optLong("endtime", -1L);
                    if (value.trim().isEmpty()) continue;
                    if (text.length() > 0 && !Character.isWhitespace(text.charAt(text.length() - 1))
                            && !Character.isWhitespace(value.charAt(0))) text.append(' ');
                    text.append(value);
                    if (wordStart >= 0L) words.add(new TimedWord(wordStart, wordEnd, value));
                }
            }
            if (text.length() == 0) text.append(item.optString("text", ""));
            if (!text.toString().trim().isEmpty()) {
                lines.add(new TimedLine(start, end, text.toString().trim(), words));
            }
        }
        Collections.sort(lines, Comparator.comparingLong(line -> line.timeMs));
        return lines;
    }

    private static String normalizeLyricsMetadata(String value) {
        if (value == null) return "";
        return value.toLowerCase(Locale.ROOT)
                .replaceAll("\\s*\\((feat\\.?|ft\\.?)[^)]*\\)", "")
                .replaceAll("\\s*\\[(feat\\.?|ft\\.?)[^]]*\\]", "")
                .replaceAll("[^\\p{L}\\p{N}]+", " ")
                .trim().replaceAll("\\s+", " ");
    }

    private static String fetchExternalLyricsBody(String address) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(8000);
        connection.setReadTimeout(15000);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Accept",
                "application/json, application/ttml+xml, text/plain, text/html;q=0.9, */*;q=0.8");
        connection.setRequestProperty("User-Agent", "Auralys/2.2 (lyrics lookup)");
        try {
            int status = connection.getResponseCode();
            if (status == 404 || status == 204) return null;
            if (status == 429 || status >= 500) {
                throw new LyricsException(status,
                        status == 429 ? "Provider lirik sedang membatasi permintaan."
                                : "Provider lirik sementara tidak tersedia.",
                        retryAfterMillis(connection.getHeaderField("Retry-After")));
            }
            if (status >= 400 && status < 500) {
                // 401/403 and other non-retryable 4xx responses mean this provider is
                // unavailable for this request; continue to the next configured provider.
                return null;
            }
            if (status < 200 || status >= 300) {
                throw new IOException("Provider lirik sementara tidak dapat diakses.");
            }
            InputStream stream = connection.getInputStream();
            if (stream == null) return null;
            StringBuilder body = new StringBuilder();
            try (InputStream input = stream;
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line);
                    if (body.length() > MAX_EXTERNAL_LYRICS_BYTES) {
                        throw new IOException("Respons provider lirik terlalu besar.");
                    }
                }
            }
            return body.toString();
        } finally {
            connection.disconnect();
        }
    }

    /** Parses Better Lyrics TTML while retaining optional word timestamps. */
    public static List<TimedLine> parseTtmlLyrics(String ttml) throws Exception {
        List<TimedLine> lines = new ArrayList<>();
        if (ttml == null || ttml.trim().isEmpty() || ttml.length() > MAX_EXTERNAL_LYRICS_BYTES) return lines;
        XmlPullParser parser = Xml.newPullParser();
        try { parser.setFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL, false); }
        catch (Exception ignored) {}
        parser.setInput(new StringReader(ttml));
        TtmlLineBuilder currentLine = null;
        TtmlWordBuilder currentWord = null;
        int event;
        while ((event = parser.next()) != XmlPullParser.END_DOCUMENT) {
            if (event == XmlPullParser.START_TAG) {
                String name = parser.getName();
                if ("p".equalsIgnoreCase(name) && currentLine == null) {
                    currentLine = new TtmlLineBuilder(
                            parseTtmlTimeMs(attribute(parser, "begin")),
                            parseTtmlTimeMs(attribute(parser, "end")));
                } else if ("span".equalsIgnoreCase(name) && currentLine != null) {
                    currentWord = new TtmlWordBuilder(
                            parseTtmlTimeMs(attribute(parser, "begin")),
                            parseTtmlTimeMs(attribute(parser, "end")));
                }
            } else if (event == XmlPullParser.TEXT && currentLine != null) {
                String value = parser.getText();
                if (value != null) {
                    currentLine.text.append(value);
                    if (currentWord != null) currentWord.text.append(value);
                }
            } else if (event == XmlPullParser.END_TAG) {
                String name = parser.getName();
                if ("span".equalsIgnoreCase(name) && currentLine != null && currentWord != null) {
                    String word = currentWord.text.toString().trim();
                    if (!word.isEmpty() && currentWord.startMs >= 0L) {
                        currentLine.words.add(new TimedWord(currentWord.startMs,
                                currentWord.endMs, word));
                    }
                    currentWord = null;
                } else if ("p".equalsIgnoreCase(name) && currentLine != null) {
                    String text = currentLine.text.toString().replaceAll("\\s+", " ").trim();
                    if (!text.isEmpty()) {
                        long start = currentLine.startMs >= 0L ? currentLine.startMs : Long.MAX_VALUE;
                        lines.add(new TimedLine(start, currentLine.endMs, text, currentLine.words));
                    }
                    currentLine = null;
                    currentWord = null;
                }
            }
        }
        Collections.sort(lines, Comparator.comparingLong(line -> line.timeMs));
        return lines;
    }

    private static String attribute(XmlPullParser parser, String name) {
        for (int i = 0; i < parser.getAttributeCount(); i++) {
            if (name.equalsIgnoreCase(parser.getAttributeName(i))) {
                return parser.getAttributeValue(i);
            }
        }
        return "";
    }

    private static long parseTtmlTimeMs(String value) {
        if (value == null || value.trim().isEmpty()) return -1L;
        String raw = value.trim().toLowerCase(Locale.ROOT);
        try {
            if (raw.endsWith("ms")) return Math.max(0L, Math.round(Double.parseDouble(raw.substring(0, raw.length() - 2))));
            if (raw.endsWith("s")) return Math.max(0L, Math.round(Double.parseDouble(raw.substring(0, raw.length() - 1)) * 1000.0));
            if (raw.contains(":")) {
                String[] parts = raw.split(":");
                double seconds = Double.parseDouble(parts[parts.length - 1]);
                if (parts.length == 2) seconds += Long.parseLong(parts[0]) * 60.0;
                else if (parts.length == 3) seconds += Long.parseLong(parts[0]) * 3600.0
                        + Long.parseLong(parts[1]) * 60.0;
                else return -1L;
                return Math.max(0L, Math.round(seconds * 1000.0));
            }
            return Math.max(0L, Math.round(Double.parseDouble(raw) * 1000.0));
        } catch (Exception ignored) {
            return -1L;
        }
    }

    private static String toLrc(List<TimedLine> lines) {
        StringBuilder output = new StringBuilder();
        for (TimedLine line : lines) {
            if (line.timeMs == Long.MAX_VALUE) continue;
            long centiseconds = Math.max(0L, line.timeMs) / 10L;
            long minutes = centiseconds / 6000L;
            long seconds = (centiseconds / 100L) % 60L;
            long fraction = centiseconds % 100L;
            output.append(String.format(Locale.ROOT, "[%02d:%02d.%02d]%s%n",
                    minutes, seconds, fraction, line.text));
        }
        return output.toString().trim();
    }

    private static final class TtmlLineBuilder {
        final long startMs;
        final long endMs;
        final StringBuilder text = new StringBuilder();
        final List<TimedWord> words = new ArrayList<>();
        TtmlLineBuilder(long startMs, long endMs) {
            this.startMs = startMs;
            this.endMs = endMs;
        }
    }

    private static final class TtmlWordBuilder {
        final long startMs;
        final long endMs;
        final StringBuilder text = new StringBuilder();
        TtmlWordBuilder(long startMs, long endMs) {
            this.startMs = startMs;
            this.endMs = endMs;
        }
    }

    public static LyricsResult findWithAi(MusicTrack track, byte[] audioWav,
                                          long sampleStartMs) throws Exception {
        return findWithAi(track, audioWav, sampleStartMs, false);
    }

    public static LyricsResult findWithAi(MusicTrack track, byte[] audioWav,
                                          long sampleStartMs,
                                          boolean fingerprintVerified) throws Exception {
        if (track == null || track.title.isEmpty()) {
            throw new IllegalArgumentException("Lagu yang sedang diputar tidak dikenali.");
        }
        if (audioWav == null || audioWav.length < 44 + 16000 * 2 * 6) {
            throw new IllegalArgumentException(
                    "AI membutuhkan sedikitnya 6 detik audio yang baru diputar."
            );
        }

        Uri.Builder address = Uri.parse(AI_ENDPOINT).buildUpon()
                .appendQueryParameter("title", track.title)
                .appendQueryParameter("artist", track.artist)
                .appendQueryParameter("album", track.album)
                .appendQueryParameter("durationMs", String.valueOf(track.durationMs))
                .appendQueryParameter("positionMs", String.valueOf(Math.max(0L, sampleStartMs)))
                .appendQueryParameter("source", track.source);
        if (fingerprintVerified) {
            address.appendQueryParameter("fingerprintVerified", "true");
        }
        Uri requestAddress = address.build();

        HttpURLConnection connection = (HttpURLConnection) new URL(requestAddress.toString()).openConnection();
        connection.setRequestMethod("POST");
        connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
        connection.setReadTimeout(READ_TIMEOUT_MS);
        connection.setDoOutput(true);
        connection.setFixedLengthStreamingMode(audioWav.length);
        connection.setRequestProperty("Content-Type", "audio/wav");
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", "Auralys/2.1 (AI Lyrics)");
        try {
            try (java.io.OutputStream output = connection.getOutputStream()) {
                output.write(audioWav);
                output.flush();
            }

            int status = connection.getResponseCode();
            String responseType = connection.getHeaderField("Content-Type");
            if (responseType == null
                    || !responseType.toLowerCase(Locale.ROOT).startsWith("application/json")) {
                if (status < 200 || status >= 300) {
                    throw new LyricsException(status,
                            "Layanan AI Lyrics belum dapat memproses audio (HTTP " + status + ").",
                            retryAfterMillis(connection.getHeaderField("Retry-After")));
                }
                throw new IOException("Layanan AI Lyrics mengirim respons yang bukan JSON.");
            }
            InputStream stream = status >= 200 && status < 300
                    ? connection.getInputStream() : connection.getErrorStream();
            if (stream == null) {
                throw new IOException("Layanan AI Lyrics tidak memberikan respons.");
            }
            StringBuilder body = new StringBuilder();
            try (InputStream input = stream;
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line);
                    if (body.length() > MAX_RESPONSE_CHARS) {
                        throw new IOException("Respons AI Lyrics terlalu besar.");
                    }
                }
            }

            JSONObject json = new JSONObject(body.toString());
            if (status < 200 || status >= 300 || !json.optBoolean("ok", false)) {
                String message = json.optString("error", "AI belum dapat mencocokkan audio ini.");
                throw new LyricsException(status, message,
                        retryAfterMillis(connection.getHeaderField("Retry-After")));
            }
            if (!json.optBoolean("verified", false)) {
                throw new IOException("Audio belum cocok dengan lirik katalog. Lirik tidak ditampilkan.");
            }

            String synced = json.optString("syncedLyrics", "");
            String plain = json.optString("plainLyrics", "");
            if (synced.trim().isEmpty() && plain.trim().isEmpty()) {
                throw new IOException("Lirik terverifikasi belum tersedia untuk versi rekaman ini.");
            }
            return new LyricsResult(
                    json.optString("title", track.title),
                    json.optString("artist", track.artist),
                    synced,
                    plain,
                    json.optLong("durationMs", track.durationMs),
                    json.optString("provider", "LRCLIB") + " · AI Whisper",
                    json.optString("note", ""),
                    true,
                    json.optInt("matchScore", 0),
                    json.optString("syncMode", "plain"),
                    json.optLong("sampleEndMs", sampleStartMs)
            );
        } finally {
            connection.disconnect();
        }
    }

    public static List<TimedLine> parseSyncedLyrics(String source) {
        List<TimedLine> lines = new ArrayList<>();
        if (source == null || source.trim().isEmpty()) return lines;

        String[] rawLines = source.replace("\r", "").split("\n");
        long offsetMs = 0L;
        for (String raw : rawLines) {
            Matcher offsetMatcher = OFFSET.matcher(raw);
            if (offsetMatcher.find()) {
                try { offsetMs = Long.parseLong(offsetMatcher.group(1)); } catch (Exception ignored) {}
                continue;
            }
            Matcher matcher = TIMESTAMP.matcher(raw);
            List<Long> timestamps = new ArrayList<>();
            while (matcher.find()) {
                long minutes = parseLong(matcher.group(1));
                long seconds = parseLong(matcher.group(2));
                String fraction = matcher.group(3);
                long millis = 0L;
                if (fraction != null) {
                    if (fraction.length() == 1) millis = parseLong(fraction) * 100L;
                    else if (fraction.length() == 2) millis = parseLong(fraction) * 10L;
                    else millis = parseLong(fraction);
                }
                timestamps.add(Math.max(0L, (minutes * 60L + seconds) * 1000L + millis + offsetMs));
            }
            String text = TIMESTAMP.matcher(raw).replaceAll("").trim();
            if (text.isEmpty()) continue;
            String cleanText = WORD_TIMESTAMP.matcher(text).replaceAll("")
                    .replaceAll("\\s+", " ").trim();
            if (cleanText.isEmpty()) continue;
            for (Long timestamp : timestamps) {
                List<TimedWord> words = parseTimedWords(text, timestamp, offsetMs);
                lines.add(new TimedLine(timestamp, -1L, cleanText, words));
            }
        }
        Collections.sort(lines, Comparator.comparingLong(line -> line.timeMs));
        return lines;
    }

    private static List<TimedWord> parseTimedWords(String text, long lineTimeMs, long offsetMs) {
        List<TimedWord> words = new ArrayList<>();
        Matcher matcher = WORD_TIMESTAMP.matcher(text);
        long activeTime = lineTimeMs;
        int cursor = 0;
        while (matcher.find()) {
            long minutes = parseLong(matcher.group(1));
            long seconds = parseLong(matcher.group(2));
            String fraction = matcher.group(3);
            long millis = fraction == null ? 0L : fraction.length() == 1
                    ? parseLong(fraction) * 100L : fraction.length() == 2
                    ? parseLong(fraction) * 10L : parseLong(fraction);
            long nextTime = Math.max(0L,
                    (minutes * 60L + seconds) * 1000L + millis + offsetMs);
            String before = text.substring(cursor, matcher.start()).trim();
            if (!before.isEmpty()) words.add(new TimedWord(activeTime, nextTime, before));
            activeTime = nextTime;
            cursor = matcher.end();
        }
        if (cursor > 0) {
            String tail = text.substring(cursor).trim();
            if (!tail.isEmpty()) words.add(new TimedWord(activeTime, -1L, tail));
        }
        return words;
    }

    private static long parseLong(String value) {
        try { return Long.parseLong(value); }
        catch (Exception ignored) { return 0L; }
    }

    public static final class LyricsResult {
        public final String title;
        public final String artist;
        public final String syncedLyrics;
        public final String plainLyrics;
        public final long durationMs;
        public final String source;
        public final String note;
        public final boolean verified;
        public final int matchScore;
        public final String syncMode;
        public final long sampleEndMs;

        final List<TimedLine> timedLines;

        LyricsResult(String title, String artist, String syncedLyrics,
                     String plainLyrics, long durationMs, String source, String note,
                     boolean verified, int matchScore, String syncMode, long sampleEndMs) {
            this(title, artist, syncedLyrics, plainLyrics, durationMs, source, note,
                    verified, matchScore, syncMode, sampleEndMs, Collections.emptyList());
        }

        LyricsResult(String title, String artist, String syncedLyrics,
                     String plainLyrics, long durationMs, String source, String note,
                     boolean verified, int matchScore, String syncMode, long sampleEndMs,
                     List<TimedLine> timedLines) {
            this.title = title == null ? "" : title;
            this.artist = artist == null ? "" : artist;
            this.syncedLyrics = cleanLyricText(syncedLyrics);
            this.plainLyrics = cleanLyricText(plainLyrics);
            this.durationMs = Math.max(0L, durationMs);
            this.source = source == null ? "" : source;
            this.note = note == null ? "" : note;
            this.verified = verified;
            this.matchScore = Math.max(0, Math.min(100, matchScore));
            this.syncMode = syncMode == null ? "plain" : syncMode;
            this.sampleEndMs = Math.max(0L, sampleEndMs);
            this.timedLines = timedLines == null ? Collections.emptyList()
                    : Collections.unmodifiableList(new ArrayList<>(timedLines));
        }

        public boolean hasLyrics() {
            return !syncedLyrics.trim().isEmpty() || !plainLyrics.trim().isEmpty();
        }
    }

    public static final class TimedLine {
        public final long timeMs;
        public final long endTimeMs;
        public final String text;
        public final List<TimedWord> words;

        TimedLine(long timeMs, String text) {
            this(timeMs, -1L, text, Collections.emptyList());
        }

        TimedLine(long timeMs, long endTimeMs, String text, List<TimedWord> words) {
            this.timeMs = timeMs == Long.MAX_VALUE ? Long.MAX_VALUE : Math.max(0L, timeMs);
            this.endTimeMs = endTimeMs;
            this.text = text == null ? "" : text;
            this.words = words == null ? Collections.emptyList()
                    : Collections.unmodifiableList(new ArrayList<>(words));
        }
    }

    public static final class TimedWord {
        public final long startMs;
        public final long endMs;
        public final String text;

        TimedWord(long startMs, long endMs, String text) {
            this.startMs = Math.max(0L, startMs);
            this.endMs = endMs;
            this.text = text == null ? "" : text;
        }
    }
}
