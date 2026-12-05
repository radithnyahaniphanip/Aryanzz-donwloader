package app.aryanzz.music;

import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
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
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.ComponentActivity;

import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Keeps official provider playback and catalogue pages inside ARYANZZ.
 *
 * This activity never extracts or downloads provider media. YouTube catalogue
 * items are played with the visible, official YouTube embedded player inside ARYANZZ.
 * Apple Music pages are loaded from Apple's own domain; playback remains subject to account,
 * subscription, region and playback restrictions.
 */
public final class InAppOfficialPlayerActivity extends ComponentActivity {
    public static final String EXTRA_URL = "app.aryanzz.music.extra.URL";
    public static final String EXTRA_TITLE = "app.aryanzz.music.extra.TITLE";
    public static final String EXTRA_SUBTITLE = "app.aryanzz.music.extra.SUBTITLE";

    private static final int BG = Color.rgb(7, 10, 18);
    private static final int PANEL = Color.rgb(18, 26, 42);
    private static final int TEXT = Color.rgb(241, 246, 255);
    private static final int MUTED = Color.rgb(155, 171, 194);
    private static final int ACCENT = Color.rgb(96, 222, 216);
    private static final Pattern VIDEO_ID = Pattern.compile("^[A-Za-z0-9_-]{11}$");

    private WebView webView;
    private ProgressBar progress;
    private TextView status;
    private boolean destroyed;

    public static boolean supportsTrack(String source, String sourceUrl, String trackId) {
        return !resolveTrackUrl(source, sourceUrl, trackId).isEmpty();
    }

    public static String resolveTrackUrl(String source, String sourceUrl, String trackId) {
        String kind = source == null ? "" : source.trim().toLowerCase(Locale.ROOT);
        String cleanUrl = sourceUrl == null ? "" : sourceUrl.trim();

        if ("youtube_music".equals(kind)) {
            String id = "";
            try {
                Uri original = Uri.parse(cleanUrl);
                id = original.getQueryParameter("v");
            } catch (Exception ignored) {}
            if (id == null || !VIDEO_ID.matcher(id).matches()) id = trackId == null ? "" : trackId.trim();
            if (!VIDEO_ID.matcher(id).matches()) return "";
            return youtubeEmbedUrl(id);
        }

        if (isAllowedUrl(cleanUrl)) return cleanUrl;
        return "";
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

    private static String youtubeEmbedUrl(String id) {
        if (id == null || !VIDEO_ID.matcher(id).matches()) return "";
        return "https://www.youtube-nocookie.com/embed/" + id
                + "?playsinline=1&controls=1&rel=0";
    }

    private static boolean allowedHost(String value) {
        if (value == null) return false;
        String host = value.toLowerCase(Locale.ROOT);
        String[] roots = {
                "youtube.com", "youtube-nocookie.com", "apple.com", "itunes.apple.com",
                "spotify.com", "soundcloud.com", "deezer.com", "tidal.com", "amazon.com",
                "joox.com", "bandcamp.com", "audiomack.com", "mixcloud.com", "audius.co",
                "archive.org", "wikimedia.org", "openverse.org", "tiktok.com", "genius.com",
                "last.fm", "shazam.com", "pixabay.com", "freemusicarchive.org",
                "jamendo.com", "freesound.org"
        };
        for (String root : roots) {
            if (host.equals(root) || host.endsWith("." + root)) return true;
        }
        return false;
    }

    private static boolean isYouTubeWatch(Uri uri) {
        if (uri == null || !allowedHost(uri.getHost())) return false;
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
        if (!(host.equals("youtube.com") || host.endsWith(".youtube.com"))) return false;
        return "/watch".equals(uri.getPath()) && uri.getQueryParameter("v") != null;
    }

    private static String embedFromWatch(Uri uri) {
        if (uri == null) return "";
        return youtubeEmbedUrl(uri.getQueryParameter("v"));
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
        setContentView(root);

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(16), dp(12), dp(12), dp(9));
        GradientDrawable headerGlass = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[]{Color.argb(238, 24, 43, 69), Color.argb(218, 10, 19, 34)});
        headerGlass.setCornerRadius(dp(18));
        headerGlass.setStroke(dp(1), Color.argb(55, 190, 220, 255));
        header.setBackground(headerGlass);

        LinearLayout labels = new LinearLayout(this);
        labels.setOrientation(LinearLayout.VERTICAL);
        TextView heading = new TextView(this);
        heading.setText(title == null || title.trim().isEmpty() ? "Pemutar resmi" : title);
        heading.setTextColor(TEXT);
        heading.setTextSize(17);
        heading.setMaxLines(1);
        TextView subheading = new TextView(this);
        String cleanSubtitle = subtitle == null ? "" : subtitle.trim();
        subheading.setText(cleanSubtitle);
        subheading.setTextColor(MUTED);
        subheading.setTextSize(11);
        subheading.setMaxLines(1);
        labels.addView(heading);
        if (!cleanSubtitle.isEmpty()) labels.addView(subheading);
        header.addView(labels, new LinearLayout.LayoutParams(0, -2, 1));

        TextView close = new TextView(this);
        close.setText("✕");
        close.setTextColor(TEXT);
        close.setTextSize(20);
        close.setGravity(Gravity.CENTER);
        close.setContentDescription("Tutup pemutar resmi");
        header.addView(close, new LinearLayout.LayoutParams(dp(42), dp(42)));
        close.setOnClickListener(v -> finish());
        root.addView(header);

        status = new TextView(this);
        status.setTextColor(MUTED);
        status.setTextSize(11);
        status.setPadding(dp(15), dp(8), dp(15), dp(8));
        status.setVisibility(View.GONE);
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
        settings.setMediaPlaybackRequiresUserGesture(true);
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
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false);

        webView.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view, int newProgress) {
                if (progress == null) return;
                progress.setIndeterminate(false);
                progress.setProgress(newProgress);
                progress.setVisibility(newProgress >= 100 ? View.GONE : View.VISIBLE);
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (request.isForMainFrame() && isYouTubeWatch(uri)) {
                    String embed = embedFromWatch(uri);
                    if (!embed.isEmpty()) view.loadUrl(embed);
                    return true;
                }
                return !isAllowedUrl(uri == null ? "" : uri.toString());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                Uri uri = Uri.parse(url);
                if (isYouTubeWatch(uri)) {
                    String embed = embedFromWatch(uri);
                    if (!embed.isEmpty()) view.loadUrl(embed);
                    return true;
                }
                return !isAllowedUrl(url);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (destroyed || status == null) return;
                status.setText("Pemutar resmi · tidak ada audio yang diekstrak atau diunduh oleh ARYANZZ.");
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
        root.addView(webView, new LinearLayout.LayoutParams(-1, 0, 1));
        webView.loadUrl(address);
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
        super.onDestroy();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
