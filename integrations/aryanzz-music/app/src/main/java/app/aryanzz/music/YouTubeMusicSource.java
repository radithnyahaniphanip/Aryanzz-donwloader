package app.aryanzz.music;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * YouTube Music catalogue and stream adapter for ARYANZZ Music.
 *
 * This uses YouTube Music's undocumented InnerTube web endpoints, not an
 * official public streaming API. The endpoints and client profiles can change
 * without notice. It does not bypass DRM or download/copy YouTube media files.
 */
public final class YouTubeMusicSource {
    private static final String ORIGIN = "https://music.youtube.com";
    private static final String SEARCH_URL = ORIGIN + "/youtubei/v1/search?alt=json";
    private static final String BROWSE_URL = ORIGIN + "/youtubei/v1/browse?alt=json";
    private static final String PLAYER_URL = ORIGIN + "/youtubei/v1/player?alt=json";
    private static final String VISITOR_URL = ORIGIN + "/";
    private static final String SONG_FILTER = "EgWKAQIIAWoMEA4QChADEAQQCRAF";
    private static final String WEB_VERSION = currentWebVersion();
    private static final String WEB_AGENT =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0";
    private static final Pattern VISITOR_PATTERN =
            Pattern.compile("\"(?:VISITOR_DATA|visitorData)\"\\s*:\\s*\"([^\"]+)\"");
    private static final Pattern FALLBACK_VISITOR_PATTERN =
            Pattern.compile("\"(Cg[ts][^\"]+)\"");
    private static final Pattern DURATION_PATTERN = Pattern.compile("^\\d+:\\d{2}(:\\d{2})?$");
    private static final long STREAM_CACHE_MS = 4 * 60 * 1000L;
    private static final int MAX_BODY_CHARS = 4_000_000;

    private static volatile String visitorData;
    private static final ConcurrentHashMap<String, CachedStream> STREAM_CACHE =
            new ConcurrentHashMap<>();

    private YouTubeMusicSource() {}

    public static final class ResolvedStream {
        public final String url;
        public final String userAgent;

        ResolvedStream(String url, String userAgent) {
            this.url = url;
            this.userAgent = userAgent;
        }
    }

    private static final class CachedStream {
        final ResolvedStream stream;
        final long expiresAt;

        CachedStream(ResolvedStream stream, long expiresAt) {
            this.stream = stream;
            this.expiresAt = expiresAt;
        }
    }

    private static final class PlaybackClient {
        final String name;
        final String id;
        final String version;
        final String userAgent;
        final String osName;
        final String osVersion;
        final String deviceMake;
        final String deviceModel;
        final String sdkVersion;

        PlaybackClient(String name, String id, String version, String userAgent,
                       String osName, String osVersion, String deviceMake,
                       String deviceModel, String sdkVersion) {
            this.name = name;
            this.id = id;
            this.version = version;
            this.userAgent = userAgent;
            this.osName = osName;
            this.osVersion = osVersion;
            this.deviceMake = deviceMake;
            this.deviceModel = deviceModel;
            this.sdkVersion = sdkVersion;
        }
    }

    private static final PlaybackClient[] PLAYBACK_CLIENTS = {
            new PlaybackClient(
                    "ANDROID_VR", "28", "1.43.32",
                    "com.google.android.apps.youtube.vr.oculus/1.43.32 (Linux; U; Android 12; en_US; Quest 3; Build/SQ3A.220605.009.A1; Cronet/107.0.5284.2)",
                    "Android", "12", "Oculus", "Quest 3", "32"),
            new PlaybackClient(
                    "IOS", "5", "21.26.4",
                    "com.google.ios.youtube/21.26.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
                    "iPhone", "18.3.2.22D82", "Apple", "iPhone16,2", ""),
            new PlaybackClient(
                    "ANDROID", "3", "21.26.364",
                    "com.google.android.youtube/21.26.364 (Linux; U; Android 11) gzip",
                    "Android", "11", "", "", "30")
    };

    public static final class CatalogResults {
        public final List<MusicTrack> tracks;
        public final List<MusicCollection> collections;

