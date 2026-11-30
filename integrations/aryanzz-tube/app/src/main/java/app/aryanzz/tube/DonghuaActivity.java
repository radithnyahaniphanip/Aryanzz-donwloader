package app.aryanzz.tube;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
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
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicBoolean;

public class DonghuaActivity extends Activity {
    private static final String DEFAULT_URL = "https://www.bilibili.com/";
    private static final String SERVER_API_URL = "https://aryanzz-donwloader.aryanz.workers.dev/api/donghua/servers?url=";
    private static final String SERVER_SOURCE_API_URL = "https://aryanzz-donwloader.aryanz.workers.dev/api/donghua/server-source?hash=";

    private FrameLayout root;
    private LinearLayout page;
    private LinearLayout toolbar;
    private WebView webView;
    private WebView playerWebView;
    private FrameLayout webContainer;
    private WebChromeClient sharedChromeClient;
    private ProgressBar progress;
    private LinearLayout serverRow;
    private HorizontalScrollView serverScroll;
    private LinearLayout playerDetails;
    private LinearLayout ratioRow;
    private TextView fullscreenExit;
    private int normalVideoHeight = 0;
    private boolean ratioFullscreen = false;
    private int previousRequestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
    private int previousCustomRequestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
    private int selectedRatioWidth = 16;
    private int selectedRatioHeight = 9;
    private boolean customFullscreenOrientationApplied = false;
    private JSONArray serverOptions = new JSONArray();
    private int selectedServer = -1;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private int previousSystemUiVisibility;
    private int previousRatioSystemUiVisibility;
    private TextView pageTitle;
    private TextView playerTitle;
    private TextView playerSubtitle;
    private TextView playerStatus;
    private String requestedSeries = "";
    private String episodeThumbnail = "";
    private final Handler main = new Handler(Looper.getMainLooper());
    private int playerProbeCount = 0;
    private boolean playerReady = false;
    private boolean episodePage = false;
    private boolean playerExtracted = false;
    private boolean providerInspectionStarted = false;
    private String initialTarget = "";
    private String requestedTitle = "Anime & Donghua";
    private String currentServerUrl = "";
    private final java.util.Set<Integer> failedServerIndices = new java.util.HashSet<>();
    private int playerAttemptToken = 0;
    private boolean serverApiLoading = false;
    private boolean serverApiLoaded = false;
    private final AtomicBoolean nativeMediaLaunchPending = new AtomicBoolean(false);
    private volatile boolean nativeMediaPlayerOpened = false;
    private String watchPartyCode = "";
    private String watchPartyToken = "";
    private boolean roomSyncBusy = false;
    private final Runnable roomSyncTask = new Runnable() {
        @Override public void run() {
            if (!watchPartyCode.isEmpty() && !isFinishing()) syncRoomTick();
            main.postDelayed(this, 5000);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.rgb(8, 13, 23));
        getWindow().setNavigationBarColor(Color.BLACK);

        watchPartyCode = getIntent().getStringExtra("room_code");
        if (watchPartyCode == null) watchPartyCode = "";
        watchPartyCode = watchPartyCode.trim().toUpperCase(java.util.Locale.ROOT);
        SharedPreferences roomPrefs = getSharedPreferences("aryanzz_tube_preferences", MODE_PRIVATE);
        watchPartyToken = roomPrefs.getString("tube_nobar_device_lock", "");
        requestedTitle = getIntent().getStringExtra("title");
        if (requestedTitle == null || requestedTitle.trim().isEmpty()) requestedTitle = "Anime & Donghua";
        requestedSeries = getIntent().getStringExtra("series_title");
        if (requestedSeries == null) requestedSeries = "";
        episodeThumbnail = getIntent().getStringExtra("episode_thumbnail");
        if (episodeThumbnail == null) episodeThumbnail = "";
        String requested = getIntent().getStringExtra("url");
        String target = isAllowedPage(requested) ? requested : DEFAULT_URL;
        initialTarget = target;
        episodePage = getIntent().getBooleanExtra("official_provider_page", false) || !watchPartyCode.isEmpty();
        currentServerUrl = episodePage ? target : "";

        buildPlayerShell();
        if (episodePage) {
            pageTitle.setText("SUMBER RESMI");
            if (playerStatus != null) playerStatus.setText("Memuat pemutar resmi…");
            webView.setVisibility(View.INVISIBLE);
            playerWebView.setVisibility(View.VISIBLE);
            playerWebView.loadUrl(target);
        } else {
            webView.loadUrl(target);
        }
        if (!watchPartyCode.isEmpty()) main.postDelayed(roomSyncTask, 5000);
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
        if (episodePage) {
            TextView nobar = toolbarButton("Nobar", 11);
            nobar.setOnClickListener(v -> {
                Intent room = new Intent(DonghuaActivity.this, WatchPartyActivity.class);
                room.putExtra("episode_url", initialTarget);
                room.putExtra("episode_title", requestedTitle);
                room.putExtra("series_title", requestedSeries);
                String activeRoom = getIntent().getStringExtra("room_code");
                if (activeRoom != null && !activeRoom.trim().isEmpty()) room.putExtra("room_code", activeRoom);
                startActivity(room);
            });
            toolbar.addView(nobar, new LinearLayout.LayoutParams(dp(58), dp(44)));
        }

        TextView refresh = toolbarButton("↻", 25);
        refresh.setOnClickListener(v -> {
            if (webView == null) return;
            if (episodePage) {
                if (playerWebView != null) {
                    playerWebView.stopLoading();
                    playerWebView.loadUrl("about:blank");
                    playerWebView.setVisibility(View.GONE);
                }
                playerAttemptToken++;
                failedServerIndices.clear();
                currentServerUrl = "";
                playerExtracted = false;
                providerInspectionStarted = false;
                playerReady = false;
                playerProbeCount = 0;
                selectedServer = -1;
                nativeMediaLaunchPending.set(false);
                nativeMediaPlayerOpened = false;
                serverOptions = new JSONArray();
                serverApiLoaded = false;
                loadServerOptionsFromApi(initialTarget);
                if (serverRow != null) serverRow.removeAllViews();
                if (serverRow != null && serverRow.getParent() instanceof HorizontalScrollView) ((View) serverRow.getParent()).setVisibility(View.GONE);
                pageTitle.setText("ARYANZZ PLAYER");
                if (playerStatus != null) playerStatus.setText("Menyiapkan pemutar video…");
                if (playerWebView != null) {
                    playerWebView.stopLoading();
                    playerWebView.loadUrl("about:blank");
                    playerWebView.setVisibility(View.GONE);
                }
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

        sharedChromeClient = new WebChromeClient() {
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
                previousCustomRequestedOrientation = getRequestedOrientation();
                customFullscreenOrientationApplied = true;
                setRequestedOrientation(selectedRatioWidth > selectedRatioHeight
                        ? ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
                        : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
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
        };
        webView.setWebChromeClient(sharedChromeClient);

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
                    if (episodePage && playerWebView != null) {
                        webView.setVisibility(View.INVISIBLE);
                        playerWebView.setVisibility(View.VISIBLE);
                        showPlayerUnavailable("Situs sumber tidak dapat dimuat. Periksa koneksi lalu coba muat ulang.");
                    } else {
                        webView.setVisibility(View.VISIBLE);
                    }
                    Log.e("ARYANZZ_DONGHUA_WEB", "main_frame_error=" + error.getDescription());
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                // Embedded player frames may load their own media/CDN resources.
                // Only top-level navigation is restricted to the trusted provider list.
                if (!request.isForMainFrame()) return false;
                String scheme = uri.getScheme();
                if (("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme))
                        && isFirstPartyHost(uri.getHost())) return false;
                if (episodePage && playerStatus != null) {
                    showPlayerUnavailable("Tautan ke situs di luar daftar provider resmi diblokir. Kamu tetap berada di ARYANZZ.");
                }
                return true;
            }
        });

        playerWebView = new WebView(this);
        playerWebView.setBackgroundColor(Color.BLACK);
        playerWebView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings playerSettings = playerWebView.getSettings();
        playerSettings.setJavaScriptEnabled(true);
        playerSettings.setDomStorageEnabled(true);
        // Keep autoplay disabled in ordinary viewing; Nobar may start media
        // automatically so its host can synchronize the room.
        playerSettings.setMediaPlaybackRequiresUserGesture(watchPartyCode.isEmpty());
        playerSettings.setAllowFileAccess(false);
        playerSettings.setAllowContentAccess(false);
        playerSettings.setJavaScriptCanOpenWindowsAutomatically(false);
        playerSettings.setSupportMultipleWindows(false);
        playerSettings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        playerWebView.setWebChromeClient(sharedChromeClient);
        playerWebView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                if (episodePage && playerWebView.getVisibility() == View.VISIBLE
                        && !currentServerUrl.isEmpty()) {
                    providerInspectionStarted = false;
                    playerProbeCount = 0;
                    playerReady = false;
                }
                if (playerStatus != null && !currentServerUrl.isEmpty()) {
                    playerStatus.setText("Menghubungkan ke pemutar…");
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (currentServerUrl.isEmpty() || playerWebView.getVisibility() != View.VISIBLE) return;
                if (playerStatus != null) {
                    playerStatus.setText("Halaman pemutar resmi dimuat. Menyiapkan tampilan video…");
                }
                // A directly selected Anime/Donghua provider page used to stay as
                // a full website because only discovered server URLs were probed.
                // Inspect direct provider pages too: launch permitted direct media
                // in Media3, or keep the provider's own iframe/player edge-to-edge.
                if (episodePage && !providerInspectionStarted) {
                    providerInspectionStarted = true;
                    final int token = playerAttemptToken;
                    main.postDelayed(() -> inspectPlayerPage(view, token, 1), 650);
                }
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                if (response == null || response.getStatusCode() < 400 || !request.isForMainFrame()) return;
                if (playerStatus != null) playerStatus.setText("Penyedia resmi menolak halaman ini (HTTP " + response.getStatusCode() + "). Mencoba sumber lain…");
                if (episodePage && view == playerWebView && playerWebView.getVisibility() == View.VISIBLE) {
                    handleServerFailure("Provider HTTP " + response.getStatusCode());
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, android.webkit.WebResourceError error) {
                if (!request.isForMainFrame()) return;
                if (playerStatus != null) playerStatus.setText("Koneksi ke penyedia resmi gagal. Mencoba sumber lain…");
                if (episodePage && view == playerWebView && playerWebView.getVisibility() == View.VISIBLE) {
                    handleServerFailure("Koneksi provider gagal");
                }
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                // Keep playback inside the provider's own official player.
                // Do not extract, proxy, or rewrite protected media URLs.
                return null;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                return !"https".equalsIgnoreCase(uri.getScheme());
            }
        });
        CookieManager.getInstance().setAcceptThirdPartyCookies(playerWebView, true);
        playerWebView.setVisibility(View.GONE);

        webContainer = new FrameLayout(this);
        webContainer.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        webContainer.addView(playerWebView, new FrameLayout.LayoutParams(-1, -1));
        fullscreenExit = toolbarButton("✕", 18);
        fullscreenExit.setTextColor(Color.WHITE);
        fullscreenExit.setBackground(roundRect(Color.argb(190, 12, 20, 34), dp(22)));
        fullscreenExit.setVisibility(View.GONE);
        FrameLayout.LayoutParams fullscreenExitLp = new FrameLayout.LayoutParams(dp(44), dp(44), Gravity.TOP | Gravity.END);
        fullscreenExitLp.setMargins(0, dp(12), dp(12), 0);
        fullscreenExit.setOnClickListener(v -> exitRatioFullscreen());
        webContainer.addView(fullscreenExit, fullscreenExitLp);
        page.addView(toolbar, new LinearLayout.LayoutParams(-1, dp(56)));
        page.addView(progress, new LinearLayout.LayoutParams(-1, dp(2)));

        if (episodePage) {
            // Provider selection is intentionally internal. The player rotates
            // through healthy sources automatically and never exposes broken
            // "Server 1/2/3" controls to viewers.
            serverScroll = null;
            serverRow = null;

            ratioRow = new LinearLayout(this);
            ratioRow.setGravity(Gravity.CENTER_VERTICAL);
            ratioRow.setPadding(dp(12), dp(4), dp(12), dp(4));
            TextView wideRatio = toolbarButton("16:9  ⛶", 12);
            wideRatio.setTextColor(Color.WHITE);
            wideRatio.setPadding(dp(15), 0, dp(15), 0);
            wideRatio.setBackground(roundRect(Color.rgb(100, 74, 190), dp(18)));
            wideRatio.setOnClickListener(v -> enterRatioFullscreen(true));
            ratioRow.addView(wideRatio, new LinearLayout.LayoutParams(-2, dp(34)));
            TextView tallRatio = toolbarButton("9:16  ⛶", 12);
            tallRatio.setTextColor(Color.rgb(190, 203, 224));
            tallRatio.setPadding(dp(15), 0, dp(15), 0);
            tallRatio.setBackground(roundRect(Color.rgb(23, 34, 52), dp(18)));
            LinearLayout.LayoutParams tallRatioLp = new LinearLayout.LayoutParams(-2, dp(34));
            tallRatioLp.leftMargin = dp(8);
            ratioRow.addView(tallRatio, tallRatioLp);
            tallRatio.setOnClickListener(v -> enterRatioFullscreen(false));
            page.addView(ratioRow, new LinearLayout.LayoutParams(-1, dp(44)));

            updateNormalVideoHeight();
            page.addView(webContainer, new LinearLayout.LayoutParams(-1, normalVideoHeight));

            playerDetails = new LinearLayout(this);
            playerDetails.setOrientation(LinearLayout.VERTICAL);
            playerDetails.setPadding(dp(16), dp(14), dp(16), dp(18));
            playerDetails.setBackgroundColor(Color.rgb(8, 13, 23));
            String displaySeries = requestedSeries.trim().isEmpty() ? requestedTitle : requestedSeries;
            playerTitle = new TextView(this);
            playerTitle.setText(displaySeries);
            playerTitle.setTextColor(Color.WHITE);
            playerTitle.setTextSize(18);
            playerTitle.setTypeface(null, android.graphics.Typeface.BOLD);
            playerTitle.setMaxLines(2);
            playerDetails.addView(playerTitle, new LinearLayout.LayoutParams(-1, -2));
            playerSubtitle = new TextView(this);
            playerSubtitle.setText(requestedSeries.trim().isEmpty() ? "Episode" : requestedTitle);
            playerSubtitle.setTextColor(Color.rgb(157, 174, 198));
            playerSubtitle.setTextSize(12);
            LinearLayout.LayoutParams subtitleLp = new LinearLayout.LayoutParams(-1, -2);
            subtitleLp.topMargin = dp(5);
            playerDetails.addView(playerSubtitle, subtitleLp);
            playerStatus = new TextView(this);
            playerStatus.setText("Menyiapkan pemutar…");
            playerStatus.setTextColor(Color.rgb(157, 174, 198));
            playerStatus.setTextSize(11);
            LinearLayout.LayoutParams statusLp = new LinearLayout.LayoutParams(-1, -2);
            statusLp.topMargin = dp(10);
            playerDetails.addView(playerStatus, statusLp);
            page.addView(playerDetails, new LinearLayout.LayoutParams(-1, -2));
            // Episode playback is video-first: hide ARYANZZ chrome and let the
            // official provider player occupy the entire screen.
            toolbar.setVisibility(View.GONE);
            progress.setVisibility(View.GONE);
            if (ratioRow != null) ratioRow.setVisibility(View.GONE);
            if (playerDetails != null) playerDetails.setVisibility(View.GONE);
            webContainer.setLayoutParams(new LinearLayout.LayoutParams(-1, 0, 1));
        } else {
            page.addView(webContainer, new LinearLayout.LayoutParams(-1, 0, 1));
        }
        root.addView(page, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        if (episodePage) {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }
    }

    private static final String SERVER_SELECTOR =
            "#playeroptionsul li,#playeroptions li,.player-options li,.playeroptions li,.server-list li,.player-servers li,.dooplay_player_option,.server-option,.server-item,[data-server],[data-embed]";

    private JSONObject requestJson(String urlString) {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(urlString).openConnection();
            connection.setConnectTimeout(10000);
            connection.setReadTimeout(12000);
            connection.setRequestMethod("GET");
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("User-Agent", "ARYANZZ-Tube/1.0 Android");
            int status = connection.getResponseCode();
            InputStream stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
            if (stream == null) return null;
            StringBuilder raw = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) raw.append(line);
            }
            return new JSONObject(raw.toString());
        } catch (Exception error) {
            Log.w("ARYANZZ_DONGHUA_WEB", "server_api_request_failed=" + error.getClass().getSimpleName());
            return null;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private void loadServerOptionsFromApi(String episodeUrl) {
        if (!episodePage || serverApiLoading || episodeUrl == null || episodeUrl.trim().isEmpty()) return;
        serverApiLoading = true;
        serverApiLoaded = false;
        new Thread(() -> {
            JSONObject response = null;
            try {
                String encoded = URLEncoder.encode(episodeUrl, "UTF-8");
                response = requestJson(SERVER_API_URL + encoded);
            } catch (Exception error) {
                Log.w("ARYANZZ_DONGHUA_WEB", "server_list_encode_failed");
            }
            JSONObject result = response;
            main.post(() -> {
                serverApiLoading = false;
                serverApiLoaded = true;
                if (isFinishing()) return;
                JSONArray options = result == null ? null : result.optJSONArray("servers");
                if (result != null && result.optBoolean("ok", false) && options != null && options.length() > 0) {
                    serverOptions = options;
                    selectedServer = -1;
                    failedServerIndices.clear();
                    renderServerOptions();
                    if (playerStatus != null) playerStatus.setText("Mencari sumber video yang tersedia…");
                    selectServer(0);
                } else {
                    Log.w("ARYANZZ_DONGHUA_WEB", "server_api_empty_or_unavailable");
                    if (playerStatus != null) playerStatus.setText("Menyiapkan sumber video…");
                    if (webView != null) extractPlayer(webView);
                }
            });
        }, "DonghuaServerList").start();
    }

    private void resolveServerHash(String hash, int token) {
        new Thread(() -> {
            JSONObject response = null;
            try {
                response = requestJson(SERVER_SOURCE_API_URL + URLEncoder.encode(hash, "UTF-8"));
            } catch (Exception error) {
                Log.w("ARYANZZ_DONGHUA_WEB", "server_hash_encode_failed");
            }
            JSONObject result = response;
            main.post(() -> {
                if (isFinishing() || token != playerAttemptToken) return;
                String source = result == null ? "" : result.optString("url", "").trim();
                String kind = result == null ? "IFRAME"
                        : result.optString("type", "iframe").toUpperCase(java.util.Locale.ROOT);
                if (result != null && result.optBoolean("ok", false)
                        && isSafePlayerUrl(source) && !isEpisodePageUrl(source)) {
                    openPlayerSource(kind, source);
                } else {
                    handleServerFailure("Sumber server tidak dapat diambil. Mencoba server berikutnya…");
                }
            });
        }, "DonghuaServerSource").start();
    }

    private void extractPlayer(WebView view) {
        if (!episodePage || playerExtracted || view == null || isFinishing() || serverApiLoading) return;
        String script = "(function(){"
                + "var root=document.querySelector('#pembed,.player-embed,.video-player,.player')||document;"
                + "var video=root.querySelector('video');"
                + "var source='';var kind='';"
                + "if(video){source=video.currentSrc||video.src||(video.querySelector('source')&&video.querySelector('source').src)||'';if(source)kind='VIDEO';}"
                + "if(!source){var frame=root.querySelector('iframe');if(frame){source=frame.src||frame.getAttribute('data-src')||frame.getAttribute('data-lazy-src')||'';if(source)kind='IFRAME';}}"
                + "var selector=" + JSONObject.quote(SERVER_SELECTOR) + ";"
                + "var candidates=Array.from(document.querySelectorAll(selector)).filter(function(el){"
                + "var a=el.matches('a')?el:el.querySelector('a');"
                + "var label=(el.getAttribute('data-server')||el.getAttribute('title')||(a&&a.getAttribute('title'))||el.innerText||el.textContent||'').replace(/\\s+/g,' ').trim().slice(0,32);"
                + "var url=el.getAttribute('data-embed')||el.getAttribute('data-src')||el.getAttribute('data-url')||el.getAttribute('data-link')||el.getAttribute('data-iframe')||el.getAttribute('data-href')||"
                + "(a&&(a.getAttribute('data-embed')||a.getAttribute('data-src')||a.getAttribute('data-iframe')||a.getAttribute('data-href')||a.getAttribute('href')))||'';"
                + "return !!url||/server|player|mirror|embed/i.test(label);"
                + "}).slice(0,12);"
                + "var options=candidates.map(function(el,index){"
                + "var a=el.matches('a')?el:el.querySelector('a');"
                + "var label=(el.getAttribute('data-server')||el.getAttribute('title')||(a&&a.getAttribute('title'))||el.innerText||el.textContent||'').replace(/\\s+/g,' ').trim().slice(0,32);"
                + "var url=el.getAttribute('data-embed')||el.getAttribute('data-src')||el.getAttribute('data-url')||el.getAttribute('data-link')||el.getAttribute('data-iframe')||el.getAttribute('data-href')||"
                + "(a&&(a.getAttribute('data-embed')||a.getAttribute('data-src')||a.getAttribute('data-iframe')||a.getAttribute('data-href')||a.getAttribute('href')))||'';"
                + "if(url&&url.charAt(0)==='#')url='';"
                + "return {label:label||('Server '+(index+1)),url:url,index:index};"
                + "});"
                + "return JSON.stringify({kind:kind,source:source,options:options});"
                + "})()";
        view.evaluateJavascript(script, value -> {
            if (isFinishing() || playerExtracted) return;
            String result = decodeJavascriptString(value);
            try {
                JSONObject parsed = new JSONObject(result);
                JSONArray options = parsed.optJSONArray("options");
                if (options != null && options.length() > 0 && serverOptions.length() == 0) {
                    serverOptions = options;
                    renderServerOptions();
                    if (selectedServer < 0) {
                        selectedServer = 0;
                        selectServer(0);
                        return;
                    }
                }
                String kind = parsed.optString("kind", "");
                String source = parsed.optString("source", "").trim();
                String normalizedSource = normalizePlayerUrl(source);
                if (!normalizedSource.isEmpty() && isSafePlayerUrl(normalizedSource) && !isEpisodePageUrl(normalizedSource)) {
                    openPlayerSource(kind.isEmpty() ? "IFRAME" : kind, normalizedSource);
                    return;
                }
            } catch (Exception ignored) {
                Log.w("ARYANZZ_DONGHUA_WEB", "player_probe_json_invalid");
            }
            playerProbeCount++;
            if (playerProbeCount < 16) {
                main.postDelayed(() -> extractPlayer(view), 1000);
            } else {
                pageTitle.setText("PEMUTAR TIDAK TERSEDIA");
                Log.w("ARYANZZ_DONGHUA_WEB", "no_supported_player_source");
                webView.setVisibility(View.INVISIBLE);
                if (playerWebView != null) {
                    playerWebView.setVisibility(View.VISIBLE);
                    showPlayerUnavailable("Sumber video belum memberikan pemutar yang dapat dibuka. Coba muat ulang beberapa saat lagi.");
                }
            }
        });
    }

    private void renderServerOptions() {
        if (serverRow == null) return;
        serverRow.removeAllViews();
        for (int i = 0; i < serverOptions.length(); i++) {
            JSONObject option = serverOptions.optJSONObject(i);
            if (option == null) continue;
            final int index = i;
            // Use a consistent in-app label. Keep the provider endpoint private
            // to the player implementation; never display raw host names as UI.
            String label = "Server " + (i + 1);
            TextView chip = toolbarButton(label, 12);
            chip.setTextColor(i == selectedServer ? Color.WHITE : Color.rgb(175, 190, 213));
            chip.setPadding(dp(13), 0, dp(13), 0);
            chip.setBackground(roundRect(i == selectedServer ? Color.rgb(100, 74, 190) : Color.rgb(23, 34, 52), dp(18)));
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-2, dp(34));
            p.rightMargin = dp(8);
            chip.setOnClickListener(v -> selectServer(index));
            serverRow.addView(chip, p);
        }
        if (serverRow.getParent() instanceof HorizontalScrollView) {
            ((View) serverRow.getParent()).setVisibility(serverRow.getChildCount() == 0 ? View.GONE : View.VISIBLE);
        }
    }

