package app.aryanzz.music;

import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Audius discovery-provider adapter.
 *
 * Owns provider host fallback, response parsing and Audius-specific metadata.
 * Returned entries are still checked by the app's native-playback eligibility
 * rules before they can be queued or played.
 */
public final class AudiusSource {
    private static final String TAG = "Auralys";
    private static final int MAX_RESPONSE_CHARS = 2_000_000;
    private static final int CONNECT_TIMEOUT_MS = 12_000;
    private static final int READ_TIMEOUT_MS = 18_000;

    private static final String[] DISCOVERY_HOSTS = {
            "https://api.audius.co/v1",
            "https://discoveryprovider.audius.co/v1"
    };

    private AudiusSource() {
    }

    static final class Page {
        final List<MusicTrack> tracks;
        final int rawCount;
        final boolean success;
        Page(List<MusicTrack> tracks, int rawCount, boolean success) {
            this.tracks = tracks; this.rawCount = rawCount; this.success = success;
        }
    }

    static final class Creator {
        final String id, name, handle;
        Creator(String id, String name, String handle) {
            this.id = id; this.name = name; this.handle = handle;
        }
    }

    static String compactName(String value) {
        return MusicSearchRelevance.normalize(value).replace(" ", "");
    }

    static Creator selectCreator(JSONArray data, String query) {
        String key = compactName(query);
        if (data == null || key.length() < 2) return null;
        Creator verified = null, unique = null;
        int verifiedCount = 0, exactCount = 0;
        java.util.Set<String> seen = new java.util.HashSet<>();
        for (int i = 0; i < data.length(); i++) {
            JSONObject item = data.optJSONObject(i);
            if (item == null) continue;
            String id = item.optString("id"), name = item.optString("name").trim();
            String handle = item.optString("handle").trim();
            if (!id.matches("[A-Za-z0-9]{3,24}") || !handle.matches("[A-Za-z0-9_.~-]+")
                    || name.isEmpty() || !(key.equals(compactName(name)) || key.equals(compactName(handle)))
                    || !seen.add(id)) continue;
            Creator candidate = new Creator(id, name, handle);
            unique = candidate; exactCount++;
            if (item.optBoolean("is_verified", false)) {
                verified = candidate; verifiedCount++;
            }
        }
        if (verifiedCount == 1) return verified;
        if (verifiedCount > 1 || exactCount != 1) return null;
        // A unique unverified account is only credited by its actual public uploader.
        return unique;
    }

    static Creator findCreator(String query) throws Exception {
        String encoded = java.net.URLEncoder.encode(query.trim(), "UTF-8");
        for (String host : DISCOVERY_HOSTS) {
            if (Thread.currentThread().isInterrupted()) return null;
            try {
                String body = httpGet(host + "/users/search?query=" + encoded + "&limit=30&app_name=Velora");
                JSONArray data = new JSONObject(body).optJSONArray("data");
                if (data != null) return selectCreator(data, query);
            } catch (Exception error) { Log.w(TAG, "Audius creator directory unavailable", error); }
        }
        return null;
    }

    public static List<MusicTrack> fetch(String path) {
        return fetchInternal(path, false).tracks;
    }

    // Pagination follows raw provider positions, including filtered recordings.
    static Page fetchPage(String path) { return fetchInternal(path, true); }