        CatalogResults(List<MusicTrack> tracks, List<MusicCollection> collections) {
            this.tracks = tracks;
            this.collections = collections;
        }
    }

    /** Search the mixed public catalogue: songs/videos, albums, artists and playlists. */
    public static CatalogResults searchCatalog(String query, int limit) throws Exception {
        String clean = query == null ? "" : query.trim();
        if (clean.isEmpty()) return new CatalogResults(new ArrayList<>(), new ArrayList<>());
        JSONObject body = new JSONObject();
        body.put("context", context("WEB_REMIX", WEB_VERSION, "ID", null));
        body.put("query", clean);
        JSONObject response = postJson(SEARCH_URL, body, WEB_AGENT, "67", WEB_VERSION, null);
        return parseCatalog(response, Math.max(1, Math.min(limit, 50)));
    }

    /** Open an album or playlist and return its playable track list. */
    public static List<MusicTrack> getCollectionTracks(MusicCollection collection, int limit)
            throws Exception {
        if (collection == null || collection.browseId.isEmpty()) return new ArrayList<>();
        int safeLimit = Math.max(1, Math.min(limit, 100));
        JSONObject body = new JSONObject();
        body.put("context", context("WEB_REMIX", WEB_VERSION, "ID", null));
        String browseId = collection.browseId;
        if ("playlist".equals(collection.type) && browseId.startsWith("PL")) browseId = "VL" + browseId;
        if ("artist".equals(collection.type) && browseId.startsWith("MPLA")) browseId = browseId.substring(4);
        body.put("browseId", browseId);
        JSONObject response = postJson(BROWSE_URL, body, WEB_AGENT, "67", WEB_VERSION, null);
        List<MusicTrack> tracks = parseTracks(response, safeLimit);
        if (tracks.isEmpty() && "playlist".equals(collection.type) && browseId.startsWith("VL")) {
            body.put("browseId", browseId.substring(2));
            response = postJson(BROWSE_URL, body, WEB_AGENT, "67", WEB_VERSION, null);
            tracks = parseTracks(response, safeLimit);
        }
        if (tracks.isEmpty() && "artist".equals(collection.type)) {
            tracks = searchSongs(collection.title, safeLimit);
        }
        return tracks;
    }

    public static List<MusicTrack> searchSongs(String query, int limit) throws Exception {
        String clean = query == null ? "" : query.trim();
        if (clean.isEmpty()) return new ArrayList<>();
        JSONObject body = new JSONObject();
        body.put("context", context("WEB_REMIX", WEB_VERSION, "ID", null));
        body.put("query", clean);
        body.put("params", SONG_FILTER);
        JSONObject response = postJson(SEARCH_URL, body, WEB_AGENT, "67", WEB_VERSION, null);
        return parseTracks(response, Math.max(1, Math.min(limit, 50)));
    }

    public static List<MusicTrack> trending() throws Exception {
        JSONObject body = new JSONObject();
        body.put("context", context("WEB_REMIX", WEB_VERSION, "ID", null));
        body.put("browseId", "FEmusic_charts");
        JSONObject formData = new JSONObject();
        JSONArray selected = new JSONArray();
        selected.put("ID");
        formData.put("selectedValues", selected);
        body.put("formData", formData);
        JSONObject charts = postJson(BROWSE_URL, body, WEB_AGENT, "67", WEB_VERSION, null);
        String chartBrowseId = findTrendingChartBrowseId(charts);
        if (chartBrowseId == null || chartBrowseId.isEmpty()) return parseTracks(charts, 24);

        JSONObject playlistBody = new JSONObject();
        playlistBody.put("context", context("WEB_REMIX", WEB_VERSION, "ID", null));
        playlistBody.put("browseId", chartBrowseId);
        JSONObject playlist = postJson(BROWSE_URL, playlistBody, WEB_AGENT, "67", WEB_VERSION, null);
        List<MusicTrack> tracks = parseTracks(playlist, 24);
        return tracks.isEmpty() ? parseTracks(charts, 24) : tracks;
    }

    public static void invalidateStream(String videoId) {
        if (videoId != null) STREAM_CACHE.remove(videoId);
    }

