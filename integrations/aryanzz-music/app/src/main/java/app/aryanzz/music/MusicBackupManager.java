package app.aryanzz.music;

import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Exports and restores app-private preferences without moving credentials or consent grants. */
public final class MusicBackupManager {
    private static final String FORMAT = "aryanzz-music-backup";
    private static final int SCHEMA_VERSION = 1;
    private static final int MAX_BACKUP_BYTES = 16 * 1024 * 1024;

    private MusicBackupManager() {}

    public static void exportBackup(SharedPreferences preferences, OutputStream output)
            throws IOException {
        if (preferences == null || output == null) {
            throw new IOException("Tujuan cadangan tidak tersedia.");
        }

        JSONObject root = new JSONObject();
        JSONObject values = new JSONObject();
        try {
            for (Map.Entry<String, ?> entry : preferences.getAll().entrySet()) {
                String key = entry.getKey();
                if (isSensitiveKey(key)) continue;
                JSONObject encoded = encode(entry.getValue());
                if (encoded != null) values.put(key, encoded);
            }
            root.put("format", FORMAT);
            root.put("schemaVersion", SCHEMA_VERSION);
            root.put("createdAt", System.currentTimeMillis());
            root.put("preferences", values);
            output.write(root.toString(2).getBytes(StandardCharsets.UTF_8));
            output.flush();
        } catch (JSONException error) {
            throw new IOException("Data aplikasi tidak dapat disiapkan untuk cadangan.", error);
        }
    }

    public static void importBackup(SharedPreferences preferences, InputStream input)
            throws IOException {
        if (preferences == null || input == null) {
            throw new IOException("File cadangan tidak dapat dibaca.");
        }

        byte[] bytes = readBounded(input);
        final JSONObject root;
        try {
            root = new JSONObject(new String(bytes, StandardCharsets.UTF_8));
        } catch (JSONException error) {
            throw new IOException("Format file cadangan tidak valid.", error);
        }

        if (!FORMAT.equals(root.optString("format", ""))) {
            throw new IOException("File ini bukan cadangan ARYANZZ Music.");
        }
        if (root.optInt("schemaVersion", -1) != SCHEMA_VERSION) {
            throw new IOException("Versi format cadangan tidak didukung.");
        }

        JSONObject values = root.optJSONObject("preferences");
        if (values == null) {
            throw new IOException("Data cadangan tidak lengkap.");
        }

        SharedPreferences.Editor editor = preferences.edit();
        for (String existingKey : preferences.getAll().keySet()) {
            if (!isSensitiveKey(existingKey) && !values.has(existingKey)) {
                editor.remove(existingKey);
            }
        }

        JSONArray keys = values.names();
        if (keys == null) throw new IOException("Cadangan tidak berisi data.");
        try {
            for (int i = 0; i < keys.length(); i++) {
                String key = keys.getString(i);
                if (isSensitiveKey(key)) continue;
                JSONObject item = values.optJSONObject(key);
                if (item == null) throw new IOException("Entri cadangan tidak valid.");
                applyValue(editor, key, item);
            }
        } catch (JSONException error) {
            throw new IOException("Isi file cadangan tidak valid.", error);
        }

        if (!editor.commit()) {
            throw new IOException("Data cadangan gagal disimpan ke perangkat.");
        }
    }

    private static JSONObject encode(Object value) throws JSONException, IOException {
        JSONObject item = new JSONObject();
        if (value instanceof String) {
            item.put("type", "string");
            item.put("value", value);
        } else if (value instanceof Boolean) {
            item.put("type", "boolean");
            item.put("value", value);
        } else if (value instanceof Integer) {
            item.put("type", "integer");
            item.put("value", value);
        } else if (value instanceof Long) {
            item.put("type", "long");
            item.put("value", value);
        } else if (value instanceof Float) {
            item.put("type", "float");
            item.put("value", value);
        } else if (value instanceof Set<?>) {
            JSONArray strings = new JSONArray();
            for (Object member : (Set<?>) value) {
                if (!(member instanceof String)) {
                    throw new IOException("Tipe data pengaturan tidak didukung.");
                }
                strings.put(member);
            }
            item.put("type", "string_set");
            item.put("value", strings);
        } else {
            return null;
        }
        return item;
    }

    private static void applyValue(SharedPreferences.Editor editor, String key, JSONObject item)
            throws JSONException, IOException {
        String type = item.optString("type", "");
        switch (type) {
            case "string":
                editor.putString(key, item.getString("value"));
                break;
            case "boolean":
                editor.putBoolean(key, item.getBoolean("value"));
                break;
            case "integer":
                editor.putInt(key, item.getInt("value"));
                break;
            case "long":
                editor.putLong(key, item.getLong("value"));
                break;
            case "float":
                editor.putFloat(key, (float) item.getDouble("value"));
                break;
            case "string_set":
                JSONArray array = item.getJSONArray("value");
                Set<String> strings = new HashSet<>();
                for (int i = 0; i < array.length(); i++) {
                    strings.add(array.getString(i));
                }
                editor.putStringSet(key, strings);
                break;
            default:
                throw new IOException("Jenis data cadangan tidak dikenal.");
        }
    }

    private static byte[] readBounded(InputStream input) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int total = 0;
        int count;
        while ((count = input.read(buffer)) != -1) {
            total += count;
            if (total > MAX_BACKUP_BYTES) {
                throw new IOException("File cadangan terlalu besar (maksimum 16 MB).");
            }
            output.write(buffer, 0, count);
        }
        if (total == 0) throw new IOException("File cadangan kosong.");
        return output.toByteArray();
    }

    private static boolean isSensitiveKey(String key) {
        if (key == null) return true;
        String value = key.toLowerCase(Locale.ROOT);
        return value.contains("token")
                || value.contains("secret")
                || value.contains("password")
                || value.contains("pin")
                || value.contains("credential")
                || value.contains("auth")
                || value.contains("consent")
                || value.contains("api_key")
                || value.contains("apikey")
                || value.contains("pin");
    }
}
