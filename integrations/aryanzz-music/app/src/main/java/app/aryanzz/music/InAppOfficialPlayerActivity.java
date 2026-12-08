package app.aryanzz.music;

import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.ComponentActivity;

import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;

/**
 * Opens official music-provider pages inside ARYANZZ.
 *
 * This WebView does not extract, proxy, cache, or download provider audio.
 * Playback, account access, DRM, subscription, and regional restrictions
 * remain controlled by the provider.
 */
public final class InAppOfficialPlayerActivity extends ComponentActivity {
    public static final String EXTRA_URL = "app.aryanzz.music.extra.URL";
    public static final String EXTRA_TITLE = "app.aryanzz.music.extra.TITLE";
    public static final String EXTRA_SUBTITLE = "app.aryanzz.music.extra.SUBTITLE";
    public static final String EXTRA_ALBUM = "app.aryanzz.music.extra.ALBUM";
    public static final String EXTRA_DURATION_MS = "app.aryanzz.music.extra.DURATION_MS";
    public static final String EXTRA_SHOW_LYRICS = "app.aryanzz.music.extra.SHOW_LYRICS";

    private static final int BG = Color.rgb(20, 19, 18);
    private static final int PANEL = Color.rgb(35, 31, 29);
    private static final int PANEL_ALT = Color.rgb(47, 39, 35);
    private static final int TEXT = Color.rgb(245, 240, 231);
    private static final int MUTED = Color.rgb(166, 157, 147);
    private static final int ACCENT = Color.rgb(222, 124, 83);
    private static final Pattern VIDEO_ID = Pattern.compile("^[A-Za-z0-9_-]{11}$");

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService lyricsIo = Executors.newSingleThreadExecutor();
    private WebView webView;
    private ProgressBar progress;
    private TextView status;
    private TextView lyricsStatus;
    private LinearLayout lyricsColumn;
    private boolean destroyed;

    public static String resolveTrackUrl(String source, String sourceUrl, String trackId) {
        String kind = source == null ? "" : source.trim().toLowerCase(Locale.ROOT);
        String cleanUrl = sourceUrl == null ? "" : sourceUrl.trim();
        if (!isAllowedUrl(cleanUrl)) return "";

        Uri uri;
        try {
            uri = Uri.parse(cleanUrl);
        } catch (Exception ignored) {
            return "";
        }
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);

        if ("youtube_music".equals(kind) || "official_url".equals(kind)
                && isDomain(host, "youtube.com", "youtu.be")) {
            String id = "";
            try {
                id = uri.getQueryParameter("v");
            } catch (Exception ignored) {}
            if (id == null || !VIDEO_ID.matcher(id).matches()) {
                List<String> parts = uri.getPathSegments();
                if ("youtu.be".equals(host) && !parts.isEmpty()) id = parts.get(0);
                for (String marker : new String[]{"embed", "shorts", "live"}) {
                    int index = parts.indexOf(marker);
                    if (index >= 0 && index + 1 < parts.size()) {
                        id = parts.get(index + 1);
                        break;
                    }
                }
            }
            if (id == null || !VIDEO_ID.matcher(id).matches()) {
                id = trackId == null ? "" : trackId.trim();
            }
            if (!VIDEO_ID.matcher(id).matches()) {
                return "official_url".equals(kind) ? cleanUrl : "";
            }
            return "https://www.youtube-nocookie.com/embed/" + id
                    + "?autoplay=1&playsinline=1&controls=1&rel=0";
        }

        if (("apple_catalog".equals(kind) || "official_url".equals(kind))
                && isDomain(host, "music.apple.com")) {
            List<String> appleParts = uri.getPathSegments();
            boolean isTrackOrCollection = appleParts.contains("album")
                    || appleParts.contains("song") || appleParts.contains("playlist")
                    || appleParts.contains("station");
            if ("apple_catalog".equals(kind) || isTrackOrCollection) {
                return uri.buildUpon().authority("embed.music.apple.com").build().toString();
            }
            return cleanUrl;
        }

