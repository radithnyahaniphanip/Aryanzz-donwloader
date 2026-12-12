package app.aryanzz.music;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.ComponentName;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import androidx.media3.common.MediaItem;
import androidx.media3.common.Player;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import com.google.common.util.concurrent.ListenableFuture;
import java.util.*;

/** Exact alarm callback. Never bypass the app PIN or start an online stream. */
public final class VeloraMusicAlarmReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context,Intent intent){
        if(!BuildConfig.VELORA_LIRAVA_PREVIEW||intent==null)return;
        Context app=context.getApplicationContext();
        SharedPreferences p=VeloraMusicAlarm.prefs(app);
        if(!VeloraMusicAlarm.ACTION.equals(intent.getAction())){
            VeloraMusicAlarm.schedule(app);return;
        }
        long expected=p.getLong(VeloraMusicAlarm.NEXT,0),now=System.currentTimeMillis();
        if(!p.getBoolean(VeloraMusicAlarm.ENABLED,false)||expected<=0||now<expected||now-expected>120000L){VeloraMusicAlarm.schedule(app);return;}
        VeloraMusicAlarm.schedule(app);
        if(VeloraMusicWidget.pinEnabled(app))return;
        List<MusicTrack> tracks=VeloraMusicAlarm.tracks(app,p.getString(VeloraMusicAlarm.PLAYLIST,""));
        if(tracks.isEmpty())return;
        if(p.getBoolean(VeloraMusicAlarm.RANDOM,false))Collections.shuffle(tracks);
        List<MediaItem> items=new ArrayList<>();for(MusicTrack track:tracks)items.add(track.toMediaItem());
        PendingResult pending=goAsync();
        Handler handler=new Handler(Looper.getMainLooper());
        ListenableFuture<MediaController> future=new MediaController.Builder(app,new SessionToken(app,new ComponentName(app,MusicPlaybackService.class))).buildAsync();
        final boolean[] done={false};
        Runnable finish=()->{if(done[0])return;done[0]=true;MediaController.releaseFuture(future);pending.finish();};
        handler.postDelayed(finish,8500);
        future.addListener(()->{
            if(done[0])return;
            try{
                MediaController c=future.get();
                if(VeloraMusicWidget.pinEnabled(app)){finish.run();return;}
                c.setShuffleModeEnabled(false);c.setRepeatMode(Player.REPEAT_MODE_OFF);
                c.setMediaItems(items,0,0L);c.prepare();c.play();
                handler.postDelayed(finish,1500);
            }catch(Exception denied){finish.run();}
        },command -> handler.post(command));
    }
}
