package app.aryanzz.music;
import android.app.KeyguardManager;
import android.content.*;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.*;
import android.widget.*;
import androidx.media3.common.Player;
import androidx.media3.common.MediaMetadata;

/** Explicitly enabled system overlay for the active native player. */
final class VeloraSystemIsland {
    static final String ENABLED="velora_system_island", PAUSED="velora_system_island_paused";
    private final Context context;private final WindowManager windows;
    private LinearLayout view;private TextView title,play;
    VeloraSystemIsland(Context context){this.context=context;windows=(WindowManager)context.getSystemService(Context.WINDOW_SERVICE);}
    private int dp(int value){return Math.round(value*context.getResources().getDisplayMetrics().density);}
    private boolean allowed(Player player){
        if(Build.VERSION.SDK_INT<26||windows==null||player==null||player.getCurrentMediaItem()==null||!Settings.canDrawOverlays(context)||VeloraApplication.isVisible()||VeloraMusicWidget.pinEnabled(context))return false;
        SharedPreferences p=VeloraMusicAlarm.prefs(context);
        if(!p.getBoolean(ENABLED,false)||(!player.getPlayWhenReady()&&!p.getBoolean(PAUSED,false))||player.getPlaybackState()==Player.STATE_ENDED)return false;
        KeyguardManager key=(KeyguardManager)context.getSystemService(Context.KEYGUARD_SERVICE);
        PowerManager power=(PowerManager)context.getSystemService(Context.POWER_SERVICE);
        return key!=null&&!key.isKeyguardLocked()&&power!=null&&power.isInteractive();
    }
    private TextView control(String glyph,String description,Runnable action){
        TextView t=new TextView(context);t.setText(glyph);t.setTextSize(18);t.setTextColor(Color.WHITE);t.setGravity(Gravity.CENTER);t.setContentDescription(description);t.setOnClickListener(v->action.run());
        return t;
    }
    void refresh(Player player){
        if(!allowed(player)){hide();return;}
        if(view==null){
            LinearLayout layout=new LinearLayout(context);layout.setOrientation(LinearLayout.HORIZONTAL);layout.setGravity(Gravity.CENTER_VERTICAL);layout.setPadding(dp(12),dp(2),dp(2),dp(2));
            GradientDrawable bg=new GradientDrawable();bg.setColor(Color.rgb(22,22,25));bg.setCornerRadius(dp(28));layout.setBackground(bg);
            title=new TextView(context);title.setTextColor(Color.WHITE);title.setTextSize(12);title.setSingleLine(true);title.setEllipsize(android.text.TextUtils.TruncateAt.END);
            title.setOnClickListener(v->{try{context.startActivity(new Intent(context,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP));}catch(Exception ignored){}});
            layout.addView(title,new LinearLayout.LayoutParams(0,dp(48),1));title.setGravity(Gravity.CENTER_VERTICAL);
            play=control("▶","Putar",()->{if(allowed(player)&&player.isCommandAvailable(Player.COMMAND_PLAY_PAUSE)){if(player.getPlayWhenReady())player.pause();else player.play();}});
            layout.addView(play,new LinearLayout.LayoutParams(dp(48),dp(48)));
            layout.addView(control("»","Lagu berikutnya",()->{if(allowed(player)&&player.isCommandAvailable(Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM))player.seekToNextMediaItem();}),new LinearLayout.LayoutParams(dp(48),dp(48)));
            layout.addView(control("×","Nonaktifkan Dynamic Island",()->{VeloraMusicAlarm.prefs(context).edit().putBoolean(ENABLED,false).apply();hide();}),new LinearLayout.LayoutParams(dp(48),dp(48)));
            int width=Math.min(dp(340),Math.max(dp(180),context.getResources().getDisplayMetrics().widthPixels-dp(24)));
            WindowManager.LayoutParams params=new WindowManager.LayoutParams(width,dp(52),WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,PixelFormat.TRANSLUCENT);
            params.gravity=Gravity.TOP|Gravity.CENTER_HORIZONTAL;params.y=dp(12);
            try{windows.addView(layout,params);view=layout;}catch(RuntimeException denied){view=null;title=null;play=null;return;}
        }
        MediaMetadata metadata=player.getMediaMetadata();
        String label=metadata.title==null?"Velora":metadata.title.toString();
        if(!label.contentEquals(title.getText()))title.setText(label);
        boolean playing=player.getPlayWhenReady();String glyph=playing?"Ⅱ":"▶";
        if(!glyph.contentEquals(play.getText())){play.setText(glyph);play.setContentDescription(playing?"Jeda":"Putar");}
    }
    void hide(){
        if(view!=null){try{windows.removeViewImmediate(view);}catch(RuntimeException ignored){}}
        view=null;title=null;play=null;
    }
}
