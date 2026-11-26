package app.aryanzz.tube;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.PictureInPictureParams;
import android.content.SharedPreferences;
import android.content.Intent;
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

public class PlayerActivity extends Activity {
    private static final String PREFS = "aryanzz_tube_preferences";
    private static final int BG = Color.rgb(8, 11, 18);
    private static final int PANEL = Color.rgb(19, 25, 38);
    private static final int ACCENT = Color.rgb(78, 151, 255);

    private String videoId = "";
    private String videoTitle = "";
    private String videoChannel = "";
    private String videoThumbnail = "";
    private boolean isPlaying = false;
    private boolean inFullscreen = false;
    private int videoHeight;
    private ScrollView playerDetailsScroll;
    private TextView ratioExit;
    private TextView playbackNotice;
    private boolean ratioFullscreen;
    private int normalOrientation, ratioUiVisibility;
    private LinearLayout root, toolbar, details, actionRow;
    private FrameLayout playerFrame;
    private WebView webView;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private int previousUiVisibility;

    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        videoId = getIntent().getStringExtra("video_id");
        videoTitle = getIntent().getStringExtra("video_title");
        videoChannel = getIntent().getStringExtra("video_channel");
        videoThumbnail = getIntent().getStringExtra("video_thumbnail");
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
        TextView brand = text("ARYANZZ  /  NOW PLAYING", 11, Color.rgb(164, 184, 212), true);
        brand.setPadding(dp(12), 0, 0, 0);
        toolbar.addView(brand, new LinearLayout.LayoutParams(0, dp(40), 1));
        TextView mini = button("Mini player", this::enterMiniPlayer, true);
        toolbar.addView(mini, new LinearLayout.LayoutParams(-2, dp(40)));
        root.addView(toolbar, new LinearLayout.LayoutParams(-1, dp(58)));