        if ("official_url".equals(kind)) {
            List<String> parts = uri.getPathSegments();
            if (isDomain(host, "open.spotify.com") || isDomain(host, "spotify.com")) {
                if (parts.size() >= 2) {
                    int index = parts.size() > 2 && parts.get(0).matches("intl-[a-z]{2}") ? 1 : 0;
                    if (index + 1 < parts.size()) {
                        String type = parts.get(index);
                        String id = parts.get(index + 1);
                        if (("track".equals(type) || "album".equals(type)
                                || "playlist".equals(type) || "episode".equals(type))
                                && id.matches("[A-Za-z0-9]+")) {
                            return "https://open.spotify.com/embed/" + type + "/" + id
                                    + "?utm_source=generator&theme=0&autoplay=1";
                        }
                    }
                }
                return cleanUrl;
            }

            if (isDomain(host, "soundcloud.com")) {
                if (host.startsWith("w.") || parts.size() < 2
                        || "search".equals(parts.get(0)) || "discover".equals(parts.get(0))) {
                    return cleanUrl;
                }
                return "https://w.soundcloud.com/player/?url=" + Uri.encode(cleanUrl)
                        + "&auto_play=true&hide_related=true&show_comments=false&visual=true";
            }

            if (isDomain(host, "deezer.com")) {
                for (String type : new String[]{"track", "album", "playlist", "episode"}) {
                    int index = parts.indexOf(type);
                    if (index >= 0 && index + 1 < parts.size()
                            && parts.get(index + 1).matches("[0-9]+")) {
                        return "https://widget.deezer.com/widget/dark/" + type + "/"
                                + parts.get(index + 1) + "?autoplay=true";
                    }
                }
                return cleanUrl;
            }

            if (isDomain(host, "tidal.com")) {
                for (String type : new String[]{"track", "tracks", "album", "albums", "playlist", "playlists"}) {
                    int index = parts.indexOf(type);
                    if (index >= 0 && index + 1 < parts.size()
                            && parts.get(index + 1).matches("[0-9]+")) {
                        String plural = type.endsWith("s") ? type : type + "s";
                        return "https://embed.tidal.com/" + plural + "/"
                                + parts.get(index + 1) + "?autoplay=true";
                    }
                }
                return cleanUrl;
            }

            if (isDomain(host, "mixcloud.com")) {
                if (host.startsWith("www.") && parts.size() >= 2
                        && !"widget".equals(parts.get(0))) {
                    StringBuilder feedBuilder = new StringBuilder("/");
                    for (int i = 0; i < parts.size(); i++) {
                        if (i > 0) feedBuilder.append('/');
                        feedBuilder.append(parts.get(i));
                    }
                    feedBuilder.append('/');
                    return "https://www.mixcloud.com/widget/iframe/?hide_cover=1&mini=1&feed="
                            + Uri.encode(feedBuilder.toString()) + "&autoplay=1";
                }
                return cleanUrl;
            }

            if (isDomain(host, "audiomack.com")) {
                if (parts.size() >= 3 && !"embed".equals(parts.get(0))
                        && "song".equals(parts.get(1))) {
                    return "https://audiomack.com/embed/song/" + parts.get(0) + "/"
                            + parts.get(2) + "?autoplay=1";
                }
                return cleanUrl;
            }

            // Other supported providers stay in their own HTTPS player page
            // inside ARYANZZ; the app never opens an external browser.
            if (isDomain(host, "amazon.com", "joox.com", "bandcamp.com",
                    "audius.co", "tiktok.com", "shazam.com")) return cleanUrl;
        }

