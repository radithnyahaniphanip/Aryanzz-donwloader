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
    private static final String TAG = "ARYANZZMusic";
    private static final int MAX_RESPONSE_CHARS = 2_000_000;
    private static final int CONNECT_TIMEOUT_MS = 12_000;
    private static final int READ_TIMEOUT_MS = 18_000;

    private static final String[] DISCOVERY_HOSTS = {
            "https://api.audius.co/v1",
            "https://discoveryprovider.audius.co/v1"
    };

    private AudiusSource() {
    }

    public static List<MusicTrack> fetch(String path) {
        String separator = path.contains("?") ? "&" : "?";
        String suffix = separator + "app_name=ARYANZZMusic";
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
                if (!tracks.isEmpty()) return tracks;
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
        return new ArrayList<>();
    }

    private static String httpGet(String address) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
        connection.setReadTimeout(READ_TIMEOUT_MS);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Accept", "application/json,text/plain,*/*");
        connection.setRequestProperty("User-Agent", "ARYANZZMusic/1.0");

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
