package app.aryanzz.music;

import android.content.Context;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

import androidx.annotation.Nullable;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.Player;
import androidx.media3.common.audio.AudioProcessor;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.DataSpec;
import androidx.media3.datasource.DefaultDataSource;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.datasource.HttpDataSource;
import androidx.media3.datasource.ResolvingDataSource;
import androidx.media3.exoplayer.DefaultRenderersFactory;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.audio.AudioSink;
import androidx.media3.exoplayer.audio.DefaultAudioSink;
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy;
import androidx.media3.exoplayer.upstream.LoadErrorHandlingPolicy;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;

@UnstableApi
public final class MusicPlaybackService extends MediaSessionService {
    public static final String ACTION_SET_SLEEP_TIMER = "app.aryanzz.music.action.SET_SLEEP_TIMER";
    public static final String ACTION_CANCEL_SLEEP_TIMER = "app.aryanzz.music.action.CANCEL_SLEEP_TIMER";
    public static final String EXTRA_SLEEP_TIMER_DELAY_MS = "sleep_timer_delay_ms";

    private static final class RetryRateLimitedLoadErrorPolicy extends DefaultLoadErrorHandlingPolicy {
        @Override
        public long getRetryDelayMsFor(LoadErrorHandlingPolicy.LoadErrorInfo loadErrorInfo) {
            Throwable cause = loadErrorInfo.exception;
            while (cause != null) {
                if (cause instanceof HttpDataSource.InvalidResponseCodeException) {
                    int code = ((HttpDataSource.InvalidResponseCodeException) cause).responseCode;
                    if (code == 429 || code == 503) {
                        if (loadErrorInfo.errorCount > 4) return C.TIME_UNSET;
                        long delay = 1500L << Math.max(0, loadErrorInfo.errorCount - 1);
                        return Math.min(delay, 12000L);
                    }
                }
                cause = cause.getCause();
            }
            return super.getRetryDelayMsFor(loadErrorInfo);
        }

        @Override
        public int getMinimumLoadableRetryCount(int dataType) {
            return Math.max(4, super.getMinimumLoadableRetryCount(dataType));
        }
    }

    private final Handler timerHandler = new Handler(Looper.getMainLooper());
    private final Handler statsHandler = new Handler(Looper.getMainLooper());
    private Runnable sleepTimerRunnable;
    private ExoPlayer player;
    private String statsMediaId = "";
    private MediaItem statsCurrentItem;
    private long statsLastTickElapsedMs = 0L;
    private final Runnable statsTick = new Runnable() {
        @Override public void run() {
            if (player == null || !player.isPlaying()) {
                flushStatsTime();
                return;
            }
            long now = SystemClock.elapsedRealtime();
            long delta = statsLastTickElapsedMs > 0L ? now - statsLastTickElapsedMs : 0L;
            statsLastTickElapsedMs = now;
            if (delta > 0L && statsCurrentItem != null) {
                MusicStatsStore.recordListeningTime(MusicPlaybackService.this, statsCurrentItem, delta);
            }
            statsHandler.postDelayed(this, 5000L);
        }
    };
    private final Player.Listener statsListener = new Player.Listener() {
        @Override public void onMediaItemTransition(MediaItem mediaItem, int reason) {
            if (player != null && player.isPlaying()) {
                boolean repeatedPlay = reason == Player.MEDIA_ITEM_TRANSITION_REASON_REPEAT
                        || reason == Player.MEDIA_ITEM_TRANSITION_REASON_AUTO;
                beginStatsFor(mediaItem, repeatedPlay);
            } else if (mediaItem == null) {
                clearStatsTrack();
            }
        }

        @Override public void onIsPlayingChanged(boolean isPlaying) {
            if (isPlaying) {
                beginStatsFor(player == null ? null : player.getCurrentMediaItem());
                if (statsLastTickElapsedMs == 0L) statsLastTickElapsedMs = SystemClock.elapsedRealtime();
                statsHandler.removeCallbacks(statsTick);
                statsHandler.postDelayed(statsTick, 5000L);
            } else {
                flushStatsTime();
                statsHandler.removeCallbacks(statsTick);
            }
        }

        @Override public void onPlaybackStateChanged(int playbackState) {
            if (playbackState == Player.STATE_ENDED) {
                flushStatsTime();
                statsHandler.removeCallbacks(statsTick);
            }
        }
    };
    private MediaSession mediaSession;
    private static volatile int audioSessionId = 0;

    public static int getAudioSessionId() { return audioSessionId; }