        videoHeight = Math.min(dp(260), Math.round(getResources().getDisplayMetrics().widthPixels * 9f / 16f));
        playerFrame = new FrameLayout(this);
        playerFrame.setBackgroundColor(Color.BLACK);
        webView = new WebView(this);
        webView.setBackgroundColor(Color.BLACK);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(true);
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
                        isPlaying = Integer.parseInt(state) == 1;
                        updatePipParams();
                    } catch (Exception ignored) {}
                    return true;
                }
                if ("aryanzzplayer".equals(uri.getScheme()) && "error".equals(uri.getHost())) {
                    if (playbackNotice != null) playbackNotice.setText("Pemutar YouTube tidak tersedia untuk video ini. Buka di YouTube atau coba lagi.");
                    return true;
                }
                if ("aryanzzplayer".equals(uri.getScheme()) && "ready".equals(uri.getHost())) {
                    if (playbackNotice != null) playbackNotice.setText("Siap diputar");
                    return true;
                }
                return false;
            }
        });
        playerFrame.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        ratioExit = button("✕", this::exitRatioFullscreen, false);
        ratioExit.setVisibility(View.GONE);
        FrameLayout.LayoutParams exitParams = new FrameLayout.LayoutParams(dp(44), dp(44), Gravity.TOP | Gravity.END);
        playerFrame.addView(ratioExit, exitParams);
        root.addView(playerFrame, new LinearLayout.LayoutParams(-1, videoHeight));

        ScrollView scroll = new ScrollView(this);
        playerDetailsScroll = scroll;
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
        LinearLayout ratios = new LinearLayout(this);
        ratios.addView(button("16:9 ⛶", () -> enterRatioFullscreen(true), false), new LinearLayout.LayoutParams(0, dp(42), 1));
        ratios.addView(button("9:16 ⛶", () -> enterRatioFullscreen(false), false), new LinearLayout.LayoutParams(0, dp(42), 1));
        details.addView(ratios);
        playbackNotice = text("Siapkan pemutar YouTube…", 11, Color.rgb(154,172,198), false);
        details.addView(playbackNotice);
        details.addView(button("Buka di YouTube", () -> startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/watch?v=" + videoId))), false));

        actionRow = new LinearLayout(this);
        actionRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView save = button(isSaved() ? "✓  Tersimpan" : "＋  Simpan", this::toggleSaved, true);
        actionRow.addView(save, new LinearLayout.LayoutParams(0, dp(44), 1));
        TextView note = button("Catatan", this::editNote, false);
        LinearLayout.LayoutParams noteParams = new LinearLayout.LayoutParams(0, dp(44), 1);
        noteParams.leftMargin = dp(8);
        actionRow.addView(note, noteParams);
        details.addView(actionRow);

        scroll.addView(details);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));

        webView.loadDataWithBaseURL("https://aryanzz-donwloader.aryanz.workers.dev/", playerHtml(), "text/html", "UTF-8", null);
        updatePipParams();
    }

    private String playerHtml() {
        String origin = "https://aryanzz-donwloader.aryanz.workers.dev";
        return "<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1,maximum-scale=1'>"
                + "<style>html,body,#player{margin:0;width:100%;height:100%;background:#000;overflow:hidden}</style>"
                + "</head><body><div id='player'></div><script>"
                + "var player;function onYouTubeIframeAPIReady(){player=new YT.Player('player',{height:'100%',width:'100%',videoId:'"
                + videoId + "',playerVars:{autoplay:0,playsinline:1,rel:0,controls:1,enablejsapi:1,origin:'" + origin + "'},"
                + "events:{onReady:function(){window.location.href='aryanzzplayer://ready'},onError:function(e){window.location.href='aryanzzplayer://error?code='+e.data},onStateChange:function(e){try{window.location.href='aryanzzplayer://state?value='+e.data}catch(x){}}}})}"
                + "</script><script src='https://www.youtube.com/iframe_api'></script></body></html>";
    }

    private void enterRatioFullscreen(boolean landscape) {
        if (inFullscreen || ratioFullscreen || isInPictureInPictureMode()) return;
        ratioFullscreen = true;
        normalOrientation = getRequestedOrientation();
        ratioUiVisibility = getWindow().getDecorView().getSystemUiVisibility();
        toolbar.setVisibility(View.GONE);
        playerDetailsScroll.setVisibility(View.GONE);
        ratioExit.setVisibility(View.VISIBLE);
        playerFrame.setLayoutParams(new LinearLayout.LayoutParams(-1, 0, 1));
        setRequestedOrientation(landscape ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    private void exitRatioFullscreen() {
        if (!ratioFullscreen) return;
        ratioFullscreen = false;
        setRequestedOrientation(normalOrientation);
        getWindow().getDecorView().setSystemUiVisibility(ratioUiVisibility);
        toolbar.setVisibility(View.VISIBLE);
        playerDetailsScroll.setVisibility(View.VISIBLE);
        ratioExit.setVisibility(View.GONE);
        playerFrame.setLayoutParams(new LinearLayout.LayoutParams(-1, videoHeight));
    }

    private class PlayerChromeClient extends WebChromeClient {
        @Override public void onShowCustomView(View view, CustomViewCallback callback) {
            if (ratioFullscreen) exitRatioFullscreen();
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
        if (toolbar != null) toolbar.setVisibility(isInPictureInPictureMode ? View.GONE : View.VISIBLE);
        if (details != null) details.setVisibility(isInPictureInPictureMode ? View.GONE : View.VISIBLE);
        if (playerFrame != null) {
            ViewGroup.LayoutParams params = playerFrame.getLayoutParams();
            params.height = isInPictureInPictureMode ? -1 : videoHeight;
            playerFrame.setLayoutParams(params);
        }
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
        if (actionRow != null && actionRow.getChildCount() > 0) {
            ((TextView) actionRow.getChildAt(0)).setText(removed ? "＋  Simpan" : "✓  Tersimpan");
        }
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
        if (ratioFullscreen) { exitRatioFullscreen(); return; }
        if (inFullscreen && fullscreenView != null) {
            new PlayerChromeClient().onHideCustomView();
            return;
        }
        super.onBackPressed();
    }

    @Override protected void onDestroy() {
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
