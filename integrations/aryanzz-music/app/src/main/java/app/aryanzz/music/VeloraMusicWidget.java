package app.aryanzz.music;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import androidx.media3.common.Player;
import androidx.media3.common.MediaMetadata;

/** Home-screen controls for the existing native player; no second playback engine. */
public final class VeloraMusicWidget extends AppWidgetProvider {
    static final String PREVIOUS = "app.aryanzz.music.widget.PREVIOUS";
    static final String TOGGLE = "app.aryanzz.music.widget.TOGGLE";
    static final String NEXT = "app.aryanzz.music.widget.NEXT";
    static final String PREFS = "aryanzz_music_local_v1";

    static boolean pinEnabled(Context context) {
        SharedPreferences p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return !p.getString("app_pin_hash", "").isEmpty();
    }

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        refresh(context);
    }

    @Override public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (!BuildConfig.VELORA_LIRAVA_PREVIEW || intent == null || pinEnabled(context)) return;
        String action = intent.getAction();
        if (PREVIOUS.equals(action) || TOGGLE.equals(action) || NEXT.equals(action)) {
            MusicPlaybackService.handleWidgetAction(action);
            refresh(context);
        }
    }

    static void refresh(Context context) {
        if (!BuildConfig.VELORA_LIRAVA_PREVIEW) return;
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, VeloraMusicWidget.class));
        if (ids.length == 0) return;
        boolean locked = pinEnabled(context);
        Player player = locked ? null : MusicPlaybackService.widgetPlayer();
        boolean ready = player != null && player.getCurrentMediaItem() != null;
        MediaMetadata metadata = ready ? player.getMediaMetadata() : null;
        boolean playing = ready && player.getPlayWhenReady() && player.getPlaybackState() != Player.STATE_ENDED;
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.velora_music_widget);
        views.setTextViewText(R.id.widget_title, metadata != null && metadata.title != null ? metadata.title : "Velora");
        views.setTextViewText(R.id.widget_artist, locked ? "Buka aplikasi dengan PIN" :
                metadata != null && metadata.artist != null ? metadata.artist : "Buka pemutar");
        views.setTextViewText(R.id.widget_play, playing ? "Ⅱ" : "▶");
        views.setContentDescription(R.id.widget_play, playing ? "Jeda" : "Putar");
        PendingIntent open = PendingIntent.getActivity(context, 0,
                new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_title, open);
        views.setOnClickPendingIntent(R.id.widget_artist, open);
        int[] controls = {R.id.widget_prev, R.id.widget_play, R.id.widget_next};
        String[] actions = {PREVIOUS, TOGGLE, NEXT};
        for (int i = 0; i < controls.length; i++) {
            PendingIntent control = ready ? PendingIntent.getBroadcast(context, i + 1,
                    new Intent(context, VeloraMusicWidget.class).setAction(actions[i]),
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE) : open;
            views.setOnClickPendingIntent(controls[i], control);
        }
        manager.updateAppWidget(ids, views);
    }
}
