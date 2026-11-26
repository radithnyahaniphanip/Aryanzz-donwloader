package app.aryanzz.tube;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.inputmethod.InputMethodManager;
import android.content.Context;
import android.widget.EditText;
import android.text.TextWatcher;
import android.text.Editable;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class WatchPartyActivity extends Activity {
    private static final String API = "https://aryanzz-donwloader.aryanz.workers.dev/api/tube/nobar";
    private static final String PREFS = "aryanzz_tube_preferences";
    private static final int BG = Color.rgb(8, 13, 23);
    private static final int CARD = Color.rgb(17, 28, 46);
    private static final int LINE = Color.rgb(40, 59, 85);
    private static final int TEXT = Color.rgb(242, 247, 255);
    private static final int MUTED = Color.rgb(157, 174, 198);
    private static final int ACCENT = Color.rgb(139, 92, 246);

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private SharedPreferences prefs;
    private LinearLayout body;
    private ScrollView scroll;
    private String episodeUrl = "";
    private String episodeTitle = "Episode";
    private String seriesTitle = "Donghua";
    private String roomCode = "";
    private JSONObject currentRoom;
    private JSONArray messages = new JSONArray();
    private boolean busy = false;
    private boolean roomScreen = false;
    private String chatDraft = "";
    private EditText chatInput;

    private final Runnable pollTask = new Runnable() {
        @Override public void run() {
            if (roomCode.isEmpty() || isFinishing()) return;
            heartbeatAndRefresh();
            main.postDelayed(this, 6000);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        ensureDeviceToken();
        episodeUrl = value(getIntent().getStringExtra("episode_url"));
        episodeTitle = value(getIntent().getStringExtra("episode_title"));
        seriesTitle = value(getIntent().getStringExtra("series_title"));
        roomCode = value(getIntent().getStringExtra("room_code")).toUpperCase(java.util.Locale.ROOT);
        if (episodeTitle.isEmpty()) episodeTitle = "Episode";
        if (seriesTitle.isEmpty()) seriesTitle = "Donghua";
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(Color.BLACK);
        buildShell();
        if (!roomCode.isEmpty()) joinRoom(roomCode, false);
        else loadRooms();
    }

    private void buildShell() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BG);

        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(dp(12), dp(6), dp(12), dp(6));
        toolbar.setBackgroundColor(CARD);
        TextView back = text("‹", 30, TEXT, true);
        back.setGravity(Gravity.CENTER);
        back.setOnClickListener(v -> finish());
        toolbar.addView(back, size(42, 44));
        TextView title = text("NOBAR ARYANZZ", 12, TEXT, true);
        toolbar.addView(title, new LinearLayout.LayoutParams(0, dp(44), 1));
        TextView refresh = text("↻", 24, TEXT, true);
        refresh.setGravity(Gravity.CENTER);
        refresh.setOnClickListener(v -> {
            if (roomCode.isEmpty()) loadRooms();
            else heartbeatAndRefresh();
        });
        toolbar.addView(refresh, size(42, 44));
        root.addView(toolbar, size(-1, 56));

        scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setPadding(dp(16), dp(16), dp(16), dp(28));
        scroll.addView(body);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(root);
    }

    private void loadRooms() {
        if (busy) return;
        busy = true;
        io.execute(() -> {
            JSONObject result = request("GET", "/rooms", null);
            main.post(() -> {
                busy = false;
                if (result == null || !result.optBoolean("ok", false)) {
                    renderError(result == null ? "Koneksi ke layanan Nobar gagal." : result.optString("error", "Room belum dapat dimuat."));
                    return;
                }
                renderRoomList(result.optJSONArray("rooms"));
            });
        });
    }

    private void renderRoomList(JSONArray rooms) {
        roomScreen = false;
        chatInput = null;
        body.removeAllViews();
        LinearLayout hero = panel();
        GradientDrawable heroBg = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[]{Color.rgb(56, 35, 104), CARD});
        heroBg.setCornerRadius(dp(20));
        hero.setBackground(heroBg);
        hero.addView(text("◉  NOBAR SPACE", 12, ACCENT, true), lp(-1, 24));
        hero.addView(text("Nonton bareng", 24, TEXT, true), lp(-1, 36));
        hero.addView(text((rooms == null ? 0 : rooms.length()) + " room tersedia", 12, MUTED, false), lp(-1, 24));
        body.addView(hero, lp(-1, -2));
        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.VERTICAL);
        actions.addView(button("＋  Buat room", ACCENT, Color.WHITE, this::promptCreateRoom), lp(-1, 48));
        actions.addView(button("Gabung dengan kode", CARD, ACCENT, this::promptJoinRoom), top(lp(-1, 42), 8));
        body.addView(actions, top(lp(-1, -2), 14));
        body.addView(section("ROOM AKTIF"), top(lp(-1, -2), 20));

        if (rooms == null || rooms.length() == 0) {
            body.addView(panelText("Belum ada room aktif.", 13), top(lp(-1, -2), 8));
            return;
        }
        for (int i = 0; i < rooms.length(); i++) {
            JSONObject room = rooms.optJSONObject(i);
            if (room == null) continue;
            String code = room.optString("code");
            String name = room.optString("title", "Nobar ARYANZZ");
            String ep = room.optString("episodeTitle", "Episode");
            String state = room.optString("status", "waiting");
            int count = room.optInt("participantCount", 0);
            int max = room.optInt("maxParticipants", 8);
            LinearLayout card = panel();
            card.addView(text(name, 14, TEXT, true), lp(-1, -2));
            card.addView(text(ep, 11, MUTED, false), top(lp(-1, -2), 4));
            card.addView(text("Kode " + code + "  ·  " + count + "/" + max + " peserta  ·  " + statusLabel(state),
                    10, ACCENT, true), top(lp(-1, -2), 7));
            card.addView(button("Gabung room", ACCENT, Color.WHITE, () -> joinRoom(code, true)), top(lp(-1, 36), 9));
            body.addView(card, top(lp(-1, -2), 9));
        }
    }

    private void promptCreateRoom() {
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        EditText urlInput = field(episodeUrl, "Tautan episode resmi (HTTPS)");
        EditText titleInput = field(episodeTitle, "Judul episode");
        EditText seriesInput = field(seriesTitle, "Judul serial");
        form.addView(urlInput, lp(-1, 48));
        form.addView(titleInput, top(lp(-1, 48), 8));
        form.addView(seriesInput, top(lp(-1, 48), 8));
        new AlertDialog.Builder(this)
                .setTitle("Buat room Nobar")
                .setView(form)
                .setPositiveButton("Buat", (dialog, which) -> {
                    episodeUrl = urlInput.getText().toString().trim();
                    episodeTitle = titleInput.getText().toString().trim();
                    seriesTitle = seriesInput.getText().toString().trim();
                    createRoom();
                })
                .setNegativeButton("Batal", null)
                .show();
    }

    private void createRoom() {
        if (busy) return;
        if (episodeUrl.isEmpty()) { promptCreateRoom(); return; }
        busy = true;
        JSONObject body = new JSONObject();
        try {
            body.put("episodeUrl", episodeUrl);
            body.put("episodeTitle", episodeTitle);
            body.put("seriesTitle", seriesTitle);
            body.put("title", "Nobar · " + seriesTitle);
            body.put("displayName", displayName());
            body.put("maxParticipants", 8);
        } catch (Exception ignored) {}
        io.execute(() -> {
            JSONObject result = request("POST", "/rooms", body);
            main.post(() -> {
                busy = false;
                if (result == null || !result.optBoolean("ok", false)) {
                    toast(result == null ? "Room gagal dibuat. Periksa koneksi." : result.optString("error", "Room gagal dibuat."));
                    return;
                }
                acceptRoom(result);
                toast("Room berhasil dibuat.");
            });
        });
    }

    private void promptJoinRoom() {
        EditText code = field("", "Masukkan 6 karakter kode room");
        code.setSingleLine(true);
        new AlertDialog.Builder(this)
                .setTitle("Gabung Nobar")
                .setView(code)
                .setPositiveButton("Gabung", (dialog, which) -> joinRoom(code.getText().toString().trim().toUpperCase(java.util.Locale.ROOT), true))
                .setNegativeButton("Batal", null)
                .show();
    }

    private void joinRoom(String code, boolean showToast) {
        if (busy) return;
        if (code == null || !code.matches("[A-F0-9]{6}")) {
            if (showToast) toast("Kode room harus 6 karakter.");
            loadRooms();
            return;
        }
        busy = true;
        JSONObject body = new JSONObject();
        try { body.put("code", code); body.put("displayName", displayName()); } catch (Exception ignored) {}
        io.execute(() -> {
            JSONObject result = request("POST", "/join", body);
            main.post(() -> {
                busy = false;
                if (result == null || !result.optBoolean("ok", false)) {
                    if (showToast) toast(result == null ? "Gagal bergabung." : result.optString("error", "Gagal bergabung."));
                    roomCode = "";
                    loadRooms();
                    return;
                }
                acceptRoom(result);
                if (showToast) toast("Berhasil bergabung ke room.");
            });
        });
    }

    private void acceptRoom(JSONObject result) {
        currentRoom = result.optJSONObject("room");
        if (currentRoom == null) return;
        roomCode = currentRoom.optString("code", "");
        messages = result.optJSONArray("messages");
        if (messages == null) messages = new JSONArray();
        renderRoom();
        main.removeCallbacks(pollTask);
        main.postDelayed(pollTask, 6000);
    }

    private void renderRoom() {
        roomScreen = true;
        body.removeAllViews();
        if (currentRoom == null) { loadRooms(); return; }
        String code = currentRoom.optString("code", roomCode);
        String name = currentRoom.optString("title", "Nobar ARYANZZ");
        String ep = currentRoom.optString("episodeTitle", "Episode");
        String state = currentRoom.optString("status", "waiting");
        int count = currentRoom.optInt("participantCount", 0);
        int max = currentRoom.optInt("maxParticipants", 8);
        body.addView(text(name, 20, TEXT, true), lp(-1, -2));
        body.addView(text(ep, 12, MUTED, false), top(lp(-1, -2), 5));

        LinearLayout codeCard = panel();
        codeCard.addView(text("KODE ROOM", 10, MUTED, true), lp(-1, -2));
        TextView codeText = text(code, 30, ACCENT, true);
        codeText.setGravity(Gravity.CENTER);
        codeCard.addView(codeText, top(lp(-1, 48), 5));
        codeCard.addView(text(count + "/" + max + " peserta  ·  " + statusLabel(state), 11, MUTED, false), top(lp(-1, -2), 4));
        LinearLayout invites = new LinearLayout(this);
        invites.addView(button("Salin kode", CARD, ACCENT, () -> {
            android.content.ClipboardManager clipboard = (android.content.ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            if (clipboard != null) {
                clipboard.setPrimaryClip(android.content.ClipData.newPlainText("Kode Nobar", code));
                toast("Kode disalin");
            }
        }), new LinearLayout.LayoutParams(0, dp(42), 1));
        LinearLayout.LayoutParams shareLp = new LinearLayout.LayoutParams(0, dp(42), 1);
        shareLp.leftMargin = dp(8);
        invites.addView(button("Bagikan kode undangan", ACCENT, Color.WHITE, this::shareRoom), shareLp);
        codeCard.addView(invites, top(lp(-1, 42), 9));
        body.addView(codeCard, top(lp(-1, -2), 12));

        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.VERTICAL);
        actions.addView(button("▶  Buka episode", ACCENT, Color.WHITE, this::openEpisode), lp(-1, 40));
        if (isHost()) {
            actions.addView(button("Tandai sedang tayang", CARD, ACCENT, () -> setState("playing")), top(lp(-1, 38), 7));
            actions.addView(button("Tandai dijeda", CARD, ACCENT, () -> setState("paused")), top(lp(-1, 38), 7));
        }
        actions.addView(button(isHost() ? "Tutup room" : "Keluar room", CARD, MUTED,
                isHost() ? this::confirmCloseRoom : this::leaveRoom), top(lp(-1, 38), 7));
        body.addView(actions, top(lp(-1, -2), 10));
        body.addView(text("Sinkronisasi mengikuti dukungan player resmi. Chat tetap tersedia.", 10, MUTED, false), top(lp(-1, -2), 8));

        body.addView(section("PESERTA"), top(lp(-1, -2), 18));
        JSONArray people = currentRoom.optJSONArray("participants");
        if (people != null) {
            for (int i = 0; i < people.length(); i++) {
                JSONObject person = people.optJSONObject(i);
                if (person == null) continue;
                String personName = person.optString("name", "Penonton");
                String role = person.optString("role", "viewer");
                body.addView(panelText((role.equals("host") ? "★  " : "•  ") + personName
                        + (role.equals("host") ? " · Host" : ""), 12), top(lp(-1, -2), 5));
            }
        }

        body.addView(section("CHAT ROOM"), top(lp(-1, -2), 18));
        LinearLayout chatPanel = panel();
        if (messages != null) {
            for (int i = 0; i < messages.length(); i++) {
                JSONObject message = messages.optJSONObject(i);
                if (message == null) continue;
                chatPanel.addView(text(message.optString("sender", "Penonton") + ": "
                        + message.optString("message", ""), 11, TEXT, false), top(lp(-1, -2), 5));
            }
        }
        chatPanel.addView(text("Chat diperbarui otomatis setiap beberapa detik.", 9, MUTED, false), top(lp(-1, -2), 7));
        body.addView(chatPanel, top(lp(-1, -2), 7));
        LinearLayout composer = new LinearLayout(this);
        composer.setGravity(Gravity.CENTER_VERTICAL);
        EditText input = field(chatDraft, "Tulis pesan...");
        chatInput = input;
        input.setSingleLine(true);
        input.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {
                chatDraft = s == null ? "" : s.toString();
            }
            @Override public void afterTextChanged(Editable editable) {}
        });
        composer.addView(input, new LinearLayout.LayoutParams(0, dp(44), 1));
        composer.addView(button("Kirim", ACCENT, Color.WHITE, () -> sendChat(input.getText().toString())), top(lp(72, 40), 0));
        body.addView(composer, top(lp(-1, 48), 8));
    }

    private void heartbeatAndRefresh() {
        if (busy || roomCode.isEmpty()) return;
        busy = true;
        String code = roomCode;
        io.execute(() -> {
            JSONObject beat = new JSONObject();
            try { beat.put("code", code); } catch (Exception ignored) {}
            JSONObject heartbeat = request("POST", "/heartbeat", beat);
            JSONObject room = request("GET", "/room?code=" + code, null);
            main.post(() -> {
                busy = false;
                if (!code.equals(roomCode)) return;
                if (room == null) {
                    toast("Koneksi terputus. Mencoba kembali.");
                    return;
                }
                if (!room.optBoolean("ok", false)) {
                    main.removeCallbacks(pollTask);
                    roomCode = "";
                    currentRoom = null;
                    toast("Room sudah berakhir.");
                    loadRooms();
                    return;
                }
                currentRoom = room.optJSONObject("room");
                messages = room.optJSONArray("messages");
                if (messages == null) messages = new JSONArray();
                if (currentRoom != null && roomScreen && (chatInput == null || !chatInput.hasFocus())) renderRoom();
            });
        });
    }

    private void sendChat(String value) {
        String message = value == null ? "" : value.trim();
        if (message.isEmpty() || busy || roomCode.isEmpty()) return;
        JSONObject body = new JSONObject();
        try { body.put("code", roomCode); body.put("message", message); } catch (Exception ignored) {}
        busy = true;
        io.execute(() -> {
            JSONObject result = request("POST", "/chat", body);
            main.post(() -> {
                busy = false;
                if (result == null || !result.optBoolean("ok", false)) {
                    toast(result == null ? "Pesan gagal dikirim." : result.optString("error", "Pesan gagal dikirim."));
                    return;
                }
                chatDraft = "";
                if (chatInput != null) {
                    chatInput.setText("");
                    chatInput.clearFocus();
                    try {
                        ((InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE))
                                .hideSoftInputFromWindow(chatInput.getWindowToken(), 0);
                    } catch (Exception ignored) {}
                }
                heartbeatAndRefresh();
            });
        });
    }

    private void setState(String state) {
        if (!isHost() || busy) return;
        JSONObject body = new JSONObject();
        try { body.put("code", roomCode); body.put("status", state); body.put("positionMs", currentRoom == null ? 0 : currentRoom.optLong("positionMs", 0)); } catch (Exception ignored) {}
        busy = true;
        io.execute(() -> {
            JSONObject result = request("POST", "/state", body);
            main.post(() -> {
                busy = false;
                if (result == null || !result.optBoolean("ok", false)) {
                    toast(result == null ? "Status room gagal diperbarui." : result.optString("error", "Status room gagal diperbarui."));
                    return;
                }
                currentRoom = result.optJSONObject("room");
                renderRoom();
            });
        });
    }

    private void openEpisode() {
        if (currentRoom == null) return;
        Intent intent = new Intent(this, DonghuaActivity.class);
        intent.putExtra("url", currentRoom.optString("episodeUrl"));
        intent.putExtra("title", currentRoom.optString("episodeTitle"));
        intent.putExtra("series_title", currentRoom.optString("seriesTitle"));
        intent.putExtra("room_code", roomCode);
        startActivity(intent);
    }

    private void shareRoom() {
        if (roomCode.isEmpty()) return;
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType("text/plain");
        send.putExtra(Intent.EXTRA_TEXT, "Ayo nobar di ARYANZZ Tube! Kode room: " + roomCode);
        try { startActivity(Intent.createChooser(send, "Bagikan kode Nobar")); }
        catch (Exception e) { toast("Kode room: " + roomCode); }
    }

    private void leaveRoom() {
        if (roomCode.isEmpty() || busy) return;
        JSONObject body = new JSONObject();
        try { body.put("code", roomCode); } catch (Exception ignored) {}
        busy = true;
        io.execute(() -> {
            JSONObject result = request("POST", "/leave", body);
            main.post(() -> {
                busy = false;
                if (result == null || !result.optBoolean("ok", false)) {
                    toast(result == null ? "Gagal keluar dari room. Coba lagi." : result.optString("error", "Gagal keluar dari room."));
                    return;
                }
                main.removeCallbacks(pollTask);
                roomCode = "";
                currentRoom = null;
                roomScreen = false;
                toast("Kamu sudah keluar dari room.");
                loadRooms();
            });
        });
    }

    private void confirmCloseRoom() {
        new AlertDialog.Builder(this)
                .setTitle("Tutup room Nobar?")
                .setMessage("Semua peserta akan dikeluarkan dan room tidak bisa digunakan lagi.")
                .setPositiveButton("Tutup room", (dialog, which) -> closeRoom())
                .setNegativeButton("Batal", null)
                .show();
    }

    private void closeRoom() {
        if (roomCode.isEmpty() || busy) return;
        JSONObject body = new JSONObject();
        try { body.put("code", roomCode); } catch (Exception ignored) {}
        busy = true;
        io.execute(() -> {
            JSONObject result = request("POST", "/close", body);
            main.post(() -> {
                busy = false;
                if (result == null || !result.optBoolean("ok", false)) {
                    toast(result == null ? "Room gagal ditutup. Coba lagi." : result.optString("error", "Room gagal ditutup."));
                    return;
                }
                main.removeCallbacks(pollTask);
                roomCode = "";
                currentRoom = null;
                toast("Room berhasil ditutup.");
                loadRooms();
            });
        });
    }

    private boolean isHost() {
        return currentRoom != null && currentRoom.optBoolean("isHost", false);
    }

    private JSONObject request(String method, String path, JSONObject body) {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(API + path).openConnection();
            connection.setConnectTimeout(10000);
            connection.setReadTimeout(12000);
            connection.setRequestMethod(method);
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("Cookie", "aryanzz_device_lock=" + deviceToken());
            connection.setRequestProperty("User-Agent", "ARYANZZ-Tube-Android/1.0");
            if (body != null) {
                connection.setDoOutput(true);
                connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
                try (OutputStream out = connection.getOutputStream()) { out.write(bytes); }
            }
            int status = connection.getResponseCode();
            InputStream stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
            if (stream == null) return new JSONObject().put("ok", false).put("error", "Server tidak mengembalikan respons.");
            StringBuilder text = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) text.append(line);
            }
            JSONObject result = new JSONObject(text.toString());
            if (status >= 400 && !result.has("ok")) result.put("ok", false);
            return result;
        } catch (Exception e) {
            try { return new JSONObject().put("ok", false).put("error", e.getMessage() == null ? "Koneksi gagal." : e.getMessage()); }
            catch (Exception ignored) { return null; }
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private void ensureDeviceToken() {
        String token = prefs.getString("tube_nobar_device_lock", "");
        if (token.matches("[a-f0-9]{64}")) return;
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        StringBuilder hex = new StringBuilder();
        for (byte b : bytes) hex.append(String.format(java.util.Locale.ROOT, "%02x", b & 0xff));
        prefs.edit().putString("tube_nobar_device_lock", hex.toString()).apply();
    }

    private String deviceToken() {
        return prefs.getString("tube_nobar_device_lock", "");
    }

    private String displayName() {
        return prefs.getString("tube_display_name", "Penonton ARYANZZ");
    }

    private String statusLabel(String status) {
        if ("playing".equals(status)) return "Sedang tayang";
        if ("paused".equals(status)) return "Dijeda";
        return "Menunggu";
    }

    private void renderError(String message) {
        body.removeAllViews();
        body.addView(text("Nobar belum tersedia", 18, TEXT, true), lp(-1, -2));
        body.addView(panelText(message, 12), top(lp(-1, -2), 10));
        body.addView(button("Coba lagi", ACCENT, Color.WHITE, this::loadRooms), top(lp(-1, 40), 12));
    }

    private LinearLayout panel() {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(12), dp(12), dp(12), dp(12));
        card.setBackground(shape(CARD, LINE, 15));
        return card;
    }

    private LinearLayout panelText(String value, int size) {
        LinearLayout panel = panel();
        panel.addView(text(value, size, TEXT, false), lp(-1, -2));
        return panel;
    }

    private TextView section(String value) {
        return text(value, 10, ACCENT, true);
    }

    private EditText field(String value, String hint) {
        EditText edit = new EditText(this);
        edit.setSingleLine(true);
        edit.setTextSize(13);
        edit.setTextColor(TEXT);
        edit.setHintTextColor(MUTED);
        edit.setHint(hint);
        edit.setText(value == null ? "" : value);
        edit.setPadding(dp(11), dp(8), dp(11), dp(8));
        edit.setBackground(shape(CARD, LINE, 12));
        return edit;
    }

    private TextView button(String value, int background, int foreground, Runnable click) {
        TextView view = text(value, 12, foreground, true);
        view.setGravity(Gravity.CENTER);
        view.setPadding(dp(9), dp(7), dp(9), dp(7));
        view.setBackground(shape(background, LINE, 12));
        view.setClickable(true);
        view.setFocusable(true);
        view.setOnClickListener(v -> click.run());
        return view;
    }

    private TextView text(String value, int size, int color, boolean bold) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(size);
        view.setTextColor(color);
        if (bold) view.setTypeface(null, Typeface.BOLD);
        return view;
    }

    private GradientDrawable shape(int color, int stroke, int radius) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(color);
        drawable.setCornerRadius(dp(radius));
        if (stroke != 0) drawable.setStroke(dp(1), stroke);
        return drawable;
    }

    private LinearLayout.LayoutParams size(int width, int height) {
        return new LinearLayout.LayoutParams(width < 0 ? width : dp(width), height < 0 ? height : dp(height));
    }

    private LinearLayout.LayoutParams lp(int width, int height) { return size(width, height); }

    private LinearLayout.LayoutParams top(LinearLayout.LayoutParams params, int margin) {
        params.topMargin = dp(margin);
        return params;
    }

    private int dp(float value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    private String value(String raw) { return raw == null ? "" : raw.trim(); }

    private void toast(String message) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (!roomCode.isEmpty()) {
            main.removeCallbacks(pollTask);
            main.post(pollTask);
        }
    }

    @Override
    protected void onPause() {
        // Keep room presence alive while the user temporarily opens the episode player.
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        main.removeCallbacks(pollTask);
        io.shutdownNow();
        super.onDestroy();
    }
}