    private static Page fetchInternal(String path, boolean paginated) {
        String separator = path.contains("?") ? "&" : "?";
        String suffix = separator + "app_name=" + (BuildConfig.VELORA_STANDALONE ? "Velora" : "Auralys");
        Exception lastError = null;

        for (String host : DISCOVERY_HOSTS) {
            try {
                String body = httpGet(host + path + suffix);
                JSONArray data = new JSONObject(body).optJSONArray("data");
                List<MusicTrack> tracks = new ArrayList<>();
                int returned = data == null ? 0 : data.length();

                if (data != null) {
                    for (int i = 0; i < data.length(); i++) {
                        JSONObject item = data.optJSONObject(i);
                        if (item == null) continue;

                        boolean streamable = item.optBoolean("is_streamable",
                                item.optBoolean("isStreamable", true));
                        String id = item.optString("id", item.optString("track_id", ""));
                        if (id.isEmpty() || !streamable) continue;
                        if (BuildConfig.VELORA_STANDALONE) {
                            MusicTrack licensed = parseVeloraTrack(item);
                            if (licensed == null && BuildConfig.VELORA_LIRAVA_PREVIEW) licensed = parsePublicStream(item);
                            if (licensed != null) tracks.add(licensed);
                            continue;
                        }

                        JSONObject user = item.optJSONObject("user");
                        String artist = user == null
                                ? item.optString("artist", "Audius artist")
                                : user.optString("name",
                                        user.optString("handle", "Audius artist"));

                        JSONObject art = item.optJSONObject("artwork");
                        String artwork = "";
                        if (art != null) {
                            artwork = art.optString("_480x480",
                                    art.optString("480x480", art.optString("_150x150", "")));
                        }

                        String permalink = item.optString("permalink", "");
                        String sourceUrl = permalink.startsWith("http") ? permalink
                                : permalink.startsWith("/") ? "https://audius.co" + permalink : "";

                        tracks.add(new MusicTrack(
                                id,
                                item.optString("title", "Untitled"),
                                artist,
                                item.optString("album", ""),
                                artwork,
                                "",
                                "audius",
                                sourceUrl,
                                item.optLong("duration", 0L) * 1000L,
                                item.optBoolean("downloadable",
                                        item.optBoolean("is_downloadable", false))));
                    }
                }

                Log.i(TAG, "Audius catalogue " + host + " returned " + returned
                        + " records; " + tracks.size() + " streamable tracks.");
                if ((paginated && data != null) || !tracks.isEmpty())
                    return new Page(tracks, returned, true);
            } catch (Exception error) {
                lastError = error;
                Log.w(TAG, "Audius catalogue request failed for " + host, error);
            }
        }

        if (lastError != null) {
            Log.w(TAG, "Audius discovery hosts returned no playable catalogue results.", lastError);
        } else {
            Log.i(TAG, "Audius discovery hosts returned no playable catalogue results.");
        }
        return new Page(new ArrayList<>(), 0, false);
    }

    /** Public, explicitly licensed recordings only. Never requests gated access or a preview clip. */
    static MusicTrack parseVeloraTrack(JSONObject item) {
        if (item == null || !item.optBoolean("is_streamable", item.optBoolean("isStreamable", true))
                || item.optBoolean("is_stream_gated", item.optBoolean("isStreamGated", false))
                || item.optBoolean("is_unlisted", item.optBoolean("isUnlisted", false))
                || item.optBoolean("is_private", false)
                || item.optBoolean("is_delete", false)
                || "podcast".equalsIgnoreCase(item.optString("genre", ""))) return null;
        JSONObject allowed = item.optJSONObject("stream_conditions");
        JSONArray restrictedKeys = item.optJSONArray("allowed_api_keys");
        if ((allowed != null && allowed.length() > 0)
                || (restrictedKeys != null && restrictedKeys.length() > 0)) return null;

        JSONObject user = item.optJSONObject("user");
        if (user == null) return null;
        String artist = user.optString("name", "").trim();
        String title = item.optString("title", "").trim();
        if (VeloraFullTrackPolicy.isClip(title) || VeloraFullTrackPolicy.isUnreliableUpload(title,artist)) return null;
        String id = item.optString("id", "");
        String path = item.optString("permalink", "");
        long duration = item.optLong("duration", 0L);
        String declaredLicense = item.optString("license", "");
        // This single exact creator recording is published by Pamela Yuen at:
        // https://freemusicarchive.org/music/pamela-yuen/cinematic-orchestral-hybrid/our-feet-will-have-wings/
        // FMA and the matching Audius creator page both state CC BY. The
        // Audius API emits the display label rather than the CC license URL.
        final boolean reviewedCreatorRecording = "4gd4y".equals(id)
                && "mvdzv".equals(user.optString("id", ""))
                && "pamelayuen".equals(user.optString("handle", ""))
                && "Pamela Yuen".equals(artist)
                && "Our Feet Will Have Wings".equals(title)
                && "/pamelayuen/our-feet-will-have-wings".equals(path)
                && duration == 224L
                && item.optBoolean("is_streamable", false)
                && !item.optBoolean("is_stream_gated", true)
                && !item.optBoolean("is_unlisted", true)
                && "Attribution CC BY".equals(declaredLicense);
        if (!user.optBoolean("is_verified", false) && !reviewedCreatorRecording) return null;
        String licenseUrl = reviewedCreatorRecording
                ? "https://creativecommons.org/licenses/by/4.0/"
                : OpenverseMusicContract.reusableLicenseUrl(declaredLicense);
        if(item.optBoolean("is_cover",false)&&(!user.optBoolean("is_verified",false)
                ||!VeloraTitleDirectory.explicitCoverLabel(title)||licenseUrl.isEmpty()))return null;
        if (licenseUrl.isEmpty() || !id.matches("[A-Za-z0-9]{3,24}")
                || !path.matches("/[A-Za-z0-9_.~-]+/[A-Za-z0-9_.~%/-]+")
                || artist.isEmpty() || title.isEmpty() || duration <= 0 || duration > 86400) return null;
        String site = "https://audius.co" + path;
        JSONObject art = item.optJSONObject("artwork");
        String artwork = chooseArtwork(art);
        String label = licenseUrl.contains("/publicdomain/zero/") ? "CC0"
                : licenseUrl.contains("/publicdomain/mark/") ? "Public Domain Mark"
                : licenseUrl.contains("/by-sa/") ? "CC BY-SA" : "CC BY";
        return new MusicTrack(id, title, artist, item.optString("album", ""),
                artwork, "", "audius", site, duration * 1000L, false, "Audius", label, licenseUrl,
                title + " · " + artist + " · " + site + " · " + licenseUrl,discoveryEvidence(item),VeloraReleaseFeed.releaseTime(item));
    }

