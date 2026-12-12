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
import androidx.media3.exoplayer.source.ShuffleOrder;
import androidx.media3.exoplayer.audio.AudioSink;
import androidx.media3.exoplayer.audio.DefaultAudioSink;
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy;
import androidx.media3.exoplayer.upstream.LoadErrorHandlingPolicy;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaLibraryService;

@UnstableApi
public final class MusicPlaybackService extends MediaLibraryService {
    public static final String ACTION_SET_SLEEP_TIMER = "app.aryanzz.music.action.SET_SLEEP_TIMER";
    public static final String ACTION_CANCEL_SLEEP_TIMER = "app.aryanzz.music.action.CANCEL_SLEEP_TIMER";
    public static final String EXTRA_SLEEP_TIMER_DELAY_MS = "sleep_timer_delay_ms";
    public static final String EXTRA_SLEEP_TIMER_FADE_OUT_MS = "sleep_timer_fade_out_ms";
    public static final String EXTRA_SLEEP_TIMER_END_OF_TRACK = "sleep_timer_end_of_track";
    public static final String ACTION_SET_SKIP_SILENCE = "app.aryanzz.music.action.SET_SKIP_SILENCE";
    public static final String EXTRA_SKIP_SILENCE_ENABLED = "skip_silence_enabled";
    public static final String ACTION_SET_SHUFFLE_ORDER = "app.aryanzz.music.action.SET_SHUFFLE_ORDER";
    public static final String EXTRA_SHUFFLE_ORDER = "shuffle_order";
    public static final String EXTRA_SHUFFLE_SEED = "shuffle_seed";
    private static final String PREFS = "aryanzz_music_local_v1";

    private static final class RetryRateLimitedLoadErrorPolicy extends DefaultLoadErrorHandlingPolicy {
        @Override
        public long getRetryDelayMsFor(LoadErrorHandlingPolicy.LoadErrorInfo loadErrorInfo) {
            Throwable cause = loadErrorInfo.exception;
            while (cause != null) {
                if (cause instanceof HttpDataSource.InvalidResponseCodeException) {
                    int code = ((HttpDataSource.InvalidResponseCodeException) cause).responseCode;
                    if (BuildConfig.VELORA_LIRAVA_PREVIEW) {
                        long retry = VeloraStreamRetry.httpDelay(code, loadErrorInfo.errorCount);
                        return retry < 0 ? C.TIME_UNSET : retry;
                    }
                    if (code == 429 || code == 503) {
                        if (loadErrorInfo.errorCount > 4) return C.TIME_UNSET;
                        long delay = 1500L << Math.max(0, loadErrorInfo.errorCount - 1);
                        return Math.min(delay, 12000L);
                    }
                }
                cause = cause.getCause();
            }
            if (BuildConfig.VELORA_LIRAVA_PREVIEW) {
                // Retry only transient network transport failures; parser, permission and codec errors are terminal.
                for (Throwable error = loadErrorInfo.exception; error != null; error = error.getCause()) {
                    if (error instanceof java.net.SocketTimeoutException || error instanceof java.net.ConnectException
                            || error instanceof java.net.UnknownHostException || error instanceof java.net.SocketException) {
                        long retry = VeloraStreamRetry.transportDelay(loadErrorInfo.errorCount);
                        return retry < 0 ? C.TIME_UNSET : retry;
                    }
                }
                if (loadErrorInfo.errorCount > 4) return C.TIME_UNSET;
            }
            return super.getRetryDelayMsFor(loadErrorInfo);
        }

        @Override
        public int getMinimumLoadableRetryCount(int dataType) {
            return Math.max(4, super.getMinimumLoadableRetryCount(dataType));
        }
    }

    // Activity and service are in the same process. One immutable snapshot prevents
    // the UI from manufacturing a second, drifting sleep timer of its own.
    static final class SleepTimerStatus {
        final long deadlineMs;
        final boolean endOfTrack;
        final boolean fading;

