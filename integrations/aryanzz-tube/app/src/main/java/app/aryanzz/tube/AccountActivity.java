package app.aryanzz.tube;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Build;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import org.json.JSONObject;

public class AccountActivity extends Activity {
    private static final String ACCOUNT_ORIGIN = "https://aryanzz-donwloader.aryanz.workers.dev/";
    private static final String ACCOUNT_HOST = "aryanzz-donwloader.aryanz.workers.dev";
    private WebView webView;
    private ProgressBar progress;

    private int dp(float value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.rgb(8, 13, 23));
        getWindow().setNavigationBarColor(Color.rgb(8, 13, 23));

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.rgb(8, 13, 23));

        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(dp(14), dp(5), dp(14), dp(5));
        toolbar.setBackgroundColor(Color.rgb(12, 20, 34));

        TextView close = new TextView(this);
        close.setText("‹");
        close.setTextSize(30);
        close.setTextColor(Color.WHITE);
        close.setGravity(Gravity.CENTER);
        toolbar.addView(close, new LinearLayout.LayoutParams(dp(42), dp(46)));
        close.setOnClickListener(v -> finish());

        TextView title = new TextView(this);
        title.setText("AKUN ARYANZZ");
        title.setTextSize(12);
        title.setTypeface(null, android.graphics.Typeface.BOLD);
        title.setTextColor(Color.WHITE);
        title.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.addView(title, new LinearLayout.LayoutParams(0, dp(46), 1));
        root.addView(toolbar, new LinearLayout.LayoutParams(-1, dp(56)));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setProgressTintList(android.content.res.ColorStateList.valueOf(Color.rgb(72, 205, 226)));
        root.addView(progress, new LinearLayout.LayoutParams(-1, dp(2)));

        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= 26) settings.setSafeBrowsingEnabled(true);
        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, true);

        webView.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view, int newProgress) {
                progress.setProgress(newProgress);
                progress.setVisibility(newProgress >= 100 ? View.GONE : View.VISIBLE);
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleNavigation(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleNavigation(Uri.parse(url));
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                Uri page = Uri.parse(url);
                if (!"https".equalsIgnoreCase(page.getScheme())
                        || !ACCOUNT_HOST.equalsIgnoreCase(page.getHost())) return;
                openWebsiteAccountDialog();
            }
        });

        root.addView(webView, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(root);
        webView.loadUrl(ACCOUNT_ORIGIN);
    }

    private boolean handleNavigation(Uri uri) {
        if (uri == null) return true;
        if ("aryanzztube".equalsIgnoreCase(uri.getScheme()) && "account".equalsIgnoreCase(uri.getHost())) {
            deliverAccount(uri);
            return true;
        }
        if ("https".equalsIgnoreCase(uri.getScheme()) && ACCOUNT_HOST.equalsIgnoreCase(uri.getHost())) {
            return false;
        }
        if ("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme())) {
            try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); } catch (Exception ignored) {}
        }
        return true;
    }

    private void openWebsiteAccountDialog() {
        if (webView == null || isFinishing()) return;
        String mode = getIntent().getStringExtra("mode");
        if (!"register".equals(mode)) mode = "login";
        String script = "(function(){"
                + "if(window.__aryanzzTubeAccountHooked)return;window.__aryanzzTubeAccountHooked=true;"
                + "var send=function(){"
                + "var u=window.aryanzzAuthUser;"
                + "if(!u||!u.id||u.role==='guest')return;"
                + "var p={id:String(u.id||''),fullName:String(u.fullName||''),email:String(u.email||''),role:String(u.role||'')};"
                + "window.location.href='aryanzztube://account?payload='+encodeURIComponent(JSON.stringify(p));"
                + "};"
                + "window.addEventListener('aryanzz:auth-change',function(e){if(e&&e.detail&&e.detail.authenticated)send();});"
                + "var open=function(){"
                + "if(window.aryanzzAuthUser&&window.aryanzzAuthUser.role!=='guest'){send();return;}"
                + "if(window.ARYANZZAccount&&typeof window.ARYANZZAccount.open==='function'){window.ARYANZZAccount.open("
                + JSONObject.quote(mode) + ");}"
                + "};"
                + "if(window.aryanzzAuthReady&&typeof window.aryanzzAuthReady.then==='function')window.aryanzzAuthReady.then(open);"
                + "else open();"
                + "})();";
        webView.evaluateJavascript(script, null);
    }

    private void deliverAccount(Uri uri) {
        try {
            String raw = uri.getQueryParameter("payload");
            if (raw == null || raw.isEmpty()) {
                setResult(RESULT_CANCELED);
                finish();
                return;
            }
            JSONObject user = new JSONObject(raw);
            Intent result = new Intent();
            result.putExtra("account_id", user.optString("id", ""));
            result.putExtra("account_name", user.optString("fullName", ""));
            result.putExtra("account_email", user.optString("email", ""));
            setResult(RESULT_OK, result);
            finish();
        } catch (Exception error) {
            setResult(RESULT_CANCELED);
            finish();
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.stopLoading();
            webView.loadUrl("about:blank");
            webView.removeAllViews();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