    public static ResolvedStream resolveStream(String videoId) throws IOException {
        if (videoId == null || !videoId.matches("[A-Za-z0-9_-]{11}")) {
            throw new IOException("Invalid YouTube Music track id");
        }
        CachedStream cached = STREAM_CACHE.get(videoId);
        long now = System.currentTimeMillis();
        if (cached != null && cached.expiresAt > now) return cached.stream;

        String visitor = getVisitorData();
        IOException lastError = null;
        for (PlaybackClient client : PLAYBACK_CLIENTS) {
            try {
                JSONObject body = new JSONObject();
                JSONObject playbackContext = context(client.name, client.version, "ID", visitor,
                        client.osName, client.osVersion, client.deviceMake,
                        client.deviceModel, client.sdkVersion);
                JSONObject playbackClient = playbackContext.optJSONObject("client");
                if (playbackClient != null) playbackClient.put("userAgent", client.userAgent);
                body.put("context", playbackContext);
                body.put("videoId", videoId);
                body.put("contentCheckOk", true);
                body.put("racyCheckOk", true);

                JSONObject response = postJson(PLAYER_URL, body, client.userAgent,
                        client.id, client.version, visitor);
                JSONObject status = response.optJSONObject("playabilityStatus");
                String playability = status == null ? "" : status.optString("status", "");
                if (!playability.isEmpty() && !"OK".equals(playability)) {
                    String reason = status.optString("reason", "Track is not playable");
                    lastError = new IOException(reason);
                    continue;
                }

                JSONObject streaming = response.optJSONObject("streamingData");
                if (streaming == null) {
                    lastError = new IOException("No streaming data returned by YouTube Music");
                    continue;
                }
                JSONArray formats = streaming.optJSONArray("adaptiveFormats");
                if (formats == null) formats = streaming.optJSONArray("formats");
                if (formats == null) {
                    lastError = new IOException("No playable audio formats returned");
                    continue;
                }

                List<JSONObject> candidates = new ArrayList<>();
                for (int i = 0; i < formats.length(); i++) {
                    JSONObject format = formats.optJSONObject(i);
                    if (format == null) continue;
                    String mime = format.optString("mimeType", "").toLowerCase(Locale.ROOT);
                    String url = format.optString("url", "");
                    if (mime.startsWith("audio/") && url.startsWith("https://")
                            && format.optString("signatureCipher", "").isEmpty()
                            && format.optString("cipher", "").isEmpty()) {
                        candidates.add(format);
                    }
                }
                candidates.sort(Comparator.comparingInt(
                        (JSONObject item) -> item.optInt("bitrate", 0)).reversed());

                for (JSONObject candidate : candidates) {
                    String streamUrl = candidate.optString("url", "");
                    if (isValidStreamUrl(streamUrl) && validateStream(streamUrl, client.userAgent)) {
                        ResolvedStream result = new ResolvedStream(streamUrl, client.userAgent);
                        STREAM_CACHE.put(videoId, new CachedStream(result,
                                System.currentTimeMillis() + STREAM_CACHE_MS));
                        return result;
                    }
                }
                lastError = new IOException("YouTube Music did not provide a direct playable audio URL");
            } catch (IOException e) {
                lastError = e;
            } catch (Exception e) {
                lastError = new IOException("Could not resolve YouTube Music audio", e);
            }
        }
        throw lastError == null ? new IOException("No YouTube Music stream available") : lastError;
    }

    private static String currentWebVersion() {
        SimpleDateFormat format = new SimpleDateFormat("yyyyMMdd", Locale.US);
        format.setTimeZone(TimeZone.getTimeZone("UTC"));
        return "1." + format.format(new Date()) + ".01.00";
    }

    private static JSONObject context(String clientName, String version, String country,
                                     String visitorData) throws Exception {
        return context(clientName, version, country, visitorData, "", "", "", "", "");
    }

