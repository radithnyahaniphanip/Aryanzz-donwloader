package app.aryanzz.music;

import android.icu.text.Transliterator;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/** Line-preserving translation and local-script romanization for lyrics. */
public final class LyricsTransformSource {
    private static final String TRANSLATE_ENDPOINT =
            BuildConfig.MUSIC_API_BASE_URL + "/api/i18n/translate";
    private static final int MAX_BATCH_LINES = 8;
    private static final int MAX_LINE_CHARS = 400;
    private static final int MAX_BATCH_CHARS = 1800;
    private static final int MAX_RESPONSE_CHARS = 16000;

    private LyricsTransformSource() {}

    public static List<String> romanize(List<String> lines) throws IOException {
        if (lines == null || lines.isEmpty()) return Collections.emptyList();
        final Transliterator transliterator;
        try {
            transliterator = Transliterator.getInstance("Any-Latin");
        } catch (RuntimeException error) {
            throw new IOException("Mesin romanisasi tidak tersedia pada perangkat ini.", error);
        }
        List<String> result = new ArrayList<>(lines.size());
        for (String line : lines) {
            String value = line == null ? "" : line;
            try {
                result.add(transliterator.transliterate(value));
            } catch (RuntimeException error) {
                throw new IOException("Baris lirik tidak dapat diromanisasi.", error);
            }
        }
        return result;
    }

    public static List<String> translate(List<String> lines, String targetLanguage)
            throws IOException {
        if (lines == null || lines.isEmpty()) return Collections.emptyList();
        String language = targetLanguage == null ? "" : targetLanguage.trim().toLowerCase(Locale.ROOT);
        if (!isSupportedLanguage(language)) {
            throw new IOException("Bahasa tujuan terjemahan tidak didukung.");
        }

        List<String> result = new ArrayList<>(Collections.nCopies(lines.size(), ""));
        List<Integer> pending = new ArrayList<>();
        java.util.Map<String, List<Integer>> occurrences = new java.util.LinkedHashMap<>();
        for (int i = 0; i < lines.size(); i++) {
            String line = lines.get(i) == null ? "" : lines.get(i).trim();
            if (line.isEmpty()) continue;
            if (line.length() > MAX_LINE_CHARS) {
                throw new IOException("Ada baris lirik lebih dari 400 karakter; terjemahan dibatalkan agar susunan baris tetap akurat.");
            }
            List<Integer> indexes = occurrences.get(line);
            if (indexes == null) {
                indexes = new ArrayList<>();
                occurrences.put(line, indexes);
                pending.add(i);
            }
            indexes.add(i);
        }

        int cursor = 0;
        while (cursor < pending.size()) {
            JSONArray texts = new JSONArray();
            List<Integer> batchIndexes = new ArrayList<>();
            int chars = 0;
            while (cursor < pending.size() && batchIndexes.size() < MAX_BATCH_LINES) {
                int sourceIndex = pending.get(cursor);
                String line = lines.get(sourceIndex).trim();
                if (!batchIndexes.isEmpty() && chars + line.length() > MAX_BATCH_CHARS) break;
                texts.put(line);
                batchIndexes.add(sourceIndex);
                chars += line.length();
                cursor++;
            }
            if (Thread.currentThread().isInterrupted()) throw new java.io.InterruptedIOException("Terjemahan dibatalkan.");
            JSONArray translated = translateBatch(language, texts);
            if (translated.length() != batchIndexes.size()) {
                throw new IOException("Jumlah baris hasil terjemahan tidak sesuai dengan lirik asli.");
            }
            for (int i = 0; i < batchIndexes.size(); i++) {
                String value = translated.optString(i, "").trim();
                if (value.isEmpty()) throw new IOException("Layanan terjemahan mengembalikan baris kosong.");
                for (int index : occurrences.get(lines.get(batchIndexes.get(i)).trim())) {
                    result.set(index, value);
                }
            }
        }
        return result;
    }

    private static JSONArray translateBatch(String language, JSONArray texts) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(TRANSLATE_ENDPOINT).openConnection();
        connection.setRequestMethod("POST");
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(65000);
        connection.setDoOutput(true);
        connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", BuildConfig.VELORA_LIRAVA_PREVIEW ? "Velora/2.0 (lyrics translation)" : "ARYANZZMusic/2.2 (lyrics translation)");

        JSONObject payload = new JSONObject();
        try {
            payload.put("to", language);
            payload.put("texts", texts);
            byte[] bytes = payload.toString().getBytes(StandardCharsets.UTF_8);
            connection.setFixedLengthStreamingMode(bytes.length);
            try (OutputStream output = connection.getOutputStream()) {
                output.write(bytes);
                output.flush();
            }

            int status = connection.getResponseCode();
            InputStream stream = status >= 200 && status < 300
                    ? connection.getInputStream() : connection.getErrorStream();
            if (stream == null) throw new IOException("Layanan terjemahan tidak memberikan respons.");
            StringBuilder body = new StringBuilder();
            try (InputStream input = stream;
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line);
                    if (body.length() > MAX_RESPONSE_CHARS) {
                        throw new IOException("Respons terjemahan terlalu besar.");
                    }
                }
            }
            JSONObject response = new JSONObject(body.toString());
            if (status < 200 || status >= 300 || !response.optBoolean("ok", false)) {
                String message = response.optString("error",
                        "Layanan terjemahan gratis sedang tidak tersedia.");
                throw new IOException(message);
            }
            JSONArray translations = response.optJSONArray("translations");
            if (translations == null) throw new IOException("Format hasil terjemahan tidak valid.");
            return translations;
        } catch (org.json.JSONException error) {
            throw new IOException("Permintaan terjemahan tidak valid.", error);
        } finally {
            connection.disconnect();
        }
    }

    private static boolean isSupportedLanguage(String language) {
        switch (language) {
            case "id": case "en": case "ms": case "jv": case "su":
            case "es": case "fr": case "de": case "it": case "pt":
            case "nl": case "ja": case "ko": case "zh-cn": case "zh-tw":
            case "ar": case "hi": case "ru": case "tr": case "vi":
            case "th": case "pl": case "uk": case "sv": case "da":
            case "no": case "fi": case "cs": case "hu": case "ro":
            case "el": case "he": case "fa": case "bn": case "ta":
            case "ur": case "sw": case "fil": case "tl": case "my":
            case "km": case "lo": case "ne": case "si": case "gu":
            case "kn": case "ml": case "mr": case "pa": case "te":
            case "af": case "sq": case "am": case "az": case "be":
            case "bg": case "bs": case "ca": case "cy": case "et":
            case "eu": case "ga": case "gl": case "hr": case "hy":
            case "is": case "ka": case "kk": case "ky": case "lt":
            case "lv": case "mk": case "mn": case "mt": case "sk":
            case "sl": case "sr": case "uz": case "zu": case "as":
            case "bho": case "ceb": case "ny": case "co": case "dv":
            case "doi": case "eo": case "fy": case "gn": case "ht":
            case "ha": case "haw": case "hmn": case "ig": case "ilo":
            case "rw": case "ku": case "ckb": case "la": case "lg":
            case "mai": case "mg": case "mi": case "mni-mtei": case "or":
            case "om": case "ps": case "qu": case "sa": case "gd":
            case "nso": case "st": case "sn": case "sd": case "so":
            case "sm": case "tg": case "tt": case "ti": case "ts":
            case "tk": case "ug": case "yi": case "yo": case "xh":
            case "lus": case "twi": case "wo": case "ee":
                return true;
            default:
                return false;
        }
    }
}
