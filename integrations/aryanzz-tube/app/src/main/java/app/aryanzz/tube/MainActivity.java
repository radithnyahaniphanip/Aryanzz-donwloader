package app.aryanzz.tube;

import android.accounts.Account;
import android.app.Dialog;
import android.app.AlertDialog;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.RadialGradient;
import android.graphics.Shader;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.text.InputType;
import android.widget.SeekBar;
import android.widget.Switch;
import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Build;
import android.provider.Settings;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.content.Context;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.ComponentActivity;
import androidx.core.content.FileProvider;
import androidx.core.app.NotificationCompat;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;

import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.auth.api.identity.RevokeAccessRequest;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends ComponentActivity {
    private static final String SCOPE_YOUTUBE = "https://www.googleapis.com/auth/youtube.readonly";
    private static final int REQUEST_AVATAR = 7104;
    private static final int REQUEST_UPDATE_INSTALL_PERMISSION = 7105;
    private static final int REQUEST_UPDATE_NOTIFICATION_PERMISSION = 7107;
    private static final String ACTION_UPDATE_AVAILABLE = "app.aryanzz.tube.UPDATE_AVAILABLE";
    private static final String EXTRA_UPDATE_MANIFEST = "update_manifest";
    private static final String UPDATE_MANIFEST_URL = "https://aryanzz-donwloader.aryanz.workers.dev/api/tube/update";
    private static final String PUBLIC_SEARCH_URL = "https://aryanzz-donwloader.aryanz.workers.dev/api/search";
    private static final String PUBLIC_HOME_FEED_URL = "https://aryanzz-donwloader.aryanz.workers.dev/api/youtube/home-feed";
    private static final String YOUTUBE_METADATA_URL = "https://aryanzz-donwloader.aryanz.workers.dev/api/youtube/metadata";
    private static final String DONGHUA_CATALOG_API = "https://aryanzz-donwloader.aryanz.workers.dev/api/donghua/catalog";
    private static final String YOUTUBE_THUMBNAIL_API = "https://aryanzz-donwloader.aryanz.workers.dev/api/youtube/hybrid/thumbnail";
    private static final String DONGHUA_GENRES_API = "https://aryanzz-donwloader.aryanz.workers.dev/api/donghua/genres";
    private static final String PREFS = "aryanzz_tube_preferences";
    private static final String API_KEY = BuildConfig.YOUTUBE_API_KEY;

    private final ExecutorService io = Executors.newFixedThreadPool(3);
    private final ExecutorService thumbnailIo = Executors.newFixedThreadPool(4);
    private final Handler main = new Handler(Looper.getMainLooper());
    private final List<Video> videos = new ArrayList<>();
    private final List<Channel> channelResults = new ArrayList<>();
    private String videoSearchContinuation = "";
    private String channelSearchContinuation = "";
    private boolean searchMoreLoading = false;
    private int searchRequestToken = 0;
    private boolean searchPaginationFailed = false;
    private final List<Video> homeVideos = new ArrayList<>();
    private final List<Video> shortsVideos = new ArrayList<>();
    private final Set<String> homeVideoIds = new HashSet<>();
    private final List<Video> savedVideos = new ArrayList<>();
    private String homeContinuation = "";
    private int homeFallbackQueryIndex = 0;
    private boolean homeMoreLoading = false;
    private String shortsContinuation = "";
    private String shortsError = "";
    private boolean shortsLoading = false;
    private boolean shortsMoreLoading = false;
    private boolean shortsLoaded = false;
    private int shortsRequestToken = 0;
    private static final String[] HOME_FALLBACK_QUERIES = new String[]{
            "podcast Indonesia full episode", "dokumenter Indonesia lengkap",
            "gameplay Indonesia full episode", "review gadget Indonesia lengkap",
            "tutorial teknologi Indonesia lengkap", "edukasi sains Indonesia lengkap",
            "travel vlog Indonesia full", "berita Indonesia lengkap",
            "musik Indonesia official video"
    };
    private final List<DonghuaItem> donghuaItems = new ArrayList<>();
    private final List<String[]> donghuaGenres = new ArrayList<>();
    private boolean donghuaGenresLoading = false;
    private boolean donghuaGenresLoaded = false;
    private String activeSearchQuery = "";
    private boolean donghuaLoading = false;
    private int donghuaRequestToken = 0;
    private boolean donghuaLoaded = false;
    private boolean donghuaHasMore = true;
    private int donghuaPage = 0;
    private String donghuaQuery = "";
    private String donghuaGenre = "";
    private String donghuaType = "donghua";
    private String donghuaSort = "POPULARITY_DESC";
    private String donghuaError = "";
    private EditText donghuaSearchInput;
    private ScrollView mainScroll;
    private WebView homeFallbackWebView;
    private View homeFallbackFullscreenView;
    private WebChromeClient.CustomViewCallback homeFallbackFullscreenCallback;
    private int homeFallbackPreviousUiVisibility = 0;
    private final List<Video> historyVideos = new ArrayList<>();
    private String libraryMode = "saved";

    private LinearLayout root, body, nav, header, searchRow;
    private View headerDivider;
    private TextView settingsMenuButton, homeSearchButton;
    private EditText searchInput;
    private String currentTab = "home";
    private String secondaryReturnTab = "home";
    private String accessToken;
    private Account connectedAccount;
    private String channelTitle = "";
    private String statusMessage = "";
    private boolean homeLoading = false;
    private int homeRequestToken = 0;
    private SwipeRefreshLayout homeSwipeRefresh;
    private boolean searchLoading = false;
    private ActivityResultLauncher<IntentSenderRequest> authorizationLauncher;
    private SharedPreferences prefs;
    private LinearLayout studioPreview;
    private TextView studioPreviewTitle, studioPreviewMeta, studioPreviewButton, studioStatus;
    private ObjectAnimator studioMotionAnimator;
    private JSONObject pendingUpdate;
    private JSONObject pendingNotificationUpdate;
    private boolean pendingNotificationManual = false;

    private final int BG = Color.rgb(8, 13, 23);
    private final int CARD = Color.rgb(17, 28, 46);
    private final int CARD_ALT = Color.rgb(22, 37, 59);
    private final int TEXT = Color.rgb(242, 247, 255);
    private final int MUTED = Color.rgb(157, 174, 198);
    private final int LINE = Color.rgb(40, 59, 85);

    private static class Video {
        String id, title, channel, thumbnail, views, duration = "", note = "";
        boolean statusChecked = false, madeForKids = false, embeddable = false, shorts = false;
        Video(String id, String title, String channel, String thumbnail, String views) {
            this.id = id; this.title = title; this.channel = channel;
            this.thumbnail = thumbnail; this.views = views;
        }
        JSONObject toJson() {
            JSONObject o = new JSONObject();
            try {
                o.put("id", id); o.put("title", title); o.put("channel", channel);
                o.put("thumbnail", thumbnail); o.put("views", views); o.put("duration", duration); o.put("note", note);
                o.put("shorts", shorts); o.put("statusChecked", statusChecked); o.put("madeForKids", madeForKids); o.put("embeddable", embeddable);
            } catch (Exception ignored) {}
            return o;
        }
        static Video fromJson(JSONObject o) {
            Video video = new Video(o.optString("id"), o.optString("title"), o.optString("channel"),
                    o.optString("thumbnail"), o.optString("views"));
            String storedDuration = o.optString("duration", "").trim();
            video.duration = ("null".equalsIgnoreCase(storedDuration) || "undefined".equalsIgnoreCase(storedDuration))
                    ? "" : storedDuration;
            video.note = o.optString("note", "");
            video.shorts = o.optBoolean("shorts", false);
            video.statusChecked = o.optBoolean("statusChecked", false);
            video.madeForKids = o.optBoolean("madeForKids", false);
            video.embeddable = o.optBoolean("embeddable", false);
            return video;
        }
    }

    private static class Channel {
        String id, title, url, handle, avatar, subscriberCount, videoCount;
        boolean verified;
        Channel(JSONObject o) {
            id = o.optString("id");
            title = o.optString("title");
            url = o.optString("url");
            handle = o.optString("handle");
            avatar = o.optString("avatar");
            subscriberCount = o.optString("subscriberCount");
            videoCount = o.optString("videoCount");
            verified = o.optBoolean("verified", false);
        }
    }

    private static class DonghuaItem {
        String id, title, latestTitle, image, pageUrl, seriesUrl, episodeUrl, episode, language, type;
        boolean isEpisode;
        DonghuaItem(JSONObject o) {
            id = o.optString("id");
            title = o.optString("title");
            latestTitle = o.optString("latestTitle", title);
            image = o.optString("image");
            pageUrl = o.optString("pageUrl");
            seriesUrl = o.optString("seriesUrl");
            episodeUrl = o.optString("episodeUrl");
            episode = o.optString("episode");
            language = o.optString("language");
            type = o.optString("type", "Donghua");
            isEpisode = o.optBoolean("isEpisode", false);
        }
    }

    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        loadSavedVideos();
        loadHistoryVideos();
        authorizationLauncher = registerForActivityResult(
                new ActivityResultContracts.StartIntentSenderForResult(), result -> {
                    if (result.getResultCode() == RESULT_OK && result.getData() != null) {
                        try {
                            AuthorizationResult authorization = Identity.getAuthorizationClient(this)
                                    .getAuthorizationResultFromIntent(result.getData());
                            acceptAuthorization(authorization);
                        } catch (Exception e) {
                            toast(authorizationError(e));
                        }
                    } else {
                        toast("Login dibatalkan.");
                    }
                });
        applySystemBars();
        buildShell();
        renderTab("home");
        loadPopular();
        handleUpdateIntent(getIntent());
        checkForUpdates(false);
    }

    private void applySystemBars() {
        int barColor = pageBackground();
        getWindow().setStatusBarColor(barColor);
        getWindow().setNavigationBarColor(barColor);
        boolean light = "light".equals(prefs.getString("theme", "dark"));
        getWindow().getDecorView().setSystemUiVisibility(light
                ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0);
    }

    private int dp(float value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    private int parseColorOr(String value, int fallback) {
        try {
            if (value != null && value.matches("#[0-9a-fA-F]{6}")) return Color.parseColor(value);
        } catch (Exception ignored) {}
        return fallback;
    }

    private boolean isLightColor(int color) {
        double luminance = (0.2126 * Color.red(color) + 0.7152 * Color.green(color) + 0.0722 * Color.blue(color)) / 255.0;
        return luminance > 0.58;
    }

    private int accent() {
        if (prefs.getBoolean("studio_custom_colors", false)) {
            return parseColorOr(prefs.getString("accent_hex", "#8b5cf6"), Color.rgb(139, 92, 246));
        }
        String value = prefs.getString("accent", "blue");
        switch (value) {
            case "cyan": return Color.rgb(49, 211, 222);
            case "violet": return Color.rgb(163, 116, 255);
            case "orange": return Color.rgb(255, 157, 87);
            case "green": return Color.rgb(75, 211, 157);
            default: return Color.rgb(83, 139, 255);
        }
    }

    private int pageBackground() {
        String theme = prefs.getString("theme", "dark");
        if ("amoled".equals(theme)) return Color.BLACK;
        if ("light".equals(theme)) return Color.rgb(239, 244, 251);
        if (prefs.getBoolean("studio_custom_colors", false)) {
            return parseColorOr(prefs.getString("background_hex", "#080d1c"), BG);
        }
        String bg = prefs.getString("background", "midnight");
        switch (bg) {
            case "ocean": return Color.rgb(8, 25, 43);
            case "aurora": return Color.rgb(19, 20, 43);
            case "ember": return Color.rgb(34, 19, 25);
            default: return BG;
        }
    }

    private int surface() {
        if ("light".equals(prefs.getString("theme", "dark"))) return Color.WHITE;
        if ("amoled".equals(prefs.getString("theme", "dark"))) return Color.rgb(12, 12, 14);
        if (prefs.getBoolean("studio_custom_colors", false)) {
            return parseColorOr(prefs.getString("surface_hex", "#111c33"), CARD);
        }
        return CARD;
    }

    private int primaryText() {
        return "light".equals(prefs.getString("theme", "dark")) ||
                (prefs.getBoolean("studio_custom_colors", false) && isLightColor(pageBackground()))
                ? Color.rgb(22, 32, 49) : TEXT;
    }

    private int secondaryText() {
        return "light".equals(prefs.getString("theme", "dark")) ||
                (prefs.getBoolean("studio_custom_colors", false) && isLightColor(pageBackground()))
                ? Color.rgb(90, 105, 126) : MUTED;
    }

    private Drawable pageBackgroundDrawable() {
        String theme = prefs.getString("theme", "dark");
        if (prefs.getBoolean("tube_lite_mode", false)
                || prefs.getBoolean("tube_battery_saver", false)
                || (!prefs.getBoolean("design_enabled", false) && !prefs.getBoolean("texture_enabled", false))) {
            return new ColorDrawable(pageBackground());
        }
        int a = pageBackground();
        int b = "amoled".equals(theme) ? Color.BLACK : blend(a, accent(), "light".equals(theme) ? 0.12f : 0.18f);
        if (prefs.getBoolean("design_enabled", false) && !prefs.getBoolean("texture_enabled", false)) {
            a = parseColorOr(prefs.getString("design_bg_a", "#101b2b"), a);
            b = parseColorOr(prefs.getString("design_bg_b", "#1a3046"), b);
        }
        String style = prefs.getBoolean("texture_enabled", false)
                ? prefs.getString("texture_style", "aurora")
                : prefs.getString("design_bg_style", "gradient");
        return new StudioBackgroundDrawable(style, a, b, accent(),
                getResources().getDisplayMetrics().density,
                prefs.getInt("texture_strength", 70));
    }

    private GradientDrawable shape(int color, int stroke, int radius) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        boolean design = prefs.getBoolean("design_enabled", false);
        int actualRadius = design ? prefs.getInt("design_radius", radius) : radius;
        d.setCornerRadius(dp(actualRadius));
        if (stroke != 0) {
            int width = design ? prefs.getInt("design_border_width", 1) : 1;
            String style = design ? prefs.getString("design_border_style", "solid") : "solid";
            if (width > 0 && !"none".equals(style)) {
                int border = design ? parseColorOr(prefs.getString("design_border_color", "#38536b"), stroke) : stroke;
                if ("dashed".equals(style)) d.setStroke(dp(width), border, dp(7), dp(4));
                else if ("dotted".equals(style)) d.setStroke(dp(width), border, dp(2), dp(4));
                else if ("double".equals(style)) d.setStroke(dp(Math.max(2, width * 2)), border);
                else if ("groove".equals(style)) d.setStroke(dp(width), blend(border, Color.WHITE, 0.22f));
                else d.setStroke(dp(width), border);
            }
        }
        return d;
    }

    private int blend(int from, int to, float amount) {
        float a = Math.max(0f, Math.min(1f, amount));
        return Color.rgb(
                Math.round(Color.red(from) * (1f - a) + Color.red(to) * a),
                Math.round(Color.green(from) * (1f - a) + Color.green(to) * a),
                Math.round(Color.blue(from) * (1f - a) + Color.blue(to) * a));
    }

    private final class StudioBackgroundDrawable extends Drawable {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final String style;
        private final int colorA, colorB, glow;
        private final float density;
        private final int intensity;

        StudioBackgroundDrawable(String style, int colorA, int colorB, int glow, float density, int intensity) {
            this.style = style == null ? "gradient" : style;
            this.colorA = colorA;
            this.colorB = colorB;
            this.glow = glow;
            this.density = density;
            this.intensity = Math.max(0, Math.min(100, intensity));
        }

        @Override public void draw(Canvas canvas) {
            android.graphics.Rect bounds = getBounds();
            float w = bounds.width(), h = bounds.height();
            if (w <= 0 || h <= 0) return;
            paint.setAlpha(255);
            paint.setShader("solid".equals(style) ? null :
                    new LinearGradient(bounds.left, bounds.top, bounds.right, bounds.bottom,
                            colorA, colorB, Shader.TileMode.CLAMP));
            paint.setColor(colorA);
            canvas.drawRect(bounds, paint);
            paint.setShader(null);
            if ("aurora".equals(style)) {
                int glowColor = Color.argb(Math.round(45 + intensity * 1.5f),
                        Color.red(glow), Color.green(glow), Color.blue(glow));
                paint.setShader(new RadialGradient(bounds.left + w * 0.78f, bounds.top + h * 0.22f,
                        Math.max(w, h) * 0.72f, new int[]{glowColor, Color.TRANSPARENT},
                        null, Shader.TileMode.CLAMP));
                canvas.drawRect(bounds, paint);
                paint.setShader(null);
            } else if ("grid".equals(style)) {
                paint.setColor(Color.argb(35 + intensity, Color.red(glow), Color.green(glow), Color.blue(glow)));
                paint.setStrokeWidth(Math.max(1f, density));
                for (float x = bounds.left; x <= bounds.right; x += dp(24)) canvas.drawLine(x, bounds.top, x, bounds.bottom, paint);
                for (float y = bounds.top; y <= bounds.bottom; y += dp(24)) canvas.drawLine(bounds.left, y, bounds.right, y, paint);
            } else if ("dots".equals(style)) {
                paint.setColor(Color.argb(45 + intensity, Color.red(glow), Color.green(glow), Color.blue(glow)));
                for (float y = bounds.top + dp(12); y < bounds.bottom; y += dp(24)) {
                    for (float x = bounds.left + dp(12); x < bounds.right; x += dp(24)) {
                        canvas.drawCircle(x, y, Math.max(1f, density * 1.7f), paint);
                    }
                }
            } else if ("glass".equals(style)) {
                for (int i = 0; i < 4; i++) {
                    float y = bounds.top + h * i / 4f + dp(8);
                    paint.setShader(new LinearGradient(bounds.left, y, bounds.right, y + h / 4f,
                            Color.argb(30 + intensity, Color.red(glow), Color.green(glow), Color.blue(glow)),
                            Color.TRANSPARENT, Shader.TileMode.CLAMP));
                    canvas.drawRoundRect(bounds.left + dp(8), y, bounds.right - dp(8),
                            y + h / 4f - dp(12), dp(26), dp(26), paint);
                    paint.setShader(null);
                }
            }
        }

        @Override public void setAlpha(int alpha) { paint.setAlpha(alpha); invalidateSelf(); }
        @Override public void setColorFilter(ColorFilter filter) { paint.setColorFilter(filter); invalidateSelf(); }
        @Override public int getOpacity() { return PixelFormat.OPAQUE; }
    }

    private TextView label(String text, float size, int color, boolean bold) {
        TextView v = new TextView(this);
        v.setText(text);
        v.setTextSize(size);
        v.setTextColor(color);
        v.setGravity(Gravity.CENTER_VERTICAL);
        if (bold) v.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        return v;
    }

    private TextView action(String text, int background, int foreground, Runnable run) {
        TextView v = label(text, 13, foreground, true);
        v.setGravity(Gravity.CENTER);
        v.setPadding(dp(15), dp(10), dp(15), dp(10));
        v.setBackground(shape(background, 0, 16));
        v.setClickable(true);
        v.setFocusable(true);
        v.setOnClickListener(view -> {
            if (prefs.getBoolean("motion_enabled", true) && !prefs.getBoolean("tube_lite_mode", false)
                    && !prefs.getBoolean("tube_battery_saver", false)) {
                v.animate().cancel();
                v.setScaleX(0.94f); v.setScaleY(0.94f);
                v.animate().scaleX(1f).scaleY(1f).setDuration(180).start();
            }
            run.run();
        });
        return v;
    }

    private LinearLayout column() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        return l;
    }

    private LinearLayout row() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.HORIZONTAL);
        l.setGravity(Gravity.CENTER_VERTICAL);
        return l;
    }

    private LinearLayout.LayoutParams lp(int width, int height) {
        return new LinearLayout.LayoutParams(width < 0 ? width : dp(width), height < 0 ? height : dp(height));
    }

    private void buildShell() {
        root = column();
        root.setBackground(pageBackgroundDrawable());
        setContentView(root);

        header = column();
        header.setPadding(dp(18), dp(13), dp(18), dp(12));
        root.addView(header, lp(-1, -2));

        LinearLayout brandRow = row();
        TextView mark = label("A", 18, Color.WHITE, true);
        mark.setGravity(Gravity.CENTER);
        mark.setBackground(shape(accent(), 0, 13));
        brandRow.addView(mark, lp(38, 38));

        LinearLayout brandText = column();
        brandText.setPadding(dp(10), 0, 0, 0);
        brandText.addView(label("ARYANZZ", 11, secondaryText(), true));
        brandText.addView(label("TUBE", 21, primaryText(), true));
        brandRow.addView(brandText, new LinearLayout.LayoutParams(0, dp(44), 1));

        homeSearchButton = action("⌕", surface(), accent(), this::showHomeSearch);
        homeSearchButton.setContentDescription("Cari judul YouTube");
        homeSearchButton.setFocusable(true);
        brandRow.addView(homeSearchButton, lp(44, 44));
        settingsMenuButton = action("⚙", surface(), accent(), this::showTopMenu);
        settingsMenuButton.setContentDescription("Pengaturan");
        brandRow.addView(settingsMenuButton, lp(42, 40));
        header.addView(brandRow);

        searchRow = row();
        searchRow.setPadding(dp(12), 0, dp(5), 0);
        searchRow.setBackground(shape(surface(), LINE, 18));
        searchInput = new EditText(this);
        searchInput.setSingleLine(true);
        searchInput.setInputType(InputType.TYPE_CLASS_TEXT);
        searchInput.setTextSize(14);
        searchInput.setTextColor(primaryText());
        searchInput.setHintTextColor(secondaryText());
        searchInput.setHint("Cari video, Shorts, atau channel YouTube…");
        searchInput.setContentDescription("Pencarian YouTube");
        searchInput.setBackgroundColor(Color.TRANSPARENT);
        searchInput.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        searchInput.setPadding(dp(4), dp(11), dp(4), dp(11));
        searchRow.addView(searchInput, new LinearLayout.LayoutParams(0, dp(48), 1));
        TextView searchIcon = label("⌕", 23, accent(), true);
        searchIcon.setGravity(Gravity.CENTER);
        searchIcon.setContentDescription("Jalankan pencarian YouTube");
        searchIcon.setClickable(true);
        searchIcon.setFocusable(true);
        searchIcon.setOnClickListener(v -> submitSearch());
        searchRow.addView(searchIcon, lp(36, 38));
        header.addView(searchRow, lp(-1, 52));
        LinearLayout.LayoutParams searchMargin = (LinearLayout.LayoutParams) searchRow.getLayoutParams();
        searchMargin.topMargin = dp(13);
        searchRow.setLayoutParams(searchMargin);
        bindSearchInput(searchInput, this::submitSearch);

        headerDivider = new View(this);
        headerDivider.setBackgroundColor(LINE);
        header.addView(headerDivider, lp(-1, 1));

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setClipToPadding(false);
        mainScroll = scroll;
        body = column();
        body.setPadding(dp(18), dp(15), dp(18), dp(24));
        scroll.addView(body);
        scroll.setOnScrollChangeListener((View view, int scrollX, int scrollY, int oldScrollX, int oldScrollY) -> {
            if (scrollY + view.getHeight() >= body.getHeight() - dp(520)) {
                if ("home".equals(currentTab)) {
                    if (activeSearchQuery.isEmpty()) loadHomeFeedPage(true);
                    else if (!searchPaginationFailed) loadMoreSearchResults();
                } else if ("shorts".equals(currentTab)) {
                    loadMoreShortsFeed();
                }
            }
        });
        homeSwipeRefresh = new SwipeRefreshLayout(this);
        homeSwipeRefresh.setColorSchemeColors(accent(), Color.rgb(49, 211, 222));
        homeSwipeRefresh.setOnRefreshListener(this::refreshHomeFeed);
        homeSwipeRefresh.addView(scroll, new SwipeRefreshLayout.LayoutParams(-1, -1));
        root.addView(homeSwipeRefresh, new LinearLayout.LayoutParams(-1, 0, 1));

        nav = row();
        nav.setPadding(dp(6), dp(6), dp(6), dp(6));
        nav.setElevation(dp(12));
        root.addView(nav, lp(-1, 68));
        buildNav();
    }

    private void buildNav() {
        if (nav == null) return;
        nav.removeAllViews();
        nav.setVisibility(View.VISIBLE);
        nav.setGravity(Gravity.CENTER);
        nav.setBackground(shape(surface(), LINE, 18));
        nav.setClickable(true);
        nav.setFocusable(true);
        nav.setContentDescription("Beranda");
        nav.setOnClickListener(v -> openHome());
        // Keep only Beranda in primary navigation; secondary destinations live in Settings.
        TextView homeButton = action("⌂  Beranda", CARD_ALT, accent(), () -> nav.performClick());
        homeButton.setContentDescription("Beranda");
        nav.addView(homeButton, new LinearLayout.LayoutParams(dp(150), -1));
    }

    private void showTopMenu() {
        renderTab("settings");
    }

    private void openHome() {
        if ("home".equals(currentTab) && !activeSearchQuery.isEmpty()) {
            searchRequestToken++;
            searchPaginationFailed = false;
            activeSearchQuery = "";
            videos.clear();
            channelResults.clear();
            videoSearchContinuation = "";
            channelSearchContinuation = "";
            searchLoading = false;
            searchMoreLoading = false;
            if (searchInput != null) searchInput.setText("");
        }
        renderTab("home");
    }

    private void openSecondaryTab(String tab) {
        String origin = currentTab;
        secondaryReturnTab = ("settings".equals(origin) || "home".equals(origin) || "hub".equals(origin))
                ? origin : "home";
        renderTab(tab);
    }

    private void showHomeSearch() {
        if (!"home".equals(currentTab)) return;
        if (searchRow != null) searchRow.setVisibility(View.VISIBLE);
        if (headerDivider != null) headerDivider.setVisibility(View.VISIBLE);
        if (searchInput != null) {
            searchInput.requestFocus();
            searchInput.post(() -> {
                if (!"home".equals(currentTab) || !searchInput.hasFocus()) return;
                InputMethodManager manager = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
                if (manager != null) manager.showSoftInput(searchInput, InputMethodManager.SHOW_IMPLICIT);
            });
        }
    }

    private void updateHeaderForTab(String tab) {
        boolean showSearch = "home".equals(tab);
        if (homeSearchButton != null) homeSearchButton.setVisibility(showSearch ? View.VISIBLE : View.GONE);
        if (searchRow != null) searchRow.setVisibility(showSearch ? View.VISIBLE : View.GONE);
        if (headerDivider != null) headerDivider.setVisibility(View.VISIBLE);
        if (searchInput != null) {
            searchInput.setHint("Cari video, Shorts, atau channel YouTube…");
            searchInput.setTextColor(primaryText());
            searchInput.setHintTextColor(secondaryText());
        }
    }

    private void renderTab(String tab) {
        if ("search".equals(tab)) tab = "home";
        if (!"studio".equals(tab) && studioMotionAnimator != null) {
            studioMotionAnimator.cancel();
            studioMotionAnimator = null;
        }
        String previousTab = currentTab;
        if ("home".equals(tab) && !"home".equals(previousTab)) {
            searchRequestToken++;
            searchPaginationFailed = false;
            activeSearchQuery = "";
            videos.clear();
            channelResults.clear();
            videoSearchContinuation = "";
            channelSearchContinuation = "";
            searchMoreLoading = false;
            searchLoading = false;
            if (searchInput != null) searchInput.setText("");
        }
        currentTab = tab;
        if (body == null) return;
        clearHomeFallbackWebView();
        body.removeAllViews();
        buildNav();
        updateHeaderForTab(tab);
        boolean temporaryPlayerHome = "home".equals(tab) && activeSearchQuery.isEmpty();
        if (temporaryPlayerHome) {
            if (searchRow != null) searchRow.setVisibility(View.GONE);
            if (headerDivider != null) headerDivider.setVisibility(View.GONE);
        }
        if (homeSwipeRefresh != null) {
            boolean canRefresh = "home".equals(tab) && activeSearchQuery.isEmpty();
            homeSwipeRefresh.setEnabled(canRefresh);
            if (!canRefresh) homeSwipeRefresh.setRefreshing(false);
        }
        root.setBackground(pageBackgroundDrawable());
        nav.setBackground(shape(surface(), LINE, 18));
        applySystemBars();
        switch (tab) {
            case "hub": showSettingsHub(); break;
            case "donghua": showDonghua(); break;
            case "library": showLibrary(); break;
            case "studio": showStudio(); break;
            case "profile": showProfile(); break;
            case "settings": showSettings(); break;
            case "downloads": showDownloads(); break;
            case "shorts": showShorts(); break;
            default: showHome(); break;
        }
        if (!"studio".equals(tab) && body.getChildCount() > 0) applyStudioMotion(body.getChildAt(0));
        if (!tab.equals(previousTab) && mainScroll != null) {
            mainScroll.post(() -> mainScroll.scrollTo(0, 0));
        }
    }

    private void showSettingsHub() {
        sectionTitle("Menu", null);
        LinearLayout first = row();
        addHubTile(first, "⚙", "Pengaturan", () -> renderTab("settings"));
        addHubTile(first, "◉", "Nobar", () ->
                startActivity(new Intent(this, WatchPartyActivity.class)));
        addHubRow(first, 10);
    }

    private void addHubRow(LinearLayout row, int topMargin) {
        LinearLayout.LayoutParams params = lp(-1, 96);
        params.topMargin = dp(topMargin);
        body.addView(row, params);
    }

    private void addHubTile(LinearLayout row, String glyph, String title, Runnable run) {
        LinearLayout tile = column();
        tile.setGravity(Gravity.CENTER);
        tile.setPadding(dp(7), dp(8), dp(7), dp(8));
        tile.setBackground(shape(surface(), LINE, 17));

        TextView icon = label(glyph, 24, accent(), true);
        icon.setGravity(Gravity.CENTER);
        tile.addView(icon, lp(-1, 34));

        TextView name = label(title, 12, primaryText(), true);
        name.setGravity(Gravity.CENTER);
        name.setMaxLines(1);
        name.setContentDescription(title);
        name.setClickable(true);
        name.setFocusable(true);
        name.setOnClickListener(v -> run.run());
        tile.addView(name, lp(-1, 22));

        tile.setClickable(true);
        tile.setFocusable(true);
        tile.setContentDescription(title);
        tile.setOnClickListener(v -> run.run());

        LinearLayout.LayoutParams tileLp = new LinearLayout.LayoutParams(0, -1, 1);
        if (row.getChildCount() > 0) tileLp.leftMargin = dp(9);
        row.addView(tile, tileLp);
        animateEntrance(tile, row.getChildCount() - 1);
    }

    private void sectionTitle(String title, String subtitle) {
        body.addView(label(title, 22, primaryText(), true), lp(-1, -2));
        if (subtitle != null && !subtitle.trim().isEmpty()) {
            TextView sub = label(subtitle, 12, secondaryText(), false);
            sub.setPadding(0, dp(3), 0, dp(10));
            body.addView(sub);
        }
    }

    private void showHome() {
        if (!activeSearchQuery.isEmpty()) {
            showSearch();
            return;
        }
        // Temporary home experience during the current player/feed update.
        // The real long-form feed is synced into the playlist inside this WebView.
        addHomeFallbackWebView();
    }

    private void clearHomeFallbackWebView() {
        if (homeFallbackFullscreenView != null) hideHomeFallbackFullscreen();
        WebView old = homeFallbackWebView;
        homeFallbackWebView = null;
        if (old == null) return;
        try {
            old.stopLoading();
            old.loadUrl("about:blank");
            old.setWebChromeClient(null);
            old.setWebViewClient(null);
            old.removeAllViews();
            old.destroy();
        } catch (Exception ignored) {}
    }

    private String readHomePlayerAsset() {
        StringBuilder html = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                getAssets().open("tube-home-player.html"), StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) html.append(line).append('\n');
        } catch (Exception error) {
            throw new IllegalStateException("Pemutar tautan cadangan tidak dapat dibaca.", error);
        }
        return html.toString();
    }

    private String homeFallbackVideosJson() {
        JSONArray items = new JSONArray();
        for (Video video : homeVideos) {
            if (video == null || video.id == null || !video.id.matches("[A-Za-z0-9_-]{11}")) continue;
            JSONObject item = new JSONObject();
            try {
                item.put("id", video.id);
                item.put("title", video.title == null ? "Video YouTube" : video.title);
                item.put("channel", video.channel == null ? "" : video.channel);
                item.put("duration", parseDurationSeconds(video.duration) > 0 ? video.duration : "");
                items.put(item);
            } catch (Exception ignored) {}
        }
        return items.toString();
    }

    private void syncHomeFallbackVideos() {
        if (homeFallbackWebView == null) return;
        String script = "(function(){if(window.setVideos)window.setVideos("
                + homeFallbackVideosJson() + ");if(window.AryanzzTubeReady)window.AryanzzTubeReady();})();";
        homeFallbackWebView.evaluateJavascript(script, null);
    }

    private void requestHomeFallbackMore() {
        if (homeLoading || homeMoreLoading) {
            if (homeFallbackWebView != null) {
                homeFallbackWebView.evaluateJavascript("if(window.setMoreLoading)window.setMoreLoading(false)", null);
            }
            return;
        }
        loadHomeFeedPage(true);
    }

    private void showHomeFallbackFullscreen(View view, WebChromeClient.CustomViewCallback callback) {
        if (homeFallbackFullscreenView != null) {
            callback.onCustomViewHidden();
            return;
        }
        homeFallbackFullscreenView = view;
        homeFallbackFullscreenCallback = callback;
        homeFallbackPreviousUiVisibility = getWindow().getDecorView().getSystemUiVisibility();
        root.setVisibility(View.GONE);
        addContentView(view, new android.view.ViewGroup.LayoutParams(-1, -1));
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    private void hideHomeFallbackFullscreen() {
        if (homeFallbackFullscreenView == null) return;
        android.view.ViewGroup parent = (android.view.ViewGroup) homeFallbackFullscreenView.getParent();
        if (parent != null) parent.removeView(homeFallbackFullscreenView);
        homeFallbackFullscreenView = null;
        WebChromeClient.CustomViewCallback callback = homeFallbackFullscreenCallback;
        homeFallbackFullscreenCallback = null;
        root.setVisibility(View.VISIBLE);
        getWindow().getDecorView().setSystemUiVisibility(homeFallbackPreviousUiVisibility);
        if (callback != null) callback.onCustomViewHidden();
    }

    private void addHomeFallbackWebView() {
        WebView fallback = new WebView(this);
        homeFallbackWebView = fallback;
        fallback.setBackgroundColor(Color.rgb(5, 5, 7));
        fallback.setVerticalScrollBarEnabled(false);
        fallback.setHorizontalScrollBarEnabled(false);
        fallback.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings settings = fallback.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) settings.setSafeBrowsingEnabled(true);

        android.webkit.CookieManager cookies = android.webkit.CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(fallback, true);
        fallback.setWebChromeClient(new WebChromeClient() {
            @Override public void onShowCustomView(View view, CustomViewCallback callback) {
                showHomeFallbackFullscreen(view, callback);
            }

            @Override public void onHideCustomView() {
                hideHomeFallbackFullscreen();
            }
        });
        fallback.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, android.webkit.WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                Uri uri = request.getUrl();
                if ("about".equalsIgnoreCase(uri.getScheme())) return false;
                if ("aryanzztube".equalsIgnoreCase(uri.getScheme())) {
                    if ("refresh".equalsIgnoreCase(uri.getHost())) {
                        main.post(MainActivity.this::refreshHomeFeed);
                        return true;
                    }
                    if ("load-more".equalsIgnoreCase(uri.getHost())) {
                        main.post(MainActivity.this::requestHomeFallbackMore);
                        return true;
                    }
                    if ("search".equalsIgnoreCase(uri.getHost())) {
                        main.post(MainActivity.this::showHomeSearch);
                        return true;
                    }
                }
                return !("https".equalsIgnoreCase(uri.getScheme())
                        && "aryanzz-donwloader.aryanz.workers.dev".equalsIgnoreCase(uri.getHost()));
            }

            @Override public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                syncHomeFallbackVideos();
            }
        });

        body.addView(fallback, lp(-1, dp(650)));
        try {
            String html = readHomePlayerAsset();
            fallback.loadDataWithBaseURL(
                    "https://aryanzz-donwloader.aryanz.workers.dev/tube-home-player/",
                    html, "text/html", "UTF-8", null);
        } catch (Exception error) {
            clearHomeFallbackWebView();
            notice("Pemutar cadangan belum tersedia", safeMessage(error));
        }
    }

    private void showShorts() {
        sectionTitle("Shorts", "Video pendek vertikal · pilih untuk membuka pemutar layar penuh.");
        if (!shortsLoaded && !shortsLoading) {
            notice("Menyiapkan Shorts", "Mengambil video pendek dari YouTube.");
            loadShortsFeed();
            return;
        }
        if (shortsLoading && shortsVideos.isEmpty()) {
            notice("Menyiapkan Shorts", "Mengambil video pendek dari YouTube.");
            return;
        }
        if (shortsVideos.isEmpty()) {
            notice("Shorts belum tersedia", shortsError.isEmpty()
                    ? "Belum ada video pendek yang dapat ditampilkan."
                    : shortsError);
            if (!prefs.getBoolean("tube_lite_mode", false)
                    && !prefs.getBoolean("tube_battery_saver", false)) {
                body.addView(action("Coba lagi", surface(), accent(), () -> {
                    shortsLoaded = false;
                    shortsError = "";
                    loadShortsFeed();
                }), lp(-1, 42));
            }
            return;
        }
        body.addView(action("Segarkan Shorts", surface(), accent(), () -> {
            if (shortsLoading || shortsMoreLoading) return;
            shortsLoaded = false;
            shortsError = "";
            loadShortsFeed();
        }), lp(-1, 42));
        addShortsGrid(shortsVideos);
        if (shortsMoreLoading) {
            body.addView(label("Memuat Shorts berikutnya…", 11, secondaryText(), false), lp(-1, 34));
        } else if (!shortsContinuation.isEmpty()) {
            String moreLabel = shortsError.isEmpty() ? "Muat Shorts berikutnya" : "Coba muat Shorts lagi";
            body.addView(action(moreLabel, surface(), accent(), this::loadMoreShortsFeed), lp(-1, 42));
        }
    }

    private void showSearch() {
        if (activeSearchQuery.isEmpty()) {
            sectionTitle("Cari di YouTube", "Cari video, Shorts, dan channel publik tanpa mencampur katalog Donghua.");
            notice("Mulai mencari", "Masukkan judul video, nama kreator, atau nama channel di kolom pencarian Beranda.");
            return;
        }

        sectionTitle("Hasil pencarian", activeSearchQuery);
        if (searchLoading && videos.isEmpty() && channelResults.isEmpty()) {
            notice("Sedang mencari", "Mengambil hasil video dan channel dari YouTube…");
            return;
        }
        if (!channelResults.isEmpty()) {
            sectionTitle("Channel", "Channel publik yang cocok");
            addChannelList(channelResults);
        }
        List<Video> longResults = new ArrayList<>();
        List<Video> shortResults = new ArrayList<>();
        for (Video video : videos) {
            if (video.shorts) shortResults.add(video);
            else longResults.add(video);
        }
        if (!longResults.isEmpty()) {
            sectionTitle("Video", null);
            addVideoList(longResults);
        }
        if (!shortResults.isEmpty()) {
            sectionTitle("Shorts", null);
            addShortsCarousel(shortResults);
        }
        if (searchMoreLoading) {
            body.addView(label("Memuat halaman berikutnya…", 11, secondaryText(), false), lp(-1, 34));
        } else if (!videoSearchContinuation.isEmpty() || !channelSearchContinuation.isEmpty()) {
            LinearLayout.LayoutParams moreLp = lp(-1, 42);
            moreLp.topMargin = dp(8);
            String moreLabel = searchPaginationFailed ? "Coba muat hasil lagi" : "Muat hasil berikutnya";
            body.addView(action(moreLabel, surface(), accent(), this::loadMoreSearchResults), moreLp);
        }
        if (searchPaginationFailed && !statusMessage.isEmpty()) {
            notice("Halaman berikutnya belum tersedia", statusMessage);
        }
        if (channelResults.isEmpty() && videos.isEmpty()) {
            notice("Belum ada hasil", statusMessage.isEmpty()
                    ? "Coba kata kunci lain atau periksa koneksi internet."
                    : statusMessage);
        }

        LinearLayout.LayoutParams clearParams = lp(-1, 42);
        clearParams.topMargin = dp(8);
        body.addView(action("Hapus pencarian", surface(), accent(), () -> {
            searchRequestToken++;
            searchPaginationFailed = false;
            activeSearchQuery = "";
            videos.clear();
            channelResults.clear();
            videoSearchContinuation = "";
            channelSearchContinuation = "";
            searchMoreLoading = false;
            searchLoading = false;
            statusMessage = "";
            if (searchInput != null) searchInput.setText("");
            renderTab("home");
        }), clearParams);
    }

    private void showDonghua() {
        sectionTitle("Anime & Donghua", null);

        LinearLayout typeTabs = row();
        TextView animeTab = action("Anime", "anime".equals(donghuaType) ? accent() : surface(),
                "anime".equals(donghuaType) ? Color.WHITE : secondaryText(), () -> switchDonghuaType("anime"));
        TextView donghuaTab = action("Donghua", "donghua".equals(donghuaType) ? accent() : surface(),
                "donghua".equals(donghuaType) ? Color.WHITE : secondaryText(), () -> switchDonghuaType("donghua"));
        typeTabs.addView(animeTab, new LinearLayout.LayoutParams(0, dp(40), 1));
        LinearLayout.LayoutParams donghuaTabLp = new LinearLayout.LayoutParams(0, dp(40), 1);
        donghuaTabLp.leftMargin = dp(8);
        typeTabs.addView(donghuaTab, donghuaTabLp);
        LinearLayout.LayoutParams typeTabsLp = lp(-1, 44);
        typeTabsLp.bottomMargin = dp(8);
        body.addView(typeTabs, typeTabsLp);

        android.widget.HorizontalScrollView sortScroller = new android.widget.HorizontalScrollView(this);
        sortScroller.setHorizontalScrollBarEnabled(false);
        LinearLayout sortRow = row();
        String[][] sortOptions = new String[][]{
                {"Populer", "POPULARITY_DESC"},
                {"Trending", "TRENDING_DESC"},
                {"Terbaru", "START_DATE_DESC"},
                {"Update", "UPDATED_AT_DESC"}
        };
        for (String[] option : sortOptions) {
            boolean selected = donghuaSort.equals(option[1]);
            TextView chip = action(option[0], selected ? accent() : surface(),
                    selected ? Color.WHITE : secondaryText(), () -> {
                        if (donghuaSort.equals(option[1])) return;
                        donghuaSort = option[1];
                        loadDonghuaCatalog(false);
                    });
            LinearLayout.LayoutParams chipLp = lp(-2, 34);
            chipLp.rightMargin = dp(7);
            sortRow.addView(chip, chipLp);
        }
        sortScroller.addView(sortRow);
        LinearLayout.LayoutParams sortLp = lp(-1, 40);
        sortLp.bottomMargin = dp(5);
        body.addView(sortScroller, sortLp);

        android.widget.HorizontalScrollView genreScroller = new android.widget.HorizontalScrollView(this);
        genreScroller.setHorizontalScrollBarEnabled(false);
        LinearLayout genreRow = row();
        String[][] genres = new String[][]{
                {"Semua", ""}, {"Action", "action"}, {"Adventure", "adventure"},
                {"Comedy", "comedy"}, {"Drama", "drama"}, {"Fantasy", "fantasy"},
                {"Horror", "horror"}, {"Mystery", "mystery"}, {"Psychological", "psychological"},
                {"Romance", "romance"}, {"Sci-Fi", "sci-fi"}, {"Slice of Life", "slice-of-life"},
                {"Sports", "sports"}, {"Supernatural", "supernatural"}, {"Thriller", "thriller"}
        };
        if (!donghuaGenres.isEmpty()) {
            genres = new String[donghuaGenres.size() + 1][2];
            genres[0] = new String[]{"Semua", ""};
            for (int i = 0; i < donghuaGenres.size(); i++) genres[i + 1] = donghuaGenres.get(i);
        }
        for (String[] genre : genres) {
            boolean selected = donghuaGenre.equals(genre[1]);
            TextView chip = action(genre[0], selected ? accent() : surface(),
                    selected ? Color.WHITE : secondaryText(), () -> {
                        donghuaGenre = genre[1];
                        donghuaQuery = "";
                        if (donghuaSearchInput != null) donghuaSearchInput.setText("");
                        loadDonghuaCatalog(false);
                    });
            LinearLayout.LayoutParams chipLp = lp(-2, 36);
            chipLp.rightMargin = dp(7);
            genreRow.addView(chip, chipLp);
        }
        genreScroller.addView(genreRow);
        LinearLayout.LayoutParams genreParams = lp(-1, 42);
        genreParams.bottomMargin = dp(7);
        body.addView(genreScroller, genreParams);

        LinearLayout searchRow = row();
        searchRow.setGravity(Gravity.CENTER_VERTICAL);
        searchRow.setPadding(dp(11), 0, dp(5), 0);
        searchRow.setBackground(shape(surface(), LINE, 14));
        donghuaSearchInput = new EditText(this);
        donghuaSearchInput.setSingleLine(true);
        donghuaSearchInput.setInputType(InputType.TYPE_CLASS_TEXT);
        donghuaSearchInput.setTextSize(13);
        donghuaSearchInput.setTextColor(primaryText());
        donghuaSearchInput.setHintTextColor(secondaryText());
        donghuaSearchInput.setHint("anime".equals(donghuaType) ? "Cari judul Anime" : "Cari judul Donghua");
        donghuaSearchInput.setContentDescription("Pencarian " + ("anime".equals(donghuaType) ? "Anime" : "Donghua"));
        donghuaSearchInput.setBackgroundColor(Color.TRANSPARENT);
        donghuaSearchInput.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        donghuaSearchInput.setText(donghuaQuery);
        searchRow.addView(donghuaSearchInput, new LinearLayout.LayoutParams(0, dp(46), 1));
        TextView donghuaSearchIcon = label("⌕", 22, accent(), true);
        donghuaSearchIcon.setGravity(Gravity.CENTER);
        donghuaSearchIcon.setContentDescription("Jalankan pencarian katalog");
        donghuaSearchIcon.setClickable(true);
        donghuaSearchIcon.setFocusable(true);
        donghuaSearchIcon.setOnClickListener(v -> submitDonghuaSearch());
        searchRow.addView(donghuaSearchIcon, lp(34, 38));
        bindSearchInput(donghuaSearchInput, this::submitDonghuaSearch);
        LinearLayout.LayoutParams searchParams = lp(-1, 48);
        searchParams.bottomMargin = dp(12);
        body.addView(searchRow, searchParams);

        LinearLayout tools = row();
        tools.addView(action("↻  Perbarui", surface(), secondaryText(), () -> loadDonghuaCatalog(false)),
                new LinearLayout.LayoutParams(0, dp(38), 1));
        TextView schedule = action("▦  Jadwal tayang", surface(), secondaryText(), () -> {
            startActivity(new Intent(this, DonghuaScheduleActivity.class));
        });
        LinearLayout.LayoutParams scheduleLp = new LinearLayout.LayoutParams(0, dp(38), 1);
        scheduleLp.leftMargin = dp(8);
        tools.addView(schedule, scheduleLp);
        LinearLayout.LayoutParams toolsParams = lp(-1, 42);
        toolsParams.bottomMargin = dp(10);
        body.addView(tools, toolsParams);
        sectionTitle(donghuaQuery.isEmpty() ? ("anime".equals(donghuaType) ? "Jelajahi Anime" : "Jelajahi Donghua") : "Hasil pencarian", null);

        if (donghuaLoading && donghuaItems.isEmpty()) {
            body.addView(label("Memuat katalog…", 13, secondaryText(), false), lp(-1, 54));
        } else if (!donghuaItems.isEmpty()) {
            addDonghuaGrid(donghuaItems);
        } else {
            notice("Belum ada judul", donghuaError.isEmpty()
                    ? "Belum ada judul yang cocok. Coba genre atau kata kunci lain."
                    : donghuaError);
            body.addView(action("Coba lagi", accent(), Color.WHITE,
                    () -> loadDonghuaCatalog(false)), lp(-1, 40));
        }
        if (donghuaLoading && !donghuaItems.isEmpty()) {
            body.addView(label("Memuat judul berikutnya…", 11, secondaryText(), false), lp(-1, 34));
        } else if (donghuaHasMore && !donghuaItems.isEmpty()) {
            if (!donghuaError.isEmpty()) notice("Halaman katalog belum tersedia", donghuaError);
            body.addView(action(donghuaError.isEmpty() ? "Muat lainnya" : "Coba muat lagi", surface(), accent(),
                    () -> loadDonghuaCatalog(true)), lp(-1, 40));
        }
        if (!donghuaLoaded && !donghuaLoading) loadDonghuaCatalog(false);
        if (!donghuaGenresLoaded && !donghuaGenresLoading) loadDonghuaGenres();
    }

    private void switchDonghuaType(String type) {
        if (!"anime".equals(type) && !"donghua".equals(type)) return;
        if (donghuaType.equals(type)) return;
        donghuaType = type;
        donghuaGenre = "";
        donghuaQuery = "";
        donghuaRequestToken++;
        donghuaLoading = false;
        donghuaItems.clear();
        donghuaPage = 0;
        donghuaHasMore = true;
        donghuaLoaded = false;
        donghuaError = "";
        if (donghuaSearchInput != null) donghuaSearchInput.setText("");
        renderTab("donghua");
    }

    private void loadDonghuaGenres() {
        if (donghuaGenresLoading || donghuaGenresLoaded) return;
        donghuaGenresLoading = true;
        io.execute(() -> {
            List<String[]> parsed = new ArrayList<>();
            try {
                JSONObject response = requestJson(DONGHUA_GENRES_API, null);
                JSONArray items = response.optJSONArray("genres");
                if (response.optBoolean("ok", false) && items != null) {
                    for (int i = 0; i < items.length(); i++) {
                        JSONObject item = items.optJSONObject(i);
                        if (item == null) continue;
                        String name = item.optString("name", "").trim();
                        String slug = item.optString("slug", "").trim();
                        if (!name.isEmpty() && !slug.isEmpty()) parsed.add(new String[]{name, slug});
                    }
                }
            } catch (Exception ignored) {
                // The complete built-in genre list remains available when the API is offline.
            }
            main.post(() -> {
                donghuaGenres.clear();
                donghuaGenres.addAll(parsed);
                donghuaGenresLoading = false;
                donghuaGenresLoaded = true;
                if ("donghua".equals(currentTab)) renderTab("donghua");
            });
        });
    }

    private void submitDonghuaSearch() {
        hideKeyboard(donghuaSearchInput);
        if (donghuaSearchInput != null) donghuaQuery = donghuaSearchInput.getText().toString().trim();
        if (!donghuaQuery.isEmpty()) donghuaGenre = "";
        loadDonghuaCatalog(false);
    }

    private void loadDonghuaCatalog(boolean append) {
        // A new search or genre selection supersedes an in-flight catalogue request.
        // Only pagination is blocked while another page request is active.
        if (append && (donghuaLoading || !donghuaHasMore)) return;
        final int requestToken = ++donghuaRequestToken;
        final int requestedPage = append ? donghuaPage + 1 : 1;
        final String query = donghuaQuery;
        final String genre = donghuaGenre;
        final String requestedType = donghuaType;
        final String requestedSort = donghuaSort;
        donghuaLoading = true;
        donghuaError = "";
        if (!append) {
            donghuaLoaded = false;
            donghuaItems.clear();
            donghuaPage = 0;
            donghuaHasMore = true;
        }
        if ("donghua".equals(currentTab)) renderTab("donghua");
        io.execute(() -> {
            List<DonghuaItem> parsed = new ArrayList<>();
            boolean hasMore = false;
            String error = "";
            try {
                String endpoint = DONGHUA_CATALOG_API + "?type=" + URLEncoder.encode(requestedType, "UTF-8") + "&page=" + requestedPage;
                endpoint += "&sort=" + URLEncoder.encode(requestedSort, "UTF-8");
                if (!query.isEmpty()) endpoint += "&q=" + URLEncoder.encode(query, "UTF-8");
                else if (!genre.isEmpty()) endpoint += "&genre=" + URLEncoder.encode(genre, "UTF-8");
                JSONObject response = requestJson(endpoint, null);
                JSONArray items = response.optJSONArray("items");
                if (items != null) {
                    for (int i = 0; i < items.length(); i++) {
                        JSONObject item = items.optJSONObject(i);
                        if (item != null && !item.optString("id").isEmpty() && !item.optString("pageUrl").isEmpty()) parsed.add(new DonghuaItem(item));
                    }
                }
                if (!response.optBoolean("ok", false)) error = response.optString("error", "Katalog belum tersedia.");
                hasMore = response.optBoolean("hasMore", false);
            } catch (Exception e) {
                error = e.getMessage() == null ? "Koneksi katalog gagal. Periksa jaringan lalu coba lagi." : e.getMessage();
            }
            final boolean nextHasMore = hasMore;
            final String finalError = error;
            main.post(() -> {
                if (requestToken != donghuaRequestToken) return;
                if (!finalError.isEmpty() && parsed.isEmpty()) {
                    // Keep the page cursor on failure so the same page can be retried.
                    donghuaError = finalError;
                } else {
                    if (!append) donghuaItems.clear();
                    Set<String> seen = new HashSet<>();
                    for (DonghuaItem item : donghuaItems) seen.add(item.id);
                    for (DonghuaItem item : parsed) if (seen.add(item.id)) donghuaItems.add(item);
                    donghuaPage = requestedPage;
                    donghuaHasMore = nextHasMore;
                    donghuaError = "";
                }
                donghuaLoading = false;
                donghuaLoaded = true;
                if ("donghua".equals(currentTab)) renderTab("donghua");
            });
        });
    }

    private void addDonghuaList(List<DonghuaItem> list) {
        for (DonghuaItem item : new ArrayList<>(list)) {
            LinearLayout card = row();
            card.setPadding(dp(8), dp(8), dp(9), dp(8));
            card.setBackground(shape(surface(), LINE, 16));
            ImageView poster = new ImageView(this);
            poster.setScaleType(ImageView.ScaleType.CENTER_CROP);
            poster.setBackground(shape(CARD_ALT, 0, 10));
            card.addView(poster, lp(86, 116));
            if (!item.image.isEmpty()) loadThumbnail(item.image, poster);
            LinearLayout details = column();
            details.setPadding(dp(10), 0, dp(5), 0);
            TextView title = label(item.title, 13, primaryText(), true);
            title.setMaxLines(2);
            details.addView(title);
            TextView latest = label(item.latestTitle, 11, secondaryText(), false);
            latest.setMaxLines(2);
            LinearLayout.LayoutParams latestLp = lp(-1, -2);
            latestLp.topMargin = dp(4);
            details.addView(latest, latestLp);
            String metaText = item.episode;
            if (!item.language.isEmpty()) metaText += (metaText.isEmpty() ? "" : " · ") + item.language;
            if (!item.type.isEmpty()) metaText += (metaText.isEmpty() ? "" : " · ") + item.type;
            TextView meta = label(metaText, 10, accent(), true);
            LinearLayout.LayoutParams metaLp = lp(-1, -2);
            metaLp.topMargin = dp(5);
            details.addView(meta, metaLp);
            card.addView(details, new LinearLayout.LayoutParams(0, -2, 1));
            card.setClickable(true);
            card.setOnClickListener(v -> {
                String seriesUrl = item.seriesUrl;
                if (!item.id.isEmpty()) openDonghuaEpisodes(item.id, item.title, donghuaType);
                else openDonghuaPage(seriesUrl.isEmpty() ? item.pageUrl : seriesUrl);
            });
            LinearLayout.LayoutParams p = lp(-1, -2);
            p.bottomMargin = dp(9);
            body.addView(card, p);
        }
    }

    private void addDonghuaGrid(List<DonghuaItem> list) {
        LinearLayout grid = column();
        for (int i = 0; i < list.size(); i += 2) {
            LinearLayout line = row();
            line.setGravity(Gravity.TOP);
            line.addView(donghuaTile(list.get(i)), new LinearLayout.LayoutParams(0, -2, 1));
            if (i + 1 < list.size()) {
                line.addView(new View(this), lp(10, 1));
                line.addView(donghuaTile(list.get(i + 1)), new LinearLayout.LayoutParams(0, -2, 1));
            } else {
                line.addView(new View(this), new LinearLayout.LayoutParams(0, 1, 1));
            }
            LinearLayout.LayoutParams rowLp = lp(-1, -2);
            rowLp.bottomMargin = dp(13);
            grid.addView(line, rowLp);
        }
        body.addView(grid);
    }

    private LinearLayout donghuaTile(DonghuaItem item) {
        LinearLayout tile = column();
        tile.setBackground(shape(surface(), LINE, 15));
        tile.setClipToOutline(true);
        ImageView poster = new ImageView(this);
        poster.setScaleType(ImageView.ScaleType.CENTER_CROP);
        poster.setBackgroundColor(CARD_ALT);
        tile.addView(poster, lp(-1, 190));
        if (item.image != null && !item.image.isEmpty()) loadThumbnail(item.image, poster);

        LinearLayout text = column();
        text.setPadding(dp(10), dp(9), dp(10), dp(10));
        TextView title = label(item.title, 13, primaryText(), true);
        title.setMaxLines(2);
        text.addView(title, lp(-1, -2));
        String latest = item.latestTitle == null || item.latestTitle.isEmpty() ? item.episode : item.latestTitle;
        if (latest != null && !latest.isEmpty()) {
            TextView latestLabel = label(latest, 10, secondaryText(), false);
            latestLabel.setMaxLines(1);
            LinearLayout.LayoutParams latestLp = lp(-1, -2);
            latestLp.topMargin = dp(4);
            text.addView(latestLabel, latestLp);
        }
        String metaText = item.language == null ? "" : item.language;
        if (item.type != null && !item.type.isEmpty()) metaText += (metaText.isEmpty() ? "" : " · ") + item.type;
        TextView meta = label(metaText, 10, accent(), true);
        LinearLayout.LayoutParams metaLp = lp(-1, -2);
        metaLp.topMargin = dp(5);
        text.addView(meta, metaLp);
        tile.addView(text);
        tile.setClickable(true);
        tile.setFocusable(true);
        tile.setOnClickListener(v -> {
            String seriesUrl = item.seriesUrl;
            if (!item.id.isEmpty()) openDonghuaEpisodes(item.id, item.title, donghuaType);
            else openDonghuaPage(seriesUrl.isEmpty() ? item.pageUrl : seriesUrl);
        });
        return tile;
    }

    private void openDonghuaEpisodes(String mediaId, String title, String catalogType) {
        Intent intent = new Intent(this, DonghuaEpisodesActivity.class);
        intent.putExtra("media_id", mediaId);
        intent.putExtra("catalog_type", catalogType);
        intent.putExtra("title", title);
        startActivity(intent);
    }

    private void openDonghuaPage(String url) {
        Intent intent = new Intent(this, DonghuaActivity.class);
        intent.putExtra("url", url);
        startActivity(intent);
    }

    private LinearLayout.LayoutParams weightLp() {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, dp(38), 1);
        p.setMargins(dp(3), dp(8), dp(3), dp(8));
        return p;
    }

    private void showLibrary() {
        sectionTitle("Koleksi", "Video tersimpan dan riwayat tontonan di perangkat ini.");
        LinearLayout tabs = row();
        tabs.setPadding(0, dp(4), 0, dp(12));
        TextView savedTab = action("Tersimpan", "saved".equals(libraryMode) ? accent() : surface(),
                "saved".equals(libraryMode) ? Color.WHITE : secondaryText(), () -> {
                    libraryMode = "saved";
                    renderTab("library");
                });
        TextView historyTab = action("Riwayat", "history".equals(libraryMode) ? accent() : surface(),
                "history".equals(libraryMode) ? Color.WHITE : secondaryText(), () -> {
                    libraryMode = "history";
                    renderTab("library");
                });
        tabs.addView(savedTab, new LinearLayout.LayoutParams(0, dp(40), 1));
        LinearLayout.LayoutParams historyParams = new LinearLayout.LayoutParams(0, dp(40), 1);
        historyParams.leftMargin = dp(8);
        tabs.addView(historyTab, historyParams);
        body.addView(tabs);

        List<Video> active = "history".equals(libraryMode) ? historyVideos : savedVideos;
        if (active.isEmpty()) {
            notice("Belum ada " + ("history".equals(libraryMode) ? "riwayat tontonan" : "video tersimpan"),
                    "Video yang kamu buka atau simpan akan muncul di sini.");
            return;
        }
        addVideoList(active);
        TextView clear = action("Hapus " + ("history".equals(libraryMode) ? "riwayat" : "koleksi"),
                surface(), secondaryText(), () -> {
                    if ("history".equals(libraryMode)) {
                        historyVideos.clear();
                        prefs.edit().remove("history_videos").apply();
                    } else {
                        savedVideos.clear();
                        prefs.edit().remove("saved_videos").apply();
                    }
                    renderTab("library");
                });
        LinearLayout.LayoutParams clearParams = lp(-1, 42);
        clearParams.topMargin = dp(4);
        body.addView(clear, clearParams);
    }

    private void addProfileMenu(String title, String subtitle, Runnable run) {
        LinearLayout item = row();
        item.setGravity(Gravity.CENTER_VERTICAL);
        item.setPadding(dp(13), dp(10), dp(11), dp(10));
        item.setBackground(shape(surface(), LINE, 15));

        LinearLayout copy = column();
        copy.setGravity(Gravity.CENTER_VERTICAL);
        copy.addView(label(title, 13, primaryText(), true), lp(-1, 23));
        if (subtitle != null && !subtitle.trim().isEmpty()) {
            copy.addView(label(subtitle, 10, secondaryText(), false), lp(-1, 19));
        }
        item.addView(copy, new LinearLayout.LayoutParams(0, -2, 1));

        TextView arrow = label("›", 24, secondaryText(), false);
        arrow.setGravity(Gravity.CENTER);
        item.addView(arrow, lp(24, 38));
        item.setContentDescription(title);
        item.setClickable(true);
        item.setFocusable(true);
        item.setOnClickListener(v -> {
            if (run != null) run.run();
        });
        LinearLayout.LayoutParams params = lp(-1, -2);
        params.topMargin = dp(7);
        body.addView(item, params);
    }

    private void addProfileMenuGroup(String[][] entries, Runnable[] actions) {
        if (entries == null || actions == null || entries.length != actions.length) return;
        LinearLayout group = column();
        group.setPadding(dp(8), dp(5), dp(8), dp(5));
        group.setBackground(shape(surface(), LINE, 18));
        for (int i = 0; i < entries.length; i++) {
            final int index = i;
            String[] entry = entries[i];
            if (entry == null || entry.length < 3) continue;
            LinearLayout item = row();
            item.setGravity(Gravity.CENTER_VERTICAL);
            item.setMinimumHeight(dp(68));
            item.setPadding(dp(8), dp(7), dp(10), dp(7));

            TextView glyph = label(entry[0], 18, accent(), true);
            glyph.setGravity(Gravity.CENTER);
            glyph.setBackground(shape(blend(surface(), accent(), 0.16f), 0, 13));
            item.addView(glyph, lp(42, 42));

            LinearLayout copy = column();
            copy.setGravity(Gravity.CENTER_VERTICAL);
            copy.setPadding(dp(12), 0, dp(8), 0);
            copy.addView(label(entry[1], 14, primaryText(), true), lp(-1, 23));
            copy.addView(label(entry[2], 11, secondaryText(), false), lp(-1, 19));
            item.addView(copy, new LinearLayout.LayoutParams(0, -2, 1));

            TextView arrow = label("›", 24, secondaryText(), false);
            arrow.setGravity(Gravity.CENTER);
            item.addView(arrow, lp(24, 38));
            item.setContentDescription(entry[1] + ". " + entry[2]);
            item.setClickable(true);
            item.setFocusable(true);
            item.setOnClickListener(v -> actions[index].run());
            group.addView(item, lp(-1, -2));

            if (i < entries.length - 1) {
                View divider = new View(this);
                divider.setBackgroundColor(blend(surface(), secondaryText(), 0.18f));
                LinearLayout.LayoutParams dividerLp = new LinearLayout.LayoutParams(-1, dp(1));
                dividerLp.leftMargin = dp(60);
                dividerLp.rightMargin = dp(12);
                group.addView(divider, dividerLp);
            }
        }
        LinearLayout.LayoutParams groupLp = lp(-1, -2);
        groupLp.topMargin = dp(7);
        body.addView(group, groupLp);
    }

    private void addProfileSectionTitle(String title) {
        TextView heading = label(title, 14, secondaryText(), true);
        heading.setLetterSpacing(0.025f);
        LinearLayout.LayoutParams params = lp(-1, 34);
        params.topMargin = dp(12);
        body.addView(heading, params);
    }

    private void showProfile() {
        int exp = Math.max(0, prefs.getInt("tube_profile_exp", 0));
        int coins = Math.max(0, prefs.getInt("tube_profile_coins", 0));
        int level = (exp / 1000) + 1;
        int progress = exp % 1000;
        int streak = Math.max(0, prefs.getInt("tube_checkin_streak", 0));
        boolean checkedToday = tubeTodayKey().equals(prefs.getString("tube_checkin_date", ""));
        boolean youtubeConnected = accessToken != null && !accessToken.isEmpty();

        TextView heading = label("Profil", 25, primaryText(), true);
        body.addView(heading, lp(-1, 36));
        body.addView(label("Akun, koleksi, dan preferensi pribadimu.", 12, secondaryText(), false),
                lp(-1, 25));

        int[][] accountBackgrounds = new int[][]{
                {Color.rgb(27, 86, 140), Color.rgb(14, 25, 53)},
                {Color.rgb(111, 67, 173), Color.rgb(25, 20, 58)},
                {Color.rgb(15, 126, 137), Color.rgb(10, 36, 52)},
                {Color.rgb(68, 77, 99), Color.rgb(12, 17, 31)}
        };
        int backgroundIndex = Math.max(0, Math.min(accountBackgrounds.length - 1,
                prefs.getInt("profile_background", 0)));
        LinearLayout hero = row();
        hero.setGravity(Gravity.CENTER_VERTICAL);
        hero.setPadding(dp(16), dp(16), dp(16), dp(16));
        GradientDrawable heroBg = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                accountBackgrounds[backgroundIndex]);
        heroBg.setCornerRadius(dp(22));
        hero.setBackground(heroBg);

        FrameLayout avatarFrame = new FrameLayout(this);
        avatarFrame.setPadding(dp(3), dp(3), dp(3), dp(3));
        avatarFrame.setBackground(avatarFrameBackground());
        ImageView avatar = new ImageView(this);
        avatar.setScaleType(ImageView.ScaleType.CENTER_CROP);
        avatar.setBackground(shape(Color.WHITE, 0, 50));
        avatar.setClipToOutline(true);
        avatarFrame.addView(avatar, new FrameLayout.LayoutParams(-1, -1));
        avatarFrame.setOnClickListener(v -> chooseAvatar());
        avatarFrame.setContentDescription("Ganti foto profil");
        int avatarSize = Math.max(48, Math.min(104, prefs.getInt("avatar_size_dp", 66)));
        hero.addView(avatarFrame, lp(avatarSize, avatarSize));
        loadAvatar(avatar);

        LinearLayout identity = column();
        identity.setGravity(Gravity.CENTER_VERTICAL);
        identity.setPadding(dp(13), 0, 0, 0);
        String displayName = channelTitle == null || channelTitle.trim().isEmpty()
                ? "Pengguna ARYANZZ" : channelTitle.trim();
        identity.addView(label(displayName, 16, Color.WHITE, true), lp(-1, 27));
        identity.addView(label(youtubeConnected ? "Google / YouTube terhubung" : "Akun lokal",
                11, Color.rgb(226, 236, 255), false), lp(-1, 21));
        identity.addView(label("LEVEL " + level + "   ·   " + coins + " koin",
                10, Color.WHITE, true), lp(-1, 20));
        hero.addView(identity, new LinearLayout.LayoutParams(0, -2, 1));
        body.addView(hero, lp(-1, -2));
        animateEntrance(hero, 0);

        LinearLayout stats = row();
        String[][] values = new String[][]{
                {"TONTONAN", String.valueOf(historyVideos.size())},
                {"TERSIMPAN", String.valueOf(savedVideos.size())},
                {"STREAK", streak + " hari"}
        };
        for (int i = 0; i < values.length; i++) {
            LinearLayout stat = column();
            stat.setGravity(Gravity.CENTER);
            stat.setPadding(dp(6), dp(9), dp(6), dp(9));
            stat.setBackground(shape(surface(), LINE, 15));
            stat.addView(label(values[i][0], 9, secondaryText(), true));
            stat.addView(label(values[i][1], 16, primaryText(), true));
            LinearLayout.LayoutParams statLp = new LinearLayout.LayoutParams(0, dp(66), 1);
            if (i > 0) statLp.leftMargin = dp(7);
            stats.addView(stat, statLp);
        }
        LinearLayout.LayoutParams statsLp = lp(-1, 66);
        statsLp.topMargin = dp(10);
        body.addView(stats, statsLp);

        LinearLayout activity = column();
        activity.setPadding(dp(14), dp(12), dp(14), dp(12));
        activity.setBackground(shape(surface(), LINE, 17));
        LinearLayout activityTop = row();
        activityTop.addView(label("Aktivitas akun", 13, primaryText(), true),
                new LinearLayout.LayoutParams(0, -2, 1));
        activityTop.addView(label(exp + " EXP", 10, secondaryText(), true));
        activity.addView(activityTop);
        LinearLayout levelRow = row();
        levelRow.setPadding(0, dp(5), 0, 0);
        levelRow.addView(label("Level " + level, 11, secondaryText(), false),
                new LinearLayout.LayoutParams(0, -2, 1));
        levelRow.addView(label((1000 - progress) + " EXP ke level berikutnya", 10,
                secondaryText(), false));
        activity.addView(levelRow);
        android.widget.ProgressBar levelBar = new android.widget.ProgressBar(
                this, null, android.R.attr.progressBarStyleHorizontal);
        levelBar.setMax(1000);
        levelBar.setProgress(progress);
        levelBar.setProgressTintList(android.content.res.ColorStateList.valueOf(accent()));
        LinearLayout.LayoutParams levelBarLp = lp(-1, 6);
        levelBarLp.topMargin = dp(7);
        activity.addView(levelBar, levelBarLp);

        LinearLayout dailyRow = row();
        dailyRow.setGravity(Gravity.CENTER_VERTICAL);
        dailyRow.setPadding(0, dp(10), 0, 0);
        LinearLayout dailyCopy = column();
        dailyCopy.addView(label("Hadiah harian", 12, primaryText(), true));
        dailyCopy.addView(label(checkedToday ? "Sudah diklaim hari ini" : "+125 EXP  ·  +5 koin",
                10, secondaryText(), false));
        dailyRow.addView(dailyCopy, new LinearLayout.LayoutParams(0, -2, 1));
        dailyRow.addView(action(checkedToday ? "✓ Diklaim" : "Klaim",
                checkedToday ? CARD_ALT : accent(), Color.WHITE, this::claimDailyCheckin), lp(96, 36));
        activity.addView(dailyRow);
        LinearLayout.LayoutParams activityLp = lp(-1, -2);
        activityLp.topMargin = dp(10);
        body.addView(activity, activityLp);

        addProfileSectionTitle("Akun Google");
        LinearLayout account = row();
        account.setGravity(Gravity.CENTER_VERTICAL);
        account.setPadding(dp(13), dp(11), dp(11), dp(11));
        account.setBackground(shape(surface(), LINE, 17));
        TextView googleMark = label("G", 19, accent(), true);
        googleMark.setGravity(Gravity.CENTER);
        googleMark.setBackground(shape(blend(surface(), accent(), 0.16f), 0, 13));
        account.addView(googleMark, lp(42, 42));
        LinearLayout accountCopy = column();
        accountCopy.setGravity(Gravity.CENTER_VERTICAL);
        accountCopy.setPadding(dp(11), 0, dp(7), 0);
        accountCopy.addView(label("Google / YouTube", 13, primaryText(), true), lp(-1, 22));
        accountCopy.addView(label(youtubeConnected ? "Akun sudah terhubung" : "Hubungkan untuk akses channel",
                10, secondaryText(), false), lp(-1, 19));
        account.addView(accountCopy, new LinearLayout.LayoutParams(0, -2, 1));
        account.addView(action(youtubeConnected ? "Keluar" : "Masuk",
                youtubeConnected ? CARD_ALT : accent(), Color.WHITE,
                youtubeConnected ? this::disconnectYoutube : this::startYoutubeAuthorization), lp(82, 36));
        LinearLayout.LayoutParams accountLp = lp(-1, -2);
        accountLp.topMargin = dp(7);
        body.addView(account, accountLp);

        addProfileSectionTitle("Koleksi & aktivitas");
        addProfileMenuGroup(new String[][]{
                {"▣", "Koleksi & riwayat", "Video tersimpan dan riwayat tontonan"},
                {"◇", "Pencapaian", "Lihat badge dan target aktivitas"}
        }, new Runnable[]{
                () -> renderTab("library"),
                this::showAchievementsDialog
        });

        addProfileSectionTitle("Personalisasi");
        addProfileMenuGroup(new String[][]{
                {"✦", "Style Shop", "Tema dan aksen tampilan"},
                {"◉", "Latar akun", "Pilih suasana kartu profil"},
                {"◎", "Foto profil", "Ganti atau hapus avatar"}
        }, new Runnable[]{
                this::showStyleShop,
                this::showAccountBackgroundPicker,
                this::chooseAvatar
        });

        addProfileSectionTitle("Aplikasi & keamanan");
        addProfileMenuGroup(new String[][]{
                {"⚙", "Pengaturan", "Tema, pemutaran, dan performa"},
                {"↻", "Pembaruan", "Periksa versi ARYANZZ Tube terbaru"},
                {"⌑", "Privasi", "Kebijakan dan informasi data"}
        }, new Runnable[]{
                this::showTubeSettings,
                () -> checkForUpdates(true),
                this::openPrivacyPage
        });

        TextView version = label("ARYANZZ Tube  ·  " + BuildConfig.VERSION_NAME
                + "  ·  build " + BuildConfig.VERSION_CODE, 10, secondaryText(), false);
        version.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams versionLp = lp(-1, 34);
        versionLp.topMargin = dp(9);
        body.addView(version, versionLp);
    }

    private void showAchievementsDialog() {
        int watched = historyVideos.size();
        int saved = savedVideos.size();
        int streak = Math.max(0, prefs.getInt("tube_checkin_streak", 0));
        StringBuilder details = new StringBuilder();
        details.append(watched >= 1 ? "✓ " : "◇ ").append("Penonton · ")
                .append(watched >= 1 ? "Terbuka" : "Tonton 1 video").append("\n\n");
        details.append(saved >= 3 ? "✓ " : "◇ ").append("Kolektor · ")
                .append(saved >= 3 ? "Terbuka" : "Simpan 3 video").append("\n\n");
        details.append(streak >= 3 ? "✓ " : "◇ ").append("Konsisten · ")
                .append(streak >= 3 ? "Terbuka" : "Cek-in 3 hari berturut-turut").append("\n\n");
        details.append(watched >= 10 ? "✓ " : "◇ ").append("Penjelajah · ")
                .append(watched >= 10 ? "Terbuka" : "Tonton 10 video");
        new AlertDialog.Builder(this)
                .setTitle("Pencapaian")
                .setMessage(details.toString())
                .setPositiveButton("Tutup", null)
                .show();
    }

    private String tubeTodayKey() {
        return new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US)
                .format(new java.util.Date());
    }

    private void claimDailyCheckin() {
        String today = tubeTodayKey();
        String previous = prefs.getString("tube_checkin_date", "");
        if (today.equals(previous)) {
            toast("Cek-in hari ini sudah diklaim.");
            return;
        }
        java.util.Calendar yesterday = java.util.Calendar.getInstance();
        yesterday.add(java.util.Calendar.DAY_OF_YEAR, -1);
        String yesterdayKey = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US)
                .format(yesterday.getTime());
        int streak = yesterdayKey.equals(previous)
                ? prefs.getInt("tube_checkin_streak", 0) + 1 : 1;
        int exp = prefs.getInt("tube_profile_exp", 0) + 125;
        int coins = prefs.getInt("tube_profile_coins", 0) + 5;
        prefs.edit()
                .putString("tube_checkin_date", today)
                .putInt("tube_checkin_streak", streak)
                .putInt("tube_profile_exp", exp)
                .putInt("tube_profile_coins", coins)
                .apply();
        toast("Cek-in berhasil: +125 EXP dan +5 koin.");
        renderTab("profile");
    }

    private void addTubeQuestCard(String title, int current, int target, int rewardExp,
                                  int rewardCoins, String claimKey) {
        LinearLayout card = column();
        card.setPadding(dp(12), dp(10), dp(12), dp(10));
        card.setBackground(shape(surface(), LINE, 14));
        boolean claimed = prefs.getBoolean(claimKey, false);
        int progress = Math.min(Math.max(0, current), target);
        card.addView(label(title, 12, primaryText(), true));
        card.addView(label(progress + "/" + target + "  ·  Hadiah " + rewardExp
                + " EXP + " + rewardCoins + " koin", 10, secondaryText(), false));
        android.widget.ProgressBar bar = new android.widget.ProgressBar(
                this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(target);
        bar.setProgress(progress);
        bar.setProgressTintList(android.content.res.ColorStateList.valueOf(accent()));
        LinearLayout.LayoutParams barLp = lp(-1, 6);
        barLp.topMargin = dp(7);
        card.addView(bar, barLp);
        if (current >= target && !claimed) {
            LinearLayout.LayoutParams claimLp = lp(-1, 34);
            claimLp.topMargin = dp(8);
            card.addView(action("Klaim hadiah", accent(), Color.WHITE,
                    () -> claimTubeQuest(claimKey, rewardExp, rewardCoins)), claimLp);
        } else {
            LinearLayout.LayoutParams stateLp = lp(-1, -2);
            stateLp.topMargin = dp(5);
            card.addView(label(claimed ? "Hadiah sudah diklaim" : "Lanjutkan aktivitasmu",
                    10, secondaryText(), false), stateLp);
        }
        LinearLayout.LayoutParams cardLp = lp(-1, -2);
        cardLp.bottomMargin = dp(7);
        body.addView(card, cardLp);
    }

    private void claimTubeQuest(String key, int rewardExp, int rewardCoins) {
        if (prefs.getBoolean(key, false)) return;
        prefs.edit()
                .putBoolean(key, true)
                .putInt("tube_profile_exp", prefs.getInt("tube_profile_exp", 0) + rewardExp)
                .putInt("tube_profile_coins", prefs.getInt("tube_profile_coins", 0) + rewardCoins)
                .apply();
        toast("Hadiah quest berhasil diklaim.");
        renderTab("profile");
    }

    private void addTubeAchievement(String title, boolean unlocked, String requirement) {
        LinearLayout item = row();
        item.setGravity(Gravity.CENTER_VERTICAL);
        item.setPadding(dp(11), dp(9), dp(11), dp(9));
        item.setBackground(shape(surface(), LINE, 12));
        TextView icon = label(unlocked ? "✓" : "◇", 17, unlocked ? accent() : secondaryText(), true);
        item.addView(icon, lp(28, 28));
        LinearLayout details = column();
        details.setPadding(dp(8), 0, 0, 0);
        details.addView(label(title, 12, primaryText(), true));
        details.addView(label(unlocked ? "Terbuka" : requirement, 10, secondaryText(), false));
        item.addView(details, new LinearLayout.LayoutParams(0, -2, 1));
        LinearLayout.LayoutParams itemLp = lp(-1, -2);
        itemLp.bottomMargin = dp(6);
        body.addView(item, itemLp);
    }

    private void showStyleShop() {
        String[] names = {"Midnight Blue · Gratis", "Violet Aura · 30 koin",
                "Emerald Glow · 50 koin", "Sunset Ember · 50 koin"};
        String[] accents = {"blue", "violet", "green", "orange"};
        String[] backgrounds = {"midnight", "aurora", "ocean", "ember"};
        int[] costs = {0, 30, 50, 50};
        AlertDialog.Builder dialog = new AlertDialog.Builder(this);
        dialog.setTitle("Style Shop");
        dialog.setMessage("Tema dibeli menggunakan koin aktivitas yang tersimpan di perangkat.");
        dialog.setItems(names, (d, which) -> {
            boolean owned = which == 0 || prefs.getBoolean("tube_style_owned_" + which, false);
            int coins = prefs.getInt("tube_profile_coins", 0);
            if (!owned && coins < costs[which]) {
                toast("Koin belum cukup. Kumpulkan koin melalui cek-in dan quest.");
                return;
            }
            SharedPreferences.Editor edit = prefs.edit()
                    .putString("accent", accents[which])
                    .putString("background", backgrounds[which])
                    .putString("theme", "dark");
            if (!owned) edit.putInt("tube_profile_coins", coins - costs[which])
                    .putBoolean("tube_style_owned_" + which, true);
            edit.apply();
            applySystemBars();
            toast("Tema " + names[which].split(" · ")[0] + " diterapkan.");
            renderTab("profile");
        });
        dialog.setNegativeButton("Tutup", null);
        dialog.show();
    }

    private void showTubeSettings() {
        renderTab("settings");
    }

    private void openDownloadedVideos() {
        try {
            startActivity(new Intent("android.intent.action.VIEW_DOWNLOADS"));
        } catch (Exception error) {
            toast("Daftar unduhan Android tidak tersedia di perangkat ini.");
        }
    }

    private void showDownloads() {
        sectionTitle("Video Download", "Daftar file yang disimpan oleh Android pada perangkat ini.");
        body.addView(action("Buka pengelola unduhan", surface(), accent(), this::openDownloadedVideos),
                lp(-1, 46));
        TextView note = label("Status dan lokasi file mengikuti pengelola unduhan perangkat. Aryanzz tidak menampilkan unduhan yang belum selesai sebagai file berhasil.", 11, secondaryText(), false);
        note.setPadding(0, dp(10), 0, 0);
        body.addView(note, lp(-1, -2));
    }

    private void showSettings() {
        sectionTitle("Pengaturan", null);
        sectionTitle("Menu aplikasi", null);
        LinearLayout menuRowOne = row();
        addHubTile(menuRowOne, "▣", "Shorts", () -> openSecondaryTab("shorts"));
        addHubTile(menuRowOne, "◈", "Katalog", () -> openSecondaryTab("donghua"));
        addHubRow(menuRowOne, 10);

        LinearLayout menuRowTwo = row();
        addHubTile(menuRowTwo, "▤", "Koleksi", () -> {
            libraryMode = "saved";
            openSecondaryTab("library");
        });
        addHubTile(menuRowTwo, "⇩", "Unduh", () -> openSecondaryTab("downloads"));
        addHubRow(menuRowTwo, 10);

        LinearLayout menuRowThree = row();
        addHubTile(menuRowThree, "◉", "Profil", () -> openSecondaryTab("profile"));
        addHubTile(menuRowThree, "◌", "Nobar", () ->
                startActivity(new Intent(this, WatchPartyActivity.class)));
        addHubRow(menuRowThree, 16);
        sectionTitle("Tampilan · Tema", null);
        LinearLayout themes = row();
        String currentTheme = prefs.getString("theme", "dark");
        themes.addView(action("Gelap", "dark".equals(currentTheme) ? accent() : surface(),
                "dark".equals(currentTheme) ? Color.WHITE : primaryText(), () -> setTubeTheme("dark")),
                new LinearLayout.LayoutParams(0, dp(40), 1));
        LinearLayout.LayoutParams amoledLp = new LinearLayout.LayoutParams(0, dp(40), 1);
        amoledLp.leftMargin = dp(7);
        themes.addView(action("AMOLED", "amoled".equals(currentTheme) ? accent() : surface(),
                "amoled".equals(currentTheme) ? Color.WHITE : primaryText(), () -> setTubeTheme("amoled")), amoledLp);
        LinearLayout.LayoutParams lightLp = new LinearLayout.LayoutParams(0, dp(40), 1);
        lightLp.leftMargin = dp(7);
        themes.addView(action("Terang", "light".equals(currentTheme) ? accent() : surface(),
                "light".equals(currentTheme) ? Color.WHITE : primaryText(), () -> setTubeTheme("light")), lightLp);
        LinearLayout.LayoutParams themesLp = lp(-1, 40);
        themesLp.bottomMargin = dp(8);
        body.addView(themes, themesLp);

        sectionTitle("Tekstur latar", null);
        boolean reduced = prefs.getBoolean("tube_lite_mode", false) || prefs.getBoolean("tube_battery_saver", false);
        String activeTexture = prefs.getString("texture_style", "aurora");
        boolean enabled = prefs.getBoolean("texture_enabled", false);
        String[][] textureOptions = new String[][]{{"Polos","solid"},{"Aurora","aurora"},{"Grid","grid"},{"Dots","dots"},{"Glass","glass"}};
        if (reduced) body.addView(label("Mode ringan aktif · tekstur dijeda", 12, secondaryText(), true), lp(-1, 32));
        LinearLayout textures = row();
        for (String[] option : textureOptions) {
            if (textures.getChildCount() == 3) {
                body.addView(textures, lp(-1, 98));
                textures = row();
            }
            final String style = option[1];
            boolean selected = "solid".equals(style) ? !enabled : enabled && activeTexture.equals(style);
            LinearLayout tile = column();
            tile.setPadding(dp(4), dp(4), dp(4), dp(4));
            tile.setBackground(shape(selected ? accent() : surface(), LINE, 12));
            View sample = new View(this);
            int base = pageBackground();
            sample.setBackground("solid".equals(style) ? new ColorDrawable(base)
                    : new StudioBackgroundDrawable(style, base, blend(base, accent(), 0.16f), accent(),
                        getResources().getDisplayMetrics().density, prefs.getInt("texture_strength", 70)));
            tile.addView(sample, lp(-1, 58));
            TextView caption = label(option[0] + (selected ? " ✓" : ""), 11,
                    selected ? Color.WHITE : primaryText(), true);
            caption.setGravity(Gravity.CENTER);
            tile.addView(caption, lp(-1, 26));
            tile.setContentDescription(option[0]);
            tile.setClickable(!reduced);
            tile.setAlpha(reduced ? 0.55f : 1f);
            if (!reduced) tile.setOnClickListener(v -> {
                prefs.edit().putBoolean("texture_enabled", !"solid".equals(style)).putString("texture_style", style).apply();
                renderTab("settings");
            });
            LinearLayout.LayoutParams tileLp = new LinearLayout.LayoutParams(0, dp(92), 1);
            if (textures.getChildCount() > 0) tileLp.leftMargin = dp(6);
            textures.addView(tile, tileLp);
        }
        body.addView(textures, lp(-1, 98));
        TextView strength = label("Intensitas tekstur · " + prefs.getInt("texture_strength", 70) + "%", 12, primaryText(), true);
        body.addView(strength, lp(-1, 26));
        SeekBar slider = new SeekBar(this);
        slider.setMax(100);
        slider.setProgress(prefs.getInt("texture_strength", 70));
        slider.setEnabled(enabled && !reduced);
        slider.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            public void onStartTrackingTouch(SeekBar bar) {}
            public void onProgressChanged(SeekBar bar, int value, boolean user) {
                if (!user) return;
                prefs.edit().putInt("texture_strength", value).apply();
                strength.setText("Intensitas tekstur · " + value + "%");
                root.setBackground(pageBackgroundDrawable());
            }
            public void onStopTrackingTouch(SeekBar bar) { renderTab("settings"); }
        });
        body.addView(slider, lp(-1, 42));
        sectionTitle("Pemutaran & performa", null);
        addSettingsToggle("Animasi antarmuka", "Transisi halus; dapat dimatikan kapan saja.", "motion_enabled");
        addSettingsToggle("Mode Lite", "Mengurangi elemen bergerak dan mematikan pramuat Shorts.", "tube_lite_mode");
        addSettingsToggle("Hemat baterai", "Mematikan animasi, pramuat Shorts, dan putar otomatis.", "tube_battery_saver");

        sectionTitle("Pratinjau mode", null);
        LinearLayout previews = row();
        previews.addView(action("Preview Lite", surface(), accent(), () -> showModePreview(false)),
                new LinearLayout.LayoutParams(0, dp(40), 1));
        LinearLayout.LayoutParams batteryPreviewLp = new LinearLayout.LayoutParams(0, dp(40), 1);
        batteryPreviewLp.leftMargin = dp(8);
        previews.addView(action("Preview baterai", surface(), accent(), () -> showModePreview(true)), batteryPreviewLp);
        body.addView(previews, lp(-1, 40));

        sectionTitle("Privasi & pembaruan", null);
        addProfileMenu("Kebijakan privasi", "Informasi penggunaan data", this::openPrivacyPage);
        addProfileMenu("Periksa pembaruan", "Cari APK terbaru", () -> checkForUpdates(true));
        body.addView(label(BuildConfig.VERSION_NAME + "  ·  build " + BuildConfig.VERSION_CODE,
                10, secondaryText(), false), lp(-1, 26));
    }

    private void showModePreview(boolean batterySaver) {
        boolean active = prefs.getBoolean(batterySaver ? "tube_battery_saver" : "tube_lite_mode", false);
        LinearLayout preview = column();
        preview.setPadding(dp(16), dp(16), dp(16), dp(16));
        preview.setBackground(shape(surface(), LINE, 18));
        TextView title = label(batterySaver ? "Hemat baterai" : "Mode Lite", 17, primaryText(), true);
        preview.addView(title, lp(-1, 28));
        preview.addView(label(batterySaver
                ? "Animasi berhenti · Shorts tidak dipramuat · video tidak otomatis diputar."
                : "Transisi lebih ringan · konten utama tetap tersedia · pemuatan tambahan tetap berjalan.",
                11, secondaryText(), false), lp(-1, -2));
        LinearLayout sample = row();
        sample.setPadding(dp(11), dp(10), dp(11), dp(10));
        sample.setBackground(shape(CARD_ALT, LINE, 13));
        TextView play = label("▶", 20, accent(), true);
        sample.addView(play, lp(34, 34));
        LinearLayout sampleCopy = column();
        sampleCopy.setPadding(dp(9), 0, 0, 0);
        sampleCopy.addView(label("Pratinjau tampilan video", 12, primaryText(), true));
        sampleCopy.addView(label(batterySaver ? "Tanpa autoplay" : "Efek visual minimal", 10, secondaryText(), false));
        sample.addView(sampleCopy, new LinearLayout.LayoutParams(0, -2, 1));
        LinearLayout.LayoutParams sampleLp = lp(-1, -2);
        sampleLp.topMargin = dp(14);
        preview.addView(sample, sampleLp);
        new AlertDialog.Builder(this)
                .setTitle("Pratinjau " + (batterySaver ? "Hemat baterai" : "Mode Lite"))
                .setView(preview)
                .setNegativeButton("Tutup", null)
                .setPositiveButton(active ? "Nonaktifkan" : "Aktifkan", (dialog, which) -> {
                    prefs.edit().putBoolean(batterySaver ? "tube_battery_saver" : "tube_lite_mode", !active).apply();
                    applyPerformanceSettings();
                    renderTab("settings");
                }).show();
    }

    private void applyPerformanceSettings() {
        boolean reduced = prefs.getBoolean("tube_lite_mode", false)
                || prefs.getBoolean("tube_battery_saver", false);
        if (studioMotionAnimator != null) {
            studioMotionAnimator.cancel();
            studioMotionAnimator = null;
        }
        if (reduced) {
            shortsRequestToken++;
            shortsVideos.clear();
            shortsContinuation = "";
            shortsLoading = false;
            shortsMoreLoading = false;
            shortsError = "Shorts dijeda dalam mode hemat data atau hemat baterai.";
            shortsLoaded = true;
        } else {
            shortsLoaded = false;
            loadShortsFeed();
        }
        if (homeSwipeRefresh != null) homeSwipeRefresh.setRefreshing(false);
        applySystemBars();
    }

    private void animateEntrance(View target, int order) {
        if (target == null) return;
        boolean reduced = prefs.getBoolean("tube_lite_mode", false)
                || prefs.getBoolean("tube_battery_saver", false)
                || !prefs.getBoolean("motion_enabled", true);
        if (reduced) {
            target.setAlpha(1f);
            target.setTranslationY(0f);
            target.setScaleX(1f);
            target.setScaleY(1f);
            return;
        }
        target.setAlpha(0f);
        target.setTranslationY(dp(20));
        target.setScaleX(0.95f);
        target.setScaleY(0.95f);
        target.animate().alpha(1f).translationY(0f).scaleX(1f).scaleY(1f)
                .setStartDelay(Math.min(180, Math.max(0, order) * 28L))
                .setDuration(420L).setInterpolator(new android.view.animation.DecelerateInterpolator()).start();
    }

    private void showAccountBackgroundPicker() {
        String[] names = {"Aurora Blue", "Violet Nebula", "Ocean Glow", "Midnight"};
        new AlertDialog.Builder(this).setTitle("Latar akun")
                .setSingleChoiceItems(names, prefs.getInt("profile_background", 0), (dialog, which) -> {
                    prefs.edit().putInt("profile_background", which).apply();
                    dialog.dismiss();
                    renderTab("profile");
                }).setNegativeButton("Tutup", null).show();
    }

    private void openPrivacyPage() {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW,
                    Uri.parse("https://aryanzz-donwloader.aryanz.workers.dev/aryanzz-tube-privacy.html")));
        } catch (Exception e) { toast("Kebijakan privasi belum dapat dibuka."); }
    }

    private void addSettingsToggle(String title, String description, String key) {
        boolean enabled = prefs.getBoolean(key, "motion_enabled".equals(key));
        LinearLayout card = column();
        card.setPadding(dp(13), dp(11), dp(13), dp(11));
        card.setBackground(shape(surface(), LINE, 14));
        LinearLayout line = row();
        LinearLayout copy = column();
        copy.addView(label(title, 13, primaryText(), true));
        if (description != null && !description.trim().isEmpty()) {
            TextView hint = label(description, 10, secondaryText(), false);
            hint.setPadding(0, dp(3), dp(8), 0);
            copy.addView(hint);
        }
        line.addView(copy, new LinearLayout.LayoutParams(0, -2, 1));
        line.addView(action(enabled ? "Aktif" : "Nonaktif",
                enabled ? accent() : CARD_ALT, Color.WHITE,
                () -> {
                    prefs.edit().putBoolean(key, !prefs.getBoolean(key, false)).apply();
                    if ("tube_lite_mode".equals(key) || "tube_battery_saver".equals(key)
                            || "motion_enabled".equals(key) || "texture_enabled".equals(key)) {
                        applyPerformanceSettings();
                    }
                    renderTab("settings");
                }), lp(88, 36));
        card.addView(line);
        LinearLayout.LayoutParams params = lp(-1, -2);
        params.bottomMargin = dp(8);
        body.addView(card, params);
    }

    private void addSettingsActionCard(String title, String description, String actionTitle, Runnable run) {
        LinearLayout card = column();
        card.setPadding(dp(13), dp(11), dp(13), dp(11));
        card.setBackground(shape(surface(), LINE, 14));
        card.addView(label(title, 13, primaryText(), true));
        if (description != null && !description.trim().isEmpty()) {
            TextView hint = label(description, 10, secondaryText(), false);
            hint.setPadding(0, dp(3), 0, dp(9));
            card.addView(hint);
        }
        card.addView(action(actionTitle, accent(), Color.WHITE, run), lp(-1, 36));
        LinearLayout.LayoutParams params = lp(-1, -2);
        params.bottomMargin = dp(8);
        body.addView(card, params);
    }

    private void setTubeTheme(String theme) {
        prefs.edit().putString("theme", theme).apply();
        applySystemBars();
        toast("Tema " + ("amoled".equals(theme) ? "AMOLED" : "light".equals(theme) ? "Terang" : "Gelap") + " diterapkan.");
        renderTab("settings");
    }

    private void checkForUpdates(boolean manual) {
        if (manual) toast("Memeriksa pembaruan ARYANZZ Tube…");
        io.execute(() -> {
            try {
                JSONObject update = requestJson(UPDATE_MANIFEST_URL, null);
                if (!update.optBoolean("ok", false)) throw new Exception(update.optString("error", "Pemeriksaan pembaruan gagal."));
                if (!update.optBoolean("available", false) || update.optInt("versionCode", 0) <= BuildConfig.VERSION_CODE) {
                    if (manual) main.post(() -> toast("ARYANZZ Tube sudah menggunakan versi terbaru."));
                    return;
                }
                main.post(() -> notifyUpdateAvailable(update, manual));
            } catch (Exception error) {
                if (manual) main.post(() -> toast("Tidak dapat memeriksa pembaruan: " + safeMessage(error)));
            }
        });
    }

    private void notifyUpdateAvailable(JSONObject update, boolean manual) {
        pendingNotificationUpdate = update;
        pendingNotificationManual = manual;
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},
                    REQUEST_UPDATE_NOTIFICATION_PERMISSION);
            return;
        }
        postUpdateNotification(update);
        if (manual) showUpdatePrompt(update);
    }

    private void postUpdateNotification(JSONObject update) {
        String version = update.optString("versionName", "versi baru");
        int versionCode = update.optInt("versionCode", 0);
        if (prefs.getInt("last_update_notification_code", 0) >= versionCode) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) return;
        String channelId = "aryanzz_tube_updates";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(channelId,
                    "Pembaruan ARYANZZ Tube", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Notifikasi versi baru ARYANZZ Tube.");
            manager.createNotificationChannel(channel);
        }
        Intent open = new Intent(this, MainActivity.class);
        open.setAction(ACTION_UPDATE_AVAILABLE);
        open.putExtra(EXTRA_UPDATE_MANIFEST, update.toString());
        open.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pending = PendingIntent.getActivity(this, Math.max(1, versionCode), open, flags);
        String notes = update.optString("releaseNotes", "Perbaikan dan peningkatan ARYANZZ Tube.");
        if (notes.length() > 220) notes = notes.substring(0, 220) + "…";
        NotificationCompat.Builder notification = new NotificationCompat.Builder(this, channelId)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle("Pembaruan ARYANZZ Tube tersedia")
                .setContentText("Versi " + version + " siap dipasang.")
                .setStyle(new NotificationCompat.BigTextStyle().bigText("Versi " + version + " tersedia. " + notes))
                .setContentIntent(pending)
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH);
        manager.notify(8200, notification.build());
        prefs.edit().putInt("last_update_notification_code", versionCode).apply();
    }

    private void handleUpdateIntent(Intent intent) {
        if (intent == null || !ACTION_UPDATE_AVAILABLE.equals(intent.getAction())) return;
        String raw = intent.getStringExtra(EXTRA_UPDATE_MANIFEST);
        if (raw == null || raw.isEmpty()) return;
        try {
            JSONObject update = new JSONObject(raw);
            main.post(() -> showUpdatePrompt(update));
        } catch (Exception ignored) {
            checkForUpdates(true);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleUpdateIntent(intent);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQUEST_UPDATE_NOTIFICATION_PERMISSION) return;
        JSONObject update = pendingNotificationUpdate;
        boolean manual = pendingNotificationManual;
        pendingNotificationUpdate = null;
        pendingNotificationManual = false;
        if (update == null) return;
        if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            postUpdateNotification(update);
        } else if (manual) {
            toast("Izin notifikasi ditolak. Informasi pembaruan tetap ditampilkan di aplikasi.");
        }
        if (manual) showUpdatePrompt(update);
    }

    private void showUpdatePrompt(JSONObject update) {
        String version = update.optString("versionName", "Versi baru");
        String notes = update.optString("releaseNotes", "").trim();
        if (notes.length() > 500) notes = notes.substring(0, 500) + "…";
        String message = "Versi " + version + " tersedia. ARYANZZ Tube akan mengunduh APK dan membuka pemasang Android.";
        if (!notes.isEmpty()) message += "\\n\\n" + notes;
        new AlertDialog.Builder(this)
                .setTitle("Pembaruan ARYANZZ Tube")
                .setMessage(message)
                .setNegativeButton("Nanti", null)
                .setPositiveButton("Perbarui", (dialog, which) -> beginUpdateInstall(update))
                .show();
    }

    private void beginUpdateInstall(JSONObject update) {
        pendingUpdate = update;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getPackageManager().canRequestPackageInstalls()) {
            try {
                Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName()));
                startActivityForResult(settings, REQUEST_UPDATE_INSTALL_PERMISSION);
            } catch (Exception error) {
                toast("Izinkan pemasangan aplikasi dari ARYANZZ Tube melalui Pengaturan Android.");
            }
            return;
        }
        downloadUpdate(update);
    }

    private void downloadUpdate(JSONObject update) {
        String rawUrl = update.optString("downloadUrl", update.optString("apkUrl", ""));
        Uri updateUri = Uri.parse(rawUrl);
        boolean officialProxy = "https".equalsIgnoreCase(updateUri.getScheme())
                && "aryanzz-donwloader.aryanz.workers.dev".equalsIgnoreCase(updateUri.getHost())
                && "/api/tube/apk".equals(updateUri.getPath());
        boolean legacyRelease = rawUrl.startsWith("https://github.com/radithnyahaniphanip/Aryanzz-donwloader/releases/download/aryanzz-tube-");
        if (!officialProxy && !legacyRelease) {
            toast("Tautan pembaruan tidak valid.");
            return;
        }
        toast("Mengunduh pembaruan ARYANZZ Tube…");
        io.execute(() -> {
            File temporary = null;
            try {
                File directory = new File(getFilesDir(), "updates");
                if (!directory.exists() && !directory.mkdirs()) throw new Exception("Folder pembaruan tidak dapat dibuat.");
                File destination = new File(directory, "aryanzz-tube-update.apk");
                temporary = new File(directory, "aryanzz-tube-update.apk.part");
                HttpURLConnection connection = (HttpURLConnection) new URL(rawUrl).openConnection();
                connection.setInstanceFollowRedirects(true);
                connection.setConnectTimeout(20000);
                connection.setReadTimeout(90000);
                connection.setRequestProperty("User-Agent", "ARYANZZ-Tube-Android/" + BuildConfig.VERSION_NAME);
                int status = connection.getResponseCode();
                if (status < 200 || status >= 300) throw new Exception("Server pembaruan mengembalikan HTTP " + status + ".");
                long bytes = 0;
                try (InputStream input = connection.getInputStream();
                     FileOutputStream output = new FileOutputStream(temporary)) {
                    byte[] buffer = new byte[32768];
                    int read;
                    while ((read = input.read(buffer)) != -1) {
                        bytes += read;
                        if (bytes > 150L * 1024L * 1024L) throw new Exception("Ukuran APK melebihi batas aman.");
                        output.write(buffer, 0, read);
                    }
                    output.flush();
                } finally {
                    connection.disconnect();
                }
                if (bytes < 1000000L) throw new Exception("File APK terlalu kecil atau tidak lengkap.");
                String expected = update.optString("sha256", "").trim().toLowerCase();
                if (!expected.matches("[a-f0-9]{64}") || !expected.equals(sha256(temporary))) {
                    throw new Exception("Verifikasi SHA-256 APK gagal atau tidak tersedia. Pembaruan dibatalkan.");
                }
                if (destination.exists() && !destination.delete()) throw new Exception("File pembaruan lama tidak dapat diganti.");
                if (!temporary.renameTo(destination)) throw new Exception("File APK tidak dapat disiapkan.");
                main.post(() -> installDownloadedUpdate(destination));
            } catch (Exception error) {
                if (temporary != null && temporary.exists()) temporary.delete();
                main.post(() -> toast("Pembaruan gagal: " + safeMessage(error)));
            }
        });
    }

    private String sha256(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream input = new java.io.FileInputStream(file)) {
            byte[] buffer = new byte[32768];
            int read;
            while ((read = input.read(buffer)) != -1) digest.update(buffer, 0, read);
        }
        StringBuilder hex = new StringBuilder();
        for (byte value : digest.digest()) hex.append(String.format(java.util.Locale.US, "%02x", value & 0xff));
        return hex.toString();
    }

    private void installDownloadedUpdate(File apk) {
        try {
            Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", apk);
            Intent install = new Intent(Intent.ACTION_VIEW);
            install.setDataAndType(uri, "application/vnd.android.package-archive");
            install.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(install);
        } catch (Exception error) {
            toast("APK sudah diunduh, tetapi pemasang Android tidak dapat dibuka: " + safeMessage(error));
        }
    }

    private void showStudio() {
        sectionTitle("Studio Personalisasi", "Bangun tampilan ARYANZZ Tube dengan warna, border, background, avatar, dan efek pilihanmu.");

        studioPreview = column();
        studioPreview.setPadding(dp(18), dp(17), dp(18), dp(17));
        studioPreview.setMinimumHeight(dp(148));
        TextView eyebrow = label("LIVE DESIGN PREVIEW", 10, accent(), true);
        studioPreview.addView(eyebrow);
        studioPreviewTitle = label("ARYANZZ TUBE", 23, Color.WHITE, true);
        studioPreviewTitle.setPadding(0, dp(7), 0, dp(3));
        studioPreview.addView(studioPreviewTitle);
        studioPreviewMeta = label("Satu identitas visual. Semua pilihan tersimpan di perangkat.", 12, Color.rgb(220, 230, 245), false);
        studioPreview.addView(studioPreviewMeta);
        studioPreviewButton = action("TOMBOL CONTOH", accent(), Color.WHITE, () -> toast("Ini pratinjau tombol ARYANZZ Tube."));
        LinearLayout.LayoutParams previewButtonParams = lp(-2, 38);
        previewButtonParams.topMargin = dp(13);
        studioPreview.addView(studioPreviewButton, previewButtonParams);
        body.addView(studioPreview, lp(-1, -2));
        updateStudioPreview();
        applyStudioMotion(studioPreview);

        LinearLayout presetCard = studioCard("Preset tampilan", "Pilih satu gaya ARYANZZ, lalu ubah setiap warna sesuai seleramu.");
        LinearLayout presetTop = row();
        presetTop.addView(studioPresetButton("Midnight", "#8b5cf6", "#080d1c", "#111c33"), new LinearLayout.LayoutParams(0, dp(44), 1));
        presetTop.addView(studioPresetButton("Ocean", "#25b9df", "#061521", "#102b40"), new LinearLayout.LayoutParams(0, dp(44), 1));
        LinearLayout presetBottom = row();
        presetBottom.addView(studioPresetButton("Violet", "#b36cff", "#10091f", "#24143b"), new LinearLayout.LayoutParams(0, dp(44), 1));
        presetBottom.addView(studioPresetButton("Emerald", "#36c99a", "#071a17", "#102c27"), new LinearLayout.LayoutParams(0, dp(44), 1));
        LinearLayout.LayoutParams presetRowParams = lp(-1, 44);
        presetRowParams.bottomMargin = dp(8);
        presetCard.addView(presetTop, presetRowParams);
        presetCard.addView(presetBottom, lp(-1, 44));
        body.addView(presetCard);

        LinearLayout colors = studioCard("Color Studio", "Pilih warna sendiri dengan palet cepat atau masukkan kode HEX.");
        addStudioColorSetting(colors, "Warna aksen", "accent_hex", "#8b5cf6");
        addStudioColorSetting(colors, "Warna latar", "background_hex", "#080d1c");
        addStudioColorSetting(colors, "Warna panel", "surface_hex", "#111c33");
        addStudioColorSetting(colors, "Warna border", "design_border_color", "#38536b");
        addStudioColorSetting(colors, "Background utama", "design_bg_a", "#101b2b");
        addStudioColorSetting(colors, "Background kedua", "design_bg_b", "#1a3046");
        body.addView(colors);

        LinearLayout advanced = studioCard("Advanced Design Studio", "Atur garis tepi, radius, pola latar, dan efek gerak. Perubahan diterapkan ke komponen native aplikasi.");
        addStudioChoice(advanced, "Mode layar", "Gelap, AMOLED, atau terang.", "theme",
                new String[]{"dark", "amoled", "light"}, new String[]{"Gelap", "AMOLED", "Terang"});
        addStudioChoice(advanced, "Gaya border", "Solid, dashed, double, dotted, groove, atau tanpa border.", "design_border_style",
                new String[]{"solid", "dashed", "double", "dotted", "groove", "none"},
                new String[]{"Solid", "Dashed", "Double", "Dotted", "Groove", "Tanpa border"});
        addStudioSlider(advanced, "Ketebalan border", "Atur ketebalan garis tepi.", "design_border_width", 0, 6, 1, " px", false);
        addStudioSlider(advanced, "Sudut / radius", "Atur kebulatan kartu dan panel.", "design_radius", 8, 32, 18, " px", false);
        addStudioChoice(advanced, "Model background", "Pilih pola visual untuk latar aplikasi.", "design_bg_style",
                new String[]{"gradient", "solid", "aurora", "grid", "dots", "glass", "animated"},
                new String[]{"Gradient", "Solid", "Aurora", "Grid", "Dots", "Glass", "Animated gradient"});
        addStudioChoice(advanced, "Efek gerak", "Pilih animasi halus pada pratinjau studio.", "design_effect",
                new String[]{"none", "float", "pulse", "shimmer", "scan"},
                new String[]{"Tanpa efek", "Floating", "Pulse", "Shimmer", "Scan line"});
        addStudioSlider(advanced, "Kecepatan animasi", "0,5× sampai 2×.", "design_speed_tenths", 5, 20, 10, "×", true);
        addStudioSlider(advanced, "Intensitas efek", "Atur kekuatan efek dari 0 sampai 100 persen.", "design_intensity", 0, 100, 42, "%", false);
        Switch motion = new Switch(this);
        motion.setText("Animasi antarmuka");
        motion.setTextColor(primaryText());
        motion.setTextSize(13);
        motion.setChecked(prefs.getBoolean("motion_enabled", true));
        motion.setOnCheckedChangeListener((button, checked) -> {
            prefs.edit().putBoolean("motion_enabled", checked).apply();
            applyStudioMotion(studioPreview);
            if (studioStatus != null) studioStatus.setText(checked ? "Animasi antarmuka aktif." : "Animasi antarmuka dinonaktifkan.");
        });
        LinearLayout motionRow = row();
        motionRow.addView(label("Animasi antarmuka", 13, primaryText(), true), new LinearLayout.LayoutParams(0, dp(46), 1));
        motionRow.addView(motion, lp(-2, 46));
        advanced.addView(motionRow);
        body.addView(advanced);

        LinearLayout avatar = studioCard("Avatar & bingkai", "Gunakan foto pilihanmu dan atur bingkai avatar profil.");
        FrameLayout avatarFrame = new FrameLayout(this);
        avatarFrame.setBackground(avatarFrameBackground());
        avatarFrame.setPadding(dp(4), dp(4), dp(4), dp(4));
        ImageView avatarImage = new ImageView(this);
        avatarImage.setScaleType(ImageView.ScaleType.CENTER_CROP);
        avatarImage.setBackground(shape(accent(), 0, 50));
        avatarImage.setClipToOutline(true);
        avatarFrame.addView(avatarImage, new FrameLayout.LayoutParams(-1, -1));
        loadAvatar(avatarImage);
        LinearLayout avatarPreviewRow = row();
        avatarPreviewRow.addView(avatarFrame, lp(72, 72));
        LinearLayout avatarPreviewCopy = column();
        avatarPreviewCopy.setPadding(dp(12), 0, 0, 0);
        avatarPreviewCopy.addView(label("Avatar profil", 13, primaryText(), true));
        avatarPreviewCopy.addView(label("Pratinjau foto dan bingkai yang sedang digunakan.", 10, secondaryText(), false));
        avatarPreviewRow.addView(avatarPreviewCopy, new LinearLayout.LayoutParams(0, -2, 1));
        avatar.addView(avatarPreviewRow);
        addStudioChoice(avatar, "Bingkai avatar", "Pilih gaya border untuk avatar.", "avatar_frame",
                new String[]{"glow", "gradient", "solid", "none"},
                new String[]{"Glow", "Gradient", "Solid", "Tanpa border"});
        addStudioSlider(avatar, "Ukuran foto profil", "Atur ukuran avatar agar pas dengan kartu profil.", "avatar_size_dp", 48, 104, 66, " dp", false);
        LinearLayout avatarActions = row();
        avatarActions.addView(action("Pilih foto avatar", surface(), accent(), this::chooseAvatar),
                new LinearLayout.LayoutParams(0, dp(42), 1));
        avatarActions.addView(action("Hapus avatar", surface(), secondaryText(), () -> {
            prefs.edit().remove("avatar_uri").apply();
            renderTab("studio");
        }), new LinearLayout.LayoutParams(0, dp(42), 1));
        avatar.addView(avatarActions);
        body.addView(avatar);

        studioStatus = label("Ubah pengaturan untuk melihat pratinjau, lalu tekan Terapkan ke ARYANZZ Tube.", 11, secondaryText(), false);
        studioStatus.setPadding(dp(2), dp(9), dp(2), dp(8));
        body.addView(studioStatus);
        body.addView(action("Terapkan ke ARYANZZ Tube", accent(), Color.WHITE, this::applyStudioAppearance), lp(-1, 48));
        LinearLayout.LayoutParams resetParams = lp(-1, 44);
        resetParams.topMargin = dp(8);
        body.addView(action("Reset Studio", surface(), accent(), this::resetStudio), resetParams);
        body.addView(label("Pengaturan personalisasi disimpan lokal di perangkat. Foto avatar tidak diunggah ke server ARYANZZ.", 10, secondaryText(), false), lp(-1, -2));
    }

    private LinearLayout studioCard(String title, String description) {
        LinearLayout card = column();
        card.setPadding(dp(13), dp(13), dp(13), dp(13));
        card.setBackground(shape(surface(), LINE, 18));
        card.addView(label(title, 15, primaryText(), true));
        TextView sub = label(description, 11, secondaryText(), false);
        sub.setPadding(0, dp(3), 0, dp(11));
        card.addView(sub);
        LinearLayout.LayoutParams params = lp(-1, -2);
        params.topMargin = dp(12);
        card.setLayoutParams(params);
        return card;
    }

    private TextView studioPresetButton(String title, String accentHex, String backgroundHex, String surfaceHex) {
        TextView button = action(title, parseColorOr(accentHex, accent()), Color.WHITE, () -> {
            prefs.edit()
                    .putString("theme", "dark")
                    .putBoolean("studio_custom_colors", true)
                    .putString("accent_hex", accentHex)
                    .putString("background_hex", backgroundHex)
                    .putString("surface_hex", surfaceHex)
                    .putString("design_bg_a", backgroundHex)
                    .putString("design_bg_b", surfaceHex)
                    .apply();
            updateStudioPreview();
            if (studioStatus != null) studioStatus.setText("Preset " + title + " dipilih. Tekan Terapkan untuk mengubah seluruh aplikasi.");
        });
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(0, dp(44), 1);
        params.setMargins(dp(3), 0, dp(3), 0);
        button.setLayoutParams(params);
        return button;
    }

    private void addStudioColorSetting(LinearLayout card, String title, String key, String fallback) {
        LinearLayout item = row();
        TextView name = label(title, 12, primaryText(), true);
        item.addView(name, new LinearLayout.LayoutParams(0, dp(44), 1));
        String current = prefs.getString(key, fallback);
        TextView color = action(current.toUpperCase(), parseColorOr(current, accent()), Color.WHITE,
                () -> chooseStudioColor(title, key, fallback));
        item.addView(color, lp(126, 40));
        card.addView(item, lp(-1, 46));
    }

    private void chooseStudioColor(String title, String key, String fallback) {
        LinearLayout content = column();
        content.setPadding(dp(12), dp(8), dp(12), dp(4));
        content.addView(label("Masukkan kode HEX enam digit atau pilih warna cepat.", 12, secondaryText(), false));
        EditText hex = new EditText(this);
        hex.setSingleLine(true);
        hex.setTextColor(primaryText());
        hex.setHintTextColor(secondaryText());
        hex.setHint("#RRGGBB");
        hex.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS);
        hex.setText(prefs.getString(key, fallback));
        content.addView(hex, lp(-1, 48));
        LinearLayout swatches = row();
        String[] palette = new String[]{"#8b5cf6", "#25b9df", "#36c99a", "#ff9d57", "#ef75ac", "#f2c94c"};
        for (String color : palette) {
            TextView chip = action("●", Color.parseColor(color), Color.WHITE, () -> hex.setText(color));
            LinearLayout.LayoutParams chipParams = new LinearLayout.LayoutParams(0, dp(38), 1);
            chipParams.setMargins(dp(2), dp(4), dp(2), dp(4));
            swatches.addView(chip, chipParams);
        }
        content.addView(swatches);
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle(title)
                .setView(content)
                .setNegativeButton("Batal", null)
                .setPositiveButton("Simpan", null)
                .create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            String value = hex.getText().toString().trim();
            if (!value.matches("#[0-9a-fA-F]{6}")) {
                hex.setError("Gunakan format #RRGGBB");
                return;
            }
            SharedPreferences.Editor editor = prefs.edit().putString(key, value.toLowerCase());
            if ("accent_hex".equals(key) || "background_hex".equals(key) || "surface_hex".equals(key)) {
                editor.putBoolean("studio_custom_colors", true);
            }
            if ("background_hex".equals(key)) editor.putString("design_bg_a", value.toLowerCase());
            if ("design_bg_a".equals(key)) editor.putString("background_hex", value.toLowerCase());
            editor.apply();
            updateStudioPreview();
            if (studioStatus != null) studioStatus.setText(title + " diperbarui. Tekan Terapkan untuk memakai perubahan.");
            dialog.dismiss();
        }));
        dialog.show();
    }

    private void addStudioChoice(LinearLayout card, String title, String description, String key, String[] values, String[] names) {
        LinearLayout item = column();
        item.setPadding(0, dp(5), 0, dp(7));
        item.addView(label(title, 13, primaryText(), true));
        item.addView(label(description, 10, secondaryText(), false), lp(-1, -2));
        String current = prefs.getString(key, values[0]);
        int selected = 0;
        for (int i = 0; i < values.length; i++) if (values[i].equals(current)) selected = i;
        final int selectedIndex = selected;
        item.addView(action("Saat ini: " + names[selectedIndex] + "  ·  Ubah", surface(), accent(), () -> {
            new AlertDialog.Builder(this).setTitle(title).setSingleChoiceItems(names, selectedIndex, (dialog, which) -> {
                SharedPreferences.Editor editor = prefs.edit().putString(key, values[which]);
                if ("theme".equals(key)) editor.putBoolean("studio_custom_colors", false);
                editor.apply();
                dialog.dismiss();
                renderTab("studio");
            }).setNegativeButton("Batal", null).show();
        }), lp(-1, 40));
        card.addView(item, lp(-1, -2));
    }

    private void addStudioSlider(LinearLayout card, String title, String description, String key,
                                 int min, int max, int defaultValue, String suffix, boolean tenths) {
        LinearLayout item = column();
        item.setPadding(0, dp(5), 0, dp(8));
        LinearLayout heading = row();
        heading.addView(label(title, 12, primaryText(), true), new LinearLayout.LayoutParams(0, dp(28), 1));
        TextView value = label("", 12, accent(), true);
        value.setGravity(Gravity.CENTER_VERTICAL | Gravity.RIGHT);
        heading.addView(value, lp(66, 28));
        item.addView(heading);
        item.addView(label(description, 10, secondaryText(), false), lp(-1, -2));
        SeekBar seek = new SeekBar(this);
        int current = prefs.getInt(key, defaultValue);
        current = Math.max(min, Math.min(max, current));
        seek.setMax(max - min);
        seek.setProgress(current - min);
        value.setText(studioSliderLabel(current, suffix, tenths));
        seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar bar, int progress, boolean fromUser) {
                int actual = min + progress;
                prefs.edit().putInt(key, actual).apply();
                value.setText(studioSliderLabel(actual, suffix, tenths));
                updateStudioPreview();
            }
            @Override public void onStartTrackingTouch(SeekBar bar) {}
            @Override public void onStopTrackingTouch(SeekBar bar) {}
        });
        item.addView(seek, lp(-1, 42));
        card.addView(item, lp(-1, -2));
    }

    private String studioSliderLabel(int value, String suffix, boolean tenths) {
        if (tenths) return String.format(java.util.Locale.US, "%.1f%s", value / 10f, suffix);
        return value + suffix;
    }

    private void updateStudioPreview() {
        if (studioPreview == null) return;
        int a = parseColorOr(prefs.getString("design_bg_a",
                prefs.getString("background_hex", "#080d1c")), pageBackground());
        int b = parseColorOr(prefs.getString("design_bg_b", "#1a3046"), surface());
        GradientDrawable preview = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[]{a, b});
        preview.setCornerRadius(dp(prefs.getInt("design_radius", 18)));
        int width = prefs.getInt("design_border_width", 1);
        String borderStyle = prefs.getString("design_border_style", "solid");
        if (width > 0 && !"none".equals(borderStyle)) {
            int border = parseColorOr(prefs.getString("design_border_color", "#38536b"), LINE);
            if ("dashed".equals(borderStyle)) preview.setStroke(dp(width), border, dp(7), dp(4));
            else if ("dotted".equals(borderStyle)) preview.setStroke(dp(width), border, dp(2), dp(4));
            else preview.setStroke(dp("double".equals(borderStyle) ? Math.max(2, width * 2) : width), border);
        }
        studioPreview.setBackground(preview);
        if (studioPreviewTitle != null) studioPreviewTitle.setTextColor(Color.WHITE);
        if (studioPreviewMeta != null) studioPreviewMeta.setTextColor(Color.rgb(224, 233, 247));
        if (studioPreviewButton != null) studioPreviewButton.setBackground(shape(accent(), 0, 13));
    }

    private void applyStudioMotion(View target) {
        if (prefs.getBoolean("tube_lite_mode", false) || prefs.getBoolean("tube_battery_saver", false)) return;
        if (studioMotionAnimator != null) {
            studioMotionAnimator.cancel();
            studioMotionAnimator = null;
        }
        if (target == null) return;
        target.setTranslationY(0f);
        target.setScaleX(1f);
        target.setScaleY(1f);
        target.setAlpha(1f);
        if (!prefs.getBoolean("motion_enabled", true)) return;
        String effect = prefs.getString("design_effect", "none");
        float intensity = prefs.getInt("design_intensity", 42) / 100f;
        float speed = Math.max(0.5f, prefs.getInt("design_speed_tenths", 10) / 10f);
        ObjectAnimator animator;
        if ("float".equals(effect)) {
            float distance = dp(2f + intensity * 5f);
            animator = ObjectAnimator.ofFloat(target, View.TRANSLATION_Y, 0f, -distance, 0f);
        } else if ("pulse".equals(effect)) {
            float scale = 1f + 0.006f + intensity * 0.025f;
            animator = ObjectAnimator.ofFloat(target, View.SCALE_X, 1f, scale, 1f);
            target.setPivotX(target.getWidth() / 2f);
            target.setPivotY(target.getHeight() / 2f);
        } else if ("shimmer".equals(effect)) {
            animator = ObjectAnimator.ofFloat(target, View.ALPHA, 1f, Math.max(0.76f, 1f - intensity * 0.24f), 1f);
        } else if ("scan".equals(effect)) {
            float distance = dp(1f + intensity * 3f);
            animator = ObjectAnimator.ofFloat(target, View.TRANSLATION_Y, 0f, distance, 0f);
        } else if ("animated".equals(prefs.getString("design_bg_style", ""))) {
            animator = ObjectAnimator.ofFloat(target, View.ALPHA, 1f, 0.94f, 1f);
        } else {
            return;
        }
        animator.setDuration((long) (2600f / speed));
        animator.setRepeatCount(ValueAnimator.INFINITE);
        animator.setRepeatMode(ValueAnimator.RESTART);
        animator.start();
        studioMotionAnimator = animator;
    }

    private void applyStudioAppearance() {
        prefs.edit().putBoolean("design_enabled", true).apply();
        renderTab(currentTab);
        toast("Personalisasi ARYANZZ Tube berhasil diterapkan.");
    }

    private void resetStudio() {
        prefs.edit()
                .putString("theme", "dark")
                .putBoolean("studio_custom_colors", true)
                .putString("accent_hex", "#8b5cf6")
                .putString("background_hex", "#080d1c")
                .putString("surface_hex", "#111c33")
                .putString("design_border_style", "solid")
                .putString("design_border_color", "#38536b")
                .putInt("design_border_width", 1)
                .putInt("design_radius", 18)
                .putString("design_bg_style", "gradient")
                .putString("design_bg_a", "#101b2b")
                .putString("design_bg_b", "#1a3046")
                .putString("design_effect", "none")
                .putInt("design_speed_tenths", 10)
                .putInt("design_intensity", 42)
                .putBoolean("motion_enabled", true)
                .putBoolean("design_enabled", true)
                .apply();
        renderTab("studio");
    }

    private void addCycleSetting(String title, String description, String key, String[] values, String[] names) {
        LinearLayout card = column();
        card.setPadding(dp(13), dp(12), dp(13), dp(12));
        card.setBackground(shape(surface(), LINE, 16));
        card.addView(label(title, 14, primaryText(), true));
        TextView desc = label(description, 11, secondaryText(), false);
        desc.setPadding(0, dp(3), 0, dp(9));
        card.addView(desc);
        String current = prefs.getString(key, values[0]);
        int index = 0;
        for (int i = 0; i < values.length; i++) if (values[i].equals(current)) index = i;
        final int selected = index;
        card.addView(action("Saat ini: " + names[selected] + "  ·  Ubah", CARD_ALT, accent(), () -> {
            String next = values[(selected + 1) % values.length];
            prefs.edit().putString(key, next).apply();
            renderTab("profile");
        }), lp(-1, 38));
        LinearLayout.LayoutParams p = lp(-1, -2);
        p.bottomMargin = dp(9);
        body.addView(card, p);
    }

    private void notice(String title, String message) {
        LinearLayout box = column();
        box.setPadding(dp(14), dp(13), dp(14), dp(13));
        box.setBackground(shape(surface(), LINE, 16));
        box.addView(label(title, 14, primaryText(), true));
        TextView text = label(message, 12, secondaryText(), false);
        text.setPadding(0, dp(5), 0, 0);
        box.addView(text);
        LinearLayout.LayoutParams p = lp(-1, -2);
        p.bottomMargin = dp(12);
        body.addView(box, p);
    }

    private void addVideoList(List<Video> list) {
        addVideoGrid(list);
    }

    private void addCategoryChips() {
        android.widget.HorizontalScrollView scroller = new android.widget.HorizontalScrollView(this);
        scroller.setHorizontalScrollBarEnabled(false);
        LinearLayout chips = row();
        String[][] categories = new String[][]{
                {"Untukmu", "video populer Indonesia"},
                {"Shorts", "#shorts Indonesia"},
                {"Musik", "musik Indonesia terbaru"},
                {"Gaming", "gameplay Indonesia"},
                {"Film", "trailer film terbaru"},
                {"Belajar", "video edukasi Indonesia"},
                {"Olahraga", "highlight olahraga"}
        };
        for (String[] category : categories) {
            Runnable click = "Shorts".equals(category[0])
                    ? () -> openSecondaryTab("shorts")
                    : () -> runSearch(category[1]);
            TextView chip = action(category[0], surface(), secondaryText(), click);
            LinearLayout.LayoutParams p = lp(-2, 36);
            p.rightMargin = dp(8);
            chips.addView(chip, p);
        }
        scroller.addView(chips);
        LinearLayout.LayoutParams p = lp(-1, 42);
        p.bottomMargin = dp(12);
        body.addView(scroller, p);
    }

    private void addFeaturedVideo(Video video) {
        FrameLayout hero = new FrameLayout(this);
        hero.setBackground(shape(CARD_ALT, LINE, 18));
        hero.setClipToOutline(true);
        ImageView image = new ImageView(this);
        image.setScaleType(ImageView.ScaleType.FIT_CENTER);
        image.setBackgroundColor(Color.BLACK);
        int heroWidth = getResources().getDisplayMetrics().widthPixels - dp(36);
        int heroHeight = Math.max(dp(150), Math.round(heroWidth * 9f / 16f));
        hero.addView(image, new FrameLayout.LayoutParams(-1, heroHeight));
        if (video.thumbnail != null && !video.thumbnail.isEmpty()) loadThumbnail(video.thumbnail, image);
        hero.setContentDescription(video.title + " · " + video.channel);
        hero.setFocusable(true);
        hero.setOnClickListener(v -> openPlayer(video));
        LinearLayout.LayoutParams p = lp(-1, heroHeight);
        p.bottomMargin = dp(9);
        body.addView(hero, p);

        TextView title = label(video.title, 16, primaryText(), true);
        title.setMaxLines(2);
        body.addView(title, lp(-1, -2));
        TextView channel = label(video.channel, 11, secondaryText(), false);
        channel.setPadding(0, dp(4), 0, dp(14));
        body.addView(channel, lp(-1, -2));
        animateEntrance(hero, 0);
    }

    private void addHomeVideoList(List<Video> list) {
        LinearLayout stack = column();
        int width = Math.max(dp(160), getResources().getDisplayMetrics().widthPixels - dp(36));
        int height = Math.max(dp(90), Math.round(width * 9f / 16f));
        for (Video video : list) {
            LinearLayout card = column();
            FrameLayout media = new FrameLayout(this);
            media.setBackground(shape(CARD_ALT, LINE, 16));
            media.setClipToOutline(true);
            ImageView image = new ImageView(this);
            image.setScaleType(ImageView.ScaleType.FIT_CENTER);
            image.setBackgroundColor(Color.BLACK);
            media.addView(image, new FrameLayout.LayoutParams(-1, height));
            if (video.thumbnail != null && !video.thumbnail.isEmpty()) loadThumbnail(video.thumbnail, image);
            media.setContentDescription(video.title + " · " + video.channel);
            media.setOnClickListener(v -> openPlayer(video));
            card.addView(media, lp(-1, height));

            TextView title = label(video.title, 14, primaryText(), true);
            title.setMaxLines(2);
            title.setPadding(0, dp(8), 0, 0);
            card.addView(title, lp(-1, -2));
            TextView channel = label(video.channel, 10, secondaryText(), false);
            channel.setMaxLines(1);
            channel.setPadding(0, dp(3), 0, 0);
            card.addView(channel, lp(-1, -2));
            String metaText = video.duration == null || video.duration.isEmpty() ? "" : "Durasi " + video.duration;
            if (video.views != null && !video.views.trim().isEmpty()) {
                metaText += (metaText.isEmpty() ? "" : " · ") + video.views;
                if (!metaText.endsWith("tayangan")) metaText += " tayangan";
            }
            if (!metaText.isEmpty()) {
                TextView meta = label(metaText, 9, secondaryText(), false);
                meta.setMaxLines(1);
                meta.setPadding(0, dp(3), 0, dp(12));
                card.addView(meta, lp(-1, -2));
            }
            card.setClickable(true);
            card.setOnClickListener(v -> openPlayer(video));
            LinearLayout.LayoutParams cardParams = lp(-1, -2);
            cardParams.bottomMargin = dp(18);
            stack.addView(card, cardParams);
        }
        body.addView(stack);
    }

    private void addVideoGrid(List<Video> list) {
        LinearLayout grid = column();
        for (int i = 0; i < list.size(); i += 2) {
            LinearLayout line = row();
            line.setGravity(Gravity.TOP);
            line.addView(videoTile(list.get(i)), new LinearLayout.LayoutParams(0, -2, 1));
            if (i + 1 < list.size()) {
                View gap = new View(this);
                line.addView(gap, lp(10, 1));
                line.addView(videoTile(list.get(i + 1)), new LinearLayout.LayoutParams(0, -2, 1));
            } else {
                line.addView(new View(this), new LinearLayout.LayoutParams(0, 1, 1));
            }
            LinearLayout.LayoutParams p = lp(-1, -2);
            p.bottomMargin = dp(16);
            grid.addView(line, p);
        }
        body.addView(grid);
    }

    private LinearLayout videoTile(Video video) {
        LinearLayout tile = column();
        FrameLayout media = new FrameLayout(this);
        media.setBackground(shape(CARD_ALT, LINE, 14));
        media.setClipToOutline(true);
        ImageView thumb = new ImageView(this);
        thumb.setScaleType(ImageView.ScaleType.FIT_CENTER);
        thumb.setBackgroundColor(Color.BLACK);
        int tileWidth = Math.max(dp(120), (getResources().getDisplayMetrics().widthPixels - dp(46)) / 2);
        int mediaHeight = Math.max(dp(68), Math.round(tileWidth * 9f / 16f));
        media.addView(thumb, new FrameLayout.LayoutParams(-1, mediaHeight));
        if (video.thumbnail != null && !video.thumbnail.isEmpty()) loadThumbnail(video.thumbnail, thumb);
        tile.addView(media, lp(-1, mediaHeight));

        TextView title = label(video.title, 12, primaryText(), true);
        title.setMaxLines(2);
        title.setPadding(dp(1), dp(7), dp(1), 0);
        tile.addView(title, lp(-1, 38));
        TextView channel = label(video.channel, 10, secondaryText(), false);
        channel.setMaxLines(1);
        tile.addView(channel, lp(-1, 18));
        String metaText = video.duration == null || video.duration.isEmpty() ? "" : "Durasi " + video.duration;
        if (video.views != null && !video.views.trim().isEmpty()) {
            metaText += (metaText.isEmpty() ? "" : " · ") + video.views;
            if (!metaText.endsWith("tayangan")) metaText += " tayangan";
        }
        if (!metaText.isEmpty()) {
            TextView meta = label(metaText, 9, secondaryText(), false);
            meta.setMaxLines(1);
            tile.addView(meta, lp(-1, 17));
        }
        tile.setClickable(true);
        tile.setOnClickListener(v -> openPlayer(video));
        animateEntrance(tile, body.getChildCount() + 1);
        return tile;
    }

    private boolean isSearchAction(int actionId, KeyEvent event) {
        return actionId == EditorInfo.IME_ACTION_SEARCH
                || (event != null
                && event.getKeyCode() == KeyEvent.KEYCODE_ENTER
                && event.getAction() == KeyEvent.ACTION_DOWN);
    }

    private void bindSearchInput(EditText input, Runnable submit) {
        input.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        input.setOnEditorActionListener((view, actionId, event) -> {
            if (isSearchAction(actionId, event)) {
                submit.run();
                return true;
            }
            return false;
        });
        input.setOnKeyListener((view, keyCode, event) -> {
            if (keyCode == KeyEvent.KEYCODE_ENTER && event != null
                    && event.getAction() == KeyEvent.ACTION_UP) {
                submit.run();
                return true;
            }
            return false;
        });
    }

    private void submitSearch() {
        String query = searchInput == null ? "" : searchInput.getText().toString().trim();
        if (query.isEmpty()) {
            searchRequestToken++;
            searchPaginationFailed = false;
            activeSearchQuery = "";
            videos.clear();
            channelResults.clear();
            videoSearchContinuation = "";
            channelSearchContinuation = "";
            searchLoading = false;
            searchMoreLoading = false;
            statusMessage = "";
            renderTab("home");
            return;
        }
        runSearch(query);
    }

    private void runSearch(String query) {
        hideKeyboard();
        final int requestToken = ++searchRequestToken;
        searchPaginationFailed = false;
        activeSearchQuery = query;
        if (searchInput != null && !query.equals(searchInput.getText().toString())) searchInput.setText(query);
        videos.clear();
        channelResults.clear();
        videoSearchContinuation = "";
        channelSearchContinuation = "";
        searchMoreLoading = false;
        searchLoading = true;
        statusMessage = "";
        renderTab("home");
        final String token = accessToken;
        io.execute(() -> {
            List<Video> parsedVideos = new ArrayList<>();
            List<Channel> parsedChannels = new ArrayList<>();
            String videoError = "";
            String channelError = "";
            String nextVideo = "";
            String nextChannel = "";
            try {
                JSONObject response = searchPublicChannelsPage(query, "");
                parsedChannels = parsePublicSearchChannels(response);
                nextChannel = response.optString("continuation", "");
                if ("null".equalsIgnoreCase(nextChannel)) nextChannel = "";
            } catch (Exception error) {
                channelError = safeMessage(error);
            }
            try {
                JSONObject response = searchPublicVideosPage(query, "");
                parsedVideos = parsePublicSearchVideos(response);
                nextVideo = response.optString("continuation", "");
                if ("null".equalsIgnoreCase(nextVideo)) nextVideo = "";
            } catch (Exception error) {
                videoError = safeMessage(error);
            }
            if (parsedVideos.isEmpty() && (token != null || !API_KEY.trim().isEmpty())) {
                try {
                    String url = "https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=15&regionCode=ID&relevanceLanguage=id&q="
                            + URLEncoder.encode(query, "UTF-8");
                    if (!API_KEY.trim().isEmpty()) url += "&key=" + URLEncoder.encode(API_KEY, "UTF-8");
                    JSONObject result = requestJson(url, token);
                    parsedVideos = parseVideos(result, true);
                    nextVideo = "";
                } catch (Exception error) {
                    if (videoError.isEmpty()) videoError = safeMessage(error);
                }
            }
            if (!parsedVideos.isEmpty()) {
                try { loadVideoDurations(parsedVideos); } catch (Exception ignored) {}
                if (token != null || !API_KEY.trim().isEmpty()) {
                    try { loadVideoStatuses(parsedVideos, token); } catch (Exception ignored) {}
                }
            }
            final List<Video> videoResults = parsedVideos;
            final List<Channel> channelResultsFound = parsedChannels;
            final String finalVideoError = videoError;
            final String finalChannelError = channelError;
            final String finalVideoContinuation = nextVideo;
            final String finalChannelContinuation = nextChannel;
            main.post(() -> {
                if (requestToken != searchRequestToken || !query.equals(activeSearchQuery)) return;
                videos.clear();
                videos.addAll(videoResults);
                channelResults.clear();
                channelResults.addAll(channelResultsFound);
                videoSearchContinuation = finalVideoContinuation;
                channelSearchContinuation = finalChannelContinuation;
                searchLoading = false;
                if (videoResults.isEmpty() && channelResultsFound.isEmpty()) {
                    statusMessage = !finalChannelError.isEmpty() ? finalChannelError
                            : (!finalVideoError.isEmpty() ? finalVideoError : "Belum ada hasil. Coba kata kunci lain.");
                } else {
                    statusMessage = "";
                }
                if ("home".equals(currentTab)) renderTab("home");
            });
        });
    }

    private void loadMoreSearchResults() {
        if (searchMoreLoading || searchLoading) return;
        final String query = activeSearchQuery;
        if (query.isEmpty()) return;
        final int requestToken = searchRequestToken;
        searchPaginationFailed = false;
        final String videoToken = videoSearchContinuation;
        final String channelToken = channelSearchContinuation;
        if (videoToken.isEmpty() && channelToken.isEmpty()) return;
        searchMoreLoading = true;
        final String targetTab = currentTab;
        final int previousScroll = mainScroll == null ? 0 : mainScroll.getScrollY();
        renderTab(targetTab);
        if (mainScroll != null) mainScroll.post(() -> mainScroll.scrollTo(0, previousScroll));
        io.execute(() -> {
            List<Video> moreVideos = new ArrayList<>();
            List<Channel> moreChannels = new ArrayList<>();
            String nextVideo = videoToken;
            String nextChannel = channelToken;
            String videoError = "";
            String channelError = "";
            if (!videoToken.isEmpty()) {
                try {
                    JSONObject response = searchPublicVideosPage(query, videoToken);
                    moreVideos = parsePublicSearchVideos(response);
                    nextVideo = response.optString("continuation", "");
                    if ("null".equalsIgnoreCase(nextVideo) || videoToken.equals(nextVideo)) nextVideo = "";
                } catch (Exception failure) {
                    videoError = safeMessage(failure);
                    nextVideo = videoToken;
                }
            }
            if (!channelToken.isEmpty()) {
                try {
                    JSONObject response = searchPublicChannelsPage(query, channelToken);
                    moreChannels = parsePublicSearchChannels(response);
                    nextChannel = response.optString("continuation", "");
                    if ("null".equalsIgnoreCase(nextChannel) || channelToken.equals(nextChannel)) nextChannel = "";
                } catch (Exception failure) {
                    channelError = safeMessage(failure);
                    nextChannel = channelToken;
                }
            }
            try { loadVideoDurations(moreVideos); } catch (Exception ignored) {}
            final List<Video> videoPage = moreVideos;
            final List<Channel> channelPage = moreChannels;
            final String finalVideoToken = nextVideo;
            final String finalChannelToken = nextChannel;
            final String finalVideoError = videoError;
            final String finalChannelError = channelError;
            main.post(() -> {
                if (requestToken != searchRequestToken || !query.equals(activeSearchQuery)) return;
                for (Video item : videoPage) {
                    boolean exists = false;
                    for (Video current : videos) if (current.id.equals(item.id)) { exists = true; break; }
                    if (!exists) videos.add(item);
                }
                for (Channel item : channelPage) {
                    boolean exists = false;
                    for (Channel current : channelResults) if (current.url.equals(item.url)) { exists = true; break; }
                    if (!exists) channelResults.add(item);
                }
                videoSearchContinuation = finalVideoToken;
                channelSearchContinuation = finalChannelToken;
                searchMoreLoading = false;
                searchPaginationFailed = !finalVideoError.isEmpty() || !finalChannelError.isEmpty();
                statusMessage = searchPaginationFailed
                        ? (!finalChannelError.isEmpty() ? finalChannelError : finalVideoError) : "";
                if (targetTab.equals(currentTab) && "home".equals(currentTab)) {
                    renderTab("home");
                    if (mainScroll != null) mainScroll.post(() -> mainScroll.scrollTo(0, previousScroll));
                }
            });
        });
    }

    private void loadPopular() {
        loadHomeFeedPage(false);
        loadShortsFeed();
    }

    private void refreshHomeFeed() {
        if (!"home".equals(currentTab) || !activeSearchQuery.isEmpty()) {
            if (homeSwipeRefresh != null) homeSwipeRefresh.setRefreshing(false);
            return;
        }
        homeContinuation = "";
        homeFallbackQueryIndex = 0;
        shortsRequestToken++;
        shortsLoading = false;
        shortsVideos.clear();
        shortsContinuation = "";
        shortsError = "";
        shortsMoreLoading = false;
        shortsLoaded = false;
        loadHomeFeedPage(false);
        loadShortsFeed();
    }

    private void loadHomeFeedPage(boolean append) {
        if (append) {
            if (homeLoading || homeMoreLoading) return;
        } else {
            // A pull-to-refresh supersedes any older request instead of being
            // ignored while the first feed page is still loading.
            homeRequestToken++;
        }

        final int requestToken = homeRequestToken;
        final String continuation = append ? homeContinuation : "";
        final boolean useFallback = append && continuation.isEmpty();
        final String fallbackQuery = useFallback
                ? HOME_FALLBACK_QUERIES[homeFallbackQueryIndex % HOME_FALLBACK_QUERIES.length] : "";
        final int previousScroll = mainScroll == null ? 0 : mainScroll.getScrollY();
        if (append) homeMoreLoading = true;
        else {
            homeLoading = true;
            homeMoreLoading = false;
            homeContinuation = "";
            homeFallbackQueryIndex = 0;
            statusMessage = "";
        }
        io.execute(() -> {
            List<Video> parsed = new ArrayList<>();
            String nextContinuation = "";
            String errorMessage = "";
            boolean fallbackUsed = useFallback;
            boolean serverFallbackUsed = false;
            try {
                if (useFallback) {
                    android.util.Log.i("ARYANZZ_HOME", "Loading fallback query: " + fallbackQuery);
                    parsed = searchPublicVideos(fallbackQuery);
                } else {
                    String endpoint = PUBLIC_HOME_FEED_URL;
                    if (!continuation.isEmpty()) endpoint += "?continuation=" + URLEncoder.encode(continuation, "UTF-8");
                    android.util.Log.i("ARYANZZ_HOME", "GET " + endpoint);
                    JSONObject response = requestJson(endpoint, null);
                    if (!response.optBoolean("ok", false)) throw new Exception(response.optString("error", "Feed belum tersedia."));
                    parsed = parsePublicSearchVideos(response);
                    nextContinuation = response.optString("continuation", "");
                    if ("null".equalsIgnoreCase(nextContinuation)) nextContinuation = "";
                    serverFallbackUsed = response.optBoolean("fallbackUsed", false);
                    android.util.Log.i("ARYANZZ_HOME", "Home response parsed=" + parsed.size()
                            + " fallback=" + serverFallbackUsed + " continuation=" + !nextContinuation.isEmpty());
                }
            } catch (Exception error) {
                errorMessage = safeMessage(error);
                android.util.Log.e("ARYANZZ_HOME", "Home request failed: " + errorMessage, error);
                if (!append) {
                    try {
                        parsed = searchPublicVideos("video populer Indonesia");
                        fallbackUsed = true;
                        android.util.Log.i("ARYANZZ_HOME", "Client search fallback parsed=" + parsed.size());
                    } catch (Exception fallbackError) {
                        errorMessage = safeMessage(fallbackError);
                        android.util.Log.e("ARYANZZ_HOME", "Client search fallback failed: " + errorMessage, fallbackError);
                    }
                }
            }

            try {
                loadVideoDurations(parsed);
            } catch (Exception metadataError) {
                android.util.Log.e("ARYANZZ_HOME", "Duration metadata lookup failed: " + safeMessage(metadataError), metadataError);
            }

            if (!append && !hasLongFormVideos(parsed)) {
                String[] fallbackQueries = new String[]{
                        "video populer Indonesia",
                        "podcast Indonesia full episode",
                        "dokumenter Indonesia lengkap"
                };
                for (String candidateQuery : fallbackQueries) {
                    try {
                        List<Video> fallbackVideos = searchPublicVideos(candidateQuery);
                        loadVideoDurations(fallbackVideos);
                        if (hasLongFormVideos(fallbackVideos)) {
                            parsed = fallbackVideos;
                            fallbackUsed = true;
                            nextContinuation = "";
                            break;
                        }
                    } catch (Exception fallbackError) {
                        android.util.Log.w("ARYANZZ_HOME", "Long-form fallback failed: " + safeMessage(fallbackError));
                    }
                }
            }
            android.util.Log.i("ARYANZZ_HOME", "Home candidates after metadata=" + parsed.size());
            final boolean hasLongFormResults = hasLongFormVideos(parsed);
            final List<Video> results = parsed;
            final String finalContinuation = nextContinuation;
            final String finalError = errorMessage;
            final boolean usedFallback = fallbackUsed;
            final boolean usedServerFallback = serverFallbackUsed;
            main.post(() -> {
                if (requestToken != homeRequestToken) {
                    android.util.Log.w("ARYANZZ_HOME", "Discarded stale home response token=" + requestToken
                            + " current=" + homeRequestToken);
                    return;
                }
                android.util.Log.i("ARYANZZ_HOME", "Applying home results=" + results.size()
                        + " error=" + finalError + " append=" + append);
                // Keep the visible feed in place if refresh fails; replace it
                // only after a real page has arrived.
                if (!append && hasLongFormResults) {
                    homeVideos.clear();
                    homeVideoIds.clear();
                }
                int added = 0;
                for (Video video : results) {
                    if (!isVerifiedLongFormVideo(video) || video.id == null || video.id.isEmpty()) continue;
                    if (homeVideoIds.add(video.id)) {
                        homeVideos.add(video);
                        added++;
                    }
                }
                if (!usedFallback) homeContinuation = finalContinuation;
                else if (append) homeFallbackQueryIndex++;
                else homeFallbackQueryIndex = 1;
                if (usedServerFallback && finalContinuation.isEmpty()) homeFallbackQueryIndex = 0;
                homeLoading = false;
                homeMoreLoading = false;
                if (homeSwipeRefresh != null) homeSwipeRefresh.setRefreshing(false);
                if (added == 0 && !finalError.isEmpty()) statusMessage = finalError;
                else if (added > 0) statusMessage = "";
                if ("home".equals(currentTab) && activeSearchQuery.isEmpty()) {
                    syncHomeFallbackVideos();
                }
                if (!append && !prefs.getBoolean("tube_lite_mode", false)
                        && !prefs.getBoolean("tube_battery_saver", false)) loadShortsFeed();
            });
        });
    }

    private boolean isVerifiedLongFormVideo(Video video) {
        if (video == null || video.shorts) return false;
        return parseDurationSeconds(video.duration) > 180;
    }

    private boolean hasLongFormVideos(List<Video> list) {
        if (list == null) return false;
        for (Video video : list) {
            if (isVerifiedLongFormVideo(video)) return true;
        }
        return false;
    }

    private void loadShortsFeed() {
        if (prefs.getBoolean("tube_lite_mode", false) || prefs.getBoolean("tube_battery_saver", false)) {
            shortsVideos.clear();
            shortsContinuation = "";
            shortsError = "Shorts dijeda dalam mode hemat data atau hemat baterai.";
            shortsLoaded = true;
            shortsLoading = false;
            if ("shorts".equals(currentTab)) renderTab("shorts");
            return;
        }
        if (shortsLoading || shortsLoaded) return;
        final int requestToken = ++shortsRequestToken;
        shortsLoading = true;
        shortsError = "";
        io.execute(() -> {
            List<Video> parsed = new ArrayList<>();
            String nextContinuation = "";
            String errorMessage = "";
            try {
                android.util.Log.i("ARYANZZ_HOME", "Loading dedicated Shorts feed");
                JSONObject response = searchPublicVideosPage("#shorts Indonesia", "");
                parsed = parsePublicSearchVideos(response);
                nextContinuation = response.optString("continuation", "");
                if ("null".equalsIgnoreCase(nextContinuation)) nextContinuation = "";
                loadVideoDurations(parsed);
            } catch (Exception shortsError) {
                errorMessage = safeMessage(shortsError);
                android.util.Log.e("ARYANZZ_HOME", "Shorts request failed: " + errorMessage, shortsError);
            }
            List<Video> filtered = new ArrayList<>();
            for (Video video : parsed) {
                if (video != null && video.shorts) filtered.add(video);
            }
            final List<Video> results = filtered;
            final String finalContinuation = nextContinuation;
            final String finalError = errorMessage;
            android.util.Log.i("ARYANZZ_HOME", "Shorts results after duration filter=" + results.size()
                    + " candidates=" + parsed.size());
            main.post(() -> {
                if (requestToken != shortsRequestToken) return;
                if (finalError.isEmpty() || !results.isEmpty()) {
                    shortsVideos.clear();
                    shortsVideos.addAll(results);
                }
                if (finalError.isEmpty() || !results.isEmpty()) shortsContinuation = finalContinuation;
                shortsError = finalError;
                shortsLoading = false;
                shortsLoaded = true;
                if ("shorts".equals(currentTab)) renderTab("shorts");
            });
        });
    }

    private void loadMoreShortsFeed() {
        if (shortsLoading || shortsMoreLoading || shortsContinuation.isEmpty()) return;
        final int requestToken = shortsRequestToken;
        final String pageToken = shortsContinuation;
        final int previousScroll = mainScroll == null ? 0 : mainScroll.getScrollY();
        shortsMoreLoading = true;
        io.execute(() -> {
            List<Video> parsed = new ArrayList<>();
            String nextContinuation = pageToken;
            String errorMessage = "";
            try {
                JSONObject response = searchPublicVideosPage("#shorts Indonesia", pageToken);
                parsed = parsePublicSearchVideos(response);
                nextContinuation = response.optString("continuation", "");
                if ("null".equalsIgnoreCase(nextContinuation)) nextContinuation = "";
                loadVideoDurations(parsed);
            } catch (Exception error) {
                errorMessage = safeMessage(error);
                android.util.Log.e("ARYANZZ_HOME", "Shorts pagination failed: " + errorMessage, error);
            }
            List<Video> filtered = new ArrayList<>();
            for (Video video : parsed) {
                if (video != null && video.shorts) filtered.add(video);
            }
            final List<Video> results = filtered;
            final String finalContinuation = nextContinuation;
            final String finalError = errorMessage;
            main.post(() -> {
                if (requestToken != shortsRequestToken || !pageToken.equals(shortsContinuation)) return;
                Set<String> seen = new HashSet<>();
                for (Video current : shortsVideos) if (current != null && current.id != null) seen.add(current.id);
                for (Video video : results) {
                    if (video.id != null && seen.add(video.id)) shortsVideos.add(video);
                }
                shortsContinuation = finalError.isEmpty()
                        ? (pageToken.equals(finalContinuation) ? "" : finalContinuation)
                        : pageToken;
                shortsError = finalError;
                shortsMoreLoading = false;
                if ("shorts".equals(currentTab)) {
                    renderTab("shorts");
                    if (mainScroll != null) mainScroll.post(() -> mainScroll.scrollTo(0, previousScroll));
                }
            });
        });
    }

    private void addShortsGrid(List<Video> list) {
        if (list == null || list.isEmpty()) return;
        // Compact two-column portrait cards keep Shorts thumbnails from
        // dominating the entire page while preserving the original 9:16 ratio.
        LinearLayout grid = column();
        int contentWidth = getResources().getDisplayMetrics().widthPixels - dp(36);
        int gap = dp(10);
        int tileWidth = Math.max(dp(120), (contentWidth - gap) / 2);
        int mediaHeight = Math.round(tileWidth * 16f / 9f);
        for (int i = 0; i < list.size(); i += 2) {
            LinearLayout pair = row();
            for (int j = i; j < Math.min(i + 2, list.size()); j++) {
                LinearLayout tile = shortsTile(list.get(j), mediaHeight);
                animateEntrance(tile, j);
                LinearLayout.LayoutParams tileLp = new LinearLayout.LayoutParams(0, -2, 1f);
                if (j > i) tileLp.leftMargin = gap;
                pair.addView(tile, tileLp);
            }
            LinearLayout.LayoutParams pairLp = lp(-1, -2);
            pairLp.bottomMargin = dp(12);
            grid.addView(pair, pairLp);
        }
        body.addView(grid);
    }

    private LinearLayout shortsTile(Video video, int mediaHeight) {
        LinearLayout tile = column();
        tile.setBackground(shape(surface(), LINE, 14));
        tile.setClipToOutline(true);
        FrameLayout media = new FrameLayout(this);
        media.setBackground(shape(CARD_ALT, 0, 12));
        media.setClipToOutline(true);
        ImageView image = new ImageView(this);
        image.setScaleType(ImageView.ScaleType.FIT_CENTER);
        image.setBackgroundColor(Color.BLACK);
        media.addView(image, new FrameLayout.LayoutParams(-1, -1));
        if (video.thumbnail != null && !video.thumbnail.isEmpty()) loadThumbnail(video.thumbnail, image);

        TextView badge = label("SHORTS", 9, Color.WHITE, true);
        badge.setGravity(Gravity.CENTER);
        badge.setPadding(dp(7), dp(3), dp(7), dp(3));
        badge.setBackground(shape(Color.argb(210, 5, 9, 16), 0, 6));
        FrameLayout.LayoutParams badgeParams = new FrameLayout.LayoutParams(-2, dp(22), Gravity.TOP | Gravity.LEFT);
        badgeParams.setMargins(dp(7), dp(7), 0, 0);
        media.addView(badge, badgeParams);

        if (video.duration != null && !video.duration.isEmpty()) {
            TextView duration = label(video.duration, 9, Color.WHITE, true);
            duration.setGravity(Gravity.CENTER);
            duration.setPadding(dp(6), dp(3), dp(6), dp(3));
            duration.setBackground(shape(Color.argb(220, 5, 9, 16), 0, 6));
            FrameLayout.LayoutParams durationParams = new FrameLayout.LayoutParams(-2, dp(22), Gravity.RIGHT | Gravity.BOTTOM);
            durationParams.setMargins(0, 0, dp(7), dp(7));
            media.addView(duration, durationParams);
        }

        tile.addView(media, lp(-1, mediaHeight));
        TextView title = label(video.title, 11, primaryText(), true);
        title.setMaxLines(2);
        title.setPadding(dp(8), dp(8), dp(8), dp(3));
        tile.addView(title, lp(-1, -2));
        TextView channel = label(video.channel, 9, secondaryText(), false);
        channel.setMaxLines(1);
        channel.setPadding(dp(8), 0, dp(8), dp(8));
        tile.addView(channel, lp(-1, -2));
        tile.setOnClickListener(v -> openPlayer(video));
        return tile;
    }

    private void addShortsCarousel(List<Video> list) {
        if (list == null || list.isEmpty()) return;
        android.widget.HorizontalScrollView scroller = new android.widget.HorizontalScrollView(this);
        scroller.setHorizontalScrollBarEnabled(false);
        LinearLayout strip = row();
        for (Video video : list) {
            LinearLayout tile = column();
            tile.setBackground(shape(surface(), LINE, 13));
            tile.setClipToOutline(true);
            FrameLayout media = new FrameLayout(this);
            media.setBackground(shape(CARD_ALT, 0, 12));
            media.setClipToOutline(true);
            ImageView image = new ImageView(this);
            image.setScaleType(ImageView.ScaleType.FIT_CENTER);
            image.setBackgroundColor(Color.BLACK);
            media.addView(image, new FrameLayout.LayoutParams(-1, -1));
            if (video.thumbnail != null && !video.thumbnail.isEmpty()) loadThumbnail(video.thumbnail, image);
            TextView badge = label("SHORTS", 9, Color.WHITE, true);
            badge.setGravity(Gravity.CENTER);
            badge.setPadding(dp(7), dp(3), dp(7), dp(3));
            badge.setBackground(shape(Color.argb(205, 5, 9, 16), 0, 6));
            FrameLayout.LayoutParams badgeLp = new FrameLayout.LayoutParams(-2, dp(22), Gravity.TOP | Gravity.LEFT);
            badgeLp.setMargins(dp(7), dp(7), 0, 0);
            media.addView(badge, badgeLp);
            tile.addView(media, lp(118, 210));
            TextView title = label(video.title, 10, primaryText(), true);
            title.setMaxLines(2);
            title.setPadding(dp(8), dp(7), dp(8), dp(2));
            tile.addView(title, lp(118, 42));
            tile.setOnClickListener(v -> openPlayer(video));
            animateEntrance(tile, strip.getChildCount());
            LinearLayout.LayoutParams tileLp = lp(118, -2);
            tileLp.rightMargin = dp(9);
            strip.addView(tile, tileLp);
        }
        scroller.addView(strip);
        LinearLayout.LayoutParams p = lp(-1, -2);
        p.bottomMargin = dp(14);
        body.addView(scroller, p);
    }

    private JSONObject searchPublicChannelsPage(String query, String continuation) throws Exception {
        JSONObject payload = new JSONObject();
        payload.put("query", query);
        if (continuation != null && !continuation.isEmpty()) payload.put("continuation", continuation);
        JSONObject response = postJson("https://aryanzz-donwloader.aryanz.workers.dev/api/youtube/channels/search", payload);
        if (!response.optBoolean("ok", false)) {
            throw new Exception(response.optString("error", "Pencarian channel belum tersedia."));
        }
        return response;
    }

    private List<Channel> parsePublicSearchChannels(JSONObject response) {
        List<Channel> out = new ArrayList<>();
        JSONArray items = response == null ? null : response.optJSONArray("results");
        if (items == null) return out;
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item == null || item.optString("url").trim().isEmpty()) continue;
            out.add(new Channel(item));
        }
        return out;
    }

    private List<Channel> searchPublicChannels(String query) throws Exception {
        return parsePublicSearchChannels(searchPublicChannelsPage(query, ""));
    }

    private void addChannelList(List<Channel> list) {
        for (Channel channel : list) {
            LinearLayout card = row();
            card.setGravity(Gravity.CENTER_VERTICAL);
            card.setPadding(dp(11), dp(10), dp(12), dp(10));
            card.setBackground(shape(surface(), LINE, 14));
            ImageView avatar = new ImageView(this);
            avatar.setScaleType(ImageView.ScaleType.CENTER_CROP);
            avatar.setBackground(shape(CARD_ALT, 0, 40));
            avatar.setClipToOutline(true);
            card.addView(avatar, new LinearLayout.LayoutParams(dp(56), dp(56)));
            if (!channel.avatar.isEmpty()) loadThumbnail(channel.avatar, avatar);

            LinearLayout info = column();
            info.setPadding(dp(11), 0, 0, 0);
            LinearLayout nameRow = row();
            TextView name = label(channel.title, 14, primaryText(), true);
            name.setMaxLines(1);
            nameRow.addView(name, new LinearLayout.LayoutParams(0, dp(22), 1));
            if (channel.verified) {
                TextView verified = label("✓", 10, Color.WHITE, true);
                verified.setGravity(Gravity.CENTER);
                verified.setBackground(shape(Color.rgb(45, 139, 255), 0, 18));
                nameRow.addView(verified, lp(18, 18));
            }
            info.addView(nameRow, lp(-1, 22));
            String meta = channel.handle.isEmpty() ? "" : "@" + channel.handle;
            if (!channel.subscriberCount.isEmpty()) meta += (meta.isEmpty() ? "" : " · ") + channel.subscriberCount;
            if (!channel.videoCount.isEmpty()) meta += (meta.isEmpty() ? "" : " · ") + channel.videoCount + " video";
            info.addView(label(meta, 10, secondaryText(), false), lp(-1, 20));
            card.addView(info, new LinearLayout.LayoutParams(0, -2, 1));
            TextView arrow = label("›", 24, secondaryText(), true);
            card.addView(arrow, lp(22, 36));
            card.setClickable(true);
            card.setOnClickListener(v -> {
                Intent intent = new Intent(this, ChannelActivity.class);
                intent.putExtra("channel_url", channel.url);
                startActivity(intent);
            });
            animateEntrance(card, body.getChildCount());
            LinearLayout.LayoutParams p = lp(-1, -2);
            p.bottomMargin = dp(8);
            body.addView(card, p);
        }
    }

    private JSONObject searchPublicVideosPage(String query, String continuation) throws Exception {
        JSONObject payload = new JSONObject();
        payload.put("query", query);
        if (continuation != null && !continuation.isEmpty()) payload.put("continuation", continuation);
        android.util.Log.i("ARYANZZ_NET", "POST " + PUBLIC_SEARCH_URL + " query=" + query);
        JSONObject response = postJson(PUBLIC_SEARCH_URL, payload);
        android.util.Log.i("ARYANZZ_NET", "Search response ok=" + response.optBoolean("ok", false)
                + " results=" + (response.optJSONArray("results") == null ? 0 : response.optJSONArray("results").length()));
        if (!response.optBoolean("ok", false)) {
            throw new Exception(response.optString("error", "Sumber pencarian publik belum mengembalikan video."));
        }
        return response;
    }

    private List<Video> searchPublicVideos(String query) throws Exception {
        JSONObject response = searchPublicVideosPage(query, "");
        List<Video> parsed = parsePublicSearchVideos(response);
        if (parsed.isEmpty()) {
            String message = response.optString("error", "Sumber pencarian publik belum mengembalikan video.");
            throw new Exception(message);
        }
        return parsed;
    }

    private JSONObject requestJson(String urlString, String token) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(urlString).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(18000);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", "ARYANZZ-Tube-Android/1.0");
        if (token != null && !token.isEmpty()) connection.setRequestProperty("Authorization", "Bearer " + token);
        return readJsonResponse(connection);
    }

    private JSONObject postJson(String urlString, JSONObject payload) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(urlString).openConnection();
        connection.setRequestMethod("POST");
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(25000);
        connection.setDoOutput(true);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
        connection.setRequestProperty("Origin", "https://aryanzz-donwloader.aryanz.workers.dev");
        connection.setRequestProperty("Referer", "https://aryanzz-donwloader.aryanz.workers.dev/");
        connection.setRequestProperty("User-Agent", "ARYANZZ-Tube-Android/1.0");
        byte[] body = payload.toString().getBytes(StandardCharsets.UTF_8);
        connection.setFixedLengthStreamingMode(body.length);
        try (OutputStream output = connection.getOutputStream()) {
            output.write(body);
            output.flush();
        }
        return readJsonResponse(connection);
    }

    private JSONObject readJsonResponse(HttpURLConnection connection) throws Exception {
        int status = connection.getResponseCode();
        InputStream stream = status >= 200 && status < 300 ? connection.getInputStream() : connection.getErrorStream();
        StringBuilder text = new StringBuilder();
        try {
            if (stream != null) {
                try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = reader.readLine()) != null) text.append(line);
                }
            }
        } finally {
            connection.disconnect();
        }
        String requestPath = connection.getURL() == null ? "unknown" : connection.getURL().getPath();
        if (requestPath.contains("/api/youtube/") || requestPath.equals("/api/search")) {
            android.util.Log.i("ARYANZZ_NET", "HTTP " + status + " " + requestPath + " bytes=" + text.length());
        }
        JSONObject json = new JSONObject(text.length() == 0 ? "{}" : text.toString());
        if (status < 200 || status >= 300) {
            JSONObject error = json.optJSONObject("error");
            String message = error == null
                    ? json.optString("error", "HTTP " + status)
                    : error.optString("message", "HTTP " + status);
            throw new Exception(message);
        }
        return json;
    }

    private List<Video> parsePublicSearchVideos(JSONObject result) {
        List<Video> out = new ArrayList<>();
        JSONArray items = result.optJSONArray("results");
        if (items == null) return out;
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item == null) continue;
            String url = item.optString("url", item.optString("link", ""));
            String id = youtubeVideoIdFromUrl(url);
            String title = item.optString("title", "").trim();
            if (id.isEmpty() || title.isEmpty()) continue;
            String channel = item.optString("channel",
                    item.optString("uploader", item.optString("searchProvider", "YouTube")));
            String thumbnail = item.optString("thumbnail", item.optString("thumbnail_url", ""));
            if (thumbnail.isEmpty() || "null".equalsIgnoreCase(thumbnail.trim())
                    || "undefined".equalsIgnoreCase(thumbnail.trim())) {
                thumbnail = "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg";
            }
            Object durationValue = item.has("duration") && item.opt("duration") != JSONObject.NULL
                    ? item.opt("duration")
                    : item.has("durationSeconds") && item.opt("durationSeconds") != JSONObject.NULL
                    ? item.opt("durationSeconds")
                    : item.opt("lengthSeconds");
            String duration = parseDurationLabel(durationValue);
            String views = item.optString("views", "").trim();
            Video video = new Video(id, title, channel, thumbnail, views);
            video.duration = duration;
            int durationSeconds = parseDurationSeconds(duration);
            video.shorts = item.optBoolean("isShort", false) || "shorts".equalsIgnoreCase(item.optString("kind"))
                    || url.contains("/shorts/") || (durationSeconds > 0 && durationSeconds <= 180);
            out.add(video);
        }
        return out;
    }

    private String youtubeVideoIdFromUrl(String rawUrl) {
        try {
            Uri uri = Uri.parse(rawUrl);
            String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(java.util.Locale.US);
            String id = "";
            if (host.equals("youtu.be")) {
                List<String> parts = uri.getPathSegments();
                if (!parts.isEmpty()) id = parts.get(0);
            } else if (host.equals("youtube.com") || host.endsWith(".youtube.com")) {
                id = uri.getQueryParameter("v");
                if (id == null || id.isEmpty()) {
                    List<String> parts = uri.getPathSegments();
                    for (int i = 0; i + 1 < parts.size(); i++) {
                        if ("shorts".equals(parts.get(i)) || "embed".equals(parts.get(i)) || "live".equals(parts.get(i))) {
                            id = parts.get(i + 1);
                            break;
                        }
                    }
                }
            }
            return id != null && id.matches("[A-Za-z0-9_-]{11}") ? id : "";
        } catch (Exception ignored) {
            return "";
        }
    }

    private int parseDurationSeconds(String raw) {
        if (raw == null) return 0;
        String value = raw.trim();
        if (value.isEmpty() || "null".equalsIgnoreCase(value) || "undefined".equalsIgnoreCase(value)) return 0;
        try {
            if (value.matches("\\d+")) return Math.max(0, Integer.parseInt(value));
            java.util.regex.Matcher iso = java.util.regex.Pattern
                    .compile("(?i)^PT(?:(\\d+)H)?(?:(\\d+)M)?(?:(\\d+)S)?$").matcher(value);
            if (iso.matches()) {
                int hours = iso.group(1) == null ? 0 : Integer.parseInt(iso.group(1));
                int minutes = iso.group(2) == null ? 0 : Integer.parseInt(iso.group(2));
                int seconds = iso.group(3) == null ? 0 : Integer.parseInt(iso.group(3));
                return hours * 3600 + minutes * 60 + seconds;
            }
            if (value.matches("\\d{1,3}:\\d{2}(?::\\d{2})?")) {
                String[] parts = value.split(":");
                int total = 0;
                for (String part : parts) total = total * 60 + Integer.parseInt(part);
                return total;
            }
        } catch (Exception ignored) {}
        return 0;
    }

    private String parseDurationLabel(Object raw) {
        if (raw == null || raw == JSONObject.NULL) return "";
        String value = raw instanceof Number ? String.valueOf(((Number) raw).intValue()) : String.valueOf(raw).trim();
        int seconds = parseDurationSeconds(value);
        return seconds > 0 ? formatDuration(seconds) : "";
    }

    private String formatDuration(int seconds) {
        if (seconds <= 0) return "";
        int hours = seconds / 3600;
        int minutes = (seconds % 3600) / 60;
        int remaining = seconds % 60;
        return hours > 0
                ? String.format(java.util.Locale.US, "%d:%02d:%02d", hours, minutes, remaining)
                : String.format(java.util.Locale.US, "%d:%02d", minutes, remaining);
    }

        private List<Video> parseVideos(JSONObject result, boolean searchResults) {
        List<Video> out = new ArrayList<>();
        JSONArray items = result.optJSONArray("items");
        if (items == null) return out;
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item == null) continue;
            JSONObject idObject = item.optJSONObject("id");
            String id = searchResults ? (idObject == null ? "" : idObject.optString("videoId")) : item.optString("id");
            JSONObject snippet = item.optJSONObject("snippet");
            if (id.isEmpty() || snippet == null) continue;
            JSONObject thumbnails = snippet.optJSONObject("thumbnails");
            JSONObject image = thumbnails == null ? null : thumbnails.optJSONObject("medium");
            if (image == null && thumbnails != null) image = thumbnails.optJSONObject("high");
            String thumbnail = image == null ? "" : image.optString("url");
            String views = "";
            JSONObject stats = item.optJSONObject("statistics");
            if (stats != null) views = compactNumber(stats.optString("viewCount", ""));
            Video video = new Video(id, snippet.optString("title", "Video YouTube"),
                    snippet.optString("channelTitle", "Channel"), thumbnail, views);
            JSONObject contentDetails = item.optJSONObject("contentDetails");
            if (contentDetails != null) video.duration = parseDurationLabel(contentDetails.opt("duration"));
            JSONObject status = item.optJSONObject("status");
            if (status != null) {
                video.statusChecked = status.has("madeForKids") && status.has("embeddable");
                video.madeForKids = status.optBoolean("madeForKids", false);
                video.embeddable = status.optBoolean("embeddable", false);
            }
            out.add(video);
        }
        return out;
    }

    private void loadVideoDurations(List<Video> list) throws Exception {
        if (list == null || list.isEmpty()) return;
        final int batchSize = 15;
        List<Video> missing = new ArrayList<>();
        for (Video video : list) {
            if (video == null || video.id == null || !video.id.matches("[A-Za-z0-9_-]{11}")) continue;
            missing.add(video);
        }
        for (int start = 0; start < missing.size(); start += batchSize) {
            int end = Math.min(start + batchSize, missing.size());
            StringBuilder ids = new StringBuilder();
            for (int i = start; i < end; i++) {
                if (ids.length() > 0) ids.append(",");
                ids.append(missing.get(i).id);
            }
            String endpoint = YOUTUBE_METADATA_URL + "?ids=" + URLEncoder.encode(ids.toString(), "UTF-8");
            JSONObject response = requestJson(endpoint, null);
            JSONArray items = response.optJSONArray("items");
            if (items == null) continue;
            for (int i = start; i < end; i++) {
                Video video = missing.get(i);
                for (int j = 0; j < items.length(); j++) {
                    JSONObject item = items.optJSONObject(j);
                    if (item == null || !video.id.equals(item.optString("id"))) continue;
                    int seconds = item.optInt("durationSeconds", 0);
                    if (seconds <= 0) seconds = parseDurationSeconds(item.optString("duration", ""));
                    if (seconds > 0 && seconds <= 86400) {
                        video.duration = formatDuration(seconds);
                        // Public search pages sometimes omit duration and identify
                        // a Short only after the metadata lookup completes.
                        if (seconds <= 180) video.shorts = true;
                    } else video.duration = "";
                    break;
                }
            }
        }
    }

    private void loadVideoStatuses(List<Video> list, String token) throws Exception {
        if (list == null || list.isEmpty()) return;
        for (Video video : list) {
            video.statusChecked = false;
            video.madeForKids = false;
            video.embeddable = false;
        }
        StringBuilder ids = new StringBuilder();
        for (Video video : list) {
            if (video.id == null || video.id.isEmpty()) continue;
            if (ids.length() > 0) ids.append(",");
            ids.append(video.id);
        }
        if (ids.length() == 0) return;
        String url = "https://www.googleapis.com/youtube/v3/videos?part=status,contentDetails&id="
                + URLEncoder.encode(ids.toString(), "UTF-8");
        if (!API_KEY.trim().isEmpty()) url += "&key=" + URLEncoder.encode(API_KEY, "UTF-8");
        JSONObject response = requestJson(url, token);
        JSONArray items = response.optJSONArray("items");
        if (items == null) return;
        for (Video video : list) {
            for (int i = 0; i < items.length(); i++) {
                JSONObject item = items.optJSONObject(i);
                if (item == null || !video.id.equals(item.optString("id"))) continue;
                JSONObject status = item.optJSONObject("status");
                if (status != null) {
                    video.statusChecked = status.has("madeForKids") && status.has("embeddable");
                    video.madeForKids = status.optBoolean("madeForKids", false);
                    video.embeddable = status.optBoolean("embeddable", false);
                }
                JSONObject contentDetails = item.optJSONObject("contentDetails");
                if ((video.duration == null || video.duration.isEmpty()) && contentDetails != null) {
                    video.duration = parseDurationLabel(contentDetails.opt("duration"));
                }
                break;
            }
        }
    }

    private String compactNumber(String raw) {
        try {
            long n = Long.parseLong(raw);
            if (n >= 1_000_000_000L) return String.format(java.util.Locale.US, "%.1f M", n / 1_000_000_000.0);
            if (n >= 1_000_000L) return String.format(java.util.Locale.US, "%.1f jt", n / 1_000_000.0);
            if (n >= 1_000L) return String.format(java.util.Locale.US, "%.1f rb", n / 1_000.0);
            return Long.toString(n);
        } catch (Exception ignored) { return ""; }
    }

    private final android.util.LruCache<String,Bitmap> tubeImageCache = new android.util.LruCache<String,Bitmap>(12*1024*1024) {
        @Override protected int sizeOf(String key, Bitmap value) { return value.getByteCount(); }
    };

    private List<String> youtubeThumbnailCandidates(String raw) {
        List<String> candidates = new ArrayList<>();
        try {
            Uri uri = Uri.parse(raw);
            String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(java.util.Locale.ROOT);
            List<String> segments = uri.getPathSegments();
            if ((host.equals("i.ytimg.com") || host.equals("img.youtube.com")) && segments.size() >= 3
                    && ("vi".equals(segments.get(0)) || "vi_webp".equals(segments.get(0)))) {
                String videoId = segments.get(1);
                if (videoId.matches("[A-Za-z0-9_-]{11}")) {
                    for (String variant : new String[]{"maxresdefault", "hq720", "sddefault", "hqdefault", "mqdefault", "default"}) {
                        String candidate = "https://" + host + "/vi/" + videoId + "/" + variant + ".jpg";
                        if (!candidates.contains(candidate)) candidates.add(candidate);
                    }
                }
            }
        } catch (Exception ignored) {}
        if (raw != null && !raw.isEmpty() && !candidates.contains(raw)) candidates.add(raw);
        return candidates;
    }

    private void loadThumbnail(String url, ImageView target) {
        if (url == null || url.trim().isEmpty()) return;
        target.setTag(url);
        Bitmap cached = tubeImageCache.get(url);
        if (cached != null) { target.setImageBitmap(cached); return; }
        thumbnailIo.execute(() -> {
            if (!url.equals(target.getTag())) return;
            Bitmap bitmap = tubeImageCache.get(url);
            for (String candidate : youtubeThumbnailCandidates(url)) {
                if (bitmap != null || !url.equals(target.getTag())) break;
                bitmap = fetchThumbnailBitmap(candidate, url);
                if (bitmap == null) {
                    String proxy = thumbnailProxyUrl(candidate);
                    if (!proxy.equals(candidate)) bitmap = fetchThumbnailBitmap(proxy, url);
                }
            }
            if (bitmap != null) tubeImageCache.put(url, bitmap);
            Bitmap finalBitmap = bitmap;
            if (finalBitmap != null) main.post(() -> {
                if (url.equals(target.getTag())) {
                    target.setImageBitmap(finalBitmap);
                    if (prefs.getBoolean("motion_enabled", true) && !prefs.getBoolean("tube_lite_mode", false)
                            && !prefs.getBoolean("tube_battery_saver", false)) {
                        target.setAlpha(0.45f);
                        target.animate().alpha(1f).setDuration(320).start();
                    }
                }
            });
        });
    }

    private String thumbnailProxyUrl(String raw) {
        try {
            Uri uri = Uri.parse(raw);
            String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(java.util.Locale.ROOT);
            boolean youtubeImage = host.equals("i.ytimg.com") || host.equals("img.youtube.com")
                    || host.equals("yt3.ggpht.com") || host.equals("yt4.ggpht.com")
                    || host.endsWith(".ytimg.com") || host.endsWith(".googleusercontent.com");
            if (youtubeImage) return YOUTUBE_THUMBNAIL_API + "?url=" + Uri.encode(raw);
        } catch (Exception ignored) {}
        return raw;
    }

    private Bitmap fetchThumbnailBitmap(String requestUrl, String originalUrl) {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(requestUrl).openConnection();
            connection.setConnectTimeout(5000);
            connection.setReadTimeout(7000);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestProperty("Accept", "image/webp,image/jpeg,image/png,image/*");
            connection.setRequestProperty("User-Agent", "ARYANZZ-Tube-Android/1.0");
            String host = Uri.parse(originalUrl).getHost();
            if (host != null && !host.isEmpty()) connection.setRequestProperty("Referer", "https://" + host + "/");
            int status = connection.getResponseCode();
            String contentType = connection.getContentType();
            if (status != 200 || contentType == null || !contentType.toLowerCase(java.util.Locale.ROOT).startsWith("image/")) return null;
            try (InputStream in = connection.getInputStream()) {
                return BitmapFactory.decodeStream(in);
            }
        } catch (Exception ignored) {
            return null;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private void openPlayer(Video video) {
        verifyAndOpenPlayer(video);
    }

    private void showVerifiedPlayer(Video video) {
        if (!video.statusChecked) {
            launchPlayer(video);
            return;
        }
        if (video.madeForKids) {
            new AlertDialog.Builder(this)
                    .setTitle("Konten khusus anak")
                    .setMessage("Video ini ditandai Made for Kids dan tidak tersedia untuk pemutaran di ARYANZZ Tube. Aplikasi tidak akan mengalihkanmu ke browser atau aplikasi lain.")
                    .setPositiveButton("Mengerti", null).show();
            return;
        }
        if (!video.embeddable) {
            new AlertDialog.Builder(this)
                    .setTitle("Pemutaran tertanam tidak tersedia")
                    .setMessage("Pemilik video atau YouTube tidak mengizinkan pemutaran di aplikasi. ARYANZZ Tube tidak akan membuka situs atau aplikasi lain. Pilih video publik lain yang mengizinkan embed.")
                    .setPositiveButton("Mengerti", null).show();
            return;
        }
        launchPlayer(video);
    }

    private void launchPlayer(Video video) {
        if (video == null || video.id == null || !video.id.matches("[A-Za-z0-9_-]{11}")) {
            toast("ID video YouTube tidak valid.");
            return;
        }
        rememberHistory(video);
        Intent intent = new Intent(this, PlayerActivity.class);
        intent.putExtra("video_id", video.id);
        intent.putExtra("video_title", video.title);
        intent.putExtra("video_channel", video.channel);
        intent.putExtra("video_thumbnail", video.thumbnail);
        intent.putExtra("is_shorts", video.shorts);
        startActivity(intent);
    }

    private void verifyAndOpenPlayer(Video video) {
        if (API_KEY.trim().isEmpty() && accessToken == null) {
            launchPlayer(video);
            return;
        }
        final String token = accessToken;
        toast("Memeriksa status dan izin pemutaran video…");
        io.execute(() -> {
            try {
                loadVideoStatuses(Collections.singletonList(video), token);
                main.post(() -> {
                    if (video.statusChecked) showVerifiedPlayer(video);
                    else new AlertDialog.Builder(this)
                            .setTitle("Status video belum tersedia")
                            .setMessage("Status video belum dapat diverifikasi. ARYANZZ Tube hanya akan mencoba pemutar tertanam; jika ditolak, kamu tetap berada di dalam aplikasi.")
                            .setPositiveButton("Coba putar di ARYANZZ", (dialog, which) -> launchPlayer(video))
                            .setNegativeButton("Tutup", null).show();
                });
            } catch (Exception error) {
                main.post(() -> new AlertDialog.Builder(this)
                        .setTitle("Status video belum dapat diverifikasi")
                        .setMessage(safeMessage(error) + "\n\nKamu dapat mencoba pemutar tertanam. Jika YouTube menolak embed, pesan kegagalan akan ditampilkan di ARYANZZ Tube tanpa membuka aplikasi lain.")
                        .setPositiveButton("Coba putar di ARYANZZ", (dialog, which) -> launchPlayer(video))
                        .setNegativeButton("Tutup", null).show());
            }
        });
    }

    private void editPrivateNote(Video video) {
        EditText input = new EditText(this);
        input.setText(video.note == null ? "" : video.note);
        input.setHint("Tulis ide, ringkasan, atau bagian penting dari video ini…");
        input.setMinLines(3);
        input.setMaxLines(6);
        input.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(2000)});
        input.setGravity(Gravity.TOP);
        input.setPadding(dp(12), dp(10), dp(12), dp(10));
        new AlertDialog.Builder(this)
                .setTitle("Catatan pribadi")
                .setMessage("Catatan hanya disimpan di perangkat ini.")
                .setView(input)
                .setPositiveButton("Simpan", (dialog, which) -> {
                    video.note = input.getText().toString().trim();
                    if (!isSaved(video.id)) savedVideos.add(0, video);
                    persistSavedVideos();
                    toast("Catatan tersimpan di perangkat.");
                })
                .setNeutralButton("Hapus catatan", (dialog, which) -> {
                    video.note = "";
                    persistSavedVideos();
                    toast("Catatan dihapus.");
                })
                .setNegativeButton("Batal", null)
                .show();
    }

    private void persistSavedVideos() {
        JSONArray array = new JSONArray();
        for (Video v : savedVideos) array.put(v.toJson());
        prefs.edit().putString("saved_videos", array.toString()).apply();
    }

    private boolean isSaved(String id) {
        for (Video v : savedVideos) if (v.id.equals(id)) return true;
        return false;
    }

    private void toggleSaved(Video video) {
        if (isSaved(video.id)) {
            for (int i = savedVideos.size() - 1; i >= 0; i--)
                if (savedVideos.get(i).id.equals(video.id)) savedVideos.remove(i);
        } else {
            savedVideos.add(0, video);
        }
        persistSavedVideos();
    }

    private void loadSavedVideos() {
        savedVideos.clear();
        try {
            JSONArray array = new JSONArray(prefs.getString("saved_videos", "[]"));
            for (int i = 0; i < array.length(); i++) {
                JSONObject o = array.optJSONObject(i);
                if (o != null) savedVideos.add(Video.fromJson(o));
            }
        } catch (Exception ignored) {}
    }

    private void loadHistoryVideos() {
        historyVideos.clear();
        try {
            JSONArray array = new JSONArray(prefs.getString("history_videos", "[]"));
            for (int i = 0; i < array.length(); i++) {
                JSONObject o = array.optJSONObject(i);
                if (o != null) historyVideos.add(Video.fromJson(o));
            }
        } catch (Exception ignored) {}
    }

    private void rememberHistory(Video video) {
        if (video == null || video.id == null || video.id.isEmpty()) return;
        for (int i = historyVideos.size() - 1; i >= 0; i--) {
            if (video.id.equals(historyVideos.get(i).id)) historyVideos.remove(i);
        }
        historyVideos.add(0, video);
        while (historyVideos.size() > 50) historyVideos.remove(historyVideos.size() - 1);
        JSONArray array = new JSONArray();
        for (Video item : historyVideos) array.put(item.toJson());
        prefs.edit().putString("history_videos", array.toString()).apply();
    }

    private void startYoutubeAuthorization() {
        List<Scope> scopes = Collections.singletonList(new Scope(SCOPE_YOUTUBE));
        AuthorizationRequest request = AuthorizationRequest.builder().setRequestedScopes(scopes).build();
        Identity.getAuthorizationClient(this).authorize(request)
                .addOnSuccessListener(this, this::acceptAuthorization)
                .addOnFailureListener(this, error -> toast(authorizationError(error)));
    }

    private void acceptAuthorization(AuthorizationResult result) {
        if (result.hasResolution()) {
            try {
                authorizationLauncher.launch(new IntentSenderRequest.Builder(
                        result.getPendingIntent().getIntentSender()).build());
            } catch (Exception e) { toast(authorizationError(e)); }
            return;
        }
        accessToken = result.getAccessToken();
        try {
            com.google.android.gms.auth.api.signin.GoogleSignInAccount googleAccount = result.toGoogleSignInAccount();
            connectedAccount = googleAccount == null ? null : googleAccount.getAccount();
        } catch (Exception ignored) { connectedAccount = null; }
        if (accessToken == null || accessToken.isEmpty()) {
            toast("Google belum memberikan token akses.");
            return;
        }
        toast("Akun berhasil dihubungkan.");
        loadMyChannel();
        loadPopular();
    }

    private void loadMyChannel() {
        if (accessToken == null) return;
        final String token = accessToken;
        io.execute(() -> {
            try {
                String url = "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true";
                if (!API_KEY.trim().isEmpty()) url += "&key=" + URLEncoder.encode(API_KEY, "UTF-8");
                JSONObject response = requestJson(url, token);
                JSONArray items = response.optJSONArray("items");
                String name = "Akun YouTube terhubung";
                if (items != null && items.length() > 0) {
                    JSONObject snippet = items.getJSONObject(0).optJSONObject("snippet");
                    if (snippet != null) name = snippet.optString("title", name);
                }
                final String finalName = name;
                main.post(() -> { channelTitle = finalName; renderTab("profile"); });
            } catch (Exception e) {
                main.post(() -> {
                    channelTitle = "Akun YouTube terhubung";
                    renderTab("profile");
                    toast("Akses diberikan, tetapi info channel belum dapat dimuat: " + safeMessage(e));
                });
            }
        });
    }

    private void disconnectYoutube() {
        if (connectedAccount != null) {
            RevokeAccessRequest request = RevokeAccessRequest.builder()
                    .setScopes(Collections.singletonList(new Scope(SCOPE_YOUTUBE)))
                    .setAccount(connectedAccount).build();
            Identity.getAuthorizationClient(this).revokeAccess(request)
                    .addOnSuccessListener(this, unused -> {
                        accessToken = null; connectedAccount = null; channelTitle = "";
                        toast("Akses YouTube sudah diputus.");
                        renderTab("profile");
                    })
                    .addOnFailureListener(this, error -> toast("Tidak dapat memutus akses: " + safeMessage(error)));
        } else if (accessToken != null) {
            String token = accessToken;
            Identity.getAuthorizationClient(this).clearToken(ClearTokenRequest.builder().setToken(token).build())
                    .addOnCompleteListener(task -> {
                        accessToken = null; channelTitle = "";
                        toast("Token lokal dibersihkan. Untuk pencabutan penuh, kelola akses ARYANZZ Tube di Akun Google.");
                        renderTab("profile");
                    });
        } else {
            renderTab("profile");
        }
    }

    private void chooseAvatar() {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("image/*");
        startActivityForResult(intent, REQUEST_AVATAR);
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_UPDATE_INSTALL_PERMISSION) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getPackageManager().canRequestPackageInstalls()) {
                if (pendingUpdate != null) downloadUpdate(pendingUpdate);
            } else {
                toast("Izin pemasangan belum diberikan. Pembaruan belum dipasang.");
            }
            return;
        }
        if (requestCode == REQUEST_AVATAR && resultCode == RESULT_OK && data != null && data.getData() != null) {
            Uri uri = data.getData();
            try {
                getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } catch (Exception ignored) {}
            prefs.edit().putString("avatar_uri", uri.toString()).apply();
            renderTab(currentTab);
        }
    }

    private void loadAvatar(ImageView image) {
        String raw = prefs.getString("avatar_uri", "");
        if (!raw.isEmpty()) {
            try {
                Uri uri = Uri.parse(raw);
                try (InputStream stream = getContentResolver().openInputStream(uri)) {
                    Bitmap bitmap = BitmapFactory.decodeStream(stream);
                    if (bitmap != null) image.setImageBitmap(bitmap);
                }
            } catch (Exception ignored) {}
        } else {
            image.setImageDrawable(shape(accent(), 0, 50));
        }
    }

    private GradientDrawable avatarFrameBackground() {
        String frame = prefs.getString("avatar_frame", "glow");
        GradientDrawable drawable;
        if ("gradient".equals(frame)) {
            drawable = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                    new int[]{accent(), Color.rgb(52, 218, 224), Color.rgb(112, 119, 255)});
        } else {
            drawable = new GradientDrawable();
            drawable.setColor("none".equals(frame) ? surface() : ("solid".equals(frame) ? Color.WHITE : accent()));
        }
        drawable.setShape(GradientDrawable.OVAL);
        return drawable;
    }

    private void hideKeyboard() {
        hideKeyboard(null);
    }

    private void hideKeyboard(View preferredInput) {
        try {
            InputMethodManager manager = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
            View focused = preferredInput != null ? preferredInput : getCurrentFocus();
            if (focused == null) focused = searchInput;
            if (manager != null && focused != null) {
                manager.hideSoftInputFromWindow(focused.getWindowToken(), 0);
                focused.clearFocus();
            }
        } catch (Exception ignored) {}
    }

    private String authorizationError(Throwable error) {
        String message = safeMessage(error).toLowerCase(java.util.Locale.ROOT);
        if (message.contains("access_denied") || message.contains("403")) {
            return "Google menolak akses aplikasi (403 access_denied). Jika aplikasi masih dalam mode Testing, pemilik proyek harus menambahkan akun Google ini di Google Auth Platform → Audience → Test users. Untuk akses publik, selesaikan verifikasi OAuth.";
        }
        if (error instanceof ApiException) {
            int code = ((ApiException) error).getStatusCode();
            if (code == 10) {
                return "Login Google belum dikonfigurasi untuk sertifikat aplikasi ini (kode 10). Periksa package app.aryanzz.tube dan SHA-1 rilis di Google Cloud Console.";
            }
            if (code == 7) return "Koneksi internet gagal saat menghubungkan Google. Periksa jaringan lalu coba lagi.";
            if (code == 8) return "Google Play Services belum siap. Perbarui Google Play Services lalu coba lagi.";
            return "Login Google gagal (kode " + code + "): " + safeMessage(error);
        }
        return "Login Google gagal: " + safeMessage(error);
    }

    private String safeMessage(Throwable error) {
        String value = error == null ? "" : error.getMessage();
        if (value == null || value.trim().isEmpty()) return "Terjadi kendala jaringan atau layanan.";
        return value.length() > 160 ? value.substring(0, 160) : value;
    }

    private void toast(String text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }

    @Override public void onBackPressed() {
        if (homeFallbackFullscreenView != null) {
            hideHomeFallbackFullscreen();
            return;
        }
        if ("shorts".equals(currentTab) || "donghua".equals(currentTab)) {
            String destination = secondaryReturnTab;
            secondaryReturnTab = "home";
            if ("settings".equals(destination)) renderTab("settings");
            else if ("hub".equals(destination)) renderTab("hub");
            else openHome();
        } else if ("home".equals(currentTab)) {
            if (!activeSearchQuery.isEmpty()) {
                openHome();
            } else if (searchRow != null && searchRow.getVisibility() == View.VISIBLE) {
                searchRow.setVisibility(View.GONE);
                if (headerDivider != null) headerDivider.setVisibility(View.GONE);
                if (searchInput != null) {
                    InputMethodManager manager = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
                    if (manager != null) manager.hideSoftInputFromWindow(searchInput.getWindowToken(), 0);
                    searchInput.clearFocus();
                }
            } else {
                super.onBackPressed();
            }
        } else {
            secondaryReturnTab = "home";
            openHome();
        }
    }

    @Override protected void onDestroy() {
        clearHomeFallbackWebView();
        super.onDestroy();
        if (studioMotionAnimator != null) studioMotionAnimator.cancel();
        io.shutdownNow();
        thumbnailIo.shutdownNow();
    }
}