    private static JSONObject context(String clientName, String version, String country,
                                      String visitorData, String osName, String osVersion,
                                      String deviceMake, String deviceModel, String sdkVersion)
            throws Exception {
        JSONObject client = new JSONObject();
        client.put("clientName", clientName);
        client.put("clientVersion", version);
        client.put("hl", "en");
        client.put("gl", country);
        if (visitorData != null && !visitorData.isEmpty()) client.put("visitorData", visitorData);
        if (osName != null && !osName.isEmpty()) client.put("osName", osName);
        if (osVersion != null && !osVersion.isEmpty()) client.put("osVersion", osVersion);
        if (deviceMake != null && !deviceMake.isEmpty()) client.put("deviceMake", deviceMake);
        if (deviceModel != null && !deviceModel.isEmpty()) client.put("deviceModel", deviceModel);
        if (sdkVersion != null && !sdkVersion.isEmpty()) client.put("androidSdkVersion", sdkVersion);
        JSONObject context = new JSONObject();
        context.put("client", client);
        context.put("user", new JSONObject());
        return context;
    }

    private static JSONObject postJson(String address, JSONObject payload, String userAgent,
                                       String clientId, String clientVersion, String visitor)
            throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("POST");
        connection.setDoOutput(true);
        connection.setConnectTimeout(12_000);
        connection.setReadTimeout(20_000);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Content-Type", "application/json");
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("Origin", ORIGIN);
        connection.setRequestProperty("Referer", ORIGIN + "/");
        connection.setRequestProperty("User-Agent", userAgent == null ? WEB_AGENT : userAgent);
        if (clientId != null) connection.setRequestProperty("X-YouTube-Client-Name", clientId);
        if (clientVersion != null) connection.setRequestProperty("X-YouTube-Client-Version", clientVersion);
        if (visitor != null && !visitor.isEmpty()) connection.setRequestProperty("X-Goog-Visitor-Id", visitor);
        try {
            byte[] bytes = payload.toString().getBytes(StandardCharsets.UTF_8);
            connection.setFixedLengthStreamingMode(bytes.length);
            try (OutputStream out = connection.getOutputStream()) {
                out.write(bytes);
            }
            int code = connection.getResponseCode();
            InputStream input = code >= 200 && code < 300
                    ? connection.getInputStream() : connection.getErrorStream();
            if (input == null) throw new IOException("YouTube Music returned HTTP " + code);
            String response = readLimited(input);
            if (code < 200 || code >= 300) {
                throw new IOException("YouTube Music returned HTTP " + code);
            }
            return new JSONObject(response);
        } catch (org.json.JSONException e) {
            throw new IOException("Invalid YouTube Music response", e);
        } finally {
            connection.disconnect();
        }
    }

    private static String getVisitorData() {
        String existing = visitorData;
        if (existing != null && !existing.isEmpty()) return existing;
        synchronized (YouTubeMusicSource.class) {
            if (visitorData != null) return visitorData;
            HttpURLConnection connection = null;
            try {
                connection = (HttpURLConnection) new URL(VISITOR_URL).openConnection();
                connection.setConnectTimeout(8_000);
                connection.setReadTimeout(8_000);
                connection.setInstanceFollowRedirects(true);
                connection.setRequestProperty("User-Agent", WEB_AGENT);
                connection.setRequestProperty("Referer", ORIGIN + "/");
                String text;
                try (InputStream input = connection.getInputStream()) {
                    text = readLimited(input);
                }
                Matcher match = VISITOR_PATTERN.matcher(text);
                if (match.find()) {
                    visitorData = match.group(1);
                } else {
                    Matcher fallback = FALLBACK_VISITOR_PATTERN.matcher(text);
                    if (fallback.find()) visitorData = fallback.group(1);
                }
            } catch (Exception ignored) {
                // Some playback clients still work without visitorData.
            } finally {
                if (connection != null) connection.disconnect();
            }
            return visitorData;
        }
    }

    private static boolean validateStream(String address, String userAgent) {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(address).openConnection();
            connection.setRequestMethod("GET");
            connection.setConnectTimeout(8_000);
            connection.setReadTimeout(8_000);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestProperty("Range", "bytes=0-0");
            connection.setRequestProperty("Accept", "*/*");
            connection.setRequestProperty("User-Agent", userAgent);
            connection.setRequestProperty("Referer", ORIGIN + "/");
            int code = connection.getResponseCode();
            if (code != 200 && code != 206) return false;
            try (InputStream input = connection.getInputStream()) {
                input.read();
            }
            return true;
        } catch (Exception ignored) {
            return false;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static boolean isValidStreamUrl(String address) {
        try {
            URL url = new URL(address);
            String host = url.getHost().toLowerCase(Locale.ROOT);
            return "https".equalsIgnoreCase(url.getProtocol())
                    && (host.equals("googlevideo.com") || host.endsWith(".googlevideo.com"));
        } catch (Exception ignored) {
            return false;
        }
    }

    private static String findTrendingChartBrowseId(Object node) {
        if (node instanceof JSONObject) {
            JSONObject object = (JSONObject) node;
            JSONObject renderer = object.optJSONObject("musicTwoRowItemRenderer");
            if (renderer != null) {
                String title = rendererText(renderer.optJSONObject("title"));
                JSONObject endpoint = renderer.optJSONObject("navigationEndpoint");
                JSONObject browse = endpoint == null ? null : endpoint.optJSONObject("browseEndpoint");
                String browseId = browse == null ? "" : browse.optString("browseId", "");
                if (!browseId.isEmpty() && (title.toLowerCase(Locale.ROOT).contains("trending")
                        || title.toLowerCase(Locale.ROOT).contains("top 100"))) {
                    return browseId;
                }
            }
            java.util.Iterator<String> keys = object.keys();
            while (keys.hasNext()) {
                String result = findTrendingChartBrowseId(object.opt(keys.next()));
                if (result != null) return result;
            }
        } else if (node instanceof JSONArray) {
            JSONArray array = (JSONArray) node;
            for (int i = 0; i < array.length(); i++) {
                String result = findTrendingChartBrowseId(array.opt(i));
                if (result != null) return result;
            }
        }
        return null;
    }

    private static String rendererText(JSONObject textObject) {
        if (textObject == null) return "";
        JSONArray runs = textObject.optJSONArray("runs");
        if (runs == null) return textObject.optString("simpleText", "");
        StringBuilder result = new StringBuilder();
        for (int i = 0; i < runs.length(); i++) {
            JSONObject run = runs.optJSONObject(i);
            if (run != null) result.append(run.optString("text", ""));
        }
        return result.toString();
    }

    private static CatalogResults parseCatalog(JSONObject root, int limit) {
        List<JSONObject> renderers = new ArrayList<>();
        collectRenderers(root, renderers);
        List<MusicTrack> tracks = new ArrayList<>();
        List<MusicCollection> collections = new ArrayList<>();
        Set<String> seenTracks = new HashSet<>();
        Set<String> seenCollections = new HashSet<>();
        for (JSONObject renderer : renderers) {
            String titleBrowseId = findTitleBrowseId(renderer);
            if (titleBrowseId != null && !titleBrowseId.isEmpty()) {
                MusicCollection collection = parseCollection(renderer, titleBrowseId);
                if (collection != null && seenCollections.add(collection.key())) {
                    collections.add(collection);
                }
            } else {
                MusicTrack track = parseTrack(renderer);
                if (track != null && seenTracks.add(track.id)) tracks.add(track);
            }
            if (tracks.size() >= limit && collections.size() >= limit) break;
        }
        return new CatalogResults(tracks, collections);
    }

    private static MusicCollection parseCollection(JSONObject renderer, String browseId) {
        String type;
        if (browseId.startsWith("MPRE")) type = "album";
        else if (browseId.startsWith("UC") || browseId.startsWith("MPLA")) type = "artist";
        else if (browseId.startsWith("VL") || browseId.startsWith("PL")
                || browseId.startsWith("RD") || browseId.startsWith("VM")) type = "playlist";
        else return null;

        JSONArray columns = renderer.optJSONArray("flexColumns");
        List<String> titleRuns = columnRuns(columns, 0);
        List<String> subtitleRuns = columnRuns(columns, 1);
        String title = titleRuns.isEmpty() ? findString(renderer, "title") : titleRuns.get(0);
        if (title == null || title.trim().isEmpty()) return null;
        StringBuilder subtitle = new StringBuilder();
        for (String part : subtitleRuns) {
            if (part == null || part.trim().isEmpty()) continue;
            if (subtitle.length() > 0) subtitle.append(" · ");
            subtitle.append(part.trim());
        }
        String artwork = findArtwork(renderer);
        String sourceUrl;
        if ("playlist".equals(type)) {
            String playlistId = browseId.startsWith("VL") ? browseId.substring(2) : browseId;
            sourceUrl = "https://music.youtube.com/playlist?list=" + playlistId;
        } else {
            sourceUrl = "https://music.youtube.com/browse/" + browseId;
        }
        return new MusicCollection(browseId, title, subtitle.toString(), artwork, type, sourceUrl);
    }

    private static String findTitleBrowseId(JSONObject renderer) {
        JSONArray columns = renderer.optJSONArray("flexColumns");
        if (columns != null && columns.length() > 0) {
            JSONObject column = columns.optJSONObject(0);
            JSONObject flex = column == null ? null
                    : column.optJSONObject("musicResponsiveListItemFlexColumnRenderer");
            JSONObject text = flex == null ? null : flex.optJSONObject("text");
            JSONArray runs = text == null ? null : text.optJSONArray("runs");
            if (runs != null && runs.length() > 0) {
                JSONObject run = runs.optJSONObject(0);
                JSONObject endpoint = run == null ? null : run.optJSONObject("navigationEndpoint");
                JSONObject browse = endpoint == null ? null : endpoint.optJSONObject("browseEndpoint");
                String id = browse == null ? "" : browse.optString("browseId", "");
                if (!id.isEmpty()) return id;
            }
        }
        JSONObject title = renderer.optJSONObject("title");
        JSONArray runs = title == null ? null : title.optJSONArray("runs");
        if (runs != null && runs.length() > 0) {
            JSONObject run = runs.optJSONObject(0);
            JSONObject endpoint = run == null ? null : run.optJSONObject("navigationEndpoint");
            JSONObject browse = endpoint == null ? null : endpoint.optJSONObject("browseEndpoint");
            String id = browse == null ? "" : browse.optString("browseId", "");
            if (!id.isEmpty()) return id;
        }
        return null;
    }

    private static List<MusicTrack> parseTracks(JSONObject root, int limit) {
        List<JSONObject> renderers = new ArrayList<>();
        collectRenderers(root, renderers);
        List<MusicTrack> tracks = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (JSONObject renderer : renderers) {
            MusicTrack track = parseTrack(renderer);
            if (track != null && seen.add(track.id)) {
                tracks.add(track);
                if (tracks.size() >= limit) break;
            }
        }
        return tracks;
    }

    private static void collectRenderers(Object node, List<JSONObject> output) {
        if (node instanceof JSONObject) {
            JSONObject object = (JSONObject) node;
            JSONObject renderer = object.optJSONObject("musicResponsiveListItemRenderer");
            if (renderer != null) output.add(renderer);
            java.util.Iterator<String> keys = object.keys();
            while (keys.hasNext()) collectRenderers(object.opt(keys.next()), output);
        } else if (node instanceof JSONArray) {
            JSONArray array = (JSONArray) node;
            for (int i = 0; i < array.length(); i++) collectRenderers(array.opt(i), output);
        }
    }

    private static MusicTrack parseTrack(JSONObject renderer) {
        JSONObject itemData = renderer.optJSONObject("playlistItemData");
        String id = itemData == null ? "" : itemData.optString("videoId", "");
        if (id.isEmpty()) id = findString(renderer, "videoId");
        if (id == null || !id.matches("[A-Za-z0-9_-]{11}")) return null;

        JSONArray columns = renderer.optJSONArray("flexColumns");
        List<String> titleRuns = columnRuns(columns, 0);
        List<String> subtitleRuns = columnRuns(columns, 1);
        String title = titleRuns.isEmpty() ? findString(renderer, "title") : titleRuns.get(0);
        if (title == null || title.trim().isEmpty()) return null;

        List<String> meaningful = new ArrayList<>();
        String durationText = "";
        for (String value : subtitleRuns) {
            String item = value == null ? "" : value.trim();
            if (item.isEmpty() || "•".equals(item) || "·".equals(item)) continue;
            if (DURATION_PATTERN.matcher(item).matches()) durationText = item;
            else meaningful.add(item);
        }
        String artist = meaningful.isEmpty() ? "YouTube Music" : meaningful.get(0);
        String album = meaningful.size() > 1 ? meaningful.get(1) : "";
        long duration = parseDuration(durationText);
        String artwork = findArtwork(renderer);
        String sourceUrl = "https://music.youtube.com/watch?v=" + id;
        return new MusicTrack(id, title, artist, album, artwork, "",
                "youtube_music", sourceUrl, duration, false);
    }

    private static List<String> columnRuns(JSONArray columns, int index) {
        List<String> values = new ArrayList<>();
        if (columns == null || index >= columns.length()) return values;
        JSONObject column = columns.optJSONObject(index);
        if (column == null) return values;
        JSONObject flex = column.optJSONObject("musicResponsiveListItemFlexColumnRenderer");
        if (flex == null) return values;
        JSONObject text = flex.optJSONObject("text");
        if (text == null) return values;
        JSONArray runs = text.optJSONArray("runs");
        if (runs == null) return values;
        for (int i = 0; i < runs.length(); i++) {
            JSONObject run = runs.optJSONObject(i);
            if (run != null) {
                String value = run.optString("text", "").trim();
                if (!value.isEmpty()) values.add(value);
            }
        }
        return values;
    }

    private static String findArtwork(Object node) {
        if (node instanceof JSONObject) {
            JSONObject object = (JSONObject) node;
            JSONArray thumbnails = object.optJSONArray("thumbnails");
            if (thumbnails != null) {
                String best = "";
                for (int i = 0; i < thumbnails.length(); i++) {
                    JSONObject thumbnail = thumbnails.optJSONObject(i);
                    if (thumbnail != null) {
                        String url = thumbnail.optString("url", "");
                        if (url.startsWith("https://")) best = url;
                    }
                }
                if (!best.isEmpty()) return best.replaceAll("=w\\d+-h\\d+", "=w544-h544");
            }
            java.util.Iterator<String> keys = object.keys();
            while (keys.hasNext()) {
                String result = findArtwork(object.opt(keys.next()));
                if (!result.isEmpty()) return result;
            }
        } else if (node instanceof JSONArray) {
            JSONArray array = (JSONArray) node;
            for (int i = 0; i < array.length(); i++) {
                String result = findArtwork(array.opt(i));
                if (!result.isEmpty()) return result;
            }
        }
        return "";
    }

    private static String findString(Object node, String key) {
        if (node instanceof JSONObject) {
            JSONObject object = (JSONObject) node;
            String value = object.optString(key, "");
            if (!value.isEmpty() && !"null".equals(value)) return value;
            java.util.Iterator<String> keys = object.keys();
            while (keys.hasNext()) {
                String result = findString(object.opt(keys.next()), key);
                if (result != null) return result;
            }
        } else if (node instanceof JSONArray) {
            JSONArray array = (JSONArray) node;
            for (int i = 0; i < array.length(); i++) {
                String result = findString(array.opt(i), key);
                if (result != null) return result;
            }
        }
        return null;
    }

    private static long parseDuration(String value) {
        if (value == null || value.isEmpty()) return 0L;
        String[] parts = value.split(":");
        try {
            long seconds = 0L;
            for (String part : parts) seconds = seconds * 60L + Long.parseLong(part);
            return seconds * 1000L;
        } catch (Exception ignored) {
            return 0L;
        }
    }

    private static String readLimited(InputStream input) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int count;
        while ((count = input.read(buffer)) != -1) {
            output.write(buffer, 0, count);
            if (output.size() > MAX_BODY_CHARS) throw new IOException("Response too large");
        }
        return output.toString(StandardCharsets.UTF_8.name());
    }
}