        if ("apple_catalog".equals(kind) || "youtube_music".equals(kind)) return "";
        if ("official_url".equals(kind) && !isOfficialMusicHost(host)) return "";
        return isAllowedUrl(cleanUrl) ? cleanUrl : "";
    }

    private static boolean isOfficialMusicHost(String host) {
        return isDomain(host, "youtube.com", "youtu.be", "apple.com", "spotify.com",
                "spotify.link", "soundcloud.com", "deezer.com", "tidal.com",
                "amazon.com", "joox.com", "bandcamp.com", "audiomack.com",
                "mixcloud.com", "audius.co", "tiktok.com", "shazam.com");
    }

    private static boolean isDomain(String host, String... roots) {
        if (host == null || host.isEmpty()) return false;
        for (String root : roots) {
            if (host.equals(root) || host.endsWith("." + root)) return true;
        }
        return false;
    }

    public static boolean supportsTrack(String source, String sourceUrl, String trackId) {
        return !resolveTrackUrl(source, sourceUrl, trackId).isEmpty();
    }

    public static boolean isAllowedUrl(String address) {
        if (address == null || address.trim().isEmpty()) return false;
        try {
            Uri uri = Uri.parse(address.trim());
            return "https".equalsIgnoreCase(uri.getScheme()) && allowedHost(uri.getHost());
        } catch (Exception ignored) {
            return false;
        }
    }

    private static boolean allowedHost(String value) {
        if (value == null) return false;
        String host = value.toLowerCase(Locale.ROOT);
        String[] roots = {
                "youtube.com", "youtu.be", "youtube-nocookie.com", "apple.com", "itunes.apple.com",
                "spotify.com", "spotify.link", "soundcloud.com", "deezer.com", "tidal.com", "amazon.com",
                "joox.com", "bandcamp.com", "audiomack.com", "mixcloud.com", "audius.co",
                "archive.org", "wikimedia.org", "openverse.org", "tiktok.com", "genius.com",
                "last.fm", "shazam.com", "pixabay.com", "freemusicarchive.org",
                "jamendo.com", "freesound.org", "creativecommons.org"
        };
        for (String root : roots) {
            if (host.equals(root) || host.endsWith("." + root)) return true;
        }
        return false;
    }

    private static boolean isYouTubeWatch(Uri uri) {
        if (uri == null || uri.getHost() == null) return false;
        String host = uri.getHost().toLowerCase(Locale.ROOT);
        return (host.equals("youtube.com") || host.endsWith(".youtube.com"))
                && "/watch".equals(uri.getPath())
                && uri.getQueryParameter("v") != null;
    }

    private static String embedFromWatch(Uri uri) {
        if (uri == null) return "";
        String id = uri.getQueryParameter("v");
        if (id == null || !VIDEO_ID.matcher(id).matches()) return "";
        return "https://www.youtube-nocookie.com/embed/" + id
                + "?autoplay=1&playsinline=1&controls=1&rel=0";
    }

    private static String embeddedPlayerForNavigation(Uri uri) {
        if (uri == null) return "";
        if (isYouTubeWatch(uri)) return embedFromWatch(uri);
        String original = uri.toString();
        String resolved = resolveTrackUrl("official_url", original, "");
        return !resolved.isEmpty() && !resolved.equals(original) ? resolved : "";
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        String address = getIntent().getStringExtra(EXTRA_URL);
        String title = getIntent().getStringExtra(EXTRA_TITLE);
        String subtitle = getIntent().getStringExtra(EXTRA_SUBTITLE);
        if (!isAllowedUrl(address)) {
            Toast.makeText(this, "Alamat layanan tidak valid atau tidak didukung.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BG);
        root.setPadding(dp(12), dp(10), dp(12), dp(10));
        setContentView(root);

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(12), dp(9), dp(9), dp(9));
        header.setBackground(outlined(PANEL, 17));

        LinearLayout labels = new LinearLayout(this);
        labels.setOrientation(LinearLayout.VERTICAL);
        TextView heading = text(title == null || title.trim().isEmpty()
                ? "Pemutar resmi" : title, 16, TEXT, true);
        heading.setMaxLines(1);
        TextView subheading = text(subtitle == null ? "" : subtitle, 11, MUTED, false);
        subheading.setMaxLines(1);
        labels.addView(heading);
        if (subtitle != null && !subtitle.trim().isEmpty()) labels.addView(subheading);
        header.addView(labels, new LinearLayout.LayoutParams(0, -2, 1));

        TextView close = text("✕", 20, TEXT, true);
        close.setGravity(Gravity.CENTER);
        close.setContentDescription("Tutup pemutar resmi");
        header.addView(close, new LinearLayout.LayoutParams(dp(40), dp(40)));
        close.setOnClickListener(v -> finish());
        root.addView(header);

        status = text("Pemutaran resmi di dalam ARYANZZ. Akses penuh mengikuti akun dan ketentuan penyedia.",
                10, MUTED, false);
        status.setPadding(dp(4), dp(7), dp(4), dp(7));
        root.addView(status);

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setProgressTintList(android.content.res.ColorStateList.valueOf(ACCENT));
        progress.setIndeterminate(true);
        root.addView(progress, new LinearLayout.LayoutParams(-1, dp(3)));

        webView = new WebView(this);
        webView.setBackgroundColor(BG);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        // A track tap is the user's playback action. Permit the official embed
        // to start inside this Activity instead of requiring a second tap.
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) settings.setSafeBrowsingEnabled(true);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view, int newProgress) {
                if (progress == null || destroyed) return;
                progress.setIndeterminate(false);
                progress.setProgress(newProgress);
                progress.setVisibility(newProgress >= 100 ? View.GONE : View.VISIBLE);
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (request.isForMainFrame()) {
                    String embed = embeddedPlayerForNavigation(uri);
                    if (!embed.isEmpty()) {
                        view.loadUrl(embed);
                        return true;
                    }
                }
                return !isAllowedUrl(uri == null ? "" : uri.toString());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                Uri uri = Uri.parse(url);
                String embed = embeddedPlayerForNavigation(uri);
                if (!embed.isEmpty()) {
                    view.loadUrl(embed);
                    return true;
                }
                return !isAllowedUrl(url);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (destroyed || status == null) return;
                status.setText("Pemutar resmi · ARYANZZ tidak mengekstrak atau mengunduh audio.");
                if (progress != null) progress.setVisibility(View.GONE);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (destroyed || status == null || request == null || !request.isForMainFrame()) return;
                status.setText("Layanan tidak dapat dimuat. Periksa koneksi atau ketersediaan lagu.");
                status.setVisibility(View.VISIBLE);
            }
        });
        webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) ->
                Toast.makeText(this, "Unduhan dari pemutar resmi dinonaktifkan.", Toast.LENGTH_SHORT).show());
        root.addView(webView, new LinearLayout.LayoutParams(-1, 0, 1f));
        webView.loadUrl(address);

        buildLyricsPanel(root);
        loadLyrics();
    }

    private void buildLyricsPanel(LinearLayout root) {
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setPadding(dp(12), dp(9), dp(12), dp(8));
        panel.setBackground(outlined(PANEL, 17));
        LinearLayout.LayoutParams panelParams = new LinearLayout.LayoutParams(-1, dp(205));
        panelParams.setMargins(0, dp(9), 0, 0);
        root.addView(panel, panelParams);

        TextView title = text("LIRIK", 11, ACCENT, true);
        title.setLetterSpacing(0.12f);
        panel.addView(title);

        lyricsStatus = text("Mencari lirik yang cocok…", 10, MUTED, false);
        lyricsStatus.setPadding(0, dp(3), 0, dp(5));
        panel.addView(lyricsStatus);

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        lyricsColumn = new LinearLayout(this);
        lyricsColumn.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(lyricsColumn);
        panel.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1f));
    }

    private void loadLyrics() {
        if (!getIntent().getBooleanExtra(EXTRA_SHOW_LYRICS, false)) {
            lyricsStatus.setText("Pilih lagu untuk menampilkan lirik yang cocok.");
            return;
        }
        String title = getIntent().getStringExtra(EXTRA_TITLE);
        String artist = getIntent().getStringExtra(EXTRA_SUBTITLE);
        String album = getIntent().getStringExtra(EXTRA_ALBUM);
        long duration = getIntent().getLongExtra(EXTRA_DURATION_MS, 0L);
        if (title == null || title.trim().isEmpty()) {
            lyricsStatus.setText("Metadata lagu tidak tersedia untuk pencarian lirik.");
            return;
        }
        MusicTrack track = new MusicTrack("official-" + title, title,
                artist == null || artist.trim().isEmpty() ? "Unknown artist" : artist,
                album == null ? "" : album, "", "", "official", "", duration, false);
        try {
            lyricsIo.execute(() -> {
                LyricsSource.LyricsResult result = null;
                try {
                    result = LyricsSource.find(track);
                } catch (Exception ignored) {}
                LyricsSource.LyricsResult finalResult = result;
                main.post(() -> renderLyrics(finalResult));
            });
        } catch (java.util.concurrent.RejectedExecutionException ignored) {
            lyricsStatus.setText("Lirik tidak dapat dimuat saat ini.");
        }
    }

    private void renderLyrics(LyricsSource.LyricsResult result) {
        if (destroyed || lyricsStatus == null || lyricsColumn == null) return;
        lyricsColumn.removeAllViews();
        if (result == null || !result.hasLyrics()) {
            lyricsStatus.setText("Lirik belum tersedia untuk rekaman ini.");
            return;
        }

        List<LyricsSource.TimedLine> timed = LyricsSource.parseSyncedLyrics(result.syncedLyrics);
        if (!timed.isEmpty()) {
            lyricsStatus.setText("Lirik tersinkronisasi tersedia · waktu mengikuti pemutar resmi tidak dapat dibaca ARYANZZ.");
            for (LyricsSource.TimedLine line : timed) {
                TextView row = text(line.text, 13, TEXT, false);
                row.setPadding(dp(3), dp(5), dp(3), dp(5));
                lyricsColumn.addView(row);
            }
            return;
        }

        lyricsStatus.setText("Lirik teks · sinkronisasi waktu tidak tersedia.");
        String plain = result.plainLyrics.isEmpty() ? result.syncedLyrics : result.plainLyrics;
        TextView body = text(plain, 13, TEXT, false);
        body.setPadding(dp(3), dp(4), dp(3), dp(8));
        lyricsColumn.addView(body);
    }

    private TextView text(String value, int size, int color, boolean bold) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(size);
        view.setTextColor(color);
        view.setTypeface(android.graphics.Typeface.create("sans-serif",
                bold ? android.graphics.Typeface.BOLD : android.graphics.Typeface.NORMAL));
        view.setGravity(Gravity.CENTER_VERTICAL);
        return view;
    }

    private GradientDrawable outlined(int color, int radiusDp) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(color);
        drawable.setCornerRadius(dp(radiusDp));
        drawable.setStroke(dp(1), Color.rgb(75, 61, 54));
        return drawable;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onDestroy() {
        destroyed = true;
        main.removeCallbacksAndMessages(null);
        lyricsIo.shutdownNow();
        if (webView != null) {
            webView.stopLoading();
            webView.setWebChromeClient(null);
            webView.setWebViewClient(null);
            webView.removeAllViews();
            webView.destroy();
            webView = null;
        }
        progress = null;
        status = null;
        lyricsStatus = null;
        lyricsColumn = null;
        super.onDestroy();
    }
}
