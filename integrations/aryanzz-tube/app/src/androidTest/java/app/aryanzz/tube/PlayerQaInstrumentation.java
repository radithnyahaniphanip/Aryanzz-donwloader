package app.aryanzz.tube;
import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.TextView;
import androidx.media3.ui.PlayerView;
import androidx.media3.common.Player;

// Separate QA APK only. Production activities remain non-exported.
public final class PlayerQaInstrumentation extends Instrumentation {
    @Override public void onCreate(Bundle args) { super.onCreate(args); start(); }
    @Override public void onStart() {
        Bundle result = new Bundle();
        try {
            nativePlayer();
            officialPlayer();
            result.putString("stream", "\nARYANZZ_PLAYER_QA_PASS\n");
            finish(Activity.RESULT_OK, result);
        } catch (Throwable e) {
            result.putString("stream", "\nARYANZZ_PLAYER_QA_FAIL: " + e + "\n");
            finish(Activity.RESULT_CANCELED, result);
        }
    }
    private Activity launch(Intent intent) {
        Activity a = startActivitySync(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        waitForIdleSync(); return a;
    }
    private void close(Activity a) { runOnMainSync(a::finish); waitForIdleSync(); }
    private static <T extends View> T visible(View v, Class<T> type) {
        if (v.isShown() && type.isInstance(v)) return type.cast(v);
        if (v instanceof ViewGroup) {
            ViewGroup group = (ViewGroup)v;
            for (int i=0;i<group.getChildCount();i++) {
                T child = visible(group.getChildAt(i),type);
                if (child!=null) return child;
            }
        }
        return null;
    }
    private static boolean textShown(View v,String text) {
        if (!v.isShown()) return false;
        if(v instanceof TextView && text.equals(((TextView)v).getText().toString())) return true;
        if(v instanceof ViewGroup) {
            ViewGroup group=(ViewGroup)v;
            for(int i=0;i<group.getChildCount();i++) if(textShown(group.getChildAt(i),text)) return true;
        }
        return false;
    }
    private void nativePlayer() {
        Activity a=launch(new Intent(getTargetContext(),AnimePlayerActivity.class)
          .putExtra("stream_url","https://raw.githubusercontent.com/radithnyahaniphanip/Aryanzz-donwloader/941e2972919d0a6c82ad93891f8d56c7bbfb1169/tests/fixtures/native-player-sample.mp4")
          .putExtra("video_title","Native player QA").putExtra("mime_type","video/mp4"));
        try {
            long deadline=SystemClock.elapsedRealtime()+75000;
            boolean[] playing={false};
            String[] diagnostic={"PlayerView not found"};
            boolean[] fatal={false};
            while(SystemClock.elapsedRealtime()<deadline) {
                runOnMainSync(()->{
                    PlayerView pv=visible(a.getWindow().getDecorView(),PlayerView.class);
                    Player p=pv==null?null:pv.getPlayer();
                    playing[0]=p!=null && p.getPlaybackState()==Player.STATE_READY && p.isPlaying() && p.getCurrentPosition()>500 && p.getVideoSize().width>0 && p.getVideoSize().height>0;
                    if(p!=null) {
                        androidx.media3.common.PlaybackException error=p.getPlayerError();
                        fatal[0]=error!=null;
                        diagnostic[0]="state="+p.getPlaybackState()+", playWhenReady="+p.getPlayWhenReady()+", playing="+p.isPlaying()+", position="+p.getCurrentPosition()+", suppression="+p.getPlaybackSuppressionReason()
                            +(error==null?"":", error="+error.getErrorCodeName()+", cause="+String.valueOf(error.getCause()));
                    }
                });
                if(playing[0] || fatal[0]) break;
                SystemClock.sleep(500);
            }
            if(!playing[0]) throw new AssertionError("Native player did not play the public sample: "+diagnostic[0]);
            boolean[] chrome={false};
            runOnMainSync(()->{
                View root=a.getWindow().getDecorView();
                for(String s:new String[]{"Native player QA","Kecepatan","Subtitle","Coba lagi"}) chrome[0]|=textShown(root,s);
            });
            if(chrome[0]) throw new AssertionError("Native player chrome visible");
        } finally {close(a);}
    }
    private void officialPlayer() {
        Activity a=launch(new Intent(getTargetContext(),PlayerActivity.class)
          .putExtra("video_id","M7lc1UVf-VE").putExtra("video_title","Official player QA").putExtra("video_channel","YouTube"));
        try {
            SystemClock.sleep(7000);
            boolean[] ok={false};
            runOnMainSync(()->{
                View root=a.getWindow().getDecorView();
                ok[0]=!a.isFinishing() && visible(root,WebView.class)!=null;
                for(String s:new String[]{"Official player QA","Mini player","Kualitas","Catatan pribadi"}) ok[0]&=!textShown(root,s);
            });
            if(!ok[0]) throw new AssertionError("Official player WebView did not open cleanly");
        } finally {close(a);}
    }
}
