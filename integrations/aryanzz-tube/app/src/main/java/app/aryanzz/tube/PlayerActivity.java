package app.aryanzz.tube;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.PictureInPictureParams;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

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

public class PlayerActivity extends Activity {
    private static final String PREFS = "aryanzz_tube_preferences";
    private static final int BG = Color.rgb(8, 11, 18);
    private static final int PANEL = Color.rgb(19, 25, 38);
    private static final int ACCENT = Color.rgb(78, 151, 255);

    private String videoId = "";
    private String videoTitle = "";
    private String videoChannel = "";
    private String videoThumbnail = "";
    private String seriesTitle = "";
    private JSONArray episodeQueue = new JSONArray();
    private TextView playerError;
    private final android.os.Handler positionHandler = new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable positionTask = new Runnable() {
        public void run() { saveYoutubePosition(); positionHandler.postDelayed(this, 5000); }
    };
    private boolean isShorts = false;
    private boolean isPlaying = false;
    private boolean inFullscreen = false;
    private int videoHeight;
    private LinearLayout root, toolbar, details, actionRow;
    private TextView saveButton, likeButton;
    private FrameLayout playerFrame;
    private WebView webView;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private int previousUiVisibility;

    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        isShorts = getIntent().getBooleanExtra("is_shorts", false);
        setRequestedOrientation(isShorts
                ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
                : ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
        videoId = getIntent().getStringExtra("video_id");
        videoTitle = getIntent().getStringExtra("video_title");
        videoChannel = getIntent().getStringExtra("video_channel");
        videoThumbnail = getIntent().getStringExtra("video_thumbnail");
        seriesTitle = getIntent().getStringExtra("series_title");
        try { episodeQueue = new JSONArray(getIntent().getStringExtra("episode_queue")); }
        catch (Exception ignored) { episodeQueue = new JSONArray(); }
        if (videoId == null || !videoId.matches("[A-Za-z0-9_-]{11}")) {
            finish();
            return;
        }
        if (videoTitle == null) videoTitle = "Video YouTube";
        if (videoChannel == null) videoChannel = "YouTube";
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        buildPlayer();
    }

    private int dp(float value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    private GradientDrawable rounded(int color, int radius) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(dp(radius));
        return d;
    }

    private TextView text(String value, float size, int color, boolean bold) {
        TextView v = new TextView(this);
        v.setText(value);
        v.setTextSize(size);
        v.setTextColor(color);
        v.setGravity(Gravity.CENTER_VERTICAL);
        if (bold) v.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        return v;
    }

    private TextView button(String value, Runnable click, boolean primary) {
        TextView v = text(value, 12, primary ? Color.WHITE : Color.rgb(206, 218, 237), true);
        v.setGravity(Gravity.CENTER);
        v.setPadding(dp(13), dp(10), dp(13), dp(10));
        v.setBackground(rounded(primary ? ACCENT : PANEL, 13));
        v.setOnClickListener(view -> click.run());
        return v;
    }

    private void buildPlayer() {
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BG);
        setContentView(root);

        toolbar = new LinearLayout(this);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(dp(14), dp(8), dp(14), dp(8));
        TextView back = button("‹", this::finish, false);
        toolbar.addView(back, new LinearLayout.LayoutParams(dp(42), dp(40)));
        TextView mini = button("Mini player", this::enterMiniPlayer, true);
        toolbar.addView(mini, new LinearLayout.LayoutParams(-2, dp(40)));
        toolbar.setVisibility(View.GONE);
        root.addView(toolbar, new LinearLayout.LayoutParams(-1, dp(58)));