    // Audius's Open Music License allows creator-authorized public streaming via its API.
    // It does not authorize infringing uploads, bypassing artist restrictions or offline copies.
    static final String OPEN_MUSIC_LICENSE_URL = "https://openaudiofoundation.org/open-music-license.pdf";
    static final String PUBLIC_STREAM = "Streaming publik Audius (bukan lisensi unduh)";

    static MusicTrack parsePublicStream(JSONObject item) {
        if (item == null || !item.optBoolean("is_streamable", item.optBoolean("isStreamable", false))
                || item.optBoolean("is_stream_gated", item.optBoolean("isStreamGated", false))
                || item.optBoolean("is_unlisted", item.optBoolean("isUnlisted", false))
                || item.optBoolean("is_private", false) || item.optBoolean("is_delete", false)
                || item.optBoolean("is_cover", false)
                || "podcast".equalsIgnoreCase(item.optString("genre", ""))) return null;
        JSONObject conditions = item.optJSONObject("stream_conditions");
        JSONArray keys = item.optJSONArray("allowed_api_keys");
        JSONArray authorities = item.optJSONArray("access_authorities");
        if (authorities == null) authorities = item.optJSONArray("accessAuthorities");
        if ((conditions != null && conditions.length() > 0) || (keys != null && keys.length() > 0)
                || (authorities != null && authorities.length() > 0)
                || !item.optBoolean("is_api_accessible", item.optBoolean("isApiAccessible", true))) return null;
        JSONObject user = item.optJSONObject("user");
        if (user == null) return null;
        String artist = user.optString("name", "").trim();
        String title = item.optString("title", "").trim();
        if (VeloraFullTrackPolicy.isClip(title) || VeloraFullTrackPolicy.isUnreliableUpload(title,artist)) return null;
        String id = item.optString("id", "");
        String path = item.optString("permalink", "");
        long duration = item.optLong("duration", 0L);
        if (artist.isEmpty() || title.isEmpty() || duration <= 0 || duration > 86400
                || !id.matches("[A-Za-z0-9]{3,24}")
                || !path.matches("/[A-Za-z0-9_.~-]+/[A-Za-z0-9_.~%/-]+")) return null;
        String site = "https://audius.co" + path;
        JSONObject art = item.optJSONObject("artwork");
        String cover = chooseArtwork(art);
        return new MusicTrack(id,title,artist,item.optString("album",""),cover,"","audius",
                site,duration*1000L,false,"Audius",PUBLIC_STREAM,"",
                title+" · "+artist+" · "+site+" · Audius Open Music License · "+OPEN_MUSIC_LICENSE_URL,discoveryEvidence(item),VeloraReleaseFeed.releaseTime(item));
    }

