package app.aryanzz.music;

import androidx.annotation.Nullable;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;

public final class MusicPlaybackService extends MediaSessionService {
    private ExoPlayer player;
    private MediaSession mediaSession;
    private static volatile int audioSessionId = 0;

    public static int getAudioSessionId() { return audioSessionId; }

    @Override
    public void onCreate() {
        super.onCreate();
        player = new ExoPlayer.Builder(this).build();
        audioSessionId = player.getAudioSessionId();
        mediaSession = new MediaSession.Builder(this, player).build();
    }

    @Nullable
    @Override
    public MediaSession onGetSession(MediaSession.ControllerInfo controllerInfo) {
        return mediaSession;
    }

    @Override
    public void onDestroy() {
        audioSessionId = 0;
        if (mediaSession != null) mediaSession.release();
        if (player != null) player.release();
        super.onDestroy();
    }
}