        int width = getResources().getDisplayMetrics().widthPixels;
        videoHeight = isShorts ? Math.min(Math.round(width * 16f / 9f),
                getResources().getDisplayMetrics().heightPixels - dp(145)) : Math.round(width * 9f / 16f);
        playerFrame = new FrameLayout(this);
        playerFrame.setBackgroundColor(Color.BLACK);
        webView = new WebView(this);
        webView.setBackgroundColor(Color.BLACK);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        webView.setWebChromeClient(new PlayerChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("aryanzzplayer".equals(uri.getScheme()) && "state".equals(uri.getHost())) {
                    String state = uri.getQueryParameter("value");
                    try {
                        int playerState = Integer.parseInt(state);
                        isPlaying = playerState == 1;
                        if (playerState == 0) getSharedPreferences(PREFS, MODE_PRIVATE).edit().remove("yt_resume_" + videoId).remove("yt_resume_" + videoId + "_updated").apply();
                        updatePipParams();
                    } catch (Exception ignored) {}
                    return true;
                }
                if ("aryanzzplayer".equals(uri.getScheme()) && "error".equals(uri.getHost())) {
                    if (playerError != null) playerError.setVisibility(View.VISIBLE);
                    return true;
                }
                // Keep every top-level navigation inside ARYANZZ. The official
                // YouTube iframe continues to load in its own subframe.
                if (!request.isForMainFrame()) return false;
                String scheme = uri.getScheme();
                String host = uri.getHost();
                if ("about".equalsIgnoreCase(scheme)) return false;
                if ("https".equalsIgnoreCase(scheme)
                        && "aryanzz-donwloader.aryanz.workers.dev".equalsIgnoreCase(host)) return false;
                if (playerError != null) playerError.setVisibility(View.VISIBLE);
                return true;
            }
        });
        FrameLayout.LayoutParams playerVideoParams = isShorts
                ? new FrameLayout.LayoutParams(-1, videoHeight, Gravity.CENTER)
                : new FrameLayout.LayoutParams(-1, -1);
        playerFrame.addView(webView, playerVideoParams);
        TextView more = button("⋮", this::showMoreActions, false);
        more.setVisibility(View.GONE);
        more.setAlpha(0.86f);
        FrameLayout.LayoutParams moreParams = new FrameLayout.LayoutParams(dp(42), dp(42), Gravity.RIGHT | Gravity.TOP);
        moreParams.setMargins(0, dp(12), dp(12), 0);
        playerFrame.addView(more, moreParams);
        Runnable hideMore = () -> more.setVisibility(View.GONE);
        webView.setOnTouchListener((view, event) -> {
            if (event.getAction() == android.view.MotionEvent.ACTION_DOWN) {
                more.setVisibility(View.VISIBLE);
                more.removeCallbacks(hideMore);
                more.postDelayed(hideMore, 2600);
            }
            return false;
        });
        root.addView(playerFrame, new LinearLayout.LayoutParams(-1, 0, 1));

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(false);
        details = new LinearLayout(this);
        details.setOrientation(LinearLayout.VERTICAL);
        details.setPadding(dp(17), dp(16), dp(17), dp(24));

        TextView title = text(videoTitle, 18, Color.WHITE, true);
        title.setMaxLines(3);
        details.addView(title, new LinearLayout.LayoutParams(-1, -2));
        TextView channel = text(videoChannel, 12, Color.rgb(154, 172, 198), false);
        channel.setPadding(0, dp(7), 0, dp(15));
        details.addView(channel);
        playerError = button("Video belum dapat diputar · coba lagi", () -> {
            if (webView == null) {
                Toast.makeText(this, "Pemutar belum siap. Tutup lalu coba lagi.", Toast.LENGTH_SHORT).show();
                return;
            }
            playerError.setVisibility(View.GONE);
            webView.reload();
        }, false);
        playerError.setVisibility(View.GONE);
        FrameLayout.LayoutParams errorParams = new FrameLayout.LayoutParams(-1, dp(48), Gravity.CENTER);
        errorParams.setMargins(dp(20), 0, dp(20), 0);
        playerFrame.addView(playerError, errorParams);
        addEpisodeNavigation();

        actionRow = new LinearLayout(this);
        actionRow.setOrientation(LinearLayout.VERTICAL);
        LinearLayout primaryActions = new LinearLayout(this);
        primaryActions.setGravity(Gravity.CENTER_VERTICAL);
        saveButton = button(isSaved() ? "✓  Tersimpan" : "＋  Simpan", this::toggleSaved, true);
        primaryActions.addView(saveButton, new LinearLayout.LayoutParams(0, dp(42), 1));
        likeButton = button(isLikedLocally() ? "♥  Suka lokal" : "♡  Suka lokal", this::toggleLocalLike, false);
        LinearLayout.LayoutParams likeParams = new LinearLayout.LayoutParams(0, dp(42), 1);
        likeParams.leftMargin = dp(7);
        primaryActions.addView(likeButton, likeParams);
        TextView comments = button("💬  Komentar", this::showComments, false);
        LinearLayout.LayoutParams commentsParams = new LinearLayout.LayoutParams(0, dp(42), 1);
        commentsParams.leftMargin = dp(7);
        primaryActions.addView(comments, commentsParams);
        actionRow.addView(primaryActions);

        LinearLayout secondaryActions = new LinearLayout(this);
        secondaryActions.setGravity(Gravity.CENTER_VERTICAL);
        TextView quality = button("Kualitas", this::showQualityPicker, false);
        secondaryActions.addView(quality, new LinearLayout.LayoutParams(0, dp(40), 1));
        TextView offline = button("Unduh offline", this::showOfflineDownloadInfo, false);
        LinearLayout.LayoutParams offlineParams = new LinearLayout.LayoutParams(0, dp(40), 1);
        offlineParams.leftMargin = dp(7);
        secondaryActions.addView(offline, offlineParams);
        TextView report = button("Laporkan", this::showReportDialog, false);
        LinearLayout.LayoutParams reportParams = new LinearLayout.LayoutParams(0, dp(40), 1);
        reportParams.leftMargin = dp(7);
        secondaryActions.addView(report, reportParams);
        actionRow.addView(secondaryActions);

        TextView note = button("Catatan pribadi", this::editNote, false);
        LinearLayout.LayoutParams noteParams = new LinearLayout.LayoutParams(-1, dp(38));
        noteParams.topMargin = dp(7);
        actionRow.addView(note, noteParams);
        details.addView(actionRow);

        scroll.addView(details);
        scroll.setVisibility(View.GONE);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0));
        applyShortsImmersiveMode();

        webView.loadDataWithBaseURL("https://aryanzz-donwloader.aryanz.workers.dev/", playerHtml(), "text/html", "UTF-8", null);
        updatePipParams();
    }

    @Override public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        if (playerFrame != null && !isShorts) {
            ViewGroup.LayoutParams params = playerFrame.getLayoutParams();
            if (params instanceof LinearLayout.LayoutParams) {
                ((LinearLayout.LayoutParams) params).height = 0;
                ((LinearLayout.LayoutParams) params).weight = 1f;
                playerFrame.setLayoutParams(params);
            }
        }
        if (getWindow().getDecorView().hasWindowFocus()) applyShortsImmersiveMode();
    }

    private void applyShortsImmersiveMode() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && !inFullscreen) applyShortsImmersiveMode();
    }

    private void addEpisodeNavigation() {
        if (episodeQueue.length() == 0) return;
        int current = -1;
        for (int i = 0; i < episodeQueue.length(); i++) {
            JSONObject item = episodeQueue.optJSONObject(i);
            if (item != null && videoId.equals(item.optString("videoId"))) { current = i; break; }
        }
        if (current < 0) return;
        final int index = current;
        JSONObject currentItem = episodeQueue.optJSONObject(index);
        if (seriesTitle != null && !seriesTitle.isEmpty())
            details.addView(text(seriesTitle + " · Episode " + currentItem.optString("number"), 13, Color.WHITE, true));
        LinearLayout navigation = new LinearLayout(this);
        TextView prev = button("‹ Sebelumnya", () -> openQueuedEpisode(index - 1), false);
        TextView next = button("Berikutnya ›", () -> openQueuedEpisode(index + 1), true);
        prev.setEnabled(index > 0); prev.setAlpha(index > 0 ? 1f : 0.4f);
        next.setEnabled(index + 1 < episodeQueue.length()); next.setAlpha(next.isEnabled() ? 1f : 0.4f);
        navigation.addView(prev, new LinearLayout.LayoutParams(0, dp(44), 1));
        LinearLayout.LayoutParams nextLp = new LinearLayout.LayoutParams(0, dp(44), 1);
        nextLp.leftMargin = dp(8);
        navigation.addView(next, nextLp);
        details.addView(navigation);
        details.addView(button("Pilih episode", () -> {
            String[] names = new String[episodeQueue.length()];
            for (int i = 0; i < names.length; i++) {
                JSONObject item = episodeQueue.optJSONObject(i);
                names[i] = item == null ? "Video" : "Episode " + item.optString("number", "?");
            }
            new AlertDialog.Builder(this).setTitle("Daftar episode").setSingleChoiceItems(names, index,
                    (dialog, which) -> { dialog.dismiss(); if (which != index) openQueuedEpisode(which); })
                    .setNegativeButton("Tutup", null).show();
        }, false), new LinearLayout.LayoutParams(-1, dp(44)));
    }

    private void openQueuedEpisode(int index) {
        JSONObject item = episodeQueue.optJSONObject(index);
        if (item == null || !item.optString("videoId").matches("[A-Za-z0-9_-]{11}")) return;
        android.content.Intent intent = new android.content.Intent(this, PlayerActivity.class);
        intent.putExtra("video_id", item.optString("videoId"));
        intent.putExtra("video_title", item.optString("title"));
        intent.putExtra("video_channel", item.optString("channel", "YouTube"));
        intent.putExtra("video_thumbnail", item.optString("thumbnail"));
        intent.putExtra("series_title", seriesTitle);
        intent.putExtra("episode_queue", episodeQueue.toString());
        startActivity(intent);
        finish();
    }

    private String playerHtml() {
        String origin = "https://aryanzz-donwloader.aryanz.workers.dev";
        long resume = getSharedPreferences(PREFS, MODE_PRIVATE).getLong("yt_resume_" + videoId, 0L);
        return "<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1,maximum-scale=1'>"
                + "<style>html,body,#player{margin:0;width:100%;height:100%;background:#000;overflow:hidden}</style>"
                + "</head><body><div id='player'></div><script>"
                + "var player;function onYouTubeIframeAPIReady(){player=new YT.Player('player',{height:'100%',width:'100%',videoId:'"
                + videoId + "',playerVars:{autoplay:1,playsinline:1,rel:0,controls:1,enablejsapi:1,fs:1,iv_load_policy:3,vq:'hd1080',start:" + resume + ",origin:'" + origin + "'},"
                + "events:{onReady:function(e){try{var q=e.target.getAvailableQualityLevels();if(q&&q.length&&e.target.setPlaybackQuality)e.target.setPlaybackQuality(q[0])}catch(x){}},onStateChange:function(e){try{window.location.href='aryanzzplayer://state?value='+e.data}catch(x){}},onError:function(e){try{window.location.href='aryanzzplayer://error?value='+e.data}catch(x){}}}})}"
                + "</script><script src='https://www.youtube.com/iframe_api'></script></body></html>";
    }

    private class PlayerChromeClient extends WebChromeClient {
        @Override public void onShowCustomView(View view, CustomViewCallback callback) {
            if (fullscreenView != null) {
                callback.onCustomViewHidden();
                return;
            }
            fullscreenView = view;
            fullscreenCallback = callback;
            previousUiVisibility = getWindow().getDecorView().getSystemUiVisibility();
            root.setVisibility(View.GONE);
            addContentView(view, new ViewGroup.LayoutParams(-1, -1));
            inFullscreen = true;
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }

        @Override public void onHideCustomView() {
            if (fullscreenView == null) return;
            ViewGroup parent = (ViewGroup) fullscreenView.getParent();
            if (parent != null) parent.removeView(fullscreenView);
            fullscreenView = null;
            if (fullscreenCallback != null) fullscreenCallback.onCustomViewHidden();
            fullscreenCallback = null;
            root.setVisibility(View.VISIBLE);
            getWindow().getDecorView().setSystemUiVisibility(previousUiVisibility);
            inFullscreen = false;
        }
    }

    private void updatePipParams() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try {
            PictureInPictureParams.Builder builder = new PictureInPictureParams.Builder()
                    .setAspectRatio(new Rational(16, 9));
            // Keep Android's automatic Home-to-PiP transition disabled.
            // Users can still enter PiP explicitly with the Mini player button.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) builder.setAutoEnterEnabled(false);
            setPictureInPictureParams(builder.build());
        } catch (Exception ignored) {}
    }

    private void enterMiniPlayer() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            toast("Mini-player memerlukan Android 8.0 atau lebih baru.");
            return;
        }
        if (!isPlaying) {
            toast("Mulai putar video terlebih dahulu untuk memakai mini-player.");
            return;
        }
        try {
            PictureInPictureParams params = new PictureInPictureParams.Builder()
                    .setAspectRatio(new Rational(16, 9)).build();
            enterPictureInPictureMode(params);
        } catch (Exception error) {
            toast("Mini-player tidak dapat dibuka pada perangkat ini.");
        }
    }

    @Override public void onPictureInPictureModeChanged(boolean isInPictureInPictureMode, Configuration newConfig) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig);
        if (toolbar != null) toolbar.setVisibility(View.GONE);
        if (details != null) details.setVisibility(View.GONE);
        if (playerFrame != null) {
            ViewGroup.LayoutParams params = playerFrame.getLayoutParams();
            params.height = isInPictureInPictureMode ? -1 : 0;
            if (params instanceof LinearLayout.LayoutParams)
                ((LinearLayout.LayoutParams) params).weight = isInPictureInPictureMode ? 0f : 1f;
            playerFrame.setLayoutParams(params);
        }
    }

    private boolean isLikedLocally() {
        return getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean("tube_local_like_" + videoId, false);
    }

    private void toggleLocalLike() {
        boolean liked = !isLikedLocally();
        getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                .putBoolean("tube_local_like_" + videoId, liked).apply();
        if (likeButton != null) likeButton.setText(liked ? "♥  Suka lokal" : "♡  Suka lokal");
        toast(liked ? "Suka lokal disimpan di perangkat ini; belum mengubah like YouTube." : "Suka lokal dibatalkan.");
    }

    private void showMoreActions() {
        String[] actions = new String[]{
                isLikedLocally() ? "Batal suka lokal" : "Suka lokal",
                "Komentar",
                "Kualitas video",
                isSaved() ? "Hapus dari koleksi" : "Simpan ke koleksi",
                "Unduh offline",
                "Laporkan"
        };
        new AlertDialog.Builder(this).setTitle("Aksi video").setItems(actions, (dialog, which) -> {
            switch (which) {
                case 0: toggleLocalLike(); break;
                case 1: showComments(); break;
                case 2: showQualityPicker(); break;
                case 3: toggleSaved(); break;
                case 4: showOfflineDownloadInfo(); break;
                case 5: showReportDialog(); break;
            }
        }).show();
    }

    private void showQualityPicker() {
        if (webView == null) return;
        String script = "(function(){try{return JSON.stringify(window.player&&player.getAvailableQualityLevels?player.getAvailableQualityLevels():[])}catch(e){return '[]'}})()";
        webView.evaluateJavascript(script, value -> {
            List<String> levels = new ArrayList<>();
            try {
                Object decoded = new org.json.JSONTokener(value == null ? "[]" : value).nextValue();
                JSONArray available = new JSONArray(String.valueOf(decoded));
                for (int i = 0; i < available.length(); i++) {
                    String level = available.optString(i, "");
                    if (!level.isEmpty() && !levels.contains(level)) levels.add(level);
                }
            } catch (Exception ignored) {}
            List<String> names = new ArrayList<>();
            List<String> values = new ArrayList<>();
            names.add("Otomatis");
            values.add("default");
            for (String level : levels) {
                String label;
                switch (level) {
                    case "hd4320": label = "8K · 4320p"; break;
                    case "hd2880": label = "5K · 2880p"; break;
                    case "hd2160": label = "4K · 2160p"; break;
                    case "hd1440": label = "2K · 1440p"; break;
                    case "hd1080": label = "Full HD · 1080p"; break;
                    case "hd720": label = "HD · 720p"; break;
                    case "large": label = "480p"; break;
                    case "medium": label = "360p"; break;
                    case "small": label = "240p"; break;
                    case "tiny": label = "144p"; break;
                    case "highres": label = "Kualitas tertinggi yang tersedia"; break;
                    default: label = level;
                }
                if (!values.contains(level)) { values.add(level); names.add(label); }
            }
            if (levels.isEmpty()) {
                new AlertDialog.Builder(this).setTitle("Kualitas video")
                        .setMessage("YouTube belum memberikan daftar kualitas untuk video ini. Pemutar tetap menggunakan kualitas otomatis.")
                        .setPositiveButton("Tutup", null).show();
                return;
            }
            new AlertDialog.Builder(this).setTitle("Pilih kualitas video")
                    .setItems(names.toArray(new String[0]), (dialog, which) -> {
                        String selected = values.get(which);
                        String command = "try{if(window.player&&player.setPlaybackQuality)player.setPlaybackQuality(" +
                                JSONObject.quote(selected) + ")}catch(e){}";
                        webView.evaluateJavascript(command, null);
                        toast("Permintaan kualitas: " + names.get(which) + ". Ketersediaan akhir mengikuti YouTube.");
                    }).show();
        });
    }

    private void showComments() {
        AlertDialog loading = new AlertDialog.Builder(this)
                .setTitle("Komentar")
                .setMessage("Memuat komentar publik YouTube…")
                .setNegativeButton("Tutup", null).create();
        loading.show();
        new Thread(() -> {
            JSONObject result = null;
            String error = "";
            HttpURLConnection connection = null;
            try {
                URL url = new URL("https://aryanzz-donwloader.aryanz.workers.dev/api/youtube/comments?videoId=" + videoId);
                connection = (HttpURLConnection) url.openConnection();
                connection.setRequestMethod("GET");
                connection.setConnectTimeout(8000);
                connection.setReadTimeout(10000);
                connection.setRequestProperty("Accept", "application/json");
                int status = connection.getResponseCode();
                InputStream stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
                if (stream != null) {
                    StringBuilder body = new StringBuilder();
                    try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
                        String line;
                        while ((line = reader.readLine()) != null) body.append(line);
                    }
                    result = new JSONObject(body.toString());
                }
                if (result == null || !result.optBoolean("ok", false)) {
                    error = result == null ? "Komentar tidak dapat dimuat." : result.optString("error", "Komentar tidak tersedia.");
                }
            } catch (Exception exception) {
                error = "Koneksi komentar gagal. Periksa internet lalu coba lagi.";
            } finally {
                if (connection != null) connection.disconnect();
            }
            JSONObject finalResult = result;
            String finalError = error;
            runOnUiThread(() -> {
                if (isFinishing()) return;
                if (loading.isShowing()) loading.dismiss();
                if (finalResult == null || !finalResult.optBoolean("ok", false)) {
                    new AlertDialog.Builder(this).setTitle("Komentar belum tersedia")
                            .setMessage(finalError).setPositiveButton("Tutup", null).show();
                    return;
                }
                showCommentsResult(finalResult);
            });
        }, "TubeComments").start();
    }

    private void showCommentsResult(JSONObject result) {
        ScrollView scroll = new ScrollView(this);
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        list.setPadding(dp(12), dp(8), dp(12), dp(8));
        JSONArray comments = result.optJSONArray("comments");
        if (comments == null || comments.length() == 0) {
            list.addView(text("Belum ada komentar publik untuk video ini.", 13, Color.LTGRAY, false));
        } else {
            for (int i = 0; i < comments.length(); i++) {
                JSONObject item = comments.optJSONObject(i);
                if (item == null) continue;
                LinearLayout card = new LinearLayout(this);
                card.setOrientation(LinearLayout.VERTICAL);
                card.setPadding(dp(10), dp(9), dp(10), dp(9));
                card.setBackground(rounded(PANEL, 12));
                TextView author = text(item.optString("author", "Pengguna YouTube"), 12, Color.WHITE, true);
                card.addView(author);
                TextView body = text(item.optString("text", ""), 12, Color.rgb(218, 226, 239), false);
                body.setPadding(0, dp(5), 0, dp(5));
                card.addView(body);
                card.addView(text("♥ " + item.optInt("likeCount", 0) + "  ·  ↩ " + item.optInt("replyCount", 0), 10, Color.rgb(155, 174, 200), false));
                LinearLayout.LayoutParams cardParams = new LinearLayout.LayoutParams(-1, -2);
                cardParams.bottomMargin = dp(8);
                list.addView(card, cardParams);
            }
        }
        scroll.addView(list);
        new AlertDialog.Builder(this).setTitle("Komentar · " + result.optInt("total", 0))
                .setView(scroll).setPositiveButton("Tutup", null).show();
    }

    private void showOfflineDownloadInfo() {
        new AlertDialog.Builder(this).setTitle("Unduh offline")
                .setMessage("Untuk video YouTube, ARYANZZ dapat menyimpan video ke koleksi, tetapi tidak dapat mengunduh file video melalui API resmi YouTube. Pemutaran offline YouTube harus memakai fitur resmi YouTube. Unduhan file hanya dapat ditambahkan untuk sumber yang secara eksplisit mengizinkan pengunduhan.")
                .setPositiveButton("Simpan ke koleksi", (dialog, which) -> toggleSaved())
                .setNegativeButton("Tutup", null).show();
    }

    private void showReportDialog() {
        String[] reasons = new String[]{"Spam atau penipuan", "Konten menyesatkan", "Konten tidak pantas", "Masalah pemutaran", "Informasi lain"};
        new AlertDialog.Builder(this).setTitle("Laporkan masalah video")
                .setItems(reasons, (dialog, which) -> {
                    String reason = reasons[which];
                    getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                            .putString("tube_report_" + videoId, reason)
                            .putLong("tube_report_time_" + videoId, System.currentTimeMillis()).apply();
                    new AlertDialog.Builder(this).setTitle("Laporan dicatat")
                            .setMessage("Alasan \"" + reason + "\" disimpan sebagai laporan lokal ARYANZZ. Laporan ini belum dikirim ke YouTube.")
                            .setPositiveButton("Tutup", null).show();
                }).show();
    }

    private JSONArray savedArray() {
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        try { return new JSONArray(prefs.getString("saved_videos", "[]")); }
        catch (Exception ignored) { return new JSONArray(); }
    }

    private boolean isSaved() {
        JSONArray array = savedArray();
        for (int i = 0; i < array.length(); i++) {
            JSONObject item = array.optJSONObject(i);
            if (item != null && videoId.equals(item.optString("id"))) return true;
        }
        return false;
    }

    private void toggleSaved() {
        JSONArray old = savedArray();
        JSONArray next = new JSONArray();
        boolean removed = false;
        for (int i = 0; i < old.length(); i++) {
            JSONObject item = old.optJSONObject(i);
            if (item == null) continue;
            if (videoId.equals(item.optString("id"))) { removed = true; continue; }
            next.put(item);
        }
        if (!removed) {
            JSONObject item = new JSONObject();
            try {
                item.put("id", videoId); item.put("title", videoTitle); item.put("channel", videoChannel);
                item.put("thumbnail", videoThumbnail); item.put("views", ""); item.put("note", "");
                item.put("statusChecked", true); item.put("madeForKids", false); item.put("embeddable", true);
            } catch (Exception ignored) {}
            next.put(item);
        }
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("saved_videos", next.toString()).apply();
        toast(removed ? "Video dihapus dari koleksi." : "Video disimpan.");
        if (saveButton != null) saveButton.setText(removed ? "＋  Simpan" : "✓  Tersimpan");
    }

    private String savedNote() {
        JSONArray array = savedArray();
        for (int i = 0; i < array.length(); i++) {
            JSONObject item = array.optJSONObject(i);
            if (item != null && videoId.equals(item.optString("id"))) return item.optString("note", "");
        }
        return "";
    }

    private void editNote() {
        EditText input = new EditText(this);
        input.setMinLines(3);
        input.setText(savedNote());
        input.setHint("Catatan pribadi untuk video ini");
        new AlertDialog.Builder(this).setTitle("Catatan pribadi").setView(input)
                .setNegativeButton("Batal", null)
                .setPositiveButton("Simpan", (dialog, which) -> {
                    JSONArray array = savedArray();
                    JSONObject found = null;
                    for (int i = 0; i < array.length(); i++) {
                        JSONObject item = array.optJSONObject(i);
                        if (item != null && videoId.equals(item.optString("id"))) { found = item; break; }
                    }
                    if (found == null) {
                        found = new JSONObject();
                        try {
                            found.put("id", videoId); found.put("title", videoTitle); found.put("channel", videoChannel);
                            found.put("thumbnail", videoThumbnail); found.put("views", ""); found.put("statusChecked", true);
                            found.put("madeForKids", false); found.put("embeddable", true);
                        } catch (Exception ignored) {}
                        array.put(found);
                    }
                    try { found.put("note", input.getText().toString().trim()); } catch (Exception ignored) {}
                    getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("saved_videos", array.toString()).apply();
                    toast("Catatan tersimpan.");
                }).show();
    }

    private void toast(String value) {
        Toast.makeText(this, value, Toast.LENGTH_LONG).show();
    }

    @Override public void onBackPressed() {
        if (inFullscreen && fullscreenView != null) {
            new PlayerChromeClient().onHideCustomView();
            return;
        }
        super.onBackPressed();
    }

    private void saveYoutubePosition() {
        if (webView == null) return;
        final String key = "yt_resume_" + videoId;
        webView.evaluateJavascript("(function(){try{if(!player||!player.getCurrentTime)return -1;var t=player.getCurrentTime(),d=player.getDuration();return d>0&&d-t<10?0:Math.floor(t)}catch(e){return -1}})()", result -> {
            try {
                long value = Long.parseLong(result);
                if (value > 0) getSharedPreferences(PREFS, MODE_PRIVATE).edit().putLong(key, value).putLong(key + "_updated", System.currentTimeMillis()).apply();
                else if (value == 0 && isPlaying) getSharedPreferences(PREFS, MODE_PRIVATE).edit().remove(key).remove(key + "_updated").apply();
            } catch (Exception ignored) {}
        });
    }

    @Override protected void onStart() {
        super.onStart();
        positionHandler.removeCallbacks(positionTask);
        positionHandler.postDelayed(positionTask, 5000);
    }

    @Override protected void onStop() {
        positionHandler.removeCallbacks(positionTask);
        saveYoutubePosition();
        super.onStop();
    }

    @Override protected void onDestroy() {
        positionHandler.removeCallbacks(positionTask);
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