    static String discoveryEvidence(JSONObject item) {
        if(item==null)return "";
        JSONObject user=item.optJSONObject("user");
        // Country/language tags are creator labels, not inferred from a display name.
        // Use them only for a verified creator's broad discovery, not exact-title identity.
        if(user==null||!user.optBoolean("is_verified",false))return "";
        String tags=item.optString("tags",""), genre=item.optString("genre","");
        if(tags.length()>400)tags=tags.substring(0,400);
        if(genre.length()>80)genre=genre.substring(0,80);
        return MusicSearchRelevance.normalize(tags+" "+genre);
    }

    static String chooseArtwork(JSONObject artwork) {
        if (artwork == null) return "";
        String primary = artwork.optString("480x480", artwork.optString("_480x480", ""));
        if (isSafeArtwork(primary)) return primary;
        // Use only an official response's mirror, retaining the identical content CID.
        try {
            java.net.URI origin = new java.net.URI(primary);
            if (!"https".equals(origin.getScheme()) || origin.getRawUserInfo() != null
                    || origin.getPort() != -1 || origin.getRawQuery() != null
                    || origin.getRawFragment() != null || origin.getPath() == null
                    || !origin.getPath().matches("/content/[a-z0-9]{20,120}/480x480\\.(?:jpg|png|webp)")) return "";
            JSONArray mirrors = artwork.optJSONArray("mirrors");
            if (mirrors != null) for (int i=0;i<mirrors.length();i++) {
                java.net.URI mirror = new java.net.URI(mirrors.optString(i));
                if (!"https".equals(mirror.getScheme()) || mirror.getRawUserInfo() != null
                        || mirror.getPort() != -1 || mirror.getRawQuery() != null
                        || mirror.getRawFragment() != null || mirror.getHost() == null
                        || !(mirror.getPath().isEmpty() || "/".equals(mirror.getPath()))) continue;
                String candidate = "https://" + mirror.getHost() + origin.getPath();
                if (isSafeArtwork(candidate)) return candidate;
            }
        } catch (Exception ignored) {}
        return "";
    }

    // Artwork delivered by the official Audius API for the exact same recording.
    static boolean isSafeArtwork(String address) {
        try {
            java.net.URI uri = new java.net.URI(address);
            String host = uri.getHost();
            return "https".equalsIgnoreCase(uri.getScheme()) && host != null
                    && (host.matches("audius[-a-z0-9]*\\.figment\\.io")
                        || host.matches("val[0-9]{3}\\.open-audio-validator\\.com")
                        || host.matches("audius-creator-[0-9]+\\.theblueprint\\.xyz")
                        || host.equals("v.monophonic.digital") || host.equals("creatornode.audius.co"))
                    && uri.getPort() == -1 && uri.getRawUserInfo() == null
                    && uri.getRawQuery() == null && uri.getRawFragment() == null
                    && uri.getPath().matches("/content/[a-z0-9]{20,120}/(?:150x150|480x480|1000x1000)\\.(?:jpg|png|webp)");
        } catch (Exception error) { return false; }
    }

    static boolean isPublicStream(MusicTrack track) {
        return track != null && "audius".equals(track.source) && "Audius".equals(track.provider)
                && PUBLIC_STREAM.equals(track.license) && track.licenseUrl.isEmpty()
                && !track.downloadable && track.durationMs > 0 && track.durationMs <= 86400000L
                && track.id.matches("[A-Za-z0-9]{3,24}")
                && track.sourceUrl.matches("https://audius\\.co/[A-Za-z0-9_.~-]+/[A-Za-z0-9_.~%/-]+");
    }

    private static String httpGet(String address) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(BuildConfig.VELORA_STANDALONE ? 4000 : CONNECT_TIMEOUT_MS);
        connection.setReadTimeout(BuildConfig.VELORA_STANDALONE ? 5000 : READ_TIMEOUT_MS);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Accept", "application/json,text/plain,*/*");
        connection.setRequestProperty("User-Agent", BuildConfig.VELORA_STANDALONE ? "Velora/1.0" : "Auralys/1.0");

        try (InputStream input = connection.getInputStream();
             BufferedReader reader = new BufferedReader(
                     new InputStreamReader(input, StandardCharsets.UTF_8))) {
            StringBuilder body = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                body.append(line);
                if (body.length() > MAX_RESPONSE_CHARS) {
                    throw new IllegalStateException("Response too large");
                }
            }
            return body.toString();
        } finally {
            connection.disconnect();
        }
    }
}