    @Override
    public void onCreate() {
        super.onCreate();

        DefaultHttpDataSource.Factory httpFactory = new DefaultHttpDataSource.Factory()
                .setUserAgent("ARYANZZMusic/1.0 (Android; https://aryanzz-donwloader.aryanz.workers.dev)")
                .setConnectTimeoutMs(12000)
                .setReadTimeoutMs(20000);
        DefaultDataSource.Factory upstream = new DefaultDataSource.Factory(this, httpFactory);
        ResolvingDataSource.Factory resolving = new ResolvingDataSource.Factory(upstream,
                dataSpec -> {
                    String host = dataSpec.uri.getHost();
                    String path = dataSpec.uri.getPath();
                    if ("ccmixter.org".equalsIgnoreCase(host)
                            && path != null && path.startsWith("/content/")) {
                        java.util.Map<String, String> headers =
                                new java.util.HashMap<>(dataSpec.httpRequestHeaders);
                        headers.put("Referer", "https://ccmixter.org/");
                        return dataSpec.buildUpon().setHttpRequestHeaders(headers).build();
                    }
                    return dataSpec;
                });
        DefaultMediaSourceFactory mediaSources = new DefaultMediaSourceFactory(resolving)
                .setLoadErrorHandlingPolicy(new RetryRateLimitedLoadErrorPolicy());
        MusicAudioCaptureProcessor lyricsCapture = new MusicAudioCaptureProcessor();
        DefaultRenderersFactory renderers = new DefaultRenderersFactory(this) {
            @Override
            protected AudioSink buildAudioSink(Context context, boolean enableFloatOutput,
                                               boolean enableAudioTrackPlaybackParams) {
                return new DefaultAudioSink.Builder(context)
                        .setEnableFloatOutput(enableFloatOutput)
                        .setEnableAudioTrackPlaybackParams(enableAudioTrackPlaybackParams)
                        .setAudioProcessors(new AudioProcessor[]{lyricsCapture})
                        .build();
            }
        };
        player = new ExoPlayer.Builder(this, renderers)
                .setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(C.USAGE_MEDIA)
                        .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
                        .build(), true)
                .setHandleAudioBecomingNoisy(true)
                .setMediaSourceFactory(mediaSources)
                .build();
        player.addListener(statsListener);
        audioSessionId = player.getAudioSessionId();
        mediaSession = new MediaSession.Builder(this, player).build();
    }

    @Override
    public int onStartCommand(@Nullable Intent intent, int flags, int startId) {
        int result = super.onStartCommand(intent, flags, startId);
        if (intent == null || intent.getAction() == null) return result;
        if (ACTION_SET_SLEEP_TIMER.equals(intent.getAction())) {
            scheduleSleepTimer(intent.getLongExtra(EXTRA_SLEEP_TIMER_DELAY_MS, 0L));
        } else if (ACTION_CANCEL_SLEEP_TIMER.equals(intent.getAction())) {
            cancelSleepTimer();
        }
        return result;
    }

    private void beginStatsFor(MediaItem item) {
        beginStatsFor(item, false);
    }

    private void beginStatsFor(MediaItem item, boolean forceNewPlay) {
        if (item == null) {
            clearStatsTrack();
            return;
        }
        String id = item.mediaId == null ? "" : item.mediaId.trim();
        if (id.isEmpty()) id = String.valueOf(item.mediaMetadata.title) + "|" + item.mediaMetadata.artist;
        if (id.equals(statsMediaId) && !forceNewPlay) {
            if (statsLastTickElapsedMs == 0L) statsLastTickElapsedMs = SystemClock.elapsedRealtime();
            return;
        }
        flushStatsTime();
        statsMediaId = id;
        statsCurrentItem = item;
        MusicStatsStore.recordPlayStarted(this, item);
        statsLastTickElapsedMs = SystemClock.elapsedRealtime();
    }

    private void flushStatsTime() {
        if (statsCurrentItem != null && statsLastTickElapsedMs > 0L) {
            long delta = SystemClock.elapsedRealtime() - statsLastTickElapsedMs;
            if (delta > 0L) {
                MusicStatsStore.recordListeningTime(this, statsCurrentItem, delta);
            }
        }
        statsLastTickElapsedMs = 0L;
    }

    private void clearStatsTrack() {
        flushStatsTime();
        statsMediaId = "";
        statsCurrentItem = null;
    }

    private void scheduleSleepTimer(long delayMs) {
        cancelSleepTimer();
        if (delayMs <= 0L) return;
        sleepTimerRunnable = () -> {
            if (player != null) player.pause();
            sleepTimerRunnable = null;
        };
        timerHandler.postDelayed(sleepTimerRunnable, Math.min(delayMs, 24L * 60L * 60L * 1000L));
    }

    private void cancelSleepTimer() {
        if (sleepTimerRunnable != null) timerHandler.removeCallbacks(sleepTimerRunnable);
        sleepTimerRunnable = null;
    }

    @Nullable
    @Override
    public MediaSession onGetSession(MediaSession.ControllerInfo controllerInfo) {
        return mediaSession;
    }

    @Override
    public void onDestroy() {
        cancelSleepTimer();
        flushStatsTime();
        statsHandler.removeCallbacksAndMessages(null);
        timerHandler.removeCallbacksAndMessages(null);
        if (player != null) player.removeListener(statsListener);
        MusicAudioCaptureProcessor.resetCaptureWindow();
        audioSessionId = 0;
        if (mediaSession != null) {
            mediaSession.release();
            mediaSession = null;
        }
        if (player != null) {
            player.release();
            player = null;
        }
        super.onDestroy();
    }
}