        private SleepTimerStatus(long deadlineMs, boolean endOfTrack, boolean fading) {
            this.deadlineMs = deadlineMs;
            this.endOfTrack = endOfTrack;
            this.fading = fading;
        }

        long remainingMillis() {
            long now = fading ? SystemClock.elapsedRealtime() : SystemClock.uptimeMillis();
            return Math.max(0L, deadlineMs - now);
        }
    }

    private static final SleepTimerStatus TIMER_OFF = new SleepTimerStatus(0L, false, false);
    private static volatile SleepTimerStatus timerStatus = TIMER_OFF;

    static SleepTimerStatus getSleepTimerStatus() {
        return timerStatus;
    }

    private final Handler timerHandler = new Handler(Looper.getMainLooper());
    private final Handler statsHandler = new Handler(Looper.getMainLooper());
    private final Runnable weeklySleepCheck = new Runnable() {
        @Override public void run() {
            if (player == null) return;
            android.content.SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
            java.util.Calendar now = java.util.Calendar.getInstance();
            if (player.getPlayWhenReady() && player.getCurrentMediaItem() != null
                    && VeloraWeeklySleep.due(now,p.getInt(VeloraWeeklySleep.MINUTE,-1),
                            p.getInt(VeloraWeeklySleep.DAYS,0),p.getString(VeloraWeeklySleep.LAST,""))) {
                p.edit().putString(VeloraWeeklySleep.LAST,VeloraWeeklySleep.dayKey(now)).apply();
                finishSleepTimer();
            }
            timerHandler.postDelayed(this,15000L);
        }
    };
    private Runnable sleepTimerRunnable;
    private Runnable sleepFadeRunnable;
    private boolean sleepUntilCurrentTrackEnds;
    private boolean sleepFadeActive;
    private long sleepFadeStartedAtMs;
    private long sleepFadeDurationMs;
    private float sleepFadeStartVolume = 1f;
    private final Player.Listener sleepTimerListener = new Player.Listener() {
        @Override public void onPlayWhenReadyChanged(boolean playWhenReady, int reason) {
            if (sleepUntilCurrentTrackEnds && !playWhenReady
                    && reason == Player.PLAY_WHEN_READY_CHANGE_REASON_END_OF_MEDIA_ITEM) {
                // ExoPlayer already paused at the boundary, before selecting the next item.
                // Clear the one-shot timer so an explicit play can advance normally.
                cancelSleepTimer();
            }
        }

        @Override public void onPlaybackStateChanged(int playbackState) {
            if (sleepUntilCurrentTrackEnds && playbackState == Player.STATE_ENDED) {
                finishSleepTimer();
            }
        }
    };
    private static MusicPlaybackService liveWidgetService;
    private VeloraSystemIsland systemIsland;
    private final Runnable islandTick = new Runnable(){
        @Override public void run(){
            if(systemIsland==null)return;
            systemIsland.refresh(player);
            if(getSharedPreferences(PREFS,MODE_PRIVATE).getBoolean(VeloraSystemIsland.ENABLED,false))timerHandler.postDelayed(this,1000);
        }
    };
    private void refreshSystemIsland(){
        if(systemIsland==null)return;
        timerHandler.removeCallbacks(islandTick);islandTick.run();
    }
    private final android.content.SharedPreferences.OnSharedPreferenceChangeListener widgetPrefs =
            (prefs, key) -> {
                if ("app_pin_hash".equals(key)) VeloraMusicWidget.refresh(this);
                if ("app_pin_hash".equals(key)||VeloraSystemIsland.ENABLED.equals(key)||VeloraSystemIsland.PAUSED.equals(key))refreshSystemIsland();
            };
    private final Player.Listener widgetListener = new Player.Listener() {
        @Override public void onEvents(Player player, Player.Events events) {
            VeloraMusicWidget.refresh(MusicPlaybackService.this);
            refreshSystemIsland();
        }
    };
    static Player widgetPlayer() {
        return liveWidgetService == null ? null : liveWidgetService.player;
    }
    static void handleWidgetAction(String action) {
        MusicPlaybackService service = liveWidgetService;
        if (service == null || VeloraMusicWidget.pinEnabled(service)) return;
        Player p = service.player;
        if (p == null || p.getCurrentMediaItem() == null) return;
        if (VeloraMusicWidget.PREVIOUS.equals(action) && p.isCommandAvailable(Player.COMMAND_SEEK_TO_PREVIOUS))
            p.seekToPrevious();
        else if (VeloraMusicWidget.NEXT.equals(action) && p.isCommandAvailable(Player.COMMAND_SEEK_TO_NEXT))
            p.seekToNext();
        else if (VeloraMusicWidget.TOGGLE.equals(action) && p.isCommandAvailable(Player.COMMAND_PLAY_PAUSE)) {
            if (p.getPlayWhenReady() && p.getPlaybackState() != Player.STATE_ENDED) p.pause();
            else {
                if (p.getPlaybackState() == Player.STATE_ENDED) p.seekToDefaultPosition();
                p.play();
            }
        }
    }
    private ExoPlayer player;
    private VeloraDspProcessor veloraDsp;
    private VeloraNativeCrossfade nativeCrossfade;
    private String statsMediaId = "";
    private MediaItem statsCurrentItem;
    private long scrobbleStartWall,scrobbleDuration,scrobbleListened;
    private boolean scrobbleRecorded,scrobbleConsentAtStart;
    private void startScrobble(MediaItem item){
        scrobbleStartWall=System.currentTimeMillis();scrobbleListened=0;
        scrobbleDuration=player==null?0:player.getDuration();scrobbleRecorded=false;
        scrobbleConsentAtStart=BuildConfig.VELORA_LIRAVA_PREVIEW&&VeloraScrobbleOutbox.enabled(this)
                &&item!=null&&VeloraScrobblePolicy.allowedSource(item.mediaId);
    }
    private void addScrobbleTime(long elapsed){
        if(!scrobbleConsentAtStart||scrobbleRecorded||statsCurrentItem==null)return;
        if(!VeloraScrobbleOutbox.enabled(this)){scrobbleConsentAtStart=false;return;}
        if(player!=null&&player.getCurrentMediaItem()!=null&&statsCurrentItem.mediaId.equals(player.getCurrentMediaItem().mediaId)){
            long duration=player.getDuration();
            if(duration>0)scrobbleDuration=duration;
        }
        scrobbleListened=VeloraScrobblePolicy.add(scrobbleListened,elapsed);
        if(scrobbleListened>=VeloraScrobblePolicy.threshold(scrobbleDuration)){
            scrobbleRecorded=true;
            if(VeloraScrobbleOutbox.enqueue(this,statsCurrentItem,scrobbleStartWall,scrobbleDuration))
                VeloraLastFmSync.request(this,false);
        }
    }
    private long lastPodcastProgressWrite = 0L;
    private void savePodcastProgress(boolean force) {
        if (!BuildConfig.VELORA_LIRAVA_PREVIEW || player == null || player.getCurrentMediaItem() == null) return;
        MediaItem item = player.getCurrentMediaItem();
        if (!item.mediaId.startsWith("podcast:")) return;
        long now = SystemClock.elapsedRealtime();
        if (!force && now - lastPodcastProgressWrite < 15000L) return;
        lastPodcastProgressWrite = now;
        PodcastStore.saveProgress(this,item.mediaId,player.getPlaybackState()==Player.STATE_ENDED?0L:player.getCurrentPosition(),player.getDuration());
    }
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
                addScrobbleTime(delta);
            }
            savePodcastProgress(false);
            if(BuildConfig.VELORA_LIRAVA_PREVIEW)VeloraLastFmSync.request(MusicPlaybackService.this,false);
            statsHandler.postDelayed(this, 5000L);
        }
    };
    private final Player.Listener statsListener = new Player.Listener() {
        @Override public void onPositionDiscontinuity(Player.PositionInfo oldPosition, Player.PositionInfo newPosition, int reason) {
            if (!BuildConfig.VELORA_LIRAVA_PREVIEW || oldPosition.mediaItem == null) return;
            String oldId=oldPosition.mediaItem.mediaId;
            if (!oldId.startsWith("podcast:")) return;
            if (newPosition.mediaItem == null || !oldId.equals(newPosition.mediaItem.mediaId)) {
                PodcastStore.saveProgress(MusicPlaybackService.this,oldId,reason==Player.DISCONTINUITY_REASON_AUTO_TRANSITION?0L:oldPosition.positionMs,0L);
            } else savePodcastProgress(true);
        }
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
                savePodcastProgress(true);
                flushStatsTime();
                statsHandler.removeCallbacks(statsTick);
            }
        }

        @Override public void onPlaybackStateChanged(int playbackState) {
            if (playbackState == Player.STATE_ENDED) {
                savePodcastProgress(true);
                flushStatsTime();
                statsHandler.removeCallbacks(statsTick);
            }
        }
    };
    private MediaLibrarySession mediaSession;
    private static volatile int audioSessionId = 0;

    public static int getAudioSessionId() { return audioSessionId; }

    @Override
    public void onCreate() {
        super.onCreate();

        DefaultHttpDataSource.Factory httpFactory = new DefaultHttpDataSource.Factory()
                .setUserAgent("Auralys/1.0 (Android; https://aryanzz-donwloader.aryanz.workers.dev)")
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
        if (BuildConfig.VELORA_LIRAVA_PREVIEW) veloraDsp = new VeloraDspProcessor(this);
        DefaultRenderersFactory renderers = new DefaultRenderersFactory(this) {
            @Override
            protected AudioSink buildAudioSink(Context context, boolean enableFloatOutput,
                                               boolean enableAudioTrackPlaybackParams) {
                return new DefaultAudioSink.Builder(context)
                        .setEnableFloatOutput(enableFloatOutput)
                        .setEnableAudioTrackPlaybackParams(enableAudioTrackPlaybackParams)
                        .setAudioProcessors(veloraDsp == null ? new AudioProcessor[]{lyricsCapture}
                                : new AudioProcessor[]{lyricsCapture,veloraDsp})
                        .build();
            }
        };
        ExoPlayer.Builder playerBuilder = new ExoPlayer.Builder(this, renderers);
        if (BuildConfig.VELORA_LIRAVA_PREVIEW) {
            playerBuilder.setLoadControl(new androidx.media3.exoplayer.DefaultLoadControl.Builder()
                .setBufferDurationsMs(25000, 90000, 1500, 3000)
                .setPrioritizeTimeOverSizeThresholds(true).build());
        }
        player = playerBuilder
                .setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(C.USAGE_MEDIA)
                        .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
                        .build(), true)
                .setHandleAudioBecomingNoisy(true)
                .setMediaSourceFactory(mediaSources)
                .build();
        boolean skipSilenceEnabled = getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean("skip_silence", false);
        player.setSkipSilenceEnabled(skipSilenceEnabled);
        player.addListener(statsListener);
        if(BuildConfig.VELORA_LIRAVA_PREVIEW)nativeCrossfade=new VeloraNativeCrossfade(this,player,getSharedPreferences(PREFS,MODE_PRIVATE),()->timerStatus!=TIMER_OFF||MusicAudioCaptureProcessor.isCaptureSessionActive());
        audioSessionId = player.getAudioSessionId();
        MediaLibrarySession.Builder session = new MediaLibrarySession.Builder(this, player, new VeloraAutoLibrary(this));
        if (BuildConfig.VELORA_STANDALONE) {
            session.setBitmapLoader(new VeloraMediaCardArtwork(this));
        }
        mediaSession = session.build();
        if (BuildConfig.VELORA_LIRAVA_PREVIEW) {
            liveWidgetService = this;
            systemIsland = new VeloraSystemIsland(this);
            refreshSystemIsland();
            timerHandler.post(weeklySleepCheck);
            player.addListener(widgetListener);
            getSharedPreferences(PREFS, MODE_PRIVATE).registerOnSharedPreferenceChangeListener(widgetPrefs);
            VeloraMusicWidget.refresh(this);
        }
    }

    @Override
    public int onStartCommand(@Nullable Intent intent, int flags, int startId) {
        int result = super.onStartCommand(intent, flags, startId);
        if (intent == null || intent.getAction() == null) return result;
        if (ACTION_SET_SLEEP_TIMER.equals(intent.getAction())) {
            scheduleSleepTimer(
                    intent.getLongExtra(EXTRA_SLEEP_TIMER_DELAY_MS, 0L),
                    intent.getLongExtra(EXTRA_SLEEP_TIMER_FADE_OUT_MS, 0L),
                    intent.getBooleanExtra(EXTRA_SLEEP_TIMER_END_OF_TRACK, false));
        } else if (ACTION_CANCEL_SLEEP_TIMER.equals(intent.getAction())) {
            cancelSleepTimer();
        } else if (ACTION_SET_SKIP_SILENCE.equals(intent.getAction())) {
            if (player != null) {
                player.setSkipSilenceEnabled(intent.getBooleanExtra(EXTRA_SKIP_SILENCE_ENABLED, false));
            }
        } else if (ACTION_SET_SHUFFLE_ORDER.equals(intent.getAction())) {
            int[] order = intent.getIntArrayExtra(EXTRA_SHUFFLE_ORDER);
            if (player != null && isValidShuffleOrder(order, player.getMediaItemCount())) {
                long seed = intent.getLongExtra(EXTRA_SHUFFLE_SEED, System.currentTimeMillis());
                player.setShuffleOrder(new ShuffleOrder.DefaultShuffleOrder(order, seed));
            }
        }
        return result;
    }

    private static boolean isValidShuffleOrder(int[] order, int itemCount) {
        if (order == null || order.length != itemCount) return false;
        boolean[] seen = new boolean[itemCount];
        for (int index : order) {
            if (index < 0 || index >= itemCount || seen[index]) return false;
            seen[index] = true;
        }
        return true;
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
        startScrobble(item);
        statsLastTickElapsedMs = SystemClock.elapsedRealtime();
    }

    private void flushStatsTime() {
        if (statsCurrentItem != null && statsLastTickElapsedMs > 0L) {
            long delta = SystemClock.elapsedRealtime() - statsLastTickElapsedMs;
            if (delta > 0L) {
                MusicStatsStore.recordListeningTime(this, statsCurrentItem, delta);
                addScrobbleTime(delta);
            }
        }
        statsLastTickElapsedMs = 0L;
    }

    private void clearStatsTrack() {
        flushStatsTime();
        statsMediaId = "";
        statsCurrentItem = null;
        scrobbleConsentAtStart=false;
    }

    private void scheduleSleepTimer(long delayMs, long fadeOutMs, boolean endOfTrack) {
        cancelSleepTimer();
        if (nativeCrossfade != null) nativeCrossfade.cancel(true);
        if (player == null) return;
        if (endOfTrack) {
            if (player.getCurrentMediaItem() == null) return;
            sleepUntilCurrentTrackEnds = true;
            player.addListener(sleepTimerListener);
            // Pausing from a media-item transition is too late: the next item can advance
            // before the app receives that callback. Arm the playback-engine boundary.
            player.setPauseAtEndOfMediaItems(true);
            timerStatus = new SleepTimerStatus(0L, true, false);
            return;
        }
        long boundedDelay = Math.min(Math.max(0L, delayMs), 24L * 60L * 60L * 1000L);
        if (boundedDelay <= 0L) return;
        long boundedFade = Math.min(Math.max(0L, fadeOutMs), boundedDelay);
        sleepTimerRunnable = () -> {
            sleepTimerRunnable = null;
            if (boundedFade > 0L) startSleepFadeOut(boundedFade);
            else finishSleepTimer();
        };
        long startAt = SystemClock.uptimeMillis();
        timerStatus = new SleepTimerStatus(startAt + boundedDelay, false, false);
        timerHandler.postAtTime(sleepTimerRunnable, startAt + boundedDelay - boundedFade);
    }

    private void startSleepFadeOut(long durationMs) {
        if (player == null) return;
        sleepFadeStartVolume = player.getVolume();
        sleepFadeStartedAtMs = SystemClock.elapsedRealtime();
        sleepFadeDurationMs = Math.max(1L, durationMs);
        sleepFadeActive = true;
        timerStatus = new SleepTimerStatus(sleepFadeStartedAtMs + sleepFadeDurationMs, false, true);
        sleepFadeRunnable = new Runnable() {
            @Override public void run() {
                if (player == null) {
                    cancelSleepTimer();
                    return;
                }
                long elapsed = Math.max(0L, SystemClock.elapsedRealtime() - sleepFadeStartedAtMs);
                float progress = Math.min(1f, elapsed / (float) sleepFadeDurationMs);
                player.setVolume(sleepFadeStartVolume * (1f - progress));
                if (progress >= 1f) {
                    finishSleepTimer();
                } else {
                    timerHandler.postDelayed(this, 100L);
                }
            }
        };
        timerHandler.post(sleepFadeRunnable);
    }

    private void finishSleepTimer() {
        if(nativeCrossfade!=null)nativeCrossfade.cancel(true);
        cancelSleepTimer();
        if (player != null) player.pause();
    }

    private void cancelSleepTimer() {
        timerStatus = TIMER_OFF;
        if (sleepTimerRunnable != null) timerHandler.removeCallbacks(sleepTimerRunnable);
        if (sleepFadeRunnable != null) timerHandler.removeCallbacks(sleepFadeRunnable);
        sleepTimerRunnable = null;
        sleepFadeRunnable = null;
        boolean endOfTrackWasArmed = sleepUntilCurrentTrackEnds;
        sleepUntilCurrentTrackEnds = false;
        if (player != null) {
            if (endOfTrackWasArmed) {
                player.removeListener(sleepTimerListener);
                player.setPauseAtEndOfMediaItems(false);
            }
            if (sleepFadeActive) player.setVolume(sleepFadeStartVolume);
        }
        sleepFadeActive = false;
        sleepFadeStartedAtMs = 0L;
        sleepFadeDurationMs = 0L;
    }

    @Nullable
    @Override
    public MediaLibrarySession onGetSession(MediaSession.ControllerInfo controllerInfo) {
        return mediaSession;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        if(BuildConfig.VELORA_LIRAVA_PREVIEW && getSharedPreferences(PREFS,MODE_PRIVATE).getBoolean("velora_stop_on_task_clear",false)){
            if(player!=null){savePodcastProgress(true);player.pause();}
            stopSelf();
            return;
        }
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        savePodcastProgress(true);
        if(nativeCrossfade!=null){nativeCrossfade.close();nativeCrossfade=null;}
        if (BuildConfig.VELORA_LIRAVA_PREVIEW) {
            if (liveWidgetService == this) liveWidgetService = null;
            if(systemIsland!=null){systemIsland.hide();systemIsland=null;}
            timerHandler.removeCallbacks(islandTick);
            if (player != null) player.removeListener(widgetListener);
            getSharedPreferences(PREFS, MODE_PRIVATE).unregisterOnSharedPreferenceChangeListener(widgetPrefs);
            VeloraMusicWidget.refresh(this);
        }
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
        if (veloraDsp != null) { veloraDsp.close(); veloraDsp = null; }
        super.onDestroy();
    }
}
