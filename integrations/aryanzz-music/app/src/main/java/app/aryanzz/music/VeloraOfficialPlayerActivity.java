package app.aryanzz.music;

import android.app.Activity;
import android.os.Bundle;
import android.net.Uri;
import android.graphics.Color;
import android.view.Gravity;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Foreground, visible official video playback. No external intents or native audio extraction. */
public final class VeloraOfficialPlayerActivity extends Activity {
    private WebView web;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        String id=getIntent().getStringExtra("video_id");
        if(!BuildConfig.VELORA_LIRAVA_PREVIEW||id==null||!id.matches("[A-Za-z0-9_-]{11}")){finish();return;}
        LinearLayout root=new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);root.setBackgroundColor(Color.rgb(20,20,22));
        TextView close=new TextView(this);close.setText("‹  Velora · Pemutar resmi YouTube");
        close.setTextColor(Color.WHITE);close.setTextSize(18);close.setGravity(Gravity.CENTER_VERTICAL);
        close.setPadding(24,18,24,18);close.setOnClickListener(v->finish());
        root.addView(close,new LinearLayout.LayoutParams(-1,-2));
        web=new WebView(this);web.setBackgroundColor(Color.BLACK);
        WebSettings settings=web.getSettings();settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);settings.setSupportMultipleWindows(false);
        final String page=BuildConfig.MUSIC_API_BASE_URL+"/api/velora/official-player?id="+id;
        final Uri own=Uri.parse(page);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){
                if(!request.isForMainFrame())return !"https".equals(request.getUrl().getScheme());
                Uri u=request.getUrl();
                return !("https".equals(u.getScheme())&&own.getHost().equals(u.getHost())
                    &&"/api/velora/official-player".equals(u.getPath())&&id.equals(u.getQueryParameter("id")));
            }
        });
        root.addView(web,new LinearLayout.LayoutParams(-1,0,1));
        setContentView(root);web.loadUrl(page);
    }
    // No background audio, floating player, or hidden iframe.
    @Override protected void onPause(){
        super.onPause();closeWeb();if(!isFinishing())finish();
    }
    private void closeWeb(){
        if(web!=null){web.stopLoading();web.onPause();web.loadUrl("about:blank");
            android.view.ViewParent parent=web.getParent();
            if(parent instanceof android.view.ViewGroup)((android.view.ViewGroup)parent).removeView(web);
            web.destroy();web=null;}
    }
    @Override protected void onDestroy(){closeWeb();super.onDestroy();}
}
