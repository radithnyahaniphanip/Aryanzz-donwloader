package app.aryanzz.warmup;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
public class MainActivity extends Activity {
  private WebView browser;
  @Override public void onCreate(Bundle saved) {
    super.onCreate(saved);
    browser=new WebView(this);
    browser.getSettings().setJavaScriptEnabled(true);
    browser.getSettings().setDomStorageEnabled(true);
    browser.getSettings().setUseWideViewPort(true);
    browser.getSettings().setLoadWithOverviewMode(true);
    browser.getSettings().setMediaPlaybackRequiresUserGesture(false);
    browser.setWebViewClient(new WebViewClient());
    browser.setWebChromeClient(new WebChromeClient());
    setContentView(browser);
    browser.loadUrl("file:///android_asset/index.html");
  }
  @Override public void onBackPressed(){
    if(browser!=null&&browser.canGoBack())browser.goBack();
    else super.onBackPressed();
  }
}
