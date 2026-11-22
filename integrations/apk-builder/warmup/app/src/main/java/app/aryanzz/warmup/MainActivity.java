package app.aryanzz.warmup;

import android.app.Activity;
import android.os.Bundle;
import android.graphics.Color;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;
import android.util.Log;

public class MainActivity extends Activity {
  private WebView browser;

  @Override public void onCreate(Bundle saved) {
    super.onCreate(saved);
    try {
      browser = new WebView(this);
      browser.setBackgroundColor(Color.rgb(8,19,39));
      browser.getSettings().setJavaScriptEnabled(true);
      browser.getSettings().setDomStorageEnabled(true);
      browser.getSettings().setUseWideViewPort(true);
      browser.getSettings().setLoadWithOverviewMode(true);
      // Require a user interaction for video/audio playback by default.
      browser.getSettings().setMediaPlaybackRequiresUserGesture(true);
      browser.setWebViewClient(new WebViewClient() {
        @Override public void onReceivedError(WebView view, int code,
            String description, String failingUrl) {
          Log.e("ARYANZZ_APK", "WebView: "+description+" "+failingUrl);
        }
      });
      browser.setWebChromeClient(new WebChromeClient());
      setContentView(browser);
      browser.loadUrl("file:///android_asset/index.html");
    } catch (Throwable error) {
      Log.e("ARYANZZ_APK", "App preview could not start", error);
      TextView fallback = new TextView(this);
      fallback.setPadding(28,44,28,44);
      fallback.setBackgroundColor(Color.rgb(8,19,39));
      fallback.setTextColor(Color.WHITE);
      fallback.setTextSize(16);
      fallback.setText("Aplikasi tidak dapat memulai WebView. Periksa Android System WebView atau Chrome di Pengaturan, lalu coba buka lagi. Jika masalah tetap terjadi, build ulang APK terbaru dari ARYANZZ.");
      setContentView(fallback);
    }
  }

  @Override public void onBackPressed() {
    if(browser!=null && browser.canGoBack())browser.goBack();
    else super.onBackPressed();
  }

  @Override protected void onDestroy() {
    if(browser!=null){
      try{browser.destroy();}catch(Throwable ignored){}
      browser=null;
    }
    super.onDestroy();
  }
}
