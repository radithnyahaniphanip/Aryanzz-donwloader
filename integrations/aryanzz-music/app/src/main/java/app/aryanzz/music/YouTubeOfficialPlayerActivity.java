package app.aryanzz.music;

import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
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
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.ComponentActivity;

import java.util.regex.Pattern;

/**
 * Plays an embeddable YouTube video with the visible official player inside ARYANZZ.
 * No provider media is extracted, proxied, or converted into an audio-only stream.
 */
public final class YouTubeOfficialPlayerActivity extends ComponentActivity {
    public static final String EXTRA_VIDEO_ID = "app.aryanzz.music.extra.YOUTUBE_VIDEO_ID";
    public static final String EXTRA_TITLE = "app.aryanzz.music.extra.YOUTUBE_TITLE";
    public static final String EXTRA_ARTIST = "app.aryanzz.music.extra.YOUTUBE_ARTIST";

    private static final String BASE_ORIGIN =
            "https://aryanzz-donwloader.aryanz.workers.dev/";
    private static final int BG = Color.rgb(3, 7, 5);
    private static final int TEXT = Color.rgb(240, 255, 246);
    private static final int MUTED = Color.rgb(151, 178, 159);
    private static final int ACCENT = Color.rgb(45, 255, 143);
    private static final Pattern VIDEO_ID = Pattern.compile("^[A-Za-z0-9_-]{11}$");

    private WebView webView;
    private ProgressBar progress;
    private TextView status;
    private boolean destroyed;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        String videoId = getIntent().getStringExtra(EXTRA_VIDEO_ID);
        String title = getIntent().getStringExtra(EXTRA_TITLE);
        String artist = getIntent().getStringExtra(EXTRA_ARTIST);
        if (videoId == null || !VIDEO_ID.matcher(videoId).matches()) {
            Toast.makeText(this, "ID video YouTube tidak valid.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BG);
        root.setPadding(dp(14), dp(12), dp(14), dp(14));
        setContentView(root);

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(13), dp(10), dp(10), dp(10));
        GradientDrawable headerBackground = new GradientDrawable(
                GradientDrawable.Orientation.TL_BR,
                new int[]{Color.argb(238, 16, 39, 24), Color.argb(218, 6, 12, 8)});
        headerBackground.setCornerRadius(dp(18));
        headerBackground.setStroke(dp(1), Color.argb(90, 50, 255, 145));
        header.setBackground(headerBackground);

        LinearLayout labels = new LinearLayout(this);
        labels.setOrientation(LinearLayout.VERTICAL);
        TextView heading = new TextView(this);
        heading.setText(title == null || title.trim().isEmpty() ? "YouTube" : title.trim());
        heading.setTextColor(TEXT);
        heading.setTextSize(16);
        heading.setMaxLines(2);
        TextView subheading = new TextView(this);
        subheading.setText(artist == null || artist.trim().isEmpty()
                ? "Pemutar resmi YouTube" : artist.trim() + " · YouTube");
        subheading.setTextColor(MUTED);
        subheading.setTextSize(11);
        subheading.setMaxLines(1);
        labels.addView(heading);
        labels.addView(subheading);
        header.addView(labels, new LinearLayout.LayoutParams(0, -2, 1));

        TextView close = new TextView(this);
        close.setText("✕");
        close.setTextColor(TEXT);
        close.setTextSize(21);
        close.setGravity(Gravity.CENTER);
        close.setContentDescription("Tutup pemutar YouTube");
        header.addView(close, new LinearLayout.LayoutParams(dp(42), dp(42)));
        close.setOnClickListener(v -> finish());
        root.addView(header);

        TextView notice = new TextView(this);
        notice.setText("Diputar langsung di ARYANZZ melalui pemutar resmi YouTube. "
                + "Kontrol dan video tetap terlihat. Pemutaran dari layar ini dijeda saat aplikasi ditinggalkan; iklan dan wilayah mengikuti YouTube.");
        notice.setTextColor(MUTED);
        notice.setTextSize(11);
        notice.setPadding(dp(3), dp(12), dp(3), dp(12));
        root.addView(notice);

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setProgressTintList(android.content.res.ColorStateList.valueOf(ACCENT));
        progress.setIndeterminate(true);
        root.addView(progress, new LinearLayout.LayoutParams(-1, dp(3)));

        FrameLayout playerFrame = new FrameLayout(this);
        playerFrame.setBackgroundColor(Color.BLACK);
        LinearLayout.LayoutParams frameParams = new LinearLayout.LayoutParams(-1, dp(228));
        frameParams.setMargins(0, dp(8), 0, dp(10));
        root.addView(playerFrame, frameParams);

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
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false);

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                if (progress == null) return;
                progress.setIndeterminate(false);
                progress.setProgress(newProgress);
                progress.setVisibility(newProgress >= 100 ? View.GONE : View.VISIBLE);
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // The app shell is never allowed to navigate to a provider website or browser.
                // The official YouTube player itself runs in its embedded child frame.
                return request != null && request.isForMainFrame();
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (destroyed || status == null) return;
                status.setText("Pemutar resmi YouTube dimuat di dalam ARYANZZ.");
                if (progress != null) progress.setVisibility(View.GONE);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request,
                                        WebResourceError error) {
                if (destroyed || status == null || request == null
                        || !request.isForMainFrame()) return;
                status.setText("Pemutar tidak dapat dimuat. Video mungkin dibatasi, "
                        + "tidak tersedia, atau tidak mengizinkan pemutaran tertanam.");
                status.setVisibility(View.VISIBLE);
            }
        });
        webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) ->
                Toast.makeText(this, "Unduhan dari pemutar YouTube tidak tersedia di ARYANZZ.",
                        Toast.LENGTH_SHORT).show());
        playerFrame.addView(webView, new FrameLayout.LayoutParams(-1, -1));

        status = new TextView(this);
        status.setText("Menghubungkan ke pemutar resmi YouTube…");
        status.setTextColor(MUTED);
        status.setTextSize(11);
        status.setPadding(dp(3), dp(8), dp(3), dp(8));
        root.addView(status);

        webView.loadDataWithBaseURL(BASE_ORIGIN, buildEmbedPage(videoId),
                "text/html", "UTF-8", null);
    }

    private String buildEmbedPage(String videoId) {
        return "<!doctype html><html lang='id'><head>"
                + "<meta name='viewport' content='width=device-width, initial-scale=1, maximum-scale=1'>"
                + "<style>html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;"
                + "background:#000}iframe{display:block;width:100%;height:100%;border:0}</style>"
                + "</head><body><iframe title='YouTube official player' "
                + "src='https://www.youtube-nocookie.com/embed/" + videoId
                + "?autoplay=1&amp;controls=1&amp;playsinline=1&amp;rel=0"
                + "&amp;enablejsapi=1&amp;origin=https%3A%2F%2Faryanzz-donwloader.aryanz.workers.dev' "
                + "allow='accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; web-share' "
                + "referrerpolicy='strict-origin-when-cross-origin' allowfullscreen></iframe>"
                + "</body></html>";
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.evaluateJavascript(
                    "try{document.querySelector('iframe')?.contentWindow.postMessage("
                            + "JSON.stringify({event:'command',func:'pauseVideo',args:[]}), '*')}catch(e){}",
                    null);
            webView.onPause();
        }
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
