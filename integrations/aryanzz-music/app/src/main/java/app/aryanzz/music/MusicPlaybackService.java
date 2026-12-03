package app.aryanzz.music;

import android.net.Uri;

import androidx.annotation.Nullable;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.DataSpec;
import androidx.media3.datasource.DefaultDataSource;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.datasource.ResolvingDataSource;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

@UnstableApi
public final class MusicPlaybackService extends MediaSessionService {
    private ExoPlayer player;
    private MediaSession mediaSession;
    private static volatile int audioSessionId = 0;

    public static int getAudioSessionId() { return audioSessionId; }

    @Override
    public void onCreate() {
        super.onCreate();

        DefaultHttpDataSource.Factory httpFactory = new DefaultHttpDataSource.Factory()
                .setUserAgent("ARYANZZMusic/1.0 (Android music player)")
                .setConnectTimeoutMs(12000)
                .setReadTimeoutMs(20000);
        DefaultDataSource.Factory upstream = new DefaultDataSource.Factory(this, httpFactory);
        ResolvingDataSource.Resolver resolver = new ResolvingDataSource.Resolver() {
            @Override
            public DataSpec resolveDataSpec(DataSpec dataSpec) throws IOException {
                Uri uri = dataSpec.uri;
                if (!"aryanzz-ytmusic".equals(uri.getScheme())) return dataSpec;

                String videoId = uri.getLastPathSegment();
                YouTubeMusicSource.ResolvedStream stream = YouTubeMusicSource.resolveStream(videoId);
                Map<String, String> headers = new HashMap<>(dataSpec.httpRequestHeaders);
                headers.put("User-Agent", stream.userAgent);
                headers.put("Referer", "https://music.youtube.com/");
                headers.put("Origin", "https://music.youtube.com");
                return dataSpec.buildUpon()
                        .setUri(Uri.parse(stream.url))
                        .setHttpRequestHeaders(headers)
                        .build();
            }
        };

        ResolvingDataSource.Factory resolved =
                new ResolvingDataSource.Factory(upstream, resolver);
        player = new ExoPlayer.Builder(this)
                .setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(C.USAGE_MEDIA)
                        .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
                        .build(), true)
                .setHandleAudioBecomingNoisy(true)
                .setMediaSourceFactory(new DefaultMediaSourceFactory(resolved))
                .build();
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