    private GradientDrawable roundRect(int color, int radius) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(color);
        drawable.setCornerRadius(radius);
        return drawable;
    }

    private void selectServer(int index) {
        if (index < 0 || index >= serverOptions.length() || webView == null) return;
        selectedServer = index;
        failedServerIndices.remove(index);
        nativeMediaLaunchPending.set(false);
        nativeMediaPlayerOpened = false;
        playerAttemptToken++;
        JSONObject option = serverOptions.optJSONObject(index);
        if (option == null) return;
        renderServerOptions();
        String source = option.optString("url", "").trim();
        playerExtracted = false;
        playerReady = false;
        currentServerUrl = "";
        if (playerStatus != null) playerStatus.setText("Menghubungkan ke sumber video…");
        if (playerWebView != null) {
            playerWebView.stopLoading();
            playerWebView.loadUrl("about:blank");
            playerWebView.setVisibility(View.GONE);
        }
        if (!source.isEmpty()) {
            String normalized = normalizePlayerUrl(source);
            if (isSafePlayerUrl(normalized) && !isEpisodePageUrl(normalized)) {
                openPlayerSource("IFRAME", normalized);
                return;
            }
        }
        String serverHash = option.optString("hash", "").trim();
        if (!serverHash.isEmpty()) {
            resolveServerHash(serverHash, playerAttemptToken);
            return;
        }

        pageTitle.setText("MENYIAPKAN VIDEO");
        playerExtracted = false;
        playerProbeCount = 0;
        String clickScript = "(function(){var selector=" + JSONObject.quote(SERVER_SELECTOR) + ";"
                + "var els=Array.from(document.querySelectorAll(selector)).filter(function(el){"
                + "var a=el.matches('a')?el:el.querySelector('a');"
                + "var label=(el.getAttribute('data-server')||el.getAttribute('title')||(a&&a.getAttribute('title'))||el.innerText||el.textContent||'').replace(/\\s+/g,' ').trim().slice(0,32);"
                + "var url=el.getAttribute('data-embed')||el.getAttribute('data-src')||el.getAttribute('data-url')||el.getAttribute('data-link')||el.getAttribute('data-iframe')||el.getAttribute('data-href')||"
                + "(a&&(a.getAttribute('data-embed')||a.getAttribute('data-src')||a.getAttribute('data-iframe')||a.getAttribute('data-href')||a.getAttribute('href')))||'';"
                + "return !!url||/server|player|mirror|embed/i.test(label);"
                + "});var el=els[" + index + "];if(el){el.click();return 'clicked';}return 'missing';})()";
        webView.evaluateJavascript(clickScript, result -> {
            if (isFinishing()) return;
            main.postDelayed(() -> extractPlayer(webView), 1200);
        });
    }

    private void openPlayerSource(String kind, String source) {
        if (!isSafePlayerUrl(source) || isEpisodePageUrl(source)) {
            handleServerFailure("Alamat sumber bukan halaman pemutar.");
            return;
        }
        playerAttemptToken++;
        final int token = playerAttemptToken;
        currentServerUrl = source;
        playerExtracted = true;
        playerReady = false;
        providerInspectionStarted = false;
        playerProbeCount = 0;
        Log.i("ARYANZZ_DONGHUA_WEB", "player_source_selected=" + kind);
        if (isDirectMediaUrl(source)) {
            launchNativeMediaPlayer(source, initialTarget, nativeMediaMimeType(source));
            return;
        }
        pageTitle.setText("ARYANZZ PLAYER");
        if (playerStatus != null) playerStatus.setText("Menghubungkan ke pemutar…");
        webView.setVisibility(View.INVISIBLE);
        playerWebView.setVisibility(View.VISIBLE);
        playerWebView.stopLoading();
        java.util.Map<String, String> requestHeaders = new java.util.HashMap<>();
        requestHeaders.put("Referer", initialTarget);
        playerWebView.loadUrl(source, requestHeaders);
    }

    private String normalizePlayerUrl(String raw) {
        String value = raw == null ? "" : raw.trim();
        if (value.startsWith("//")) return "https:" + value;
        if (value.startsWith("https://")) return value;
        try {
            Uri base = Uri.parse(initialTarget);
            if (value.startsWith("/")) {
                return base.buildUpon().clearQuery().fragment(null).encodedPath(value).build().toString();
            }
            return base.buildUpon().clearQuery().fragment(null).encodedPath("/" + value).build().toString();
        } catch (Exception ignored) {
            return "";
        }
    }

    private boolean isEpisodePageUrl(String raw) {
        try {
            Uri candidate = Uri.parse(raw);
            Uri episode = Uri.parse(initialTarget);
            String path = candidate.getPath() == null ? "" : candidate.getPath();
            if (candidate.getHost() != null && episode.getHost() != null
                    && candidate.getHost().equalsIgnoreCase(episode.getHost())
                    && path.equalsIgnoreCase(episode.getPath())) return true;
            if (isFirstPartyHost(candidate.getHost())) {
                String lower = path.toLowerCase(java.util.Locale.ROOT);
                boolean embedPath = lower.contains("/embed") || lower.contains("/player")
                        || lower.contains("/iframe") || lower.contains("/video/");
                return !embedPath;
            }
            return false;
        } catch (Exception ignored) {
            return true;
        }
    }

    private void inspectPlayerPage(WebView view, int token, int probe) {
        if (view == null || isFinishing() || token != playerAttemptToken || currentServerUrl.isEmpty()) return;
        String script = "(function(){var body=(document.body&&document.body.innerText||'').slice(0,1800);"
                + "var videos=Array.from(document.querySelectorAll('video'));"
                + "var video=videos.find(function(v){var r=v.getBoundingClientRect();return r.width>120&&r.height>80;})||videos[0]||null;"
                + "var frames=Array.from(document.querySelectorAll('iframe'));"
                + "var badFrame=/(doubleclick|googlesyndication|googleadservices|adservice|analytics|tracker|facebook|pixel)/i;"
                + "function frameSource(f){return f.getAttribute('src')||f.getAttribute('data-src')||f.getAttribute('data-lazy-src')||'';}"
                + "var frame=frames.find(function(f){var src=frameSource(f),r=f.getBoundingClientRect();return !!src&&r.width>160&&r.height>90&&!badFrame.test(src);})"
                + "||frames.find(function(f){var src=frameSource(f);return !!src&&!badFrame.test(src);})||null;"
                + "var source=video?(video.currentSrc||video.src||''):'';"
                + "if(video&&!source){var sourceNode=video.querySelector('source[src]');if(sourceNode)source=sourceNode.src||sourceNode.getAttribute('src')||'';}"
                + "var mediaType=video?(video.getAttribute('type')||''):'';"
                + "if(video&&!mediaType){var typeNode=video.querySelector('source[type]');if(typeNode)mediaType=typeNode.getAttribute('type')||'';}"
                + "var frameSrc=frame?(frame.getAttribute('src')||frame.getAttribute('data-src')||frame.getAttribute('data-lazy-src')||''):'';"
                + "var frameHost='';try{frameHost=new URL(frameSrc,location.href).hostname||'';}catch(e){}"
                + "var title=document.title||'';var text=title+' '+body;"
                + "var notFound=/\\b404\\b|file not found|page not found|video unavailable/i.test(text);"
                + "var blockedNotice=/bookmark.{0,50}domain|domain utama|domain terbaru|domain baru|website.{0,40}(terblokir|diblokir)|akses.{0,40}(terblokir|diblokir)|blocked domain/i.test(text);"
                + "return JSON.stringify({notFound:notFound,blockedNotice:blockedNotice,video:!!video,frame:!!frame,frameSrc:frameSrc,frameHost:frameHost,ready:!!(video&&video.readyState>=1),title:title,mediaUrl:source,mediaMime:mediaType});})()";
        view.evaluateJavascript(script, value -> {
            if (isFinishing() || token != playerAttemptToken) return;
            try {
                JSONObject state = new JSONObject(decodeJavascriptString(value));
                if (state.optBoolean("notFound", false)) {
                    handleServerFailure("Server mengembalikan halaman 404 / file tidak ditemukan.");
                    return;
                }
                if (state.optBoolean("blockedNotice", false)) {
                    handleServerFailure("Server menampilkan pengumuman domain, bukan halaman episode yang dapat diputar.");
                    return;
                }
                String mediaUrl = state.optString("mediaUrl", "").trim();
                String mediaMime = state.optString("mediaMime", "").trim();
                if (!mediaUrl.isEmpty() && isDirectMediaUrl(mediaUrl, mediaMime)) {
                    launchNativeMediaPlayer(mediaUrl, view.getUrl(), mediaMime);
                    return;
                }
                if (state.optBoolean("video", false) || state.optBoolean("frame", false)) {
                    view.evaluateJavascript(cleanPlayerChromeScript(), ignored -> {
                        if (isFinishing() || token != playerAttemptToken) return;
                        playerReady = true;
                        if (playerStatus != null) {
                            playerStatus.setText(state.optBoolean("ready", false)
                                    ? "Pemutar siap. Tekan Play untuk menonton."
                                    : "Pemutar dimuat. Menunggu video…");
                        }
                    });
                    return;
                }
            } catch (Exception ignored) {}
            if (probe < 10) {
                main.postDelayed(() -> inspectPlayerPage(view, token, probe + 1), 1300);
            } else {
                handleServerFailure("Halaman provider terbuka, tetapi pemutar video belum tersedia.");
            }
        });
    }

    private String cleanPlayerChromeScript() {
        return "(function(){"
                + "var videos=Array.from(document.querySelectorAll('video'));"
                + "var frames=Array.from(document.querySelectorAll('iframe'));"
                + "var badFrame=/(doubleclick|googlesyndication|googleadservices|adservice|analytics|tracker|facebook|pixel)/i;"
                + "function frameSource(f){return f.getAttribute('src')||f.getAttribute('data-src')||f.getAttribute('data-lazy-src')||'';}"
                + "var media=videos.find(function(v){var r=v.getBoundingClientRect();return r.width>120&&r.height>80;})||videos[0]"
                + "||frames.find(function(f){var src=frameSource(f),r=f.getBoundingClientRect();return !!src&&r.width>160&&r.height>90&&!badFrame.test(src);})"
                + "||frames.find(function(f){var src=frameSource(f);return !!src&&!badFrame.test(src);})||null;"
                + "var root=document.querySelector('#pembed,.player-embed,.video-player,.player,.video-container,.player-container');"
                + "if(!root||(media&&!root.contains(media)))root=media?(media.parentElement||media):null;"
                + "if(!root)return false;"
                + "var node=root;"
                + "while(node&&node!==document.body&&node!==document.documentElement){"
                + "var parent=node.parentElement;if(!parent)break;"
                + "Array.from(parent.children).forEach(function(sibling){if(sibling!==node&&!sibling.contains(root))sibling.style.setProperty('display','none','important');});"
                + "parent.style.setProperty('margin','0','important');parent.style.setProperty('padding','0','important');"
                + "parent.style.setProperty('width','100%','important');parent.style.setProperty('height','100%','important');"
                + "parent.style.setProperty('max-width','none','important');parent.style.setProperty('overflow','hidden','important');node=parent;"
                + "}"
                + "document.querySelectorAll('header,nav,footer,h1,h2,h3,.entry-title,.breadcrumb,.site-header,.site-footer,.ads,.ad,.banner,.share').forEach(function(el){"
                + "if(el!==root&&!el.contains(root)&&!root.contains(el))el.style.setProperty('display','none','important');});"
                // Keep embedded ownership notices and video pixels intact; only hide
                // the surrounding source-site navigation and advertisement chrome.
                + "document.documentElement.style.cssText='margin:0!important;padding:0!important;width:100%!important;height:100%!important;overflow:hidden!important;background:#000!important';"
                + "document.body.style.cssText='margin:0!important;padding:0!important;width:100%!important;height:100%!important;overflow:hidden!important;background:#000!important';"
                + "root.style.setProperty('display','block','important');root.style.setProperty('position','relative','important');"
                + "root.style.setProperty('width','100vw','important');root.style.setProperty('height','100vh','important');"
                + "root.style.setProperty('max-width','none','important');root.style.setProperty('background','#000','important');root.style.setProperty('z-index','999999','important');"
                + "if(media){media.style.setProperty('display','block','important');media.style.setProperty('width','100%','important');media.style.setProperty('height','100%','important');media.style.setProperty('max-width','none','important');}"
                + "return true;})()";
    }

    private void handleServerFailure(String reason) {
        if (isFinishing() || !episodePage) return;
        if (selectedServer >= 0 && failedServerIndices.contains(selectedServer)) return;
        if (selectedServer >= 0) failedServerIndices.add(selectedServer);
        playerReady = false;
        playerExtracted = false;
        playerAttemptToken++;
        if (playerStatus != null) {
            playerStatus.setText("Sumber belum merespons. Mencoba jalur pemutaran lain…");
        }
        int next = -1;
        int count = serverOptions.length();
        for (int offset = 1; offset <= count; offset++) {
            int candidate = (Math.max(-1, selectedServer) + offset) % count;
            if (!failedServerIndices.contains(candidate)) {
                next = candidate;
                break;
            }
        }
        Log.w("ARYANZZ_DONGHUA_WEB", "source_attempt_failed=" + reason);
        if (next >= 0) {
            final int nextIndex = next;
            main.postDelayed(() -> selectServer(nextIndex), 500);
        } else {
            showPlayerUnavailable("Sumber video belum dapat diputar saat ini. Coba muat ulang beberapa saat lagi.");
        }
    }

    private void showPlayerUnavailable(String message) {
        if (playerWebView == null) return;
        if (playerStatus != null) playerStatus.setText("Video belum tersedia. Coba muat ulang.");
        String safe = message == null ? "Sumber video belum tersedia." : message
                .replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
        String html = "<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'></head>"
                + "<body style='margin:0;background:#080d17;color:#f2f7ff;font-family:Arial,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center'>"
                + "<div style='padding:28px'><div style='font-size:42px;margin-bottom:14px'>▶</div>"
                + "<h3 style='margin:0 0 10px'>Pemutar belum tersedia</h3>"
                + "<p style='color:#9daec6;font-size:14px;line-height:1.6'>" + safe + "</p></div></body></html>";
        playerWebView.loadDataWithBaseURL(initialTarget, html, "text/html", "UTF-8", null);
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

    private String nativeMediaMimeType(String raw) {
        try {
            Uri uri = Uri.parse(raw);
            String path = uri.getPath() == null ? "" : uri.getPath().toLowerCase(java.util.Locale.ROOT);
            String query = uri.getEncodedQuery() == null ? ""
                    : Uri.decode(uri.getEncodedQuery()).toLowerCase(java.util.Locale.ROOT);

            if (path.endsWith(".m3u8") || query.contains("format=m3u8")
                    || query.contains("type=application/vnd.apple.mpegurl")
                    || query.contains("mime=application/vnd.apple.mpegurl")
                    || query.contains("type=application/x-mpegurl")
                    || query.contains("mime=application/x-mpegurl")) {
                return "application/vnd.apple.mpegurl";
            }
            if (path.endsWith(".mpd") || query.contains("format=mpd")
                    || query.contains("type=application/dash+xml")
                    || query.contains("mime=application/dash+xml")) {
                return "application/dash+xml";
            }
            if (path.endsWith(".mp4") || path.endsWith(".m4v")
                    || query.contains("format=mp4") || query.contains("mime=video/mp4")
                    || query.contains("type=video/mp4")) {
                return "video/mp4";
            }
            if (path.endsWith(".webm") || query.contains("format=webm")
                    || query.contains("mime=video/webm") || query.contains("type=video/webm")) {
                return "video/webm";
            }
        } catch (Exception ignored) {}
        return "";
    }

    private boolean isDirectMediaUrl(String raw) {
        return !nativeMediaMimeType(raw).isEmpty();
    }

    private boolean isDirectMediaUrl(String raw, String mimeType) {
        String declaredMime = mimeType == null ? "" : mimeType.toLowerCase(java.util.Locale.ROOT);
        return declaredMime.contains("mpegurl") || declaredMime.contains("dash+xml")
                || declaredMime.startsWith("video/mp4") || declaredMime.startsWith("video/webm")
                || isDirectMediaUrl(raw);
    }

    private void launchNativeMediaPlayer(String source, String referer, String mimeType) {
        if (!isSafePlayerUrl(source) || !isDirectMediaUrl(source, mimeType)) {
            nativeMediaLaunchPending.set(false);
            return;
        }
        if (nativeMediaPlayerOpened) return;

        nativeMediaPlayerOpened = true;
        nativeMediaLaunchPending.set(true);
        if (playerWebView != null) {
            playerWebView.evaluateJavascript(
                    "(function(){document.querySelectorAll('video').forEach(function(v){try{v.pause();}catch(e){}});return true;})()",
                    null);
            playerWebView.onPause();
            playerWebView.pauseTimers();
        }

        Intent player = new Intent(DonghuaActivity.this, AnimePlayerActivity.class);
        player.putExtra("stream_url", source);
        player.putExtra("video_title", requestedTitle);
        player.putExtra("series_title", requestedSeries);
        player.putExtra("episode_thumbnail", episodeThumbnail);
        player.putExtra("referer_url", referer == null || referer.isEmpty() ? initialTarget : referer);
        player.putExtra("mime_type", mimeType == null || mimeType.isEmpty()
                ? nativeMediaMimeType(source) : mimeType);
        try {
            startActivity(player);
        } catch (Exception error) {
            nativeMediaPlayerOpened = false;
            nativeMediaLaunchPending.set(false);
            if (playerWebView != null) {
                playerWebView.resumeTimers();
                playerWebView.onResume();
            }
            if (playerStatus != null) playerStatus.setText("Pemutar native tidak dapat dibuka. Gunakan server yang tersedia.");
            Log.w("ARYANZZ_DONGHUA_WEB", "native_player_launch_failed=" + error.getClass().getSimpleName());
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        if (playerWebView != null) {
            playerWebView.onPause();
            playerWebView.pauseTimers();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
        if (playerWebView != null) {
            playerWebView.onResume();
            playerWebView.resumeTimers();
        }
        if (nativeMediaPlayerOpened) {
            nativeMediaPlayerOpened = false;
            nativeMediaLaunchPending.set(false);
        }
    }

    private String playerOnlyHtml(String kind, String source) {
        String safe = source.replace("&", "&amp;").replace("\\", "&#92;").replace("\"", "&quot;")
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

    public static boolean isAllowedPageUrl(String raw) {
        if (raw == null) return false;
        try {
            Uri uri = Uri.parse(raw);
            return "https".equalsIgnoreCase(uri.getScheme()) && isAllowedProviderHost(uri.getHost());
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean isAllowedPage(String raw) {
        return isAllowedPageUrl(raw);
    }

    private boolean isFirstPartyHost(String host) {
        return isAllowedProviderHost(host);
    }

    private static boolean isAllowedProviderHost(String host) {
        if (host == null) return false;
        String value = host.toLowerCase(java.util.Locale.ROOT);
        String[] allowed = new String[]{
                "anilist.co", "youtube.com", "youtube-nocookie.com", "youtu.be",
                "bilibili.com", "iq.com", "wetv.vip", "v.qq.com", "youku.com",
                "crunchyroll.com", "netflix.com", "primevideo.com", "disneyplus.com",
                "hulu.com", "hidive.com", "viu.com", "vidio.com"
        };
        for (String domain : allowed) {
            if (value.equals(domain) || value.endsWith("." + domain)) return true;
        }
        return false;
    }

    private int dp(float value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    private void exitFullscreen() {
        restoreFullscreen(true);
    }

    private void syncRoomTick() {
        if (roomSyncBusy || watchPartyCode.isEmpty() || watchPartyToken.isEmpty()
                || playerWebView == null || playerWebView.getVisibility() != View.VISIBLE
                || currentServerUrl.isEmpty()) return;
        roomSyncBusy = true;
        new Thread(() -> {
            JSONObject response = requestRoomJson("GET", "/room?code=" + watchPartyCode, null);
            runOnUiThread(() -> {
                roomSyncBusy = false;
                if (response == null || !response.optBoolean("ok", false)) return;
                JSONObject room = response.optJSONObject("room");
                if (room == null || playerWebView == null || playerWebView.getVisibility() != View.VISIBLE) return;
                if (room.optBoolean("isHost", false)) {
                    playerWebView.evaluateJavascript(readVideoStateScript(), value -> {
                        try {
                            JSONObject state = new JSONObject(value == null ? "{}" : value);
                            if (!state.optBoolean("available", false)) {
                                if (playerStatus != null) playerStatus.setText("Nobar aktif · server ini tidak menyediakan sinkronisasi otomatis.");
                                return;
                            }
                            String status = state.optBoolean("isPlaying", false) ? "playing" : "paused";
                            long positionMs = Math.max(0, state.optLong("positionMs", 0));
                            if (playerStatus != null) playerStatus.setText("Nobar aktif · kamu host · " + status);
                            JSONObject update = new JSONObject();
                            update.put("code", watchPartyCode);
                            update.put("status", status);
                            update.put("positionMs", positionMs);
                            new Thread(() -> requestRoomJson("POST", "/state", update)).start();
                        } catch (Exception error) {
                            if (playerStatus != null) playerStatus.setText("Nobar aktif · sinkronisasi pemutar belum tersedia.");
                        }
                    });
                } else {
                    try {
                        JSONObject state = new JSONObject();
                        state.put("status", room.optString("status", "waiting"));
                        state.put("positionMs", Math.max(0, room.optLong("positionMs", 0)));
                        playerWebView.evaluateJavascript(applyVideoStateScript(state.toString()), value -> {
                            if (playerStatus != null) {
                                playerStatus.setText("true".equals(value)
                                        ? "Nobar aktif · mengikuti host."
                                        : "Nobar aktif · server ini belum mendukung sinkronisasi otomatis.");
                            }
                        });
                    } catch (Exception ignored) {}
                }
            });
        }).start();
    }

    private JSONObject requestRoomJson(String method, String path, JSONObject body) {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL("https://aryanzz-donwloader.aryanz.workers.dev/api/tube/nobar" + path).openConnection();
            connection.setConnectTimeout(8000);
            connection.setReadTimeout(10000);
            connection.setRequestMethod(method);
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("Cookie", "aryanzz_device_lock=" + watchPartyToken);
            if (body != null) {
                connection.setDoOutput(true);
                connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
                try (OutputStream output = connection.getOutputStream()) { output.write(bytes); }
            }
            int status = connection.getResponseCode();
            InputStream stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
            if (stream == null) return null;
            StringBuilder raw = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) raw.append(line);
            }
            return new JSONObject(raw.toString());
        } catch (Exception error) {
            Log.w("ARYANZZ_NOBAR", "room_sync_request_failed=" + error.getClass().getSimpleName());
            return null;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private String readVideoStateScript() {
        return "(function(){function findVideo(doc,depth){if(!doc||depth>3)return null;try{var v=doc.querySelector('video');if(v)return v;var frames=doc.querySelectorAll('iframe');for(var i=0;i<frames.length;i++){try{var child=frames[i].contentDocument||frames[i].contentWindow.document;var found=findVideo(child,depth+1);if(found)return found;}catch(e){}}}catch(e){}return null;}var v=findVideo(document,0);if(!v)return {available:false};return {available:true,positionMs:Math.round((v.currentTime||0)*1000),isPlaying:!v.paused};})()";
    }

    private String applyVideoStateScript(String stateJson) {
        return "(function(s){function findVideo(doc,depth){if(!doc||depth>3)return null;try{var v=doc.querySelector('video');if(v)return v;var frames=doc.querySelectorAll('iframe');for(var i=0;i<frames.length;i++){try{var child=frames[i].contentDocument||frames[i].contentWindow.document;var found=findVideo(child,depth+1);if(found)return found;}catch(e){}}}catch(e){}return null;}var v=findVideo(document,0);if(!v)return false;var target=Math.max(0,(Number(s.positionMs)||0)/1000);try{if(Math.abs((v.currentTime||0)-target)>2.5)v.currentTime=target;if(s.status==='playing'&&v.paused){var p=v.play();if(p&&p.catch)p.catch(function(){});return false;}else if(s.status!=='playing'&&!v.paused){v.pause();}return true;}catch(e){return false;}})(" + stateJson + ")";
    }

    private void updateNormalVideoHeight() {
        int widthDp = Math.round(getResources().getDisplayMetrics().widthPixels
                / getResources().getDisplayMetrics().density);
        normalVideoHeight = Math.min(dp(300), dp(Math.round(widthDp * 9f / 16f)));
        if (normalVideoHeight < dp(120)) normalVideoHeight = dp(120);
    }

    private void enterRatioFullscreen(boolean landscape) {
        if (!episodePage || webContainer == null || ratioFullscreen) return;
        selectedRatioWidth = landscape ? 16 : 9;
        selectedRatioHeight = landscape ? 9 : 16;
        previousRequestedOrientation = getRequestedOrientation();
        previousRatioSystemUiVisibility = getWindow().getDecorView().getSystemUiVisibility();
        ratioFullscreen = true;
        setRequestedOrientation(landscape
                ? ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
                : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        toolbar.setVisibility(View.GONE);
        progress.setVisibility(View.GONE);
        if (serverScroll != null) serverScroll.setVisibility(View.GONE);
        if (ratioRow != null) ratioRow.setVisibility(View.GONE);
        if (playerDetails != null) playerDetails.setVisibility(View.GONE);
        fullscreenExit.setVisibility(View.VISIBLE);
        webContainer.setLayoutParams(new LinearLayout.LayoutParams(-1, 0, 1));
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    private void exitRatioFullscreen() {
        if (!ratioFullscreen) return;
        ratioFullscreen = false;
        if (fullscreenExit != null) fullscreenExit.setVisibility(View.GONE);
        getWindow().getDecorView().setSystemUiVisibility(previousRatioSystemUiVisibility);
        toolbar.setVisibility(View.VISIBLE);
        if (progress != null) progress.setVisibility(View.GONE);
        if (serverScroll != null) serverScroll.setVisibility(serverRow != null && serverRow.getChildCount() > 0 ? View.VISIBLE : View.GONE);
        if (ratioRow != null) ratioRow.setVisibility(View.VISIBLE);
        if (playerDetails != null) playerDetails.setVisibility(View.VISIBLE);
        updateNormalVideoHeight();
        webContainer.setLayoutParams(new LinearLayout.LayoutParams(-1, normalVideoHeight));
        setRequestedOrientation(previousRequestedOrientation);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && episodePage) {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        if (episodePage && webContainer != null) {
            if (!ratioFullscreen && fullscreenView == null) {
                webContainer.setLayoutParams(new LinearLayout.LayoutParams(-1, 0, 1));
            }
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    private void restoreFullscreen(boolean notifyWebView) {
        if (fullscreenView == null) return;
        root.removeView(fullscreenView);
        fullscreenView = null;
        root.addView(page, new FrameLayout.LayoutParams(-1, -1));
        getWindow().getDecorView().setSystemUiVisibility(previousSystemUiVisibility);
        if (customFullscreenOrientationApplied) {
            customFullscreenOrientationApplied = false;
            setRequestedOrientation(previousCustomRequestedOrientation);
        }
        WebChromeClient.CustomViewCallback callback = fullscreenCallback;
        fullscreenCallback = null;
        if (notifyWebView && callback != null) callback.onCustomViewHidden();
    }

    @Override
    public void onBackPressed() {
        if (fullscreenView != null) {
            exitFullscreen();
        } else if (ratioFullscreen) {
            exitRatioFullscreen();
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
        if (playerWebView != null) {
            playerWebView.stopLoading();
            playerWebView.loadUrl("about:blank");
            playerWebView.setWebChromeClient(null);
            playerWebView.setWebViewClient(null);
            playerWebView.removeAllViews();
            playerWebView.destroy();
            playerWebView = null;
        }
        super.onDestroy();
    }
}
