package app.aryanzz.velora.youtubeproof;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONObject;

/** Disposable QA only. This app does not ship or touch Velora's audio services. */
public final class ForegroundProofActivity extends Activity {
    private static final String TAG = "VeloraYTProof";
    private static final String CONTROL = "M7lc1UVf-VE"; // Official IFrame API example.
    private static final String TABOLA = "F0d8JJUNkqo"; // SILET OPEN UP official music video, not a DJ remix.
    private LinearLayout root;
    private WebView playerView;
    private final Handler app = new Handler(Looper.getMainLooper());
    private String currentId = "";
    private final Runnable report = new Runnable() {
        @Override public void run() {
            WebView current = playerView;
            if (current == null || !hasWindowFocus()) {
                if (current != null) app.postDelayed(this, 800);
                return;
            }
            current.evaluateJavascript("window.qaSample ? JSON.stringify(window.qaSample()) : null", raw -> {
                if (current != playerView || raw == null || "null".equals(raw)) return;
                try {
                    JSONObject sample = new JSONObject(new JSONArray("[" + raw + "]").getString(0));
                    String id = sample.optString("id", "");
                    Log.i(TAG, "sample requested=" + currentId + " video=" + id
                            + " ready=" + sample.optBoolean("ready") + " error=" + sample.optInt("error", 0)
                            + " state=" + sample.optInt("state", -9) + " ms=" + sample.optLong("ms", 0)
                            + " durationMs=" + sample.optLong("durationMs", 0) + " width=" + sample.optInt("width", 0)
                            + " height=" + sample.optInt("height", 0));
                } catch (Exception badJavaScriptResult) {
                    Log.i(TAG, "sample unavailable");
                }
            });
            app.postDelayed(this, 800);
        }
    };

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        chooser();
    }

    private int dp(int count) {
        return Math.round(count * getResources().getDisplayMetrics().density);
    }

    private void resetLayout() {
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(12), dp(12), dp(12), dp(12));
        root.setBackgroundColor(Color.rgb(25, 27, 40));
        setContentView(root);
    }

    private void label(String text, int size) {
        TextView view = new TextView(this);
        view.setTextSize(size);
        view.setTextColor(Color.WHITE);
        view.setText(text);
        view.setPadding(0, 0, 0, dp(10));
        root.addView(view, new LinearLayout.LayoutParams(-1, -2));
    }

    private void button(String label, Runnable click) {
        Button button = new Button(this);
        button.setAllCaps(false);
        button.setText(label);
        button.setOnClickListener(view -> click.run());
        root.addView(button, new LinearLayout.LayoutParams(-1, -2));
    }

    private void chooser() {
        resetLayout();
        label("Pengujian pemutar resmi YouTube", 20);
        label("Jika kamu memilih video, pemutar YouTube akan terhubung ke Google dan menerima data seperti alamat IP. Video tetap di layar ini. Tekan tombol Putar bawaan YouTube untuk mulai. Tidak ada unduhan atau pemutaran di latar belakang.", 15);
        button("Kebijakan Privasi Google", () -> {
            try {
                startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW,
                        android.net.Uri.parse("https://policies.google.com/privacy")));
            } catch (android.content.ActivityNotFoundException noBrowser) {
                android.widget.Toast.makeText(this, "Tidak ada browser untuk membuka kebijakan.", android.widget.Toast.LENGTH_SHORT).show();
            }
        });
        button("Muat pemutar YouTube: contoh resmi", () -> showPlayer(CONTROL, "Contoh resmi IFrame API"));
        button("Muat pemutar YouTube: Tabola Bale", () -> showPlayer(TABOLA, "Tabola Bale · SILET OPEN UP · video resmi, bukan remix"));
        Log.i(TAG, "chooser (no WebView, no request)");
    }

    private void showPlayer(String id, String title) {
        if (!CONTROL.equals(id) && !TABOLA.equals(id)) return;
        stopPlayer("new selection");
        resetLayout();
        label(title, 17);
        final WebView view = new WebView(this);
        if (getResources().getConfiguration().screenWidthDp - 24 < 200) {
            label("Layar terlalu sempit untuk menampilkan pemutar YouTube lengkap.", 15);
            button("Kembali", this::chooser);
            view.destroy();
            return;
        }
        view.getSettings().setJavaScriptEnabled(true);
        view.getSettings().setDomStorageEnabled(true);
        view.getSettings().setAllowFileAccess(false);
        view.getSettings().setAllowContentAccess(false);
        view.getSettings().setMediaPlaybackRequiresUserGesture(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(view, false);
        view.setWebViewClient(new WebViewClient() {
            @Override public void onReceivedError(WebView web, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) Log.w(TAG, "web load error code=" + error.getErrorCode());
            }
        });
        playerView = view;
        currentId = id;
        root.addView(view, new LinearLayout.LayoutParams(-1, dp(248)));
        button("Tutup pemutar", () -> { stopPlayer("close"); chooser(); });
        final String origin = "https://" + getPackageName();
        Log.i(TAG, "load id=" + id + " origin=" + origin);
        view.addOnLayoutChangeListener((which, left, top, right, bottom, ol, ot, or, ob) -> {
            int[] at = new int[2];
            view.getLocationOnScreen(at);
            Log.i(TAG, "bounds id=" + id + " x=" + at[0] + " y=" + at[1]
                    + " w=" + view.getWidth() + " h=" + view.getHeight());
        });
        view.loadDataWithBaseURL(origin + "/", html(id, origin), "text/html", "UTF-8", null);
        app.postDelayed(report, 800);
    }

    @Override protected void onPause() {
        boolean hadPlayer = playerView != null;
        stopPlayer("screen not foreground");
        if (hadPlayer) chooser();
        super.onPause();
    }

    @Override protected void onDestroy() {
        stopPlayer("destroy");
        super.onDestroy();
    }

    @Override public void onBackPressed() {
        if (playerView == null) super.onBackPressed();
        else { stopPlayer("back"); chooser(); }
    }

    private void stopPlayer(String reason) {
        app.removeCallbacks(report);
        WebView old = playerView;
        playerView = null;
        String oldId = currentId;
        currentId = "";
        if (old == null) return;
        old.onPause();
        old.stopLoading();
        if (old.getParent() instanceof ViewGroup) ((ViewGroup) old.getParent()).removeView(old);
        old.destroy();
        Log.i(TAG, "destroyed id=" + oldId + " reason=" + reason);
    }

    private static String html(String video, String origin) {
        return String.format(java.util.Locale.ROOT, """
                <!doctype html><html lang="id"><head><meta charset="utf-8">
                <meta name="viewport" content="width=device-width, initial-scale=1">
                <meta name="referrer" content="strict-origin-when-cross-origin">
                <style>html,body{height:100%%;width:100%%;margin:0;background:#111}
                iframe{display:block;border:0;height:100%%;width:100%%}</style></head><body>
                <div id="player"></div>
                <script>
                let player=null, ready=false, error=0;
                window.onYouTubeIframeAPIReady=function() {
                  player = new YT.Player('player', {height:'100%%',width:'100%%',videoId:'%s',
                    playerVars:{origin:'%s',autoplay:0,controls:1,playsinline:1},
                    events:{onReady:()=>{ready=true},onError:(e)=>{error=Number(e.data)||-1}}
                  });
                };
                window.qaSample=function() {
                  let width=0,height=0,state=-9,ms=0,durationMs=0,id='';
                  try {
                    let b=player.getIframe().getBoundingClientRect();
                    width=Math.round(b.width);height=Math.round(b.height);
                    if(ready) {
                      state=player.getPlayerState();
                      ms=Math.round(player.getCurrentTime()*1000);
                      durationMs=Math.round(player.getDuration()*1000);
                      let url=new URL(player.getVideoUrl());
                      id=url.searchParams.get('v')||'';
                    }
                  } catch (_) {}
                  return {ready,error,width,height,state,ms,durationMs,id};
                };
                </script><script src="https://www.youtube.com/iframe_api"></script>
                </body></html>
                """, video, origin);
    }
}
