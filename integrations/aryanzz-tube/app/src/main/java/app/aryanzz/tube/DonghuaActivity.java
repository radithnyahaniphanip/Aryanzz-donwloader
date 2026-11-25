package app.aryanzz.tube;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.ConsoleMessage;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

public class DonghuaActivity extends Activity {
    private static final String DEFAULT_URL = "https://anichin.ro/anime?order=update";

    private FrameLayout root;
    private LinearLayout page;
    private LinearLayout toolbar;
    private WebView webView;
    private ProgressBar progress;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private int previousSystemUiVisibility;
    private TextView pageTitle;
    private final Handler main = new Handler(Looper.getMainLooper());
    private int playerProbeCount = 0;
    private boolean playerReady = false;
    private boolean episodePage = false;
    private boolean playerExtracted = false;
    private String initialTarget = "";
    private String requestedTitle = "Anime & Donghua";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.rgb(8, 13, 23));
        getWindow().setNavigationBarColor(Color.BLACK);
        buildPlayerShell();

        requestedTitle = getIntent().getStringExtra("title");
        if (requestedTitle == null || requestedTitle.trim().isEmpty()) requestedTitle = "Anime & Donghua";
        String requested = getIntent().getStringExtra("url");
        String target = isAllowedPage(requested) ? requested : DEFAULT_URL;
        initialTarget = target;
        episodePage = Uri.parse(target).getLastPathSegment() != null
                && Uri.parse(target).getLastPathSegment().matches(".*-episode-\\d+");
        if (episodePage) {
            pageTitle.setText("MENYIAPKAN PEMUTAR");
            webView.setVisibility(View.INVISIBLE);
        }
        webView.loadUrl(target);
    }

    private void buildPlayerShell() {
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(8, 13, 23));

        page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setBackgroundColor(Color.rgb(8, 13, 23));

        toolbar = new LinearLayout(this);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(dp(12), dp(6), dp(12), dp(6));
        toolbar.setBackgroundColor(Color.rgb(12, 20, 34));

        TextView back = toolbarButton("‹", 34);
        back.setOnClickListener(v -> {
            if (webView != null && webView.canGoBack()) webView.goBack();
            else finish();
        });
        toolbar.addView(back, new LinearLayout.LayoutParams(dp(42), dp(44)));

        pageTitle = new TextView(this);
        pageTitle.setText("ANIME & DONGHUA");
        pageTitle.setTextColor(Color.WHITE);
        pageTitle.setTextSize(12);
        pageTitle.setMaxLines(1);
        pageTitle.setTypeface(null, android.graphics.Typeface.BOLD);
        pageTitle.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.addView(pageTitle, new LinearLayout.LayoutParams(0, dp(44), 1));

        TextView refresh = toolbarButton("↻", 25);
        refresh.setOnClickListener(v -> {
            if (webView == null) return;
            if (episodePage) {
                playerExtracted = false;
                playerReady = false;
                playerProbeCount = 0;
                pageTitle.setText("MENYIAPKAN PEMUTAR");
                webView.setVisibility(View.INVISIBLE);
                webView.loadUrl(initialTarget);
            } else {
                webView.reload();
            }
        });
        toolbar.addView(refresh, new LinearLayout.LayoutParams(dp(42), dp(44)));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setProgressTintList(android.content.res.ColorStateList.valueOf(Color.rgb(139, 92, 246)));
        progress.setVisibility(View.GONE);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.BLACK);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setGeolocationEnabled(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) settings.setSafeBrowsingEnabled(true);

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, true);

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                progress.setProgress(newProgress);
                progress.setVisibility(newProgress >= 100 ? View.GONE : View.VISIBLE);
            }

            @Override
            public boolean onConsoleMessage(ConsoleMessage message) {
                Log.w("ARYANZZ_DONGHUA_WEB", message.message() + " @ " + message.sourceId() + ":" + message.lineNumber());
                return true;
            }

            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (fullscreenView != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                fullscreenView = view;
                fullscreenCallback = callback;
                previousSystemUiVisibility = getWindow().getDecorView().getSystemUiVisibility();
                root.removeView(page);
                root.addView(view, new FrameLayout.LayoutParams(-1, -1));
                getWindow().getDecorView().setSystemUiVisibility(
                        View.SYSTEM_UI_FLAG_FULLSCREEN
                                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
            }

            @Override
            public void onHideCustomView() {
                restoreFullscreen(true);
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                if (episodePage && !playerExtracted) {
                    playerProbeCount = 0;
                    playerReady = false;
                    pageTitle.setText("MENYIAPKAN PEMUTAR");
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (episodePage && !playerExtracted) extractPlayer(view);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, android.webkit.WebResourceError error) {
                if (request.isForMainFrame()) {
                    pageTitle.setText("SUMBER VIDEO TIDAK TERSEDIA");
                    webView.setVisibility(View.VISIBLE);
                    Log.e("ARYANZZ_DONGHUA_WEB", "main_frame_error=" + error.getDescription());
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme();
                if ("https".equalsIgnoreCase(scheme)) return false;
                if ("http".equalsIgnoreCase(scheme) && isFirstPartyHost(uri.getHost())) return false;
                return true;
            }
        });

        page.addView(toolbar, new LinearLayout.LayoutParams(-1, dp(56)));
        page.addView(progress, new LinearLayout.LayoutParams(-1, dp(2)));
        page.addView(webView, new LinearLayout.LayoutParams(-1, 0, 1));
        root.addView(page, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
    }

    private void extractPlayer(WebView view) {
        if (!episodePage || playerExtracted || view == null || isFinishing()) return;
        String script = "(function(){"
                + "var root=document.querySelector('#pembed,.player-embed,.video-player,.player');"
                + "if(!root)return '';"
                + "var video=root.querySelector('video');"
                + "if(video){var source=video.currentSrc||video.src||(video.querySelector('source')&&video.querySelector('source').src);"
                + "if(source)return 'VIDEO|'+source;}"
                + "var frame=root.querySelector('iframe');"
                + "if(frame){var src=frame.src||frame.getAttribute('data-src')||frame.getAttribute('data-lazy-src')||'';"
                + "if(src)return 'IFRAME|'+src;}"
                + "return '';})()";
        view.evaluateJavascript(script, value -> {
            if (isFinishing() || playerExtracted) return;
            String result = decodeJavascriptString(value);
            if (result.startsWith("VIDEO|") || result.startsWith("IFRAME|")) {
                String kind = result.substring(0, result.indexOf('|'));
                String source = result.substring(result.indexOf('|') + 1).trim();
                if (isSafePlayerUrl(source)) {
                    playerExtracted = true;
                    playerReady = true;
                    Log.i("ARYANZZ_DONGHUA_WEB", "player_source_extracted=" + kind);
                    if ("VIDEO".equals(kind) && isDirectMediaUrl(source)) {
                        Intent player = new Intent(DonghuaActivity.this, AnimePlayerActivity.class);
                        player.putExtra("stream_url", source);
                        player.putExtra("video_title", requestedTitle);
                        startActivity(player);
                        finish();
                        return;
                    }
                    pageTitle.setText("ARYANZZ PLAYER");
                    view.setVisibility(View.VISIBLE);
                    view.loadDataWithBaseURL(source, playerOnlyHtml(kind, source), "text/html", "UTF-8", null);
                    return;
                }
            }
            playerProbeCount++;
            if (playerProbeCount < 12) {
                main.postDelayed(() -> extractPlayer(view), 1200);
            } else {
                pageTitle.setText("PEMUTAR TIDAK TERSEDIA");
                Log.w("ARYANZZ_DONGHUA_WEB", "no_supported_player_source");
                view.setVisibility(View.VISIBLE);
            }
        });
    }

    private String decodeJavascriptString(String value) {
        try {
            Object parsed = new org.json.JSONTokener(value == null ? "\"\"" : value).nextValue();
            return parsed instanceof String ? (String) parsed : "";
        } catch (Exception ignored) {
            return "";
        }
    }

    private boolean isSafePlayerUrl(String raw) {
        try {
            Uri uri = Uri.parse(raw);
            String host = uri.getHost();
            return "https".equalsIgnoreCase(uri.getScheme())
                    && host != null && !host.isEmpty()
                    && uri.getUserInfo() == null
                    && !host.equalsIgnoreCase("localhost")
                    && !host.endsWith(".local");
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean isDirectMediaUrl(String raw) {
        try {
            Uri uri = Uri.parse(raw);
            String path = uri.getPath();
            String query = uri.getQuery();
            String lowerPath = path == null ? "" : path.toLowerCase(java.util.Locale.ROOT);
            String lowerQuery = query == null ? "" : query.toLowerCase(java.util.Locale.ROOT);
            return lowerPath.endsWith(".m3u8") || lowerPath.endsWith(".mp4")
                    || lowerPath.endsWith(".m4v") || lowerPath.endsWith(".mpd")
                    || lowerPath.endsWith(".webm") || lowerQuery.contains("format=m3u8")
                    || lowerQuery.contains("type=video");
        } catch (Exception ignored) {
            return false;
        }
    }

    private String playerOnlyHtml(String kind, String source) {
        String safe = source.replace("&", "&amp;").replace("\"", "&quot;")
                .replace("<", "&lt;").replace(">", "&gt;");
        String media = "VIDEO".equals(kind)
                ? "<video controls playsinline webkit-playsinline preload='metadata' style='width:100%;height:100%;object-fit:contain;background:#000'><source src=\"" + safe + "\"></video>"
                : "<iframe src=\"" + safe + "\" allow='autoplay; encrypted-media; fullscreen; picture-in-picture' allowfullscreen referrerpolicy='strict-origin-when-cross-origin'></iframe>";
        return "<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1,maximum-scale=1'>"
                + "<meta name='referrer' content='strict-origin-when-cross-origin'>"
                + "<style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#000}video,iframe{display:block;width:100%;height:100%;border:0;background:#000}</style>"
                + "</head><body>" + media + "</body></html>";
    }

    private TextView toolbarButton(String text, int size) {
        TextView button = new TextView(this);
        button.setText(text);
        button.setTextSize(size);
        button.setTextColor(Color.WHITE);
        button.setGravity(Gravity.CENTER);
        button.setClickable(true);
        button.setFocusable(true);
        return button;
    }

    private boolean isAllowedPage(String raw) {
        if (raw == null) return false;
        try {
            Uri uri = Uri.parse(raw);
            return "https".equalsIgnoreCase(uri.getScheme()) && isFirstPartyHost(uri.getHost());
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean isFirstPartyHost(String host) {
        return host != null && (host.equalsIgnoreCase("anichin.ro") || host.equalsIgnoreCase("anichin.moe")
                || host.equalsIgnoreCase("anichin.care") || host.toLowerCase(java.util.Locale.ROOT).endsWith(".anichin.ro")
                || host.toLowerCase(java.util.Locale.ROOT).endsWith(".anichin.moe")
                || host.toLowerCase(java.util.Locale.ROOT).endsWith(".anichin.care"));
    }

    private int dp(float value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    private void exitFullscreen() {
        restoreFullscreen(true);
    }

    private void restoreFullscreen(boolean notifyWebView) {
        if (fullscreenView == null) return;
        root.removeView(fullscreenView);
        fullscreenView = null;
        root.addView(page, new FrameLayout.LayoutParams(-1, -1));
        getWindow().getDecorView().setSystemUiVisibility(previousSystemUiVisibility);
        WebChromeClient.CustomViewCallback callback = fullscreenCallback;
        fullscreenCallback = null;
        if (notifyWebView && callback != null) callback.onCustomViewHidden();
    }

    @Override
    public void onBackPressed() {
        if (fullscreenView != null) {
            exitFullscreen();
        } else if (episodePage) {
            finish();
        } else if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.stopLoading();
            webView.loadUrl("about:blank");
            webView.setWebChromeClient(null);
            webView.setWebViewClient(null);
            webView.removeAllViews();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
