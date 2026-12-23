package app.aryanzz.music;

import android.Manifest;
import android.animation.ObjectAnimator;
import android.app.AlertDialog;
import android.app.Dialog;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.ColorDrawable;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.util.Log;
import android.util.LruCache;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.view.animation.DecelerateInterpolator;
import android.view.animation.LinearInterpolator;
import android.view.animation.OvershootInterpolator;
import android.view.inputmethod.EditorInfo;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.ComponentActivity;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.AccessibilityDelegateCompat;
import androidx.core.view.accessibility.AccessibilityNodeInfoCompat;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.Timeline;
import androidx.media3.common.PlaybackParameters;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;

import com.google.common.util.concurrent.ListenableFuture;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

public final class MainActivity extends ComponentActivity {
    private static final int BG = BuildConfig.VELORA_LIRAVA_PREVIEW ? Color.rgb(18, 18, 20) : BuildConfig.VELORA_STANDALONE ? Color.rgb(23, 21, 20) : Color.rgb(25, 24, 22);
    private static final int PANEL = BuildConfig.VELORA_LIRAVA_PREVIEW ? Color.rgb(27, 27, 30) : BuildConfig.VELORA_STANDALONE ? Color.rgb(35, 31, 29) : Color.rgb(36, 33, 30);
    private static final int PANEL_ALT = BuildConfig.VELORA_LIRAVA_PREVIEW ? Color.rgb(39, 39, 44) : BuildConfig.VELORA_STANDALONE ? Color.rgb(46, 40, 37) : Color.rgb(49, 44, 39);
    private static final int TEXT = BuildConfig.VELORA_LIRAVA_PREVIEW ? Color.rgb(249, 249, 250) : BuildConfig.VELORA_STANDALONE ? Color.rgb(249, 245, 248) : Color.rgb(244, 237, 226);
    private static final int MUTED = BuildConfig.VELORA_LIRAVA_PREVIEW ? Color.rgb(174, 174, 183) : BuildConfig.VELORA_STANDALONE ? Color.rgb(187, 185, 204) : Color.rgb(151, 143, 132);
    private static final int ACCENT = BuildConfig.VELORA_LIRAVA_PREVIEW ? Color.rgb(250, 74, 91) : BuildConfig.VELORA_STANDALONE ? Color.rgb(250, 166, 128) : Color.rgb(207, 107, 68);
    private static final int LINE = BuildConfig.VELORA_LIRAVA_PREVIEW ? Color.rgb(59, 59, 64) : BuildConfig.VELORA_STANDALONE ? Color.rgb(80, 68, 60) : Color.rgb(66, 58, 50);
    private int accentColor = Color.rgb(207, 107, 68);
    private String uiFont = "serif";
    private String lyricsFont = "serif";
    private int lyricsTextSize = 26;
    private boolean lyricsAutoScroll = true;
    private boolean lyricsTapToSeek = true;
    private boolean lyricsAutoOpen = true;
    private boolean lyricsWordHighlightEnabled = true;
    private boolean lyricsBetterLyricsEnabled = true;
    private boolean lyricsLrclibEnabled = true;
    private boolean lyricsKuGouEnabled = true;
    private boolean lyricsLyricsPlusEnabled = true;
    private boolean lyricsPaxsenixEnabled = true;
    private boolean lyricsZemerEnabled = true;
    private boolean lyricsYouTubeMusicEnabled = true;
    private boolean lyricsYouTubeSubtitleEnabled = true;
    private String lyricsTranslationLanguage = "id";
    private String lyricsProviderOrder = "Zemer,BetterLyrics,LRCLIB,LyricsPlus,KuGou,Paxsenix,YouTubeMusic,YouTubeSubtitle";
    private int lyricsLookupGeneration = 0;
    private AlertDialog lyricsLookupDialog;
    private boolean miniWaveformEnabled = true;
    private boolean veloraInterfaceMotion = true;
    private boolean veloraPlayerAmbient = true, veloraRemainingTime = false;
    private android.animation.ValueAnimator veloraPageMotion;
    private String renderedVeloraRoute = "";
    private int gridCellSize = 1;
    private float displayScale = 1.0f;
    private boolean showLikedShelf = true;
    private boolean showSpeedDialShelf = true;
    private boolean showRecommendationsShelf = true;
    private boolean showPlaylistsShelf = true;
    private boolean showChartsShelf = true;
    private boolean showDjShelf = true;
    private boolean veloraShowRecentShelf = true;
    private String historyFilter = "all";
    static final String PREFS = "aryanzz_music_local_v1";
    private static final String TAG = "Auralys";
    private static final String APP_BRAND = BuildConfig.VELORA_STANDALONE ? "Velora" : "Auralys";
    private static final int AI_LYRICS_SAMPLE_SECONDS = 15;
    private static final long AI_LYRICS_SESSION_MS = 5L * 60L * 1000L;
    private static final long AI_LYRICS_RETRY_MS = 10000L;
    private static final int MAX_ARTWORK_BYTES = 6 * 1024 * 1024;
    private static final int MAX_ARTWORK_DIMENSION = 12000;
    private static final int TARGET_ARTWORK_DIMENSION = 768;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final java.util.concurrent.ThreadPoolExecutor veloraLyricsIo =
            new java.util.concurrent.ThreadPoolExecutor(2, 2, 0L, java.util.concurrent.TimeUnit.MILLISECONDS,
                    new java.util.concurrent.ArrayBlockingQueue<>(1));
    private final LruCache<String, LyricsSource.LyricsResult> veloraLyricsCache = new LruCache<>(8);
    private VeloraLyricsRequest veloraLyricsRequest;
    private Dialog veloraLyricsScreen;
    private MusicTrack veloraLyricsScreenTrack;
    private String veloraLyricsScreenKey = "";
    private String veloraLastPrefetch = "";
    private final ExecutorService io = Executors.newFixedThreadPool(3);
    private final ExecutorService musicUpdateIo = Executors.newSingleThreadExecutor();
    // Interactive searches must not wait behind the startup/trending catalogue queue.
    private final java.util.concurrent.ThreadPoolExecutor searchIo = (java.util.concurrent.ThreadPoolExecutor) Executors.newFixedThreadPool(10);
    private final ExecutorService liravaResolveIo = Executors.newSingleThreadExecutor();
    private Future<?> liravaResolveTask;
    private AlertDialog liravaResolveDialog;
    private int liravaResolveGeneration;
    private final List<Future<?>> searchTasks = new ArrayList<>();
    // Keep artwork requests independent from slow catalogue lookups.
    private final ExecutorService artworkIo = Executors.newFixedThreadPool(4);
    // Media metadata extraction can be slow; keep it off the Android main thread.
    private final ExecutorService localAudioIo = Executors.newFixedThreadPool(2);
    private final LruCache<String, Bitmap> artworkCache = new LruCache<String, Bitmap>(12 * 1024 * 1024) {
        @Override protected int sizeOf(String key, Bitmap value) {
            return value.getByteCount();
        }
    };
    private final Map<String, String> artworkLookupCache = new java.util.concurrent.ConcurrentHashMap<>();
    private final List<MusicTrack> library = new ArrayList<>();
    private final List<MusicTrack> trending = new ArrayList<>();
    private final List<MusicTrack> indonesiaCharts = new ArrayList<>();
    private final List<MusicTrack> djMixes = new ArrayList<>();
    private final List<MusicTrack> recommendations = new ArrayList<>();
    private final List<MusicTrack> searchResults = new ArrayList<>();
    private final List<MusicTrack> liravaCatalogueReferences = new ArrayList<>();
    private final List<MusicTrack> collectionTracks = new ArrayList<>();
    private final List<MusicCollection> collectionResults = new ArrayList<>();
    private final List<MusicTrack> history = new ArrayList<>();
    // Session-only annotation: radio selection never enables background online lookups.
    private final Set<String> veloraRadioLocalKeys = new HashSet<>();
    private int veloraRadioRequest = 0;
    private final List<String> searchHistory = new ArrayList<>();
    private final Map<String, String> manualLyrics = new HashMap<>();
    private final Map<String, MusicTrack> trackIndex = new HashMap<>();
    private final Set<String> favorites = new HashSet<>();
    private final Set<String> playbackFallbackAttempted = new HashSet<>();
    private final Set<String> veloraSelectedSourceQueue = new HashSet<>();
    private final Set<String> offlineDownloadsInProgress = new HashSet<>();
    private final LinkedHashMap<String, ArrayList<String>> playlists = new LinkedHashMap<>();

    private LinearLayout root, pageHost, miniPlayer, bottomNav, shellHeader, miniWaveformView;
    private VeloraVoiceTitle.Engine veloraTitleVoiceEngine;
    private VeloraVoiceTitle.Session veloraTitleVoiceSession;
    private ActivityResultLauncher<String> veloraTitleVoicePermission;
    private boolean veloraTitleVoicePermissionPending;
    private int veloraTitleVoiceGeneration;
    private Runnable veloraTitleVoiceDeadline;
    private AlertDialog veloraTitleVoiceDialog;
    private String veloraTitleVoiceHint = "";
    private TextView headerTitle;
    private ScrollView scroll;
    private int veloraHomeVisible = 16, veloraHomeOffset = 12, veloraHomeRound;
    private final LinkedHashMap<String,MusicTrack> veloraHomePinnedOrder=new LinkedHashMap<>();
    private boolean veloraHomeTouchActive,veloraHomeRenderDeferred,veloraHomeScrollArmed,veloraRestoringScroll;
    private float veloraHomeDownY;
    private long veloraHomeGestureAt;
    private int veloraScrollRestoreSerial;
    private boolean veloraHomeLoading, veloraHomeEnd;
    private final List<MusicTrack> veloraHomeExtra = new ArrayList<>();
    private VeloraNetworkTest.Result veloraLastNetwork;
    private int veloraNetworkStage;
    private boolean veloraNetworkTesting;
    private String veloraNetworkNotice = "";
    private final ExecutorService veloraCoverNetwork = Executors.newFixedThreadPool(3);
    private TextView miniTitle, miniArtist, miniPlay;
    private ImageView miniArtView;
    private String miniArtworkKey = "";
    private String page = "home";
    private String veloraSettingsGroup = "";
    private String veloraSettingsOrigin = "home";
    private String veloraPlayerOrigin = "home";
    private int veloraPlayerScroll = 0;
    private TextView veloraMiniLyrics;
    private String searchQuery = "";
    private EditText activeVeloraSearchInput;
    private LinearLayout activeVeloraSearchResultHost;
    private Runnable veloraSearchDebounce;
    private static final long VELORA_SEARCH_DEADLINE_MS=25_000L;
    private static final long VELORA_TITLE_SEARCH_DEADLINE_MS=20_000L;
    private int veloraSearchCompleted,veloraSearchExpected;
    private boolean veloraSearchRenderDeferred;
    private boolean saveSearchHistory = true;
    private String openverseSourceFilter = "";
    private String selectedCollectionTitle = "";
    private String libraryFilter = "all";
    private String libraryGroupParentFilter = "albums";
    private int searchGeneration = 0;
    private String searchScope = "all";
    private boolean searchDiscoveryMode = false;
    private View searchResultsAnchor;
    private boolean searchResultsAutoScrolled = false;
    private boolean trendingLoadComplete = false;
    private boolean indonesiaChartsLoadComplete = false;
    private boolean djMixesLoadComplete = false;
    private boolean searchLoading = false;
    private int veloraSearchAutoPages;
    private boolean veloraSearchTouchActive;
    private float veloraSearchDownY;
    private long veloraLastUserSearchScroll;
    private final VeloraCatalogContinuation veloraCatalogContinuation = new VeloraCatalogContinuation();
    private WikimediaSource.NextPage veloraCommonsNextPage;
    private boolean veloraCommonsCursorInvalidated;
    private long veloraSearchStartedAtMs;
    private static final long VELORA_INITIAL_SEARCH_MS = 2_000L;
    private String veloraServiceLinkStatus = "";
    private boolean veloraSourceFailed;
    private String veloraDiscoveryPanel = "";
    private boolean veloraAddedLoading;
    private boolean veloraAddedChecked;
    private int veloraAddedPending;
    private long veloraAddedCheckedAt;
    private final List<MusicTrack> veloraAddedRows = new ArrayList<>();
    private boolean veloraOnlineBrowse;
    private int veloraOnlineBrowsePending;
    private final List<MusicTrack> veloraOnlineBrowseRows = new ArrayList<>();
    private static final VeloraOpenRecording[] VELORA_BROWSE_RECORDINGS = {
            VeloraOpenRecording.GENDING_LIR_ILIR, VeloraOpenRecording.ACOUSTIC_SHUFFLE,
            VeloraOpenRecording.BAKSA_KEMBANG
    };
    private boolean recommendationsLoading = false;
    private boolean musicUpdateCheckPending = false;
    private boolean musicUpdateDownloadPending = false;
    private String recommendationArtistSeed = "";
    private Future<?> recommendationTask;
    private String selectedPlaylist = null;
    private MusicTrack currentTrack;
    private MediaController controller;
    private ListenableFuture<MediaController> controllerFuture;
    private MusicTrack pendingTrack;
    private List<MusicTrack> pendingQueue;
    private ActivityResultLauncher<Intent> audioPicker;
    private ActivityResultLauncher<Intent> backupExportLauncher;
    private ActivityResultLauncher<Intent> backupImportLauncher;
    private ActivityResultLauncher<Intent> playlistImportLauncher;
    private ActivityResultLauncher<Intent> playlistExportLauncher;
    private ActivityResultLauncher<Intent> lyricsImportLauncher;
    private String pendingLyricsImportTrackKey = "";
    private String pendingPlaylistExportName = "";
    private String pendingPlaylistExportFormat = "m3u";
    private ActivityResultLauncher<String> microphonePermission;
    private final ExecutorService microphoneIo = Executors.newSingleThreadExecutor();
    private final AtomicBoolean microphoneCaptureCancelled = new AtomicBoolean(false);
    private boolean microphoneRecognitionPending = false;
    private boolean microphoneCaptureRunning = false;
    private boolean pinUnlocked = false;
    private AlertDialog pinUnlockDialog;
    private VeloraPinPrompt veloraPinPrompt;
    private AlertDialog microphoneRecognitionDialog;
    private MusicAudioEffectsController audioEffects;
    private int bassBoostLevel = 0;
    private int reverbLevel = 0;
    private String equalizerPreset = "Flat";
    private float playbackSpeed = 1.0f;
    private boolean playbackPitchLock = true;
    private boolean skipSilenceEnabled = false;
    private SeekBar nowSeek;
    private TextView nowTime, nowDuration, nowPlayButton, nowSpeedButton;
    private ImageView nowPlayingArtwork;
    private VeloraAuraView nowPlayingAura;
    private final List<ObjectAnimator> visualizerAnimations = new ArrayList<>();
    private final List<ObjectAnimator> miniVisualizerAnimations = new ArrayList<>();
    private final List<ObjectAnimator> ambientAnimations = new ArrayList<>();
    private boolean updatingSeek = false;
    private SeekBar playbackScrub;
    private MediaItem playbackScrubItem;
    private boolean aiLyricsPending = false;
    private int aiSongRecognitionAttempts = 0;
    private boolean aiSongFingerprintMatched = false;
    private long aiLyricsSessionId = 0L;
    private AlertDialog aiListeningDialog;
    private AlertDialog aiConsentDialog;
    private Runnable aiListeningRetry;
    private boolean aiSessionTransferred = false;
    private File pendingMusicUpdateApk;
    private volatile boolean activityDestroyed = false;

    private final Player.Listener playerListener = new Player.Listener() {
        @Override
        public void onMediaItemTransition(MediaItem item, int reason) {
            if (aiListeningDialog != null || MusicAudioCaptureProcessor.isCaptureSessionActive()) {
                stopAiLyricsSession(aiLyricsSessionId);
            }
            MusicAudioCaptureProcessor.resetCaptureWindow();
            if (item != null) {
                MusicTrack match = trackIndex.get(item.mediaId);
                if (match == null) {
                    match = PodcastStore.findTrack(MainActivity.this, item.mediaId);
                    if (match != null) trackIndex.put(match.key(), match);
                }
                if (match != null) {
                    currentTrack = match;
                    if (reason != Player.MEDIA_ITEM_TRANSITION_REASON_PLAYLIST_CHANGED) {
                        addHistory(match);
                    }
                    maybeStartAutomaticAiLyrics(match);
                }
            }
            if (BuildConfig.VELORA_STANDALONE) {
                if (veloraLyricsRequest != null
                        && !veloraLyricsMediaItemMatches(veloraLyricsRequest.track, item)) {
                    cancelVeloraLyricsLookup();
                }
                if (veloraLyricsScreenTrack != null
                        && !veloraLyricsMediaItemMatches(veloraLyricsScreenTrack, item)) {
                    closeVeloraLyricsScreen();
                }
            }
            persistPlaybackQueue();
            updateMiniPlayer();
            if ("now".equals(page)) showPage("now");
        }

        @Override
        public void onTimelineChanged(androidx.media3.common.Timeline timeline, int reason) {
            persistPlaybackQueue();
        }

        @Override
        public void onShuffleModeEnabledChanged(boolean shuffleModeEnabled) {
            persistPlaybackQueue();
        }

        @Override
        public void onRepeatModeChanged(int repeatMode) {
            persistPlaybackQueue();
        }

        @Override
        public void onIsPlayingChanged(boolean isPlaying) {
            updateMiniPlayer();
            updateNowPlayButton();
            updatePlaybackAnimations();
            if (nowSeek instanceof VeloraProgressSeekBar) updateNowPlayingProgress();
            if (isPlaying) {
                if (currentTrack != null && (history.isEmpty()
                        || !history.get(0).key().equals(currentTrack.key()))) {
                    addHistory(currentTrack);
                }
                maybeStartAutomaticAiLyrics(currentTrack);
            }
        }

        @Override
        public void onPlaybackStateChanged(int playbackState) {
            MediaItem item = controller == null ? null : controller.getCurrentMediaItem();
            Log.i(TAG, "Media3 playback state=" + playbackState
                    + " mediaId=" + (item == null ? "none" : item.mediaId));
            updateMiniPlayer();
            updateNowPlayingProgress();
            if (BuildConfig.VELORA_STANDALONE) updateNowPlayButton();
        }

        @Override
        public void onPlayerError(PlaybackException error) {
            MediaItem failedItem = controller == null ? null : controller.getCurrentMediaItem();
            String mediaId = failedItem == null ? "none" : failedItem.mediaId;
            MusicTrack failedTrack = trackIndex.get(mediaId);
            String source = failedTrack == null ? "unknown" : failedTrack.source;
            Log.e(TAG, "Media3 playback failed: source=" + source + " mediaId=" + mediaId
                    + " errorCode=" + error.errorCode + " errorName=" + error.getErrorCodeName(), error);
            handlePlaybackFallback(error);
        }
    };

    private final Runnable queuePersistenceTick = new Runnable() {
        @Override public void run() {
            if (activityDestroyed) return;
            persistPlaybackQueue();
            main.postDelayed(this, 10000L);
        }
    };

    private final Runnable progressTick = new Runnable() {
        @Override public void run() {
            updateNowPlayingProgress();
            if ("now".equals(page)) main.postDelayed(this, 500);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (BuildConfig.VELORA_STANDALONE) veloraPinPrompt = new VeloraPinPrompt(this);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        audioEffects = new MusicAudioEffectsController(getApplicationContext());
        loadStore();
        loadAppearancePreferences();
        clearLegacyImportedLyrics();
        audioPicker = registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(),
                result -> {
                    if (result.getResultCode() == RESULT_OK && result.getData() != null) {
                        handleAudioPickerResult(result.getData());
                    }
                });
        backupExportLauncher = registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(),
                result -> {
                    if (result.getResultCode() != RESULT_OK || result.getData() == null
                            || result.getData().getData() == null) return;
                    try (OutputStream output = getContentResolver().openOutputStream(result.getData().getData())) {
                        if (output == null) throw new java.io.IOException("File tujuan tidak dapat dibuka.");
                        MusicBackupManager.exportBackup(getSharedPreferences(PREFS, MODE_PRIVATE), output);
                        toast("Cadangan Auralys berhasil dibuat.");
                    } catch (Exception error) {
                        toast("Cadangan gagal dibuat: " + error.getMessage());
                    }
                });
        backupImportLauncher = registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(),
                result -> {
                    if (result.getResultCode() != RESULT_OK || result.getData() == null
                            || result.getData().getData() == null) return;
                    Uri selectedBackup = result.getData().getData();
                    new AlertDialog.Builder(this)
                            .setTitle("Pulihkan cadangan?")
                            .setMessage("Data pustaka dan pengaturan Auralys saat ini akan diganti dengan isi file cadangan. Kredensial dan izin privasi tidak ikut dipulihkan.")
                            .setPositiveButton("Pulihkan", (dialog, which) -> restoreBackup(selectedBackup))
                            .setNegativeButton("Batal", null)
                            .show();
                });
        playlistImportLauncher = registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(),
                result -> {
                    if (result.getResultCode() == RESULT_OK && result.getData() != null
                            && result.getData().getData() != null) {
                        importPlaylist(result.getData().getData());
                    }
                });
        playlistExportLauncher = registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(),
                result -> {
                    if (result.getResultCode() == RESULT_OK && result.getData() != null
                            && result.getData().getData() != null) {
                        exportPlaylistToUri(result.getData().getData());
                    }
                });
        lyricsImportLauncher = registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(),
                result -> {
                    if (result.getResultCode() == RESULT_OK && result.getData() != null
                            && result.getData().getData() != null) {
                        importLyricsFromUri(result.getData().getData());
                    } else {
                        pendingLyricsImportTrackKey = "";
                    }
                });
        microphonePermission = registerForActivityResult(
                new ActivityResultContracts.RequestPermission(),
                granted -> {
                    if (granted) {
                        beginMicrophoneCapture();
                    } else {
                        microphoneRecognitionPending = false;
                        toast("Izin mikrofon belum diberikan. Aktifkan dari Pengaturan Android jika ingin memakai pengenalan lagu.");
                    }
                });
        if (BuildConfig.VELORA_STANDALONE) {
            veloraTitleVoiceEngine = VeloraVoiceTitle.onDevice(this);
            veloraTitleVoicePermission = registerForActivityResult(new ActivityResultContracts.RequestPermission(),
                    granted -> {
                        if (!veloraTitleVoicePermissionPending) return;
                        veloraTitleVoicePermissionPending = false;
                        if (!"search".equals(page) || activityDestroyed || isFinishing()) return;
                        if (granted) beginVeloraTitleVoice();
                        else showVeloraTitleVoiceHint("Mikrofon tidak diizinkan. Ketik judul lagu.");
                    });
        }
        buildShell();
        connectPlaybackService();
        loadTrending();
        loadRecommendations();
        showPage("home");
        main.postDelayed(queuePersistenceTick, 10000L);
        if (!BuildConfig.VELORA_STANDALONE) showPinUnlockIfRequired();
        if (!BuildConfig.DEBUG && !BuildConfig.VELORA_STANDALONE) main.postDelayed(() -> {
            if (!activityDestroyed && !isFinishing() && !isDestroyed()) {
                checkForMusicUpdate(true);
            }
        }, 3500L);
    }

    @Override
    protected void onStart() {
        super.onStart();
        startAmbientAnimations();
        updatePlaybackAnimations();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (veloraPinPrompt != null) veloraPinPrompt.showIfRequired();
        else if (isPinEnabled() && !pinUnlocked) showPinUnlockIfRequired();
        if(pendingMusicUpdateApk != null && !pendingMusicUpdateApk.isFile()) pendingMusicUpdateApk=null;
        if (pendingMusicUpdateApk != null && MusicUpdateManager.canInstallPackages(this)) {
            File readyApk = pendingMusicUpdateApk;
            pendingMusicUpdateApk = null;
            main.postDelayed(() -> {
                if (!activityDestroyed && !isFinishing() && !isDestroyed()) openVerifiedUpdate(readyApk);
            }, 250L);
        }
    }

    protected void onStop() {
        if (BuildConfig.VELORA_STANDALONE && veloraLyricsRequest != null) {
            cancelVeloraLyricsLookup();
            closeVeloraLyricsScreen();
        }
        persistPlaybackQueue();
        if (!BuildConfig.VELORA_STANDALONE && isPinEnabled()) pinUnlocked = false;
        stopAmbientAnimations();
        stopPlaybackAnimations();
        if (microphoneCaptureRunning) cancelMicrophoneCapture();
        cancelVeloraTitleVoice();
        if (lyricsLookupDialog != null && lyricsLookupDialog.isShowing()) {
            AlertDialog pendingLyricsLookup = lyricsLookupDialog;
            lyricsLookupDialog = null;
            lyricsLookupGeneration++;
            pendingLyricsLookup.dismiss();
        }
        if (MusicAudioCaptureProcessor.isCaptureSessionActive()) {
            stopAiLyricsSession(aiLyricsSessionId);
        }
        super.onStop();
    }

    private void buildShell() {
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BG);
        setContentView(root);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        ViewCompat.setOnApplyWindowInsetsListener(root, (view, windowInsets) -> {
            Insets systemBars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars());
            view.setPadding(0, systemBars.top, 0, systemBars.bottom);
            return windowInsets;
        });
        ViewCompat.requestApplyInsets(root);

        LinearLayout header = row();
        shellHeader = header;
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(18), dp(10), dp(13), dp(8));
        header.setBackgroundColor(BG);
        headerTitle = serifText("Beranda", 26, TEXT, false);
        headerTitle.setIncludeFontPadding(false);
        header.addView(headerTitle, new LinearLayout.LayoutParams(0, -2, 1));
        LinearLayout headerActions = row();
        if (BuildConfig.VELORA_STANDALONE) {
            addHeaderAction(headerActions, "◈", "Jelajahi", () -> showPage("browse"));
            addHeaderAction(headerActions, "▦", "Atur Beranda", this::showVeloraHomeSettingsDialog);
        } else {
            addHeaderAction(headerActions, "◷", "Played", () -> showPage("history"));
            addHeaderAction(headerActions, "▥", "Equalizer", this::showEqualizer);
            addHeaderAction(headerActions, "♧", "Playlist", () -> showPage("playlists"));
        }
        addHeaderAction(headerActions, "⚙", "Pengaturan", this::openAppSettings);
        header.addView(headerActions);
        root.addView(header);
        animateShellEntrance(header, 0L);

        scroll = new ScrollView(this) {
            @Override public boolean dispatchTouchEvent(android.view.MotionEvent event) {
                boolean onSearch=BuildConfig.VELORA_STANDALONE && "search".equals(page);
                boolean onHome=BuildConfig.VELORA_STANDALONE && "home".equals(page);
                int action=event.getActionMasked();
                if(onHome&&action==android.view.MotionEvent.ACTION_DOWN){
                    veloraHomeTouchActive=true;veloraHomeDownY=event.getY();veloraHomeScrollArmed=false;
                }
                if (onSearch && action==android.view.MotionEvent.ACTION_DOWN) {
                    veloraSearchTouchActive=true;veloraSearchDownY=event.getY();
                }
                boolean handled=super.dispatchTouchEvent(event);
                if (action==android.view.MotionEvent.ACTION_UP || action==android.view.MotionEvent.ACTION_CANCEL) {
                    veloraSearchTouchActive=false;
                    if(onHome){
                        veloraHomeTouchActive=false;
                        if(action==android.view.MotionEvent.ACTION_UP && veloraHomeDownY-event.getY()>dp(35)){
                            veloraHomeScrollArmed=true;
                            veloraHomeGestureAt=android.os.SystemClock.elapsedRealtime();
                            post(()->maybeExtendVeloraHomeFromGesture());
                        }
                        if(veloraHomeRenderDeferred) post(()->{
                            if("home".equals(page)&&veloraHomeRenderDeferred&&!veloraHomeTouchActive){
                                veloraHomeRenderDeferred=false;refreshCurrentPagePreservingScroll();
                            }
                        });
                    }
                    if (onSearch && action==android.view.MotionEvent.ACTION_UP) {
                        if (veloraSearchDownY-event.getY()>dp(35)) {
                            veloraLastUserSearchScroll=android.os.SystemClock.elapsedRealtime();
                            post(() -> maybeContinueVeloraSearch());
                        }
                        post(() -> {
                            if (veloraSearchRenderDeferred && "search".equals(page) && !shouldDeferVeloraSearchRender())
                                refreshCurrentPagePreservingScroll();
                        });
                    }
                }
                return handled;
            }
        };
        scroll.setFillViewport(true);
        scroll.setClipToPadding(false);
        scroll.setOnScrollChangeListener((v, sx, sy, ox, oy) -> {
            if (BuildConfig.VELORA_STANDALONE && "home".equals(page) && sy > oy)
                maybeExtendVeloraHomeFromGesture();
            if (BuildConfig.VELORA_STANDALONE && "search".equals(page) && sy > oy
                    && !veloraSearchTouchActive && android.os.SystemClock.elapsedRealtime()-veloraLastUserSearchScroll < 1000L)
                maybeContinueVeloraSearch();
        });
        pageHost = column();
        pageHost.setPadding(dp(18), dp(7), dp(18), dp(22));
        scroll.addView(pageHost);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));

        miniPlayer = row();
        miniPlayer.setGravity(Gravity.CENTER_VERTICAL);
        miniPlayer.setPadding(dp(11), dp(9), dp(10), dp(9));
        miniPlayer.setBackground(glassCard(
                Color.argb(238, 46, 41, 36), Color.argb(232, 27, 25, 22),
                Color.argb(100, 193, 112, 77), 23));
        if (BuildConfig.VELORA_STANDALONE) {
            miniPlayer.setPadding(dp(9), dp(5), dp(8), dp(5));
            miniPlayer.setBackground(glassCard(Color.rgb(52,43,72),PANEL,LINE,25));
            miniPlayer.setContentDescription("Buka layar sedang diputar");
            miniPlayer.setFocusable(true);
        }
        miniPlayer.setOnClickListener(v -> showPage("now"));
        installPressFeedback(miniPlayer);
        miniArtView = coverView(BuildConfig.VELORA_STANDALONE ? 42 : 48);
        miniPlayer.addView(miniArtView);
        LinearLayout miniMeta = column();
        miniMeta.setPadding(dp(10), 0, dp(5), 0);
        miniTitle = text("Belum ada lagu diputar", 13, TEXT, true);
        miniArtist = text("Ketuk untuk membuka pemutar", 10, MUTED, false);
        if (BuildConfig.VELORA_STANDALONE) {
            miniTitle.setSingleLine(true);
            miniTitle.setEllipsize(android.text.TextUtils.TruncateAt.END);
            miniArtist.setSingleLine(true);
            miniArtist.setEllipsize(android.text.TextUtils.TruncateAt.END);
        }
        miniMeta.addView(miniTitle);
        miniMeta.addView(miniArtist);
        miniPlayer.addView(miniMeta, new LinearLayout.LayoutParams(0, -2, 1));
        miniWaveformView = row();
        miniWaveformView.setGravity(Gravity.CENTER);
        miniWaveformView.setVisibility(miniWaveformEnabled ? View.VISIBLE : View.GONE);
        for (int i = 0; i < 3; i++) {
            View bar = new View(this);
            bar.setBackground(rounded(accentColor, 3));
            bar.setPivotY(dp(6));
            LinearLayout.LayoutParams barParams = new LinearLayout.LayoutParams(dp(3), dp(12));
            barParams.setMargins(dp(2), 0, dp(2), 0);
            miniWaveformView.addView(bar, barParams);
            ObjectAnimator pulse = ObjectAnimator.ofFloat(bar, View.SCALE_Y, 0.25f, 1.0f);
            pulse.setDuration(340L + (i * 95L));
            pulse.setRepeatCount(ObjectAnimator.INFINITE);
            pulse.setRepeatMode(ObjectAnimator.REVERSE);
            pulse.setInterpolator(new LinearInterpolator());
            miniVisualizerAnimations.add(pulse);
        }
        miniPlayer.addView(miniWaveformView, new LinearLayout.LayoutParams(dp(28), dp(34)));
        TextView miniLyrics = text("♫", 19, accentColor, true);
        veloraMiniLyrics = miniLyrics;
        miniLyrics.setGravity(Gravity.CENTER);
        miniLyrics.setContentDescription("Buka lirik lagu yang sedang diputar");
        miniLyrics.setOnClickListener(v -> showLyrics());
        miniPlayer.addView(miniLyrics, new LinearLayout.LayoutParams(dp(38), dp(42)));
        miniPlay = text("▶", 21, accentColor, true);
        miniPlay.setGravity(Gravity.CENTER);
        if (BuildConfig.VELORA_STANDALONE) {
            miniPlay.setBackground(rounded(PANEL_ALT, 23));
            miniPlay.setContentDescription("Putar");
        }
        miniPlay.setOnClickListener(v -> togglePlayback());
        installPressFeedback(miniPlay);
        miniPlayer.addView(miniPlay, new LinearLayout.LayoutParams(dp(BuildConfig.VELORA_STANDALONE ? 48 : 42),
                dp(BuildConfig.VELORA_STANDALONE ? 48 : 42)));
        LinearLayout.LayoutParams miniParams = new LinearLayout.LayoutParams(-1, -2);
        miniParams.setMargins(dp(12), dp(4), dp(12), dp(7));
        root.addView(miniPlayer, miniParams);
        miniPlayer.setVisibility(LinearLayout.GONE);

        bottomNav = row();
        bottomNav.setGravity(Gravity.CENTER);
        bottomNav.setPadding(dp(8), dp(7), dp(8), dp(8));
        bottomNav.setBackground(glassCard(
                Color.argb(245, 36, 33, 30), Color.argb(238, 23, 22, 20),
                Color.argb(90, 110, 82, 65), 25));
        if (BuildConfig.VELORA_STANDALONE) bottomNav.setBackground(glassCard(Color.rgb(46,43,57),PANEL,LINE,27));
        String[][] nav = BuildConfig.VELORA_STANDALONE ? new String[][] {
                {"⌂", "Beranda", "home"}, {"⌕", "Cari", "search"}, {"♫", "Pustaka", "library"}
        } : new String[][] {
                {"⌂", "Beranda", "home"},
                {"◈", "Jelajahi", "browse"},
                {"♫", "Pustaka", "library"},
                {"⌕", "Cari", "search"}
        };
        for (String[] item : nav) {
            LinearLayout cell = column();
            cell.setGravity(Gravity.CENTER);
            TextView icon = text(item[0], 20, MUTED, true);
            TextView name = text(item[1], 10, MUTED, true);
            icon.setGravity(Gravity.CENTER);
            name.setGravity(Gravity.CENTER);
            cell.addView(icon);
            cell.addView(name);
            cell.setPadding(dp(4), dp(6), dp(4), dp(5));
            cell.setContentDescription(item[1]);
            cell.setFocusable(true);
            cell.setOnClickListener(v -> showPage(item[2]));
            installPressFeedback(cell);
            LinearLayout.LayoutParams cellParams = new LinearLayout.LayoutParams(0, -2, 1);
            if (BuildConfig.VELORA_STANDALONE) {
                cell.setMinimumHeight(dp(52));
                cellParams.setMargins(dp(2), 0, dp(2), 0);
            }
            bottomNav.addView(cell, cellParams);
        }
        if (BuildConfig.VELORA_STANDALONE) {
            LinearLayout.LayoutParams navParams = new LinearLayout.LayoutParams(-1, -2);
            navParams.setMargins(dp(12), 0, dp(12), dp(6));
            root.addView(bottomNav, navParams);
        } else root.addView(bottomNav);
        animateShellEntrance(bottomNav, 90L);
    }

    private void addHeaderAction(LinearLayout target, String glyph, String label, Runnable action) {
        TextView button = text(glyph, 21, BuildConfig.VELORA_STANDALONE ? accentColor : MUTED, false);
        button.setGravity(Gravity.CENTER);
        button.setContentDescription(label);
        button.setFocusable(true);
        button.setOnClickListener(v -> action.run());
        installPressFeedback(button);
        target.addView(button, new LinearLayout.LayoutParams(dp(BuildConfig.VELORA_STANDALONE ? 44 : 39), dp(44)));
    }

    private void loadAppearancePreferences() {
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        accentColor = prefs.getInt("ui_accent", ACCENT);
        uiFont = prefs.getString("ui_font", BuildConfig.VELORA_LIRAVA_PREVIEW ? "sans-serif" : "serif");
        lyricsFont = prefs.getString("lyrics_font", BuildConfig.VELORA_LIRAVA_PREVIEW ? "sans-serif" : "serif");
        lyricsTextSize = prefs.getInt("lyrics_text_size", 26);
        lyricsAutoScroll = prefs.getBoolean("lyrics_auto_scroll", true);
        lyricsTapToSeek = prefs.getBoolean("lyrics_tap_to_seek", true);
        lyricsAutoOpen = prefs.getBoolean("lyrics_auto_open", true);
        lyricsWordHighlightEnabled = prefs.getBoolean("lyrics_word_highlight", true);
        lyricsBetterLyricsEnabled = prefs.getBoolean("lyrics_provider_betterlyrics", true);
        lyricsLrclibEnabled = prefs.getBoolean("lyrics_provider_lrclib", true);
        lyricsKuGouEnabled = prefs.getBoolean("lyrics_provider_kugou", true);
        lyricsLyricsPlusEnabled = prefs.getBoolean("lyrics_provider_lyricsplus", true);
        lyricsPaxsenixEnabled = prefs.getBoolean("lyrics_provider_paxsenix", true);
        lyricsZemerEnabled = prefs.getBoolean("lyrics_provider_zemer", true);
        lyricsYouTubeMusicEnabled = prefs.getBoolean("lyrics_provider_youtube_music", true);
        lyricsYouTubeSubtitleEnabled = prefs.getBoolean("lyrics_provider_youtube_subtitle", true);
        lyricsTranslationLanguage = prefs.getString("lyrics_translation_language", "id");
        lyricsProviderOrder = prefs.getString("lyrics_provider_order",
                "Zemer,BetterLyrics,LRCLIB,LyricsPlus,KuGou,Paxsenix,YouTubeMusic,YouTubeSubtitle");
        saveSearchHistory = prefs.getBoolean("save_search_history", true);
        playbackSpeed = Math.max(0.25f, Math.min(2.0f, prefs.getFloat("playback_speed", 1.0f)));
        playbackPitchLock = prefs.getBoolean("playback_pitch_lock", true);
        skipSilenceEnabled = prefs.getBoolean("skip_silence", false);
        bassBoostLevel = Math.max(0, Math.min(100, prefs.getInt("audio_bass_boost", 0)));
        reverbLevel = Math.max(0, Math.min(100, prefs.getInt("audio_reverb", 0)));
        equalizerPreset = prefs.getString("audio_eq_preset", "Flat");
        miniWaveformEnabled = prefs.getBoolean("mini_waveform", !BuildConfig.VELORA_STANDALONE);
        veloraInterfaceMotion = prefs.getBoolean("velora_interface_motion", true);
        veloraPlayerAmbient=prefs.getBoolean("velora_player_ambient",true);
        veloraRemainingTime=prefs.getBoolean("velora_remaining_time",false);
        gridCellSize = Math.max(0, Math.min(2, prefs.getInt("grid_cell_size", 1)));
        displayScale = Math.max(0.9f, Math.min(1.1f, prefs.getFloat("display_scale", 1.0f)));
        showLikedShelf = prefs.getBoolean("home_show_liked", true);
        showSpeedDialShelf = prefs.getBoolean("home_show_speed_dial", true);
        showRecommendationsShelf = prefs.getBoolean("home_show_recommendations", true);
        showPlaylistsShelf = prefs.getBoolean("home_show_playlists", true);
        showChartsShelf = prefs.getBoolean("home_show_charts", true);
        showDjShelf = prefs.getBoolean("home_show_dj", true);
        veloraShowRecentShelf = prefs.getBoolean("velora_home_show_recent", true);
    }

    private void persistAppearance() {
        getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                .putInt("ui_accent", accentColor)
                .putString("ui_font", uiFont)
                .putString("lyrics_font", lyricsFont)
                .putInt("lyrics_text_size", lyricsTextSize)
                .putBoolean("lyrics_auto_scroll", lyricsAutoScroll)
                .putBoolean("lyrics_tap_to_seek", lyricsTapToSeek)
                .putBoolean("lyrics_auto_open", lyricsAutoOpen)
                .putBoolean("lyrics_word_highlight", lyricsWordHighlightEnabled)
                .putBoolean("lyrics_provider_betterlyrics", lyricsBetterLyricsEnabled)
                .putBoolean("lyrics_provider_lrclib", lyricsLrclibEnabled)
                .putBoolean("lyrics_provider_kugou", lyricsKuGouEnabled)
                .putBoolean("lyrics_provider_lyricsplus", lyricsLyricsPlusEnabled)
                .putBoolean("lyrics_provider_paxsenix", lyricsPaxsenixEnabled)
                .putBoolean("lyrics_provider_zemer", lyricsZemerEnabled)
                .putBoolean("lyrics_provider_youtube_music", lyricsYouTubeMusicEnabled)
                .putBoolean("lyrics_provider_youtube_subtitle", lyricsYouTubeSubtitleEnabled)
                .putString("lyrics_translation_language", lyricsTranslationLanguage)
                .putString("lyrics_provider_order", lyricsProviderOrder)
                .putBoolean("save_search_history", saveSearchHistory)
                .putFloat("playback_speed", playbackSpeed)
                .putBoolean("playback_pitch_lock", playbackPitchLock)
                .putBoolean("skip_silence", skipSilenceEnabled)
                .putInt("audio_bass_boost", bassBoostLevel)
                .putInt("audio_reverb", reverbLevel)
                .putString("audio_eq_preset", equalizerPreset)
                .putBoolean("mini_waveform", miniWaveformEnabled)
                .putBoolean("velora_interface_motion", veloraInterfaceMotion)
                .putBoolean("velora_player_ambient",veloraPlayerAmbient)
                .putBoolean("velora_remaining_time",veloraRemainingTime)
                .putInt("grid_cell_size", gridCellSize)
                .putFloat("display_scale", displayScale)
                .putBoolean("home_show_liked", showLikedShelf)
                .putBoolean("home_show_speed_dial", showSpeedDialShelf)
                .putBoolean("home_show_recommendations", showRecommendationsShelf)
                .putBoolean("home_show_playlists", showPlaylistsShelf)
                .putBoolean("home_show_charts", showChartsShelf)
                .putBoolean("home_show_dj", showDjShelf)
                .putBoolean("velora_home_show_recent", veloraShowRecentShelf)
                .apply();
    }

    private void connectPlaybackService() {
        SessionToken token = new SessionToken(this, new ComponentName(this, MusicPlaybackService.class));
        controllerFuture = new MediaController.Builder(this, token).buildAsync();
        controllerFuture.addListener(() -> {
            if (activityDestroyed || isFinishing() || isDestroyed()) return;
            try {
                controller = controllerFuture.get();
                Log.i(TAG, "Playback controller connected; pendingTrack=" + (pendingTrack != null));
                controller.addListener(playerListener);
                if (pendingTrack == null) {
                    restorePlaybackQueueIfEmpty();
                    syncCurrentTrackFromController();
                }
                applyPlaybackParameters();
                updateMiniPlayer();
                if (pendingTrack != null) {
                    MusicTrack track = pendingTrack;
                    List<MusicTrack> queue = pendingQueue;
                    pendingTrack = null;
                    pendingQueue = null;
                    playTrack(track, queue);
                }
            } catch (Exception e) {
                Log.e(TAG, "Playback controller connection failed.", e);
                if (!activityDestroyed && !isFinishing() && !isDestroyed()) {
                    toast("Pemutar belum dapat disiapkan. Coba buka ulang aplikasi.");
                }
            }
        }, ContextCompat.getMainExecutor(this));
    }

    private void syncCurrentTrackFromController() {
        if (controller == null) return;
        MediaItem item = controller.getCurrentMediaItem();
        if (item == null || item.mediaId == null || item.mediaId.trim().isEmpty()) return;

        MusicTrack match = trackIndex.get(item.mediaId);
        if (match == null) {
            match = PodcastStore.findTrack(this, item.mediaId);
        }
        if (match == null) {
            MusicQueueStore.Snapshot snapshot = MusicQueueStore.load(
                    getSharedPreferences(PREFS, MODE_PRIVATE));
            if (snapshot != null) {
                for (MusicTrack candidate : snapshot.tracks) {
                    if (candidate != null && item.mediaId.equals(candidate.key())
                            && isNativePlayableTrack(candidate)) {
                        match = candidate;
                        break;
                    }
                }
            }
        }
        if (match == null) return;
        currentTrack = match;
        trackIndex.put(match.key(), match);
        if (controller.isPlaying()) {
            if (history.isEmpty() || !history.get(0).key().equals(match.key())) {
                addHistory(match);
            }
            maybeStartAutomaticAiLyrics(match);
        }
    }

    private void showPage(String target) {
        if (activityDestroyed || isFinishing() || isDestroyed() || pageHost == null) return;
        if (BuildConfig.VELORA_STANDALONE && "now".equals(target) && !"now".equals(page)) {
            veloraPlayerOrigin = page;
            veloraPlayerScroll = scroll == null ? 0 : scroll.getScrollY();
        }
        final String route = "settings".equals(target) ? target + "/" + veloraSettingsGroup
                : "library".equals(target) && BuildConfig.VELORA_STANDALONE ? target + "/" + libraryFilter
                : "search".equals(target) && BuildConfig.VELORA_STANDALONE && veloraOnlineBrowse
                        ? target + "/online-browse" : target;
        final boolean routeChanged = !renderedVeloraRoute.equals(route);
        if(routeChanged){
            veloraHomeScrollArmed=false;veloraHomeTouchActive=false;veloraHomeRenderDeferred=false;
            if(veloraSearchDebounce!=null){main.removeCallbacks(veloraSearchDebounce);veloraSearchDebounce=null;}
        }
        renderedVeloraRoute = route;
        page = target;
        if (!"search".equals(target)) cancelVeloraTitleVoice();
        if (shellHeader != null) {
            shellHeader.setVisibility("now".equals(target) ? View.GONE : View.VISIBLE);
        }
        if (headerTitle != null) {
            String title = "search".equals(target) ? "Cari"
                    : "browse".equals(target) ? "Jelajahi"
                    : "library".equals(target) ? "Pustaka"
                    : "playlists".equals(target) ? "Playlist"
                    : "history".equals(target) ? (BuildConfig.VELORA_STANDALONE ? "Riwayat" : "Played")
                    : "stats".equals(target) ? "Statistik"
                    : "settings".equals(target) ? "Pengaturan"
                    : "now".equals(target) ? "Sedang diputar" : "Beranda";
            headerTitle.setText(BuildConfig.VELORA_STANDALONE && "home".equals(target) ? "Velora" : title);
        }
        if (bottomNav != null) {
            bottomNav.setVisibility("now".equals(target) ? View.GONE : View.VISIBLE);
        }
        stopVeloraPageMotion();
        stopPlaybackAnimations();
        stopAmbientAnimations();
        ambientAnimations.clear();
        cancelAnimationsRecursively(pageHost);
        nowPlayingArtwork = null;
        nowPlayingAura = null;
        visualizerAnimations.clear();
        activeVeloraSearchInput = null;
        activeVeloraSearchResultHost = null;
        veloraSearchRenderDeferred = false;
        pageHost.removeAllViews();
        main.removeCallbacks(progressTick);
        nowSeek = null;
        nowTime = null;
        nowDuration = null;
        nowPlayButton = null;
        nowSpeedButton = null;
        switch (target) {
            case "browse": pageHost.addView(buildBrowsePage()); break;
            case "search": pageHost.addView(buildSearchPage()); break;
            case "library": pageHost.addView(buildLibraryPage()); break;
            case "playlists": pageHost.addView(buildPlaylistsPage()); break;
            case "history": pageHost.addView(buildHistoryPage()); break;
            case "stats": pageHost.addView(buildStatsPage()); break;
            case "settings": pageHost.addView(buildSettingsPage()); break;
            case "now": pageHost.addView(buildNowPlayingPage()); main.post(progressTick); break;
            default: page = "home"; pageHost.addView(buildHomePage()); break;
        }
        updateNavigation();
        updateMiniPlayer();
        scroll.scrollTo(0, 0);
        if (BuildConfig.VELORA_STANDALONE) {
            pageHost.animate().cancel();
            pageHost.setAlpha(1f);
            pageHost.setTranslationY(0f);
            if (routeChanged && pageHost.getChildCount() > 0) {
                animateVeloraRoute(pageHost.getChildAt(0), target);
            }
            return;
        }
        if (pageHost.getChildCount() > 0) {
            animatePageTree(pageHost.getChildAt(0), new int[]{0}, 0);
        }
        startAmbientAnimations();
        pageHost.animate().cancel();
        pageHost.setAlpha(0.94f);
        pageHost.setTranslationY(dp(8));
        pageHost.animate().alpha(1f).translationY(0f)
                .setDuration(220L).setInterpolator(new LinearInterpolator()).start();
    }

    private void refreshCurrentPagePreservingScroll() {
        if (activityDestroyed || scroll == null || pageHost == null) return;
        final String target = page;
        if(BuildConfig.VELORA_STANDALONE && "search".equals(target)&&activeVeloraSearchResultHost!=null
                &&activeVeloraSearchInput!=null&&activeVeloraSearchInput.isAttachedToWindow()
                &&selectedCollectionTitle.isEmpty()){
            if(veloraSearchTouchActive||!searchQuery.equals(activeVeloraSearchInput.getText().toString().trim())){
                veloraSearchRenderDeferred=true;return;
            }
            refreshVeloraSearchResultRegion();return;
        }
        if(BuildConfig.VELORA_STANDALONE&&"home".equals(target)&&veloraHomeTouchActive){
            veloraHomeRenderDeferred=true;return;
        }
        final int previousY=scroll.getScrollY();
        final int serial=++veloraScrollRestoreSerial;
        veloraRestoringScroll=true;
        veloraHomeScrollArmed=false;
        showPage(target);
        scroll.post(() -> {
            if(serial!=veloraScrollRestoreSerial)return;
            try{if(!activityDestroyed&&target.equals(page)&&scroll!=null)scroll.scrollTo(0,previousY);}
            finally{veloraRestoringScroll=false;}
        });
    }

    private void cancelSearchTasks() {
        cancelLiravaResolve();
        searchGeneration++;
        liravaCatalogueReferences.clear();
        for (Future<?> task : searchTasks) {
            if (task != null) task.cancel(true);
        }
        searchTasks.clear();searchIo.purge();
    }

    private void showLiravaRadio() {
        List<MusicTrack> stations = VeloraLiravaRadio.stations();
        String[] labels = new String[stations.size()];
        for (int i=0;i<labels.length;i++) labels[i]=stations.get(i).title;
        new AlertDialog.Builder(this).setTitle("Radio live · FLAC")
            .setItems(labels,(dialog,which)->{
                MusicTrack track=stations.get(which);
                playTrack(track,Collections.singletonList(track));
            }).setNegativeButton("Tutup",null).show();
    }

    private LinearLayout buildHomePage() {
        if (BuildConfig.VELORA_STANDALONE) return buildVeloraEditorialHome();
        LinearLayout pageView = column();

        String greeting = "Selamat datang kembali";
        if (BuildConfig.VELORA_STANDALONE) {
            int hour = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY);
            greeting = hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang"
                    : hour < 19 ? "Selamat sore" : "Selamat malam";
        }
        TextView welcome = serifText(greeting, BuildConfig.VELORA_STANDALONE ? 33 : 27, TEXT, false);
        welcome.setPadding(0, dp(5), 0, dp(BuildConfig.VELORA_STANDALONE ? 12 : 2));
        ViewCompat.setAccessibilityHeading(welcome, BuildConfig.VELORA_STANDALONE);
        pageView.addView(welcome);
        if (BuildConfig.VELORA_LIRAVA_PREVIEW) {
            addSection(pageView, "Radio lossless", "Pilih stasiun", this::showLiravaRadio);
            TextView radio = pill("Radio Paradise · FLAC", PANEL_ALT, TEXT);
            radio.setMinHeight(dp(48));
            radio.setContentDescription("Pilih stasiun radio FLAC");
            radio.setOnClickListener(v -> showLiravaRadio());
            pageView.addView(radio);
        }
        if (!BuildConfig.VELORA_STANDALONE) {
            TextView subtitle = text("Musik pilihan untuk menemani harimu", 12, MUTED, false);
            subtitle.setPadding(0, 0, 0, dp(12));
            pageView.addView(subtitle);
        }

        if (!BuildConfig.VELORA_STANDALONE) {
        TextView recognize = pill("◉  Kenali lagu sekitar", PANEL_ALT, TEXT);
        recognize.setGravity(Gravity.CENTER);
        recognize.setContentDescription("Kenali lagu dari suara sekitar menggunakan mikrofon");
        recognize.setBackground(outlined(PANEL_ALT, LINE, 16));
        recognize.setOnClickListener(v -> requestAmbientSongRecognition());
        LinearLayout.LayoutParams recognizeParams = new LinearLayout.LayoutParams(-1, dp(46));
        recognizeParams.setMargins(0, 0, 0, dp(12));
        pageView.addView(recognize, recognizeParams);
        installPressFeedback(recognize);

        TextView podcasts = pill("♫  Podcast RSS", PANEL, TEXT);
        podcasts.setGravity(Gravity.CENTER);
        podcasts.setBackground(outlined(PANEL, LINE, 16));
        podcasts.setContentDescription("Kelola langganan podcast RSS dan Atom");
        LinearLayout.LayoutParams podcastParams = new LinearLayout.LayoutParams(-1, dp(46));
        podcastParams.setMargins(0, 0, 0, dp(12));
        pageView.addView(podcasts, podcastParams);
        podcasts.setOnClickListener(v -> startActivity(new Intent(this, PodcastActivity.class)));
        installPressFeedback(podcasts);
        }

        List<MusicTrack> recentlyPlayed = new ArrayList<>();
        for (MusicTrack track : history) {
            if (canShowVeloraHomeTrack(track) && isNativePlayableTrack(track) && recentlyPlayed.size() < 12) {
                recentlyPlayed.add(track);
            }
        }
        if ((!BuildConfig.VELORA_STANDALONE || veloraShowRecentShelf) && !recentlyPlayed.isEmpty()) {
            addSection(pageView, BuildConfig.VELORA_STANDALONE ? "Baru diputar" : "Recently Played",
                    BuildConfig.VELORA_STANDALONE ? "Lihat riwayat" : "Played", () -> showPage("history"));
            if (BuildConfig.VELORA_STANDALONE) addTrackRows(pageView, recentlyPlayed, 1);
            else addTrackShelf(pageView, recentlyPlayed);
        }
        if (BuildConfig.VELORA_STANDALONE) {
            if (recentlyPlayed.isEmpty() && library.isEmpty()) {
                List<MusicTrack> picks = new ArrayList<>();
                for (MusicTrack track : veloraHomeTracks(trending)) {
                    if (isNativePlayableTrack(track) && picks.size() < 12) picks.add(track);
                }
                addSection(pageView, "Pilihan musik", "Cari lagu", () -> showPage("search"));
                if (!picks.isEmpty()) addTrackShelf(pageView, picks);
                else pageView.addView(emptyCard("Musik tersedia setelah sumber online terhubung."));
            }
            if (showRecommendationsShelf) addPersonalRecommendations(pageView);
            addVeloraMoodGrid(pageView);
        }

        List<MusicTrack> likedTracks = new ArrayList<>();
        for (MusicTrack track : library) {
            if (canShowVeloraHomeTrack(track) && favorites.contains(track.key())
                    && isDisplayableTrack(track)) likedTracks.add(track);
        }
        if (showLikedShelf && (!BuildConfig.VELORA_STANDALONE || !likedTracks.isEmpty())) {
        addSection(pageView, "Liked Music", "Lihat semua", () -> {
            libraryFilter = "favorites";
            showPage("library");
        });
        if (likedTracks.isEmpty()) {
            pageView.addView(emptyCard("Lagu yang kamu sukai akan muncul di sini."));
        } else {
            addTrackShelf(pageView, likedTracks);
        }

        }

        if (showSpeedDialShelf) {
        List<MusicTrack> speedDial = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        List<List<MusicTrack>> speedSources = new ArrayList<>();
        speedSources.add(likedTracks);
        speedSources.add(recommendations);
        speedSources.add(trending);
        speedSources.add(djMixes);
        speedSources.add(library);
        for (List<MusicTrack> source : speedSources) {
            for (MusicTrack track : source) {
                if (canShowVeloraHomeTrack(track) && isNativePlayableTrack(track)
                        && seen.add(track.key())) speedDial.add(track);
                if (speedDial.size() >= 12) break;
            }
            if (speedDial.size() >= 12) break;
        }
        if (!BuildConfig.VELORA_STANDALONE || !speedDial.isEmpty()) {
        addSection(pageView, "Speed dial", "Putar cepat", () -> {
            if (!speedDial.isEmpty()) playTrack(speedDial.get(0), speedDial);
        });
        if (speedDial.isEmpty()) {
            pageView.addView(emptyCard("Putar atau tambahkan lagu untuk mengisi Speed dial."));
        } else {
            addTrackShelf(pageView, speedDial);
        }
        }

        }

        if (!BuildConfig.VELORA_STANDALONE && showRecommendationsShelf) addPersonalRecommendations(pageView);

        if (showPlaylistsShelf && (!BuildConfig.VELORA_STANDALONE || !playlists.isEmpty())) {
        addSection(pageView, "Playlist kamu", "Lihat semua", () -> showPage("playlists"));
        if (playlists.isEmpty()) {
            pageView.addView(emptyCard("Buat playlist untuk mengelompokkan lagu pilihanmu."));
        } else {
            int shown = 0;
            for (Map.Entry<String, ArrayList<String>> entry : playlists.entrySet()) {
                if (shown++ >= 4) break;
                LinearLayout playlistCard = row();
                playlistCard.setGravity(Gravity.CENTER_VERTICAL);
                playlistCard.setPadding(dp(13), dp(12), dp(13), dp(12));
                playlistCard.setBackground(outlined(PANEL, LINE, 17));
                TextView glyph = text("♫", 24, accentColor, true);
                playlistCard.addView(glyph, new LinearLayout.LayoutParams(dp(42), dp(42)));
                LinearLayout meta = column();
                meta.addView(text(entry.getKey(), 14, TEXT, true));
                meta.addView(text(entry.getValue().size() + " lagu", 10, MUTED, false));
                playlistCard.addView(meta, new LinearLayout.LayoutParams(0, -2, 1));
                playlistCard.addView(text("›", 23, MUTED, false));
                LinearLayout.LayoutParams playlistParams = new LinearLayout.LayoutParams(-1, -2);
                playlistParams.setMargins(0, dp(6), 0, 0);
                pageView.addView(playlistCard, playlistParams);
                playlistCard.setOnClickListener(v -> {
                    selectedPlaylist = entry.getKey();
                    showPage("playlists");
                });
            }
        }

        }

        List<MusicTrack> homeTrending = veloraHomeTracks(trending);
        List<MusicTrack> homeCharts = veloraHomeTracks(indonesiaCharts);
        List<MusicTrack> homeDj = veloraHomeTracks(djMixes);
        if (showChartsShelf) {
        if (!homeTrending.isEmpty()) {
            addSection(pageView, "Lagu populer", "Charts", this::loadShazamCharts);
            addTrackShelf(pageView, new ArrayList<>(homeTrending.subList(0, Math.min(16, homeTrending.size()))));
        } else if (!BuildConfig.VELORA_STANDALONE) {
            addSection(pageView, "Lagu populer", "Charts", this::loadShazamCharts);
            pageView.addView(emptyCard(trendingLoadComplete
                    ? "Lagu populer belum tersedia." : "Memuat lagu populer…"));
        }
        if (!homeCharts.isEmpty()) {
            addSection(pageView, "Top 50 Indonesia", "Lihat semua", this::loadShazamCharts);
            addDiscoveryTrackShelf(pageView, homeCharts, 12);
        } else if (!BuildConfig.VELORA_STANDALONE && !indonesiaChartsLoadComplete) {
            addSection(pageView, "Top 50 Indonesia", "Charts", this::loadShazamCharts);
            pageView.addView(emptyCard("Memuat chart Indonesia…"));
        }

        }

        if (!BuildConfig.VELORA_STANDALONE) {
        addSection(pageView, "Mood & Genre", "Jelajahi", null);
        String[][] genres = {
                {"Pop", "Pop"}, {"Dangdut", "Dangdut"}, {"Hip Hop", "Hip Hop"},
                {"Rock", "Rock"}, {"Indie", "Indie"}, {"Santai", "Santai"},
                {"Semangat", "Semangat"}, {"Galau", "Galau"},
                {"Akustik", "Akustik"}, {"K-Pop", "K-Pop"}
        };
        int[] genreColors = {
                Color.rgb(177, 62, 104), Color.rgb(194, 125, 54),
                Color.rgb(111, 83, 155), Color.rgb(62, 107, 145),
                Color.rgb(49, 126, 103), Color.rgb(70, 126, 137),
                Color.rgb(190, 91, 55), Color.rgb(119, 79, 116),
                Color.rgb(129, 105, 70), Color.rgb(154, 71, 107)
        };
        for (int i = 0; i < genres.length; i += 2) {
            LinearLayout genreRow = row();
            for (int j = i; j < Math.min(i + 2, genres.length); j++) {
                final String query = genres[j][1];
                TextView tile = pill(genres[j][0], genreColors[j], Color.WHITE);
                tile.setTextSize(13);
                tile.setGravity(Gravity.CENTER_VERTICAL);
                tile.setPadding(dp(17), dp(12), dp(14), dp(12));
                tile.setBackground(rounded(genreColors[j], 15));
                tile.setContentDescription("Cari genre " + genres[j][0]);
                tile.setOnClickListener(v -> searchPreset(query));
                installPressFeedback(tile);
                LinearLayout.LayoutParams tileParams = new LinearLayout.LayoutParams(0, dp(62), 1);
                tileParams.setMargins(0, 0, j % 2 == 0 ? dp(9) : 0, dp(9));
                genreRow.addView(tile, tileParams);
            }
            pageView.addView(genreRow);
        }

        }

        if (showDjShelf && (!BuildConfig.VELORA_STANDALONE || !homeDj.isEmpty())) {
        LinearLayout djHeadingRow = row();
        djHeadingRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView djHeading = serifText("DJ & Remix", 22, TEXT, false);
        djHeadingRow.addView(djHeading, new LinearLayout.LayoutParams(0, -2, 1));
        TextView djMore = text("Lihat semua", 11, accentColor, true);
        djHeadingRow.addView(djMore);
        LinearLayout.LayoutParams djHeadingParams = new LinearLayout.LayoutParams(-1, -2);
        djHeadingParams.setMargins(0, dp(16), 0, dp(4));
        pageView.addView(djHeadingRow, djHeadingParams);
        djMore.setOnClickListener(v -> {
            collectionTracks.clear();
            collectionTracks.addAll(homeDj);
            selectedCollectionTitle = "DJ & Remix · " + homeDj.size() + " track";
            showPage("search");
        });
        if (homeDj.isEmpty()) {
            pageView.addView(emptyCard(djMixesLoadComplete
                    ? "Belum ada DJ mix dengan audio langsung yang tersedia."
                    : "Memuat DJ mix dan remix…"));
        } else {
            addTrackShelf(pageView, new ArrayList<>(homeDj.subList(0, Math.min(20, homeDj.size()))));
        }

        }

        LinearLayout personalActions = row();
        TextView addMp3 = pill("＋ Tambah musik", PANEL, accentColor);
        TextView addUrl = pill("URL stream", PANEL, TEXT);
        addUrl.setBackground(outlined(PANEL, LINE, 16));
        personalActions.addView(addMp3, new LinearLayout.LayoutParams(0, dp(46), 1));
        LinearLayout.LayoutParams urlParams = new LinearLayout.LayoutParams(0, dp(46), 1);
        urlParams.setMargins(dp(8), 0, 0, 0);
        personalActions.addView(addUrl, urlParams);
        LinearLayout.LayoutParams actionsParams = new LinearLayout.LayoutParams(-1, -2);
        actionsParams.setMargins(0, dp(18), 0, dp(8));
        pageView.addView(personalActions, actionsParams);
        addMp3.setOnClickListener(v -> openAudioPicker());
        addUrl.setOnClickListener(v -> showAddStreamDialog());

        return pageView;
    }

    private List<MusicTrack> veloraHomeFeed() {
        LinkedHashMap<String, MusicTrack> all = new LinkedHashMap<>();
        if (!VeloraNetworkTest.hasConnection(this)) {
            for (List<MusicTrack> group : Arrays.asList(library, history)) {
                for (MusicTrack t : group) if (isVeloraDeviceTrack(t) && canShowVeloraHomeTrack(t)
                        && isNativePlayableTrack(t)) all.putIfAbsent(t.key(),t);
            }
            return VeloraEditorialFeed.distinct(new ArrayList<>(all.values()));
        }
        for (List<MusicTrack> group : Arrays.asList(trending, showDjShelf ? djMixes : Collections.<MusicTrack>emptyList(), veloraHomeExtra)) {
            for (MusicTrack t : group) if (canShowVeloraHomeTrack(t) && isNativePlayableTrack(t))
                all.putIfAbsent(t.key(), t);
        }
        List<MusicTrack> ordered=VeloraEditorialFeed.distinct(new ArrayList<>(all.values()));
        ordered.sort((a,b)->Integer.compare(veloraHomeQuality(b),veloraHomeQuality(a)));
        // Keep previously displayed rows in order when another source or page arrives.
        Set<String> currentKeys=new HashSet<>();
        for(MusicTrack t:ordered)currentKeys.add(t.key());
        veloraHomePinnedOrder.entrySet().removeIf(row->!currentKeys.contains(row.getKey()));
        for(MusicTrack t:ordered)veloraHomePinnedOrder.putIfAbsent(t.key(),t);
        return new ArrayList<>(veloraHomePinnedOrder.values());
    }

    private int veloraHomeQuality(MusicTrack track) {
        int score=VeloraOpenRecording.isCuratedTrack(track)?8:0;
        if(!veloraSearchArtist(track).isEmpty()) score+=2;
        if(!track.artworkUrl.isEmpty()) score+=4;
        if(!track.licenseUrl.isEmpty()) score+=2;
        return score;
    }

    private LinearLayout buildVeloraEditorialHome() {
        LinearLayout view = column();
        int hour = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY);
        String hello = hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 19 ? "Selamat sore" : "Selamat malam";
        TextView greeting = serifText(hello, 27, TEXT, false);
        greeting.setPadding(0, dp(12), 0, dp(16)); view.addView(greeting);
        if(showChartsShelf){
            LinearLayout discover=row();
            String[] choices={"Tangga lagu","Rilisan baru"};String[] ids={"chart","added"};
            for(int k=0;k<choices.length;k++){
                final String panel=ids[k];
                TextView tile=pill(choices[k]+"  ›",PANEL_ALT,TEXT);
                tile.setTextSize(13);tile.setContentDescription(choices[k]);
                tile.setBackground(glassCard(k==0?Color.rgb(54,44,76):Color.rgb(34,55,66),PANEL,LINE,20));
                LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,dp(56),1);lp.setMargins(k==0?0:dp(8),0,0,0);
                discover.addView(tile,lp);tile.setOnClickListener(v->openVeloraDiscovery(panel));installPressFeedback(tile);
            }
            LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.setMargins(0,0,0,dp(14));view.addView(discover,lp);
        }
        List<MusicTrack> tracks = veloraHomeFeed();
        if (!tracks.isEmpty()) {
            List<MusicTrack> quickPicks=new ArrayList<>();
            Set<String> used=new HashSet<>();
            List<MusicStatsStore.TrackStat> ranked=new ArrayList<>(MusicStatsStore.getRecentlyPlayed(this,150));
            ranked.sort((a,b)->Integer.compare(b.plays,a.plays));
            for(MusicStatsStore.TrackStat stat:ranked) {
                MusicTrack item=trackIndex.get(stat.mediaId);
                if(item!=null&&isNativePlayableTrack(item)&&!VeloraEditorialFeed.genericCollection(item.title)
                        &&(VeloraNetworkTest.hasConnection(this)||isVeloraDeviceTrack(item))&&used.add(item.key()))quickPicks.add(item);
                if(quickPicks.size()>=6)break;
            }
            for(MusicTrack item:tracks){if(quickPicks.size()>=6)break;if(used.add(item.key()))quickPicks.add(item);}
            addVeloraQuickMusicGrid(view,quickPicks);
        } else {
            LinearLayout loading = veloraSurface(view, Color.rgb(43,44,66), BG, 25);
            loading.addView(text(VeloraNetworkTest.hasConnection(this) ? "Menyiapkan musik…" : "Sedang offline", 16, TEXT, true));
            if (VeloraNetworkTest.hasConnection(this) && !trendingLoadComplete) {
                android.widget.ProgressBar spin = new android.widget.ProgressBar(this, null, android.R.attr.progressBarStyleSmall);
                spin.setIndeterminateTintList(android.content.res.ColorStateList.valueOf(accentColor));
                loading.addView(spin,new LinearLayout.LayoutParams(dp(24),dp(24)));
            }
        }
        if (veloraShowRecentShelf && !history.isEmpty()) {
            List<MusicTrack> recent = new ArrayList<>();
            for (MusicTrack t : history) if (isNativePlayableTrack(t) && !VeloraEditorialFeed.genericCollection(t.title) && (VeloraNetworkTest.hasConnection(this) || isVeloraDeviceTrack(t)) && recent.size() < 6) recent.add(t);
            if (!recent.isEmpty()) { addSection(view,"Lanjut dengarkan","",null); addTrackShelf(view,VeloraEditorialFeed.distinct(recent)); }
        }
        if(showLikedShelf){List<MusicTrack> liked=new ArrayList<>();for(MusicTrack t:library)if(favorites.contains(t.key())&&isNativePlayableTrack(t)&&(VeloraNetworkTest.hasConnection(this)||isVeloraDeviceTrack(t))&&liked.size()<8)liked.add(t);
            if(!liked.isEmpty()){addSection(view,"Favorit","",null);addTrackShelf(view,liked);}}
        HorizontalScrollView quick = new HorizontalScrollView(this); quick.setHorizontalScrollBarEnabled(false);
        LinearLayout tiles = row();
        for (String label : new String[]{"Pop Indonesia","DJ","Global","Santai","K-Pop","Radio"}) {
            TextView chip = pill(label, PANEL_ALT, TEXT); chip.setBackground(outlined(PANEL_ALT,LINE,22));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2,dp(40)); lp.rightMargin=dp(8);
            tiles.addView(chip,lp); installPressFeedback(chip);
            chip.setOnClickListener(v -> { if ("Radio".equals(label) && BuildConfig.VELORA_LIRAVA_PREVIEW) showLiravaRadio();
                else if ("Global".equals(label)) searchPreset("english pop"); else searchPreset(label); });
        }
        quick.addView(tiles); LinearLayout.LayoutParams quickParams=new LinearLayout.LayoutParams(-1,-2);
        quickParams.setMargins(0,showChartsShelf?0:dp(22),0,dp(12));view.addView(quick,quickParams);
        addSection(view,"Untuk kamu","",null);
        int count = Math.min(tracks.size(), veloraHomeVisible);
        if (count > 0) addTrackRows(view,tracks,count);
        if (veloraHomeLoading) {
            android.widget.ProgressBar indicator = new android.widget.ProgressBar(this,null,android.R.attr.progressBarStyleSmall);
            indicator.setIndeterminateTintList(android.content.res.ColorStateList.valueOf(accentColor));
            view.addView(indicator,new LinearLayout.LayoutParams(dp(28),dp(28)));
        } else if (count > 0 && (count < tracks.size() || (!veloraHomeEnd && VeloraNetworkTest.hasConnection(this)))) {
            TextView more = text("Muat musik lainnya", 12, MUTED, false);
            more.setGravity(Gravity.CENTER); more.setPadding(0,dp(16),0,dp(16)); view.addView(more);
            more.setOnClickListener(v -> extendVeloraHome());
        }
        return view;
    }

    private void addVeloraQuickMusicGrid(LinearLayout target,List<MusicTrack> tracks) {
        for(int i=0;i<Math.min(6,tracks.size());i+=2){
            LinearLayout pair=row();
            for(int j=i;j<Math.min(i+2,tracks.size());j++){
                MusicTrack track=tracks.get(j);
                LinearLayout tile=row();tile.setGravity(Gravity.CENTER_VERTICAL);tile.setPadding(dp(6),dp(7),dp(7),dp(7));
                tile.setBackground(glassCard(Color.rgb(50,43,64),PANEL,LINE,16));
                ImageView cover=coverView(44);cover.setClipToOutline(true);loadArtwork(cover,track);tile.addView(cover);
                LinearLayout words=column();words.setPadding(dp(8),0,0,0);
                String name=VeloraDisplayMetadata.title(track.title,track.artist),artist=veloraSearchArtist(track);
                TextView label=text(name,12,TEXT,true);label.setMaxLines(2);label.setEllipsize(android.text.TextUtils.TruncateAt.END);words.addView(label);
                if(!artist.isEmpty()){TextView by=text(artist,10,MUTED,false);by.setSingleLine(true);by.setEllipsize(android.text.TextUtils.TruncateAt.END);words.addView(by);}
                tile.addView(words,new LinearLayout.LayoutParams(0,-2,1));tile.setContentDescription("Putar cepat: "+name);
                tile.setOnClickListener(v->playTrack(track,tracks));installPressFeedback(tile);
                LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,dp(68),1);lp.setMargins(j==i?0:dp(8),0,0,dp(8));pair.addView(tile,lp);
            }
            if(i+1>=tracks.size()){View filler=new View(this);pair.addView(filler,new LinearLayout.LayoutParams(0,dp(68),1));}
            target.addView(pair);
        }
    }

    private void maybeExtendVeloraHomeFromGesture() {
        if(!"home".equals(page)||scroll==null||pageHost==null)return;
        long elapsed=android.os.SystemClock.elapsedRealtime()-veloraHomeGestureAt;
        if(elapsed>1700L){veloraHomeScrollArmed=false;return;}
        if(!VeloraHomePaging.mayExtend(veloraHomeScrollArmed,veloraHomeTouchActive,veloraRestoringScroll,
                elapsed,scroll.getScrollY()+scroll.getHeight(),pageHost.getHeight(),dp(380)))return;
        // Consume before changes or restoration can trigger another scroll callback.
        veloraHomeScrollArmed=false;
        Log.i(TAG,"VeloraHomePage user swipe consumed");
        extendVeloraHome();
    }

    private void extendVeloraHome() {
        if (!"home".equals(page) || veloraHomeLoading || activityDestroyed) return;
        List<MusicTrack> available = veloraHomeFeed();
        if (veloraHomeVisible < available.size()) {
            veloraHomeVisible += 12; refreshCurrentPagePreservingScroll(); return;
        }
        if (veloraHomeEnd || !VeloraNetworkTest.hasConnection(this)) return;
        veloraHomeLoading = true;
        int offset = veloraHomeOffset;
        String[] periods = {"allTime","week","month","year"};
        String period = periods[Math.min(veloraHomeRound,periods.length-1)];
        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            try { result = MusicAudioUrlVerifier.filterVerified(fetchAudius("/tracks/trending?limit=12&offset=" + offset + "&time=" + period)); }
            catch (Exception ignored) {}
            final List<MusicTrack> received = result;
            main.post(() -> {
                veloraHomeLoading = false;
                if (activityDestroyed) return;
                veloraHomeOffset += 12;
                if (veloraHomeOffset >= 100) {
                    veloraHomeRound++; veloraHomeOffset=0;
                }
                if (veloraHomeRound >= periods.length) veloraHomeEnd = true;
                Set<String> keys = new HashSet<>();
                for (MusicTrack track : veloraHomeFeed()) keys.add(track.key());
                int added=0;
                for (MusicTrack track : received) if (keys.add(track.key())) {veloraHomeExtra.add(track);added++;}
                if(added>0)veloraHomeVisible+=12;
                // A duplicate or empty network page must not rebuild the displayed list.
                if ("home".equals(page)&&(added>0||veloraHomeEnd)) refreshCurrentPagePreservingScroll();
            });
        });
    }

    private boolean canShowVeloraHomeTrack(MusicTrack track) {
        if (track == null || !BuildConfig.VELORA_STANDALONE) return true;
        String title = MusicSearchRelevance.normalize(track.title);
        return !VeloraEditorialFeed.genericCollection(track.title)
                && !title.equals(MusicSearchRelevance.normalize(VeloraOpenRecording.GAMELAN.title))
                && !title.equals(MusicSearchRelevance.normalize(VeloraOpenRecording.SAMBA.title));
    }

    private List<MusicTrack> veloraHomeTracks(List<MusicTrack> source) {
        if (!BuildConfig.VELORA_STANDALONE) return source;
        List<MusicTrack> allowed = new ArrayList<>();
        for (MusicTrack track : source) if (canShowVeloraHomeTrack(track)) allowed.add(track);
        return VeloraEditorialFeed.distinct(allowed);
    }

    private void addVeloraMoodGrid(LinearLayout target) {
        addSection(target, "Mood & Genre", BuildConfig.VELORA_STANDALONE ? "" : "Jelajahi", BuildConfig.VELORA_STANDALONE ? null : () -> showPage("browse"));
        String[] moods = {"Santai", "Semangat", "Galau", "Pop Indonesia", "Dangdut", "DJ & Remix"};
        int[] backgrounds = {Color.rgb(41, 91, 99), Color.rgb(133, 64, 49),
                Color.rgb(92, 65, 112), Color.rgb(137, 52, 78),
                Color.rgb(115, 72, 43), Color.rgb(47, 76, 123)};
        for (int i = 0; i < moods.length; i += 2) {
            LinearLayout tiles = row();
            for (int j = i; j < i + 2; j++) {
                String mood = moods[j];
                TextView tile = pill(mood, backgrounds[j], Color.WHITE);
                tile.setGravity(Gravity.CENTER_VERTICAL);
                tile.setTextSize(14);
                tile.setContentDescription("Cari genre " + mood);
                tile.setFocusable(true);
                tile.setOnClickListener(v -> searchPreset(mood));
                installPressFeedback(tile);
                LinearLayout.LayoutParams size = new LinearLayout.LayoutParams(0, dp(55), 1f);
                size.setMargins(0, 0, j == i ? dp(8) : 0, dp(8));
                tiles.addView(tile, size);
            }
            target.addView(tiles, new LinearLayout.LayoutParams(-1, -2));
        }
    }

    private LinearLayout buildBrowsePage() {
        if (BuildConfig.VELORA_STANDALONE) return buildVeloraDiscoveryPage();
        LinearLayout pageView = column();
        pageView.addView(serifText("Jelajahi", 28, TEXT, false));
        pageView.addView(text("Charts · rilisan baru · mood & genre", 12, MUTED, false));

        LinearLayout discoveryTiles = row();
        addBrowseTile(discoveryTiles, "Charts", "Top 50 Indonesia", this::loadShazamCharts);
        addBrowseTile(discoveryTiles, "Rilisan Baru", "Cari rilisan terbaru", () -> searchPreset("new releases"));
        pageView.addView(discoveryTiles);

        addSection(pageView, "Trending", "Cari semua", () -> searchPreset("trending music"));
        if (!trending.isEmpty()) {
            addTrackShelf(pageView, new ArrayList<>(trending.subList(0, Math.min(16, trending.size()))));
        } else {
            pageView.addView(emptyCard(trendingLoadComplete
                    ? "Belum ada audio trending yang tersedia."
                    : "Memuat audio trending…"));
        }

        addSection(pageView, "Top 50 Indonesia", "Buka chart", this::loadShazamCharts);
        pageView.addView(text("Katalog chart; sebagian entri hanya metadata dan belum tentu memiliki stream yang dapat diputar.",
                10, MUTED, false));
        if (!indonesiaCharts.isEmpty()) {
            addDiscoveryTrackShelf(pageView, indonesiaCharts, 12);
        } else {
            pageView.addView(emptyCard(indonesiaChartsLoadComplete
                    ? "Chart Indonesia belum tersedia."
                    : "Memuat chart Indonesia…"));
        }

        addSection(pageView, "Mood", "", null);
        HorizontalScrollView moodScroll = new HorizontalScrollView(this);
        moodScroll.setHorizontalScrollBarEnabled(false);
        LinearLayout moodChips = row();
        String[][] moods = {
                {"Santai", "chill music"}, {"Semangat", "upbeat music"},
                {"Galau", "sad Indonesian songs"}, {"Fokus", "focus instrumental"},
                {"Nostalgia", "nostalgia hits"}, {"Pesta", "party dance music"},
                {"Romantis", "romantic love songs"}
        };
        for (String[] mood : moods) {
            TextView chip = pill(mood[0], PANEL, TEXT);
            chip.setBackground(outlined(PANEL, LINE, 15));
            LinearLayout.LayoutParams chipParams = new LinearLayout.LayoutParams(-2, dp(38));
            chipParams.setMargins(0, 0, dp(7), 0);
            moodChips.addView(chip, chipParams);
            chip.setOnClickListener(v -> searchPreset(mood[1]));
        }
        moodScroll.addView(moodChips);
        pageView.addView(moodScroll);

        addSection(pageView, "Genre", "", null);
        addSearchGenreChips(pageView);

        addSection(pageView, "DJ & Remix", "Cari semua", () -> searchPreset("DJ mix remix"));
        if (!djMixes.isEmpty()) {
            addTrackShelf(pageView, new ArrayList<>(djMixes.subList(0, Math.min(16, djMixes.size()))));
        } else {
            pageView.addView(emptyCard(djMixesLoadComplete
                    ? "Belum ada DJ mix yang dapat diputar."
                    : "Memuat DJ mix dan remix…"));
        }

        addPersonalRecommendations(pageView);
        return pageView;
    }

    private LinearLayout buildVeloraDiscoveryPage() {
        LinearLayout target=column();
        LinearLayout feature=veloraSurface(target,Color.rgb(44,40,71),BG,24);
        veloraEyebrow(feature,"TANGGA LAGU");feature.addView(serifText("Temukan musik",27,TEXT,true));
        
        String[][] opts={{"Populer","chart"},{"Rilisan baru","added"},{"Genre",""}};
        LinearLayout nav=row();
        for(String[] opt:opts){TextView chip=pill(opt[0],opt[1].equals(veloraDiscoveryPanel)?accentColor:PANEL_ALT,TEXT);
            LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,dp(42),1);lp.setMargins(dp(4),dp(8),dp(4),dp(8));
            nav.addView(chip,lp);chip.setOnClickListener(v->openVeloraDiscovery(opt[1]));}
        target.addView(nav);
        if("chart".equals(veloraDiscoveryPanel)){
            List<MusicTrack> nativeTracks=veloraHomeTracks(trending);
            nativeTracks.removeIf(t -> !isNativePlayableTrack(t));
            if(!nativeTracks.isEmpty()){addSection(target,"Lagu populer","",null);addTrackRows(target,nativeTracks,50);}
            else target.addView(emptyCard("Belum ada lagu yang dapat diputar."));
            List<MusicTrack> personal=new ArrayList<>();Set<String> seen=new HashSet<>();
            List<MusicStatsStore.TrackStat> ranked=new ArrayList<>(MusicStatsStore.getRecentlyPlayed(this,1000));
            ranked.sort((a,c)->Integer.compare(c.plays,a.plays));
            for(MusicStatsStore.TrackStat stat:ranked){MusicTrack t=trackIndex.get(stat.mediaId);if(t!=null&&isNativePlayableTrack(t)&&seen.add(t.key())&&personal.size()<15)personal.add(t);}
            if(!personal.isEmpty()){addSection(target,"Paling sering kamu putar","",null);addTrackRows(target,personal,personal.size());}
        }else if("added".equals(veloraDiscoveryPanel)){
            List<MusicTrack> tracks=VeloraReleaseFeed.merge(Collections.emptyList(),veloraAddedRows,System.currentTimeMillis());
            addSection(target,"Rilisan 30 hari terakhir","Segarkan",this::loadVeloraNewCatalogEntries);
            if(veloraAddedLoading && tracks.isEmpty()){
                android.widget.ProgressBar spinner=new android.widget.ProgressBar(this,null,android.R.attr.progressBarStyleSmall);
                spinner.setIndeterminateTintList(android.content.res.ColorStateList.valueOf(accentColor));
                target.addView(spinner,new LinearLayout.LayoutParams(dp(28),dp(28)));
            }
            if(tracks.isEmpty() && !veloraAddedLoading) target.addView(emptyCard(VeloraNetworkTest.hasConnection(this)
                    ? "Belum ada rilisan baru yang siap diputar." : "Hubungkan internet untuk melihat rilisan terbaru."));
            else if(!tracks.isEmpty()) addTrackRows(target,tracks,tracks.size());
        }else addVeloraMoodGrid(target);
        return target;
    }

    private void openVeloraDiscovery(String panel) {
        veloraDiscoveryPanel=panel;
        if("added".equals(panel)&&!veloraAddedLoading
                &&(!veloraAddedChecked||System.currentTimeMillis()-veloraAddedCheckedAt>5*60*1000L)
                &&VeloraNetworkTest.hasConnection(this)) loadVeloraNewCatalogEntries();
        else showPage("browse");
    }

    private void loadVeloraNewCatalogEntries() {
        if(activityDestroyed||searchIo.isShutdown()||veloraAddedLoading)return;
        if(!VeloraNetworkTest.hasConnection(this)){showPage("browse");return;}
        veloraAddedLoading=true;
        veloraAddedChecked=false;
        veloraAddedPending=3;
        showPage("browse");
        String[] feeds={VeloraReleaseFeed.path(0),VeloraReleaseFeed.path(1),"/tracks/trending?limit=12&time=week"};
        for(String feed:feeds) searchIo.submit(()->{
            List<MusicTrack> verified=Collections.emptyList();
            try{
                List<MusicTrack> tracks=VeloraReleaseFeed.merge(Collections.emptyList(),fetchAudius(feed),System.currentTimeMillis());
                tracks.removeIf(t->!isNativePlayableTrack(t));
                verified=MusicAudioUrlVerifier.filterVerified(tracks);
            }catch(Exception unavailable){Log.w(TAG,"Public recent catalog unavailable",unavailable);}
            final List<MusicTrack> result=verified;
            main.post(()->{
                if(activityDestroyed||isFinishing()||isDestroyed())return;
                List<MusicTrack> credited=new ArrayList<>();
                for(MusicTrack t:result){MusicTrack c=veloraWithoutUnlicensedCover(t);credited.add(c);trackIndex.put(c.key(),c);}
                List<MusicTrack> combined=VeloraReleaseFeed.merge(veloraAddedRows,credited,System.currentTimeMillis());
                veloraAddedRows.clear();veloraAddedRows.addAll(combined);
                if(--veloraAddedPending==0){veloraAddedLoading=false;veloraAddedChecked=true;veloraAddedCheckedAt=System.currentTimeMillis();}
                if("browse".equals(page)&&"added".equals(veloraDiscoveryPanel))refreshCurrentPagePreservingScroll();
            });
        });
    }

    private void addBrowseTile(LinearLayout target, String title, String subtitle, Runnable action) {
        LinearLayout tile = column();
        tile.setPadding(dp(13), dp(13), dp(11), dp(12));
        tile.setBackground(outlined(PANEL, LINE, 17));
        tile.addView(serifText(title, 16, TEXT, false));
        TextView detail = text(subtitle, 10, MUTED, false);
        detail.setPadding(0, dp(4), 0, 0);
        tile.addView(detail);
        tile.setOnClickListener(v -> action.run());
        installPressFeedback(tile);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(0, -2, 1);
        params.setMargins(0, dp(9), dp(8), dp(2));
        target.addView(tile, params);
    }

    private String recommendationSeedArtist() {
        Map<String, Integer> scores = new LinkedHashMap<>();
        for (String key : favorites) {
            MusicTrack track = trackIndex.get(key);
            if (track == null || track.artist.isEmpty()
                    || "unknown artist".equalsIgnoreCase(track.artist)) continue;
            scores.put(track.artist, scores.getOrDefault(track.artist, 0) + 3);
        }
        for (int i = 0; i < Math.min(history.size(), 12); i++) {
            MusicTrack track = history.get(i);
            if (track == null || track.artist.isEmpty()
                    || "unknown artist".equalsIgnoreCase(track.artist)) continue;
            scores.put(track.artist, scores.getOrDefault(track.artist, 0) + 2);
        }
        String selected = "";
        int highest = 0;
        for (Map.Entry<String, Integer> entry : scores.entrySet()) {
            if (entry.getValue() > highest) {
                selected = entry.getKey();
                highest = entry.getValue();
            }
        }
        return selected;
    }

    private void addPersonalRecommendations(LinearLayout target) {
        if (BuildConfig.VELORA_STANDALONE) {
            addVeloraLocalRecommendations(target);
            return;
        }
        if (recommendations.isEmpty() && !recommendationsLoading) return;

        String seed = recommendationSeedArtist();
        TextView heading = serifText("Untukmu", 22, TEXT, true);
        heading.setPadding(0, dp(20), 0, dp(6));
        target.addView(heading);
        target.setContentDescription(seed.isEmpty()
                ? "Rekomendasi musik" : "Rekomendasi berdasarkan riwayat dan favorit " + seed);

        if (recommendations.isEmpty()) {
            target.addView(text("Memuat rekomendasi…", 11, MUTED, false));
            return;
        }

        HorizontalScrollView recommendationScroll = new HorizontalScrollView(this);
        recommendationScroll.setHorizontalScrollBarEnabled(false);
        LinearLayout cards = row();
        List<MusicTrack> queue = new ArrayList<>(recommendations);
        for (MusicTrack track : queue) cards.addView(horizontalTrackCard(track, queue));
        recommendationScroll.addView(cards);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.setMargins(0, dp(10), 0, 0);
        target.addView(recommendationScroll, params);
    }

    private void addVeloraLocalRecommendations(LinearLayout target) {
        // Listening-derived data never leaves Velora. Only already imported audio is suggested.
        Map<String, Integer> artists = new LinkedHashMap<>();
        Set<String> heard = new HashSet<>();
        int rank = 0;
        for (MusicTrack track : history) {
            if (track == null) continue;
            heard.add(track.key());
            if ("home".equals(page) && !canShowVeloraHomeTrack(track)) continue;
            if (rank >= 12) continue;
            String artist = MusicSearchRelevance.normalize(veloraSearchArtist(track));
            if (artist.isEmpty() || !isNativePlayableTrack(track)) continue;
            artists.put(artist, artists.getOrDefault(artist, 0) + (12 - rank++));
        }
        if (artists.isEmpty()) return;

        List<MusicTrack> selected = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (MusicTrack track : library) {
            if (track == null || (!"local".equals(track.source) && !"offline".equals(track.source))
                    || !isNativePlayableTrack(track) || heard.contains(track.key())
                    || "home".equals(page) && !canShowVeloraHomeTrack(track)) continue;
            Uri audio = Uri.parse(track.playableUrl());
            if ("file".equals(audio.getScheme())
                    && (audio.getPath() == null || !new java.io.File(audio.getPath()).isFile())) continue;
            String artist = MusicSearchRelevance.normalize(veloraSearchArtist(track));
            if (artists.containsKey(artist) && seen.add(track.key())) selected.add(track);
        }
        if (selected.isEmpty()) return;
        selected.sort((a, b) -> Integer.compare(
                artists.get(MusicSearchRelevance.normalize(veloraSearchArtist(b))),
                artists.get(MusicSearchRelevance.normalize(veloraSearchArtist(a)))));
        List<MusicTrack> queue = new ArrayList<>(selected.subList(0, Math.min(8, selected.size())));
        TextView heading = serifText("Untukmu", 22, TEXT, true);
        heading.setPadding(0, dp(16), 0, dp(1));
        ViewCompat.setAccessibilityHeading(heading, true);
        target.addView(heading);
        target.addView(text("Dari pustaka dan riwayat di perangkat", 10, MUTED, false));
        HorizontalScrollView shelf = new HorizontalScrollView(this);
        shelf.setHorizontalScrollBarEnabled(false);
        LinearLayout cards = row();
        for (MusicTrack track : queue) {
            LinearLayout card = horizontalTrackCard(track, queue, true);
            card.setContentDescription("Rekomendasi: " + track.title);
            cards.addView(card);
        }
        shelf.addView(cards);
        target.addView(shelf);
    }

    private void loadRecommendations() {
        if (BuildConfig.VELORA_STANDALONE) return;
        if (activityDestroyed || searchIo.isShutdown()) return;
        String seed = recommendationSeedArtist();
        if (seed.isEmpty()) {
            recommendationArtistSeed = "";
            recommendations.clear();
            recommendationsLoading = false;
            if (recommendationTask != null) recommendationTask.cancel(true);
            return;
        }
        if (seed.equals(recommendationArtistSeed)
                && (recommendationsLoading || !recommendations.isEmpty())) return;

        recommendationArtistSeed = seed;
        recommendationsLoading = true;
        recommendations.clear();
        if (recommendationTask != null) recommendationTask.cancel(true);

        Set<String> excluded = new HashSet<>(favorites);
        for (MusicTrack track : history) if (track != null) excluded.add(track.key());
        for (MusicTrack track : library) if (track != null) excluded.add(track.key());

        try {
            String encoded = Uri.encode(seed);
            recommendationTask = searchIo.submit(() -> {
                List<MusicTrack> incoming = new ArrayList<>();
                try {
                    incoming.addAll(fetchAudius(
                            "/tracks/search?query=" + encoded + "&limit=24&sort_method=relevant"));
                } catch (Exception error) {
                    Log.w(TAG, "Personalized Audius recommendations unavailable.", error);
                }
                if (incoming.size() < 8) {
                    try {
                        incoming.addAll(OpenverseSource.search(seed, 12));
                    } catch (Exception error) {
                        Log.w(TAG, "Personalized Openverse recommendations unavailable.", error);
                    }
                }

                Set<String> seen = new HashSet<>();
                List<MusicTrack> selected = new ArrayList<>();
                for (MusicTrack track : incoming) {
                    if (!isNativePlayableTrack(track)
                            || excluded.contains(track.key()) || !seen.add(track.key())) continue;
                    selected.add(track);
                    if (selected.size() >= 12) break;
                }

                List<MusicTrack> result = selected;
                main.post(() -> {
                    if (activityDestroyed || isFinishing() || isDestroyed()
                            || !seed.equals(recommendationArtistSeed)) return;
                    recommendations.clear();
                    recommendations.addAll(result);
                    for (MusicTrack track : result) trackIndex.put(track.key(), track);
                    recommendationsLoading = false;
                    if ("home".equals(page) || "browse".equals(page)) refreshCurrentPagePreservingScroll();
                });
            });
        } catch (java.util.concurrent.RejectedExecutionException rejected) {
            recommendationsLoading = false;
            Log.w(TAG, "Recommendation request skipped because the activity is shutting down.", rejected);
        }
    }

    private LinearLayout buildSearchPage() {
        LinearLayout view = column();
        LinearLayout searchRow = row();
        boolean compactSearch = BuildConfig.VELORA_STANDALONE;
        EditText query = field(compactSearch ? "Cari lagu, album, artis…" : "Cari lagu atau artis…");
        query.setSingleLine(true);
        query.setText(searchQuery);
        query.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        query.setInputType(InputType.TYPE_CLASS_TEXT);
        if (BuildConfig.VELORA_STANDALONE) {
            activeVeloraSearchInput = query;
            query.setOnFocusChangeListener((fieldView, focused) -> {
                if (focused || !veloraSearchRenderDeferred) return;
                main.post(() -> {
                    if (!veloraSearchRenderDeferred || activeVeloraSearchInput != query
                            || activityDestroyed || !"search".equals(page)
                            || shouldDeferVeloraSearchRender()) return;
                    refreshCurrentPagePreservingScroll();
                });
            });
        }
        if (compactSearch) {
            query.addTextChangedListener(new android.text.TextWatcher() {
                @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
                @Override public void onTextChanged(CharSequence s, int start, int before, int count) {}
                @Override public void afterTextChanged(android.text.Editable input) {
                    if(activeVeloraSearchInput!=query||!"search".equals(page))return;
                    String typed=input.toString().trim();
                    if(veloraSearchDebounce!=null){main.removeCallbacks(veloraSearchDebounce);veloraSearchDebounce=null;}
                    if(typed.equals(searchQuery)&&activeVeloraSearchResultHost!=null
                            &&activeVeloraSearchResultHost.getVisibility()==View.VISIBLE)return;
                    if(!typed.equals(searchQuery)){
                        veloraCommonsNextPage=null;veloraCommonsCursorInvalidated=true;
                        if(activeVeloraSearchResultHost!=null)activeVeloraSearchResultHost.setVisibility(View.GONE);
                        if(searchLoading){cancelSearchTasks();searchLoading=false;veloraCatalogContinuation.clear();}
                    }
                    veloraSearchDebounce=()->{
                        veloraSearchDebounce=null;
                        if(activityDestroyed||activeVeloraSearchInput!=query||!"search".equals(page)
                                ||!typed.equals(query.getText().toString().trim()))return;
                        if(typed.isEmpty()){
                            cancelSearchTasks();searchQuery="";searchLoading=false;searchResults.clear();
                            collectionResults.clear();collectionTracks.clear();selectedCollectionTitle="";
                            resetVeloraSearchAvailability();refreshCurrentPagePreservingScroll();
                        }else{searchQuery=typed;searchAllSources(typed);}
                    };
                    main.postDelayed(veloraSearchDebounce,650L);
                }
            });
            searchRow.setGravity(Gravity.CENTER_VERTICAL);
            searchRow.setBackground(glassCard(Color.rgb(44,40,58),PANEL,LINE,26));
            searchRow.setPadding(dp(4),0,dp(4),0);
            query.setBackground(null);
            query.setPadding(dp(12),0,dp(3),0);
        }
        searchRow.addView(query, new LinearLayout.LayoutParams(0, dp(51), 1));
        TextView search = pill("⌕", compactSearch ? Color.TRANSPARENT : accentColor,
                compactSearch ? accentColor : Color.rgb(25, 21, 18));
        if (compactSearch) {
            search.setTextSize(23);
            search.setPadding(0, 0, 0, 0);
        }
        search.setContentDescription("Jalankan pencarian musik");
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(dp(compactSearch ? 48 : 54), dp(51));
        if (!compactSearch) sp.setMargins(dp(8), 0, 0, 0);
        searchRow.addView(search, sp);
        if (compactSearch) {
            if(!searchQuery.isEmpty()){
                TextView clear=text("×",20,MUTED,true);clear.setGravity(Gravity.CENTER);
                clear.setContentDescription("Hapus pencarian");searchRow.addView(clear,new LinearLayout.LayoutParams(dp(36),dp(51)));
                clear.setOnClickListener(v->{cancelVeloraTitleVoice();veloraTitleVoiceHint="";cancelSearchTasks();
                    veloraCatalogContinuation.clear();veloraCommonsNextPage=null;veloraCommonsCursorInvalidated=true;
                    resetVeloraSearchAvailability();searchQuery="";searchResults.clear();
                    collectionResults.clear();collectionTracks.clear();selectedCollectionTitle="";searchLoading=false;showPage("search");});
            }
            android.widget.ImageButton mic = new android.widget.ImageButton(this);
            mic.setImageResource(android.R.drawable.ic_btn_speak_now);
            mic.setColorFilter(accentColor);
            mic.setScaleType(ImageView.ScaleType.CENTER_INSIDE);
            mic.setPadding(dp(12), dp(12), dp(12), dp(12));
            mic.setContentDescription("Dikte judul lagu");
            mic.setBackgroundColor(Color.TRANSPARENT);
            mic.setOnClickListener(v -> requestVeloraTitleVoice());
            installPressFeedback(mic);
            searchRow.addView(mic, new LinearLayout.LayoutParams(dp(48), dp(51)));
        }
        LinearLayout.LayoutParams srp = new LinearLayout.LayoutParams(-1, -2);
        srp.setMargins(0, dp(10), 0, dp(14));
        view.addView(searchRow, srp);

        if (compactSearch && !veloraTitleVoiceHint.isEmpty()) {
            TextView hint = text(veloraTitleVoiceHint, 12, MUTED, false);
            hint.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
            view.addView(hint);
        }
        if (!compactSearch) {
            TextView recognize = pill("◉ Kenali lagu dari suara sekitar", PANEL, accentColor);
            recognize.setGravity(Gravity.CENTER);
            recognize.setContentDescription("Kenali lagu menggunakan mikrofon");
            recognize.setBackground(outlined(PANEL, LINE, 15));
            recognize.setOnClickListener(v -> requestAmbientSongRecognition());
            LinearLayout.LayoutParams recognizeParams = new LinearLayout.LayoutParams(-1, dp(43));
            recognizeParams.setMargins(0, 0, 0, dp(10));
            view.addView(recognize, recognizeParams);
        }

        Runnable runSearch = () -> {
            if (BuildConfig.VELORA_STANDALONE) {
                cancelVeloraTitleVoice();
                veloraTitleVoiceHint = "";
            }
            String entered=query.getText().toString().trim();
            if(BuildConfig.VELORA_STANDALONE){
                android.view.inputmethod.InputMethodManager keyboard=(android.view.inputmethod.InputMethodManager)getSystemService(INPUT_METHOD_SERVICE);
                if(keyboard!=null)keyboard.hideSoftInputFromWindow(query.getWindowToken(),0);
                query.clearFocus();
            }
            if(veloraSearchDebounce!=null){main.removeCallbacks(veloraSearchDebounce);veloraSearchDebounce=null;}
            if(BuildConfig.VELORA_STANDALONE && entered.equals(searchQuery)
                    && (searchLoading || activeVeloraSearchResultHost!=null&&activeVeloraSearchResultHost.getVisibility()==View.VISIBLE))return;
            searchQuery=entered;
            if (!searchQuery.isEmpty()) searchAllSources(searchQuery);
            else {
                cancelSearchTasks();
                searchLoading = false;
                if (BuildConfig.VELORA_STANDALONE) {
                    resetVeloraSearchAvailability();
                    clearVeloraOnlineBrowse();
                }
                searchResults.clear();
                collectionResults.clear();
                selectedCollectionTitle = "";
                collectionTracks.clear();
                showPage("search");
            }
        };
        search.setOnClickListener(v -> runSearch.run());
        query.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_SEARCH) { runSearch.run(); return true; }
            return false;
        });

        if (!selectedCollectionTitle.isEmpty()) {
            TextView back = pill("← Kembali ke hasil pencarian", PANEL, TEXT);
            back.setBackground(outlined(PANEL, LINE, 15));
            LinearLayout.LayoutParams backParams = new LinearLayout.LayoutParams(-1, dp(43));
            backParams.setMargins(0, dp(10), 0, dp(12));
            view.addView(back, backParams);
            back.setOnClickListener(v -> {
                selectedCollectionTitle = "";
                collectionTracks.clear();
                showPage("search");
            });
            view.addView(serifText(selectedCollectionTitle, 24, TEXT, false));
            if (collectionTracks.isEmpty()) {
                view.addView(emptyCard("Belum ada lagu yang dapat ditampilkan dari koleksi ini."));
            } else {
                if (hasDiscoveryMetadataTracks(collectionTracks)) {
                    view.addView(emptyCard("Chart ini berisi metadata lagu, bukan audio. Ketuk lagu untuk mencari stream yang memang tersedia dan boleh diputar di Auralys. Jika tidak ditemukan, lagu tidak akan dimasukkan ke pemutar."));
                }
                addTrackRows(view, collectionTracks, Math.min(120, collectionTracks.size()), null, true);
            }
            if (collectionTracks.size() > 120) {
                view.addView(text("Menampilkan 120 hasil pertama. Gunakan pencarian genre untuk menemukan versi lain.", 11, MUTED, false));
            }
            return view;
        }

        if(compactSearch){
            activeVeloraSearchResultHost=column();
            view.addView(activeVeloraSearchResultHost,new LinearLayout.LayoutParams(-1,-2));
            renderVeloraSearchResultRegion(activeVeloraSearchResultHost,query,true);
        }else renderVeloraSearchResultRegion(view,query,false);
        return view;
    }

    /** Update only results, never detach the active keyboard or its input. */
    private void refreshVeloraSearchResultRegion(){
        LinearLayout host=activeVeloraSearchResultHost;
        EditText input=activeVeloraSearchInput;
        if(host==null||input==null||!host.isAttachedToWindow()||!input.isAttachedToWindow())return;
        if(!searchQuery.equals(input.getText().toString().trim())){veloraSearchRenderDeferred=true;return;}
        if(veloraSearchTouchActive){veloraSearchRenderDeferred=true;return;}
        veloraSearchRenderDeferred=false;
        LinearLayout staged=column();
        renderVeloraSearchResultRegion(staged,input,true);
        reconcileVeloraSearchRows(host,staged);
        host.setVisibility(View.VISIBLE);
    }

    /** Preserve the exact row view a user is about to tap while later sources append. */
    private void reconcileVeloraSearchRows(LinearLayout host,LinearLayout staged){
        int position=0;
        while(staged.getChildCount()>0){
            View next=staged.getChildAt(0);
            staged.removeViewAt(0);
            Object key=next.getTag();
            View existing=position<host.getChildCount()?host.getChildAt(position):null;
            if(key instanceof String && existing!=null&&key.equals(existing.getTag())){
                if(((String)key).startsWith("velora-track:")){
                    // Never replace the already-rendered recording under a tap.
                    position++;continue;
                }
                if(((String)key).startsWith("velora-progress:")){
                    // Keep the progress element attached; update real completed checks rather than restart an animation.
                    updateVeloraSearchMeter(existing);position++;continue;
                }
            }
            ViewGroup.LayoutParams params=next.getLayoutParams();
            if(existing!=null)host.removeViewAt(position);
            host.addView(next,position,params);position++;
        }
        while(host.getChildCount()>position)host.removeViewAt(position);
    }

    private List<MusicTrack> currentVeloraSearchQueue(MusicTrack selected){
        if(isVeloraDeviceTrack(selected))return filterLocal(searchQuery);
        List<MusicTrack> current=new ArrayList<>();
        VeloraSearchEdition.Search query=VeloraSearchEdition.parse(searchQuery);
        for(MusicTrack track:searchResults){
            if(isDisplayableTrack(track)&&isVeloraAuthorizedSearchAudio(track)
                    &&VeloraSearchEdition.permitsDisplayTrack(query,searchQuery,track)
                    &&VeloraTitleDirectory.matchesKnownTrack(searchQuery,track))current.add(track);
        }
        return current.isEmpty()?Collections.singletonList(selected):current;
    }

    private void renderVeloraSearchResultRegion(LinearLayout view,EditText query,boolean compactSearch){
        if (!compactSearch) addSearchGenreChips(view);
        if (searchQuery.isEmpty()) {
            if (compactSearch) {
                List<MusicTrack> picks = new ArrayList<>();
                if (VeloraNetworkTest.hasConnection(this)) {
                    for (MusicTrack track : veloraHomeTracks(trending)) {
                        if (isNativePlayableTrack(track) && picks.size() < 12) picks.add(track);
                    }
                } else {
                    for (MusicTrack track : library) {
                        if (("local".equals(track.source) || "offline".equals(track.source)) && isNativePlayableTrack(track) && picks.size() < 12) picks.add(track);
                    }
                }
                if (!picks.isEmpty()) {
                    addSection(view, "Pilihan musik", "", null);
                    addVeloraQuickMusicGrid(view,picks);
                }
            }
            if (!searchHistory.isEmpty()) {
                addSection(view, "Pencarian terakhir", "Hapus", this::clearSearchHistory);
                HorizontalScrollView recentSearchScroll = new HorizontalScrollView(this);
                recentSearchScroll.setHorizontalScrollBarEnabled(false);
                LinearLayout recentSearchRow = row();
                for (String recentQuery : searchHistory) {
                    TextView chip = pill(recentQuery, PANEL, TEXT);
                    chip.setTextSize(10);
                    chip.setMaxWidth(dp(220));
                    chip.setBackground(outlined(PANEL, LINE, 14));
                    LinearLayout.LayoutParams chipParams = new LinearLayout.LayoutParams(-2, dp(40));
                    chipParams.setMargins(0, 0, dp(7), 0);
                    recentSearchRow.addView(chip, chipParams);
                    chip.setOnClickListener(v -> {
                        searchQuery = recentQuery;
                        searchAllSources(searchQuery);
                    });
                }
                recentSearchScroll.addView(recentSearchRow);
                LinearLayout.LayoutParams recentParams = new LinearLayout.LayoutParams(-1, dp(44));
                recentParams.setMargins(0, 0, 0, dp(8));
                view.addView(recentSearchScroll, recentParams);
            }
            if (!compactSearch) view.addView(emptyCard("Pilih genre di atas atau cari judul lagu, artis, DJ, atau remix."));
            return;
        }
        if (!compactSearch) addSearchScope(view);
        boolean openCatalogOnly = BuildConfig.VELORA_STANDALONE && "open".equals(searchScope);
        ProviderPlaybackRegistry.ProviderInfo selectedSource = BuildConfig.VELORA_STANDALONE
                ? VeloraSearchSource.selection(searchScope) : null;
        boolean singleSource = selectedSource != null;
        VeloraSearchEdition.Search edition = VeloraSearchEdition.parse(searchQuery);
        boolean serviceLink = compactSearch && VeloraServiceLink.looksLikeLink(searchQuery);
        boolean offlineSearch = compactSearch && !VeloraNetworkTest.hasConnection(this);
        List<MusicTrack> localMatches = !offlineSearch && ("online".equals(searchScope) || openCatalogOnly || singleSource)
                ? Collections.emptyList() : filterLocal(searchQuery);
        List<MusicTrack> displayResults = new ArrayList<>();
        Set<String> displayedKeys = new HashSet<>();
        for (MusicTrack track : localMatches) displayedKeys.add(track.key());
        if (!offlineSearch && !"local".equals(searchScope)) {
            for (MusicTrack track : searchResults) {
                if (isDisplayableTrack(track)
                        && (!compactSearch || isVeloraAuthorizedSearchAudio(track)
                        && (serviceLink || VeloraSearchEdition.permitsDisplayTrack(edition, searchQuery, track))
                        && (serviceLink || VeloraTitleDirectory.matchesKnownTrack(searchQuery,track)))
                        && (!singleSource || VeloraSearchSource.accepts(searchScope, track.source, track.license))
                        && (!openCatalogOnly || (OpenverseMusicContract.isOpenCatalogSource(track.source)
                        && !track.license.isEmpty() && !AudiusSource.isPublicStream(track)) || VeloraIncompetech.match(track) != null)
                        && displayedKeys.add(track.key())) displayResults.add(track);
            }
        }

        if (compactSearch) {
            View anchor = new View(this);
            anchor.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            view.addView(anchor, new LinearLayout.LayoutParams(-1, dp(1)));
            searchResultsAnchor = anchor;
        } else {
            TextView onlineHeading = serifText("Audio yang bisa diputar di Auralys", 19, TEXT, true);
            searchResultsAnchor = onlineHeading;
            onlineHeading.setPadding(0, dp(16), 0, dp(2));
            view.addView(onlineHeading);
            view.addView(text("Pencarian: " + searchQuery, 12, MUTED, false));
        }
        if (!localMatches.isEmpty()) {
            addSection(view, "Di perangkat", "", null);
            addTrackRows(view, localMatches, localMatches.size());
        }
        if (!displayResults.isEmpty()) {
            addSection(view, compactSearch ? "Lagu" : singleSource ? selectedSource.name : openCatalogOnly ? "Hasil berlisensi terbuka"
                    : searchDiscoveryMode ? "Jelajahi genre" : "Hasil online", "", null);
            addTrackRows(view, displayResults, displayResults.size());
        }
        if (!compactSearch && !offlineSearch && BuildConfig.VELORA_LIRAVA_PREVIEW && !singleSource && !openCatalogOnly && !serviceLink
                && !"local".equals(searchScope) && !liravaCatalogueReferences.isEmpty()) {
            List<MusicTrack> references = new ArrayList<>();
            for (MusicTrack reference : liravaCatalogueReferences) {
                boolean alreadyPlayable = false;
                for (MusicTrack audio : displayResults) {
                    if (VeloraCatalogueMatch.sameRecordingMetadata(reference, audio)) { alreadyPlayable = true; break; }
                }
                if (!alreadyPlayable) references.add(reference);
            }
            if (!references.isEmpty()) {
                addSection(view, "Katalog lagu", "", null);
                view.addView(text("Judul ditemukan di katalog. Stream penuh belum terverifikasi.", 11, MUTED, false));
                for (MusicTrack reference : references) {
                    addProfileAction(view, "⌕", reference.title,
                            reference.artist + " · Cari rekaman penuh",
                            () -> resolveLiravaAndPlay(reference));
                }
            }
        }
        if (compactSearch && searchLoading && !displayResults.isEmpty()) {
            addVeloraSearchMeter(view,searchGeneration,true);
        }
        if (localMatches.isEmpty() && displayResults.isEmpty() && compactSearch && searchLoading
                && !"local".equals(searchScope)) {
            addVeloraSearchProgress(view, query, searchGeneration);
        } else if (localMatches.isEmpty() && displayResults.isEmpty()) {
            String message = "local".equals(searchScope)
                    ? "Tidak ada lagu tersimpan yang cocok."
                    : searchLoading ? "Mencari audio yang dapat diputar langsung…"
                    : openCatalogOnly ? "Tidak ada hasil terbuka yang cocok. Coba judul lengkap atau pilih Semua."
                    : "Tidak ada audio yang cocok dan bisa diputar. Coba judul lengkap atau nama artis.";
            if (BuildConfig.VELORA_STANDALONE) {
                message = VeloraSearchAvailability.noAudio("local".equals(searchScope), searchLoading,
                        openCatalogOnly, veloraSourceFailed);
                if (edition.needsDj() && !serviceLink) {
                    message = "Belum ada audio versi DJ yang bisa diputar.";
                }
                if (singleSource) message = veloraSourceFailed
                        ? selectedSource.name + " sedang tidak tersedia. Coba lagi nanti."
                        : "Tidak ada audio yang cocok di " + selectedSource.name + ".";
                if (!"local".equals(searchScope) && !searchLoading
                        && VeloraServiceLink.looksLikeLink(searchQuery) && !veloraServiceLinkStatus.isEmpty()) {
                    message = veloraServiceLinkStatus;
                }
            }
            if (BuildConfig.VELORA_LIRAVA_PREVIEW && !liravaCatalogueReferences.isEmpty() && !searchLoading
                    && !singleSource && !openCatalogOnly && !serviceLink && !"local".equals(searchScope)) {
                message = BuildConfig.VELORA_STANDALONE
                        ? (edition.needsDj() ? "Belum menemukan versi DJ yang bisa diputar." : "Belum menemukan audio yang bisa diputar.")
                        : "Lagu ditemukan di katalog, tetapi belum ada stream penuh yang cocok dan dapat diputar.";
            }
            view.addView(emptyCard(offlineSearch ? "Offline. Tidak ada lagu tersimpan yang cocok." : message));
            if(BuildConfig.VELORA_STANDALONE && !offlineSearch && !searchLoading && veloraSourceFailed && !"local".equals(searchScope)){
                TextView retry=pill("Coba lagi",PANEL_ALT,TEXT);retry.setContentDescription("Coba lagi pencarian");
                LinearLayout.LayoutParams rp=new LinearLayout.LayoutParams(-1,dp(44));rp.topMargin=dp(8);view.addView(retry,rp);
                retry.setOnClickListener(v->searchAllSources(searchQuery));
            }
        }
        return;
    }

    private void addVeloraOnlineBrowse(LinearLayout target) {
        if (!veloraOnlineBrowse) {
            TextView open = pill("Jelajahi online  ›", PANEL, TEXT);
            open.setContentDescription("Jelajahi online");
            open.setOnClickListener(v -> startVeloraOnlineBrowse());
            addVeloraBrowseAction(target, open);
            return;
        }

        TextView back = pill("← Kembali ke Cari", PANEL, TEXT);
        back.setContentDescription("Kembali ke Cari");
        back.setOnClickListener(v -> {
            cancelSearchTasks();
            clearVeloraOnlineBrowse();
            showPage("search");
        });
        addVeloraBrowseAction(target, back);
        addSection(target, "Rekaman terbuka", "", null);
        target.addView(text("Gratis · tanpa akun", 12, MUTED, false));
        if (!veloraOnlineBrowseRows.isEmpty()) {
            addTrackRows(target, veloraOnlineBrowseRows, veloraOnlineBrowseRows.size());
        }
        if (veloraOnlineBrowsePending > 0) {
            target.addView(emptyCard("Memeriksa rekaman yang bisa diputar…"));
        } else if (veloraOnlineBrowseRows.isEmpty()) {
            target.addView(emptyCard("Belum ada rekaman yang bisa diputar. Periksa koneksi lalu coba lagi."));
            TextView retry = pill("Coba lagi", PANEL, TEXT);
            retry.setContentDescription("Coba lagi jelajah online");
            retry.setOnClickListener(v -> startVeloraOnlineBrowse());
            addVeloraBrowseAction(target, retry);
        }
    }

    private void addVeloraBrowseAction(LinearLayout target, TextView button) {
        button.setBackground(outlined(PANEL, LINE, 16));
        button.setFocusable(true);
        LinearLayout.LayoutParams size = new LinearLayout.LayoutParams(-1, dp(48));
        size.setMargins(0, 0, 0, dp(9));
        target.addView(button, size);
        installPressFeedback(button);
    }

    private void clearVeloraOnlineBrowse() {
        veloraOnlineBrowse = false;
        veloraOnlineBrowsePending = 0;
        veloraOnlineBrowseRows.clear();
    }

    private void startVeloraOnlineBrowse() {
        if (!BuildConfig.VELORA_STANDALONE || activityDestroyed || searchIo.isShutdown()) return;
        cancelSearchTasks();
        clearVeloraOnlineBrowse();
        searchLoading = false;
        searchQuery = "";
        searchScope = "all";
        openverseSourceFilter = "";
        veloraOnlineBrowse = true;
        veloraOnlineBrowsePending = VELORA_BROWSE_RECORDINGS.length + VeloraIncompetech.recordings().size();
        int generation = searchGeneration;
        showPage("search");
        // This runs only after an explicit tap. Do not show titles as results
        // until the exact identity, open license and original audio are checked.
        for (VeloraOpenRecording recording : VELORA_BROWSE_RECORDINGS) {
            probeVeloraBrowseRecording(generation, recording::load);
        }
        for (VeloraIncompetech recording : VeloraIncompetech.recordings()) {
            probeVeloraBrowseRecording(generation, recording::load);
        }
    }

    private void probeVeloraBrowseRecording(int generation, Callable<List<MusicTrack>> query) {
        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> verified = Collections.emptyList();
            try {
                List<MusicTrack> candidate = new ArrayList<>(query.call());
                candidate.removeIf(track -> !isVeloraAuthorizedSearchAudio(track));
                verified = MusicAudioUrlVerifier.filterVerified(candidate);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                return;
            } catch (Exception error) {
                Log.w(TAG, "Open recording temporarily unavailable.", error);
            }
            if (!Thread.currentThread().isInterrupted()) {
                final List<MusicTrack> found = verified;
                main.post(() -> publishVeloraOnlineBrowse(generation, found));
            }
        }));
    }

    private void publishVeloraOnlineBrowse(int generation, List<MusicTrack> verified) {
        if (!veloraOnlineBrowse || generation != searchGeneration
                || activityDestroyed || isFinishing() || isDestroyed()) return;
        for (MusicTrack track : verified) {
            MusicTrack precise = veloraWithoutUnlicensedCover(track);
            if (veloraOnlineBrowseRows.stream().noneMatch(row -> row.key().equals(precise.key()))) {
                veloraOnlineBrowseRows.add(precise);
                trackIndex.put(precise.key(), precise);
            }
        }
        veloraOnlineBrowseRows.sort((a, b) -> a.title.compareToIgnoreCase(b.title));
        if (--veloraOnlineBrowsePending <= 0) searchTasks.clear();
        if ("search".equals(page)) {
            if (shouldDeferVeloraSearchRender()) veloraSearchRenderDeferred = true;
            else refreshCurrentPagePreservingScroll();
        }
    }

    private void addVeloraSearchProgress(LinearLayout target,EditText query,int requestId) {
        addVeloraSearchMeter(target,requestId,false);
    }

    private void addVeloraSearchMeter(LinearLayout target,int generation,boolean additional){
        LinearLayout box=column();box.setTag("velora-progress:"+generation+":"+additional);
        box.setPadding(dp(12),dp(10),dp(12),dp(10));
        box.setBackground(outlined(PANEL_ALT,LINE,16));
        LinearLayout line=row();line.setGravity(Gravity.CENTER_VERTICAL);
        TextView label=text(additional?"Memeriksa hasil lain":"Mencari lagu",13,TEXT,false);
        label.setTag("velora-progress-label");label.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        line.addView(label,new LinearLayout.LayoutParams(0,-2,1));
        TextView stop=text("Batal",12,accentColor,true);stop.setGravity(Gravity.CENTER);
        stop.setPadding(dp(10),0,dp(10),0);stop.setMinHeight(dp(40));
        stop.setContentDescription("Batalkan pencarian");
        stop.setOnClickListener(v->{
            if(generation!=searchGeneration||!searchLoading)return;
            cancelSearchTasks();searchLoading=false;veloraSourceFailed=false;
            veloraCatalogContinuation.clear();refreshCurrentPagePreservingScroll();
        });
        line.addView(stop,new LinearLayout.LayoutParams(-2,dp(40)));box.addView(line);
        android.widget.ProgressBar meter=new android.widget.ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
        meter.setTag("velora-progress-meter");meter.setIndeterminate(false);
        meter.setProgressTintList(android.content.res.ColorStateList.valueOf(accentColor));
        meter.setContentDescription(additional?"Memuat hasil tambahan":"Progres pencarian");
        box.addView(meter,new LinearLayout.LayoutParams(-1,dp(5)));
        updateVeloraSearchMeter(box);
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.topMargin=dp(8);target.addView(box,lp);
    }

    private void updateVeloraSearchMeter(View box){
        android.widget.ProgressBar meter=box.findViewWithTag("velora-progress-meter");
        TextView label=box.findViewWithTag("velora-progress-label");
        if(meter==null||label==null)return;
        int total=Math.max(1,veloraSearchExpected),done=Math.max(0,Math.min(total,veloraSearchCompleted));
        meter.setMax(total);meter.setProgress(done);
        String base=searchResults.isEmpty()?"Mencari lagu":"Memeriksa hasil lain";
        String status=veloraSearchExpected<=0?base:base+" ("+done+"/"+total+")";
        if(!status.contentEquals(label.getText()))label.setText(status);
    }

    private void addSearchScope(LinearLayout target) {
        LinearLayout filters = row();
        String[][] options = {{"Semua", "all"}, {"Di perangkat", "local"}, {"Online", "online"}};
        for (String[] option : options) {
            boolean selected = option[1].equals(searchScope);
            TextView tab = pill(option[0], selected ? accentColor : PANEL,
                    selected ? Color.rgb(25, 21, 18) : TEXT);
            tab.setSelected(selected);
            tab.setContentDescription("Cakupan pencarian: " + option[0]);
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(0, dp(40), 1);
            params.setMargins(0, 0, dp(6), 0);
            filters.addView(tab, params);
            tab.setOnClickListener(v -> {
                setSearchScope(option[1]);
            });
        }
        target.addView(filters, new LinearLayout.LayoutParams(-1, -2));
    }

    private void setSearchScope(String scope) {
        boolean switchingProvider = !scope.equals(searchScope)
                && (VeloraSearchSource.selection(searchScope) != null || VeloraSearchSource.selection(scope) != null);
        boolean switchingLocal = "local".equals(searchScope) != "local".equals(scope);
        searchScope = scope;
        if (BuildConfig.VELORA_STANDALONE && veloraOnlineBrowse) {
            cancelSearchTasks();
            clearVeloraOnlineBrowse();
        }
        if (BuildConfig.VELORA_STANDALONE && (switchingLocal || switchingProvider) && !searchQuery.isEmpty()) {
            // Entering device-only cancels outstanding provider work; leaving it refreshes remote sources.
            searchAllSources(searchQuery);
        } else {
            refreshCurrentPagePreservingScroll();
        }
    }

    private void addSearchGenreChips(LinearLayout target) {
        TextView label = text("Mood & Genre", 12, MUTED, true);
        label.setPadding(0, dp(13), 0, dp(7));
        target.addView(label);
        HorizontalScrollView horizontal = new HorizontalScrollView(this);
        horizontal.setHorizontalScrollBarEnabled(false);
        LinearLayout chips = row();
        String[][] genres = {
                {"Pop Indonesia", "pop Indonesia"},
                {"Lagu Indonesia", "lagu Indonesia"},
                {"Lagu Viral Indonesia", "lagu Indonesia viral"},
                {"Lagu TikTok", "lagu TikTok Indonesia"},
                {"Dangdut", "dangdut Indonesia"},
                {"Dangdut Koplo", "dangdut koplo"},
                {"Campursari", "campursari Indonesia"},
                {"Sholawat", "sholawat Indonesia"},
                {"Pop Jawa", "pop Jawa"},
                {"Pop Melayu", "pop Melayu"},
                {"Minang", "lagu Minang"},
                {"Batak", "lagu Batak"},
                {"Sunda", "lagu Sunda"},
                {"Pop Sunda", "pop Sunda"},
                {"Tarling", "tarling Cirebon"},
                {"Jaipongan", "jaipongan"},
                {"Keroncong", "keroncong Indonesia"},
                {"Gamelan Jawa", "gamelan Jawa"},
                {"Lagu Bali", "lagu Bali"},
                {"Lagu Bugis", "lagu Bugis"},
                {"Lagu Aceh", "lagu Aceh"},
                {"DJ Remix", "DJ remix"},
                {"DJ Viral", "DJ viral remix Indonesia"},
                {"DJ TikTok Indonesia", "DJ TikTok viral Indonesia"},
                {"DJ Indonesia", "DJ Indonesia remix"},
                {"DJ Jawa", "DJ Jawa remix"},
                {"DJ Minang", "DJ Minang remix"},
                {"DJ Sholawat", "DJ sholawat remix"},
                {"DJ Tarling", "DJ tarling remix"},
                {"DJ Melayu", "DJ Melayu remix"},
                {"DJ Koplo", "DJ koplo remix"},
                {"DJ Set", "DJ set"},
                {"DJ Mashup", "DJ mashup"},
                {"DJ Slow", "DJ slow Indonesia"},
                {"Jedag Jedug", "jedag jedug remix"},
                {"Funkot", "funkot remix"},
                {"Breakbeat", "breakbeat DJ mix"},
                {"Bass Boosted", "bass boosted DJ remix"},
                {"Nightcore", "nightcore remix"},
                {"Slowed + Reverb", "slowed reverb remix"},
                {"Sped Up", "sped up remix"},
                {"Phonk", "phonk remix"},
                {"EDM", "electronic dance music remix"},
                {"House", "house DJ mix"},
                {"Deep House", "deep house DJ mix"},
                {"Tech House", "tech house remix"},
                {"Afro House", "afro house mix"},
                {"Techno", "techno DJ mix"},
                {"Melodic Techno", "melodic techno mix"},
                {"Trance", "trance DJ mix"},
                {"Hardstyle", "hardstyle DJ mix"},
                {"Drum & Bass", "drum and bass DJ mix"},
                {"Dubstep", "dubstep remix"},
                {"Future Bass", "future bass remix"},
                {"Jersey Club", "jersey club remix"},
                {"Reggaeton", "reggaeton DJ remix"},
                {"Disco Remix", "disco remix"}
        };
        for (String[] genre : genres) {
            TextView chip = pill(genre[0], PANEL, TEXT);
            chip.setBackground(outlined(PANEL, LINE, 15));
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-2, dp(38));
            params.setMargins(0, 0, dp(7), 0);
            chips.addView(chip, params);
            chip.setOnClickListener(v -> searchPreset(genre[1]));
        }
        horizontal.addView(chips);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.setMargins(0, 0, 0, dp(5));
        target.addView(horizontal, params);
        if (BuildConfig.VELORA_STANDALONE && "search".equals(page)) {
            addVeloraWorldFilters(target, "Musik dunia & bahasa", MusicSearchRelevance.worldPresets(false));
            addVeloraWorldFilters(target, "DJ & remix dunia", MusicSearchRelevance.worldPresets(true));
        }
    }

    private void addVeloraWorldFilters(LinearLayout target, String heading, String[][] presets) {
        TextView label = text(heading, 12, MUTED, true);
        label.setPadding(0, dp(12), 0, dp(6));
        ViewCompat.setAccessibilityHeading(label, true);
        target.addView(label);
        HorizontalScrollView scroll = new HorizontalScrollView(this);
        scroll.setHorizontalScrollBarEnabled(false);
        LinearLayout row = row();
        for (String[] preset : presets) {
            TextView chip = pill(preset[0], PANEL, TEXT);
            chip.setGravity(Gravity.CENTER);
            chip.setBackground(outlined(PANEL, LINE, 15));
            chip.setContentDescription("Filter musik: " + preset[0]);
            LinearLayout.LayoutParams size = new LinearLayout.LayoutParams(-2, dp(48));
            size.setMargins(0, 0, dp(8), 0);
            row.addView(chip, size);
            chip.setOnClickListener(v -> searchPreset(preset[1]));
        }
        scroll.addView(row);
        target.addView(scroll, new LinearLayout.LayoutParams(-1, -2));
    }

    private void searchPreset(String query) {
        if (query == null || query.trim().isEmpty()) return;
        searchQuery = query.trim();
        openverseSourceFilter = "";
        searchAllSources(searchQuery, true);
        if (!"search".equals(page)) showPage("search");
    }

    private void addOpenverseSourceFilters(LinearLayout target) {
        TextView label = text("Filter sumber Openverse", 11, MUTED, true);
        label.setLetterSpacing(0.12f);
        label.setPadding(0, dp(15), 0, dp(7));
        target.addView(label);

        HorizontalScrollView horizontal = new HorizontalScrollView(this);
        horizontal.setHorizontalScrollBarEnabled(false);
        LinearLayout chips = row();
        String[][] filters = {
                {"Semua Openverse", ""},
                {"Jamendo", "jamendo"},
                {"Freesound", "freesound"},
                {"Wikimedia · Openverse", "wikimedia_audio"}
        };
        for (String[] filter : filters) {
            boolean selected = openverseSourceFilter.equals(filter[1]);
            TextView chip = pill(filter[0], selected ? accentColor : PANEL,
                    selected ? Color.rgb(25, 21, 18) : TEXT);
            chip.setBackground(rounded(selected ? accentColor : PANEL, 16));
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-2, dp(38));
            params.setMargins(0, 0, dp(7), 0);
            chips.addView(chip, params);
            chip.setOnClickListener(v -> {
                openverseSourceFilter = filter[1];
                if (!searchQuery.isEmpty()) searchAllSources(searchQuery);
                else showPage("search");
            });
        }
        horizontal.addView(chips);
        LinearLayout.LayoutParams horizontalParams = new LinearLayout.LayoutParams(-1, -2);
        horizontalParams.setMargins(0, 0, 0, dp(5));
        target.addView(horizontal, horizontalParams);
    }

    private LinearLayout buildLibraryPage() {
        LinearLayout view = column();
        if (!BuildConfig.VELORA_STANDALONE) view.addView(serifText("Pustaka", 28, TEXT, true));

        if (BuildConfig.VELORA_STANDALONE) {
            LinearLayout hero = veloraSurface(view, Color.rgb(52,39,65),BG,24);
            veloraEyebrow(hero,"KOLEKSI PRIBADI");
            LinearLayout counts=row();String[] labels={"Lagu","Favorit","Playlist"};
            int[] numbers={library.size(),favorites.size(),playlists.size()};
            for(int i=0;i<labels.length;i++){
                final int index=i;LinearLayout stat=column();stat.setPadding(dp(7),dp(6),dp(7),dp(8));
                stat.setBackground(outlined(PANEL_ALT,LINE,16));
                stat.addView(text(String.valueOf(numbers[i]),22,TEXT,true));stat.addView(text(labels[i],11,MUTED,false));
                LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1);lp.setMargins(i==0?0:dp(6),dp(8),0,0);counts.addView(stat,lp);
                stat.setOnClickListener(v->{if(index==2)showPage("playlists");else{libraryFilter=index==1?"favorites":"all";showPage("library");}});
            }hero.addView(counts);
        } else {
        LinearLayout actions = row();
        TextView addMp3 = pill("＋ Tambah musik", accentColor, Color.rgb(25, 21, 18));
        TextView addUrl = pill(BuildConfig.VELORA_STANDALONE ? "Tambah URL" : "URL", PANEL, TEXT);
        addUrl.setBackground(outlined(PANEL, LINE, 16));
        addUrl.setContentDescription("Tambah streaming URL");
        addUrl.setFocusable(true);
        actions.addView(addMp3, new LinearLayout.LayoutParams(0, dp(48), 1));
        LinearLayout.LayoutParams urlParams = new LinearLayout.LayoutParams(0, dp(48), 1);
        urlParams.setMargins(dp(9), 0, 0, 0);
        actions.addView(addUrl, urlParams);
        LinearLayout.LayoutParams actionParams = new LinearLayout.LayoutParams(-1, -2);
        actionParams.setMargins(0, dp(BuildConfig.VELORA_STANDALONE ? 2 : 17), 0, dp(15));
        view.addView(actions, actionParams);
        addMp3.setOnClickListener(v -> openAudioPicker());
        addUrl.setOnClickListener(v -> showAddStreamDialog());
        }

        boolean albumDetail = libraryFilter.startsWith("album:");
        boolean artistDetail = libraryFilter.startsWith("artist:");
        boolean localArtistDetail = isVeloraLocalArtistPage();
        if (albumDetail || artistDetail || localArtistDetail) {
            TextView back = pill(albumDetail ? "← Kembali ke Album" : "← Kembali ke Artis", PANEL, TEXT);
            back.setBackground(outlined(PANEL, LINE, 15));
            LinearLayout.LayoutParams backParams = new LinearLayout.LayoutParams(-1, dp(42));
            backParams.setMargins(0, 0, 0, dp(12));
            view.addView(back, backParams);
            back.setOnClickListener(v -> {
                libraryFilter = libraryGroupParentFilter;
                showPage("library");
            });
            if (localArtistDetail) {
                view.addView(serifText(libraryFilter.substring("deviceartist:".length()), 23, TEXT, true));
                view.addView(text("Lagu di perangkat", 12, MUTED, false));
            }
        } else if (BuildConfig.VELORA_STANDALONE) {
            addVeloraLibraryFilters(view);
        } else {
            HorizontalScrollView filterScroll = new HorizontalScrollView(this);
            filterScroll.setHorizontalScrollBarEnabled(false);
            LinearLayout filters = row();
            String[][] options = {
                    {"Lagu", "all"}, {"↓ Unduhan", "downloads"}, {"Album", "albums"},
                    {"Artis", "artists"}, {"♡ Favorit", "favorites"}
            };
            for (String[] option : options) {
                boolean selected = option[1].equals(libraryFilter);
                TextView chip = pill(option[0], selected ? accentColor : PANEL,
                        selected ? Color.rgb(25, 21, 18) : TEXT);
                chip.setContentDescription("downloads".equals(option[1]) ? "Unduhan offline" : option[0]);
                chip.setSelected(selected);
                if (!selected) chip.setBackground(outlined(PANEL, LINE, 15));
                LinearLayout.LayoutParams chipParams = new LinearLayout.LayoutParams(-2, dp(41));
                chipParams.setMargins(0, 0, dp(7), 0);
                filters.addView(chip, chipParams);
                chip.setOnClickListener(v -> {
                    libraryFilter = option[1];
                    showPage("library");
                });
            }
            filterScroll.addView(filters);
            LinearLayout.LayoutParams filterParams = new LinearLayout.LayoutParams(-1, dp(45));
            filterParams.setMargins(0, 0, 0, dp(12));
            view.addView(filterScroll, filterParams);
        }

        if (BuildConfig.VELORA_STANDALONE) {
            if (!albumDetail && !artistDetail && !localArtistDetail) addVeloraLibraryLinks(view);
        } else {
        TextView playlistButton = text("♫  Playlist saya   ›", 13, accentColor, true);
        playlistButton.setPadding(dp(2), dp(8), dp(2), dp(12));
        view.addView(playlistButton);
        playlistButton.setOnClickListener(v -> showPage("playlists"));

        TextView podcastsButton = text("♫  Podcast RSS   ›", 13, accentColor, true);
        podcastsButton.setPadding(dp(2), dp(8), dp(2), dp(12));
        view.addView(podcastsButton);
        podcastsButton.setOnClickListener(v -> startActivity(new Intent(this, PodcastActivity.class)));
        }

        List<MusicTrack> list = new ArrayList<>();
        String selectedAlbum = albumDetail ? libraryFilter.substring("album:".length()) : "";
        String selectedArtist = artistDetail ? libraryFilter.substring("artist:".length())
                : localArtistDetail ? libraryFilter.substring("deviceartist:".length()) : "";
        for (MusicTrack track : library) {
            if (!isDisplayableTrack(track)) continue;
            boolean include = "all".equals(libraryFilter)
                    || "albums".equals(libraryFilter)
                    || "artists".equals(libraryFilter)
                    || ("favorites".equals(libraryFilter) && favorites.contains(track.key()))
                    || ("downloads".equals(libraryFilter) && "offline".equals(track.source))
                    || (albumDetail && (track.album == null || track.album.trim().isEmpty()
                            ? "Single / Tanpa album" : track.album.trim()).equals(selectedAlbum))
                    || (artistDetail && libraryArtistGroup(track).equals(selectedArtist))
                    || (localArtistDetail && canBrowseVeloraDeviceArtist(track)
                            && selectedArtist.equalsIgnoreCase(veloraSearchArtist(track)));
            if (include) list.add(track);
        }

        if (list.isEmpty()) {
            String empty = "downloads".equals(libraryFilter) ? "Belum ada unduhan offline."
                    : "favorites".equals(libraryFilter) ? "Belum ada lagu favorit."
                    : albumDetail ? "Album ini belum memiliki lagu."
                    : localArtistDetail ? "Tidak ada lagu artis ini di perangkat."
                    : artistDetail ? "Artis ini belum memiliki lagu."
                    : "Pustaka masih kosong.";
            if (BuildConfig.VELORA_STANDALONE) addVeloraLibraryEmpty(view, empty, albumDetail || artistDetail || localArtistDetail);
            else view.addView(emptyCard(empty));
        } else if ("albums".equals(libraryFilter) || "artists".equals(libraryFilter)) {
            java.util.Map<String, List<MusicTrack>> groups = new java.util.TreeMap<>();
            for (MusicTrack track : list) {
                String key = "albums".equals(libraryFilter)
                        ? (track.album == null || track.album.trim().isEmpty()
                                ? "Single / Tanpa album" : track.album.trim())
                        : libraryArtistGroup(track);
                groups.computeIfAbsent(key, ignored -> new ArrayList<>()).add(track);
            }
            addLibraryGroupRows(view, groups, "albums".equals(libraryFilter));
        } else {
            addTrackRows(view, list, list.size());
        }
        return view;
    }

    private void addVeloraLibraryFilters(LinearLayout target) {
        HorizontalScrollView scroller = new HorizontalScrollView(this); scroller.setHorizontalScrollBarEnabled(false);
        LinearLayout line = row();
        String[][] options = {{"Lagu","all"},{"Unduhan","downloads"},{"Favorit","favorites"},{"Album","albums"},{"Artis","artists"}};
        for (String[] opt : options) {
            boolean selected = opt[1].equals(libraryFilter);
            TextView chip = pill(opt[0], selected ? accentColor : PANEL_ALT, selected ? Color.WHITE : TEXT);
            chip.setSelected(selected); chip.setBackground(outlined(selected ? accentColor : PANEL_ALT,LINE,22));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2,dp(42)); lp.rightMargin=dp(7);
            line.addView(chip, lp); installPressFeedback(chip);
            chip.setOnClickListener(v -> {libraryFilter=opt[1]; showPage("library");});
        }
        scroller.addView(line); target.addView(scroller);
    }

    private void addVeloraLibraryLinks(LinearLayout target) {
        LinearLayout links = row();
        TextView playlists = pill("Playlist saya   ›", PANEL, TEXT);
        TextView podcasts = pill("Podcast RSS   ›", PANEL, TEXT);
        playlists.setBackground(outlined(PANEL, LINE, 14));
        podcasts.setBackground(outlined(PANEL, LINE, 14));
        playlists.setPadding(dp(6), 0, dp(6), 0);
        podcasts.setPadding(dp(6), 0, dp(6), 0);
        playlists.setContentDescription("Playlist saya");
        podcasts.setContentDescription("Podcast RSS");
        links.addView(playlists, new LinearLayout.LayoutParams(0, dp(48), 1));
        LinearLayout.LayoutParams podcastParams = new LinearLayout.LayoutParams(0, dp(48), 1);
        podcastParams.leftMargin = dp(6);
        links.addView(podcasts, podcastParams);
        LinearLayout.LayoutParams linkParams = new LinearLayout.LayoutParams(-1, -2);
        linkParams.setMargins(0, dp(7), 0, dp(16));
        target.addView(links, linkParams);
        playlists.setOnClickListener(v -> showPage("playlists"));
        podcasts.setOnClickListener(v -> startActivity(new Intent(this, PodcastActivity.class)));
    }

    private void addVeloraLibraryEmpty(LinearLayout target, String headline, boolean detail) {
        boolean downloads = "downloads".equals(libraryFilter);
        boolean favorite = "favorites".equals(libraryFilter);
        LinearLayout panel = column();
        panel.setGravity(Gravity.CENTER_HORIZONTAL);
        panel.setPadding(dp(16), dp(18), dp(16), dp(16));
        panel.setBackground(outlined(PANEL, LINE, 22));
        TextView badge = pill(downloads ? "↓" : favorite ? "♡" : "♫", BG, accentColor);
        badge.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        panel.addView(badge, new LinearLayout.LayoutParams(dp(48), dp(48)));
        TextView heading = text(headline, 16, TEXT, true);
        heading.setGravity(Gravity.CENTER);
        heading.setPadding(0, dp(10), 0, 0);
        panel.addView(heading);
        if (!detail) {
            TextView action = pill("Temukan musik", BG, TEXT);
            heading.setPadding(0,dp(10),0,dp(12));
            action.setBackground(outlined(BG, LINE, 14));
            panel.addView(action, new LinearLayout.LayoutParams(-2, dp(48)));
            action.setOnClickListener(v -> {
                showPage("search");
            });
        }
        target.addView(panel, new LinearLayout.LayoutParams(-1, -2));
    }

    private String libraryArtistGroup(MusicTrack track) {
        if(!BuildConfig.VELORA_STANDALONE) return track.artist;
        String artist = veloraSearchArtist(track);
        return artist.isEmpty() ? "Tanpa nama artis" : artist;
    }

    private void addLibraryGroupRows(LinearLayout target,
                                     java.util.Map<String, List<MusicTrack>> groups,
                                     boolean albums) {
        for (java.util.Map.Entry<String, List<MusicTrack>> entry : groups.entrySet()) {
            List<MusicTrack> tracks = entry.getValue();
            if (tracks == null || tracks.isEmpty()) continue;
            MusicTrack first = tracks.get(0);
            LinearLayout card = row();
            card.setGravity(Gravity.CENTER_VERTICAL);
            card.setPadding(dp(10), dp(10), dp(12), dp(10));
            card.setBackground(outlined(PANEL, LINE, 16));
            ImageView artwork = coverView(58);
            artwork.setScaleType(ImageView.ScaleType.CENTER_CROP);
            loadArtwork(artwork, first);
            card.addView(artwork);
            LinearLayout meta = column();
            meta.setPadding(dp(11), 0, dp(5), 0);
            meta.addView(text(entry.getKey(), 14, TEXT, true));
            String detail = albums
                    ? (BuildConfig.VELORA_STANDALONE ? (veloraSearchArtist(first).isEmpty() ? "" : veloraSearchArtist(first) + " · ") : first.artist + " · ") + tracks.size() + " lagu"
                    : tracks.size() + " lagu di pustaka";
            meta.addView(text(detail, 10, MUTED, false));
            card.addView(meta, new LinearLayout.LayoutParams(0, -2, 1));
            card.addView(text("›", 23, MUTED, false));
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
            params.setMargins(0, 0, 0, dp(7));
            target.addView(card, params);
            card.setContentDescription((albums ? "Album " : "Artis ") + entry.getKey()
                    + ", " + tracks.size() + " lagu");
            card.setOnClickListener(v -> {
                libraryGroupParentFilter = albums ? "albums" : "artists";
                libraryFilter = (albums ? "album:" : "artist:") + entry.getKey();
                showPage("library");
            });
            installPressFeedback(card);
        }
    }

    private LinearLayout buildHistoryPage() {
        LinearLayout view = column();
        if(!BuildConfig.VELORA_STANDALONE) view.addView(serifText("Played", 28, TEXT, false));
        MusicStatsStore.Summary summary = MusicStatsStore.getSummary(this);
        TextView subtitle = text(summary.totalPlays + " pemutaran · "
                + formatListeningTime(summary.totalMs) + " waktu dengar", 12, MUTED, false);
        subtitle.setPadding(0, dp(3), 0, dp(12));
        view.addView(subtitle);

        TextView recap = text("Statistik & Recap", 11, accentColor, true);
        recap.setPadding(0, 0, 0, dp(12));
        recap.setOnClickListener(v -> showPage("stats"));
        view.addView(recap);

        LinearLayout tabs = row();
        TextView all = pill("Semua", "all".equals(historyFilter) ? accentColor : PANEL,
                "all".equals(historyFilter) ? Color.rgb(25, 21, 18) : TEXT);
        TextView local = pill("Lokal", "local".equals(historyFilter) ? accentColor : PANEL,
                "local".equals(historyFilter) ? Color.rgb(25, 21, 18) : TEXT);
        TextView online = pill("Online", "online".equals(historyFilter) ? accentColor : PANEL,
                "online".equals(historyFilter) ? Color.rgb(25, 21, 18) : TEXT);
        tabs.addView(all, new LinearLayout.LayoutParams(0, dp(42), 1));
        LinearLayout.LayoutParams localParams = new LinearLayout.LayoutParams(0, dp(42), 1);
        localParams.setMargins(dp(6), 0, 0, 0);
        tabs.addView(local, localParams);
        LinearLayout.LayoutParams onlineParams = new LinearLayout.LayoutParams(0, dp(42), 1);
        onlineParams.setMargins(dp(6), 0, 0, 0);
        tabs.addView(online, onlineParams);
        LinearLayout.LayoutParams tabsParams = new LinearLayout.LayoutParams(-1, -2);
        tabsParams.setMargins(0, 0, 0, dp(13));
        view.addView(tabs, tabsParams);
        all.setOnClickListener(v -> { historyFilter = "all"; showPage("history"); });
        local.setOnClickListener(v -> { historyFilter = "local"; showPage("history"); });
        online.setOnClickListener(v -> { historyFilter = "online"; showPage("history"); });

        List<MusicStatsStore.TrackStat> played = MusicStatsStore.getRecentlyPlayed(this, 500);
        Map<String, MusicStatsStore.TrackStat> playedStats = new HashMap<>();
        List<MusicStatsStore.TrackStat> statsOnly = new ArrayList<>();
        List<MusicTrack> visible = new ArrayList<>();
        Set<String> included = new HashSet<>();
        for (MusicStatsStore.TrackStat stat : played) {
            if (stat == null || stat.mediaId == null || stat.mediaId.isEmpty()) continue;
            playedStats.put(stat.mediaId, stat);
            MusicTrack track = trackIndex.get(stat.mediaId);
            boolean isLocal = stat.mediaId.startsWith("local:")
                    || stat.mediaId.startsWith("offline:");
            boolean matches = "all".equals(historyFilter)
                    || ("local".equals(historyFilter) && isLocal)
                    || ("online".equals(historyFilter) && !isLocal);
            if (!matches) continue;
            if (track != null && isDisplayableTrack(track) && included.add(track.key())) {
                visible.add(track);
            } else if (track == null) {
                statsOnly.add(stat);
            }
        }

        // Preserve older history snapshots that predate the listening ledger.
        for (MusicTrack track : history) {
            if (track == null || !included.add(track.key())) continue;
            boolean isLocal = "local".equalsIgnoreCase(track.source)
                    || "offline".equalsIgnoreCase(track.source);
            boolean matches = "all".equals(historyFilter)
                    || ("local".equals(historyFilter) && isLocal)
                    || ("online".equals(historyFilter) && !isLocal);
            if (matches && isDisplayableTrack(track)) visible.add(track);
        }

        if (visible.isEmpty() && statsOnly.isEmpty()) {
            view.addView(emptyCard("Lagu yang benar-benar mulai diputar akan muncul di sini."));
        } else {
            if (!visible.isEmpty()) addTrackRows(view, visible, visible.size(), playedStats);
            if (!statsOnly.isEmpty()) {
                addSection(view, "Data pemutaran tersimpan", "", null);
                for (MusicStatsStore.TrackStat stat : statsOnly) {
                    addStatsRow(view, stat.title, stat.artist, stat.listenedMs,
                            stat.plays + " pemutaran");
                }
            }
        }
        return view;
    }

    private LinearLayout buildPlaylistsPage() {
        LinearLayout view = column();
        TextView back = text("‹  Kembali ke pustaka", 12, accentColor, true);
        view.addView(back);
        back.setOnClickListener(v -> showPage("library"));
        TextView eyebrow = text(BuildConfig.VELORA_STANDALONE ? "KOLEKSI" : "YOUR PLAYLISTS", 10, MUTED, true);
        eyebrow.setLetterSpacing(0.16f);
        eyebrow.setPadding(0, dp(17), 0, dp(3));
        view.addView(eyebrow);
        view.addView(serifText(selectedPlaylist == null ? "Playlist saya" : selectedPlaylist, 28, TEXT, false));
        if (selectedPlaylist != null) {
            TextView all = pill("← Semua playlist", PANEL, TEXT);
            all.setBackground(outlined(PANEL, LINE, 15));
            LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(-2, dp(42));
            bp.setMargins(0, dp(10), 0, dp(10));
            view.addView(all, bp);
            all.setOnClickListener(v -> { selectedPlaylist = null; showPage("playlists"); });
            LinearLayout exportActions = row();
            TextView exportM3u = pill("Ekspor M3U", PANEL, TEXT);
            TextView exportCsv = pill("Ekspor CSV", PANEL, TEXT);
            exportM3u.setBackground(outlined(PANEL, LINE, 14));
            exportCsv.setBackground(outlined(PANEL, LINE, 14));
            exportActions.addView(exportM3u, new LinearLayout.LayoutParams(0, dp(42), 1));
            LinearLayout.LayoutParams csvParams = new LinearLayout.LayoutParams(0, dp(42), 1);
            csvParams.setMargins(dp(8), 0, 0, 0);
            exportActions.addView(exportCsv, csvParams);
            LinearLayout.LayoutParams exportParams = new LinearLayout.LayoutParams(-1, -2);
            exportParams.setMargins(0, 0, 0, dp(13));
            view.addView(exportActions, exportParams);
            exportM3u.setOnClickListener(v -> startPlaylistExport("m3u"));
            exportCsv.setOnClickListener(v -> startPlaylistExport("csv"));

            ArrayList<String> ids = playlists.get(selectedPlaylist);
            List<MusicTrack> tracks = new ArrayList<>();
            if (ids != null) for (String id : ids) {
                MusicTrack t = trackIndex.get(id);
                if (isDisplayableTrack(t)) tracks.add(t);
            }
            if (tracks.isEmpty()) view.addView(emptyCard("Playlist ini belum memiliki lagu."));
            else addTrackRows(view, tracks, tracks.size());
            return view;
        }

        TextView create = pill("＋ Buat playlist", accentColor, Color.rgb(25, 21, 18));
        LinearLayout.LayoutParams createParams = new LinearLayout.LayoutParams(-1, dp(47));
        createParams.setMargins(0, dp(14), 0, dp(12));
        view.addView(create, createParams);
        create.setOnClickListener(v -> createPlaylist());
        TextView importPlaylist = pill("⇧  Impor playlist CSV / M3U", PANEL, TEXT);
        importPlaylist.setBackground(outlined(PANEL, LINE, 15));
        LinearLayout.LayoutParams importParams = new LinearLayout.LayoutParams(-1, dp(44));
        importParams.setMargins(0, 0, 0, dp(12));
        view.addView(importPlaylist, importParams);
        importPlaylist.setOnClickListener(v -> startPlaylistImport());
        if (playlists.isEmpty()) view.addView(emptyCard("Buat playlist pribadi untuk mengelompokkan lagu favoritmu."));
        for (Map.Entry<String, ArrayList<String>> entry : playlists.entrySet()) {
            LinearLayout card = row();
            card.setGravity(Gravity.CENTER_VERTICAL);
            card.setPadding(dp(14), dp(14), dp(12), dp(14));
            card.setBackground(outlined(PANEL, LINE, 16));
            LinearLayout meta = column();
            meta.addView(text("♫  " + entry.getKey(), 15, TEXT, true));
            int playableCount = 0;
            for (String id : entry.getValue()) {
                if (isDisplayableTrack(trackIndex.get(id))) playableCount++;
            }
            meta.addView(text(playableCount + " lagu", 11, MUTED, false));
            card.addView(meta, new LinearLayout.LayoutParams(0, -2, 1));
            card.addView(text("›", 25, accentColor, true));
            LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(-1, -2);
            cp.setMargins(0, dp(8), 0, 0);
            view.addView(card, cp);
            card.setOnClickListener(v -> { selectedPlaylist = entry.getKey(); showPage("playlists"); });
        }
        return view;
    }

    private LinearLayout buildStatsPage() {
        LinearLayout view = column();
        TextView back = text("‹  Kembali ke pengaturan", 12, accentColor, true);
        view.addView(back);
        back.setOnClickListener(v -> showPage("settings"));
        view.addView(serifText("Recap & Statistik", 28, TEXT, false));

        MusicStatsStore.Summary summary = MusicStatsStore.getSummary(this);
        TextView lifetime = text(summary.totalPlays + " pemutaran  ·  "
                + formatListeningTime(summary.totalMs) + " didengarkan", 13, MUTED, false);
        lifetime.setPadding(0, dp(4), 0, dp(14));
        view.addView(lifetime);

        LinearLayout recentCard = column();
        recentCard.setPadding(dp(15), dp(14), dp(15), dp(14));
        recentCard.setBackground(glassCard(
                Color.argb(226, 64, 49, 40), Color.argb(218, 30, 26, 23),
                Color.argb(105, 207, 107, 68), 18));
        recentCard.addView(text("30 HARI TERAKHIR", 10, accentColor, true));
        recentCard.addView(serifText(formatListeningTime(summary.last30DaysMs), 25, TEXT, true));
        recentCard.addView(text(summary.last30DaysPlays + " pemutaran tercatat", 11, MUTED, false));
        LinearLayout.LayoutParams recentParams = new LinearLayout.LayoutParams(-1, -2);
        recentParams.setMargins(0, 0, 0, dp(16));
        view.addView(recentCard, recentParams);

        TextView playedLink = text(BuildConfig.VELORA_STANDALONE ? "Lihat riwayat" : "Lihat semua Played", 11, accentColor, true);
        playedLink.setPadding(0, 0, 0, dp(14));
        playedLink.setOnClickListener(v -> showPage("history"));
        view.addView(playedLink);

        view.addView(serifText("Lagu teratas", 21, TEXT, false));
        if (summary.topSongs.isEmpty()) {
            view.addView(emptyCard("Statistik akan muncul setelah musik diputar."));
        } else {
            for (MusicStatsStore.TrackStat stat : summary.topSongs) {
                addStatsRow(view, stat.title, stat.artist, stat.listenedMs,
                        stat.plays + " pemutaran");
            }
        }

        view.addView(serifText("Artis teratas", 21, TEXT, false));
        if (summary.topArtists.isEmpty()) {
            view.addView(text("Belum ada data artis.", 11, MUTED, false));
        } else {
            for (MusicStatsStore.NamedStat stat : summary.topArtists) {
                addStatsRow(view, stat.name, "Artis", stat.listenedMs,
                        stat.plays + " pemutaran");
            }
        }

        view.addView(serifText("Album teratas", 21, TEXT, false));
        if (summary.topAlbums.isEmpty()) {
            view.addView(text("Belum ada data album.", 11, MUTED, false));
        } else {
            for (MusicStatsStore.NamedStat stat : summary.topAlbums) {
                addStatsRow(view, stat.name, "Album", stat.listenedMs,
                        stat.plays + " pemutaran");
            }
        }

        TextView share = pill("Bagikan Recap", accentColor, Color.rgb(25, 21, 18));
        LinearLayout.LayoutParams shareParams = new LinearLayout.LayoutParams(-1, dp(48));
        shareParams.setMargins(0, dp(18), 0, dp(10));
        view.addView(share, shareParams);
        share.setOnClickListener(v -> shareMusicRecap(summary));
        return view;
    }

    private void addStatsRow(LinearLayout target, String title, String subtitle,
                             long listenedMs, String playsLabel) {
        LinearLayout item = row();
        item.setGravity(Gravity.CENTER_VERTICAL);
        item.setPadding(dp(11), dp(10), dp(10), dp(10));
        item.setBackground(outlined(PANEL, LINE, 14));
        LinearLayout meta = column();
        if(BuildConfig.VELORA_STANDALONE) {
            title = title.contains("@") ? "Tanpa nama" : VeloraDisplayMetadata.title(title);
            subtitle = subtitle.contains("@") || subtitle.equalsIgnoreCase("Unknown artist") ? "" : subtitle;
        }
        TextView name = text(title, 12, TEXT, true);
        name.setMaxLines(2);
        TextView details = text((subtitle.isEmpty() ? "" : subtitle + " · ") + playsLabel, 10, MUTED, false);
        details.setMaxLines(1);
        meta.addView(name);
        meta.addView(details);
        item.addView(meta, new LinearLayout.LayoutParams(0, -2, 1));
        item.addView(text(formatListeningTime(listenedMs), 10, accentColor, true));
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.setMargins(0, dp(6), 0, 0);
        target.addView(item, params);
    }

    private void shareMusicRecap(MusicStatsStore.Summary summary) {
        StringBuilder recap = new StringBuilder();
        recap.append(BuildConfig.VELORA_STANDALONE ? "Velora Recap\n" : "Auralys Recap\n")
                .append("Total: ").append(summary.totalPlays).append(" pemutaran · ")
                .append(formatListeningTime(summary.totalMs)).append("\n")
                .append("30 hari: ").append(summary.last30DaysPlays).append(" pemutaran · ")
                .append(formatListeningTime(summary.last30DaysMs)).append("\n");
        if (!summary.topSongs.isEmpty()) {
            recap.append("\nLagu teratas:\n");
            for (int i = 0; i < summary.topSongs.size(); i++) {
                MusicStatsStore.TrackStat stat = summary.topSongs.get(i);
                recap.append(i + 1).append(". ").append(stat.title).append(" — ")
                        .append(stat.artist).append("\n");
            }
        }
        if (!summary.topArtists.isEmpty()) {
            recap.append("\nArtis teratas: ");
            for (int i = 0; i < summary.topArtists.size(); i++) {
                if (i > 0) recap.append(", ");
                recap.append(summary.topArtists.get(i).name);
            }
            recap.append("\n");
        }
        Intent shareIntent = new Intent(Intent.ACTION_SEND);
        shareIntent.setType("text/plain");
        shareIntent.putExtra(Intent.EXTRA_TEXT, recap.toString());
        startActivity(Intent.createChooser(shareIntent, "Bagikan Recap"));
    }

    private void openAppSettings() {
        if (BuildConfig.VELORA_STANDALONE) {
            if (!"settings".equals(page)) veloraSettingsOrigin = page;
            veloraSettingsGroup = "";
        }
        showPage("settings");
    }

    private void openVeloraSettingsGroup(String group) {
        veloraSettingsGroup = group;
        showPage("settings");
    }

    private void backFromVeloraSettings() {
        if ("Sumber lirik".equals(veloraSettingsGroup)) {
            openVeloraSettingsGroup("Pengaturan lirik");
        } else if ("Syarat & Ketentuan".equals(veloraSettingsGroup)||"Kebijakan Privasi".equals(veloraSettingsGroup)){
            openVeloraSettingsGroup("Privasi dan keamanan");
        } else if (!veloraSettingsGroup.isEmpty()) {
            openVeloraSettingsGroup("");
        } else {
            showPage(veloraSettingsOrigin);
        }
    }

    private void veloraSettingsAction(LinearLayout group, String icon, String label,
                                      String summary, Runnable target) {
        addProfileAction(group, icon, label, summary, target);
        View action = group.getChildAt(group.getChildCount() - 1);
        action.setContentDescription(label + ". " + summary);
        action.setBackground(outlined(PANEL, LINE, 18));
        action.setMinimumHeight(dp(64));
        action.setFocusable(true);
        if (action instanceof ViewGroup) {
            ViewGroup children = (ViewGroup) action;
            for (int i = 0; i < children.getChildCount(); i++) {
                children.getChildAt(i).setImportantForAccessibility(
                        View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
            }
        }
        ViewCompat.setAccessibilityDelegate(action, new AccessibilityDelegateCompat() {
            @Override
            public void onInitializeAccessibilityNodeInfo(View host, AccessibilityNodeInfoCompat info) {
                super.onInitializeAccessibilityNodeInfo(host, info);
                info.setClassName(android.widget.Button.class.getName());
            }
        });
    }

    private void addVeloraSettingsToggle(LinearLayout view,String label,boolean checked,java.util.function.Consumer<Boolean> changed) {
        android.widget.Switch toggle=new android.widget.Switch(this);toggle.setText(label);toggle.setTextColor(TEXT);
        toggle.setPadding(dp(14),dp(9),dp(14),dp(9));toggle.setBackground(outlined(PANEL,LINE,18));toggle.setChecked(checked);
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,dp(58));lp.bottomMargin=dp(8);view.addView(toggle,lp);
        toggle.setOnCheckedChangeListener((button,on)->changed.accept(on));
    }
    private void veloraLyricsPreferencesChanged() {
        persistAppearance();
        cancelVeloraLyricsLookup();
        veloraLastPrefetch="";
        if (lyricsAutoOpen) maybeStartAutomaticAiLyrics(currentTrack);
    }

    private LinearLayout buildVeloraSettingsPage() {
        LinearLayout view = column();
        TextView heading = serifText(veloraSettingsGroup.isEmpty()
                ? "Pengaturan Velora" : veloraSettingsGroup, 28, TEXT, false);
        ViewCompat.setAccessibilityHeading(heading, true);
        if (!veloraSettingsGroup.isEmpty()) {
            LinearLayout compact = row(); compact.setGravity(Gravity.CENTER_VERTICAL);
            TextView back=pill("‹",PANEL_ALT,TEXT);
            back.setTextSize(26);back.setContentDescription("Kembali ke pengaturan");
            back.setOnClickListener(v -> backFromVeloraSettings());
            LinearLayout.LayoutParams backSize=new LinearLayout.LayoutParams(dp(48),dp(48));
            backSize.rightMargin=dp(12);compact.addView(back,backSize);
            compact.addView(heading,new LinearLayout.LayoutParams(0,-2,1));
            LinearLayout.LayoutParams topSize=new LinearLayout.LayoutParams(-1,-2);
            topSize.bottomMargin=dp(14);view.addView(compact,topSize);
        } else {
            LinearLayout intro = veloraSurface(view, Color.rgb(49, 45, 69), PANEL, 21);
            intro.addView(heading);
        }
        switch (veloraSettingsGroup) {
            case "Atur Beranda":
                addVeloraSettingsToggle(view,"Lanjut dengarkan",veloraShowRecentShelf,v->{veloraShowRecentShelf=v;persistAppearance();});
                addVeloraSettingsToggle(view,"Favorit",showLikedShelf,v->{showLikedShelf=v;persistAppearance();});
                addVeloraSettingsToggle(view,"Tangga lagu",showChartsShelf,v->{showChartsShelf=v;persistAppearance();});
                addVeloraSettingsToggle(view,"DJ & Remix",showDjShelf,v->{showDjShelf=v;persistAppearance();});
                break;
            case "Pengaturan lirik":
                addVeloraSettingsToggle(view,"Cari lirik online",!getVeloraLyricsProviders().isEmpty(),v->{
                    lyricsLyricsPlusEnabled=v;lyricsBetterLyricsEnabled=v;lyricsLrclibEnabled=v;lyricsKuGouEnabled=v;
                    lyricsPaxsenixEnabled=v;lyricsZemerEnabled=v;lyricsYouTubeMusicEnabled=v;lyricsYouTubeSubtitleEnabled=v;
                    persistAppearance();cancelVeloraLyricsLookup();veloraLastPrefetch="";
                });
                addVeloraSettingsToggle(view,"Ikuti posisi lagu",lyricsAutoScroll,v->{lyricsAutoScroll=v;persistAppearance();});
                addVeloraSettingsToggle(view,"Ketuk baris untuk lompat",lyricsTapToSeek,v->{lyricsTapToSeek=v;persistAppearance();});
                addVeloraSettingsToggle(view,"Siapkan lirik saat mulai",lyricsAutoOpen,v->{lyricsAutoOpen=v;persistAppearance();});
                addVeloraSettingsToggle(view,"Sorot kata",lyricsWordHighlightEnabled,v->{lyricsWordHighlightEnabled=v;persistAppearance();});
                veloraSettingsAction(view,"Aa","Ukuran teks","Atur kenyamanan baca",this::showLyricsSizeDialog);
                if (BuildConfig.VELORA_LIRAVA_PREVIEW)
                    veloraSettingsAction(view,"≡","Sumber lirik","Pilih layanan pencarian lirik",() -> openVeloraSettingsGroup("Sumber lirik"));
                break;
            case "Sumber lirik":
                addVeloraSettingsToggle(view,"LyricsPlus",lyricsLyricsPlusEnabled,v->{lyricsLyricsPlusEnabled=v;veloraLyricsPreferencesChanged();});
                addVeloraSettingsToggle(view,"BetterLyrics",lyricsBetterLyricsEnabled,v->{lyricsBetterLyricsEnabled=v;veloraLyricsPreferencesChanged();});
                addVeloraSettingsToggle(view,"LRCLIB",lyricsLrclibEnabled,v->{lyricsLrclibEnabled=v;veloraLyricsPreferencesChanged();});
                addVeloraSettingsToggle(view,"KuGou",lyricsKuGouEnabled,v->{lyricsKuGouEnabled=v;veloraLyricsPreferencesChanged();});
                addVeloraSettingsToggle(view,"Paxsenix",lyricsPaxsenixEnabled,v->{lyricsPaxsenixEnabled=v;veloraLyricsPreferencesChanged();});
                addVeloraSettingsToggle(view,"Zemer",lyricsZemerEnabled,v->{lyricsZemerEnabled=v;veloraLyricsPreferencesChanged();});
                addVeloraSettingsToggle(view,"YouTube Music Lyrics",lyricsYouTubeMusicEnabled,v->{lyricsYouTubeMusicEnabled=v;veloraLyricsPreferencesChanged();});
                addVeloraSettingsToggle(view,"YouTube Subtitle",lyricsYouTubeSubtitleEnabled,v->{lyricsYouTubeSubtitleEnabled=v;veloraLyricsPreferencesChanged();});
                break;
            case "Pemutaran":
                veloraSettingsAction(view, "♫", "Audio",
                        BuildConfig.VELORA_LIRAVA_PREVIEW ? "Equalizer, stereo & vokal" : "Preset EQ · bass boost · reverb", this::showEqualizer);
                veloraSettingsAction(view, "◉", "Lewati keheningan",
                        skipSilenceEnabled ? "Aktif · memotong bagian hening" : "Nonaktif · pemutaran normal",
                        this::showSkipSilenceDialog);
                veloraSettingsAction(view, "◷", "Timer tidur", "Preset · akhir lagu · fade-out",
                        this::showSleepTimerDialog);
                veloraSettingsAction(view, "↗", "Tempo & nada", playbackSpeedLabel(playbackSpeed), this::showPlaybackSpeedDialog);
                veloraSettingsAction(view, "◉", "Volume pemutar", "Atur volume tanpa mengubah audio lain", this::showVolumeDialog);
                break;
            case "Lirik":
                veloraSettingsAction(view, "♫", "Tampilan lirik",
                        "Sinkronisasi dan ukuran teks", this::showLyricsSettingsDialog);
                break;
            case "Pemutar layar penuh":
                addVeloraSettingsToggle(view,"Animasi ambient sampul",veloraPlayerAmbient,v->{veloraPlayerAmbient=v;persistAppearance();});
                addVeloraSettingsToggle(view,"Tampilkan waktu tersisa",veloraRemainingTime,v->{veloraRemainingTime=v;persistAppearance();});
                veloraSettingsAction(view,"◷","Timer tidur","Atur kapan musik berhenti",this::showSleepTimerDialog);
                veloraSettingsAction(view,"♫","Audio","Equalizer, stereo, vokal",this::showEqualizer);
                break;
            case "Tampilan":
                veloraSettingsAction(view,"▶","Pemutar layar penuh","Animasi, waktu tersisa, audio",()->openVeloraSettingsGroup("Pemutar layar penuh"));
                veloraSettingsAction(view, "▤", "Atur Beranda", "Pilih rak musik yang ditampilkan",
                        this::showVeloraHomeSettingsDialog);
                veloraSettingsAction(view, "◐", "Tema & Warna", "Palet dan aksen", this::showThemeDialog);
                veloraSettingsAction(view, "Aa", "Font & Tipografi", "Atur font aplikasi", this::showFontDialog);
                veloraSettingsAction(view, "▦", "Tata letak", "Ukuran sel grid · skala tampilan",
                        this::showDisplaySettingsDialog);
                veloraSettingsAction(view, "↗", "Gerakan antarmuka",
                        veloraInterfaceMotion ? "Aktif · mengikuti sistem Android" : "Mati",
                        this::showVeloraMotionSettingsDialog);
                veloraSettingsAction(view, "◉", "Pemutar mini", "Animasi equalizer",
                        this::showMiniPlayerSettingsDialog);
                break;
            case "Pustaka dan data":
                veloraSettingsAction(view, "▣", "Buka Pustaka", library.size() + " lagu",
                        () -> showPage("library"));
                veloraSettingsAction(view, "◷", "Riwayat putar", "Pemutaran lokal dan online",
                        () -> showPage("history"));
                veloraSettingsAction(view, "▥", "Statistik & Recap",
                        "Waktu dengar · lagu, artis, dan album teratas", () -> showPage("stats"));
                veloraSettingsAction(view, "⇧", "Cadangan & Pemulihan",
                        "Ekspor atau pulihkan pustaka dan pengaturan", this::showBackupRestoreDialog);
                veloraSettingsAction(view, "♫", "File perangkat", "Pilih audio untuk didengarkan offline", this::openAudioPicker);
                break;
            case "Pembaruan":
                LinearLayout versionCard = veloraSurface(view,Color.rgb(48,41,72),BG,24);
                LinearLayout identity=row();identity.setGravity(Gravity.CENTER_VERTICAL);
                ImageView updateLogo=new ImageView(this);updateLogo.setImageResource(R.drawable.ic_velora);
                identity.addView(updateLogo,new LinearLayout.LayoutParams(dp(52),dp(52)));
                LinearLayout versionMeta=column();versionMeta.setPadding(dp(14),0,0,0);
                versionMeta.addView(text("Terpasang",12,MUTED,false));
                versionMeta.addView(serifText("Velora "+BuildConfig.VERSION_NAME,24,TEXT,true));
                identity.addView(versionMeta,new LinearLayout.LayoutParams(0,-2,1));
                versionCard.addView(identity);
                TextView check = pill(musicUpdateCheckPending ? "Memeriksa…" : musicUpdateDownloadPending ? "Mengunduh…" : "Periksa pembaruan",accentColor,Color.WHITE);
                check.setContentDescription("Periksa pembaruan");
                check.setEnabled(!musicUpdateCheckPending && !musicUpdateDownloadPending);
                LinearLayout.LayoutParams checkParams = new LinearLayout.LayoutParams(-1,dp(52));
                checkParams.topMargin=dp(16);versionCard.addView(check,checkParams);
                check.setOnClickListener(v -> checkForMusicUpdate(false));installPressFeedback(check);
                break;
            case "Jaringan":
                addVeloraNetworkDashboard(view);
                break;
            case "Kunci aplikasi":
                LinearLayout protection = veloraSurface(view,Color.rgb(43,61,65),BG,24);
                protection.addView(serifText(isPinEnabled() ? "Terkunci saat keluar" : "Kunci belum aktif",22,TEXT,true));
                protection.addView(text("PIN 4–8 angka diminta saat kembali membuka Velora, bukan saat berpindah menu.",12,MUTED,false));
                veloraSettingsAction(view,"●",isPinEnabled() ? "Ganti PIN" : "Aktifkan PIN",
                        "Lindungi akses ke aplikasi",() -> {if (isPinEnabled()) verifyCurrentPin(true); else showSetPinDialog();});
                if (isPinEnabled()) veloraSettingsAction(view,"○","Matikan kunci","Verifikasi PIN terlebih dahulu",() -> verifyCurrentPin(false));
                break;
            case "Tentang Velora":
                LinearLayout brandCard = veloraSurface(view, Color.rgb(52,36,73), BG, 26);
                ImageView brandIcon = new ImageView(this);
                brandIcon.setImageResource(R.drawable.ic_velora);
                brandIcon.setContentDescription("Logo Velora");
                LinearLayout.LayoutParams logoParams=new LinearLayout.LayoutParams(dp(70),dp(70));
                logoParams.bottomMargin=dp(12);brandCard.addView(brandIcon,logoParams);
                brandCard.addView(serifText("Velora",36,TEXT,true));
                TextView strap=text("Musik dalam satu ruang.",16,MUTED,false);
                strap.setPadding(0,dp(4),0,dp(16));brandCard.addView(strap);
                TextView story=text("Berawal dari Aryanzz Music, Velora dikembangkan menjadi aplikasi musik mandiri untuk menemukan, menikmati, dan menyimpan musik favorit.",15,TEXT,false);
                story.setLineSpacing(dp(4),1f);story.setPadding(0,0,0,dp(16));brandCard.addView(story);
                TextView experience=text("Dengarkan musik online atau koleksi sendiri, dengan lirik dan pemutar yang terus dikembangkan dari masukan pengguna.",13,MUTED,false);
                experience.setLineSpacing(dp(3),1f);brandCard.addView(experience);
                TextView version=pill("Versi "+BuildConfig.VERSION_NAME,PANEL_ALT,TEXT);
                LinearLayout.LayoutParams vp=new LinearLayout.LayoutParams(-2,dp(38));vp.topMargin=dp(18);brandCard.addView(version,vp);
                break;
            case "Syarat & Ketentuan":
                addVeloraLegalPage(view,VeloraLegal.TERMS);
                break;
            case "Kebijakan Privasi":
                addVeloraLegalPage(view,VeloraLegal.PRIVACY);
                break;
            case "Privasi dan keamanan":
                veloraSettingsAction(view, "▣", "Kunci aplikasi",
                        isPinEnabled() ? "Aktif" : "Nonaktif", () -> openVeloraSettingsGroup("Kunci aplikasi"));
                veloraSettingsAction(view, "⌕", "Riwayat pencarian",
                        saveSearchHistory ? "Simpan hingga 10 pencarian" : "Penyimpanan nonaktif",
                        this::showSearchHistorySettingsDialog);
                veloraSettingsAction(view, "♧", "Persetujuan fitur", "AI Lyrics dan pengenalan lagu",
                        this::showPrivacySettingsDialog);
                veloraSettingsAction(view,"≡","Syarat & Ketentuan","Penggunaan aplikasi dan hak musik",
                        ()->openVeloraSettingsGroup("Syarat & Ketentuan"));
                veloraSettingsAction(view,"♧","Kebijakan Privasi","Data, izin, dan kontrol pengguna",
                        ()->openVeloraSettingsGroup("Kebijakan Privasi"));
                veloraSettingsAction(view, "◉", "Pengenalan lagu sekitar", "Izin mikrofon",
                        this::showMicrophonePrivacyDialog);
                break;
            default:
                veloraSettingsAction(view, "♫", "Pemutaran", "Audio, keheningan, dan timer tidur",
                        () -> openVeloraSettingsGroup("Pemutaran"));
                veloraSettingsAction(view, "≡", "Lirik", "Tampilan, sinkronisasi, dan sumber",
                        this::showLyricsSettingsDialog);
                veloraSettingsAction(view, "▦", "Tampilan", "Beranda, tema, font, dan pemutar mini",
                        () -> openVeloraSettingsGroup("Tampilan"));
                veloraSettingsAction(view, "▣", "Pustaka dan data", "Riwayat putar, statistik, dan cadangan",
                        () -> openVeloraSettingsGroup("Pustaka dan data"));
                veloraSettingsAction(view, "♧", "Privasi dan keamanan", "Kunci aplikasi, riwayat, dan izin",
                        () -> openVeloraSettingsGroup("Privasi dan keamanan"));
                veloraSettingsAction(view, "◉", "Wi-Fi & data", "Uji kualitas jaringan", () -> openVeloraSettingsGroup("Jaringan"));
                if (BuildConfig.VELORA_LIRAVA_PREVIEW && !BuildConfig.DEBUG) {
                    veloraSettingsAction(view, "↻", "Pembaruan aplikasi", "Versi " + BuildConfig.VERSION_NAME, this::showVeloraUpdateSettings);
                }
                veloraSettingsAction(view, "◈", "Tentang Velora", "Cerita dan versi aplikasi",
                        () -> openVeloraSettingsGroup("Tentang Velora"));
        }
        return view;
    }

    private void addVeloraLegalPage(LinearLayout view,String[][] sections){
        TextView date=text("Berlaku "+VeloraLegal.EFFECTIVE,12,MUTED,false);
        date.setPadding(dp(8),dp(4),dp(8),dp(16));view.addView(date);
        for(String[] section:sections){
            LinearLayout card=veloraSurface(view,PANEL,BG,19);
            card.addView(serifText(section[0],17,TEXT,true));
            TextView body=text(section[1],13,MUTED,false);
            body.setLineSpacing(dp(3),1f);body.setPadding(0,dp(8),0,0);card.addView(body);
        }
        veloraSettingsAction(view,"☎","Bantuan & kontak","Hubungi WhatsApp",()->{
            try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(VeloraLegal.SUPPORT)));}
            catch(Exception unavailable){toast("WhatsApp belum dapat dibuka.");}
        });
    }

    private LinearLayout buildSettingsPage() {
        if (BuildConfig.VELORA_STANDALONE) return buildVeloraSettingsPage();
        LinearLayout view = column();
        view.addView(serifText("Pengaturan", 28, TEXT, false));
        addProfileAction(view, "◐", "Tema & Warna", "Charcoal · Burnt Orange · palet aksen", this::showThemeDialog);
        addProfileAction(view, "Aa", "Font & Tipografi", "Auralys Serif · System · SF Mono", this::showFontDialog);
        addProfileAction(view, "♫", "Tampilan Lirik", "Auto-scroll · ukuran · ketuk untuk seek", this::showLyricsSettingsDialog);
        addProfileAction(view, "◉", "Dynamic Island", "Kapsul mini-player · animasi equalizer", this::showMiniPlayerSettingsDialog);
        addProfileAction(view, "♫", "Audio", "Preset EQ · bass boost · reverb", this::showEqualizer);
        addProfileAction(view, "◉", "Lewati keheningan", skipSilenceEnabled ? "Aktif · memotong bagian hening" : "Nonaktif · pemutaran normal", this::showSkipSilenceDialog);
        addProfileAction(view, "◷", "Timer tidur", "Preset · akhir lagu · fade-out", this::showSleepTimerDialog);
        addProfileAction(view, "▦", "Tampilan", "Ukuran sel grid · skala tampilan", this::showDisplaySettingsDialog);
        if (BuildConfig.VELORA_STANDALONE) {
            addProfileAction(view, "▤", "Atur Beranda", "Pilih rak musik yang ditampilkan",
                    this::showVeloraHomeSettingsDialog);
        } else {
            addProfileAction(view, "▤", "Playlist otomatis", "Atur rak Beranda yang ditampilkan",
                    this::showAutoPlaylistSettingsDialog);
        }
        addProfileAction(view, "▣", "Penyimpanan", library.size() + " lagu", () ->
                toast(library.size() + " lagu di pustaka."));
        addProfileAction(view, "⇧", "Cadangan & Pemulihan",
                "Ekspor atau pulihkan pustaka dan pengaturan", this::showBackupRestoreDialog);
        addProfileAction(view, "▣", "Kunci aplikasi",
                isPinEnabled() ? "Aktif · PIN saat aplikasi dibuka" : "Nonaktif · PIN 4–8 digit",
                this::showPinSettingsDialog);
        addProfileAction(view, "⌕", "Riwayat pencarian", saveSearchHistory ? "Simpan maksimal 10 pencarian terakhir" : "Penyimpanan riwayat nonaktif", this::showSearchHistorySettingsDialog);
        addProfileAction(view, "◷", "Played", "Semua pemutaran, riwayat lokal dan online", () -> showPage("history"));
        addProfileAction(view, "▥", "Statistik & Recap",
                "Waktu dengar · lagu, artis, dan album teratas", () -> showPage("stats"));
        if (!BuildConfig.VELORA_STANDALONE) {
            addProfileAction(view, "♧", "Dengar bersama", "Pratinjau tampilan sesi bersama", this::showListenTogetherInfo);
        }
        addProfileAction(view, "♧", "Privasi", "Persetujuan AI Lyrics dan pengenalan lagu", this::showPrivacySettingsDialog);
        addProfileAction(view, "◉", "Pengenalan lagu sekitar", "Mikrofon · maksimum 12 detik · persetujuan dapat dicabut", this::showMicrophonePrivacyDialog);
        addProfileAction(view, "♫", "Lirik", "AI Lyrics · sinkronisasi dan lirik manual", this::showLyrics);
        if (!BuildConfig.VELORA_STANDALONE || BuildConfig.VELORA_LIRAVA_PREVIEW) {
            addProfileAction(view, "↻", "Pembaruan aplikasi", "Periksa dan pasang versi terbaru", () ->
                    checkForMusicUpdate(false));
        }
        addProfileAction(view, "◈", "Tentang", APP_BRAND, () ->
                new AlertDialog.Builder(this).setTitle(APP_BRAND)
                        .setMessage(APP_BRAND + " menggabungkan katalog musik, audio berlisensi terbuka, dan file musik pribadi. Pemutaran musik komersial mengikuti ketentuan layanan sumbernya.")
                        .setPositiveButton("Tutup", null).show());
        return view;
    }

    private void showSkipSilenceDialog() {
        boolean wasEnabled = skipSilenceEnabled;
        new AlertDialog.Builder(this)
                .setTitle("Lewati keheningan")
                .setMessage("Memotong bagian hening pada audio yang didukung. Hasilnya bergantung pada format dan sumber stream.")
                .setPositiveButton(wasEnabled ? "Matikan" : "Aktifkan", (dialog, which) -> {
                    skipSilenceEnabled = !wasEnabled;
                    persistAppearance();
                    startService(new Intent(this, MusicPlaybackService.class)
                            .setAction(MusicPlaybackService.ACTION_SET_SKIP_SILENCE)
                            .putExtra(MusicPlaybackService.EXTRA_SKIP_SILENCE_ENABLED, skipSilenceEnabled));
                    showPage("settings");
                    toast(skipSilenceEnabled
                            ? "Lewati keheningan diaktifkan."
                            : "Lewati keheningan dimatikan.");
                })
                .setNegativeButton("Batal", null)
                .show();
    }

    private void showBackupRestoreDialog() {
        String[] actions = {"Buat cadangan JSON", "Pulihkan dari file JSON"};
        new AlertDialog.Builder(this)
                .setTitle("Cadangan & Pemulihan")
                .setItems(actions, (dialog, which) -> {
                    if (which == 0) createBackupFile();
                    else restoreBackupFile();
                })
                .setNegativeButton("Batal", null)
                .show();
    }

    private void createBackupFile() {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        intent.putExtra(Intent.EXTRA_TITLE,
                "auralys-backup-" + System.currentTimeMillis() + ".json");
        backupExportLauncher.launch(intent);
    }

    private void restoreBackupFile() {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        backupImportLauncher.launch(intent);
    }

    private void restoreBackup(Uri uri) {
        try (InputStream input = getContentResolver().openInputStream(uri)) {
            if (input == null) throw new java.io.IOException("File cadangan tidak dapat dibuka.");
            MusicBackupManager.importBackup(getSharedPreferences(PREFS, MODE_PRIVATE), input);
            library.clear();
            trackIndex.clear();
            favorites.clear();
            history.clear();
            searchHistory.clear();
            manualLyrics.clear();
            playlists.clear();
            selectedPlaylist = null;
            loadStore();
            loadAppearancePreferences();
            showPage("settings");
            toast("Cadangan berhasil dipulihkan. Pengaturan dan pustaka telah dimuat ulang.");
        } catch (Exception error) {
            toast("Pemulihan cadangan gagal: " + error.getMessage());
        }
    }

    private boolean isPinEnabled() {
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        return !prefs.getString("app_pin_hash", "").isEmpty()
                && !prefs.getString("app_pin_salt", "").isEmpty()
                && !prefs.getString("app_pin_algorithm", "").isEmpty();
    }

    private void showPinSettingsDialog() {
        if (!isPinEnabled()) {
            showSetPinDialog();
            return;
        }
        new AlertDialog.Builder(this).setTitle("Kunci aplikasi")
                .setMessage(BuildConfig.VELORA_STANDALONE
                        ? "PIN diminta saat Velora dibuka kembali setelah keluar. PIN tidak mengenkripsi file musik atau data aplikasi."
                        : "PIN diminta saat Auralys dibuka. PIN tidak mengenkripsi file musik atau data aplikasi.")
                .setItems(new String[]{"Ganti PIN", "Matikan PIN"}, (dialog, which) ->
                        verifyCurrentPin(which == 0))
                .setNegativeButton("Batal", null)
                .show();
    }

    private void verifyCurrentPin(boolean changePin) {
        EditText currentPin = field("Masukkan PIN saat ini");
        currentPin.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Verifikasi PIN")
                .setView(currentPin)
                .setPositiveButton("Verifikasi", null)
                .setNegativeButton("Batal", null)
                .create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE)
                .setOnClickListener(v -> {
                    SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
                    boolean valid = MusicPinManager.verify(
                            currentPin.getText().toString(),
                            prefs.getString("app_pin_salt", ""),
                            prefs.getString("app_pin_hash", ""),
                            prefs.getString("app_pin_algorithm", ""));
                    if (!valid) {
                        currentPin.setError("PIN salah.");
                        currentPin.setText("");
                        return;
                    }
                    dialog.dismiss();
                    if (changePin) {
                        showSetPinDialog();
                    } else {
                        prefs.edit().remove("app_pin_hash").remove("app_pin_salt")
                                .remove("app_pin_algorithm").apply();
                        pinUnlocked = true;
                        if (veloraPinPrompt != null) veloraPinPrompt.markUnlocked();
                        toast("Kunci aplikasi dimatikan.");
                        showPage("settings");
                    }
                }));
        dialog.show();
    }

    private void showSetPinDialog() {
        EditText first = field("PIN baru · 4–8 angka");
        first.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        EditText confirm = field("Ulangi PIN baru");
        confirm.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        LinearLayout content = column();
        content.setPadding(dp(10), dp(8), dp(10), dp(4));
        content.addView(first);
        LinearLayout.LayoutParams confirmParams = new LinearLayout.LayoutParams(-1, -2);
        confirmParams.setMargins(0, dp(10), 0, 0);
        content.addView(confirm, confirmParams);
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Aktifkan kunci aplikasi")
                .setMessage("PIN melindungi akses saat aplikasi dibuka, bukan mengenkripsi file musik.")
                .setView(content)
                .setPositiveButton("Aktifkan", null)
                .setNegativeButton("Batal", null)
                .create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE)
                .setOnClickListener(v -> {
                    String pin = first.getText().toString();
                    String repeated = confirm.getText().toString();
                    if (!pin.matches("[0-9]{4,8}")) {
                        first.setError("Gunakan 4–8 angka.");
                        return;
                    }
                    if (!pin.equals(repeated)) {
                        confirm.setError("PIN tidak sama.");
                        confirm.setText("");
                        return;
                    }
                    try {
                        MusicPinManager.PinHash hash = MusicPinManager.create(pin);
                        getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                                .putString("app_pin_salt", hash.salt)
                                .putString("app_pin_hash", hash.hash)
                                .putString("app_pin_algorithm", hash.algorithm)
                                .apply();
                        pinUnlocked = true;
                        if (veloraPinPrompt != null) veloraPinPrompt.markUnlocked();
                        dialog.dismiss();
                        toast("Kunci aplikasi diaktifkan.");
                        showPage("settings");
                    } catch (Exception error) {
                        toast("PIN tidak dapat disimpan: " + error.getMessage());
                    }
                }));
        dialog.show();
    }

    private void showPinUnlockIfRequired() {
        if (!isPinEnabled()) {
            pinUnlocked = true;
            return;
        }
        if (pinUnlocked || (pinUnlockDialog != null && pinUnlockDialog.isShowing())) return;
        pinUnlocked = false;
        EditText input = field("Masukkan PIN");
        input.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Auralys terkunci")
                .setMessage("Masukkan PIN untuk melanjutkan.")
                .setView(input)
                .setPositiveButton("Buka", null)
                .setNegativeButton("Keluar", (ignored, which) -> finish())
                .create();
        dialog.setCancelable(false);
        dialog.setCanceledOnTouchOutside(false);
        pinUnlockDialog = dialog;
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE)
                .setOnClickListener(v -> {
                    SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
                    boolean valid = MusicPinManager.verify(
                            input.getText().toString(),
                            prefs.getString("app_pin_salt", ""),
                            prefs.getString("app_pin_hash", ""),
                            prefs.getString("app_pin_algorithm", ""));
                    if (!valid) {
                        input.setError("PIN salah.");
                        input.setText("");
                        return;
                    }
                    pinUnlocked = true;
                    pinUnlockDialog = null;
                    dialog.dismiss();
                }));
        dialog.show();
    }

    private void showPrivacySettingsDialog() {
        if(BuildConfig.VELORA_STANDALONE){
            new AlertDialog.Builder(this).setTitle("Izin fitur")
                    .setMessage("Dikte judul menggunakan pengenalan suara di perangkat. Lirik online memakai informasi lagu, bukan rekaman mikrofon. Kamu bisa mengatur akses mikrofon di pengaturan Android dan menonaktifkan sumber lirik di menu Lirik.")
                    .setPositiveButton("Tutup",null)
                    .setNeutralButton("Izin Android",(d,w)->{
                        try{startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.parse("package:"+getPackageName())));}catch(Exception ex){toast("Buka Pengaturan Android, pilih Aplikasi, lalu Velora.");}
                    }).show();return;
        }
        SharedPreferences privacy = getSharedPreferences(PREFS, MODE_PRIVATE);
        boolean aiAllowed = privacy.getBoolean("ai_lyrics_audio_consent", false);
        boolean recognitionAllowed = privacy.getBoolean("music_recognition_audio_consent", false);
        boolean microphoneAllowed = privacy.getBoolean("music_microphone_recognition_consent", false);
        boolean microphoneGranted = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                == PackageManager.PERMISSION_GRANTED;
        String message = "AI Lyrics / Workers AI: " + (aiAllowed ? "diizinkan" : "belum diizinkan")
                + "\nPengenalan lagu AudD dari pemutar: " + (recognitionAllowed ? "diizinkan" : "tidak diizinkan")
                + "\nPengenalan mikrofon: " + (microphoneAllowed ? "disetujui" : "belum disetujui")
                + "\nIzin mikrofon Android: " + (microphoneGranted ? "diizinkan" : "belum diberikan")
                + "\n\nAI Lyrics dan AudD dari pemutar hanya mengambil audio yang sedang diputar Auralys. Pengenalan mikrofon adalah fitur terpisah dan hanya aktif setelah tombol Kenali lagu ditekan, persetujuan diberikan, serta izin Android disetujui.";
        new AlertDialog.Builder(this).setTitle("Privasi & persetujuan audio")
                .setMessage(message)
                .setNeutralButton(recognitionAllowed ? "Cabut izin AudD" : "Izinkan AudD",
                        (dialog, which) -> {
                            boolean allow = !recognitionAllowed;
                            privacy.edit()
                                    .putBoolean("music_recognition_audio_consent", allow)
                                    .putBoolean("music_recognition_consent_decided", true)
                                    .apply();
                            if (!allow) stopAiLyricsSession(aiLyricsSessionId);
                            toast(allow ? "Pengenalan lagu AudD diizinkan."
                                    : "Izin pengenalan lagu AudD dicabut.");
                        })
                .setNegativeButton("Cabut semua izin audio", (dialog, which) -> {
                    privacy.edit()
                            .putBoolean("ai_lyrics_audio_consent", false)
                            .putBoolean("music_recognition_audio_consent", false)
                            .putBoolean("music_recognition_consent_decided", false)
                            .putBoolean("music_microphone_recognition_consent", false)
                            .apply();
                    stopAiLyricsSession(aiLyricsSessionId);
                    cancelMicrophoneCapture();
                    cancelVeloraTitleVoice();
                    toast("Semua izin pemrosesan audio dicabut.");
                })
                .setPositiveButton("Tutup", null)
                .show();
    }

    private void showMicrophonePrivacyDialog() {
        if (BuildConfig.VELORA_STANDALONE) {
            new AlertDialog.Builder(this).setTitle("Dikte judul lagu")
                    .setMessage("Mikrofon aktif setelah ikon Cari ditekan dan Android memberi izin. "
                            + "Ucapan dikenali di perangkat. Hanya teks judul dipakai untuk pencarian; "
                            + "Velora tidak mengirim rekaman suara.")
                    .setPositiveButton("Tutup", null).show();
            return;
        }
        SharedPreferences privacy = getSharedPreferences(PREFS, MODE_PRIVATE);
        boolean consent = privacy.getBoolean("music_microphone_recognition_consent", false);
        boolean systemPermission = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                == PackageManager.PERMISSION_GRANTED;
        String message = "Persetujuan Auralys: " + (consent ? "diizinkan" : "belum diizinkan")
                + "\nIzin mikrofon Android: " + (systemPermission ? "diizinkan" : "belum diberikan")
                + "\n\nPengenalan lagu merekam suara sekitar maksimal 12 detik hanya setelah kamu menekan tombol Kenali lagu. Cuplikan dikirim melalui HTTPS ke server Auralys dan layanan pengenal lagu. Audio tidak disimpan sebagai file dan perekaman berhenti saat selesai, dibatalkan, atau aplikasi masuk ke latar belakang."
                + "\n\nIzin sistem Android juga dapat dicabut melalui Pengaturan Android, pilih Aplikasi, Auralys, lalu Izin.";
        new AlertDialog.Builder(this)
                .setTitle("Pengenalan lagu dari mikrofon")
                .setMessage(message)
                .setPositiveButton(consent ? "Cabut persetujuan" : "Izinkan pengenalan",
                        (dialog, which) -> {
                            privacy.edit().putBoolean("music_microphone_recognition_consent", !consent).apply();
                            if (consent) {
                                cancelMicrophoneCapture();
                                toast("Persetujuan pengenalan mikrofon dicabut.");
                            } else {
                                toast("Persetujuan disimpan. Izin Android akan diminta saat fitur digunakan.");
                            }
                        })
                .setNegativeButton("Tutup", null)
                .show();
    }

    private void requestVeloraTitleVoice() {
        if (!BuildConfig.VELORA_STANDALONE || !"search".equals(page) || activityDestroyed
                || isFinishing() || veloraTitleVoicePermissionPending || veloraTitleVoiceDialog != null) return;
        if (veloraTitleVoiceEngine == null || !veloraTitleVoiceEngine.available()) {
            showVeloraTitleVoiceHint("Dikte di perangkat belum tersedia. Ketik judul lagu.");
            return;
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            if (veloraTitleVoicePermission == null) {
                showVeloraTitleVoiceHint("Mikrofon belum siap. Ketik judul lagu.");
                return;
            }
            veloraTitleVoicePermissionPending = true;
            veloraTitleVoicePermission.launch(Manifest.permission.RECORD_AUDIO);
            return;
        }
        beginVeloraTitleVoice();
    }

    private void beginVeloraTitleVoice() {
        if (!"search".equals(page) || activityDestroyed || isFinishing()) return;
        cancelVeloraTitleVoice();
        veloraTitleVoiceHint = "";
        final int generation = veloraTitleVoiceGeneration;
        AlertDialog listening = new AlertDialog.Builder(this).setTitle("Sebut judul lagu")
                .setMessage("Mendengarkan di perangkat…")
                .setNegativeButton("Batal", (ignored, which) -> cancelVeloraTitleVoice()).create();
        listening.setOnCancelListener(ignored -> cancelVeloraTitleVoice());
        veloraTitleVoiceDialog = listening;
        listening.show();
        veloraTitleVoiceDeadline = () -> completeVeloraTitleVoice(generation, "");
        main.postDelayed(veloraTitleVoiceDeadline, 12_000L);
        try {
            VeloraVoiceTitle.Session started = veloraTitleVoiceEngine.start(new VeloraVoiceTitle.Result() {
                @Override public void finalTitle(String phrase) { main.post(() -> completeVeloraTitleVoice(generation, phrase)); }
                @Override public void unavailable() { finalTitle(""); }
            });
            if (generation == veloraTitleVoiceGeneration) veloraTitleVoiceSession = started;
            else if (started != null) started.close();
        } catch (RuntimeException unavailable) {
            completeVeloraTitleVoice(generation, "");
        }
    }

    private void completeVeloraTitleVoice(int generation, String phrase) {
        if (generation != veloraTitleVoiceGeneration || activityDestroyed || isFinishing()
                || !"search".equals(page)) return;
        cancelVeloraTitleVoice();
        String title = VeloraVoiceTitle.titleFromTranscript(phrase);
        if (title.isEmpty()) {
            showVeloraTitleVoiceHint("Judul belum terdengar jelas. Coba lagi atau ketik judul lagu.");
            return;
        }
        searchQuery = title;
        veloraTitleVoiceHint = "";
        searchAllSources(title);
    }

    private void showVeloraTitleVoiceHint(String hint) {
        // Do not turn an unsubmitted draft into a search if voice is unavailable.
        String typedDraft = activeVeloraSearchInput == null ? "" : activeVeloraSearchInput.getText().toString();
        veloraTitleVoiceHint = hint;
        showPage("search");
        if (activeVeloraSearchInput != null) {
            activeVeloraSearchInput.setText(typedDraft);
            activeVeloraSearchInput.requestFocus();
            activeVeloraSearchInput.setSelection(activeVeloraSearchInput.length());
        }
    }

    private void cancelVeloraTitleVoice() {
        if (!BuildConfig.VELORA_STANDALONE) return;
        veloraTitleVoiceGeneration++;
        veloraTitleVoicePermissionPending = false;
        if (veloraTitleVoiceDeadline != null) main.removeCallbacks(veloraTitleVoiceDeadline);
        veloraTitleVoiceDeadline = null;
        VeloraVoiceTitle.Session session = veloraTitleVoiceSession;
        veloraTitleVoiceSession = null;
        if (session != null) {
            try { session.close(); }
            catch (RuntimeException ignored) { /* recognition has already ended */ }
        }
        AlertDialog dialog = veloraTitleVoiceDialog;
        veloraTitleVoiceDialog = null;
        if (dialog != null && dialog.isShowing()) dialog.dismiss();
    }

    private void requestAmbientSongRecognition() {
        if (BuildConfig.VELORA_STANDALONE) return;
        if (microphoneRecognitionPending || microphoneCaptureRunning) {
            toast("Pengenalan lagu sedang berjalan.");
            return;
        }
        SharedPreferences privacy = getSharedPreferences(PREFS, MODE_PRIVATE);
        if (!privacy.getBoolean("music_microphone_recognition_consent", false)) {
            new AlertDialog.Builder(this)
                    .setTitle("Kenali lagu dari suara sekitar")
                    .setMessage("Auralys akan menggunakan mikrofon untuk merekam suara sekitar maksimal 12 detik setelah kamu menekan Setuju. Cuplikan dikirim melalui HTTPS ke server Auralys dan AudD atau layanan pengenal cadangan untuk mencari judul dan artis. Audio tidak disimpan sebagai file, tidak direkam di latar belakang, dan sesi perekaman dapat dibatalkan. Setelah cuplikan dikirim, pemrosesan oleh penyedia mungkin tetap selesai.")
                    .setPositiveButton("Setuju & lanjut", (dialogInterface, which) -> {
                        privacy.edit().putBoolean("music_microphone_recognition_consent", true).apply();
                        requestMicrophonePermission();
                    })
                    .setNegativeButton("Batal", null)
                    .show();
            return;
        }
        requestMicrophonePermission();
    }

    private void requestMicrophonePermission() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                == PackageManager.PERMISSION_GRANTED) {
            beginMicrophoneCapture();
            return;
        }
        if (microphonePermission == null) {
            toast("Permintaan izin mikrofon belum siap. Buka ulang aplikasi dan coba lagi.");
            return;
        }
        microphoneRecognitionPending = true;
        microphonePermission.launch(Manifest.permission.RECORD_AUDIO);
    }

    private void beginMicrophoneCapture() {
        if (activityDestroyed || isFinishing() || isDestroyed() || microphoneCaptureRunning) return;
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            microphoneRecognitionPending = false;
            toast("Izin mikrofon Android belum diberikan.");
            return;
        }
        microphoneRecognitionPending = true;
        microphoneCaptureRunning = true;
        microphoneCaptureCancelled.set(false);
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Mengenali lagu")
                .setMessage("Mendengarkan suara sekitar… 0/12 detik.")
                .setNegativeButton("Batal", (dialogInterface, which) -> cancelMicrophoneCapture())
                .create();
        microphoneRecognitionDialog = dialog;
        dialog.setOnCancelListener(ignored -> cancelMicrophoneCapture());
        dialog.show();

        try {
            microphoneIo.execute(() -> {
                try {
                    byte[] sampleWav = MusicMicrophoneCapture.capture(microphoneCaptureCancelled,
                            seconds -> main.post(() -> {
                                AlertDialog active = microphoneRecognitionDialog;
                                if (active != null && active.isShowing() && !microphoneCaptureCancelled.get()) {
                                    active.setMessage("Mendengarkan suara sekitar… " + seconds + "/12 detik.");
                                }
                            }));
                    if (microphoneCaptureCancelled.get()) {
                        throw new IllegalStateException("Perekaman dibatalkan.");
                    }
                    main.post(() -> {
                        AlertDialog active = microphoneRecognitionDialog;
                        if (active != null && active.isShowing()) {
                            active.setMessage("Mengidentifikasi lagu… mengirim cuplikan audio secara aman.");
                        }
                    });
                    MusicRecognitionSource.RecognitionResult result = MusicRecognitionSource.recognize(sampleWav);
                    main.post(() -> {
                        boolean cancelled = microphoneCaptureCancelled.get();
                        finishMicrophoneRecognition();
                        if (cancelled || activityDestroyed || isFinishing() || isDestroyed()) return;
                        if (result != null && result.matched) {
                            showRecognizedSongDialog(result);
                        } else {
                            new AlertDialog.Builder(this)
                                    .setTitle("Lagu belum dikenali")
                                    .setMessage(result == null || result.message.isEmpty()
                                            ? "Pengenal lagu belum menemukan kecocokan. Coba dekatkan perangkat ke sumber suara dan ulangi."
                                            : result.message)
                                    .setPositiveButton("Coba lagi", (dialogInterface, which) ->
                                            requestAmbientSongRecognition())
                                    .setNegativeButton("Tutup", null)
                                    .show();
                        }
                    });
                } catch (Exception error) {
                    main.post(() -> {
                        boolean cancelled = microphoneCaptureCancelled.get();
                        finishMicrophoneRecognition();
                        if (cancelled || activityDestroyed || isFinishing() || isDestroyed()) return;
                        String message = error.getMessage() == null
                                ? "Pengenalan lagu gagal. Periksa koneksi dan konfigurasi layanan."
                                : error.getMessage();
                        new AlertDialog.Builder(this)
                                .setTitle("Pengenalan lagu gagal")
                                .setMessage(message)
                                .setPositiveButton("Coba lagi", (dialogInterface, which) ->
                                        requestAmbientSongRecognition())
                                .setNegativeButton("Tutup", null)
                                .show();
                    });
                }
            });
        } catch (RejectedExecutionException rejected) {
            finishMicrophoneRecognition();
            toast("Layanan pengenalan lagu sedang tidak tersedia.");
        }
    }

    private void cancelMicrophoneCapture() {
        if (!microphoneCaptureRunning) return;
        microphoneCaptureCancelled.set(true);
        AlertDialog dialog = microphoneRecognitionDialog;
        if (dialog != null && dialog.isShowing()) {
            dialog.setMessage("Membatalkan sesi pengenalan lagu…");
        }
    }

    private void finishMicrophoneRecognition() {
        microphoneCaptureRunning = false;
        microphoneRecognitionPending = false;
        microphoneCaptureCancelled.set(false);
        AlertDialog dialog = microphoneRecognitionDialog;
        microphoneRecognitionDialog = null;
        if (dialog != null && dialog.isShowing()) dialog.dismiss();
    }

    private void showRecognizedSongDialog(MusicRecognitionSource.RecognitionResult result) {
        String query = (result.title + " " + result.artist).trim();
        new AlertDialog.Builder(this)
                .setTitle("Lagu dikenali")
                .setMessage(result.title + "\n" + result.artist
                        + "\n\nCari versi audio yang tersedia untuk diputar di dalam Auralys. Tidak ada aplikasi atau website lain yang akan dibuka.")
                .setPositiveButton("Cari di Auralys", (dialog, which) -> {
                    if (query.isEmpty()) return;
                    searchQuery = query;
                    showPage("search");
                    searchAllSources(query);
                })
                .setNegativeButton("Tutup", null)
                .show();
    }

    private void showThemeDialog() {
        String[] names = {"Tembaga", "Rose", "Violet", "Teal", "Amber"};
        int[] colors = {
                Color.rgb(207, 107, 68), Color.rgb(203, 104, 126),
                Color.rgb(143, 112, 190), Color.rgb(91, 157, 145),
                Color.rgb(196, 148, 76)
        };
        int selected = 0;
        for (int i = 0; i < colors.length; i++) if (colors[i] == accentColor) selected = i;
        new AlertDialog.Builder(this).setTitle("Tema & Warna")
                .setSingleChoiceItems(names, selected, (dialog, which) -> {
                    accentColor = colors[which];
                    persistAppearance();
                    dialog.dismiss();
                    showPage(page);
                }).setNegativeButton("Tutup", null).show();
    }

    private void showFontDialog() {
        String[] names = {"Velora Serif", "System", "Monospace", "Cursive"};
        String[] fonts = {"serif", "sans-serif", "monospace", "cursive"};
        int selected = 0;
        for (int i = 0; i < fonts.length; i++) if (fonts[i].equals(uiFont)) selected = i;
        new AlertDialog.Builder(this).setTitle("Font aplikasi")
                .setSingleChoiceItems(names, selected, (dialog, which) -> {
                    uiFont = fonts[which];
                    persistAppearance();
                    dialog.dismiss();
                    showPage(page);
                }).setNegativeButton("Tutup", null).show();
    }

    private void showLyricsSettingsDialog() {
        if (BuildConfig.VELORA_STANDALONE) {
            openVeloraSettingsGroup("Pengaturan lirik");
            return;
        }
        if (BuildConfig.VELORA_LIRAVA_PREVIEW) {
            String[] names={"Auto-scroll mengikuti lagu","Ketuk baris lirik untuk seek",
                "Siapkan lirik saat lagu mulai","LyricsPlus (4 mirror)","BetterLyrics","LRCLIB",
                "Sorot kata jika timestamp tersedia","KuGou","Paxsenix","Zemer","YouTube Music Lyrics","YouTube Subtitle"};
            boolean[] states={lyricsAutoScroll,lyricsTapToSeek,lyricsAutoOpen,lyricsLyricsPlusEnabled,
                lyricsBetterLyricsEnabled,lyricsLrclibEnabled,lyricsWordHighlightEnabled,lyricsKuGouEnabled,
                lyricsPaxsenixEnabled,lyricsZemerEnabled,lyricsYouTubeMusicEnabled,lyricsYouTubeSubtitleEnabled};
            new AlertDialog.Builder(this).setTitle("Lirik · Velora")
                .setMultiChoiceItems(names,states,(dialog,which,enabled)->{
                    switch(which){
                        case 0:lyricsAutoScroll=enabled;break;
                        case 1:lyricsTapToSeek=enabled;break;
                        case 2:lyricsAutoOpen=enabled;break;
                        case 3:lyricsLyricsPlusEnabled=enabled;break;
                        case 4:lyricsBetterLyricsEnabled=enabled;break;
                        case 5:lyricsLrclibEnabled=enabled;break;
                        case 6:lyricsWordHighlightEnabled=enabled;break;
                        case 7:lyricsKuGouEnabled=enabled;break;
                        case 8:lyricsPaxsenixEnabled=enabled;break;
                        case 9:lyricsZemerEnabled=enabled;break;
                        case 10:lyricsYouTubeMusicEnabled=enabled;break;
                        case 11:lyricsYouTubeSubtitleEnabled=enabled;break;
                    }
                    persistAppearance();
                }).setNegativeButton("Ukuran teks",(dialog,which)->showLyricsSizeDialog())
                .setPositiveButton("Selesai",(dialog,which)->{
                    cancelVeloraLyricsLookup();veloraLastPrefetch="";
                    if(lyricsAutoOpen)maybeStartAutomaticAiLyrics(currentTrack);
                }).show();
            return;
        }
        String[] options = {
                "Auto-scroll mengikuti lagu",
                "Ketuk baris lirik untuk seek",
                BuildConfig.VELORA_STANDALONE ? "Siapkan lirik saat lagu mulai" : "Buka lirik otomatis saat lagu diputar",
                "Better Lyrics",
                "LRCLIB",
                "KuGou",
                "LyricsPlus",
                "Paxsenix",
                "Zemer",
                "YouTube Music Lyrics",
                "YouTube Subtitle",
                "Sorot kata per kata jika timestamp tersedia"
        };
        boolean[] checked = {
                lyricsAutoScroll, lyricsTapToSeek, lyricsAutoOpen,
                lyricsBetterLyricsEnabled, lyricsLrclibEnabled, lyricsKuGouEnabled,
                lyricsLyricsPlusEnabled, lyricsPaxsenixEnabled, lyricsZemerEnabled,
                lyricsYouTubeMusicEnabled, lyricsYouTubeSubtitleEnabled, lyricsWordHighlightEnabled
        };
        new AlertDialog.Builder(this).setTitle("Tampilan & Sumber Lirik")
                .setMultiChoiceItems(options, checked, (dialog, which, enabled) -> {
                    if (which == 0) lyricsAutoScroll = enabled;
                    else if (which == 1) lyricsTapToSeek = enabled;
                    else if (which == 2) lyricsAutoOpen = enabled;
                    else if (which == 3) lyricsBetterLyricsEnabled = enabled;
                    else if (which == 4) lyricsLrclibEnabled = enabled;
                    else if (which == 5) lyricsKuGouEnabled = enabled;
                    else if (which == 6) lyricsLyricsPlusEnabled = enabled;
                    else if (which == 7) lyricsPaxsenixEnabled = enabled;
                    else if (which == 8) lyricsZemerEnabled = enabled;
                    else if (which == 9) lyricsYouTubeMusicEnabled = enabled;
                    else if (which == 10) lyricsYouTubeSubtitleEnabled = enabled;
                    else if (which == 11) lyricsWordHighlightEnabled = enabled;
                    persistAppearance();
                })
                .setNegativeButton("Ukuran teks", (dialog, which) -> showLyricsSizeDialog())
                .setNeutralButton("Urutan sumber", (dialog, which) -> showLyricsProviderOrderDialog())
                .setPositiveButton("Selesai", (dialog, which) -> {
                    if (lyricsAutoOpen) maybeStartAutomaticAiLyrics(currentTrack);
                })
                .show();
    }

    private void showLyricsProviderOrderDialog() {
        String[] labels = {
                "Zemer > Better Lyrics > LRCLIB > LyricsPlus > KuGou > Paxsenix > YouTube Music > Subtitle",
                "Better Lyrics > LRCLIB > LyricsPlus > KuGou > Paxsenix > YouTube Music > Subtitle > Zemer",
                "LRCLIB > Better Lyrics > LyricsPlus > KuGou > Paxsenix > YouTube Music > Subtitle > Zemer",
                "LyricsPlus > Better Lyrics > LRCLIB > KuGou > Paxsenix > YouTube Music > Subtitle > Zemer",
                "YouTube Music > Better Lyrics > LRCLIB > LyricsPlus > KuGou > Paxsenix > Subtitle > Zemer"
        };
        String[] orders = {
                "Zemer,BetterLyrics,LRCLIB,LyricsPlus,KuGou,Paxsenix,YouTubeMusic,YouTubeSubtitle",
                "BetterLyrics,LRCLIB,LyricsPlus,KuGou,Paxsenix,YouTubeMusic,YouTubeSubtitle,Zemer",
                "LRCLIB,BetterLyrics,LyricsPlus,KuGou,Paxsenix,YouTubeMusic,YouTubeSubtitle,Zemer",
                "LyricsPlus,BetterLyrics,LRCLIB,KuGou,Paxsenix,YouTubeMusic,YouTubeSubtitle,Zemer",
                "YouTubeMusic,BetterLyrics,LRCLIB,LyricsPlus,KuGou,Paxsenix,YouTubeSubtitle,Zemer"
        };
        int selected = 0;
        for (int i = 0; i < orders.length; i++) {
            if (orders[i].equalsIgnoreCase(lyricsProviderOrder)) selected = i;
        }
        new AlertDialog.Builder(this).setTitle("Prioritas provider lirik")
                .setSingleChoiceItems(labels, selected, (dialog, which) -> {
                    lyricsProviderOrder = orders[which];
                    persistAppearance();
                    dialog.dismiss();
                })
                .setNegativeButton("Tutup", null)
                .show();
    }

    private List<String> getEnabledLyricsProviders() {
        List<String> enabled = new ArrayList<>();
        String[] ordered = String.valueOf(lyricsProviderOrder).split(",");
        for (String provider : ordered) {
            String value = provider.trim();
            if ("BetterLyrics".equalsIgnoreCase(value) && lyricsBetterLyricsEnabled
                    && !enabled.contains("BetterLyrics")) enabled.add("BetterLyrics");
            else if ("LRCLIB".equalsIgnoreCase(value) && lyricsLrclibEnabled
                    && !enabled.contains("LRCLIB")) enabled.add("LRCLIB");
            else if ("KuGou".equalsIgnoreCase(value) && lyricsKuGouEnabled
                    && !enabled.contains("KuGou")) enabled.add("KuGou");
            else if ("LyricsPlus".equalsIgnoreCase(value) && lyricsLyricsPlusEnabled
                    && !enabled.contains("LyricsPlus")) enabled.add("LyricsPlus");
            else if ("Paxsenix".equalsIgnoreCase(value) && lyricsPaxsenixEnabled
                    && !enabled.contains("Paxsenix")) enabled.add("Paxsenix");
            else if ("Zemer".equalsIgnoreCase(value) && lyricsZemerEnabled
                    && !enabled.contains("Zemer")) enabled.add("Zemer");
            else if ("YouTubeMusic".equalsIgnoreCase(value) && lyricsYouTubeMusicEnabled
                    && !enabled.contains("YouTubeMusic")) enabled.add("YouTubeMusic");
            else if ("YouTubeSubtitle".equalsIgnoreCase(value) && lyricsYouTubeSubtitleEnabled
                    && !enabled.contains("YouTubeSubtitle")) enabled.add("YouTubeSubtitle");
        }
        if (lyricsBetterLyricsEnabled && !enabled.contains("BetterLyrics")) enabled.add("BetterLyrics");
        if (lyricsLrclibEnabled && !enabled.contains("LRCLIB")) enabled.add("LRCLIB");
        if (lyricsLyricsPlusEnabled && !enabled.contains("LyricsPlus")) enabled.add("LyricsPlus");
        if (lyricsKuGouEnabled && !enabled.contains("KuGou")) enabled.add("KuGou");
        if (lyricsPaxsenixEnabled && !enabled.contains("Paxsenix")) enabled.add("Paxsenix");
        if (lyricsZemerEnabled && !enabled.contains("Zemer")) enabled.add("Zemer");
        if (lyricsYouTubeMusicEnabled && !enabled.contains("YouTubeMusic")) enabled.add("YouTubeMusic");
        if (lyricsYouTubeSubtitleEnabled && !enabled.contains("YouTubeSubtitle")) enabled.add("YouTubeSubtitle");
        return enabled;
    }

    private void showLyricsSizeDialog() {
        String[] sizes = {"22 sp", "26 sp", "30 sp"};
        int[] values = {22, 26, 30};
        int selected = lyricsTextSize <= 22 ? 0 : lyricsTextSize >= 30 ? 2 : 1;
        new AlertDialog.Builder(this).setTitle("Ukuran Lirik")
                .setSingleChoiceItems(sizes, selected, (dialog, which) -> {
                    lyricsTextSize = values[which];
                    persistAppearance();
                    dialog.dismiss();
                }).setNegativeButton("Tutup", null).show();
    }


    private void showDisplaySettingsDialog() {
        String cell = gridCellSize == 0 ? "Kecil" : gridCellSize == 2 ? "Besar" : "Sedang";
        String scale = Math.round(displayScale * 100f) + "%";
        new AlertDialog.Builder(this).setTitle("Tampilan")
                .setItems(new String[]{"Ukuran sel grid · " + cell, "Skala tampilan · " + scale},
                        (dialog, which) -> {
                            if (which == 0) showGridCellSizeDialog();
                            else showDisplayScaleDialog();
                        }).show();
    }

    private void showGridCellSizeDialog() {
        String[] options = {"Kecil", "Sedang", "Besar"};
        new AlertDialog.Builder(this).setTitle("Ukuran sel grid")
                .setSingleChoiceItems(options, gridCellSize, (dialog, which) -> {
                    gridCellSize = which;
                    persistAppearance();
                    dialog.dismiss();
                    showPage(page);
                }).setNegativeButton("Tutup", null).show();
    }

    private void showDisplayScaleDialog() {
        String[] options = {"90%", "100%", "110%"};
        int selected = displayScale < 0.95f ? 0 : displayScale > 1.05f ? 2 : 1;
        float[] values = {0.9f, 1.0f, 1.1f};
        new AlertDialog.Builder(this).setTitle("Skala tampilan")
                .setSingleChoiceItems(options, selected, (dialog, which) -> {
                    displayScale = values[which];
                    persistAppearance();
                    dialog.dismiss();
                    showPage(page);
                }).setNegativeButton("Tutup", null).show();
    }

    private void showVeloraHomeSettingsDialog() {
        if(BuildConfig.VELORA_STANDALONE){if(!"settings".equals(page))veloraSettingsOrigin=page;openVeloraSettingsGroup("Atur Beranda");return;}
        String[] shelves = {"Baru diputar", "Lagu disukai", "Speed dial", "Untukmu",
                "Playlist kamu", "Tangga lagu", "DJ & Remix"};
        // Work on a copy so Cancel or tapping outside never saves a half-edited layout.
        boolean[] draft = {veloraShowRecentShelf, showLikedShelf, showSpeedDialShelf,
                showRecommendationsShelf, showPlaylistsShelf, showChartsShelf, showDjShelf};
        new AlertDialog.Builder(this)
                .setTitle("Atur Beranda")
                .setMultiChoiceItems(shelves, draft, (dialog, index, enabled) -> draft[index] = enabled)
                .setPositiveButton("Simpan", (dialog, which) -> {
                    veloraShowRecentShelf = draft[0];
                    showLikedShelf = draft[1];
                    showSpeedDialShelf = draft[2];
                    showRecommendationsShelf = draft[3];
                    showPlaylistsShelf = draft[4];
                    showChartsShelf = draft[5];
                    showDjShelf = draft[6];
                    persistAppearance();
                    showPage(page);
                })
                .setNegativeButton("Batal", null)
                .show();
    }

    private void showAutoPlaylistSettingsDialog() {
        String[] options = {
                "Liked Music",
                "Speed dial",
                "Untukmu",
                "Playlist kamu",
                "Charts Indonesia",
                "DJ & Remix"
        };
        boolean[] checked = {
                showLikedShelf, showSpeedDialShelf, showRecommendationsShelf,
                showPlaylistsShelf, showChartsShelf, showDjShelf
        };
        new AlertDialog.Builder(this).setTitle("Playlist otomatis")
                .setMessage("Pilih rak musik yang ingin ditampilkan di Beranda.")
                .setMultiChoiceItems(options, checked, (dialog, which, enabled) -> {
                    if (which == 0) showLikedShelf = enabled;
                    else if (which == 1) showSpeedDialShelf = enabled;
                    else if (which == 2) showRecommendationsShelf = enabled;
                    else if (which == 3) showPlaylistsShelf = enabled;
                    else if (which == 4) showChartsShelf = enabled;
                    else showDjShelf = enabled;
                    persistAppearance();
                })
                .setPositiveButton("Selesai", (dialog, which) -> showPage(page))
                .setNegativeButton("Batal", null)
                .show();
    }

    private void showVeloraMotionSettingsDialog() {
        new AlertDialog.Builder(this).setTitle("Gerakan antarmuka")
                .setMessage("Efek layar penuh: transisi kedalaman, cahaya bergerak dan partikel dekoratif pemutar. Efek mengikuti pengaturan Android dan berhenti saat Hemat Baterai.")
                .setPositiveButton(veloraInterfaceMotion ? "Matikan gerakan" : "Aktifkan gerakan", (dialog, which) -> {
                    veloraInterfaceMotion = !veloraInterfaceMotion;
                    persistAppearance();
                    stopVeloraPageMotion();
                    showPage("settings");
                })
                .setNegativeButton("Batal", null)
                .show();
    }

    private void showMiniPlayerSettingsDialog() {
        boolean[] checked = {miniWaveformEnabled};
        new AlertDialog.Builder(this).setTitle("Pemutar mini")
                .setMessage("Animasi pemutar mini dalam Velora.")
                .setMultiChoiceItems(new String[]{"Tampilkan animasi equalizer"}, checked,
                        (dialog, which, enabled) -> {
                            miniWaveformEnabled = enabled;
                            if (miniWaveformView != null) {
                                miniWaveformView.setVisibility(enabled ? View.VISIBLE : View.GONE);
                            }
                            persistAppearance();
                            if (BuildConfig.VELORA_STANDALONE) updatePlaybackAnimations();
                        })
                .setPositiveButton("Selesai", null).show();
    }

    private void showListenTogetherInfo() {
        new AlertDialog.Builder(this).setTitle("Dengar bersama")
                .setMessage("Tampilan sesi bersama mengikuti referensi Auralys. Sinkronisasi playback antarperangkat belum terhubung ke server pada build ini.")
                .setPositiveButton("Tutup", null).show();
    }

    private void showVeloraUpdateSettings() {
        openVeloraSettingsGroup("Pembaruan");
    }

    private void showVeloraMigration(MusicUpdateManager.UpdateInfo update) {
        new AlertDialog.Builder(this).setTitle("Migrasi rilis sekali")
                .setMessage("Tanda tangan paket benar-benar berbeda. Android akan menolak upgrade. Simpan cadangan dan salin file audio sebelum mengganti APK.")
                .setPositiveButton("Buat cadangan", (dialog, which) -> createBackupFile())
                .setNegativeButton("Nanti", null).show();
    }

    private void addVeloraNetworkDashboard(LinearLayout view) {
        String connection = VeloraNetworkTest.connectionLabel(this);
        LinearLayout card = veloraSurface(view,Color.rgb(35,49,75),BG,28);
        LinearLayout link = row(); link.setGravity(Gravity.CENTER_VERTICAL);
        VeloraNetworkIcon wifi = new VeloraNetworkIcon(this,"Wi-Fi".equals(connection),true);
        VeloraNetworkIcon mobile = new VeloraNetworkIcon(this,"Data seluler".equals(connection),false);
        link.addView(wifi,new LinearLayout.LayoutParams(dp(44),dp(44)));
        link.addView(mobile,new LinearLayout.LayoutParams(dp(44),dp(44)));
        link.addView(text(connection,15,TEXT,true),new LinearLayout.LayoutParams(0,-2,1));
        card.addView(link);
        double mbps = veloraLastNetwork == null ? 0d : veloraLastNetwork.download;
        VeloraSpeedGauge gauge = new VeloraSpeedGauge(this,mbps,veloraLastNetwork != null && !veloraNetworkTesting);
        card.addView(gauge,new LinearLayout.LayoutParams(-1,dp(210)));
        if (veloraNetworkTesting) {
            android.widget.ProgressBar progress = new android.widget.ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
            progress.setMax(3); progress.setProgress(veloraNetworkStage);
            progress.setProgressTintList(android.content.res.ColorStateList.valueOf(accentColor));
            card.addView(progress,new LinearLayout.LayoutParams(-1,dp(7)));
        }
        TextView status = text(veloraNetworkNotice.isEmpty() ? "Siap menguji koneksi" : veloraNetworkNotice,12,MUTED,false);
        status.setGravity(Gravity.CENTER); card.addView(status);
        if (veloraLastNetwork != null && !veloraNetworkTesting) {
            LinearLayout metrics = row();
            String[] names = {"Ping","Unduh","Unggah"};
            String[] values = {String.format(Locale.ROOT,"%.0f ms",veloraLastNetwork.latency),
                    String.format(Locale.ROOT,"%.2f",veloraLastNetwork.download),
                    String.format(Locale.ROOT,"%.2f",veloraLastNetwork.upload)};
            for(int k=0;k<names.length;k++){
                LinearLayout cell=column(); cell.setPadding(dp(8),dp(12),dp(8),dp(12));
                cell.setBackground(outlined(PANEL_ALT,LINE,15));
                TextView label=text(names[k],11,MUTED,false);label.setGravity(Gravity.CENTER);cell.addView(label);
                TextView value=text(values[k],16,TEXT,true);value.setGravity(Gravity.CENTER);cell.addView(value);
                if(k!=0){TextView unit=text("Mbps",9,MUTED,false);unit.setGravity(Gravity.CENTER);cell.addView(unit);}
                LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1); lp.setMargins(dp(3),dp(12),dp(3),0);
                metrics.addView(cell,lp);
            }
            view.addView(metrics);
            LinearLayout quality=veloraSurface(view,Color.rgb(35,55,60),BG,20);
            double d=veloraLastNetwork.download;
            quality.addView(serifText(d>=5?"Sangat baik":d>=1.5?"Baik":d>=.4?"Cukup":"Rendah",23,TEXT,true));
            quality.addView(text("Audio standar: "+(d>=.4?"diperkirakan lancar":"berpotensi buffering")+"\nAudio bitrate tinggi: "+(d>=1.5?"diperkirakan lancar":"terbatas")+"\nLossless: "+(d>=5?"diperkirakan lancar":"terbatas"),12,MUTED,false));
        }
        TextView start=pill(veloraNetworkTesting?"Sedang menguji…":"Mulai uji jaringan",accentColor,Color.WHITE);
        start.setEnabled(!veloraNetworkTesting); LinearLayout.LayoutParams sp=new LinearLayout.LayoutParams(-1,dp(52)); sp.topMargin=dp(15);
        view.addView(start,sp);start.setOnClickListener(v->runVeloraNetworkTest());installPressFeedback(start);
        view.addView(text("Pengukuran koneksi aktif · sekitar 2,5 MB per tes",11,MUTED,false));
    }

    private final class VeloraNetworkIcon extends View {
        final boolean enabled,isWifi;
        final android.graphics.Paint pen=new android.graphics.Paint(3);
        VeloraNetworkIcon(android.content.Context context,boolean enabled,boolean wifi){super(context);this.enabled=enabled;this.isWifi=wifi;}
        @Override protected void onDraw(android.graphics.Canvas canvas) {
            super.onDraw(canvas); float u=Math.min(getWidth(),getHeight())/36f;canvas.save();canvas.translate(getWidth()/2f,getHeight()/2f);canvas.scale(u,u);
            pen.setColor(enabled?accentColor:MUTED);pen.setStrokeWidth(2.6f);pen.setStyle(android.graphics.Paint.Style.STROKE);pen.setStrokeCap(android.graphics.Paint.Cap.ROUND);
            if(isWifi){for(int r=7;r<=17;r+=5)canvas.drawArc(-r,-r+5,r,r+5,218,104,false,pen);
                pen.setStyle(android.graphics.Paint.Style.FILL);canvas.drawCircle(0,7,1.8f,pen);}
            else{pen.setStyle(android.graphics.Paint.Style.FILL);for(int k=0;k<4;k++){float x=-13+k*7;canvas.drawRoundRect(x,12-(k+1)*6,x+4,12,1.5f,1.5f,pen);}}
            canvas.restore();
        }
    }
    private final class VeloraSpeedGauge extends View {
        final double measured; final boolean ready; final android.graphics.Paint paint=new android.graphics.Paint(3);
        float displayed; android.animation.ValueAnimator animator;
        VeloraSpeedGauge(android.content.Context context,double speed,boolean hasValue) {
            super(context); measured=speed;ready=hasValue;
            displayed=hasValue?(float)Math.min(1,Math.log1p(speed)/Math.log1p(100)):0;
            setContentDescription(hasValue?String.format(Locale.ROOT,"Kecepatan unduh %.2f Mbps",speed):"Pengukur kecepatan");
        }
        @Override protected void onAttachedToWindow(){super.onAttachedToWindow();
            if(ready&&veloraMotionEnabled()){
                float goal=displayed; animator=android.animation.ValueAnimator.ofFloat(0,goal);animator.setDuration(850);
                animator.addUpdateListener(a->{displayed=(float)a.getAnimatedValue();invalidate();});animator.start();
            }
        }
        @Override protected void onDetachedFromWindow(){if(animator!=null)animator.cancel();super.onDetachedFromWindow();}
        @Override protected void onDraw(android.graphics.Canvas c){
            super.onDraw(c);float x=getWidth()/2f,y=getHeight()*.54f,r=Math.min(getWidth()*.34f,getHeight()*.39f);
            android.graphics.RectF arc=new android.graphics.RectF(x-r,y-r,x+r,y+r);
            paint.setStyle(android.graphics.Paint.Style.STROKE);paint.setStrokeCap(android.graphics.Paint.Cap.ROUND);paint.setStrokeWidth(dp(12));paint.setColor(PANEL_ALT);
            c.drawArc(arc,145,250,false,paint);paint.setShader(new android.graphics.SweepGradient(x,y,new int[]{accentColor,Color.rgb(118,87,230),Color.rgb(58,218,193),accentColor},null));
            c.drawArc(arc,145,250*displayed,false,paint);paint.setShader(null);paint.setStrokeWidth(dp(2));paint.setColor(MUTED);
            for(int i=0;i<=20;i++){double a=Math.toRadians(145+i*12.5);c.drawLine(x+(float)Math.cos(a)*(r+dp(10)),y+(float)Math.sin(a)*(r+dp(10)),x+(float)Math.cos(a)*(r+dp(16)),y+(float)Math.sin(a)*(r+dp(16)),paint);}
            paint.setStyle(android.graphics.Paint.Style.FILL);paint.setTextAlign(android.graphics.Paint.Align.CENTER);
            paint.setTextSize(dp(28));paint.setColor(TEXT);c.drawText(ready?String.format(Locale.ROOT,"%.2f",measured):"—",x,y+dp(5),paint);
            paint.setTextSize(dp(12));paint.setColor(MUTED);c.drawText("Mbps",x,y+dp(26),paint);
        }
    }

    private void runVeloraNetworkTest() {
        if (veloraNetworkTesting || !VeloraNetworkTest.hasConnection(this)) { if(!veloraNetworkTesting)toast("Tidak ada koneksi jaringan."); return; }
        new AlertDialog.Builder(this).setTitle("Uji koneksi")
                .setMessage("Menggunakan sekitar 2,5 MB data sintetis untuk mengukur koneksi aktif.")
                .setPositiveButton("Mulai", (dialog, which) -> {
                    veloraNetworkTesting=true;veloraNetworkStage=0;veloraNetworkNotice="Mengukur latensi";veloraLastNetwork=null;
                    if("settings".equals(page)&&"Jaringan".equals(veloraSettingsGroup)) refreshCurrentPagePreservingScroll();
                    try { io.execute(() -> {
                        try {
                            VeloraNetworkTest.Result result=VeloraNetworkTest.measure(stage->main.post(()->{
                                if(activityDestroyed)return;veloraNetworkStage=stage;
                                veloraNetworkNotice=stage==1?"Mengukur unduhan":stage==2?"Mengukur unggahan":"Menyelesaikan pengukuran";
                                if("settings".equals(page)&&"Jaringan".equals(veloraSettingsGroup))refreshCurrentPagePreservingScroll();
                            }));
                            main.post(()->{if(activityDestroyed)return;veloraLastNetwork=result;veloraNetworkTesting=false;veloraNetworkNotice="Pengukuran selesai";
                                if("settings".equals(page)&&"Jaringan".equals(veloraSettingsGroup))refreshCurrentPagePreservingScroll();});
                        }catch(Exception error){main.post(()->{if(activityDestroyed)return;veloraNetworkTesting=false;veloraNetworkNotice="Tes gagal. Coba lagi.";
                            if("settings".equals(page)&&"Jaringan".equals(veloraSettingsGroup))refreshCurrentPagePreservingScroll();});}
                    }); } catch(java.util.concurrent.RejectedExecutionException error){veloraNetworkTesting=false;}
                }).setNegativeButton("Batal",null).show();
    }

    private void checkForMusicUpdate(boolean automatic) {
        // Only Lirava has a separate signed update feed. Other QA variants stay isolated.
        if (BuildConfig.VELORA_STANDALONE && (!BuildConfig.VELORA_LIRAVA_PREVIEW || automatic)) return;
        if (activityDestroyed || isFinishing() || isDestroyed() || musicUpdateIo.isShutdown()) return;
        SharedPreferences preferences = getSharedPreferences(PREFS, MODE_PRIVATE);
        long now = System.currentTimeMillis();
        long lastCheck = preferences.getLong("music_update_last_check", 0L);
        if (automatic && (BuildConfig.DEBUG || now - lastCheck < 4L * 60L * 60L * 1000L)) return;
        if(pendingMusicUpdateApk!=null && !automatic){
            File ready=pendingMusicUpdateApk;
            if(ready.isFile()){openVerifiedUpdate(ready);return;}
            pendingMusicUpdateApk=null;
        }
        if (musicUpdateCheckPending || musicUpdateDownloadPending) {
            if (!automatic) toast("Pemeriksaan pembaruan sedang berlangsung…");
            return;
        }
        musicUpdateCheckPending = true;
        if (!automatic) {
            toast("Memeriksa pembaruan " + APP_BRAND + "…");
            refreshUpdateSettings();
        }

        try {
            musicUpdateIo.execute(() -> {
                MusicUpdateManager.UpdateInfo update = null;
                Exception failure = null;
                try {
                    update = MusicUpdateManager.checkForUpdate();
                } catch (Exception error) {
                    failure = error;
                    Log.w(TAG, "Music update check failed.", error);
                }
                MusicUpdateManager.UpdateInfo finalUpdate = update;
                Exception finalFailure = failure;
                main.post(() -> {
                    musicUpdateCheckPending = false;
                    if (activityDestroyed || isFinishing() || isDestroyed()) return;
                    refreshUpdateSettings();
                    if (finalFailure != null) {
                        if (!automatic) {
                            new AlertDialog.Builder(this).setTitle("Pembaruan aplikasi")
                                    .setMessage("Pemeriksaan pembaruan gagal: " + finalFailure.getMessage())
                                    .setPositiveButton("Coba lagi",(d,w)->checkForMusicUpdate(false))
                                    .setNegativeButton("Tutup", null).show();
                        }
                        return;
                    }
                    preferences.edit().putLong("music_update_last_check", System.currentTimeMillis()).apply();
                    if (finalUpdate == null) {
                        if (!automatic) {
                            showVeloraCurrentVersionDialog();
                        }
                        return;
                    }
                    try {
                        if (!MusicUpdateManager.isCompatibleSigner(this, finalUpdate)) {
                            if (!automatic) showVeloraMigration(finalUpdate);
                            return;
                        }
                    } catch (Exception error) {
                        if (!automatic) toast("Identitas APK tidak dapat diperiksa.");
                        return;
                    }
                    showMusicUpdatePrompt(finalUpdate);
                });
            });
        } catch (RejectedExecutionException rejected) {
            musicUpdateCheckPending = false;
            refreshUpdateSettings();
            if (!activityDestroyed && !automatic) {
                toast("Pemeriksaan pembaruan tidak dapat dimulai. Coba lagi nanti.");
            }
        }
    }

    private void showVeloraCurrentVersionDialog(){
        Dialog dialog=new Dialog(this);
        LinearLayout panel=musicUpdatePanel(BuildConfig.VERSION_NAME,"Sudah diperbarui");
        TextView body=text("Versi ini sudah terbaru.",14,MUTED,false);
        body.setPadding(0,dp(16),0,dp(18));panel.addView(body);
        TextView close=pill("Tutup",accentColor,Color.WHITE);
        panel.addView(close,new LinearLayout.LayoutParams(-1,dp(50)));
        close.setOnClickListener(v->dialog.dismiss());installPressFeedback(close);
        showMusicUpdateDialog(dialog,panel);
    }

    private LinearLayout musicUpdatePanel(String version, String status) {
        LinearLayout panel=column();panel.setPadding(dp(20),dp(20),dp(20),dp(18));
        panel.setBackground(outlined(PANEL,LINE,25));
        LinearLayout identity=row(); identity.setGravity(Gravity.CENTER_VERTICAL);
        ImageView logo=new ImageView(this);logo.setImageResource(R.drawable.ic_velora);
        identity.addView(logo,new LinearLayout.LayoutParams(dp(48),dp(48)));
        LinearLayout words=column();words.setPadding(dp(12),0,0,0);
        words.addView(text(status,20,TEXT,true));
        words.addView(text("Versi "+version,13,MUTED,false));
        identity.addView(words,new LinearLayout.LayoutParams(0,-2,1));panel.addView(identity);
        return panel;
    }

    private void showMusicUpdateDialog(Dialog dialog, LinearLayout panel) {
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);dialog.setContentView(panel);
        dialog.show();
        Window window=dialog.getWindow();
        if(window!=null){
            window.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            window.setLayout(Math.max(dp(240),Math.min(dp(460),getResources().getDisplayMetrics().widthPixels-dp(32))),-2);
            window.setGravity(Gravity.CENTER);
        }
    }

    private void showMusicUpdatePrompt(MusicUpdateManager.UpdateInfo update) {
        Dialog dialog=new Dialog(this);
        LinearLayout panel=musicUpdatePanel(update.versionName,"Pembaruan tersedia");
        String summary=VeloraLegal.cleanReleaseText(update.releaseNotes);
        if(summary.isEmpty()||summary.startsWith("Velora Lirava update"))summary="Peningkatan dan perbaikan aplikasi.";
        if(summary.length()>160)summary=summary.substring(0,157)+"…";
        TextView change=text(summary,13,MUTED,false);
        change.setLineSpacing(dp(3),1f);change.setPadding(0,dp(16),0,dp(16));panel.addView(change);
        TextView download=pill("Perbarui sekarang",accentColor,Color.WHITE);
        panel.addView(download,new LinearLayout.LayoutParams(-1,dp(52)));
        download.setOnClickListener(v->{dialog.dismiss();downloadAndInstallMusicUpdate(update);});
        installPressFeedback(download);
        TextView later=text("Nanti",13,MUTED,true);later.setGravity(Gravity.CENTER);
        panel.addView(later,new LinearLayout.LayoutParams(-1,dp(44)));later.setOnClickListener(v->dialog.dismiss());
        showMusicUpdateDialog(dialog,panel);
    }

    private void downloadAndInstallMusicUpdate(MusicUpdateManager.UpdateInfo update) {
        if (musicUpdateDownloadPending || activityDestroyed || musicUpdateIo.isShutdown()) return;
        musicUpdateDownloadPending = true;
        refreshUpdateSettings();
        Dialog updateProgress=new Dialog(this);
        updateProgress.setCancelable(false);
        LinearLayout panel=musicUpdatePanel(update.versionName,"Pembaruan aplikasi");
        TextView phase=text("Menyiapkan unduhan…",14,TEXT,true);
        phase.setPadding(0,dp(20),0,dp(12));panel.addView(phase);
        android.widget.ProgressBar actual=new android.widget.ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
        actual.setMax(1000);actual.setIndeterminate(true);
        actual.setProgressTintList(android.content.res.ColorStateList.valueOf(accentColor));
        actual.setIndeterminateTintList(android.content.res.ColorStateList.valueOf(accentColor));
        actual.setContentDescription("Progres unduhan APK");
        panel.addView(actual,new LinearLayout.LayoutParams(-1,dp(9)));
        LinearLayout data=row();data.setPadding(0,dp(12),0,0);
        TextView transferred=text("0,00 MB",12,MUTED,false), speed=text("",12,MUTED,false);
        data.addView(transferred,new LinearLayout.LayoutParams(0,-2,1));data.addView(speed);panel.addView(data);
        showMusicUpdateDialog(updateProgress,panel);
        final long started=android.os.SystemClock.elapsedRealtime();
        try { musicUpdateIo.execute(() -> {
            File apk = null;
            Exception failure = null;
            try {
                apk = MusicUpdateManager.downloadAndVerify(this, update, (loaded, total) -> main.post(() -> {
                    if (activityDestroyed || !updateProgress.isShowing()) return;
                    if (loaded < 0) {
                        actual.setIndeterminate(true);phase.setText("Memeriksa paket…");
                        speed.setText("");return;
                    }
                    int amount=VeloraUpdateProgress.perMille(loaded,total);
                    actual.setIndeterminate(amount<0);
                    if(amount>=0)actual.setProgress(amount,true);
                    phase.setText(amount>=0 ? "Mengunduh · "+(amount/10)+"%" : "Mengunduh…");
                    transferred.setText(VeloraUpdateProgress.bytesLabel(loaded,total));
                    speed.setText(VeloraUpdateProgress.speedLabel(loaded,
                            android.os.SystemClock.elapsedRealtime()-started));
                }));
            } catch (Exception error) {
                failure = error;
                Log.w(TAG, "Music update download or verification failed.", error);
            }
            File finalApk = apk;
            Exception finalFailure = failure;
            main.post(() -> {
                musicUpdateDownloadPending = false;
                if (activityDestroyed || isFinishing() || isDestroyed()) return;
                updateProgress.dismiss();
                refreshUpdateSettings();
                if (finalFailure instanceof MusicUpdateManager.IncompatibleSignerException) {
                    showVeloraMigration(update);
                    return;
                }
                if (finalFailure != null) {
                    new AlertDialog.Builder(this).setTitle("Pembaruan tidak dapat dipasang")
                            .setMessage(finalFailure.getMessage())
                            .setPositiveButton("Coba lagi",(d,w)->downloadAndInstallMusicUpdate(update))
                            .setNegativeButton("Tutup", null).show();
                    return;
                }
                if (finalApk == null) return;
                showMusicUpdateReady(update, finalApk);
            });
        }); } catch(RejectedExecutionException rejected) {
            musicUpdateDownloadPending=false;updateProgress.dismiss();refreshUpdateSettings();
            toast("Unduhan belum dapat dimulai. Coba lagi.");
        }
    }

    private void showMusicUpdateReady(MusicUpdateManager.UpdateInfo update, File apk) {
        Dialog dialog=new Dialog(this);
        LinearLayout panel=musicUpdatePanel(update.versionName,"Unduhan selesai");
        android.widget.ProgressBar finished=new android.widget.ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
        finished.setMax(100);finished.setProgress(100);
        finished.setProgressTintList(android.content.res.ColorStateList.valueOf(accentColor));
        LinearLayout.LayoutParams fp=new LinearLayout.LayoutParams(-1,dp(8));fp.topMargin=dp(20);fp.bottomMargin=dp(14);panel.addView(finished,fp);
        TextView install=pill("Pasang & mulai ulang",accentColor,Color.WHITE);
        panel.addView(install,new LinearLayout.LayoutParams(-1,dp(52)));
        install.setOnClickListener(v->{dialog.dismiss();openVerifiedUpdate(apk);});
        installPressFeedback(install);
        TextView later=text("Nanti",13,MUTED,true);later.setGravity(Gravity.CENTER);
        panel.addView(later,new LinearLayout.LayoutParams(-1,dp(44)));later.setOnClickListener(v->dialog.dismiss());
        showMusicUpdateDialog(dialog,panel);
    }

    private void refreshUpdateSettings() {
        if(!activityDestroyed && "settings".equals(page) && "Pembaruan".equals(veloraSettingsGroup))
            refreshCurrentPagePreservingScroll();
    }

    private void openVerifiedUpdate(File file) {
        if(file==null || !file.isFile()){pendingMusicUpdateApk=null;toast("Paket tidak ada. Periksa pembaruan lagi.");return;}
        if(!MusicUpdateManager.canInstallPackages(this)){
            pendingMusicUpdateApk=file;
            new AlertDialog.Builder(this).setTitle("Izinkan pemasangan")
                    .setMessage("Aktifkan izin pemasangan dari Velora, lalu kembali. Android akan menampilkan konfirmasi instalasi.")
                    .setPositiveButton("Buka pengaturan",(d,w)->{
                        try{startActivity(MusicUpdateManager.installPermissionIntent(this));}
                        catch(Exception error){toast("Pengaturan izin tidak dapat dibuka.");}
                    }).setNegativeButton("Nanti",null).show();
            return;
        }
        try{
            pendingMusicUpdateApk=null;
            startActivity(MusicUpdateManager.installIntent(this,file));
        }catch(Exception error){
            pendingMusicUpdateApk=file;
            new AlertDialog.Builder(this).setTitle("Installer Android")
                    .setMessage("Paket belum bisa dibuka.")
                    .setPositiveButton("Coba lagi",(d,w)->openVerifiedUpdate(file))
                    .setNegativeButton("Tutup",null).show();
        }
    }

    private void showProviderIntegrationInfo() {
        StringBuilder details = new StringBuilder();
        details.append("Status koneksi sumber musik Auralys\n\n");
        for (ProviderPlaybackRegistry.ProviderInfo provider : ProviderPlaybackRegistry.all()) {
            details.append(provider.name).append("\n")
                    .append("Status: ").append(provider.readinessLabel()).append("\n")
                    .append(provider.requirement).append("\n\n");
        }
        details.append("Semua sumber aktif diputar melalui satu pemutar native Auralys. ")
                .append("Layanan yang belum menyediakan jalur playback penuh yang diizinkan tidak ditampilkan sebagai lagu yang bisa diputar. ")
                .append("Katalog dan artwork tidak otomatis memberi akses ke audio full-length.");
        new AlertDialog.Builder(this)
                .setTitle("Layanan streaming")
                .setMessage(details.toString())
                .setPositiveButton("Tutup", null)
                .show();
    }

    private void closeNowPlaying() {
        if (!BuildConfig.VELORA_STANDALONE) { showPage("home"); return; }
        String origin = veloraPlayerOrigin;
        int offset = veloraPlayerScroll;
        showPage(origin);
        if(scroll != null) scroll.post(() -> { if(origin.equals(page)) scroll.scrollTo(0,offset); });
    }

    private LinearLayout buildNowPlayingPage() {
        LinearLayout view = column();
        TextView back = text("‹", 24, accentColor, true);
        back.setContentDescription(BuildConfig.VELORA_STANDALONE ? "Kembali ke halaman sebelumnya" : "Kembali ke beranda");
        back.setFocusable(true);
        back.setOnClickListener(v -> closeNowPlaying());
        if (BuildConfig.VELORA_STANDALONE) {
            LinearLayout header=row();header.setGravity(Gravity.CENTER_VERTICAL);
            back.setGravity(Gravity.CENTER);
            back.setBackground(outlined(PANEL, LINE, 16));
            header.addView(back,new LinearLayout.LayoutParams(dp(48),dp(48)));
            TextView heading=text("Sedang diputar",13,MUTED,true);heading.setGravity(Gravity.CENTER);
            header.addView(heading,new LinearLayout.LayoutParams(0,dp(48),1));
            TextView favorite=pill(currentTrack!=null&&favorites.contains(currentTrack.key())?"♥":"♡",PANEL_ALT,accentColor);
            favorite.setTextSize(22);favorite.setContentDescription("Favorit lagu");
            favorite.setOnClickListener(v->{if(currentTrack!=null){toggleFavorite(currentTrack);favorite.setText(favorites.contains(currentTrack.key())?"♥":"♡");}});
            header.addView(favorite,new LinearLayout.LayoutParams(dp(48),dp(48)));
            view.addView(header);
        }else view.addView(back);
        if (currentTrack == null) {
            view.addView(emptyCard("Pilih lagu dari Beranda, Cari, atau Pustaka."));
            return view;
        }

        float screenHeightDp = getResources().getDisplayMetrics().heightPixels
                / getResources().getDisplayMetrics().density;
        int artworkHeight = BuildConfig.VELORA_STANDALONE
                ? Math.max(156, Math.min(getResources().getConfiguration().screenWidthDp - 44,screenHeightDp < 720f ? 246 : 302)) : (screenHeightDp < 720f ? 205 : 245);
        LinearLayout nowBadge = addStatusBadge((BuildConfig.VELORA_STANDALONE ? "SEDANG DIPUTAR  ·  " : "NOW PLAYING  ·  ") + APP_BRAND);
        LinearLayout.LayoutParams nowBadgeParams = new LinearLayout.LayoutParams(-2, -2);
        nowBadgeParams.gravity = Gravity.CENTER_HORIZONTAL;
        nowBadgeParams.setMargins(0, dp(6), 0, dp(5));
        if (!BuildConfig.VELORA_STANDALONE) view.addView(nowBadge, nowBadgeParams);
        FrameLayout artFrame = new FrameLayout(this);
        GradientDrawable artBackground = glassCard(
                Color.argb(225, 67, 52, 42), Color.argb(224, 25, 22, 19),
                Color.argb(150, 207, 107, 68), 28);
        artFrame.setBackground(BuildConfig.VELORA_STANDALONE
                ? glassCard(Color.rgb(62, 53, 86), PANEL, LINE, 28) : artBackground);
        artFrame.setClipToOutline(true);
        ImageView art = new ImageView(this);
        art.setScaleType(ImageView.ScaleType.CENTER_CROP);
        GradientDrawable artworkMask = new GradientDrawable();
        artworkMask.setColor(PANEL);
        artworkMask.setCornerRadius(dp(22));
        art.setBackground(artworkMask);
        art.setClipToOutline(true);
        nowPlayingArtwork = art;
        FrameLayout.LayoutParams artParams = new FrameLayout.LayoutParams(
                -1, -1, Gravity.CENTER);
        artParams.setMargins(dp(2), dp(2), dp(2), dp(2));
        artFrame.addView(art, artParams);
        if (BuildConfig.VELORA_LIRAVA_PREVIEW && veloraMotionEnabled() && veloraPlayerAmbient) {
            nowPlayingAura = new VeloraAuraView(this, accentColor);
            artFrame.addView(nowPlayingAura, new FrameLayout.LayoutParams(-1, -1));
        }
        LinearLayout.LayoutParams afp = new LinearLayout.LayoutParams(BuildConfig.VELORA_STANDALONE ? dp(artworkHeight) : -1, dp(artworkHeight));
        afp.gravity = Gravity.CENTER_HORIZONTAL;
        afp.setMargins(0, dp(12), 0, dp(15));
        view.addView(artFrame, afp);
        loadArtwork(art, currentTrack);

        TextView title = serifText(BuildConfig.VELORA_STANDALONE ? VeloraDisplayMetadata.title(currentTrack.title,currentTrack.artist) : currentTrack.title, 24, TEXT, false);
        title.setGravity(Gravity.CENTER);
        title.setMaxLines(3);
        title.setEllipsize(android.text.TextUtils.TruncateAt.END);
        view.addView(title);
        TextView artist = text(BuildConfig.VELORA_STANDALONE ? veloraSearchArtist(currentTrack) : currentTrack.artist, 13, MUTED, false);
        artist.setGravity(Gravity.CENTER);
        if (!BuildConfig.VELORA_STANDALONE || !artist.getText().toString().isEmpty()) view.addView(artist);
        if (EleMusicSource.SOURCE.equals(currentTrack.source)) {
            String line=EleMusicSource.CREDIT+" · Info";
            TextView credit = text(line,11,MUTED,false);
            android.text.SpannableString linked=new android.text.SpannableString(line);
            int site=line.indexOf("eleMusic.fm");
            linked.setSpan(new android.text.style.URLSpan(EleMusicSource.BASE+"/"),site,site+"eleMusic.fm".length(),android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            linked.setSpan(new android.text.style.URLSpan(EleMusicSource.NOTICES),line.length()-4,line.length(),android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            credit.setText(linked);
            credit.setMovementMethod(android.text.method.LinkMovementMethod.getInstance());
            credit.setLinkTextColor(MUTED);
            credit.setGravity(Gravity.CENTER);
            credit.setPadding(dp(4),dp(5),dp(4),dp(5));
            view.addView(credit);
        }

        // Legacy playback decorations; Velora keeps artwork and controls still.
        if (!BuildConfig.VELORA_STANDALONE) {
        ObjectAnimator artworkPulseX = ObjectAnimator.ofFloat(art, View.SCALE_X, 1.0f, 1.035f);
        artworkPulseX.setDuration(1700L);
        artworkPulseX.setRepeatCount(ObjectAnimator.INFINITE);
        artworkPulseX.setRepeatMode(ObjectAnimator.REVERSE);
        artworkPulseX.setInterpolator(new LinearInterpolator());
        visualizerAnimations.add(artworkPulseX);
        ObjectAnimator artworkPulseY = ObjectAnimator.ofFloat(art, View.SCALE_Y, 1.0f, 1.035f);
        artworkPulseY.setDuration(1700L);
        artworkPulseY.setRepeatCount(ObjectAnimator.INFINITE);
        artworkPulseY.setRepeatMode(ObjectAnimator.REVERSE);
        artworkPulseY.setInterpolator(new LinearInterpolator());
        visualizerAnimations.add(artworkPulseY);
        }

        if (!BuildConfig.VELORA_STANDALONE) {
        LinearLayout visualizer = row();
        visualizer.setGravity(Gravity.CENTER);
        visualizer.setPadding(0, dp(9), 0, dp(7));
        for (int i = 0; i < 7; i++) {
            View bar = new View(this);
            bar.setBackground(rounded(accentColor, 3));
            bar.setPivotY(dp(22));
            LinearLayout.LayoutParams barParams = new LinearLayout.LayoutParams(dp(4), dp(22));
            barParams.setMargins(dp(3), 0, dp(3), 0);
            visualizer.addView(bar, barParams);
            ObjectAnimator pulse = ObjectAnimator.ofFloat(bar, View.SCALE_Y, 0.22f, 1.0f);
            pulse.setDuration(430L + (i * 85L));
            pulse.setRepeatCount(ObjectAnimator.INFINITE);
            pulse.setRepeatMode(ObjectAnimator.REVERSE);
            pulse.setInterpolator(new LinearInterpolator());
            visualizerAnimations.add(pulse);
        }
        view.addView(visualizer);
        }
        // Source and license details remain available from the Info action, not in the player chrome.

        nowSeek = BuildConfig.VELORA_STANDALONE
                ? new VeloraProgressSeekBar(this, accentColor) : new SeekBar(this);
        if (BuildConfig.VELORA_STANDALONE) nowSeek.setContentDescription("Posisi putar");
        nowSeek.setMax(1000);
        nowSeek.setProgressTintList(android.content.res.ColorStateList.valueOf(accentColor));
        nowSeek.setThumbTintList(android.content.res.ColorStateList.valueOf(accentColor));
        LinearLayout.LayoutParams seekParams = new LinearLayout.LayoutParams(-1, dp(38));
        seekParams.setMargins(0, dp(13), 0, 0);
        view.addView(nowSeek, seekParams);
        LinearLayout timeRow = row();
        nowTime = text("0:00", 10, MUTED, false);
        nowDuration = text("--:--", 10, MUTED, false);
        timeRow.addView(nowTime, new LinearLayout.LayoutParams(0, -2, 1));
        nowDuration.setGravity(Gravity.RIGHT);
        if(BuildConfig.VELORA_STANDALONE){
            nowDuration.setContentDescription("Durasi atau waktu tersisa");nowDuration.setMinHeight(dp(32));
            nowDuration.setOnClickListener(v->{veloraRemainingTime=!veloraRemainingTime;persistAppearance();updateNowPlayingProgress();});
        }
        timeRow.addView(nowDuration);
        view.addView(timeRow);
        bindPlaybackSeekBar(nowSeek);

        LinearLayout controls = row();
        controls.setGravity(Gravity.CENTER);
        TextView shuffle = text("⤨", 22, MUTED, true);
        TextView previous = text("⏮", 24, TEXT, true);
        nowPlayButton = text("▶", 27, BuildConfig.VELORA_STANDALONE?Color.WHITE:Color.rgb(25,21,18), true);
        nowPlayButton.setGravity(Gravity.CENTER);
        nowPlayButton.setBackground(rounded(accentColor, 40));
        if (!BuildConfig.VELORA_STANDALONE) {
        ObjectAnimator playPulseX = ObjectAnimator.ofFloat(nowPlayButton, View.SCALE_X, 1.0f, 1.065f);
        playPulseX.setDuration(950L);
        playPulseX.setRepeatCount(ObjectAnimator.INFINITE);
        playPulseX.setRepeatMode(ObjectAnimator.REVERSE);
        playPulseX.setInterpolator(new LinearInterpolator());
        visualizerAnimations.add(playPulseX);
        ObjectAnimator playPulseY = ObjectAnimator.ofFloat(nowPlayButton, View.SCALE_Y, 1.0f, 1.065f);
        playPulseY.setDuration(950L);
        playPulseY.setRepeatCount(ObjectAnimator.INFINITE);
        playPulseY.setRepeatMode(ObjectAnimator.REVERSE);
        playPulseY.setInterpolator(new LinearInterpolator());
        visualizerAnimations.add(playPulseY);
        }
        TextView next = text("⏭", 24, TEXT, true);
        TextView repeat = text("↻", 22, MUTED, true);
        LinearLayout.LayoutParams shuffleParams = new LinearLayout.LayoutParams(0, dp(58), 1);
        LinearLayout.LayoutParams previousParams = new LinearLayout.LayoutParams(0, dp(58), 1);
        LinearLayout.LayoutParams playParams = new LinearLayout.LayoutParams(dp(72), dp(72));
        LinearLayout.LayoutParams nextParams = new LinearLayout.LayoutParams(0, dp(58), 1);
        LinearLayout.LayoutParams repeatParams = new LinearLayout.LayoutParams(0, dp(58), 1);
        controls.addView(shuffle, shuffleParams);
        controls.addView(previous, previousParams);
        controls.addView(nowPlayButton, playParams);
        controls.addView(next, nextParams);
        controls.addView(repeat, repeatParams);
        for (TextView control : new TextView[]{shuffle, previous, nowPlayButton, next, repeat}) {
            control.setGravity(Gravity.CENTER);
            control.setMinWidth(dp(42));
            control.setMinHeight(dp(44));
        }
        if (BuildConfig.VELORA_STANDALONE) {
            previous.setContentDescription("Lagu sebelumnya");
            next.setContentDescription("Lagu berikutnya");
        }
        previous.setOnClickListener(v -> { if (controller != null) controller.seekToPreviousMediaItem(); });
        next.setOnClickListener(v -> { if (controller != null) controller.seekToNextMediaItem(); });
        nowPlayButton.setOnClickListener(v -> togglePlayback());
        shuffle.setTextColor(controller != null && controller.getShuffleModeEnabled() ? accentColor : MUTED);
        shuffle.setContentDescription(controller != null && controller.getShuffleModeEnabled()
                ? "Acak aktif" : "Acak nonaktif");
        shuffle.setOnClickListener(v -> {
            if (controller != null) {
                controller.setShuffleModeEnabled(!controller.getShuffleModeEnabled());
                shuffle.setTextColor(controller.getShuffleModeEnabled() ? accentColor : MUTED);
                shuffle.setContentDescription(controller.getShuffleModeEnabled() ? "Acak aktif" : "Acak nonaktif");
            }
        });
        if (controller != null) {
            int activeRepeat = controller.getRepeatMode();
            repeat.setText(activeRepeat == Player.REPEAT_MODE_ONE ? "↻1" : "↻");
            repeat.setTextColor(activeRepeat == Player.REPEAT_MODE_OFF ? MUTED : accentColor);
        }
        repeat.setOnClickListener(v -> {
            if (controller != null) {
                int currentMode = controller.getRepeatMode();
                int mode = currentMode == Player.REPEAT_MODE_OFF
                        ? Player.REPEAT_MODE_ALL
                        : currentMode == Player.REPEAT_MODE_ALL
                        ? Player.REPEAT_MODE_ONE : Player.REPEAT_MODE_OFF;
                controller.setRepeatMode(mode);
                repeat.setText(mode == Player.REPEAT_MODE_ONE ? "↻1" : "↻");
                repeat.setTextColor(mode == Player.REPEAT_MODE_OFF ? MUTED : accentColor);
                repeat.setContentDescription(mode == Player.REPEAT_MODE_ONE
                        ? "Ulangi satu lagu" : mode == Player.REPEAT_MODE_ALL
                        ? "Ulangi antrean" : "Ulangi nonaktif");
            }
        });
        LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(-1, dp(78));
        cp.setMargins(0, dp(8), 0, dp(7));
        view.addView(controls, cp);

        LinearLayout volumeRow = row();
        volumeRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView quiet = text("◁", 15, MUTED, false);
        SeekBar volumeSeek = new SeekBar(this);
        if (BuildConfig.VELORA_STANDALONE) volumeSeek.setContentDescription("Volume pemutar");
        volumeSeek.setMax(100);
        volumeSeek.setProgressTintList(android.content.res.ColorStateList.valueOf(accentColor));
        volumeSeek.setThumbTintList(android.content.res.ColorStateList.valueOf(accentColor));
        volumeSeek.setProgress(controller == null ? 100 : (int) (controller.getVolume() * 100f));
        TextView loud = text("◖", 18, MUTED, false);
        volumeRow.addView(quiet, new LinearLayout.LayoutParams(dp(25), dp(38)));
        volumeRow.addView(volumeSeek, new LinearLayout.LayoutParams(0, dp(38), 1));
        volumeRow.addView(loud, new LinearLayout.LayoutParams(dp(27), dp(38)));
        volumeSeek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                if (fromUser && controller != null) controller.setVolume(progress / 100f);
            }
            @Override public void onStartTrackingTouch(SeekBar seekBar) {}
            @Override public void onStopTrackingTouch(SeekBar seekBar) {}
        });
        LinearLayout.LayoutParams volumeParams = new LinearLayout.LayoutParams(-1, -2);
        volumeParams.setMargins(0, dp(4), 0, dp(8));
        if (!BuildConfig.VELORA_STANDALONE) view.addView(volumeRow, volumeParams);

        TextView lyrics = pill("LIRIK", PANEL, accentColor);
        TextView queue = pill("ANTREAN", PANEL, TEXT);
        TextView share = pill("BAGIKAN", PANEL, TEXT);
        TextView timer = pill("TIMER TIDUR", PANEL, TEXT);
        TextView moreOptions = pill(BuildConfig.VELORA_STANDALONE ? "LAINNYA" : "⋯", PANEL, TEXT);
        TextView[] playerActions = {lyrics, queue, share, timer, moreOptions};
        if (BuildConfig.VELORA_STANDALONE) {
            lyrics.setContentDescription("Lirik");
            queue.setContentDescription("Antrean pemutaran");
            share.setContentDescription("Bagikan lagu");
            timer.setContentDescription("Timer tidur");
            moreOptions.setContentDescription("Kontrol pemutar lainnya");
            lyrics.setText("♫  Lirik"); queue.setText("≡  Antrean"); moreOptions.setText("⋯");
            if (VeloraDisplayMetadata.explicitInstrumental(currentTrack.title)
                    || VeloraLiravaRadio.SOURCE.equals(currentTrack.source))
                addVeloraNowPlayingActions(view, new TextView[]{queue,moreOptions});
            else addVeloraNowPlayingActions(view, new TextView[]{lyrics,queue,moreOptions});
        } else {
            LinearLayout more = row();
            more.setGravity(Gravity.CENTER);
            for (TextView action : playerActions) {
                action.setTextSize(9);
                action.setBackground(outlined(PANEL_ALT, LINE, 22));
                installPressFeedback(action);
                action.setMinHeight(dp(48));
                LinearLayout.LayoutParams actionParams = new LinearLayout.LayoutParams(0, dp(48), 1);
                actionParams.setMargins(dp(3), 0, dp(3), 0);
                more.addView(action, actionParams);
            }
            LinearLayout.LayoutParams moreParams = new LinearLayout.LayoutParams(-1, -2);
            moreParams.setMargins(0, dp(8), 0, 0);
            view.addView(more, moreParams);
        }
        lyrics.setOnClickListener(v -> showLyrics());
        queue.setOnClickListener(v -> showQueueDialog());
        share.setOnClickListener(v -> {
            if (currentTrack == null) return;
            Intent shareIntent = new Intent(Intent.ACTION_SEND);
            shareIntent.setType("text/plain");
            shareIntent.putExtra(Intent.EXTRA_TEXT, currentTrack.title + " — " + (BuildConfig.VELORA_STANDALONE ? veloraSearchArtist(currentTrack) : currentTrack.artist));
            startActivity(Intent.createChooser(shareIntent, "Bagikan lagu"));
        });
        timer.setOnClickListener(v -> showSleepTimerDialog());
        moreOptions.setOnClickListener(v -> showPlayerMoreDialog());
        updateNowPlayButton();
        updateNowPlayingProgress();
        updatePlaybackAnimations();
        return view;
    }

    private void addVeloraNowPlayingActions(LinearLayout target, TextView[] actions) {
        android.content.res.Configuration config = getResources().getConfiguration();
        final float availableWidth = Math.max(0, config.screenWidthDp - 36);
        final float fontScale = Math.max(1f, config.fontScale);
        // 360dp has room for three readable actions, not five squeezed labels.
        final int columns = availableWidth >= 540f * fontScale ? 5
                : availableWidth >= 288f * fontScale ? 3
                : availableWidth >= 184f * fontScale ? 2 : 1;
        LinearLayout group = column();
        for (int i = 0; i < actions.length; i += columns) {
            LinearLayout actionRow = row();
            actionRow.setGravity(Gravity.CENTER_VERTICAL);
            for (int j = i; j < Math.min(i + columns, actions.length); j++) {
                TextView action = actions[j];
                action.setTextSize(13);
                action.setPadding(dp(6), dp(7), dp(6), dp(7));
                action.setMinHeight(dp(48));
                action.setMaxLines(2);
                action.setFocusable(true);
                action.setBackground(outlined(PANEL, LINE, 15));
                LinearLayout.LayoutParams slot = new LinearLayout.LayoutParams(0, -2, 1f);
                slot.setMargins(j == i ? 0 : dp(6), 0, 0, 0);
                actionRow.addView(action, slot);
            }
            LinearLayout.LayoutParams line = new LinearLayout.LayoutParams(-1, -2);
            if (i != 0) line.topMargin = dp(6);
            group.addView(actionRow, line);
        }
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.setMargins(0, dp(6), 0, dp(8));
        target.addView(group, params);
    }

    private void showPlayerMoreDialog() {
        List<String> actions = new ArrayList<>(Arrays.asList("Favorit", "Tambah ke playlist",
                "Info sumber", "Kecepatan", "Volume", "Equalizer", "Lirik manual", "Lewati keheningan"));
        if (BuildConfig.VELORA_STANDALONE) {
            showVeloraCompactControls();
            return;
        }
        new AlertDialog.Builder(this)
                .setTitle("Kontrol pemutar")
                .setItems(actions.toArray(new String[0]), (dialog, which) -> runPlayerControl(which))
                .show();
    }

    private void runPlayerControl(int which) {
        if (currentTrack == null && (which < 3 || which >= 6 && which != 7)) return;
        switch (which) {
            case 0: toggleFavorite(currentTrack); showPage("now"); break;
            case 1: showAddToPlaylistDialog(currentTrack); break;
            case 2: showTrackSourceInfo(currentTrack); break;
            case 3: showPlaybackSpeedDialog(); break;
            case 4: showVolumeDialog(); break;
            case 5: showEqualizer(); break;
            case 6: showManualLyricsDialog(currentTrack); break;
            case 7: showSkipSilenceDialog(); break;
            case 8: proposeVeloraLocalRadio(); break;
            case 9: openVeloraDeviceArtist(); break;
            default: break;
        }
    }

    private void showVeloraCompactControls() {
        if(currentTrack==null)return;
        MusicTrack selected=currentTrack;
        final Dialog dialog=new Dialog(this);dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
        LinearLayout panel=column();panel.setPadding(dp(16),dp(18),dp(16),dp(12));panel.setBackground(outlined(PANEL,LINE,28));
        LinearLayout header=row();header.setGravity(Gravity.CENTER_VERTICAL);ImageView image=coverView(56);loadArtwork(image,selected);header.addView(image);
        LinearLayout meta=column();meta.setPadding(dp(12),0,0,0);TextView title=text(VeloraDisplayMetadata.title(selected.title,selected.artist),15,TEXT,true);title.setMaxLines(2);meta.addView(title);
        String artist=veloraSearchArtist(selected);if(!artist.isEmpty())meta.addView(text(artist,12,MUTED,false));
        header.addView(meta,new LinearLayout.LayoutParams(0,-2,1));panel.addView(header);
        String[] labels={favorites.contains(selected.key())?"♥\nFavorit":"♡\nFavorit","+\nPlaylist","◷\nTimer","↗\nBagikan","♫\nAudio"};
        Runnable[] actions={()->{toggleFavorite(selected);showPage("now");},()->showAddToPlaylistDialog(selected),
                this::showSleepTimerDialog,()->{Intent share=new Intent(Intent.ACTION_SEND);share.setType("text/plain");
                    share.putExtra(Intent.EXTRA_TEXT,VeloraDisplayMetadata.title(selected.title,selected.artist)+" — "+veloraSearchArtist(selected));startActivity(Intent.createChooser(share,"Bagikan lagu"));},
                this::showVeloraAudioChoices};
        for(int i=0;i<labels.length;i+=3){
            LinearLayout tiles=row();
            for(int j=i;j<Math.min(i+3,labels.length);j++){
                int index=j;TextView item=pill(labels[j],PANEL_ALT,TEXT);item.setTextSize(13);item.setMaxLines(2);
                item.setBackground(outlined(PANEL_ALT,LINE,19));LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,dp(73),1);lp.setMargins(dp(3),dp(8),dp(3),0);
                tiles.addView(item,lp);item.setOnClickListener(v->{dialog.dismiss();actions[index].run();});installPressFeedback(item);
            }panel.addView(tiles);
        }
        TextView dismiss=text("Tutup",13,MUTED,true);dismiss.setGravity(Gravity.CENTER);dismiss.setPadding(0,dp(14),0,dp(4));panel.addView(dismiss);dismiss.setOnClickListener(v->dialog.dismiss());
        dialog.setContentView(panel);dialog.show();Window window=dialog.getWindow();if(window!=null){window.setBackgroundDrawableResource(android.R.color.transparent);window.setLayout(-1,-2);window.setGravity(Gravity.BOTTOM);}
    }

    private void showVeloraAudioChoices(){
        Dialog dialog=new Dialog(this);
        LinearLayout panel=column();panel.setPadding(dp(18),dp(18),dp(18),dp(14));
        panel.setBackground(outlined(PANEL,LINE,25));
        panel.addView(serifText("Audio",24,TEXT,true));
        String[][] opts={{"♫","Equalizer","Preset dan pengaturan suara"},{"↗","Kecepatan","Tempo dan nada"},{"◉","Volume","Atur keluaran pemutar"},{"◷","Lewati keheningan","Pemutaran tanpa jeda hening"}};
        Runnable[] actions={this::showEqualizer,this::showPlaybackSpeedDialog,this::showVolumeDialog,this::showSkipSilenceDialog};
        for(int i=0;i<opts.length;i++){final int action=i;veloraSettingsAction(panel,opts[i][0],opts[i][1],opts[i][2],()->{dialog.dismiss();actions[action].run();});}
        TextView close=pill("Tutup",PANEL_ALT,TEXT);panel.addView(close,new LinearLayout.LayoutParams(-1,dp(46)));close.setOnClickListener(v->dialog.dismiss());
        showMusicUpdateDialog(dialog,panel);
    }

    private void showVeloraPlayerControls(List<String> actions) {
        final ScrollView scroller = new ScrollView(this);
        scroller.setFillViewport(true);
        final LinearLayout panel = column();
        panel.setPadding(dp(16), dp(16), dp(16), dp(12));
        panel.setBackground(outlined(PANEL, LINE, 24));
        scroller.addView(panel, new ScrollView.LayoutParams(-1, -2));

        LinearLayout header = row();
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(10), dp(10), dp(10), dp(10));
        header.setBackground(outlined(PANEL_ALT, LINE, 17));
        ImageView cover = coverView(52);
        cover.setClipToOutline(true);
        cover.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        MusicTrack track = currentTrack;
        if (track != null && !track.artworkUrl.isEmpty()) {
            loadArtwork(cover, track);
        } else {
            cover.setImageDrawable(getApplicationInfo().loadIcon(getPackageManager()));
        }
        header.addView(cover);
        LinearLayout heading = column();
        LinearLayout.LayoutParams headingParams = new LinearLayout.LayoutParams(0, -2, 1f);
        headingParams.leftMargin = dp(11);
        TextView title = text("Kontrol pemutar", 18, TEXT, true);
        ViewCompat.setAccessibilityHeading(title, true);
        heading.addView(title);
        if (track != null) {
            TextView trackTitle = text(track.title, 13, MUTED, false);
            trackTitle.setMaxLines(2);
            trackTitle.setEllipsize(android.text.TextUtils.TruncateAt.END);
            heading.addView(trackTitle);
        }
        header.addView(heading, headingParams);
        panel.addView(header, new LinearLayout.LayoutParams(-1, -2));

        final Dialog dialog = new Dialog(this);
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
        dialog.setContentView(scroller);
        TextView timerRow = playerControlRow("Timer tidur · Mati");
        timerRow.setOnClickListener(v -> {
            dialog.dismiss();
            showSleepTimerDialog();
        });
        LinearLayout.LayoutParams timerParams = new LinearLayout.LayoutParams(-1, -2);
        timerParams.topMargin = dp(8);
        panel.addView(timerRow, timerParams);
        for (int i = 0; i < actions.size(); i++) {
            final int index = i;
            TextView entry = playerControlRow(actions.get(i));
            entry.setOnClickListener(v -> {
                dialog.dismiss();
                runPlayerControl(index);
            });
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
            params.topMargin = dp(3);
            panel.addView(entry, params);
        }
        TextView close = playerControlRow("Tutup");
        close.setGravity(Gravity.CENTER);
        close.setTextColor(accentColor);
        close.setOnClickListener(v -> dialog.dismiss());
        LinearLayout.LayoutParams closeParams = new LinearLayout.LayoutParams(-1, -2);
        closeParams.topMargin = dp(6);
        panel.addView(close, closeParams);

        Runnable updateTimer = new Runnable() {
            @Override public void run() {
                if (!dialog.isShowing() || activityDestroyed || isFinishing()) return;
                String label = veloraSleepTimerLabel(MusicPlaybackService.getSleepTimerStatus());
                if (!label.contentEquals(timerRow.getText())) timerRow.setText(label);
                main.postDelayed(this, 250L);
            }
        };
        dialog.setOnDismissListener(ignored -> {
            main.removeCallbacks(updateTimer);
            header.animate().cancel();
            cover.animate().cancel();
        });
        Window window = dialog.getWindow();
        if (window != null && !veloraMotionEnabled()) window.setWindowAnimations(0);
        dialog.show();
        if (window != null) {
            window.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            window.setLayout(Math.min(dp(420), getResources().getDisplayMetrics().widthPixels - dp(28)), -2);
            window.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
        }
        updateTimer.run();
        if (veloraMotionEnabled()) {
            header.setAlpha(0.65f);
            header.setTranslationY(dp(5));
            header.animate().alpha(1f).translationY(0f).setDuration(200L)
                    .setInterpolator(new DecelerateInterpolator()).start();
        }
    }

    private TextView playerControlRow(String label) {
        TextView result = text(label, 15, TEXT, false);
        result.setMinHeight(dp(48));
        result.setGravity(Gravity.CENTER_VERTICAL);
        result.setPadding(dp(12), dp(5), dp(12), dp(5));
        result.setFocusable(true);
        result.setBackground(outlined(PANEL_ALT, LINE, 13));
        installPressFeedback(result);
        ViewCompat.setAccessibilityDelegate(result, new AccessibilityDelegateCompat() {
            @Override public void onInitializeAccessibilityNodeInfo(View host, AccessibilityNodeInfoCompat info) {
                super.onInitializeAccessibilityNodeInfo(host, info);
                info.setClassName(android.widget.Button.class.getName());
            }
        });
        return result;
    }

    private static String veloraSleepTimerLabel(MusicPlaybackService.SleepTimerStatus status) {
        if (status.endOfTrack) return "Timer tidur · Akhir lagu ini";
        if (status.deadlineMs == 0L) return "Timer tidur · Mati";
        long seconds = (status.remainingMillis() + 999L) / 1000L;
        return "Timer tidur · " + (seconds >= 3600L
                ? String.format(Locale.ROOT, "%d:%02d:%02d", seconds / 3600L, seconds / 60L % 60L, seconds % 60L)
                : String.format(Locale.ROOT, "%d:%02d", seconds / 60L, seconds % 60L));
    }

    private boolean isVeloraLocalArtistPage() {
        return BuildConfig.VELORA_STANDALONE && "library".equals(page)
                && libraryFilter.startsWith("deviceartist:");
    }

    private boolean canBrowseVeloraDeviceArtist(MusicTrack track) {
        if (track == null || !isVeloraDeviceTrack(track) || !isNativePlayableTrack(track)
                || veloraSearchArtist(track).isEmpty()) return false;
        Uri address = Uri.parse(track.playableUrl());
        // A local label is not enough: cloud document providers and picker URLs are not device tracks.
        return "file".equals(address.getScheme())
                || "content".equals(address.getScheme()) && isVeloraDeviceContent(address);
    }

    private void openVeloraDeviceArtist() {
        MusicTrack track = currentTrack;
        if (!canBrowseVeloraDeviceArtist(track)) return;
        libraryGroupParentFilter = "artists";
        libraryFilter = "deviceartist:" + veloraSearchArtist(track);
        showPage("library");
    }

    private void proposeVeloraLocalRadio() {
        MusicTrack seed = currentTrack;
        if (seed == null || controller == null || !isNativePlayableTrack(seed)
                || !isVeloraDeviceTrack(seed) || veloraSearchArtist(seed).isEmpty()) {
            showVeloraLocalRadioEmpty("Putar lagu dari perangkat dengan nama artis yang jelas.");
            return;
        }

        // Ranked by source: same-artist library first, then up to 24 recent listening entries.
        // No provider/dedicated discovery API, remote metadata or stream URL is consulted.
        List<MusicTrack> candidates = new ArrayList<>(library.subList(0, Math.min(200, library.size())));
        candidates.addAll(history.subList(0, Math.min(24, history.size())));
        int request = ++veloraRadioRequest;
        String artist = veloraSearchArtist(seed);
        try {
            localAudioIo.execute(() -> {
                List<MusicTrack> related = new ArrayList<>();
                Set<String> ids = new HashSet<>();
                Set<String> addresses = new HashSet<>();
                Set<String> titles = new HashSet<>();
                ids.add(seed.key());
                addresses.add(seed.playableUrl());
                titles.add(seed.title.trim().toLowerCase(Locale.ROOT));
                if (isReadableVeloraLocalAudio(seed)) {
                    for (MusicTrack item : candidates) {
                        if (Thread.currentThread().isInterrupted() || related.size() == 8) break;
                        if (item == null || !isVeloraDeviceTrack(item) || !isNativePlayableTrack(item)
                                || !artist.equalsIgnoreCase(veloraSearchArtist(item))
                                || ids.contains(item.key()) || addresses.contains(item.playableUrl())
                                || titles.contains(item.title.trim().toLowerCase(Locale.ROOT))
                                || !isReadableVeloraLocalAudio(item)) continue;
                        ids.add(item.key());
                        addresses.add(item.playableUrl());
                        titles.add(item.title.trim().toLowerCase(Locale.ROOT));
                        related.add(item);
                    }
                }
                main.post(() -> {
                    if (request != veloraRadioRequest || !isCurrentVeloraRadioSeed(seed)) return;
                    if (related.isEmpty()) {
                        showVeloraLocalRadioEmpty("Belum ada lagu lain dari artis ini yang siap diputar offline.");
                        return;
                    }
                    new AlertDialog.Builder(this).setTitle("Radio lokal")
                            .setMessage(related.size() + " lagu dari " + artist
                                    + " tersedia di perangkat. Ganti antrean dengan daftar ini tanpa mengulang lagu yang sedang diputar?")
                            .setPositiveButton("Mulai radio lokal", (dialog, which) ->
                                    startVeloraLocalRadio(request, seed, related))
                            .setNegativeButton("Batal", null).show();
                });
            });
        } catch (RejectedExecutionException unavailable) {
            toast("Radio lokal tidak dapat dibuka.");
        }
    }

    private boolean isCurrentVeloraRadioSeed(MusicTrack seed) {
        return !activityDestroyed && !isFinishing() && !isDestroyed()
                && "now".equals(page) && currentTrack != null && currentTrack.key().equals(seed.key())
                && controller != null && controller.getCurrentMediaItem() != null
                && seed.key().equals(controller.getCurrentMediaItem().mediaId);
    }

    private static boolean isVeloraDeviceTrack(MusicTrack track) {
        return "local".equals(track.source) || "offline".equals(track.source);
    }

    private boolean isReadableVeloraLocalAudio(MusicTrack track) {
        try {
            Uri uri = Uri.parse(track.playableUrl());
            if ("file".equals(uri.getScheme()) && uri.getPath() != null) {
                File file = new File(uri.getPath());
                return file.isFile() && file.canRead() && file.length() > 0;
            }
            if ("content".equals(uri.getScheme()) && isVeloraDeviceContent(uri)) {
                try (android.content.res.AssetFileDescriptor descriptor =
                             getContentResolver().openAssetFileDescriptor(uri, "r")) {
                    return descriptor != null && descriptor.getLength() != 0;
                }
            }
        } catch (Exception unreadable) {
            // Stale storage permissions and missing files never become a network fallback.
        }
        return false;
    }

    private static boolean isVeloraDeviceContent(Uri uri) {
        String authority = uri.getAuthority();
        String path = uri.getPath();
        return ("media".equals(authority) || "com.android.externalstorage.documents".equals(authority)
                || "com.android.providers.downloads.documents".equals(authority))
                && path != null && !path.contains("/picker");
    }

    private void showVeloraLocalRadioEmpty(String message) {
        new AlertDialog.Builder(this).setTitle("Radio lokal")
                .setMessage(message)
                .setPositiveButton("Tutup", null).show();
    }

    private void startVeloraLocalRadio(int request, MusicTrack seed, List<MusicTrack> related) {
        if (request != veloraRadioRequest || !isCurrentVeloraRadioSeed(seed)) return;
        if (!controller.isCommandAvailable(Player.COMMAND_CHANGE_MEDIA_ITEMS)) {
            toast("Pemutar belum mengizinkan perubahan antrean.");
            return;
        }
        int index = controller.getCurrentMediaItemIndex();
        int count = controller.getMediaItemCount();
        if (index < 0 || index >= count || related.isEmpty()) return;
        List<MediaItem> items = new ArrayList<>(related.size());
        veloraRadioLocalKeys.clear();
        veloraRadioLocalKeys.add(seed.key());
        for (MusicTrack track : related) {
            veloraRadioLocalKeys.add(track.key());
            trackIndex.put(track.key(), track);
            MediaItem item = track.toMediaItem();
            Uri cover = item.mediaMetadata.artworkUri;
            if (cover != null && !"file".equals(cover.getScheme())
                    && !("content".equals(cover.getScheme()) && isVeloraDeviceContent(cover))) {
                // Preserve the original Library metadata; do not allow the platform's
                // notification artwork loader to fetch a new remote cover for a radio item.
                item = item.buildUpon().setMediaMetadata(
                        item.mediaMetadata.buildUpon().setArtworkUri(null).build()).build();
            }
            items.add(item);
        }
        // Keep the live MediaItem and playhead intact. No prepare/play, timer, repeat,
        // shuffle, old remote item, or synthetic endless discovery is added.
        controller.replaceMediaItems(index + 1, count, items);
        if (index > 0) controller.removeMediaItems(0, index);
        persistPlaybackQueue();
        toast("Radio lokal · " + items.size() + " lagu berikutnya");
    }

    private void addTrackShelf(LinearLayout target, List<MusicTrack> tracks) {
        HorizontalScrollView shelf = new HorizontalScrollView(this);
        shelf.setHorizontalScrollBarEnabled(false);
        LinearLayout cards = row();
        List<MusicTrack> queue = new ArrayList<>(tracks);
        for (MusicTrack track : queue) {
            if (isNativePlayableTrack(track)) cards.addView(horizontalTrackCard(track, queue));
        }
        shelf.addView(cards);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.setMargins(0, dp(11), 0, BuildConfig.VELORA_STANDALONE ? dp(12) : 0);
        target.addView(shelf, params);
    }

    private void addDiscoveryTrackShelf(LinearLayout target, List<MusicTrack> tracks, int limit) {
        HorizontalScrollView shelf = new HorizontalScrollView(this);
        shelf.setHorizontalScrollBarEnabled(false);
        LinearLayout cards = row();
        List<MusicTrack> queue = new ArrayList<>(tracks);
        int shown = 0;
        for (MusicTrack track : queue) {
            if (track == null || !"shazam_chart".equals(track.source)) continue;
            cards.addView(horizontalTrackCard(track, queue));
            if (++shown >= Math.max(1, limit)) break;
        }
        shelf.addView(cards);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.setMargins(0, dp(11), 0, 0);
        target.addView(shelf, params);
    }

    private LinearLayout horizontalTrackCard(MusicTrack track, List<MusicTrack> queue) {
        return horizontalTrackCard(track, queue, false);
    }

    private LinearLayout horizontalTrackCard(MusicTrack track, List<MusicTrack> queue, boolean localArtworkOnly) {
        LinearLayout card = column();
        int shelfPadding=BuildConfig.VELORA_STANDALONE?11:9;
        card.setPadding(dp(shelfPadding), dp(shelfPadding), dp(shelfPadding), dp(shelfPadding));
        card.setBackground(outlined(PANEL, LINE, 20));
        int artSize = gridCellSize == 0 ? 108 : gridCellSize == 2 ? 138 : 120;
        ImageView art = coverView(artSize);
        art.setScaleType(ImageView.ScaleType.CENTER_CROP);
        card.addView(art);
        String artScheme = Uri.parse(track.artworkUrl).getScheme();
        if (!localArtworkOnly || "file".equals(artScheme) || "content".equals(artScheme)) loadArtwork(art, track);
        TextView title = text(BuildConfig.VELORA_STANDALONE ? VeloraDisplayMetadata.title(track.title,track.artist) : track.title, 12, TEXT, true);
        title.setMaxLines(2);
        title.setPadding(0, dp(10), 0, dp(3));
        title.setEllipsize(android.text.TextUtils.TruncateAt.END);
        if(BuildConfig.VELORA_STANDALONE) title.setMinLines(2);
        card.addView(title);
        String details = BuildConfig.VELORA_STANDALONE ? veloraSearchArtist(track) : track.artist;
        if (!BuildConfig.VELORA_STANDALONE && track.durationMs > 0) details += (details.isEmpty() ? "" : " · ") + formatDuration(track.durationMs);
        TextView artist = text(details, 11, MUTED, false);
        artist.setMaxLines(1);
        artist.setEllipsize(android.text.TextUtils.TruncateAt.END);
        card.addView(artist);
        int cardWidth = artSize+2*shelfPadding;
        LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(dp(cardWidth), -2);
        cp.setMargins(0, 0, dp(13), 0);
        card.setOnClickListener(v -> handleTrackTap(track, queue));
        card.setLayoutParams(cp);
        return card;
    }

    private void addTrackRows(LinearLayout target, List<MusicTrack> tracks, int limit) {
        addTrackRows(target, tracks, limit, null, false);
    }

    private void addTrackRows(LinearLayout target, List<MusicTrack> tracks, int limit,
                              Map<String, MusicStatsStore.TrackStat> playedStats) {
        addTrackRows(target, tracks, limit, playedStats, false);
    }

    private void addTrackRows(LinearLayout target, List<MusicTrack> tracks, int limit,
                              Map<String, MusicStatsStore.TrackStat> playedStats,
                              boolean includeDiscoveryMetadata) {
        List<MusicTrack> queue = new ArrayList<>();
        for (MusicTrack track : tracks) {
            if (isDisplayableTrack(track)
                    || (includeDiscoveryMetadata && isDiscoveryMetadataTrack(track))) {
                queue.add(track);
            }
        }
        for (int i = 0; i < Math.min(limit, queue.size()); i++) {
            MusicTrack track = queue.get(i);
            LinearLayout item = row();
            item.setGravity(Gravity.CENTER_VERTICAL);
            item.setPadding(dp(9), dp(8), dp(7), dp(8));
            item.setBackground(BuildConfig.VELORA_STANDALONE ? rounded(PANEL,16) : outlined(PANEL, LINE, 15));
            ImageView art = coverView(BuildConfig.VELORA_STANDALONE ? 54 : 50);
            art.setScaleType(ImageView.ScaleType.CENTER_CROP);
            item.addView(art);
            loadArtwork(art, track);
            LinearLayout meta = column();
            meta.setPadding(dp(10), 0, dp(4), 0);
            TextView title = text(BuildConfig.VELORA_STANDALONE ? VeloraDisplayMetadata.title(track.title,track.artist) : track.title, BuildConfig.VELORA_STANDALONE?14:12, TEXT, true);
            title.setMaxLines(BuildConfig.VELORA_STANDALONE?2:1);title.setEllipsize(android.text.TextUtils.TruncateAt.END);
            boolean compactResult = BuildConfig.VELORA_STANDALONE && "search".equals(page);
            String creditedArtist = BuildConfig.VELORA_STANDALONE ? veloraSearchArtist(track) : track.artist;
            String details = creditedArtist;
            if (!compactResult && track.durationMs > 0) details += " · " + formatDuration(track.durationMs);
            VeloraOpenRecording exactCredit = compactResult
                    ? (VeloraServiceLink.looksLikeLink(searchQuery)
                    ? VeloraOpenRecording.forServiceLink(VeloraServiceLink.parse(searchQuery))
                    : VeloraOpenRecording.optedInMatch(true, searchQuery)) : null;
            boolean showOpenAttribution = !track.license.isEmpty()
                    && ((compactResult && (veloraOnlineBrowse || "open".equals(searchScope)
                    || VeloraSearchSource.selection(searchScope) != null || VeloraIncompetech.match(track) != null
                    || (exactCredit != null && exactCredit.matches(track))))
                    || (BuildConfig.VELORA_STANDALONE && "browse".equals(page)
                    && "added".equals(veloraDiscoveryPanel)));
            if (BuildConfig.VELORA_LIRAVA_PREVIEW && AudiusSource.isPublicStream(track)) showOpenAttribution = true;
            if (BuildConfig.VELORA_STANDALONE) showOpenAttribution = false;
            if (showOpenAttribution) details += (details.isEmpty() ? "" : "\n")
                    + track.provider + " · " + track.license;
            if (!compactResult && isDiscoveryMetadataTrack(track)) {
                details += " · metadata saja · ketuk untuk mencari stream";
            }
            MusicStatsStore.TrackStat playedStat = playedStats == null
                    ? null : playedStats.get(track.key());
            if (playedStat != null && playedStat.plays > 0) {
                details += " · " + playedStat.plays + "× Played";
                if (playedStat.listenedMs > 0L) {
                    details += " · " + formatListeningTime(playedStat.listenedMs) + " didengar";
                }
            }
            TextView artist = text(details, BuildConfig.VELORA_STANDALONE?12:10, MUTED, false);
            artist.setMaxLines(showOpenAttribution || isDiscoveryMetadataTrack(track) ? 2 : 1);
            meta.addView(title);
            if (!details.isEmpty()) meta.addView(artist);
            // Track rows stay minimal: artwork, title and artist. Source details live in the Info action.
            item.addView(meta, new LinearLayout.LayoutParams(0, -2, 1));
            TextView more = text("⋮", 22, MUTED, true);
            more.setGravity(Gravity.CENTER);
            item.addView(more, new LinearLayout.LayoutParams(dp(32), dp(42)));
            more.setOnClickListener(v -> showTrackActionsDialog(track));
            if(compactResult){
                item.setTag("velora-track:"+track.key());
                item.setOnClickListener(v->handleTrackTap(track,currentVeloraSearchQueue(track)));
            }else item.setOnClickListener(v -> handleTrackTap(track, queue));
            item.setContentDescription("Lagu: " + (BuildConfig.VELORA_STANDALONE ? VeloraDisplayMetadata.title(track.title,track.artist) : track.title)
                    + (creditedArtist.isEmpty() ? "" : " · Artis: " + creditedArtist)
                    + (isDiscoveryMetadataTrack(track)
                    ? " · metadata katalog, belum tentu dapat diputar" : "")
                    + (showOpenAttribution ? " · Lisensi: " + track.license + " · Sumber: " + track.provider : ""));
            LinearLayout.LayoutParams ip = new LinearLayout.LayoutParams(-1, -2);
            ip.setMargins(0, dp(5), 0, 0);
            target.addView(item, ip);
        }
    }

    private String veloraSearchArtist(MusicTrack track) {
        return VeloraDisplayMetadata.artist(track.artist, track.source, track.provider, track.title, track.license);
    }

    private void addSection(LinearLayout target, String title, String action, Runnable click) {
        LinearLayout head = row();
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.setPadding(0, dp(18), 0, dp(8));
        head.addView(serifText(title, 21, TEXT, false), new LinearLayout.LayoutParams(0, -2, 1));
        TextView more = text(action, 10, accentColor, true);
        head.addView(more);
        if (click != null) more.setOnClickListener(v -> click.run());
        target.addView(head);
    }

    private void addProfileAction(LinearLayout target, String icon, String title, String description, Runnable action) {
        LinearLayout card = row();
        card.setGravity(Gravity.CENTER_VERTICAL);
        card.setPadding(dp(13), dp(13), dp(12), dp(13));
        card.setBackground(rounded(PANEL, 16));
        TextView glyph = text(icon, 22, accentColor, true);
        glyph.setGravity(Gravity.CENTER);
        card.addView(glyph, new LinearLayout.LayoutParams(dp(40), dp(42)));
        LinearLayout meta = column();
        meta.setPadding(dp(8), 0, dp(5), 0);
        meta.addView(text(title, 13, TEXT, true));
        meta.addView(text(description, 10, MUTED, false));
        card.addView(meta, new LinearLayout.LayoutParams(0, -2, 1));
        card.addView(text("›", 24, MUTED, true));
        LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(-1, -2);
        cp.setMargins(0, dp(7), 0, 0);
        target.addView(card, cp);
        card.setOnClickListener(v -> action.run());
    }

    private LinearLayout emptyCard(String message) {
        LinearLayout card = column();
        card.setPadding(dp(15), dp(16), dp(15), dp(16));
        card.setBackground(rounded(PANEL, 15));
        card.addView(text(message, 12, MUTED, false));
        return card;
    }

    private boolean isTrackProviderArtwork(MusicTrack track,String address) {
        if (track == null || address == null || address.isEmpty()) return false;
        if ("audius".equals(track.source)) return AudiusSource.isSafeArtwork(address);
        if (EleMusicSource.SOURCE.equals(track.source)) return EleMusicSource.safeArtwork(address);
        return "openverse".equals(track.source) && track.id.matches("[0-9a-f-]{36}")
                && address.equals("https://api.openverse.org/v1/audio/"+track.id+"/thumb/");
    }

    private MusicTrack veloraWithoutUnlicensedCover(MusicTrack track) {
        if (track.artworkUrl.isEmpty() || isTrackProviderArtwork(track,track.artworkUrl)) return track;
        // A recording's audio license does not separately license a remote cover.
        return new MusicTrack(track.id, track.title, track.artist, track.album, "",
                track.streamUrl, track.source, track.sourceUrl, track.durationMs,
                track.downloadable, track.provider, track.license, track.licenseUrl, track.attribution,track.discoveryEvidence,track.releasedAt);
    }

    private boolean isVeloraAuthorizedSearchAudio(MusicTrack track) {
        if (track != null && EleMusicSource.SOURCE.equals(track.source)) return BuildConfig.VELORA_STANDALONE && !"open".equals(searchScope) && EleMusicSource.safeTrack(track);
        if (BuildConfig.VELORA_LIRAVA_PREVIEW && AudiusSource.isPublicStream(track)) {
            return !"open".equals(searchScope) && isNativePlayableTrack(track);
        }
        if (VeloraIncompetech.SOURCE.equals(track == null ? "" : track.source)) {
            return VeloraIncompetech.match(track) != null;
        }
        if (!isNativePlayableTrack(track) || !OpenverseMusicContract.isOpenCatalogSource(track.source)
                || track.license.isEmpty() || track.attribution.isEmpty()
                || !track.sourceUrl.startsWith("https://")) return false;
        if (OpenverseMusicContract.reusableLicenseUrl(track.licenseUrl).isEmpty()) return false;
        Uri audio = Uri.parse(track.playableUrl());
        String host = audio.getHost();
        String path = audio.getPath() == null ? "" : audio.getPath().toLowerCase(Locale.ROOT);
        return "https".equals(audio.getScheme()) && audio.getUserInfo() == null
                && (audio.getPort() < 0 || audio.getPort() == 443) && host != null
                && !host.toLowerCase(Locale.ROOT).contains("preview")
                && !path.matches(".*/(?:preview|previews|sample|samples|clip|clips|snippet|snippets)(?:/|[.].*|$).*");
    }

    private List<MusicTrack> filterLocal(String query) {
        List<MusicTrack> result = new ArrayList<>();
        VeloraSearchEdition.Search edition = VeloraSearchEdition.parse(query);
        for (MusicTrack t : library) {
            if (!isDisplayableTrack(t) || !("local".equals(t.source) || "offline".equals(t.source))) continue;
            if (BuildConfig.VELORA_STANDALONE) {
                Uri address = Uri.parse(t.playableUrl());
                if ("file".equals(address.getScheme()) && (address.getPath() == null
                        || !new File(address.getPath()).isFile())) continue;
            }
            if (deviceTitleScore(edition, query, t) >= 0) result.add(t);
        }
        result.sort((a, b) -> Integer.compare(deviceTitleScore(edition, query, b), deviceTitleScore(edition, query, a)));
        return result;
    }

    private int deviceTitleScore(VeloraSearchEdition.Search edition, String query, MusicTrack track) {
        return BuildConfig.VELORA_STANDALONE ? VeloraSearchEdition.scoreTrack(edition, query, track)
                : MusicSearchRelevance.score(query, track.title, track.artist);
    }

    private boolean isNativePlayableTrack(MusicTrack track) {
        if (track == null) return false;
        String source = track.source == null ? "" : track.source;
        if (DogmazicSource.SOURCE.equals(source)) return BuildConfig.VELORA_STANDALONE && DogmazicSource.safeTrack(track);
        if (EleMusicSource.SOURCE.equals(source)) return BuildConfig.VELORA_STANDALONE && EleMusicSource.safeTrack(track);
        if (VeloraLiravaRadio.SOURCE.equals(source)) return BuildConfig.VELORA_LIRAVA_PREVIEW && VeloraLiravaRadio.matches(track);
        if (VeloraIncompetech.SOURCE.equals(source)) {
            return BuildConfig.VELORA_STANDALONE && VeloraIncompetech.match(track) != null;
        }
        if (BuildConfig.VELORA_STANDALONE && "audius".equals(source)
                && OpenverseMusicContract.reusableLicenseUrl(track.licenseUrl).isEmpty()
                && !(BuildConfig.VELORA_LIRAVA_PREVIEW && AudiusSource.isPublicStream(track))) return false;
        if (BuildConfig.VELORA_STANDALONE && !"local".equals(source) && !"offline".equals(source)
                && (VeloraFullTrackPolicy.isClip(track.title)
                || ("audius".equals(source) && VeloraFullTrackPolicy.isUnreliableUpload(track.title,track.artist)))) return false;
        boolean supportedSource = "local".equals(source) || "offline".equals(source)
                || "url".equals(source) || "audius".equals(source) || "funkwhale".equals(source)
                || "jamendo".equals(source) || "ccmixter".equals(source)
                || "openverse".equals(source)
                || "internet_archive".equals(source) || "wikimedia_commons".equals(source)
                || "podcast".equals(source);
        if (!supportedSource) return false;
        String address = track.playableUrl();
        if (address == null || address.trim().isEmpty()) return false;
        try {
            Uri uri = Uri.parse(address.trim());
            String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
            if ("local".equals(source) || "offline".equals(source)) {
                return "content".equals(scheme) || "file".equals(scheme);
            }
            return "https".equals(scheme) && uri.getHost() != null;
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean isDiscoveryMetadataTrack(MusicTrack track) {
        if (track == null) return false;
        return "apple_catalog".equals(track.source) || "shazam_chart".equals(track.source);
    }

    private boolean hasDiscoveryMetadataTracks(List<MusicTrack> tracks) {
        if (tracks == null) return false;
        for (MusicTrack track : tracks) {
            if (isDiscoveryMetadataTrack(track)) return true;
        }
        return false;
    }

    private boolean isDisplayableTrack(MusicTrack track) {
        // Search results represent audio with a direct, supported in-app playback URL.
        return isNativePlayableTrack(track);
    }

    private void handleTrackTap(MusicTrack track, List<MusicTrack> queue) {
        if (track == null) return;
        Log.i(TAG, "Track row tapped source=" + track.source + " key=" + track.key()
                + " nativePlayable=" + isNativePlayableTrack(track)
                + " controllerReady=" + (controller != null));
        if ("apple_catalog".equals(track.source)) {
            showAppleCatalogActions(track);
        } else if ("shazam_chart".equals(track.source)) {
            resolveShazamChartTrack(track);
        } else if (isNativePlayableTrack(track)) {
            playTrack(track, queue);
        } else {
            toast(ProviderPlaybackRegistry.playbackRequirement(track.source));
        }
    }

    private void cancelLiravaResolve() {
        liravaResolveGeneration++;
        if (liravaResolveTask != null) { liravaResolveTask.cancel(true); liravaResolveTask = null; }
        if (liravaResolveDialog != null) { liravaResolveDialog.dismiss(); liravaResolveDialog = null; }
    }

    private void resolveLiravaAndPlay(MusicTrack reference) {
        if (reference == null || activityDestroyed || liravaResolveIo.isShutdown()) return;
        cancelLiravaResolve();
        final int generation = liravaResolveGeneration;
        if (reference.durationMs <= 0) {
            toast("Durasi rekaman belum diketahui. Cari judul lagu untuk mencocokkan rekaman.");
            return;
        }
        // Existing verified matches can play immediately, without reopening a provider app.
        for (MusicTrack candidate : searchResults) {
            if (VeloraCatalogueMatch.sameRecordingMetadata(reference, candidate)
                    && isVeloraAuthorizedSearchAudio(candidate)) {
                playTrack(candidate, searchResults);
                return;
            }
        }
        liravaResolveDialog = new AlertDialog.Builder(this)
                .setTitle("Menyiapkan pemutaran Velora")
                .setMessage(reference.title + " — " + reference.artist
                        + "\n\nMemeriksa sumber audio penuh. Lagu tidak akan diganti dengan versi lain.")
                .setNegativeButton("Batal", (dialog, which) -> cancelLiravaResolve()).create();
        liravaResolveDialog.setOnCancelListener(dialog -> cancelLiravaResolve());
        liravaResolveDialog.show();
        liravaResolveTask = liravaResolveIo.submit(() -> {
            MusicTrack found = null;
            try {
                found = VeloraNativeResolver.resolve(reference, this::isVeloraAuthorizedSearchAudio);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                return;
            } catch (Exception error) {
                Log.w(TAG, "Native catalogue resolution failed", error);
            }
            final MusicTrack result = found;
            if (Thread.currentThread().isInterrupted()) return;
            main.post(() -> {
                if (activityDestroyed || isFinishing() || isDestroyed()
                        || generation != liravaResolveGeneration) return;
                cancelLiravaResolve();
                if (result != null && isVeloraAuthorizedSearchAudio(result)) {
                    MusicTrack credited = veloraWithoutUnlicensedCover(result);
                    trackIndex.put(credited.key(), credited);
                    if ("search".equals(page) && searchResults.stream().noneMatch(t -> t.key().equals(credited.key()))) {
                        searchResults.add(credited);
                    }
                    playTrack(credited, Collections.singletonList(credited));
                } else {
                    new AlertDialog.Builder(this).setTitle("Stream belum tersedia")
                        .setMessage("Belum ditemukan audio penuh yang cocok untuk " + reference.title
                                + " dari provider Velora saat ini. Tidak ada preview, rekaman pengganti, atau aplikasi lain yang dibuka.")
                        .setPositiveButton("Tutup", null)
                        .setNeutralButton("Coba lagi", (dialog, which) -> resolveLiravaAndPlay(reference)).show();
                }
            });
        });
    }

    private void showAppleCatalogActions(MusicTrack track) {
        if (track == null) return;
        // Resolve the metadata entry against authorized native streams; never launch the Apple Music app or site.
        resolveShazamChartTrack(track);
    }

    private void resolveShazamChartTrack(MusicTrack chartTrack) {
        if (chartTrack == null) return;
        if (BuildConfig.VELORA_LIRAVA_PREVIEW) { resolveLiravaAndPlay(chartTrack); return; }
        toast("Mencari stream audio yang cocok di dalam Auralys…");
        io.execute(() -> {
            MusicTrack selected = null;
            List<String> queries = new ArrayList<>();
            String exactQuery = (chartTrack.title + " " + chartTrack.artist).trim();
            if (!exactQuery.isEmpty()) queries.add(exactQuery);
            String titleOnly = chartTrack.title == null ? "" : chartTrack.title.trim();
            if (!titleOnly.isEmpty() && !titleOnly.equalsIgnoreCase(exactQuery)) {
                queries.add(titleOnly);
            }

            for (String query : queries) {
                if (selected != null) break;
                try {
                    List<MusicTrack> candidates = fetchAudius(
                            "/tracks/search?query=" + Uri.encode(query)
                                    + "&limit=30&sort_method=relevant");
                    MusicTrack match = findSameTitleAudiusTrack(chartTrack, candidates);
                    if (match != null && MusicAudioUrlVerifier.isAccessible(match)) selected = match;
                } catch (Exception error) {
                    Log.w(TAG, "Audius chart match unavailable.", error);
                }
            }
            for (String query : queries) {
                if (selected != null) break;
                try {
                    MusicTrack match = findSameTitleOpenverseTrack(
                            chartTrack, OpenverseSource.search(query, 20));
                    if (match != null && MusicAudioUrlVerifier.isAccessible(match)) selected = match;
                } catch (Exception error) {
                    Log.w(TAG, "Openverse chart match unavailable.", error);
                }
            }
            for (String query : queries) {
                if (selected != null) break;
                try {
                    MusicTrack match = findSameTitleArchiveTrack(
                            chartTrack, ArchiveSource.search(query, 12));
                    if (match != null && MusicAudioUrlVerifier.isAccessible(match)) selected = match;
                } catch (Exception error) {
                    Log.w(TAG, "Internet Archive chart match unavailable.", error);
                }
            }
            for (String query : queries) {
                if (selected != null) break;
                try {
                    MusicTrack match = findSameTitleCommonsTrack(
                            chartTrack, WikimediaSource.search(query, 12));
                    if (match != null && MusicAudioUrlVerifier.isAccessible(match)) selected = match;
                } catch (Exception error) {
                    Log.w(TAG, "Wikimedia chart match unavailable.", error);
                }
            }
            MusicTrack playable = selected;
            main.post(() -> {
                if (activityDestroyed || isFinishing() || isDestroyed()) return;
                if (playable != null && isNativePlayableTrack(playable)) {
                    trackIndex.put(playable.key(), playable);
                    playTrack(playable, Collections.singletonList(playable));
                } else {
                    toast("Stream audio yang sah untuk lagu ini belum ditemukan di sumber Auralys. Lagu tidak diputar dan tidak ada pengalihan ke aplikasi atau website lain.");
                }
            });
        });
    }

    private void loadShazamCharts() {
        toast("Memuat chart musik Indonesia…");
        io.execute(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try {
                tracks.addAll(ShazamSource.discoverCharts(50));
            } catch (Exception error) {
                Log.w(TAG, "Shazam charts unavailable.", error);
            }
            List<MusicTrack> result = tracks;
            main.post(() -> {
                collectionTracks.clear();
                collectionTracks.addAll(result);
                for (MusicTrack track : result) trackIndex.put(track.key(), track);
                selectedCollectionTitle = result.isEmpty()
                        ? "Chart Indonesia"
                        : "Chart Indonesia · katalog metadata";
                showPage("search");
                if (result.isEmpty()) toast("Shazam Charts belum dapat dimuat. Coba lagi nanti.");
            });
        });
    }

    private void loadTrending() {
        trending.clear();
        veloraHomePinnedOrder.clear();
        indonesiaCharts.clear();
        djMixes.clear();
        trendingLoadComplete = false;
        indonesiaChartsLoadComplete = false;
        djMixesLoadComplete = false;
        AtomicInteger completedTrendingSources = new AtomicInteger(0);
        if(BuildConfig.VELORA_STANDALONE) {
            io.execute(()->{
                List<MusicTrack> seeds=new ArrayList<>();
                for(VeloraOpenRecording recording:new VeloraOpenRecording[]{
                        VeloraOpenRecording.HUJAN_KURNIA,VeloraOpenRecording.MY_INDONESIA,VeloraOpenRecording.NIGHT_DANCING}) {
                    try { seeds.addAll(recording.load()); }
                    catch(Exception unavailable) { Log.w(TAG,"Editorial recording unavailable.",unavailable); }
                }
                publishTrending(seeds,completedTrendingSources);
            });
        }
        AtomicInteger completedDjSources = new AtomicInteger(0);

        // The "Populer" shelf is strictly native-playable. Metadata-only Apple/YouTube
        // catalogue results are intentionally excluded instead of being mislabeled as playable.
        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            try { result.addAll(fetchAudius("/tracks/trending?limit="+(BuildConfig.VELORA_STANDALONE?12:30))); }
            catch (Exception error) { Log.w(TAG, "Audius trending audio unavailable.", error); }
            publishTrending(result, completedTrendingSources);
        });
        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            try { result.addAll(MusicCatalogRepository.searchIndexedJamendo("indonesia")); }
            catch (Exception error) { Log.w(TAG, "Jamendo Indonesia discovery unavailable.", error); }
            try { result.addAll(OpenverseSource.search("popular music", 18)); }
            catch (Exception error) { Log.w(TAG, "Openverse popular music unavailable.", error); }
            publishTrending(result, completedTrendingSources);
        });
        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            try { result.addAll(ArchiveSource.search("popular music", 10)); }
            catch (Exception error) { Log.w(TAG, "Internet Archive popular music unavailable.", error); }
            try { result.addAll(WikimediaSource.search("electronic music", 8)); }
            catch (Exception error) { Log.w(TAG, "Wikimedia popular music unavailable.", error); }
            String[] indonesiaQueries = {"lagu Indonesia viral", "pop Indonesia", "dangdut koplo",
                    "sholawat Indonesia", "campursari", "lagu TikTok Indonesia",
                    "pop Sunda", "tarling Cirebon", "keroncong Indonesia", "gamelan Jawa"};
            for (String query : indonesiaQueries) {
                try {
                    result.addAll(fetchAudius("/tracks/search?query=" + Uri.encode(query)
                            + "&limit=24&sort_method=relevant"));
                } catch (Exception error) {
                    Log.w(TAG, "Audius Indonesia discovery unavailable: " + query, error);
                }
            }
            publishTrending(result, completedTrendingSources);
        });

        // Search multiple DJ sub-genres instead of relying on only two broad queries.
        // Three independent batches keep the requests parallel without flooding Audius.
        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            String[] queries = {"DJ remix", "DJ mix", "DJ set", "DJ mashup",
                    "DJ Indonesia remix", "DJ TikTok viral Indonesia", "DJ jedag jedug"};
            for (String query : queries) {
                try {
                    result.addAll(fetchAudius("/tracks/search?query=" + Uri.encode(query)
                            + "&limit=40&sort_method=relevant"));
                } catch (Exception error) {
                    Log.w(TAG, "Audius DJ catalogue query failed: " + query, error);
                }
            }
            publishDjMixes(result, completedDjSources);
        });
        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            String[] queries = {"dangdut remix", "dangdut koplo remix", "funkot remix",
                    "breakbeat DJ mix", "bass boosted DJ remix", "DJ Jawa remix",
                    "DJ Minang remix", "DJ Batak remix", "DJ Sunda remix",
                    "sholawat viral remix", "campursari remix"};
            for (String query : queries) {
                try {
                    result.addAll(fetchAudius("/tracks/search?query=" + Uri.encode(query)
                            + "&limit=40&sort_method=relevant"));
                } catch (Exception error) {
                    Log.w(TAG, "Audius regional remix query failed: " + query, error);
                }
            }
            publishDjMixes(result, completedDjSources);
        });
        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            String[] queries = {"nightcore remix", "slowed reverb remix", "sped up remix",
                    "phonk remix", "EDM house techno trance DJ mix",
                    "pop Indonesia remix", "lagu TikTok viral remix",
                    "afrobeats remix", "amapiano remix", "reggaeton remix",
                    "brazilian funk remix", "thai pop remix", "k pop remix", "j pop remix",
                    "arabic pop remix", "bollywood remix", "french house remix"};
            for (String query : queries) {
                try {
                    for (MusicTrack candidate : fetchAudius("/tracks/search?query=" + Uri.encode(query)
                            + "&limit=40&sort_method=relevant")) {
                        VeloraSearchEdition.Search edition = VeloraSearchEdition.parse(query);
                        if (MusicSearchRelevance.isEvidencePreset(query)
                                ? VeloraSearchEdition.score(edition, query, candidate.title, candidate.artist) >= 0
                                : !VeloraFullTrackPolicy.isClip(candidate.title)
                                  && VeloraSearchEdition.score(VeloraSearchEdition.parse("DJ"), "DJ", candidate.title, candidate.artist) >= 0)
                            result.add(candidate);
                    }
                } catch (Exception error) {
                    Log.w(TAG, "Audius electronic remix query failed: " + query, error);
                }
            }
            publishDjMixes(result, completedDjSources);
        });
        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            try { result.addAll(MusicCatalogRepository.searchIndexedJamendo("dance remix")); }
            catch (Exception error) { Log.w(TAG, "Jamendo DJ catalogue unavailable.", error); }
            String[] queries = {"DJ remix", "electronic dance music", "funkot remix", "nightcore",
                    "dangdut koplo", "sholawat remix", "campursari"};
            for (String query : queries) {
                try { result.addAll(OpenverseSource.search(query, 20)); }
                catch (Exception error) {
                    Log.w(TAG, "Openverse DJ/remix query failed: " + query, error);
                }
            }
            publishDjMixes(result, completedDjSources);
        });
        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            try { result.addAll(ArchiveSource.search("DJ remix", 10)); }
            catch (Exception error) { Log.w(TAG, "Internet Archive DJ remix unavailable.", error); }
            try { result.addAll(ArchiveSource.search("electronic dance music", 10)); }
            catch (Exception error) { Log.w(TAG, "Internet Archive EDM unavailable.", error); }
            try { result.addAll(ArchiveSource.search("dangdut koplo", 10)); }
            catch (Exception error) { Log.w(TAG, "Internet Archive dangdut koplo unavailable.", error); }
            try { result.addAll(WikimediaSource.search("DJ mix electronic music", 20)); }
            catch (Exception error) { Log.w(TAG, "Wikimedia DJ mix unavailable.", error); }
            try { result.addAll(WikimediaSource.search("funkot remix", 20)); }
            catch (Exception error) { Log.w(TAG, "Wikimedia funkot remix unavailable.", error); }
            publishDjMixes(result, completedDjSources);
        });
        // Surface Indonesia's actual chart metadata on Home; tapping still resolves only a legal stream.
        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            try { result.addAll(ShazamSource.discoverCharts(50)); }
            catch (Exception error) { Log.w(TAG, "Indonesia chart discovery unavailable.", error); }
            publishIndonesiaCharts(result);
        });
    }

    private void publishTrending(List<MusicTrack> incoming, AtomicInteger completedSources) {
        List<MusicTrack> verifiedIncoming = MusicAudioUrlVerifier.filterVerified(incoming);
        main.post(() -> {
            if (activityDestroyed || isFinishing() || isDestroyed()) return;
            if (verifiedIncoming != null) for (MusicTrack track : verifiedIncoming) {
                if (!isNativePlayableTrack(track)) continue;
                boolean exists = false;
                for (MusicTrack current : trending) if (current.key().equals(track.key())) { exists = true; break; }
                if (!exists) trending.add(track);
                trackIndex.put(track.key(), track);
            }
            if (completedSources.incrementAndGet() >= (BuildConfig.VELORA_STANDALONE ? 4 : 3)) trendingLoadComplete = true;
            if ("home".equals(page) || "browse".equals(page)) refreshCurrentPagePreservingScroll();
        });
    }

    private void publishIndonesiaCharts(List<MusicTrack> incoming) {
        main.post(() -> {
            if (activityDestroyed || isFinishing() || isDestroyed()) return;
            indonesiaCharts.clear();
            if (incoming != null) {
                for (MusicTrack track : incoming) {
                    if (track == null || !"shazam_chart".equals(track.source)) continue;
                    boolean exists = false;
                    for (MusicTrack current : indonesiaCharts) {
                        if (current.key().equals(track.key())) { exists = true; break; }
                    }
                    if (!exists && indonesiaCharts.size() < 50) indonesiaCharts.add(track);
                    trackIndex.put(track.key(), track);
                }
            }
            indonesiaChartsLoadComplete = true;
            if ("home".equals(page) || "browse".equals(page)) refreshCurrentPagePreservingScroll();
        });
    }

    private void publishDjMixes(List<MusicTrack> incoming, AtomicInteger completedSources) {
        List<MusicTrack> verifiedIncoming = MusicAudioUrlVerifier.filterVerified(incoming);
        main.post(() -> {
            if (activityDestroyed || isFinishing() || isDestroyed()) return;
            if (verifiedIncoming != null) for (MusicTrack track : verifiedIncoming) {
                if (!isNativePlayableTrack(track)) continue;
                if (BuildConfig.VELORA_STANDALONE && VeloraSearchEdition.score(
                        VeloraSearchEdition.parse("DJ"), "DJ", track.title, track.artist) < 0) continue;
                boolean exists = false;
                for (MusicTrack current : djMixes) if (current.key().equals(track.key())) { exists = true; break; }
                if (!exists && djMixes.size() < 300) djMixes.add(track);
                trackIndex.put(track.key(), track);
            }
            Collections.sort(djMixes, (left, right) ->
                    Integer.compare(playbackPriority(left), playbackPriority(right)));
            if (completedSources.incrementAndGet() >= 5) djMixesLoadComplete = true;
            if ("home".equals(page) || "browse".equals(page)) refreshCurrentPagePreservingScroll();
        });
    }

    private void searchAllSources(String query) {
        searchAllSources(query, false);
    }

    private void searchAllSources(String query, boolean discoveryMode) {
        if (query == null || query.trim().isEmpty()) return;
        cancelSearchTasks();
        veloraCatalogContinuation.clear();
        veloraCommonsNextPage = null;
        veloraCommonsCursorInvalidated = false;
        clearVeloraOnlineBrowse();
        // A new query must honor the chosen device/online/provider scope.
        final boolean foundPreset = BuildConfig.VELORA_STANDALONE && (MusicSearchRelevance.isEvidencePreset(query)||VeloraReleaseFeed.isLatestQuery(query));
        searchDiscoveryMode = discoveryMode || foundPreset;
        selectedCollectionTitle = "";
        collectionTracks.clear();
        searchResults.clear();
        collectionResults.clear();
        searchResultsAutoScrolled = false;
        searchLoading = true;
        veloraSearchCompleted=0;veloraSearchExpected=0;
        if (BuildConfig.VELORA_STANDALONE) {
            veloraSearchStartedAtMs = android.os.SystemClock.elapsedRealtime();
        }
        String normalizedQuery = query.trim();
        boolean isServiceLink = BuildConfig.VELORA_STANDALONE
                && VeloraServiceLink.looksLikeLink(normalizedQuery);
        String providerQuery = foundPreset ? MusicSearchRelevance.providerQuery(normalizedQuery) : normalizedQuery;
        if (saveSearchHistory && !isServiceLink) {
            searchHistory.removeIf(item -> item.equalsIgnoreCase(normalizedQuery));
            searchHistory.add(0, normalizedQuery);
            while (searchHistory.size() > 10) searchHistory.remove(searchHistory.size() - 1);
            persistStore();
        }
        final int requestId = ++searchGeneration;
        final String sourceFilter = openverseSourceFilter;
        final int[] completedSources = {0};
        if (BuildConfig.VELORA_STANDALONE) resetVeloraSearchAvailability();
        if ("search".equals(page)) {
            if(BuildConfig.VELORA_STANDALONE&&activeVeloraSearchResultHost!=null&&activeVeloraSearchInput!=null
                    &&activeVeloraSearchInput.isAttachedToWindow()&&normalizedQuery.equals(activeVeloraSearchInput.getText().toString().trim()))
                refreshVeloraSearchResultRegion();
            else showPage("search");
        }
        if(BuildConfig.VELORA_STANDALONE) scheduleVeloraSearchDeadline(requestId);
        if (BuildConfig.VELORA_STANDALONE && ("local".equals(searchScope) || !VeloraNetworkTest.hasConnection(this))) {
            searchLoading = false;
            if ("search".equals(page)) refreshCurrentPagePreservingScroll();
            return;
        }
        final VeloraServiceLink serviceLink = isServiceLink ? VeloraServiceLink.parse(normalizedQuery) : null;
        final VeloraOpenRecording openRecording = isServiceLink
                ? VeloraOpenRecording.forServiceLink(serviceLink)
                : VeloraOpenRecording.optedInMatch(BuildConfig.VELORA_STANDALONE, normalizedQuery);
        final ProviderPlaybackRegistry.ProviderInfo selectedSource = BuildConfig.VELORA_STANDALONE
                ? VeloraSearchSource.selection(searchScope) : null;
        if (isServiceLink && openRecording == null) {
            searchLoading = false;
            if (serviceLink == null) {
                veloraServiceLinkStatus = "Tautan ini tidak didukung. Tidak ada tautan yang dibuka.";
            } else if (selectedSource != null && serviceLink.referenceOnly()) {
                veloraServiceLinkStatus = "Tautan referensi tidak termasuk sumber " + selectedSource.name + " yang dipilih.";
            } else if (serviceLink.referenceOnly()) {
                veloraServiceLinkStatus = serviceLink.provider.displayName + " · ID " + serviceLink.id
                        + " · Referensi saja, tanpa pemutaran di Velora.";
            } else {
                veloraServiceLinkStatus = serviceLink.provider.displayName
                        + " · Rekaman ini belum terverifikasi untuk diputar di Velora.";
            }
            if ("search".equals(page)) refreshCurrentPagePreservingScroll();
            return;
        }
        if (BuildConfig.VELORA_STANDALONE && !isServiceLink) {
            if(VeloraReleaseFeed.isLatestQuery(normalizedQuery)
                    && (selectedSource==null||"audius".equals(selectedSource.id))) {
                String[] feeds={VeloraReleaseFeed.path(0),VeloraReleaseFeed.path(1),"/tracks/trending?limit=12&time=week"};
                for(String feed:feeds)submitVeloraPlayableSource(requestId,normalizedQuery,true,completedSources,feeds.length,
                        ()->VeloraReleaseFeed.merge(Collections.emptyList(),fetchAudius(feed),System.currentTimeMillis()));
                return;
            }
            if (selectedSource != null) {
                submitVeloraPlayableSource(requestId, normalizedQuery, searchDiscoveryMode,
                        completedSources, 1, () -> VeloraSearchSource.search(selectedSource.id, providerQuery));
                return;
            }
            veloraSearchAutoPages=2;
            veloraCatalogContinuation.open(requestId, normalizedQuery, providerQuery, searchScope);
            searchVeloraPlayableSources(requestId, normalizedQuery, providerQuery, discoveryMode,
                    openRecording, VeloraIncompetech.exactTitle(normalizedQuery), completedSources);
            return;
        }
        VeloraSearchSource.Request sourceRequest = VeloraSearchSource.plan(
                BuildConfig.VELORA_STANDALONE ? searchScope : "", openRecording);
        if (sourceRequest == VeloraSearchSource.Request.NO_MATCH) {
            searchLoading = false;
            if (isServiceLink) {
                veloraServiceLinkStatus = "Tautan ini bukan rekaman dari sumber " + selectedSource.name + " yang dipilih.";
            }
            if ("search".equals(page)) refreshCurrentPagePreservingScroll();
            return;
        }
        if (sourceRequest == VeloraSearchSource.Request.SINGLE_PROVIDER_SEARCH) {
            searchTasks.add(searchIo.submit(() -> {
                List<MusicTrack> tracks = new ArrayList<>();
                boolean sourceFailed = false;
                try { tracks.addAll(VeloraSearchSource.search(selectedSource.id, providerQuery)); }
                catch (InterruptedException cancelled) { Thread.currentThread().interrupt(); return; }
                catch (Exception error) { sourceFailed = true; Log.w(TAG, "Selected licensed audio source unavailable: " + selectedSource.id, error); }
                if (!Thread.currentThread().isInterrupted()) {
                    publishSearchResults(requestId, normalizedQuery, false, tracks, completedSources, sourceFailed, 1);
                }
            }));
            return;
        }
        if (openRecording != null) {
            if (isServiceLink) veloraServiceLinkStatus = "Audio rekaman terverifikasi belum bisa diperiksa saat ini.";
            searchTasks.add(searchIo.submit(() -> {
                List<MusicTrack> tracks = new ArrayList<>();
                boolean sourceFailed = false;
                try { tracks.addAll(openRecording.load(!isServiceLink)); }
                catch (InterruptedException cancelled) { Thread.currentThread().interrupt(); return; }
                catch (Exception error) { sourceFailed = true; Log.w(TAG, "Exact open recording source unavailable.", error); }
                if (!Thread.currentThread().isInterrupted()) {
                    publishSearchResults(requestId, openRecording.title, false, tracks,
                            completedSources, sourceFailed, 1, isServiceLink);
                }
            }));
            return;
        }
        toast("Mencari audio yang bisa diputar dan versi DJ/remix…");

        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            boolean sourceFailed = false;
            try { tracks.addAll(MusicCatalogRepository.searchAudius(providerQuery)); }
            catch (Exception error) { sourceFailed = true; Log.w(TAG, "Audius search failed.", error); }
            publishSearchResults(requestId, normalizedQuery, discoveryMode, tracks, completedSources, sourceFailed);
        }));
        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            boolean sourceFailed = false;
            try { tracks.addAll(MusicCatalogRepository.searchOpenverse(providerQuery, sourceFilter)); }
            catch (Exception error) { sourceFailed = true; Log.w(TAG, "Openverse audio search failed.", error); }
            publishSearchResults(requestId, normalizedQuery, discoveryMode, tracks, completedSources, sourceFailed);
        }));
        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            boolean sourceFailed = false;
            try { tracks.addAll(MusicCatalogRepository.searchInternetArchive(providerQuery)); }
            catch (Exception error) { sourceFailed = true; Log.w(TAG, "Internet Archive licensed audio search failed.", error); }
            publishSearchResults(requestId, normalizedQuery, discoveryMode, tracks, completedSources, sourceFailed);
        }));
        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            boolean sourceFailed = false;
            try { tracks.addAll(MusicCatalogRepository.searchWikimedia(providerQuery)); }
            catch (Exception error) { sourceFailed = true; Log.w(TAG, "Wikimedia Commons audio search failed.", error); }
            publishSearchResults(requestId, normalizedQuery, discoveryMode, tracks, completedSources, sourceFailed);
        }));
        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            boolean sourceFailed = false;
            try { tracks.addAll(MusicCatalogRepository.searchFunkwhale(providerQuery)); }
            catch (Exception error) { sourceFailed = true; Log.w(TAG, "Funkwhale audio search failed.", error); }
            publishSearchResults(requestId, normalizedQuery, discoveryMode, tracks, completedSources, sourceFailed);
        }));
        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            boolean sourceFailed = false;
            try { tracks.addAll(MusicCatalogRepository.searchCcMixter(providerQuery)); }
            catch (Exception error) { sourceFailed = true; Log.w(TAG, "ccMixter audio search failed.", error); }
            publishSearchResults(requestId, normalizedQuery, discoveryMode, tracks, completedSources, sourceFailed);
        }));
        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            boolean sourceFailed = false;
            try { tracks.addAll(MusicCatalogRepository.searchJamendo(providerQuery)); }
            catch (Exception error) { sourceFailed = true; Log.w(TAG, "Jamendo audio search failed.", error); }
            publishSearchResults(requestId, normalizedQuery, discoveryMode, tracks, completedSources, sourceFailed);
        }));
        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            boolean sourceFailed = false;
            try { tracks.addAll(MusicCatalogRepository.searchRelatedRemixes(providerQuery)); }
            catch (Exception error) { sourceFailed = true; Log.w(TAG, "Related DJ/remix discovery failed.", error); }
            publishSearchResults(requestId, normalizedQuery, discoveryMode, tracks, completedSources, sourceFailed);
        }));
    }

    private void searchVeloraPlayableSources(int requestId, String query, String providerQuery,
                                             boolean discoveryMode, VeloraOpenRecording exact,
                                             VeloraIncompetech exactCreator, int[] completed) {
        final boolean jamendoConfigured = JamendoSource.isConfigured();
        final boolean referenceSearch = BuildConfig.VELORA_LIRAVA_PREVIEW && !discoveryMode
                && !MusicSearchRelevance.isEvidencePreset(query) && !"open".equals(searchScope);
        final boolean remixVariants = MusicSearchRelevance.requestsRemix(query);
        final boolean allowFm = !"open".equals(searchScope);
        final boolean alternateSearch=MusicCatalogRepository.canSearchAlternates(query);
        final boolean directArtistSearch = MusicCatalogRepository.canSearchCreator(providerQuery);
        final int expected = 9 + (directArtistSearch ? 1 : 0) + (allowFm ? 1 : 0) + (remixVariants ? 1 : 0) + (alternateSearch?1:0) + (jamendoConfigured ? 1 : 0)
                + (exact != null ? 1 : 0) + (exactCreator != null ? 1 : 0) + (referenceSearch ? 1 : 0);
        final String firstRequestScope = searchScope;
        submitVeloraPlayableSource(requestId,query,discoveryMode,completed,expected,()->ArchiveNetlabelIndex.search(query));
        if (directArtistSearch) submitVeloraPlayableSource(requestId, query, discoveryMode, completed, expected,
                () -> MusicCatalogRepository.searchAudiusDirectFirstPage(providerQuery));
        submitVeloraPlayableSource(requestId, query, discoveryMode, completed, expected,
                () -> loadVeloraAudiusPage(requestId, query, firstRequestScope, providerQuery, 1, null));
        if (referenceSearch) submitLiravaCatalogueSearch(requestId, query, completed, expected);
        if (alternateSearch) submitVeloraPlayableSource(requestId,query,false,completed,expected,
                ()->MusicCatalogRepository.searchLicensedAlternates(query));
        submitVeloraPlayableSource(requestId, query, discoveryMode, completed, expected,
                () -> MusicCatalogRepository.searchOpenverse(providerQuery, ""));
        submitVeloraPlayableSource(requestId, query, discoveryMode, completed, expected,
                () -> MusicCatalogRepository.searchIndexedJamendo(providerQuery));
        submitVeloraPlayableSource(requestId, query, discoveryMode, completed, expected,
                () -> MusicCatalogRepository.searchInternetArchive(providerQuery));
        final String requestScope = searchScope;
        submitVeloraPlayableSource(requestId, query, discoveryMode, completed, expected, () -> {
            MusicCatalogRepository.WikimediaPage first = MusicCatalogRepository.searchWikimediaFirstPage(providerQuery);
            if (first.next != null && !Thread.currentThread().isInterrupted()) main.post(() -> {
                if (!activityDestroyed && !veloraCommonsCursorInvalidated
                        && veloraCatalogContinuation.available(requestId, searchQuery,
                        activeVeloraSearchInput == null ? searchQuery : activeVeloraSearchInput.getText().toString(),
                        requestScope) && requestId == searchGeneration && requestScope.equals(searchScope)) {
                    veloraCommonsNextPage = first.next;
                }
            });
            return first.tracks;
        });
        submitVeloraPlayableSource(requestId, query, discoveryMode, completed, expected,
                () -> MusicCatalogRepository.searchCcMixter(providerQuery));
        submitVeloraPlayableSource(requestId, query, discoveryMode, completed, expected,
                () -> MusicCatalogRepository.searchFunkwhale(providerQuery));
        submitVeloraPlayableSource(requestId, query, discoveryMode, completed, expected,
                () -> DogmazicSource.search(query));
        if (allowFm) submitVeloraPlayableSource(requestId, query, discoveryMode, completed, expected,
                () -> EleMusicSource.search(query));
        if (remixVariants) submitVeloraPlayableSource(requestId, query, false, completed, expected,
                () -> MusicCatalogRepository.searchRelatedRemixes(query));
        if (jamendoConfigured) submitVeloraPlayableSource(requestId, query, discoveryMode, completed, expected,
                () -> MusicCatalogRepository.searchJamendo(providerQuery));
        if (exact != null) submitVeloraPlayableSource(requestId, exact.title, false, completed, expected, exact::load);
        if (exactCreator != null) submitVeloraPlayableSource(requestId, query, false, completed, expected, exactCreator::load);
    }

    private void submitLiravaCatalogueSearch(int requestId, String query, int[] completed, int expected) {
        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> matches = new ArrayList<>();
            List<MusicTrack> resolved = new ArrayList<>();
            boolean failed = false;
            try {
                VeloraSearchEdition.Search edition = VeloraSearchEdition.parse(query);
                for (MusicTrack candidate : MusicCatalogRepository.searchAppleCatalog(query)) {
                    if (candidate != null && VeloraSearchEdition.score(edition, query, candidate.title, candidate.artist) >= 0)
                        matches.add(candidate);
                }
                matches.sort((left, right) -> Integer.compare(
                        VeloraSearchEdition.score(edition, query, right.title, right.artist),
                        VeloraSearchEdition.score(edition, query, left.title, left.artist)));
                if (matches.size() > 12) matches.subList(12, matches.size()).clear();
                if (Thread.currentThread().isInterrupted()) return;
                main.post(() -> {
                    if (activityDestroyed || requestId != searchGeneration) return;
                    liravaCatalogueReferences.clear();
                    liravaCatalogueReferences.addAll(matches);
                    if ("search".equals(page)) {
                        if (shouldDeferVeloraSearchRender()) veloraSearchRenderDeferred = true;
                        else refreshCurrentPagePreservingScroll();
                    }
                });
                // Use the catalogue credit to refine the official Audius query.
                // Never enqueue a different artist, edition or short preview.
                if (!matches.isEmpty()) {
                    MusicTrack reference = matches.get(0);
                    String refined = (reference.title + " " + reference.artist).trim();
                    if (!MusicSearchRelevance.normalize(refined).equals(MusicSearchRelevance.normalize(query))) {
                        for (MusicTrack candidate : MusicCatalogRepository.searchAudius(refined)) {
                            if (VeloraCatalogueMatch.sameRecordingMetadata(reference, candidate)) resolved.add(candidate);
                        }
                    }
                }
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                return;
            } catch (Exception unavailable) {
                failed = true;
                Log.w(TAG, "Lirava reference catalogue unavailable", unavailable);
            }
            if (!Thread.currentThread().isInterrupted())
                publishSearchResults(requestId, query, false, resolved, completed, failed, expected);
        }));
    }

    private List<MusicTrack> loadVeloraAudiusPage(int requestId, String query, String requestScope,
                                                String providerQuery, int pageNumber, AudiusSource.Creator creator) throws Exception {
        MusicCatalogRepository.AudiusPage page = MusicCatalogRepository.searchAudiusPage(providerQuery, pageNumber, creator);
        if (!Thread.currentThread().isInterrupted()) main.post(() -> {
            if (!activityDestroyed && requestId == searchGeneration && requestScope.equals(searchScope))
                veloraCatalogContinuation.reportAudiusPage(requestId, query, requestScope, pageNumber, page.hasNext, page.creator);
        });
        return page.tracks;
    }

    private void maybeContinueVeloraSearch() {
        if (veloraSearchTouchActive || searchLoading || !"search".equals(page) || scroll==null || pageHost==null
                || scroll.getScrollY()+scroll.getHeight()<pageHost.getHeight()-dp(420)) return;
        String edited=activeVeloraSearchInput==null?searchQuery:activeVeloraSearchInput.getText().toString();
        loadVeloraCatalogContinuation(edited);
    }

    private void loadVeloraCatalogContinuation(String editedQuery) {
        if (!BuildConfig.VELORA_STANDALONE || searchLoading || !"search".equals(page)) return;
        final int requestId = searchGeneration;
        final VeloraCatalogContinuation.Batch batch = veloraCatalogContinuation.takeBatch(
                requestId, searchQuery, editedQuery, searchScope);
        if (batch == null || batch.providerQuery.isEmpty()) return;
        final String providerQuery = batch.providerQuery;
        final String query = searchQuery;
        final String requestScope = searchScope;
        final int nextPage = VeloraCatalogContinuation.ADDITIONAL_PAGE;
        List<Callable<List<MusicTrack>>> loaders = new ArrayList<>();
        if (batch.otherSources) {
            loaders.add(() -> MusicCatalogRepository.searchCcMixterPage(providerQuery, nextPage));
            loaders.add(() -> MusicCatalogRepository.searchFunkwhalePage(providerQuery, nextPage));
            WikimediaSource.NextPage commonsNext = veloraCommonsNextPage;
            veloraCommonsNextPage = null;
            if (commonsNext != null)
                loaders.add(() -> MusicCatalogRepository.searchWikimediaNextPage(providerQuery, commonsNext));
        }
        if (batch.audiusPage > 0)
            loaders.add(() -> loadVeloraAudiusPage(requestId, query, requestScope, providerQuery, batch.audiusPage, batch.creator));
        if (loaders.isEmpty()) return;
        final int[] completed = {0};
        searchLoading = true;
        veloraSearchCompleted=0;veloraSearchExpected=0;
        veloraSearchStartedAtMs = android.os.SystemClock.elapsedRealtime();
        scheduleVeloraSearchDeadline(requestId);
        refreshCurrentPagePreservingScroll();
        for (Callable<List<MusicTrack>> loader : loaders)
            submitVeloraPlayableSource(requestId, query, searchDiscoveryMode, completed, loaders.size(), loader);
    }

    private void submitVeloraPlayableSource(int requestId, String query, boolean discoveryMode, int[] completed,
                                            int expected, Callable<List<MusicTrack>> fetch) {
        if(requestId==searchGeneration)veloraSearchExpected=Math.max(veloraSearchExpected,expected);
        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            boolean failed = false;
            try { tracks.addAll(fetch.call()); }
            catch (InterruptedException cancelled) { Thread.currentThread().interrupt(); return; }
            catch (Exception unavailable) {
                failed = true;
                Log.w(TAG, "Playable catalog source unavailable.", unavailable);
            }
            if (!Thread.currentThread().isInterrupted()) {
                publishSearchResults(requestId, query, discoveryMode, tracks, completed, failed, expected);
            }
        }));
    }

    private void resetVeloraSearchAvailability() {
        veloraServiceLinkStatus = "";
        veloraSourceFailed = false;
    }

    private boolean shouldDeferVeloraSearchRender() {
        EditText input=activeVeloraSearchInput;
        if(!BuildConfig.VELORA_STANDALONE)return false;
        if(veloraSearchTouchActive)return true;
        if(input==null||!input.isAttachedToWindow())return false;
        if(activeVeloraSearchResultHost!=null&&activeVeloraSearchResultHost.isAttachedToWindow())
            return !searchQuery.equals(input.getText().toString().trim());
        return SearchInputRefreshPolicy.shouldDefer(input.hasFocus(),searchQuery,input.getText().toString());
    }

    private void scheduleVeloraSearchDeadline(int generation){
        main.postDelayed(()->{
            if(activityDestroyed||generation!=searchGeneration||!searchLoading)return;
            // Late responses cannot replace the current query or keep its loader running.
            searchGeneration++;searchLoading=false;veloraSourceFailed=true;
            veloraCatalogContinuation.clear();
            for(Future<?> task:searchTasks)if(task!=null)task.cancel(true);
            searchTasks.clear();searchIo.purge();
            if("search".equals(page)&&!shouldDeferVeloraSearchRender())refreshCurrentPagePreservingScroll();
            else if("search".equals(page))veloraSearchRenderDeferred=true;
        }, searchDiscoveryMode||VeloraServiceLink.looksLikeLink(searchQuery)?VELORA_SEARCH_DEADLINE_MS:VELORA_TITLE_SEARCH_DEADLINE_MS);
    }

    private void publishSearchResults(int requestId, String query, boolean discoveryMode,
                                      List<MusicTrack> tracks, int[] completedSources, boolean sourceFailed) {
        publishSearchResults(requestId, query, discoveryMode, tracks, completedSources, sourceFailed, 8);
    }

    private void publishSearchResults(int requestId, String query, boolean discoveryMode,
                                      List<MusicTrack> tracks, int[] completedSources,
                                      boolean sourceFailed, int expectedSources) {
        publishSearchResults(requestId, query, discoveryMode, tracks, completedSources,
                sourceFailed, expectedSources, false);
    }

    private void publishSearchResults(int requestId, String query, boolean discoveryMode,
                                      List<MusicTrack> tracks, int[] completedSources,
                                      boolean sourceFailed, int expectedSources, boolean verifyServiceLink) {
        VeloraSearchEdition.Search edition = VeloraSearchEdition.parse(query);
        if (BuildConfig.VELORA_STANDALONE && !verifyServiceLink) {
            tracks.removeIf(track -> track == null
                    || VeloraSearchEdition.scoreTrack(edition, query, track) < 0
                    || !VeloraTitleDirectory.matchesKnownTrack(query,track));
        } else if (!discoveryMode) {
            tracks.removeIf(track -> track == null || MusicSearchRelevance.score(query, track.title, track.artist) < 0);
        }
        if (BuildConfig.VELORA_STANDALONE) tracks.removeIf(track -> !isVeloraAuthorizedSearchAudio(track));
        if (BuildConfig.VELORA_LIRAVA_PREVIEW && !verifyServiceLink && !discoveryMode) {
            // Probe the best exact-edition candidates first, before the bounded URL verifier.
            tracks.sort((left, right) -> {
                int score = Integer.compare(deviceTitleScore(edition, query, right),
                        deviceTitleScore(edition, query, left));
                return score != 0 ? score : Integer.compare(playbackPriority(left), playbackPriority(right));
            });
        }
        List<MusicCollection> collections = Collections.emptyList();
        List<MusicTrack> verifiedTracks = verifyServiceLink
                ? MusicAudioUrlVerifier.filterVerifiedLink(tracks)
                : MusicAudioUrlVerifier.filterVerified(tracks);
        main.post(() -> {
            if (activityDestroyed || isFinishing() || isDestroyed()) return;
            if (requestId != searchGeneration) return;
            if (BuildConfig.VELORA_STANDALONE && sourceFailed) veloraSourceFailed = true;
            int previousScrollY = scroll == null ? 0 : scroll.getScrollY();
            boolean hasIncomingResults = (verifiedTracks != null && !verifiedTracks.isEmpty())
                    || (collections != null && !collections.isEmpty());
            boolean searchVisible = "search".equals(page);
            boolean deferSearchRender = searchVisible && shouldDeferVeloraSearchRender();
            boolean autoScrollToResults = !BuildConfig.VELORA_STANDALONE && searchVisible && !deferSearchRender
                    && hasIncomingResults && !searchResultsAutoScrolled;
            int existingRows=searchResults.size();
            if (autoScrollToResults) searchResultsAutoScrolled = true;
            if (verifiedTracks != null) {
                for (MusicTrack track : verifiedTracks) {
                    if (track == null) continue;
                    if (!isDisplayableTrack(track)) continue;
                    if (BuildConfig.VELORA_STANDALONE) track = veloraWithoutUnlicensedCover(track);
                    boolean exists = false;
                    for (int i = 0; i < searchResults.size(); i++) {
                        MusicTrack current = searchResults.get(i);
                        if (current.key().equals(track.key())) {
                            exists = true;
                            break;
                        }
                        if (BuildConfig.VELORA_STANDALONE && current.playableUrl().equals(track.playableUrl())) {
                            if (VeloraCatalogContinuation.preferDuplicate(track.key(), playbackPriority(track),
                                    current.key(), playbackPriority(current))) {
                                searchResults.set(i, track);
                            }
                            exists = true;
                            break;
                        }
                    }
                    if (!exists) searchResults.add(track);
                    trackIndex.put(track.key(), track);
                }
            }
            if (collections != null) {
                for (MusicCollection collection : collections) {
                    if (collection == null) continue;
                    boolean exists = false;
                    for (MusicCollection current : collectionResults) {
                        if (current.key().equals(collection.key())) { exists = true; break; }
                    }
                    if (!exists) collectionResults.add(collection);
                }
            }
            // Once a native row is shown, later provider responses must not move it under a user's finger.
            List<MusicTrack> rowsToSort=BuildConfig.VELORA_STANDALONE
                    ? searchResults.subList(Math.min(existingRows,searchResults.size()), searchResults.size()) : searchResults;
            Collections.sort(rowsToSort, (left, right) -> {
                if (!discoveryMode) {
                    int byMatch = Integer.compare(deviceTitleScore(edition, query, right),
                            deviceTitleScore(edition, query, left));
                    if (byMatch != 0) return byMatch;
                }
                return Integer.compare(playbackPriority(left), playbackPriority(right));
            });
            completedSources[0]++;
            if(BuildConfig.VELORA_STANDALONE){veloraSearchExpected=expectedSources;veloraSearchCompleted=completedSources[0];}
            if (completedSources[0] >= expectedSources) {
                searchLoading = false;
                searchTasks.clear();
            }
            if (deferSearchRender) {
                // Results still accrue for this request, but the existing Android
                // input (including its focus, selection and IME) stays attached.
                veloraSearchRenderDeferred = true;
            } else if (searchVisible) {
                refreshCurrentPagePreservingScroll();
                if (scroll != null) scroll.post(() -> {
                    if (requestId != searchGeneration || !"search".equals(page)) return;
                    if (autoScrollToResults && searchResultsAnchor != null) {
                        Rect targetRect = new Rect();
                        searchResultsAnchor.getDrawingRect(targetRect);
                        scroll.offsetDescendantRectToMyCoords(searchResultsAnchor, targetRect);
                        int target = Math.max(0, targetRect.top - dp(8));
                        scroll.smoothScrollTo(0, target);
                    } else {
                        scroll.scrollTo(0, previousScrollY);
                    }
                });
            }
            if (BuildConfig.VELORA_STANDALONE && !searchLoading && searchVisible && !deferSearchRender
                    && searchResults.isEmpty() && veloraSearchAutoPages > 0) {
                final String scope = searchScope;
                main.postDelayed(() -> {
                    if (requestId != searchGeneration || !"search".equals(page) || searchLoading
                            || veloraSearchTouchActive || veloraSearchAutoPages <= 0 || !scope.equals(searchScope)) return;
                    String edited = activeVeloraSearchInput == null ? searchQuery : activeVeloraSearchInput.getText().toString();
                    if (veloraCatalogContinuation.available(requestId, searchQuery, edited, scope)) {
                        veloraSearchAutoPages--;
                        loadVeloraCatalogContinuation(edited);
                    }
                }, 250);
            }
            if (!BuildConfig.VELORA_STANDALONE && completedSources[0] >= expectedSources && searchResults.isEmpty()) {
                toast("Belum ada audio yang dapat diakses dari sumber saat ini. Coba variasi judul, artis, atau genre lain.");
            }
        });
    }

    private int playbackPriority(MusicTrack track) {
        if (track == null) return 9;
        if ("local".equals(track.source)) return 0;
        if ("audius".equals(track.source)) return 1;
        if ("funkwhale".equals(track.source)) return 2;
        if ("ccmixter".equals(track.source)) return 3;
        if ("jamendo".equals(track.source)) return 4;
        if ("openverse".equals(track.source)) return 5;
        if ("internet_archive".equals(track.source)) return 6;
        if ("wikimedia_commons".equals(track.source)) return 7;
        return track.playableUrl().isEmpty() ? 9 : 8;
    }

    private List<MusicTrack> fetchAudius(String path) throws Exception {
        return AudiusSource.fetch(path);
    }

    private void restorePlaybackQueueIfEmpty() {
        if (controller == null || controller.getMediaItemCount() > 0) return;
        MusicQueueStore.Snapshot snapshot = MusicQueueStore.load(
                getSharedPreferences(PREFS, MODE_PRIVATE));
        if (snapshot == null || snapshot.tracks.isEmpty()) return;

        List<MusicTrack> restoredTracks = new ArrayList<>();
        Set<String> restoredKeys = new HashSet<>();
        int[] oldToNewIndex = new int[snapshot.tracks.size()];
        Arrays.fill(oldToNewIndex, -1);
        int selectedIndex = -1;
        for (int i = 0; i < snapshot.tracks.size(); i++) {
            MusicTrack track = snapshot.tracks.get(i);
            if (!isNativePlayableTrack(track) || !restoredKeys.add(track.key())) continue;
            trackIndex.put(track.key(), track);
            oldToNewIndex[i] = restoredTracks.size();
            if (i == snapshot.currentIndex) selectedIndex = restoredTracks.size();
            restoredTracks.add(track);
        }
        if (restoredTracks.isEmpty()) {
            MusicQueueStore.clear(getSharedPreferences(PREFS, MODE_PRIVATE));
            return;
        }
        if (selectedIndex < 0) selectedIndex = 0;

        int[] restoredShuffleOrder = remapShuffleOrder(
                snapshot.shuffleOrder, oldToNewIndex, restoredTracks.size());
        List<MediaItem> mediaItems = new ArrayList<>();
        for (MusicTrack track : restoredTracks) mediaItems.add(track.toMediaItem());
        MusicTrack selectedTrack = restoredTracks.get(selectedIndex);
        long positionMs = snapshot.positionMs;
        if (selectedTrack.durationMs > 0) {
            positionMs = Math.min(positionMs, Math.max(0L, selectedTrack.durationMs - 1L));
        }

        // Restoring a saved queue must not unexpectedly resume audio on app launch.
        controller.pause();
        controller.setMediaItems(mediaItems, selectedIndex, positionMs);
        controller.setShuffleModeEnabled(snapshot.shuffleEnabled);
        controller.setRepeatMode(snapshot.repeatMode);
        applyShuffleOrderToService(restoredShuffleOrder);
        controller.prepare();
        currentTrack = selectedTrack;
        updateMiniPlayer();
        Log.i(TAG, "Restored playback queue items=" + restoredTracks.size()
                + " index=" + selectedIndex + " shuffle=" + snapshot.shuffleEnabled
                + " repeat=" + snapshot.repeatMode
                + " shuffleOrderItems=" + restoredShuffleOrder.length);
    }

    private void persistPlaybackQueue() {
        if (controller == null) return;
        SharedPreferences preferences = getSharedPreferences(PREFS, MODE_PRIVATE);
        int mediaItemCount = controller.getMediaItemCount();
        if (mediaItemCount <= 0) {
            MusicQueueStore.clear(preferences);
            return;
        }

        List<MusicTrack> tracks = new ArrayList<>();
        int[] mediaToTrackIndex = new int[mediaItemCount];
        Arrays.fill(mediaToTrackIndex, -1);
        int currentMediaIndex = controller.getCurrentMediaItemIndex();
        int persistedCurrentIndex = -1;
        for (int i = 0; i < mediaItemCount; i++) {
            MediaItem item = controller.getMediaItemAt(i);
            MusicTrack track = item == null ? null : trackIndex.get(item.mediaId);
            if (!isNativePlayableTrack(track)) continue;
            mediaToTrackIndex[i] = tracks.size();
            if (i == currentMediaIndex) persistedCurrentIndex = tracks.size();
            tracks.add(track);
        }
        if (tracks.isEmpty()) {
            MusicQueueStore.clear(preferences);
            return;
        }
        if (persistedCurrentIndex < 0) persistedCurrentIndex = 0;

        int[] shuffleOrder = remapShuffleOrder(
                captureShuffleOrder(), mediaToTrackIndex, tracks.size());
        long positionMs = controller.getCurrentPosition();
        if (positionMs == C.TIME_UNSET || positionMs < 0L) positionMs = 0L;
        MusicQueueStore.save(preferences, tracks, persistedCurrentIndex, positionMs,
                controller.getShuffleModeEnabled(), controller.getRepeatMode(), shuffleOrder);
    }

    private int[] captureShuffleOrder() {
        if (controller == null) return new int[0];
        int count = controller.getMediaItemCount();
        int[] identity = identityShuffleOrder(count);
        if (count <= 1 || !controller.getShuffleModeEnabled()) return identity;

        Timeline timeline = controller.getCurrentTimeline();
        if (timeline == null || timeline.getWindowCount() != count) return identity;
        int[] order = new int[count];
        boolean[] seen = new boolean[count];
        int cursor = timeline.getFirstWindowIndex(true);
        int written = 0;
        while (cursor != C.INDEX_UNSET && written < count) {
            if (cursor < 0 || cursor >= count || seen[cursor]) return identity;
            order[written++] = cursor;
            seen[cursor] = true;
            cursor = timeline.getNextWindowIndex(cursor, Player.REPEAT_MODE_OFF, true);
        }
        return written == count ? order : identity;
    }

    private static int[] identityShuffleOrder(int count) {
        int[] order = new int[Math.max(0, count)];
        for (int i = 0; i < order.length; i++) order[i] = i;
        return order;
    }

    private static int[] remapShuffleOrder(int[] order, int[] oldToNewIndex, int newCount) {
        int[] remapped = new int[Math.max(0, newCount)];
        boolean[] seen = new boolean[remapped.length];
        int written = 0;
        if (order != null && oldToNewIndex != null) {
            for (int oldIndex : order) {
                if (oldIndex < 0 || oldIndex >= oldToNewIndex.length) continue;
                int newIndex = oldToNewIndex[oldIndex];
                if (newIndex < 0 || newIndex >= seen.length || seen[newIndex]) continue;
                remapped[written++] = newIndex;
                seen[newIndex] = true;
            }
        }
        for (int i = 0; i < seen.length; i++) {
            if (!seen[i]) remapped[written++] = i;
        }
        return remapped;
    }

    private void applyShuffleOrderToService(int[] order) {
        if (order == null || order.length == 0) return;
        Intent intent = new Intent(this, MusicPlaybackService.class);
        intent.setAction(MusicPlaybackService.ACTION_SET_SHUFFLE_ORDER);
        intent.putExtra(MusicPlaybackService.EXTRA_SHUFFLE_ORDER, order);
        intent.putExtra(MusicPlaybackService.EXTRA_SHUFFLE_SEED, System.currentTimeMillis());
        startService(intent);
    }

    private void playTrack(MusicTrack track, List<MusicTrack> queue) {
        if (track == null) return;
        if (BuildConfig.VELORA_LIRAVA_PREVIEW) cancelLiravaResolve();
        Log.i(TAG, "playTrack invoked source=" + track.source + " key=" + track.key()
                + " controllerReady=" + (controller != null));
        // A deliberate user retry is a new playback attempt, not a continuation of the old failure.
        playbackFallbackAttempted.remove(track.key());
        if (!isNativePlayableTrack(track)) {
            toast("Lagu ini tidak memiliki stream audio langsung yang didukung " + APP_BRAND + ".");
            return;
        }
        if (controller == null) {
            Log.w(TAG, "Playback controller is not ready; retaining selected track as pending.");
            pendingTrack = track;
            pendingQueue = queue == null ? Collections.singletonList(track) : new ArrayList<>(queue);
            toast("Menyiapkan pemutar…");
            return;
        }
        List<MusicTrack> requestedQueue = queue == null || queue.isEmpty()
                ? Collections.singletonList(track) : new ArrayList<>(queue);
        List<MusicTrack> playQueue = new ArrayList<>();
        Set<String> includedTrackKeys = new HashSet<>();
        boolean selectedTrackIncluded = false;
        for (MusicTrack item : requestedQueue) {
            // Mixed catalogue search results can contain metadata-only Apple/YouTube entries.
            // Only tracks with a real authorized stream URL may enter the Media3 queue.
            if (!isNativePlayableTrack(item)) continue;
            if (!includedTrackKeys.add(item.key())) continue;
            playQueue.add(item);
            if (item.key().equals(track.key())) selectedTrackIncluded = true;
        }
        if (!selectedTrackIncluded) playQueue.add(0, track);

        boolean pinSource = BuildConfig.VELORA_STANDALONE && "search".equals(page)
                && VeloraSearchSource.accepts(searchScope, track.source, track.license);
        veloraSelectedSourceQueue.clear();
        veloraRadioRequest++;
        veloraRadioLocalKeys.clear();
        List<MediaItem> mediaItems = new ArrayList<>();
        int selected = 0;
        for (int i = 0; i < playQueue.size(); i++) {
            MusicTrack item = playQueue.get(i);
            if (pinSource) {
                if (!VeloraSearchSource.accepts(searchScope, item.source, item.license)) continue;
                veloraSelectedSourceQueue.add(item.key());
            }
            trackIndex.put(item.key(), item);
            mediaItems.add(item.toMediaItem());
            if (item.key().equals(track.key())) selected = mediaItems.size() - 1;
        }
        currentTrack = track;
        Uri playbackUri = Uri.parse(track.playableUrl());
        Log.i(TAG, "Starting native track source=" + track.source + " mediaId=" + track.key()
                + " host=" + playbackUri.getHost() + " scheme=" + playbackUri.getScheme()
                + " durationMs=" + track.durationMs);
        controller.setMediaItems(mediaItems, selected, 0L);
        controller.prepare();
        applyPlaybackParameters();
        controller.play();
        showPage("now");
    }

    private void handlePlaybackFallback(PlaybackException error) {
        if (activityDestroyed || isFinishing() || isDestroyed()
                || controller == null || controller.getCurrentMediaItem() == null) return;
        String failedMediaId = controller.getCurrentMediaItem().mediaId;
        MusicTrack failedTrack = trackIndex.get(failedMediaId);
        if (BuildConfig.VELORA_STANDALONE) {
            // Keep the selected recording and queue intact. Title/artist matches
            // can point to a different master, DJ remix, or lyrics timeline.
            boolean local = failedTrack != null && ("local".equals(failedTrack.source)
                    || "offline".equals(failedTrack.source));
            toast(local ? "File di perangkat gagal diputar. Tekan Putar untuk mencoba lagi."
                    : "Audio gagal diputar. Tekan Putar untuk mencoba sumber yang sama.");
            updateMiniPlayer();
            updateNowPlayButton();
            return;
        }
        if (failedTrack == null || "local".equals(failedTrack.source)) return;
        if (!playbackFallbackAttempted.add(failedTrack.key())) return;
        Log.w(TAG, "Online music playback failed for " + failedTrack.source + "; searching other playable providers: " + error.getErrorCodeName(), error);
        toast("Sumber audio bermasalah. Mencari versi yang cocok dari penyedia lain…");
        try {
            io.execute(() -> {
            MusicTrack match = null;
            if (!"audius".equals(failedTrack.source)) {
                try {
                    String query = failedTrack.title + " " + failedTrack.artist;
                    String encoded = URLEncoder.encode(query.trim(), StandardCharsets.UTF_8.name());
                    List<MusicTrack> candidates = fetchAudius(
                            "/tracks/search?query=" + encoded + "&limit=30&sort_method=relevant");
                    match = findSameTitleAudiusTrack(failedTrack, candidates);
                } catch (Exception searchError) {
                    Log.w(TAG, "Audius fallback search failed for " + failedTrack.title, searchError);
                }
            }
            if (match == null && !"openverse".equals(failedTrack.source)) {
                try {
                    List<MusicTrack> openverseMatches = OpenverseSource.search(
                            failedTrack.title + " " + failedTrack.artist, 20);
                    match = findSameTitleOpenverseTrack(failedTrack, openverseMatches);
                } catch (Exception searchError) {
                    Log.w(TAG, "Openverse fallback search failed for " + failedTrack.title, searchError);
                }
            }
            if (match == null && !"internet_archive".equals(failedTrack.source)) {
                try {
                    List<MusicTrack> archiveMatches = ArchiveSource.search(
                            failedTrack.title + " " + failedTrack.artist, 10);
                    match = findSameTitleArchiveTrack(failedTrack, archiveMatches);
                } catch (Exception searchError) {
                    Log.w(TAG, "Internet Archive fallback search failed for " + failedTrack.title, searchError);
                }
            }
            if (match == null && !"wikimedia_commons".equals(failedTrack.source)) {
                try {
                    List<MusicTrack> commonsMatches = WikimediaSource.search(
                            failedTrack.title + " " + failedTrack.artist, 10);
                    match = findSameTitleCommonsTrack(failedTrack, commonsMatches);
                } catch (Exception searchError) {
                    Log.w(TAG, "Wikimedia Commons fallback search failed for " + failedTrack.title, searchError);
                }
            }

            MusicTrack fallback = match;
            main.post(() -> {
                if (activityDestroyed || isFinishing() || isDestroyed()
                        || controller == null || controller.getCurrentMediaItem() == null
                        || !failedMediaId.equals(controller.getCurrentMediaItem().mediaId)
                        || veloraSelectedSourceQueue.contains(failedMediaId)) return;
                if (fallback == null) {
                    toast("Versi yang bisa diputar belum tersedia. Auralys tetap di dalam aplikasi dan tidak membuka layanan musik lain.");
                    showTrackSourceInfo(failedTrack);
                    return;
                }
                trackIndex.put(fallback.key(), fallback);
                currentTrack = fallback;
                int failedIndex = controller.getCurrentMediaItemIndex();
                List<MediaItem> replacementQueue = new ArrayList<>();
                for (int i = 0; i < controller.getMediaItemCount(); i++) {
                    replacementQueue.add(i == failedIndex
                            ? fallback.toMediaItem()
                            : controller.getMediaItemAt(i));
                }
                if (failedIndex >= 0 && failedIndex < replacementQueue.size()) {
                    controller.setMediaItems(replacementQueue, failedIndex, 0L);
                } else {
                    controller.setMediaItem(fallback.toMediaItem());
                }
                controller.prepare();
                controller.play();
                addHistory(fallback);
                toast("Memutar versi yang cocok dari " + sourceLabel(fallback.source) + ".");
            });
            });
        } catch (java.util.concurrent.RejectedExecutionException rejected) {
            Log.w(TAG, "Playback fallback skipped because the activity is shutting down.", rejected);
        }
    }

    private MusicTrack findSameTitleAudiusTrack(MusicTrack original, List<MusicTrack> candidates) {
        if (original == null || candidates == null) return null;
        String wanted = normalizeTrackTitle(original.title);
        if (wanted.isEmpty()) return null;
        String wantedArtist = normalizeTrackTitle(original.artist);
        if (wantedArtist.isEmpty() || "unknown artist".equals(wantedArtist)) return null;

        for (MusicTrack candidate : candidates) {
            if (candidate == null || !"audius".equals(candidate.source)) continue;
            if (!wanted.equals(normalizeTrackTitle(candidate.title))) continue;
            String candidateArtist = normalizeTrackTitle(candidate.artist);
            if (!candidateArtist.isEmpty()
                    && (candidateArtist.equals(wantedArtist)
                    || candidateArtist.contains(wantedArtist)
                    || wantedArtist.contains(candidateArtist))) {
                return candidate;
            }
        }
        return null;
    }

    private MusicTrack findSameTitleOpenverseTrack(MusicTrack original, List<MusicTrack> candidates) {
        if (original == null || candidates == null) return null;
        String wanted = normalizeTrackTitle(original.title);
        if (wanted.isEmpty()) return null;
        String wantedArtist = normalizeTrackTitle(original.artist);
        if (wantedArtist.isEmpty() || "unknown artist".equals(wantedArtist)) return null;

        for (MusicTrack candidate : candidates) {
            if (candidate == null || !"openverse".equals(candidate.source)) continue;
            if (!wanted.equals(normalizeTrackTitle(candidate.title))) continue;
            String candidateArtist = normalizeTrackTitle(candidate.artist);
            if (!candidateArtist.isEmpty()
                    && (candidateArtist.equals(wantedArtist)
                    || candidateArtist.contains(wantedArtist)
                    || wantedArtist.contains(candidateArtist))) {
                return candidate;
            }
        }
        return null;
    }

    private MusicTrack findSameTitleCommonsTrack(MusicTrack original, List<MusicTrack> candidates) {
        if (original == null || candidates == null) return null;
        String wantedTitle = normalizeTrackTitle(original.title);
        String wantedArtist = normalizeTrackTitle(original.artist);
        if (wantedTitle.isEmpty()) return null;

        for (MusicTrack candidate : candidates) {
            if (candidate == null || !"wikimedia_commons".equals(candidate.source)) continue;
            if (!wantedTitle.equals(normalizeTrackTitle(candidate.title))) continue;
            String candidateArtist = normalizeTrackTitle(candidate.artist);
            if (wantedArtist.isEmpty() && !candidateArtist.isEmpty()) return candidate;
            if (!wantedArtist.isEmpty() && !candidateArtist.isEmpty()
                    && (candidateArtist.contains(wantedArtist) || wantedArtist.contains(candidateArtist))) {
                return candidate;
            }
        }
        return null;
    }

    private MusicTrack findSameTitleArchiveTrack(MusicTrack original, List<MusicTrack> candidates) {
        if (original == null || candidates == null) return null;
        String wantedTitle = normalizeTrackTitle(original.title);
        String wantedArtist = normalizeTrackTitle(original.artist);
        if (wantedTitle.isEmpty()) return null;

        for (MusicTrack candidate : candidates) {
            if (candidate == null || !"internet_archive".equals(candidate.source)) continue;
            if (!wantedTitle.equals(normalizeTrackTitle(candidate.title))) continue;
            String candidateArtist = normalizeTrackTitle(candidate.artist);
            if (wantedArtist.isEmpty() && !candidateArtist.isEmpty()) return candidate;
            if (!wantedArtist.isEmpty() && !candidateArtist.isEmpty()
                    && (candidateArtist.contains(wantedArtist) || wantedArtist.contains(candidateArtist))) {
                return candidate;
            }
        }
        return null;
    }

    private String normalizeTrackTitle(String value) {
        if (value == null) return "";
        return value.toLowerCase(Locale.ROOT)
                .replaceAll("\\s*\\((feat\\.?|ft\\.?)[^)]*\\)", "")
                .replaceAll("\\s*\\[(feat\\.?|ft\\.?)[^]]*\\]", "")
                .replaceAll("[^\\p{L}\\p{N}]+", " ")
                .trim().replaceAll("\\s+", " ");
    }

    private boolean canRetryCurrentVeloraRecording() {
        return BuildConfig.VELORA_STANDALONE && controller != null
                && controller.getCurrentMediaItem() != null
                && controller.getPlaybackState() == Player.STATE_IDLE
                && controller.getPlayerError() != null
                && controller.isCommandAvailable(Player.COMMAND_PREPARE)
                && controller.isCommandAvailable(Player.COMMAND_PLAY_PAUSE);
    }

    private void togglePlayback() {
        if (controller == null) return;
        if (controller.getMediaItemCount() == 0) {
            if (currentTrack != null) playTrack(currentTrack, Collections.singletonList(currentTrack));
            else toast("Pilih lagu terlebih dahulu.");
            return;
        }
        if (canRetryCurrentVeloraRecording()) {
            // Media3 retry: prepare the existing item at its current position.
            // Do not reload the queue, seek to zero, or start another recording.
            controller.prepare();
            controller.play();
        } else if (controller.isPlaying()) controller.pause();
        else controller.play();
        updateMiniPlayer();
        updateNowPlayButton();
    }

    private void updateMiniPlayer() {
        MediaItem activeItem = controller == null ? null : controller.getCurrentMediaItem();
        if (activeItem != null) {
            MusicTrack track = trackIndex.get(activeItem.mediaId);
            if (track != null) currentTrack = track;
        } else if (controller != null && controller.getMediaItemCount() == 0) {
            currentTrack = null;
        }
        if (miniPlayer == null) return;
        // A discovery-only row or stale previous selection must never masquerade as active playback.
        boolean show = activeItem != null && currentTrack != null && !"now".equals(page)
                && (!"home".equals(page) || canShowVeloraHomeTrack(currentTrack));
        boolean wasVisible = miniPlayer.getVisibility() == View.VISIBLE;
        miniPlayer.setVisibility(show ? LinearLayout.VISIBLE : LinearLayout.GONE);
        if (show && !wasVisible) animateShellEntrance(miniPlayer, 0L);
        if (veloraMiniLyrics != null && BuildConfig.VELORA_STANDALONE) {
            boolean hasVocalLyrics = currentTrack != null
                    && !VeloraDisplayMetadata.explicitInstrumental(currentTrack.title)
                    && !VeloraLiravaRadio.SOURCE.equals(currentTrack.source);
            veloraMiniLyrics.setVisibility(hasVocalLyrics ? View.VISIBLE : View.GONE);
        }
        if (currentTrack != null) {
            miniTitle.setText(BuildConfig.VELORA_STANDALONE ? VeloraDisplayMetadata.title(currentTrack.title,currentTrack.artist) : currentTrack.title);
            String creditedArtist = BuildConfig.VELORA_STANDALONE
                    ? veloraSearchArtist(currentTrack) : currentTrack.artist;
            miniArtist.setText(creditedArtist);
            miniArtist.setVisibility(BuildConfig.VELORA_STANDALONE && creditedArtist.isEmpty()
                    ? View.GONE : View.VISIBLE);
            String miniPlayLabel = controller != null && controller.isPlaying() ? "Ⅱ" : "▶";
            if (!miniPlayLabel.equals(miniPlay.getText().toString())
                    && (!BuildConfig.VELORA_STANDALONE || show)) pulseControl(miniPlay);
            miniPlay.setText(miniPlayLabel);
            if (BuildConfig.VELORA_STANDALONE) {
                miniPlay.setContentDescription(canRetryCurrentVeloraRecording() ? "Coba putar lagi"
                        : "▶".equals(miniPlayLabel) ? "Putar" : "Jeda");
            }
            if (miniArtView != null && !currentTrack.key().equals(miniArtworkKey)) {
                miniArtworkKey = currentTrack.key();
                loadArtwork(miniArtView, currentTrack);
            }
        }
        updatePlaybackAnimations();
    }

    private void updateNavigation() {
        if (bottomNav == null) return;
        String active = "now".equals(page) ? "home"
                : ("playlists".equals(page) || "settings".equals(page) ? "library" : page);
        String[] pages = BuildConfig.VELORA_STANDALONE ? new String[]{"home", "search", "library"}
                : new String[]{"home", "browse", "library", "search"};
        if (BuildConfig.VELORA_STANDALONE && "browse".equals(page)) active = "home";
        if (BuildConfig.VELORA_STANDALONE && "settings".equals(page)) {
            active = Arrays.asList(pages).contains(veloraSettingsOrigin) ? veloraSettingsOrigin : "home";
        }
        for (int i = 0; i < bottomNav.getChildCount(); i++) {
            LinearLayout cell = (LinearLayout) bottomNav.getChildAt(i);
            boolean selected = pages[i].equals(active);
            if (BuildConfig.VELORA_STANDALONE) {
                boolean selectionChanged = cell.isSelected() != selected;
                cell.setSelected(selected);
                cell.setBackground(selected ? rounded(PANEL_ALT, 21) : null);
                View icon = cell.getChildAt(0);
                if (selectionChanged) {
                    icon.animate().cancel();
                    icon.setTranslationY(0f);
                    if (selected && bottomNav.isShown() && veloraMotionEnabled()) {
                        icon.setTranslationY(dp(4));
                        icon.animate().translationY(0f).setDuration(160L)
                                .setInterpolator(new DecelerateInterpolator()).start();
                    }
                }
                cell.setScaleX(1f);
                cell.setScaleY(1f);
            } else {
            cell.setBackground(selected ? rounded(Color.rgb(61, 40, 31), 13) : null);
            cell.animate().cancel();
            cell.animate()
                    .scaleX(selected ? 1.035f : 1f)
                    .scaleY(selected ? 1.035f : 1f)
                    .setDuration(190L)
                    .setInterpolator(new OvershootInterpolator(1.12f))
                    .start();
            }
            for (int j = 0; j < cell.getChildCount(); j++) {
                ((TextView) cell.getChildAt(j)).setTextColor(selected ? accentColor : MUTED);
            }
        }
    }

    private void updatePlaybackAnimations() {
        boolean playing = controller != null && controller.isPlaying();
        boolean showMiniWave = playing && miniPlayer != null
                && miniPlayer.getVisibility() == View.VISIBLE;
        boolean showFullVisualizer = playing && "now".equals(page);
        if (BuildConfig.VELORA_STANDALONE) {
            // Only the specifically opted-in playback waveform can keep moving.
            showMiniWave &= miniWaveformEnabled && veloraMotionEnabled();
            showFullVisualizer = false;
            if (!showMiniWave && miniWaveformView != null) {
                for (int i = 0; i < miniWaveformView.getChildCount(); i++) {
                    miniWaveformView.getChildAt(i).setScaleY(0.45f);
                }
            }
        }
        if (nowPlayingAura != null) {
            nowPlayingAura.setRunning(playing && "now".equals(page) && veloraMotionEnabled());
        }
        syncAnimatorList(miniVisualizerAnimations, showMiniWave);
        syncAnimatorList(visualizerAnimations, showFullVisualizer);
    }

    private void syncAnimatorList(List<ObjectAnimator> animations, boolean shouldRun) {
        for (ObjectAnimator animation : animations) {
            if (shouldRun && !animation.isStarted()) animation.start();
            else if (!shouldRun && animation.isStarted()) animation.cancel();
        }
    }

    private void stopPlaybackAnimations() {
        if (nowPlayingAura != null) nowPlayingAura.setRunning(false);
        syncAnimatorList(visualizerAnimations, false);
        syncAnimatorList(miniVisualizerAnimations, false);
    }

    private void updateNowPlayButton() {
        if (nowPlayButton != null) {
            String playLabel = controller != null && controller.isPlaying() ? "Ⅱ" : "▶";
            if (!playLabel.equals(nowPlayButton.getText().toString())) pulseControl(nowPlayButton);
            nowPlayButton.setText(playLabel);
            if (BuildConfig.VELORA_STANDALONE) {
                nowPlayButton.setContentDescription(canRetryCurrentVeloraRecording() ? "Coba putar lagi"
                        : "▶".equals(playLabel) ? "Putar" : "Jeda");
            }
        }
    }

    private boolean isPlaybackScrubbing(SeekBar seekBar) {
        return playbackScrub == seekBar && controller != null && playbackScrubItem != null
                && playbackScrubItem.equals(controller.getCurrentMediaItem());
    }

    private void bindPlaybackSeekBar(SeekBar seekBar) {
        bindPlaybackSeekBar(seekBar, () -> true);
    }

    private void bindPlaybackSeekBar(SeekBar seekBar, java.util.function.BooleanSupplier canSeek) {
        seekBar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar view, int progress, boolean fromUser) {
                // Keyboard and accessibility progress changes don't produce touch callbacks.
                if (fromUser && playbackScrub != view && canSeek.getAsBoolean()) {
                    seekPlaybackFraction(progress);
                }
            }

            @Override public void onStartTrackingTouch(SeekBar view) {
                if (!BuildConfig.VELORA_STANDALONE) return;
                playbackScrub = view;
                playbackScrubItem = controller == null ? null : controller.getCurrentMediaItem();
            }

            @Override public void onStopTrackingTouch(SeekBar view) {
                if (playbackScrub != view) return;
                boolean seek = isPlaybackScrubbing(view);
                playbackScrub = null;
                playbackScrubItem = null;
                if (seek && canSeek.getAsBoolean()) seekPlaybackFraction(view.getProgress());
            }
        });
        if (BuildConfig.VELORA_STANDALONE) {
            seekBar.addOnAttachStateChangeListener(new View.OnAttachStateChangeListener() {
                @Override public void onViewAttachedToWindow(View view) {}
                @Override public void onViewDetachedFromWindow(View view) {
                    if (playbackScrub == view) {
                        playbackScrub = null;
                        playbackScrubItem = null;
                    }
                }
            });
        }
    }

    private void seekPlaybackFraction(int progress) {
        if (controller == null) return;
        long duration = controller.getDuration();
        if (duration > 0 && duration != C.TIME_UNSET) seekCurrentPlayback(duration * progress / 1000L);
    }

    private void seekCurrentPlayback(long requestedMs) {
        MediaController player = controller;
        if (player == null || !player.isCommandAvailable(Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM)) return;
        long duration = player.getDuration();
        long position = Math.max(0L, requestedMs);
        if (duration > 0 && duration != C.TIME_UNSET) position = Math.min(position, duration);

        if (BuildConfig.VELORA_STANDALONE && player.getPlaybackState() == Player.STATE_ENDED
                && player.getPlayWhenReady() && duration > 0 && duration != C.TIME_UNSET
                && position < duration && player.isCommandAvailable(Player.COMMAND_STOP)
                && player.isCommandAvailable(Player.COMMAND_PREPARE)) {
            // Re-open the ended audio pipeline at the requested point, but retain the
            // same media item and queue. The timer or an explicit pause clears
            // playWhenReady and deliberately stays outside this recovery.
            player.stop();
            player.seekTo(position);
            player.prepare();
            return;
        }
        player.seekTo(position);
    }

    private void updateNowPlayingProgress() {
        if (nowSeek == null || nowTime == null || nowDuration == null || controller == null || !"now".equals(page)) return;
        long duration = controller.getDuration();
        long position = controller.getCurrentPosition();
        if (BuildConfig.VELORA_STANDALONE) {
            boolean known = duration > 0 && duration != C.TIME_UNSET;
            if (nowSeek instanceof VeloraProgressSeekBar) {
                ((VeloraProgressSeekBar) nowSeek).setMotionActive(known && controller.isPlaying()
                        && veloraMotionEnabled());
            }
            int progress = known ? (int) Math.max(0, Math.min(1000, position * 1000L / duration)) : 0;
            if (!isPlaybackScrubbing(nowSeek) && nowSeek.getProgress() != progress) {
                updatingSeek = true;
                nowSeek.setProgress(progress);
                updatingSeek = false;
            }
            String length = known ? (veloraRemainingTime?"−"+formatDuration(Math.max(0,duration-position)):formatDuration(duration)) : "--:--";
            String elapsed = formatDuration(position);
            if (!length.contentEquals(nowDuration.getText())) nowDuration.setText(length);
            if (!elapsed.contentEquals(nowTime.getText())) nowTime.setText(elapsed);
            return;
        }
        if (duration <= 0 || duration == C.TIME_UNSET) {
            nowSeek.setProgress(0);
            nowDuration.setText("--:--");
        } else {
            updatingSeek = true;
            nowSeek.setProgress((int) Math.max(0, Math.min(1000, position * 1000L / duration)));
            updatingSeek = false;
            nowDuration.setText(formatDuration(duration));
        }
        nowTime.setText(formatDuration(position));
    }

    private void openAudioPicker() {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("audio/*");
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        audioPicker.launch(intent);
    }

    private void handleAudioPickerResult(Intent data) {
        ClipData clip = data.getClipData();
        if (clip != null) {
            for (int i = 0; i < clip.getItemCount(); i++) addLocalAudio(clip.getItemAt(i).getUri());
        } else if (data.getData() != null) {
            addLocalAudio(data.getData());
        }
    }

    private boolean canDownloadOffline(MusicTrack track) {
        if (track == null || !track.downloadable || !isNativePlayableTrack(track)) return false;
        if ("audius".equals(track.source)) return true;
        if (!"openverse".equals(track.source) && !"internet_archive".equals(track.source)
                && !"wikimedia_commons".equals(track.source)) return false;
        String licenseUrl = track.licenseUrl == null
                ? "" : track.licenseUrl.trim().toLowerCase(Locale.ROOT);
        if (licenseUrl.contains("/by-nc") || licenseUrl.contains("/by-nd")
                || licenseUrl.contains("noncommercial") || licenseUrl.contains("non-commercial")
                || licenseUrl.contains("all-rights-reserved")) return false;
        return licenseUrl.startsWith("https://creativecommons.org/licenses/by/")
                || licenseUrl.startsWith("https://creativecommons.org/licenses/by-sa/")
                || licenseUrl.startsWith("https://creativecommons.org/publicdomain/");
    }

    private void downloadTrackOffline(MusicTrack track) {
        if (!canDownloadOffline(track)) {
            toast("Sumber atau lisensi lagu ini tidak mengizinkan unduhan offline.");
            return;
        }
        for (MusicTrack saved : library) {
            if ("offline".equals(saved.source) && saved.sourceUrl.equals(track.sourceUrl)
                    && saved.title.equalsIgnoreCase(track.title)
                    && saved.artist.equalsIgnoreCase(track.artist)) {
                toast("Lagu ini sudah tersedia secara offline.");
                return;
            }
        }
        final String key = track.key();
        if (!offlineDownloadsInProgress.add(key)) {
            toast("Unduhan lagu ini sedang berlangsung.");
            return;
        }
        toast("Mengunduh audio untuk didengarkan offline…");
        try {
            io.execute(() -> {
                File downloaded = null;
                Exception failure = null;
                try {
                    downloaded = MusicOfflineDownloadManager.download(
                            getApplicationContext(), track.playableUrl());
                } catch (Exception error) {
                    failure = error;
                    Log.w(TAG, "Offline audio download failed for " + track.key(), error);
                }
                File finalFile = downloaded;
                Exception finalFailure = failure;
                main.post(() -> {
                    offlineDownloadsInProgress.remove(key);
                    if (activityDestroyed || isFinishing() || isDestroyed()) {
                        if (finalFile != null) finalFile.delete();
                        return;
                    }
                    if (finalFile == null) {
                        toast(finalFailure == null ? "Unduhan offline gagal." :
                                "Unduhan gagal: " + (finalFailure.getMessage() == null
                                        ? "sumber tidak tersedia." : finalFailure.getMessage()));
                        return;
                    }
                    String id = "offline-" + Long.toHexString(System.currentTimeMillis())
                            + "-" + Integer.toHexString(key.hashCode());
                    MusicTrack offline = new MusicTrack(id, track.title, track.artist,
                            track.album, track.artworkUrl, Uri.fromFile(finalFile).toString(),
                            "offline", track.sourceUrl, track.durationMs, false,
                            track.provider, track.license, track.licenseUrl, track.attribution);
                    saveTrack(offline);
                    toast("Tersimpan untuk offline: " + track.title);
                    if ("library".equals(page)) showPage("library");
                });
            });
        } catch (java.util.concurrent.RejectedExecutionException error) {
            offlineDownloadsInProgress.remove(key);
            toast("Unduhan belum dapat dimulai. Coba lagi.");
        }
    }

    private void removeOfflineTrack(MusicTrack track) {
        if (track == null || !"offline".equals(track.source)) return;
        String key = track.key();
        if (controller != null && currentTrack != null && key.equals(currentTrack.key())) {
            controller.stop();
            controller.clearMediaItems();
            currentTrack = null;
            updateMiniPlayer();
        }
        boolean deleted = MusicOfflineDownloadManager.deleteIfOwned(this, track.streamUrl);
        library.removeIf(item -> key.equals(item.key()));
        history.removeIf(item -> key.equals(item.key()));
        favorites.remove(key);
        trackIndex.remove(key);
        for (ArrayList<String> ids : playlists.values()) ids.removeIf(key::equals);
        persistStore();
        loadRecommendations();
        toast(deleted ? "Unduhan offline dihapus." : "Lagu dihapus dari pustaka; file tidak dapat dihapus.");
        showPage("library");
    }

    private void addLocalAudio(Uri uri) {
        if (uri == null || activityDestroyed) return;
        try {
            getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (Exception ignored) {}

        final Context appContext = getApplicationContext();
        toast("Mengimpor audio…");
        try {
            localAudioIo.execute(() -> {
                String title = uri.getLastPathSegment() == null ? "Audio lokal" : uri.getLastPathSegment();
                String artist = "File dari perangkat";
                String album = "";
                long duration = 0L;
                String artwork = "";
                MediaMetadataRetriever retriever = new MediaMetadataRetriever();
                try {
                    retriever.setDataSource(appContext, uri);
                    String extracted = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE);
                    if (extracted != null && !extracted.trim().isEmpty()) title = extracted.trim();
                    extracted = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST);
                    if (extracted != null && !extracted.trim().isEmpty()) artist = extracted.trim();
                    extracted = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUM);
                    if (extracted != null) album = extracted;
                    extracted = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
                    if (extracted != null) duration = Long.parseLong(extracted);
                    byte[] picture = retriever.getEmbeddedPicture();
                    // Avoid writing unexpectedly large cover-art blobs from untrusted files.
                    if (picture != null && picture.length > 0 && picture.length <= 5 * 1024 * 1024) {
                        File dir = new File(appContext.getFilesDir(), "music-artwork");
                        if (!dir.exists() && !dir.mkdirs() && !dir.isDirectory()) {
                            Log.w(TAG, "Could not create local music artwork directory.");
                        } else {
                            File image = new File(dir, Integer.toHexString(uri.toString().hashCode()) + ".jpg");
                            try (FileOutputStream output = new FileOutputStream(image)) {
                                output.write(picture);
                            }
                            artwork = Uri.fromFile(image).toString();
                        }
                    }
                } catch (Exception error) {
                    Log.w(TAG, "Could not read metadata for selected local audio.", error);
                } finally {
                    try { retriever.release(); } catch (Exception ignored) {}
                }

                MusicTrack track = new MusicTrack(uri.toString(), title, artist, album,
                        artwork, uri.toString(), "local", "", duration, false);
                main.post(() -> {
                    if (activityDestroyed || isFinishing() || isDestroyed()) return;
                    saveTrack(track);
                    toast("Ditambahkan: " + track.title);
                    if ("library".equals(page) || "home".equals(page)) showPage(page);
                });
            });
        } catch (java.util.concurrent.RejectedExecutionException ignored) {
            if (!activityDestroyed) toast("Impor audio belum dapat dimulai. Coba lagi.");
        }
    }

    private void showAddStreamDialog() {
        LinearLayout form = column();
        form.setPadding(dp(6), dp(8), dp(6), dp(2));
        EditText title = field("Judul lagu");
        EditText artist = field("Nama artis");
        EditText url = field("URL audio HTTPS");
        url.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        form.addView(title);
        form.addView(artist);
        form.addView(url);
        new AlertDialog.Builder(this).setTitle("Tambahkan streaming URL").setView(form)
                .setNegativeButton("Batal", null)
                .setPositiveButton("Tambahkan", (dialog, which) -> {
                    String address = url.getText().toString().trim();
                    Uri parsed = Uri.parse(address);
                    if (!"https".equalsIgnoreCase(parsed.getScheme()) || parsed.getHost() == null) {
                        toast("Gunakan tautan audio HTTPS yang valid.");
                        return;
                    }
                    String name = title.getText().toString().trim();
                    if (name.isEmpty()) name = parsed.getLastPathSegment() == null ? "Streaming audio" : parsed.getLastPathSegment();
                    String performer = artist.getText().toString().trim();
                    if (performer.isEmpty()) performer = "Streaming URL";
                    MusicTrack track = new MusicTrack("url-" + UUID.randomUUID(), name, performer,
                            "", "", address, "url", address, 0L, false);
                    saveTrack(track);
                    toast("URL ditambahkan ke koleksi.");
                    showPage("library");
                }).show();
    }

    private void showTrackActionsDialog(MusicTrack track) {
        if (track == null) return;
        List<String> options = new ArrayList<>();
        options.add("Simpan ke koleksi");
        options.add(favorites.contains(track.key()) ? "Hapus dari favorit" : "Tambah ke favorit");
        options.add("Tambah ke playlist");

        int playNextIndex = -1;
        int addQueueIndex = -1;
        if (isNativePlayableTrack(track)) {
            playNextIndex = options.size();
            options.add("Putar berikutnya");
            addQueueIndex = options.size();
            options.add("Tambahkan ke antrean");
        }

        boolean hasSource = track.sourceUrl != null && track.sourceUrl.startsWith("https://");
        boolean hasLicense = track.license != null && !track.license.isEmpty();
        boolean offline = "offline".equals(track.source);
        boolean canDownload = canDownloadOffline(track);
        int sourceIndex = -1;
        int licenseIndex = -1;
        int downloadIndex = -1;
        int removeIndex = -1;
        if (hasSource && !BuildConfig.VELORA_STANDALONE) {
            sourceIndex = options.size();
            options.add("Info sumber katalog");
        }
        if (hasLicense) {
            licenseIndex = options.size();
            options.add(BuildConfig.VELORA_STANDALONE ? "Detail & kredit lagu" : "Info lisensi & atribusi");
        }
        if (canDownload) {
            downloadIndex = options.size();
            options.add("Unduh offline");
        }
        if (offline) {
            removeIndex = options.size();
            options.add("Hapus unduhan offline");
        }

        final int selectedPlayNextIndex = playNextIndex;
        final int selectedAddQueueIndex = addQueueIndex;
        final int selectedSourceIndex = sourceIndex;
        final int selectedLicenseIndex = licenseIndex;
        final int selectedDownloadIndex = downloadIndex;
        final int selectedRemoveIndex = removeIndex;

        new AlertDialog.Builder(this).setTitle(BuildConfig.VELORA_STANDALONE ? VeloraDisplayMetadata.title(track.title,track.artist) : track.title)
                .setItems(options.toArray(new String[0]), (dialog, which) -> {
                    if (which == 0) {
                        saveTrack(track);
                        toast("Disimpan ke koleksi.");
                        if ("library".equals(page)) showPage("library");
                    } else if (which == 1) {
                        toggleFavorite(track);
                        if ("library".equals(page)) showPage("library");
                    } else if (which == 2) {
                        showAddToPlaylistDialog(track);
                    } else if (which == selectedPlayNextIndex && selectedPlayNextIndex >= 0) {
                        addTrackToQueue(track, true);
                    } else if (which == selectedAddQueueIndex && selectedAddQueueIndex >= 0) {
                        addTrackToQueue(track, false);
                    } else if (which == selectedSourceIndex && selectedSourceIndex >= 0) {
                        showTrackSourceInfo(track);
                    } else if (which == selectedLicenseIndex && selectedLicenseIndex >= 0) {
                        showLicenseInfo(track);
                    } else if (which == selectedDownloadIndex && selectedDownloadIndex >= 0) {
                        downloadTrackOffline(track);
                    } else if (which == selectedRemoveIndex && selectedRemoveIndex >= 0) {
                        removeOfflineTrack(track);
                    }
                }).show();
    }

    private void addTrackToQueue(MusicTrack track, boolean playNext) {
        if (!isNativePlayableTrack(track)) {
            toast("Lagu ini tidak memiliki stream audio langsung yang didukung Auralys.");
            return;
        }
        trackIndex.put(track.key(), track);

        if (controller == null) {
            if (pendingTrack == null) {
                pendingTrack = track;
                pendingQueue = Collections.singletonList(track);
                toast("Lagu akan diputar setelah pemutar siap.");
                return;
            }

            List<MusicTrack> queued = pendingQueue == null
                    ? new ArrayList<>() : new ArrayList<>(pendingQueue);
            int selectedIndex = -1;
            for (int i = 0; i < queued.size(); i++) {
                if (queued.get(i).key().equals(pendingTrack.key())) {
                    selectedIndex = i;
                    break;
                }
            }
            if (selectedIndex < 0) {
                queued.add(0, pendingTrack);
                selectedIndex = 0;
            }
            for (MusicTrack queuedTrack : queued) {
                if (queuedTrack.key().equals(track.key())) {
                    toast("Lagu sudah ada di antrean.");
                    return;
                }
            }
            int insertionIndex = playNext
                    ? Math.min(selectedIndex + 1, queued.size()) : queued.size();
            queued.add(insertionIndex, track);
            pendingQueue = queued;
            toast(playNext ? "Lagu akan diputar berikutnya." : "Ditambahkan ke antrean.");
            return;
        }

        if (!controller.isCommandAvailable(Player.COMMAND_CHANGE_MEDIA_ITEMS)) {
            toast("Pemutar tidak mengizinkan perubahan antrean.");
            return;
        }
        int count = controller.getMediaItemCount();
        if (count <= 0) {
            playTrack(track, Collections.singletonList(track));
            return;
        }
        for (int i = 0; i < count; i++) {
            MediaItem item = controller.getMediaItemAt(i);
            if (item != null && track.key().equals(item.mediaId)) {
                toast("Lagu sudah ada di antrean.");
                return;
            }
        }

        int currentIndex = controller.getCurrentMediaItemIndex();
        int insertionIndex = playNext && currentIndex >= 0
                ? Math.min(currentIndex + 1, count) : count;
        controller.addMediaItem(insertionIndex, track.toMediaItem());
        persistPlaybackQueue();
        toast(playNext ? "Lagu akan diputar berikutnya." : "Ditambahkan ke antrean.");
    }

    private void showLicenseInfo(MusicTrack track) {
        StringBuilder details = new StringBuilder();
        details.append("Pencipta: ").append(track.artist);
        if (!track.provider.isEmpty()) details.append("\nSumber katalog: ").append(track.provider);
        details.append("\nLisensi: ").append(track.license);
        if (!track.attribution.isEmpty()) {
            details.append("\n\nAtribusi:\n").append(track.attribution);
        }
        if(!track.licenseUrl.isEmpty() && !track.attribution.contains(track.licenseUrl)) details.append("\n").append(track.licenseUrl);
        AlertDialog.Builder credit = new AlertDialog.Builder(this)
                .setTitle(BuildConfig.VELORA_STANDALONE ? "Kredit lagu" : "Lisensi & atribusi")
                .setMessage(details.toString())
                .setPositiveButton("Tutup", null);
        if(!BuildConfig.VELORA_STANDALONE) credit.setNegativeButton("Info sumber",(d,w)->showTrackSourceInfo(track));
        credit.show();
    }

    private void showTrackSourceInfo(MusicTrack track) {
        if (track == null) {
            toast("Info lagu tidak tersedia.");
            return;
        }
        String provider = track.provider == null || track.provider.isEmpty()
                ? sourceLabel(track.source) : track.provider;
        StringBuilder details = new StringBuilder();
        details.append("Katalog: ").append(provider);
        details.append("\nArtis: ").append(track.artist);
        if (track.album != null && !track.album.isEmpty()) {
            details.append("\nAlbum: ").append(track.album);
        }
        if (track.durationMs > 0) {
            details.append("\nDurasi: ").append(formatDuration(track.durationMs));
        }
        if (track.license != null && !track.license.isEmpty()) {
            details.append("\nLisensi: ").append(track.license);
        }
        if (track.licenseUrl != null && !track.licenseUrl.isEmpty()) {
            details.append("\nURL lisensi: ").append(track.licenseUrl);
        }
        if (track.attribution != null && !track.attribution.isEmpty()) {
            details.append("\nAtribusi: ").append(track.attribution);
        }
        if (track.licenseUrl != null && !track.licenseUrl.isEmpty()) {
            details.append("\nTautan lisensi: ").append(track.licenseUrl);
        }
        details.append("\n\nStatus audio: ")
                .append(isNativePlayableTrack(track)
                        ? "Stream langsung tersedia di pemutar internal Auralys."
                        : ProviderPlaybackRegistry.playbackRequirement(track.source));
        details.append("\nMetadata katalog tidak otomatis memberikan hak pemutaran atau akses ke file audio penuh.");
        new AlertDialog.Builder(this)
                .setTitle("Info sumber")
                .setMessage(details.toString())
                .setPositiveButton("Tutup", null)
                .show();
    }

    private void toggleFavorite(MusicTrack track) {
        saveTrack(track);
        if (favorites.contains(track.key())) favorites.remove(track.key());
        else favorites.add(track.key());
        persistStore();
        loadRecommendations();
        toast(favorites.contains(track.key()) ? "Ditambahkan ke favorit." : "Dihapus dari favorit.");
    }

    private void saveTrack(MusicTrack track) {
        trackIndex.put(track.key(), track);
        for (MusicTrack existing : library) {
            if (existing.key().equals(track.key())) {
                persistStore();
                return;
            }
        }
        library.add(0, track);
        persistStore();
    }

    private void addHistory(MusicTrack track) {
        if (track == null) return;
        trackIndex.put(track.key(), track);
        history.removeIf(item -> item.key().equals(track.key()));
        history.add(0, track);
        while (history.size() > 500) history.remove(history.size() - 1);
        persistStore();
        if (!recommendationSeedArtist().equals(recommendationArtistSeed)) loadRecommendations();
    }

    private void startPlaylistImport() {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                "text/csv", "text/plain", "audio/x-mpegurl",
                "application/vnd.apple.mpegurl", "application/x-mpegURL"
        });
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        playlistImportLauncher.launch(intent);
    }

    private void startPlaylistExport(String format) {
        if (selectedPlaylist == null || !playlists.containsKey(selectedPlaylist)) {
            toast("Pilih playlist yang ingin diekspor.");
            return;
        }
        pendingPlaylistExportName = selectedPlaylist;
        pendingPlaylistExportFormat = "csv".equalsIgnoreCase(format) ? "csv" : "m3u";
        String safeName = selectedPlaylist.replaceAll("[^\\p{L}\\p{N} _-]", "_").trim();
        if (safeName.isEmpty()) safeName = "auralys-playlist";
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("csv".equals(pendingPlaylistExportFormat) ? "text/csv" : "audio/x-mpegurl");
        intent.putExtra(Intent.EXTRA_TITLE, safeName + ("csv".equals(pendingPlaylistExportFormat) ? ".csv" : ".m3u"));
        playlistExportLauncher.launch(intent);
    }

    private void exportPlaylistToUri(Uri uri) {
        List<MusicTrack> tracks = getPlaylistTracks(pendingPlaylistExportName);
        if (tracks.isEmpty()) {
            toast("Playlist tidak memiliki lagu yang dapat diekspor.");
            return;
        }
        try (OutputStream output = getContentResolver().openOutputStream(uri)) {
            if (output == null) throw new java.io.IOException("File tujuan tidak dapat dibuka.");
            if ("csv".equals(pendingPlaylistExportFormat)) {
                PlaylistInterchange.exportCsv(tracks, output);
            } else {
                PlaylistInterchange.exportM3u(tracks, output);
            }
            toast("Playlist berhasil diekspor sebagai " + pendingPlaylistExportFormat.toUpperCase(Locale.ROOT) + ".");
        } catch (Exception error) {
            toast("Ekspor playlist gagal: " + error.getMessage());
        }
    }

    private List<MusicTrack> getPlaylistTracks(String name) {
        ArrayList<MusicTrack> result = new ArrayList<>();
        ArrayList<String> ids = playlists.get(name);
        if (ids == null) return result;
        for (String id : ids) {
            MusicTrack track = trackIndex.get(id);
            if (isDisplayableTrack(track)) result.add(track);
        }
        return result;
    }

    private void importPlaylist(Uri uri) {
        final List<PlaylistInterchange.Entry> entries;
        try (InputStream input = getContentResolver().openInputStream(uri)) {
            if (input == null) throw new java.io.IOException("File playlist tidak dapat dibuka.");
            entries = PlaylistInterchange.parse(input);
        } catch (Exception error) {
            toast("Impor playlist gagal: " + error.getMessage());
            return;
        }
        if (entries.isEmpty()) {
            toast("File tidak berisi entri playlist yang dapat dibaca.");
            return;
        }

        EditText name = field("Nama playlist baru");
        name.setText("Playlist impor " + (playlists.size() + 1));
        new AlertDialog.Builder(this)
                .setTitle("Simpan playlist impor")
                .setMessage(entries.size() + " entri ditemukan. Entri tanpa stream yang cocok akan dilewati.")
                .setView(name)
                .setNegativeButton("Batal", null)
                .setPositiveButton("Impor", (dialog, which) -> {
                    String playlistName = name.getText().toString().trim();
                    if (playlistName.isEmpty()) {
                        toast("Nama playlist belum diisi.");
                        return;
                    }
                    ArrayList<String> ids = playlists.get(playlistName);
                    if (ids == null) {
                        ids = new ArrayList<>();
                        playlists.put(playlistName, ids);
                    }
                    int added = 0;
                    int skipped = 0;
                    for (PlaylistInterchange.Entry entry : entries) {
                        MusicTrack track = findImportedTrack(entry);
                        if (track == null && isValidImportedStream(entry.url)) {
                            String title = entry.title.isEmpty() ? "Audio impor" : entry.title;
                            String artist = entry.artist.isEmpty() ? "Imported audio" : entry.artist;
                            track = new MusicTrack("url-" + UUID.randomUUID(), title, artist,
                                    entry.album, entry.artworkUrl, entry.url, "url",
                                    entry.url, entry.durationMs, false);
                            trackIndex.put(track.key(), track);
                            library.add(0, track);
                        }
                        if (track == null) {
                            skipped++;
                            continue;
                        }
                        if (!ids.contains(track.key())) {
                            ids.add(track.key());
                            added++;
                        }
                    }
                    persistStore();
                    selectedPlaylist = playlistName;
                    showPage("playlists");
                    toast(added + " lagu dimasukkan ke playlist" +
                            (skipped > 0 ? "; " + skipped + " entri tidak memiliki stream yang cocok." : "."));
                })
                .show();
    }

    private MusicTrack findImportedTrack(PlaylistInterchange.Entry entry) {
        if (entry == null || entry.title.isEmpty()) return null;
        String wantedTitle = normalizeTrackTitle(entry.title);
        String wantedArtist = normalizeTrackTitle(entry.artist);
        for (MusicTrack track : trackIndex.values()) {
            if (!normalizeTrackTitle(track.title).equals(wantedTitle)) continue;
            if (!wantedArtist.isEmpty()
                    && !normalizeTrackTitle(track.artist).equals(wantedArtist)) continue;
            if (entry.url.isEmpty() || entry.url.equals(track.playableUrl())
                    || entry.url.equals(track.streamUrl) || entry.url.equals(track.sourceUrl)) {
                return track;
            }
        }
        return null;
    }

    private boolean isValidImportedStream(String address) {
        if (address == null || address.trim().isEmpty()) return false;
        try {
            Uri uri = Uri.parse(address.trim());
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null;
        } catch (Exception ignored) {
            return false;
        }
    }

    private void createPlaylist() {
        EditText name = field("Nama playlist");
        new AlertDialog.Builder(this).setTitle("Buat playlist").setView(name)
                .setNegativeButton("Batal", null)
                .setPositiveButton("Buat", (dialog, which) -> {
                    String value = name.getText().toString().trim();
                    if (value.isEmpty()) { toast("Nama playlist belum diisi."); return; }
                    if (!playlists.containsKey(value)) playlists.put(value, new ArrayList<>());
                    selectedPlaylist = value;
                    persistStore();
                    showPage("playlists");
                }).show();
    }

    private void showAddToPlaylistDialog(MusicTrack track) {
        if (playlists.isEmpty()) {
            EditText name = field("Nama playlist");
            new AlertDialog.Builder(this).setTitle("Buat playlist untuk lagu ini").setView(name)
                    .setNegativeButton("Batal", null)
                    .setPositiveButton("Buat", (d, w) -> {
                        String value = name.getText().toString().trim();
                        if (value.isEmpty()) { toast("Nama playlist belum diisi."); return; }
                        ArrayList<String> ids = new ArrayList<>();
                        ids.add(track.key());
                        playlists.put(value, ids);
                        saveTrack(track);
                        selectedPlaylist = value;
                        persistStore();
                        showPage("playlists");
                    }).show();
            return;
        }
        String[] names = playlists.keySet().toArray(new String[0]);
        new AlertDialog.Builder(this).setTitle("Tambah ke playlist").setItems(names, (d, which) -> {
            ArrayList<String> ids = playlists.get(names[which]);
            if (ids != null && !ids.contains(track.key())) ids.add(track.key());
            saveTrack(track);
            persistStore();
            toast("Ditambahkan ke " + names[which]);
        }).show();
    }

    private boolean queueRowStillCurrent(int index, MediaItem expected, AlertDialog dialog) {
        if(controller != null && index >= 0 && index < controller.getMediaItemCount()
                && expected != null && expected.equals(controller.getMediaItemAt(index))) return true;
        dialog.dismiss();
        toast("Antrean berubah. Pilih ulang lagu.");
        showQueueDialog();
        return false;
    }

    private void confirmClearQueue(AlertDialog parent) {
        new AlertDialog.Builder(this).setTitle("Kosongkan antrean?")
            .setMessage("Pemutaran akan berhenti. Lagu di pustaka dan playlist tetap tersimpan.")
            .setNegativeButton("Batal",null)
            .setPositiveButton("Kosongkan",(d,w)->{
                if(controller==null || !controller.isCommandAvailable(Player.COMMAND_CHANGE_MEDIA_ITEMS)) return;
                controller.clearMediaItems(); persistPlaybackQueue();
                currentTrack=null; parent.dismiss(); updateMiniPlayer();
                if("now".equals(page)) closeNowPlaying();
            }).show();
    }

    private void showQueueDialog() {
        if (controller == null || controller.getMediaItemCount() == 0) {
            toast("Antrean pemutaran masih kosong.");
            return;
        }
        LinearLayout list = column();
        list.setPadding(dp(12), dp(8), dp(12), dp(8));
        ScrollView scrollQueue = new ScrollView(this);
        scrollQueue.setFillViewport(true);
        scrollQueue.addView(list);
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Antrean pemutaran · " + controller.getMediaItemCount() + " lagu")
                .setView(scrollQueue)
                .setNeutralButton("Kosongkan", null)
                .setNegativeButton("Tutup", null)
                .create();

        for (int i = 0; i < controller.getMediaItemCount(); i++) {
            final int index = i;
            MediaItem item = controller.getMediaItemAt(i);
            MusicTrack track = item == null ? null : trackIndex.get(item.mediaId);
            if (track == null) continue;
            LinearLayout queueRow = row();
            queueRow.setGravity(Gravity.CENTER_VERTICAL);
            queueRow.setPadding(dp(11), dp(8), dp(8), dp(8));
            boolean playingNow = index == controller.getCurrentMediaItemIndex();
            queueRow.setBackground(outlined(PANEL, playingNow ? accentColor : LINE,16));
            ImageView queueCover = coverView(44);
            loadArtwork(queueCover,track); queueRow.addView(queueCover);

            LinearLayout meta = column();
            meta.setPadding(dp(9),0,dp(4),0);
            String currentMarker = playingNow ? "▶ " : "";
            String displayTitle = BuildConfig.VELORA_STANDALONE ? VeloraDisplayMetadata.title(track.title,track.artist) : track.title;
            TextView title = text(currentMarker + (index + 1) + ". " + displayTitle, 13, TEXT, true);
            title.setMaxLines(1);
            String details = BuildConfig.VELORA_STANDALONE ? veloraSearchArtist(track) : track.artist;
            if (!BuildConfig.VELORA_STANDALONE && track.durationMs > 0) details += " · " + formatDuration(track.durationMs);
            if ("apple_catalog".equals(track.source)) {
                details += " · Buka di Apple Music";
            }
            TextView artist = text(details, 10, MUTED, false);
            artist.setMaxLines(1);
            meta.addView(title);
            if(!details.isEmpty()) meta.addView(artist);
            queueRow.addView(meta, new LinearLayout.LayoutParams(0, -2, 1));

            LinearLayout actions = row();
            actions.setGravity(Gravity.CENTER_VERTICAL);
            TextView moveUp = text("↑", 16, index > 0 ? TEXT : MUTED, true);
            moveUp.setGravity(Gravity.CENTER);
            moveUp.setEnabled(index > 0);
            moveUp.setAlpha(index > 0 ? 1.0f : 0.35f);
            moveUp.setContentDescription("Pindahkan " + displayTitle + " ke atas");
            TextView moveDown = text("↓", 16,
                    index < controller.getMediaItemCount() - 1 ? TEXT : MUTED, true);
            moveDown.setGravity(Gravity.CENTER);
            moveDown.setEnabled(index < controller.getMediaItemCount() - 1);
            moveDown.setAlpha(index < controller.getMediaItemCount() - 1 ? 1.0f : 0.35f);
            moveDown.setContentDescription("Pindahkan " + displayTitle + " ke bawah");
            TextView remove = text("×", 21, MUTED, true);
            remove.setGravity(Gravity.CENTER);
            remove.setContentDescription("Hapus " + displayTitle + " dari antrean");
            actions.addView(moveUp, new LinearLayout.LayoutParams(dp(40), dp(48)));
            actions.addView(moveDown, new LinearLayout.LayoutParams(dp(40), dp(48)));
            actions.addView(remove, new LinearLayout.LayoutParams(dp(40), dp(48)));
            queueRow.addView(actions, new LinearLayout.LayoutParams(-2, dp(48)));

            queueRow.setOnClickListener(v -> {
                if (!queueRowStillCurrent(index,item,dialog)) return;
                controller.seekTo(index, 0L);
                controller.play();
                dialog.dismiss();
            });
            moveUp.setOnClickListener(v -> { if(queueRowStillCurrent(index,item,dialog)) moveQueueItem(index,index-1,dialog); });
            moveDown.setOnClickListener(v -> { if(queueRowStillCurrent(index,item,dialog)) moveQueueItem(index,index+1,dialog); });
            remove.setOnClickListener(v -> {
                if (!queueRowStillCurrent(index,item,dialog)) return;
                if (!controller.isCommandAvailable(Player.COMMAND_CHANGE_MEDIA_ITEMS)) {
                    toast("Pemutar tidak mengizinkan perubahan antrean.");
                    return;
                }
                controller.removeMediaItem(index);
                persistPlaybackQueue();
                dialog.dismiss();
                if(controller.getMediaItemCount()==0){currentTrack=null;updateMiniPlayer();if("now".equals(page))closeNowPlaying();}
                else showQueueDialog();
            });
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
            params.setMargins(0, 0, 0, dp(7));
            list.addView(queueRow, params);
        }
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener(v -> confirmClearQueue(dialog));
    }

    private void moveQueueItem(int fromIndex, int toIndex, AlertDialog dialog) {
        if (controller == null) return;
        if (!controller.isCommandAvailable(Player.COMMAND_CHANGE_MEDIA_ITEMS)) {
            toast("Pemutar tidak mengizinkan perubahan antrean.");
            return;
        }
        int count = controller.getMediaItemCount();
        if (fromIndex < 0 || toIndex < 0 || fromIndex >= count
                || toIndex >= count || fromIndex == toIndex) return;
        controller.moveMediaItem(fromIndex, toIndex);
        persistPlaybackQueue();
        dialog.dismiss();
        showQueueDialog();
    }

    private String playbackSpeedLabel(float speed) {
        if (Math.abs(speed - Math.round(speed)) < 0.001f) {
            return String.format(Locale.US, "%.1f×", speed);
        }
        return String.format(Locale.US, "%.2f", speed).replaceAll("0+$", "") + "×";
    }

    private void showPlaybackSpeedDialog() {
        if (controller == null) { toast("Pemutar belum siap."); return; }
        LinearLayout content = column();
        content.setPadding(dp(16), dp(12), dp(16), dp(6));
        TextView value = serifText(playbackSpeedLabel(playbackSpeed), 28, TEXT, true);
        value.setGravity(Gravity.CENTER);
        content.addView(value);
        SeekBar speed = new SeekBar(this);
        speed.setMax(35);
        speed.setProgress(Math.max(0, Math.min(35, Math.round((playbackSpeed - 0.25f) / 0.05f))));
        speed.setProgressTintList(android.content.res.ColorStateList.valueOf(accentColor));
        speed.setThumbTintList(android.content.res.ColorStateList.valueOf(accentColor));
        content.addView(speed);
        TextView range = text("0,25×  —  2,00×", 10, MUTED, false);
        range.setGravity(Gravity.CENTER);
        content.addView(range);

        LinearLayout speedPresets = row();
        float[] commonSpeeds = {0.5f, 0.75f, 1.0f, 1.25f, 1.5f, 2.0f};
        for (float preset : commonSpeeds) {
            TextView chip = pill(playbackSpeedLabel(preset), PANEL, TEXT);
            chip.setTextSize(10);
            chip.setBackground(outlined(PANEL, LINE, 14));
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(0, dp(40), 1);
            params.setMargins(dp(2), dp(7), dp(2), dp(5));
            speedPresets.addView(chip, params);
            chip.setOnClickListener(v -> {
                playbackSpeed = preset;
                speed.setProgress(Math.round((preset - 0.25f) / 0.05f));
                value.setText(playbackSpeedLabel(preset));
                applyPlaybackParameters();
            });
        }
        content.addView(speedPresets);

        CheckBox pitch = new CheckBox(this);
        pitch.setText("Jaga nada (pitch lock)");
        pitch.setTextColor(TEXT);
        pitch.setButtonTintList(android.content.res.ColorStateList.valueOf(accentColor));
        pitch.setChecked(playbackPitchLock);
        content.addView(pitch);
        TextView pitchNote = text("Aktif: nada tetap stabil. Nonaktif: nada ikut naik atau turun bersama kecepatan.", 10, MUTED, false);
        pitchNote.setPadding(dp(3), 0, dp(3), dp(6));
        content.addView(pitchNote);

        TextView effectsLabel = text("Efek cepat", 12, MUTED, true);
        effectsLabel.setPadding(0, dp(7), 0, dp(4));
        content.addView(effectsLabel);
        LinearLayout effects = row();
        String[] effectNames = {"Slowed + Reverb", "Nightcore", "Slow-mo", "Normal"};
        String[] effectIds = {"slowed", "nightcore", "slow", "normal"};
        for (int i = 0; i < effectNames.length; i++) {
            final String effectId = effectIds[i];
            TextView chip = pill(effectNames[i], PANEL, TEXT);
            chip.setTextSize(9);
            chip.setBackground(outlined(PANEL, LINE, 14));
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(0, dp(44), 1);
            params.setMargins(dp(2), 0, dp(2), 0);
            effects.addView(chip, params);
            chip.setOnClickListener(v -> {
                if ("slowed".equals(effectId)) {
                    playbackSpeed = 0.85f;
                    playbackPitchLock = false;
                    reverbLevel = 35;
                } else if ("nightcore".equals(effectId)) {
                    playbackSpeed = 1.25f;
                    playbackPitchLock = false;
                    reverbLevel = 0;
                } else if ("slow".equals(effectId)) {
                    playbackSpeed = 0.5f;
                    playbackPitchLock = true;
                    reverbLevel = 0;
                } else {
                    playbackSpeed = 1.0f;
                    playbackPitchLock = true;
                    reverbLevel = 0;
                }
                speed.setProgress(Math.round((playbackSpeed - 0.25f) / 0.05f));
                value.setText(playbackSpeedLabel(playbackSpeed));
                pitch.setChecked(playbackPitchLock);
                applyPlaybackParameters();
                applyReverbLevel();
                persistAppearance();
            });
        }
        content.addView(effects);

        speed.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                if (!fromUser) return;
                playbackSpeed = 0.25f + progress * 0.05f;
                playbackSpeed = Math.max(0.25f, Math.min(2.0f, playbackSpeed));
                value.setText(playbackSpeedLabel(playbackSpeed));
                applyPlaybackParameters();
            }
            @Override public void onStartTrackingTouch(SeekBar seekBar) {}
            @Override public void onStopTrackingTouch(SeekBar seekBar) { persistAppearance(); }
        });
        pitch.setOnCheckedChangeListener((button, checked) -> {
            playbackPitchLock = checked;
            applyPlaybackParameters();
            persistAppearance();
        });

        new AlertDialog.Builder(this).setTitle("Kecepatan & Slow-mo")
                .setView(content)
                .setPositiveButton("Selesai", (dialog, which) -> persistAppearance())
                .setNegativeButton("Tutup", null)
                .show();
    }

    private void applyPlaybackParameters() {
        if (controller == null) return;
        try {
            float speed = Math.max(0.25f, Math.min(2.0f, playbackSpeed));
            float pitch = playbackPitchLock ? 1.0f : speed;
            controller.setPlaybackParameters(new PlaybackParameters(speed, pitch));
            if (nowSpeedButton != null) {
                nowSpeedButton.setText(playbackSpeedLabel(speed));
                nowSpeedButton.setContentDescription("Kecepatan pemutaran " + nowSpeedButton.getText());
            }
        } catch (Exception error) {
            Log.w(TAG, "Could not apply playback speed or pitch.", error);
            toast("Pengaturan kecepatan tidak didukung oleh pemutar ini.");
        }
    }

    private void showSleepTimerDialog() {
        final String[] labels = {
                "15 menit", "30 menit", "45 menit", "60 menit", "90 menit",
                "30 menit · fade-out 30 detik", "Setelah lagu ini selesai", "Matikan timer"
        };
        final long[] delays = {900000L, 1800000L, 2700000L, 3600000L, 5400000L, 1800000L, 0L, 0L};
        new AlertDialog.Builder(this)
                .setTitle("Timer tidur")
                .setItems(labels, (dialog, which) -> {
                    if (which == labels.length - 1) {
                        cancelSleepTimer();
                        toast("Timer tidur dimatikan.");
                    } else if (which == labels.length - 2) {
                        startSleepTimer(0L, 0L, true);
                        toast("Musik akan berhenti setelah lagu ini selesai.");
                    } else {
                        long fadeOutMs = which == 5 ? 30000L : 0L;
                        startSleepTimer(delays[which], fadeOutMs, false);
                        toast(fadeOutMs > 0L
                                ? "Musik akan dijeda dalam 30 menit dengan fade-out 30 detik."
                                : "Musik akan dijeda dalam " + labels[which] + ".");
                    }
                })
                .setNegativeButton("Batal", null)
                .show();
    }

    private void startSleepTimer(long delayMs, long fadeOutMs, boolean endOfTrack) {
        Intent command = new Intent(this, MusicPlaybackService.class)
                .setAction(MusicPlaybackService.ACTION_SET_SLEEP_TIMER)
                .putExtra(MusicPlaybackService.EXTRA_SLEEP_TIMER_DELAY_MS, Math.max(0L, delayMs))
                .putExtra(MusicPlaybackService.EXTRA_SLEEP_TIMER_FADE_OUT_MS, Math.max(0L, fadeOutMs))
                .putExtra(MusicPlaybackService.EXTRA_SLEEP_TIMER_END_OF_TRACK, endOfTrack);
        startService(command);
    }

    private void cancelSleepTimer() {
        startService(new Intent(this, MusicPlaybackService.class)
                .setAction(MusicPlaybackService.ACTION_CANCEL_SLEEP_TIMER));
    }

    private void showVolumeDialog() {
        if (controller == null) { toast("Pemutar belum siap."); return; }
        LinearLayout content = column();
        content.setPadding(dp(18), dp(12), dp(18), dp(8));
        TextView label = text("Volume pemutar", 12, MUTED, true);
        SeekBar volume = new SeekBar(this);
        volume.setMax(100);
        volume.setProgress(Math.round(controller.getVolume() * 100f));
        volume.setProgressTintList(android.content.res.ColorStateList.valueOf(accentColor));
        volume.setThumbTintList(android.content.res.ColorStateList.valueOf(accentColor));
        content.addView(label);
        content.addView(volume);
        volume.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                if (fromUser && controller != null) controller.setVolume(progress / 100f);
            }
            @Override public void onStartTrackingTouch(SeekBar seekBar) {}
            @Override public void onStopTrackingTouch(SeekBar seekBar) {}
        });
        new AlertDialog.Builder(this).setTitle("Volume")
                .setView(content).setPositiveButton("Selesai", null).show();
    }

    private void clearLegacyImportedLyrics() {
        SharedPreferences preferences = getSharedPreferences(PREFS, MODE_PRIVATE);
        SharedPreferences.Editor editor = preferences.edit();
        boolean changed = false;
        for (String key : preferences.getAll().keySet()) {
            if (key.startsWith("lyrics:")) {
                editor.remove(key);
                changed = true;
            }
        }
        if (changed) editor.apply();
    }

    private void showLyrics() {
        if (currentTrack == null) {
            toast("Pilih lagu terlebih dahulu.");
            return;
        }
        MusicTrack track = currentTrack;
        // Lirava online lyrics never fall back to the old stored/catalogue engine.
        // Local recordings keep user-owned LRC/TXT and embedded lyrics.
        if (BuildConfig.VELORA_LIRAVA_PREVIEW && !isVeloraDeviceTrack(track)) {
            startVeloraLyricsLookup(track, true);
            return;
        }
        String saved = manualLyrics.getOrDefault(track.key(), "");
        if (!saved.trim().isEmpty()) {
            if (BuildConfig.VELORA_STANDALONE) {
                openVeloraManualLyrics(track, saved);
                return;
            }
            List<LyricsSource.TimedLine> importedLines = LyricsSource.parseSyncedLyrics(saved);
            boolean synchronizedImport = !importedLines.isEmpty();
            LyricsSource.LyricsResult local = new LyricsSource.LyricsResult(
                    track.title, track.artist, synchronizedImport ? saved : "",
                    synchronizedImport ? "" : saved, track.durationMs,
                    synchronizedImport ? "LRC manual di perangkat" : "TXT manual di perangkat",
                    synchronizedImport ? "LRC diimpor dan mengikuti timestamp file." :
                            "Teks lirik disimpan secara lokal tanpa timestamp buatan.",
                    false, 0, synchronizedImport ? "provider" : "plain", 0L, importedLines);
            showLyricsDialog(track, local);
            return;
        }
        if (BuildConfig.VELORA_STANDALONE) {
            VeloraLyricTimeline licensed = VeloraLicensedLyrics.forTrack(track);
            if (licensed != null && isCurrentLyricsRecording(track)) openVeloraLicensedLyrics(track, licensed);
            else if (isVeloraDeviceTrack(track)) openVeloraEmbeddedLyrics(track);
            else startVeloraLyricsLookup(track, true);
        } else lookupCatalogLyrics(track, false);
    }

    private void openVeloraEmbeddedLyrics(MusicTrack track) {
        if (!isCurrentLyricsRecording(track)) return;
        cancelVeloraLyricsLookup();
        closeVeloraLyricsScreen();
        Dialog dialog = new Dialog(this, android.R.style.Theme_Material_NoActionBar);
        veloraLyricsScreen = dialog;
        dialog.setOnDismissListener(ignored -> {
            if (veloraLyricsScreen == dialog) clearVeloraLyricsScreenBinding();
        });
        showVeloraLyricsStatus(dialog, track, VeloraLyricsState.LOCAL_LOADING);
        try {
            localAudioIo.execute(() -> {
                VeloraEmbeddedLyrics.Tag found = null;
                Uri uri = Uri.parse(track.playableUrl());
                try {
                    if ("file".equals(uri.getScheme()) && uri.getPath() != null) {
                        try (InputStream input = new java.io.FileInputStream(uri.getPath())) {
                            found = VeloraEmbeddedLyrics.read(input);
                        }
                    } else if ("content".equals(uri.getScheme()) && isVeloraDeviceContent(uri)) {
                        try (InputStream input = getContentResolver().openInputStream(uri)) {
                            if (input != null) found = VeloraEmbeddedLyrics.read(input);
                        }
                    }
                } catch (Exception unreadableOrUnsupported) {
                    // Absent/unreadable tags are a local miss, never an online retry.
                }
                VeloraEmbeddedLyrics.Tag tag = found;
                main.post(() -> {
                    if (veloraLyricsScreen != dialog || !dialog.isShowing()) return;
                    if (!isCurrentLyricsRecording(track)) {
                        closeVeloraLyricsScreen();
                        return;
                    }
                    // An imported sidecar always outranks the embedded tag.
                    String saved = manualLyrics.getOrDefault(track.key(), "");
                    if (!saved.trim().isEmpty()) openVeloraManualLyrics(track, saved);
                    else if (tag != null) openVeloraFileLyrics(track, tag.text, tag.useFileTimestamps, true);
                    else showVeloraLyricsStatus(dialog, track, VeloraLyricsState.LOCAL_MISS);
                });
            });
        } catch (RejectedExecutionException closed) {
            showVeloraLyricsStatus(dialog, track, VeloraLyricsState.LOCAL_MISS);
        }
    }

    private void openVeloraManualLyrics(MusicTrack track, String saved) {
        openVeloraFileLyrics(track, saved, true, false);
    }

    private void openVeloraFileLyrics(MusicTrack track, String saved, boolean readTiming, boolean embedded) {
        // These exact-recording sources are read locally. Never persist an embedded tag
        // as a user's import, rewrite the import map, or send tags to a lookup provider.
        VeloraLyricTimeline timeline = VeloraLyricTimeline.select(track.key(), track.durationMs, false,
                new VeloraLyricTimeline.Input(track.key(), VeloraLyricTimeline.Origin.USER_SUPPLIED,
                        null, readTiming ? saved : "", saved));
        boolean timed = timeline.format == VeloraLyricTimeline.Format.TIMED;
        List<LyricsSource.TimedLine> display = new ArrayList<>();
        for (VeloraLyricTimeline.Line line : timeline.lines) {
            display.add(new LyricsSource.TimedLine(line.startMs, line.text));
        }
        LyricsSource.LyricsResult local = new LyricsSource.LyricsResult(
                track.title, track.artist, timed ? saved : "", timed ? "" : saved, track.durationMs,
                embedded ? "Tag lirik di file audio" : timed ? "LRC manual di perangkat" : "Lirik manual di perangkat",
                timed ? (embedded ? "Mengikuti timestamp asli dari file audio."
                        : "Mengikuti timestamp asli dari LRC yang disimpan.")
                        : "Ditampilkan sebagai teks; tidak ada sinkronisasi buatan.",
                false, 0, embedded ? "embedded" : timed ? "manual-lrc" : "plain", 0L, display);
        showLyricsDialog(track, local, timeline);
    }

    private void openVeloraLicensedLyrics(MusicTrack track, VeloraLyricTimeline timeline) {
        List<LyricsSource.TimedLine> cues = new ArrayList<>();
        for (VeloraLyricTimeline.Line line : timeline.lines) {
            cues.add(new LyricsSource.TimedLine(line.startMs, line.text));
        }
        showLyricsDialog(track, new LyricsSource.LyricsResult(track.title, track.artist, "", "",
                track.durationMs, "Wikimedia Commons · rekaman 1910",
                VeloraLicensedLyrics.CREDIT, true, 0, "licensed-timed", 0L, cues), timeline);
    }

    private boolean veloraLyricsMediaItemMatches(MusicTrack track, MediaItem item) {
        return isCurrentLyricsRecording(track) && item != null && track.key().equals(item.mediaId);
    }

    private boolean veloraLyricsPlaybackMatches(MusicTrack track) {
        return controller != null && veloraLyricsMediaItemMatches(track, controller.getCurrentMediaItem());
    }

    private CharSequence veloraManualLyricWord(VeloraLyricTimeline.Line line, int wordIndex) {
        if (wordIndex < 0 || wordIndex >= line.words.size()) return line.text;
        VeloraLyricTimeline.Word word = line.words.get(wordIndex);
        SpannableString title = new SpannableString(line.text);
        title.setSpan(new ForegroundColorSpan(accentColor), word.textStart, word.textEnd,
                Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        return title;
    }

    private static final class VeloraLyricsRequest {
        final MusicTrack track;
        final String key;
        Future<?> task;
        Runnable timeout;

        VeloraLyricsRequest(MusicTrack track, String key) {
            this.track = track;
            this.key = key;
        }
    }

    private String veloraLyricsKey(MusicTrack track, List<String> providers) {
        return new JSONArray(java.util.Arrays.asList(track.key(), track.title, track.artist,
                track.album, track.durationMs, new JSONArray(providers))).toString();
    }

    private boolean isCurrentLyricsRecording(MusicTrack track) {
        return !activityDestroyed && !isFinishing() && !isDestroyed()
                && currentTrack != null && track != null
                && track.key().equals(currentTrack.key())
                && track.title.equals(currentTrack.title)
                && track.artist.equals(currentTrack.artist)
                && track.album.equals(currentTrack.album)
                && track.durationMs == currentTrack.durationMs;
    }

    private void cancelVeloraLyricsLookup() {
        VeloraLyricsRequest request = veloraLyricsRequest;
        veloraLyricsRequest = null;
        if (request == null) return;
        if (request.timeout != null) main.removeCallbacks(request.timeout);
        if (request.task != null) {
            request.task.cancel(true);
            veloraLyricsIo.purge();
        }
    }

    private void clearVeloraLyricsScreenBinding() {
        veloraLyricsScreen = null;
        veloraLyricsScreenTrack = null;
        veloraLyricsScreenKey = "";
    }

    private void closeVeloraLyricsScreen() {
        Dialog dialog = veloraLyricsScreen;
        clearVeloraLyricsScreenBinding();
        if (dialog != null) dialog.dismiss();
    }

    // This preview uses the existing title/artist-matched catalogue, not audio matching
    // or video captions. Keep saved provider preferences intact for other builds.
    private List<String> getVeloraLyricsProviders() {
        if (BuildConfig.VELORA_LIRAVA_PREVIEW) {
            List<String> providers = new ArrayList<>();
            if (lyricsLyricsPlusEnabled) providers.add("LyricsPlus");
            if (lyricsBetterLyricsEnabled) providers.add("BetterLyrics");
            if (lyricsLrclibEnabled) providers.add("LRCLIB");
            if (lyricsKuGouEnabled) providers.add("KuGou");
            if (lyricsPaxsenixEnabled) providers.add("Paxsenix");
            if (lyricsZemerEnabled) providers.add("Zemer");
            if (lyricsYouTubeMusicEnabled) providers.add("YouTubeMusic");
            if (lyricsYouTubeSubtitleEnabled) providers.add("YouTubeSubtitle");
            return providers;
        }
        return lyricsLrclibEnabled ? Collections.singletonList("LRCLIB") : Collections.emptyList();
    }

    private void startVeloraLyricsLookup(MusicTrack track, boolean explicit) {
        if (!isCurrentLyricsRecording(track) || isVeloraDeviceTrack(track)) return;
        List<String> providers = getVeloraLyricsProviders();
        String credit=veloraSearchArtist(track);
        boolean titleOnly=credit.isEmpty();
        boolean supported = !track.title.trim().isEmpty() && (!titleOnly || lyricsLrclibEnabled && track.durationMs>0)
                && !VeloraDisplayMetadata.explicitInstrumental(track.title)
                && !"podcast".equals(track.source) && !VeloraLiravaRadio.SOURCE.equals(track.source);
        String key = veloraLyricsKey(track, providers);
        LyricsSource.LyricsResult cached = veloraLyricsCache.get(key);
        if (supported && cached != null) {
            if (explicit) showLyricsDialog(track, cached);
            return;
        }
        if (!explicit && (key.equals(veloraLastPrefetch) || providers.isEmpty() || !supported)) return;
        if (!explicit) veloraLastPrefetch = key;
        if (explicit) veloraLyricsScreenKey = key;
        if (explicit && (veloraLyricsScreen == null || !veloraLyricsScreen.isShowing())) {
            final Dialog dialog = new Dialog(this, android.R.style.Theme_Material_NoActionBar);
            veloraLyricsScreen = dialog;
            dialog.setOnDismissListener(ignored -> {
                if (veloraLyricsScreen != dialog) return;
                clearVeloraLyricsScreenBinding();
                cancelVeloraLyricsLookup();
            });
        }
        if (!supported || providers.isEmpty()) {
            cancelVeloraLyricsLookup();
            if (explicit) showVeloraLyricsStatus(veloraLyricsScreen, track,
                    supported ? VeloraLyricsState.DISABLED : VeloraLyricsState.UNTRUSTED);
            return;
        }
        if (explicit) showVeloraLyricsStatus(veloraLyricsScreen, track, VeloraLyricsState.LOADING);
        if (veloraLyricsRequest != null && key.equals(veloraLyricsRequest.key)) return;
        cancelVeloraLyricsLookup();
        VeloraLyricsRequest request = new VeloraLyricsRequest(track, key);
        veloraLyricsRequest = request;
        request.timeout = () -> finishVeloraLyricsLookup(request, null, VeloraLyricsState.TEMPORARY);
        if (BuildConfig.VELORA_LIRAVA_PREVIEW) main.postDelayed(request.timeout, 20000L);
        else main.postDelayed(request.timeout, 24000L);
        try {
            request.task = veloraLyricsIo.submit(() -> {
                LyricsSource.LyricsResult result = null;
                VeloraLyricsState state = VeloraLyricsState.NO_MATCH;
                try {
                    if(titleOnly) result=LyricsSource.findUniqueTitleLyrics(track);
                    else {
                        String[] identity=VeloraLyricsMetadata.lookup(VeloraDisplayMetadata.title(track.title,track.artist),credit);
                        MusicTrack cleaned=new MusicTrack(track.id,identity[0],identity[1],track.album,track.artworkUrl,track.streamUrl,track.source,track.sourceUrl,track.durationMs,track.downloadable,track.provider,track.license,track.licenseUrl,track.attribution);
                        if (BuildConfig.VELORA_LIRAVA_PREVIEW) result = LyricsSource.findLiravaLyrics(cleaned, providers);
                        else result = LyricsSource.findCatalogLyrics(cleaned, true);
                    }
                } catch (LyricsSource.LyricsException refusalOrTemporary) {
                    // 401/403/415 and other terminal HTTP responses never surface a Retry action.
                    state = refusalOrTemporary.shouldRetry()
                            ? VeloraLyricsState.TEMPORARY : VeloraLyricsState.RESTRICTED;
                } catch (Exception failure) {
                    state = VeloraLyricsState.TEMPORARY;
                    Log.d(TAG, "Velora lyrics provider lookup did not finish normally");
                }
                LyricsSource.LyricsResult completed = result;
                VeloraLyricsState completedState = state;
                main.post(() -> finishVeloraLyricsLookup(request, completed, completedState));
            });
        } catch (RejectedExecutionException busyOrClosed) {
            finishVeloraLyricsLookup(request, null, VeloraLyricsState.TEMPORARY);
        }
    }

    private void finishVeloraLyricsLookup(VeloraLyricsRequest request,
                                          LyricsSource.LyricsResult result, VeloraLyricsState state) {
        if (request != veloraLyricsRequest) return;
        cancelVeloraLyricsLookup();
        if (!isCurrentLyricsRecording(request.track)) {
            closeVeloraLyricsScreen();
            return;
        }
        if (!request.key.equals(veloraLyricsKey(request.track, getVeloraLyricsProviders()))) {
            if (request.key.equals(veloraLyricsScreenKey) && veloraLyricsScreen != null) {
                showVeloraLyricsStatus(veloraLyricsScreen, request.track, VeloraLyricsState.DISABLED);
            }
            return;
        }
        Dialog dialog = veloraLyricsScreen;
        boolean showingRequest = request.key.equals(veloraLyricsScreenKey)
                && dialog != null && dialog.isShowing();
        if (result != null && result.hasLyrics()) {
            veloraLyricsCache.put(request.key, result);
            if (showingRequest) {
                veloraLyricsScreenKey = "";
                renderLyricsDialog(request.track, result, dialog);
            }
        } else if (showingRequest) {
            showVeloraLyricsStatus(veloraLyricsScreen, request.track, state);
        }
    }

    private enum VeloraLyricsState {
        LOADING("Mencari lirik…", "Mencari lirik yang cocok dengan rekaman ini."),
        LOCAL_LOADING("Memeriksa lirik…", "Hanya memeriksa file audio di perangkat."),
        LOCAL_MISS("Lirik belum tersedia", "File ini belum punya tag lirik yang didukung. Kamu bisa impor LRC/TXT."),
        DISABLED("Katalog lirik nonaktif", "Kamu tetap bisa memakai lirik dari perangkat."),
        UNTRUSTED("Lirik belum tersedia", ""),
        NO_MATCH("Lirik belum tersedia", "Belum ada lirik yang cocok dengan rekaman ini."),
        RESTRICTED("Lirik belum tersedia", "Katalog tidak mengizinkan permintaan ini."),
        TEMPORARY("Katalog belum merespons", "Coba pencarian katalog lagi atau tambahkan lirik sendiri.");

        final String title;
        final String detail;

        VeloraLyricsState(String title, String detail) {
            this.title = title;
            this.detail = detail;
        }
    }

    private void showVeloraLyricsStatus(Dialog dialog, MusicTrack track, VeloraLyricsState state) {
        if (dialog == null) return;
        if (veloraLyricsScreen == dialog) veloraLyricsScreenTrack = track;
        LinearLayout screen = column();
        screen.setBackgroundColor(BG);
        screen.setPadding(dp(20), dp(22), dp(20), dp(18));
        LinearLayout bar = row();
        bar.setGravity(Gravity.CENTER_VERTICAL);
        TextView close = text("‹", 30, TEXT, false);
        close.setGravity(Gravity.CENTER);
        close.setContentDescription("Tutup lirik");
        close.setOnClickListener(v -> dialog.dismiss());
        bar.addView(close, new LinearLayout.LayoutParams(dp(48), dp(48)));
        bar.addView(serifText("Lirik",24,TEXT,false),
                new LinearLayout.LayoutParams(0, -2, 1));
        screen.addView(bar);
        LinearLayout recording = column();
        recording.setPadding(dp(16), dp(12), dp(16), dp(12));
        recording.setBackground(outlined(PANEL, LINE, 16));
        recording.addView(text(VeloraDisplayMetadata.title(track.title,track.artist),16,TEXT,true));
        String artist = veloraSearchArtist(track);
        if (!artist.isEmpty()) recording.addView(text(artist, 13, MUTED, false));
        screen.addView(recording);

        LinearLayout content = column();
        content.setGravity(Gravity.CENTER);
        content.setPadding(dp(16), dp(12), dp(16), dp(12));
        boolean loading = state == VeloraLyricsState.LOADING || state == VeloraLyricsState.LOCAL_LOADING;
        if (loading) content.addView(new android.widget.ProgressBar(this),
                new LinearLayout.LayoutParams(dp(36), dp(36)));
        TextView heading = serifText(state.title, 22, TEXT, false);
        heading.setGravity(Gravity.CENTER);
        heading.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        content.addView(heading, new LinearLayout.LayoutParams(-1, -2));
        TextView body = text(state.detail, 14, MUTED, false);
        body.setGravity(Gravity.CENTER);
        body.setPadding(0, dp(12), 0, dp(18));
        content.addView(body, new LinearLayout.LayoutParams(-1, -2));
        if (!loading && (!BuildConfig.VELORA_LIRAVA_PREVIEW || isVeloraDeviceTrack(track))) {
            TextView manual = pill("Tambah lirik", PANEL, accentColor);
            manual.setOnClickListener(v -> {
                if (!isCurrentLyricsRecording(track)) return;
                dialog.dismiss();
                showManualLyricsDialog(track);
            });
            content.addView(manual, new LinearLayout.LayoutParams(-2, dp(48)));
        }
        if (state == VeloraLyricsState.TEMPORARY) {
            TextView again = text("Coba katalog lagi", 13, accentColor, true);
            again.setGravity(Gravity.CENTER);
            again.setPadding(dp(12), 0, dp(12), 0);
            again.setOnClickListener(v -> startVeloraLyricsLookup(track, true));
            content.addView(again, new LinearLayout.LayoutParams(-2, dp(48)));
        }
        screen.addView(content, new LinearLayout.LayoutParams(-1, 0, 1));
        dialog.setContentView(screen);
        dialog.setCancelable(true);
        dialog.setCanceledOnTouchOutside(false);
        if (!dialog.isShowing()) dialog.show();
        styleLyricsWindow(dialog);
    }

    private void lookupCatalogLyrics(MusicTrack track, boolean automatic) {
        if (track == null) return;
        final int requestId = ++lyricsLookupGeneration;
        final String trackKey = track.key();
        if (lyricsLookupDialog != null && lyricsLookupDialog.isShowing()) {
            AlertDialog previous = lyricsLookupDialog;
            lyricsLookupDialog = null;
            previous.dismiss();
        }

        AlertDialog progress = new AlertDialog.Builder(this)
                .setTitle("Mencari lirik · " + track.title)
                .setMessage("Memeriksa provider lirik aktif berdasarkan judul, artis, album, dan durasi. Lirik yang tidak cocok tidak akan ditampilkan.")
                .setNegativeButton("Batal", null)
                .create();
        lyricsLookupDialog = progress;
        progress.setOnDismissListener(ignored -> {
            if (lyricsLookupDialog == progress && requestId == lyricsLookupGeneration) {
                lyricsLookupDialog = null;
                lyricsLookupGeneration++;
            }
        });
        progress.show();

        try {
            io.execute(() -> {
                LyricsSource.LyricsResult result = null;
                Exception failure = null;
                try {
                    result = LyricsSource.findWithProviders(track, getEnabledLyricsProviders());
                } catch (Exception error) {
                    failure = error;
                    Log.w(TAG, "Multi-provider lyrics lookup failed for " + track.title, error);
                }
                LyricsSource.LyricsResult finalResult = result;
                Exception finalFailure = failure;
                main.post(() -> {
                    if (requestId != lyricsLookupGeneration) return;
                    if (lyricsLookupDialog == progress) lyricsLookupDialog = null;
                    if (progress.isShowing()) progress.dismiss();
                    if (activityDestroyed || isFinishing() || isDestroyed()
                            || currentTrack == null || !trackKey.equals(currentTrack.key())) return;

                    if (finalResult != null && finalResult.hasLyrics()) {
                        showLyricsDialog(track, finalResult);
                        return;
                    }
                    if (automatic) {
                        requestAiLyricsFallback(track, true);
                        return;
                    }

                    String detail = finalFailure == null || finalFailure.getMessage() == null
                            ? "Provider lirik aktif belum menyediakan lirik yang cocok untuk rekaman ini."
                            : finalFailure.getMessage();
                    new AlertDialog.Builder(this)
                            .setTitle("Lirik belum ditemukan")
                            .setMessage(detail + "\n\nAuralys tidak akan menampilkan lirik dari lagu lain yang hanya mirip judulnya.")
                            .setPositiveButton("Coba AI Lyrics", (dialog, which) ->
                                    requestAiLyricsFallback(track))
                            .setNegativeButton("Tulis manual", (dialog, which) ->
                                    showManualLyricsDialog(track))
                            .setNeutralButton("Tutup", null)
                            .show();
                });
            });
        } catch (RejectedExecutionException rejected) {
            if (lyricsLookupDialog == progress) lyricsLookupDialog = null;
            if (progress.isShowing()) progress.dismiss();
            toast("Pencarian lirik tidak dapat dimulai karena aplikasi sedang ditutup.");
        }
    }

    private void launchLyricsImport(String trackKey) {
        if (lyricsImportLauncher == null) {
            toast("Pemilih file lirik belum tersedia.");
            return;
        }
        pendingLyricsImportTrackKey = trackKey == null ? "" : trackKey;
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        // Android document providers may label valid .lrc files application/octet-stream.
        // Let the user pick one, then validate both its name and bounded actual text.
        intent.setType("*/*");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            lyricsImportLauncher.launch(intent);
        } catch (android.content.ActivityNotFoundException | SecurityException unavailable) {
            pendingLyricsImportTrackKey = "";
            toast("Pemilih file tidak tersedia. Kamu masih bisa menempel lirik manual.");
        }
    }

    private String lyricsImportDisplayName(Uri uri) {
        String name = uri.getLastPathSegment();
        if ("content".equals(uri.getScheme())) {
            String column = android.provider.OpenableColumns.DISPLAY_NAME;
            try (android.database.Cursor row = getContentResolver().query(uri,
                    new String[] {column}, null, null, null)) {
                if (row != null && row.moveToFirst()) {
                    int index = row.getColumnIndex(column);
                    if (index >= 0 && !row.isNull(index)) name = row.getString(index);
                }
            } catch (RuntimeException nameUnavailable) {
                // Fall back to the selected URI's final name when a provider omits display name.
            }
        }
        return name;
    }

    private void importLyricsFromUri(Uri uri) {
        String trackKey = pendingLyricsImportTrackKey;
        pendingLyricsImportTrackKey = "";
        if (trackKey == null || trackKey.trim().isEmpty() || uri == null) return;
        try (InputStream input = getContentResolver().openInputStream(uri)) {
            String imported = VeloraLyricImport.read(lyricsImportDisplayName(uri), input);
            manualLyrics.put(trackKey, imported);
            persistStore();
            if (currentTrack != null && trackKey.equals(currentTrack.key())) {
                showLyrics();
            } else {
                toast("Lirik disimpan untuk rekaman yang dipilih.");
            }
        } catch (VeloraLyricImport.InvalidFile invalid) {
            toast(invalid.getMessage());
        } catch (Exception unreadable) {
            toast("File lirik tidak dapat dibaca. Simpan di perangkat lalu pilih lagi.");
        }
    }

    private void showManualLyricsDialog(MusicTrack track) {
        if (BuildConfig.VELORA_LIRAVA_PREVIEW && track != null && !isVeloraDeviceTrack(track)) {
            showLyrics();
            return;
        }
        if (track == null) {
            toast("Pilih lagu terlebih dahulu.");
            return;
        }
        String key = track.key();
        String existing = manualLyrics.getOrDefault(key, "");
        EditText editor = field("Tulis atau tempel lirik di sini…");
        editor.setSingleLine(false);
        editor.setMinLines(8);
        editor.setGravity(Gravity.TOP | Gravity.START);
        editor.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE
                | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        editor.setText(existing);
        ScrollView editorScroll = new ScrollView(this);
        editorScroll.setFillViewport(true);
        editorScroll.addView(editor);
        LinearLayout content = column();
        content.setPadding(dp(8), dp(6), dp(8), dp(4));
        content.addView(text("Lirik manual disimpan di perangkat. Impor LRC mempertahankan timestamp; TXT tetap berupa teks tanpa sinkronisasi.", 10, MUTED, false));
        TextView importLyrics = pill("IMPOR LRC / TXT", PANEL_ALT, ACCENT);
        content.addView(importLyrics, new LinearLayout.LayoutParams(-1, dp(42)));
        content.addView(editorScroll, new LinearLayout.LayoutParams(-1, dp(230)));

        AlertDialog.Builder builder = new AlertDialog.Builder(this)
                .setTitle("Lirik manual · " + track.title)
                .setView(content)
                .setPositiveButton("Simpan", null)
                .setNegativeButton("Tutup", null);
        if (!existing.isEmpty()) builder.setNeutralButton("Hapus", null);
        AlertDialog dialog = builder.create();
        importLyrics.setOnClickListener(v -> {
            dialog.dismiss();
            launchLyricsImport(key);
        });
        dialog.setOnShowListener(ignored -> {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
                String value = editor.getText().toString().trim();
                if (value.isEmpty()) {
                    toast("Lirik kosong. Gunakan Hapus untuk menghapus lirik tersimpan.");
                    return;
                }
                manualLyrics.put(key, value);
                persistStore();
                dialog.dismiss();
                toast("Lirik manual disimpan.");
            });
            if (!existing.isEmpty()) {
                dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener(v -> {
                    manualLyrics.remove(key);
                    persistStore();
                    dialog.dismiss();
                    toast("Lirik manual dihapus.");
                });
            }
        });
        dialog.show();
    }

    private void showSearchHistorySettingsDialog() {
        boolean[] checked = {saveSearchHistory};
        new AlertDialog.Builder(this).setTitle("Riwayat pencarian")
                .setMessage(APP_BRAND+" menyimpan maksimal 10 pencarian terakhir secara lokal.")
                .setMultiChoiceItems(new String[]{"Simpan riwayat pencarian"}, checked,
                        (dialog, which, enabled) -> {
                            saveSearchHistory = enabled;
                            persistAppearance();
                        })
                .setNeutralButton("Hapus riwayat", (dialog, which) -> clearSearchHistory())
                .setPositiveButton("Selesai", (dialog, which) -> showPage("settings"))
                .show();
    }

    private void clearSearchHistory() {
        searchHistory.clear();
        persistStore();
        if ("search".equals(page)) showPage("search");
        toast("Riwayat pencarian dihapus.");
    }

    private void requestAiLyricsFallback(MusicTrack track) {
        requestAiLyricsFallback(track, false);
    }

    private void requestAiLyricsFallback(MusicTrack track, boolean automatic) {
        if (BuildConfig.VELORA_STANDALONE) return;
        if (track == null || !isNativePlayableTrack(track)
                || controller == null || !controller.isPlaying()) {
            toast("Putar lagu penuh di pemutar Auralys untuk menggunakan AI Lyrics.");
            return;
        }
        SharedPreferences privacy = getSharedPreferences(PREFS, MODE_PRIVATE);
        if (!privacy.getBoolean("ai_lyrics_audio_consent", false)) {
            showAiLyricsConsentDialog(track, automatic);
            return;
        }
        continueAiLyricsAfterConsent(track);
    }

    private void maybeStartAutomaticAiLyrics(MusicTrack track) {
        if (BuildConfig.VELORA_STANDALONE) {
            if (lyricsAutoOpen && track != null && !isVeloraDeviceTrack(track)
                    && !veloraRadioLocalKeys.contains(track.key())
                    && !VeloraLiravaRadio.SOURCE.equals(track.source)
                    && !"podcast".equals(track.source)
                    && controller != null && controller.isPlaying() && isNativePlayableTrack(track)
                    && (BuildConfig.VELORA_LIRAVA_PREVIEW
                        || manualLyrics.getOrDefault(track.key(), "").trim().isEmpty())) {
                startVeloraLyricsLookup(track, false);
            }
            return;
        }
        if (!lyricsAutoOpen || track == null || "podcast".equals(track.source)
                || !isNativePlayableTrack(track) || controller == null || !controller.isPlaying()
                || aiListeningDialog != null
                || lyricsLookupDialog != null
                || MusicAudioCaptureProcessor.isCaptureSessionActive()) return;
        // Try the non-audio LRCLIB catalogue first. AI/audio analysis is only a fallback
        // after the user has enabled the separate audio-processing consent.
        lookupCatalogLyrics(track, true);
    }

    private void continueAiLyricsAfterConsent(MusicTrack track) {
        SharedPreferences privacy = getSharedPreferences(PREFS, MODE_PRIVATE);
        if (!privacy.getBoolean("music_recognition_consent_decided", false)) {
            showMusicRecognitionConsentDialog(track);
            return;
        }
        if (track != null && controller != null && controller.isPlaying()
                && isNativePlayableTrack(track)) {
            startAiLyricsListeningSession(track);
        }
    }

    private void showAiLyricsConsentDialog(MusicTrack track, boolean automatic) {
        if (aiConsentDialog != null && aiConsentDialog.isShowing()) return;
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("AI Lyrics · persetujuan audio")
                .setMessage("AI Lyrics mengirim cuplikan audio yang sedang diputar ke Cloudflare Workers AI untuk memeriksa kecocokan vokal dengan lirik. Aplikasi tidak memakai mikrofon dan tidak menyimpan file audio lokal. Pengenalan judul dan artis melalui AudD adalah layanan terpisah dan memerlukan izin tambahan.")
                .setPositiveButton("Setuju & aktifkan AI Lyrics", (dialogInterface, which) -> {
                    getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                            .putBoolean("ai_lyrics_audio_consent", true).apply();
                    dialogInterface.dismiss();
                    main.post(() -> continueAiLyricsAfterConsent(track));
                })
                .setNegativeButton("Nanti", (ignored, which) -> {
                    if (automatic) {
                        lyricsAutoOpen = false;
                        persistAppearance();
                    }
                })
                .create();
        aiConsentDialog = dialog;
        dialog.setOnDismissListener(ignored -> {
            if (aiConsentDialog == dialog) aiConsentDialog = null;
        });
        dialog.show();
    }

    private void showMusicRecognitionConsentDialog(MusicTrack track) {
        if (aiConsentDialog != null && aiConsentDialog.isShowing()) return;
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Pengenalan lagu · AudD")
                .setMessage("AudD dapat menerima cuplikan 12 detik dari audio pemutar untuk mencari judul dan artis lagu. Ini membantu saat metadata lagu salah atau tidak dikenal. AudD tidak memakai mikrofon perangkat; audio dikirim melalui server Auralys dan pemrosesan mengikuti kebijakan penyedia. Jika tidak diizinkan, AI Lyrics tetap dapat mencoba memakai metadata pemutar tanpa mengirim cuplikan ke AudD.")
                .setPositiveButton("Izinkan AudD", (dialogInterface, which) -> {
                    getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                            .putBoolean("music_recognition_audio_consent", true)
                            .putBoolean("music_recognition_consent_decided", true)
                            .apply();
                    dialogInterface.dismiss();
                    main.post(() -> continueAiLyricsAfterConsent(track));
                })
                .setNegativeButton("Lanjut tanpa AudD", (dialogInterface, which) -> {
                    getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                            .putBoolean("music_recognition_audio_consent", false)
                            .putBoolean("music_recognition_consent_decided", true)
                            .apply();
                    dialogInterface.dismiss();
                    main.post(() -> continueAiLyricsAfterConsent(track));
                })
                .create();
        aiConsentDialog = dialog;
        dialog.setOnDismissListener(ignored -> {
            if (aiConsentDialog == dialog) aiConsentDialog = null;
        });
        dialog.show();
    }

    private void startAiLyricsListeningSession(MusicTrack track) {
        if (track == null || controller == null || !controller.isPlaying()) return;
        MusicAudioCaptureProcessor.startCaptureSession(AI_LYRICS_SESSION_MS);
        aiSongRecognitionAttempts = 0;
        aiSongFingerprintMatched = false;
        final long sessionId = ++aiLyricsSessionId;
        aiSessionTransferred = false;
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("AI Lyrics · " + track.title)
                .setMessage("Mengumpulkan 15 detik audio. Auralys mencoba mengenali judul dan artis melalui fingerprint lagu jika layanan tersedia, lalu memverifikasi lirik. Pemeriksaan dapat diulang saat lirik belum cocok; sesi maksimal 5 menit.")
                .setNegativeButton("Berhenti", (ignored, which) -> stopAiLyricsSession(sessionId))
                .create();
        dialog.setOnCancelListener(ignored -> stopAiLyricsSession(sessionId));
        dialog.setOnDismissListener(ignored -> {
            if (sessionId == aiLyricsSessionId && !aiSessionTransferred) {
                stopAiLyricsSession(sessionId);
            }
        });
        aiListeningDialog = dialog;
        dialog.show();
        scheduleAiLyricsSample(track, sessionId, 500L);
    }

    private boolean isAiLyricsSessionCurrent(long sessionId, MusicTrack track) {
        return !activityDestroyed && sessionId == aiLyricsSessionId
                && currentTrack != null && track.key().equals(currentTrack.key())
                && aiListeningDialog != null && aiListeningDialog.isShowing();
    }

    private void scheduleAiLyricsSample(MusicTrack track, long sessionId, long delayMs) {
        if (aiListeningRetry != null) main.removeCallbacks(aiListeningRetry);
        aiListeningRetry = () -> {
            if (!isAiLyricsSessionCurrent(sessionId, track)) return;
            if (!MusicAudioCaptureProcessor.isCaptureSessionActive()) {
                stopAiLyricsSession(sessionId);
                toast("Sesi AI Lyrics 5 menit selesai. Tekan AI Lyrics lagi untuk memulai sesi baru.");
                return;
            }
            byte[] audioWav = MusicAudioCaptureProcessor.snapshotWav(AI_LYRICS_SAMPLE_SECONDS);
            if (audioWav == null) {
                aiListeningDialog.setMessage("AI sedang mengumpulkan audio yang sedang diputar. Tunggu sampai 15 detik vokal terkumpul; sesi dapat berjalan hingga 5 menit.");
                scheduleAiLyricsSample(track, sessionId, 1000L);
                return;
            }
            startAiLyricsRecognition(track, audioWav, sessionId);
        };
        main.postDelayed(aiListeningRetry, Math.max(0L, delayMs));
    }

    private void stopAiLyricsSession(long sessionId) {
        if (sessionId != aiLyricsSessionId) return;
        aiLyricsSessionId++;
        aiLyricsPending = false;
        if (aiListeningRetry != null) {
            main.removeCallbacks(aiListeningRetry);
            aiListeningRetry = null;
        }
        MusicAudioCaptureProcessor.stopCaptureSession();
        AlertDialog dialog = aiListeningDialog;
        aiListeningDialog = null;
        if (dialog != null && dialog.isShowing()) dialog.dismiss();
    }

    private boolean isMultiTrackAiLyricsTrack(MusicTrack track) {
        String title = track == null ? "" : track.title;
        return title.matches("(?is).*(\\b(dj\\s*set|full\\s*mix|continuous\\s*mix|nonstop|mashup|mega\\s*remix|megaremix|compilation|[123]\\s*(?:hour|hr)s?)\\b).*");
    }

    private MusicTrack applyRecognizedSong(MusicTrack original,
                                           MusicRecognitionSource.RecognitionResult recognition) {
        if (original == null || recognition == null || !recognition.matched) return original;
        String title = recognition.title.isEmpty() ? original.title : recognition.title;
        String artist = recognition.artist.isEmpty() ? original.artist : recognition.artist;
        String album = recognition.album.isEmpty() ? original.album : recognition.album;
        String artwork = original.artworkUrl;
        if (recognition.artworkUrl.startsWith("https://")
                && !recognition.artworkUrl.contains("{")
                && !recognition.artworkUrl.contains("}")) {
            artwork = recognition.artworkUrl;
        }
        return new MusicTrack(original.id, title, artist, album, artwork,
                original.streamUrl, original.source, original.sourceUrl,
                original.durationMs, original.downloadable, original.provider,
                original.license, original.licenseUrl, original.attribution);
    }

    private void startAiLyricsRecognition(MusicTrack track, byte[] audioWav, long sessionId) {
        if (track == null || audioWav == null || aiLyricsPending
                || !isAiLyricsSessionCurrent(sessionId, track)) return;
        aiLyricsPending = true;
        final MusicTrack startingTrack = currentTrack != null
                && track.key().equals(currentTrack.key()) ? currentTrack : track;
        final boolean alreadyFingerprintMatched = aiSongFingerprintMatched;
        final boolean recognitionAllowed = getSharedPreferences(PREFS, MODE_PRIVATE)
                .getBoolean("music_recognition_audio_consent", false);
        final boolean identifySong = recognitionAllowed && !alreadyFingerprintMatched
                && aiSongRecognitionAttempts < 3
                && !isMultiTrackAiLyricsTrack(startingTrack);
        if (identifySong) aiSongRecognitionAttempts++;
        long positionMs = controller == null ? 0L : Math.max(0L, controller.getCurrentPosition());
        long sampleDurationMs = MusicAudioCaptureProcessor.snapshotDurationMs(AI_LYRICS_SAMPLE_SECONDS);
        long sampleStartMs = Math.max(0L, positionMs - sampleDurationMs);
        String recognitionStep;
        if (identifySong) {
            recognitionStep = "mengenali lagu melalui AudD, lalu mencocokkan vokal dengan lirik…";
        } else if (alreadyFingerprintMatched) {
            recognitionStep = "memverifikasi vokal terhadap lagu yang sudah dikenali…";
        } else {
            recognitionStep = "mencocokkan vokal dengan lirik berdasarkan metadata pemutar…";
        }
        aiListeningDialog.setMessage("Memeriksa cuplikan 15 detik: " + recognitionStep);
        try {
            io.execute(() -> {
                MusicTrack lyricsTrack = startingTrack;
                boolean fingerprintMatched = alreadyFingerprintMatched;
                if (identifySong) {
                    try {
                        MusicRecognitionSource.RecognitionResult recognition =
                                MusicRecognitionSource.recognize(audioWav);
                        if (recognition != null && recognition.matched) {
                            lyricsTrack = applyRecognizedSong(startingTrack, recognition);
                            fingerprintMatched = true;
                        }
                    } catch (Exception recognitionError) {
                        Log.w(TAG, "Audio fingerprint recognition unavailable; using player metadata.",
                                recognitionError);
                    }
                }

                LyricsSource.LyricsResult result = null;
                Exception failure = null;
                try {
                    result = LyricsSource.findWithAi(
                            lyricsTrack, audioWav, sampleStartMs, fingerprintMatched);
                } catch (Exception error) {
                    failure = error;
                    Log.w(TAG, "AI lyrics recognition failed for " + lyricsTrack.title, error);
                }
                LyricsSource.LyricsResult finalResult = result;
                Exception finalFailure = failure;
                MusicTrack finalLyricsTrack = lyricsTrack;
                boolean finalFingerprintMatched = fingerprintMatched;
                main.post(() -> {
                    aiLyricsPending = false;
                    if (!isAiLyricsSessionCurrent(sessionId, track)) return;
                    if (finalFingerprintMatched) {
                        aiSongFingerprintMatched = true;
                        aiSongRecognitionAttempts = 3;
                    }
                    MusicTrack displayedTrack = currentTrack;
                    boolean recognizedMetadataChanged = displayedTrack == null
                            || !finalLyricsTrack.title.equals(displayedTrack.title)
                            || !finalLyricsTrack.artist.equals(displayedTrack.artist)
                            || !finalLyricsTrack.album.equals(displayedTrack.album)
                            || !finalLyricsTrack.artworkUrl.equals(displayedTrack.artworkUrl);
                    if (recognizedMetadataChanged) {
                        currentTrack = finalLyricsTrack;
                        trackIndex.put(finalLyricsTrack.key(), finalLyricsTrack);
                        updateMiniPlayer();
                        if ("now".equals(page)) showPage("now");
                    }
                    if (finalResult != null && finalResult.hasLyrics()) {
                        aiSessionTransferred = true;
                        AlertDialog progress = aiListeningDialog;
                        aiListeningDialog = null;
                        if (progress != null && progress.isShowing()) progress.dismiss();
                        if (!"ai-snippet".equals(finalResult.syncMode)) {
                            MusicAudioCaptureProcessor.stopCaptureSession();
                        }
                        showLyricsDialog(finalLyricsTrack, finalResult);
                        return;
                    }

                    String message = finalFailure == null || finalFailure.getMessage() == null
                            ? "Bagian audio ini belum cocok dengan lirik katalog." : finalFailure.getMessage();
                    if (recognizedMetadataChanged) {
                        message = "Lagu dikenali sebagai " + finalLyricsTrack.title + " — "
                                + finalLyricsTrack.artist + ", tetapi lirik belum berhasil dicocokkan.\n\n"
                                + message;
                    }
                    boolean retry = true;
                    long retryMs = AI_LYRICS_RETRY_MS;
                    if (finalFailure instanceof LyricsSource.LyricsException) {
                        LyricsSource.LyricsException typed = (LyricsSource.LyricsException) finalFailure;
                        retry = typed.shouldRetry();
                        if (typed.statusCode == 422
                                && !isMultiTrackAiLyricsTrack(finalLyricsTrack)) {
                            // A rejected vocal match may be an instrumental/intro sample.
                            // Keep listening and verify the next segment instead of stopping
                            // after the first non-matching 15-second window.
                            retry = true;
                            if (recognitionAllowed && !aiSongFingerprintMatched
                                    && aiSongRecognitionAttempts < 3) {
                                message = "Cuplikan vokal belum cocok. AudD akan mencoba cuplikan berikutnya untuk mengenali lagu. "
                                        + message;
                            } else {
                                message = "Cuplikan vokal ini belum cocok kuat. AI akan mencoba bagian lagu berikutnya. "
                                        + message;
                            }
                        }
                        if (typed.statusCode == 404 && recognitionAllowed
                                && !aiSongFingerprintMatched
                                && aiSongRecognitionAttempts < 3
                                && !isMultiTrackAiLyricsTrack(finalLyricsTrack)) {
                            retry = true;
                            message = "Metadata pemutar belum menemukan lirik katalog. AudD akan mencoba cuplikan berikutnya untuk mengenali lagu. "
                                    + message;
                        }
                        if (typed.statusCode == 429) retryMs = Math.max(AI_LYRICS_RETRY_MS, typed.retryAfterMs);
                        else if (typed.statusCode >= 500) retryMs = 15000L;
                    }
                    if (message.toLowerCase(Locale.ROOT).contains("dj set")
                            || message.toLowerCase(Locale.ROOT).contains("mashup multi-lagu")) {
                        retry = false;
                    }
                    if (!MusicAudioCaptureProcessor.isCaptureSessionActive()) retry = false;
                    if (retry) {
                        aiListeningDialog.setMessage(message + "\n\nAI tetap mendengarkan dan akan mencoba bagian vokal berikutnya secara otomatis. Sesi maksimal 5 menit.");
                        scheduleAiLyricsSample(track, sessionId, retryMs);
                    } else {
                        stopAiLyricsSession(sessionId);
                        new AlertDialog.Builder(this).setTitle("AI Lyrics · " + finalLyricsTrack.title)
                                .setMessage(message + "\n\nLirik yang belum terverifikasi tidak akan ditampilkan.")
                                .setPositiveButton("Coba lagi", (dialog, which) -> main.post(this::showLyrics))
                                .setNegativeButton("Tutup", null).show();
                    }
                });
            });
        } catch (RejectedExecutionException rejected) {
            aiLyricsPending = false;
            if (isAiLyricsSessionCurrent(sessionId, track)) {
                aiListeningDialog.setMessage("Analisis dihentikan karena aplikasi sedang ditutup.");
            }
        }
    }

    private String normalizeLyricsLine(String value) {
        return String.valueOf(value == null ? "" : value).toLowerCase(Locale.ROOT)
                .replaceAll("[^\\p{L}\\p{N}]+", " ").trim().replaceAll("\\s+", " ");
    }

    private List<LyricsSource.TimedLine> buildAiSnippetLines(
            String plainLyrics, List<LyricsSource.TimedLine> alignedLines) {
        List<LyricsSource.TimedLine> allLines = new ArrayList<>();
        String[] rawLines = String.valueOf(plainLyrics == null ? "" : plainLyrics)
                .replace("\r", "").split("\n");
        for (String raw : rawLines) {
            String line = raw.trim();
            if (!line.isEmpty()) allLines.add(new LyricsSource.TimedLine(Long.MAX_VALUE, line));
        }
        mergeAiSnippetAlignment(alignedLines, allLines, null);
        return allLines;
    }

    private void mergeAiSnippetAlignment(List<LyricsSource.TimedLine> newLines,
                                         List<LyricsSource.TimedLine> allLines,
                                         List<TextView> views) {
        if (newLines == null || allLines == null || allLines.isEmpty()) return;
        for (LyricsSource.TimedLine aligned : newLines) {
            String wanted = normalizeLyricsLine(aligned.text);
            if (wanted.isEmpty() || aligned.timeMs == Long.MAX_VALUE) continue;
            for (int i = 0; i < allLines.size(); i++) {
                LyricsSource.TimedLine current = allLines.get(i);
                if (current.timeMs != Long.MAX_VALUE) continue;
                if (!wanted.equals(normalizeLyricsLine(current.text))) continue;
                allLines.set(i, new LyricsSource.TimedLine(aligned.timeMs, current.text));
                if (views != null && i < views.size()) views.get(i).setAlpha(0.96f);
                break;
            }
        }
    }

    private int findActiveLyricsWord(LyricsSource.TimedLine line, long positionMs) {
        if (line == null || line.words.isEmpty()) return -1;
        for (int i = 0; i < line.words.size(); i++) {
            LyricsSource.TimedWord word = line.words.get(i);
            long endMs = word.endMs;
            if (endMs <= word.startMs) {
                if (i + 1 < line.words.size()) endMs = line.words.get(i + 1).startMs;
                else if (line.endTimeMs > word.startMs) endMs = line.endTimeMs;
                else endMs = word.startMs + 900L;
            }
            if (positionMs >= word.startMs && positionMs < endMs) return i;
        }
        return -1;
    }

    private CharSequence buildWordHighlightedLine(LyricsSource.TimedLine line, long positionMs) {
        if (line == null) return "";
        SpannableString styled = new SpannableString(line.text);
        if (line.words.isEmpty()) return styled;
        int cursor = 0;
        for (int i = 0; i < line.words.size(); i++) {
            LyricsSource.TimedWord word = line.words.get(i);
            if (word.text.isEmpty()) continue;
            int start = line.text.indexOf(word.text, cursor);
            if (start < 0) continue;
            int end = start + word.text.length();
            long endMs = word.endMs;
            if (endMs <= word.startMs) {
                if (i + 1 < line.words.size()) endMs = line.words.get(i + 1).startMs;
                else if (line.endTimeMs > word.startMs) endMs = line.endTimeMs;
                else endMs = word.startMs + 900L;
            }
            int color = positionMs >= word.startMs && positionMs < endMs ? accentColor : TEXT;
            styled.setSpan(new ForegroundColorSpan(color), start, end,
                    Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            cursor = end;
        }
        return styled;
    }

    private void applyLyricsKaraokeMode(List<TextView> lyricViews,
                                         List<TextView> auxiliaryViews,
                                         List<String> sourceLines, int activeLine,
                                         boolean enabled, boolean auxiliaryEnabled,
                                         int baseTextSize) {
        int focus = activeLine >= 0 ? activeLine : 0;
        for (int i = 0; i < lyricViews.size(); i++) {
            TextView line = lyricViews.get(i);
            boolean selected = i == focus;
            boolean visible = !enabled || Math.abs(i - focus) <= 1;
            line.setVisibility(visible ? View.VISIBLE : View.GONE);
            line.setTextSize(enabled ? (selected ? Math.min(42, baseTextSize + 12)
                    : Math.max(18, baseTextSize - 2)) : baseTextSize);
            line.setMinHeight(dp(enabled && selected ? 104 : 58));
            line.setPadding(dp(8), dp(enabled && selected ? 24 : 15),
                    dp(8), dp(enabled && selected ? 24 : 15));
            line.setAlpha(enabled ? (selected ? 1f : 0.42f) : (selected ? 1f : 0.28f));

            if (i < auxiliaryViews.size()) {
                TextView auxiliary = auxiliaryViews.get(i);
                CharSequence value = auxiliary.getText();
                String original = i < sourceLines.size() ? sourceLines.get(i) : "";
                boolean hasAuxiliary = value != null && !value.toString().trim().isEmpty()
                        && !value.toString().trim().equals(original.trim());
                auxiliary.setVisibility(auxiliaryEnabled && hasAuxiliary
                        && (!enabled || selected) ? View.VISIBLE : View.GONE);
            }
        }
    }

    private void applyLyricsAuxiliary(List<TextView> views, List<String> sourceLines,
                                      List<String> values, int[] activeMode, int mode) {
        activeMode[0] = mode;
        for (int i = 0; i < views.size(); i++) {
            TextView view = views.get(i);
            String value = values != null && i < values.size() ? values.get(i) : "";
            String original = i < sourceLines.size() ? sourceLines.get(i) : "";
            view.setText(value);
            view.setVisibility(mode != 0 && !value.trim().isEmpty()
                    && !value.trim().equals(original.trim()) ? View.VISIBLE : View.GONE);
        }
    }

    private void requestLyricsRomanization(Dialog parent, List<String> sourceLines,
                                           List<TextView> auxiliaryViews, int[] activeMode,
                                           List<String> cache, TextView action) {
        if (sourceLines.isEmpty()) return;
        if (activeMode[0] == 2) {
            applyLyricsAuxiliary(auxiliaryViews, sourceLines, cache, activeMode, 0);
            action.setText("ROMANISASI");
            return;
        }
        if (!cache.isEmpty()) {
            applyLyricsAuxiliary(auxiliaryViews, sourceLines, cache, activeMode, 2);
            action.setText("SEMBUNYIKAN ROMANISASI");
            return;
        }
        action.setEnabled(false);
        action.setText("MEMPROSES…");
        io.execute(() -> {
            try {
                List<String> result = LyricsTransformSource.romanize(sourceLines);
                runOnUiThread(() -> {
                    if (!parent.isShowing()) return;
                    cache.clear();
                    cache.addAll(result);
                    applyLyricsAuxiliary(auxiliaryViews, sourceLines, cache, activeMode, 2);
                    action.setEnabled(true);
                    action.setText("SEMBUNYIKAN ROMANISASI");
                });
            } catch (Exception error) {
                runOnUiThread(() -> {
                    if (!parent.isShowing()) return;
                    action.setEnabled(true);
                    action.setText("ROMANISASI");
                    toast("Romanisasi gagal: " + error.getMessage());
                });
            }
        });
    }

    private void showLyricsTranslationLanguageDialog(Dialog parent, List<String> sourceLines,
                                                      List<TextView> auxiliaryViews,
                                                      Map<String, List<String>> cache,
                                                      int[] activeMode, TextView action) {
        String[] labels = {
                "Bahasa Indonesia", "English", "Bahasa Melayu", "日本語", "한국어",
                "中文（简体）", "中文（繁體）", "Español", "Français", "Deutsch",
                "العربية", "हिन्दी", "Tiếng Việt", "ไทย"
        };
        String[] codes = {
                "id", "en", "ms", "ja", "ko", "zh-cn", "zh-tw",
                "es", "fr", "de", "ar", "hi", "vi", "th"
        };
        int selected = 0;
        for (int i = 0; i < codes.length; i++) {
            if (codes[i].equalsIgnoreCase(lyricsTranslationLanguage)) selected = i;
        }
        new AlertDialog.Builder(this).setTitle("Terjemahkan lirik ke")
                .setSingleChoiceItems(labels, selected, (choiceDialog, which) -> {
                    choiceDialog.dismiss();
                    lyricsTranslationLanguage = codes[which];
                    persistAppearance();
                    List<String> cached = cache.get(lyricsTranslationLanguage);
                    if (cached != null) {
                        applyLyricsAuxiliary(auxiliaryViews, sourceLines, cached, activeMode, 1);
                        action.setText("SEMBUNYIKAN TERJEMAHAN");
                        return;
                    }
                    action.setEnabled(false);
                    action.setText("MENERJEMAHKAN…");
                    final String language = lyricsTranslationLanguage;
                    io.execute(() -> {
                        try {
                            List<String> translated = LyricsTransformSource.translate(sourceLines, language);
                            runOnUiThread(() -> {
                                if (!parent.isShowing()) return;
                                cache.put(language, translated);
                                applyLyricsAuxiliary(auxiliaryViews, sourceLines, translated, activeMode, 1);
                                action.setEnabled(true);
                                action.setText("SEMBUNYIKAN TERJEMAHAN");
                            });
                        } catch (Exception error) {
                            runOnUiThread(() -> {
                                if (!parent.isShowing()) return;
                                action.setEnabled(true);
                                action.setText("TERJEMAHKAN");
                                toast("Terjemahan gagal: " + error.getMessage());
                            });
                        }
                    });
                })
                .setNegativeButton("Batal", null)
                .show();
    }

    private void showLyricsShareStudioDialog(MusicTrack track, LyricsSource.LyricsResult result) {
        String[] themes = BuildConfig.VELORA_LIRAVA_PREVIEW ? new String[]{"Midnight · 4:5","Amber · 4:5","Paper · 4:5","Midnight · Story 9:16","Amber · Story 9:16","Paper · Story 9:16"} : new String[]{"Midnight", "Amber", "Paper"};
        new AlertDialog.Builder(this).setTitle("Studio Bagikan Lirik")
                .setMessage("Pilih tema kartu lirik yang akan dibuat.")
                .setItems(themes, (dialog, which) -> {
                    List<String> lines = new ArrayList<>();
                    if (!result.timedLines.isEmpty()) {
                        for (LyricsSource.TimedLine line : result.timedLines) {
                            if (line != null && line.text != null && !line.text.trim().isEmpty()) {
                                lines.add(line.text.trim());
                            }
                        }
                    } else {
                        List<LyricsSource.TimedLine> parsedShareLines =
                                LyricsSource.parseSyncedLyrics(result.syncedLyrics);
                        if (!parsedShareLines.isEmpty()) {
                            for (LyricsSource.TimedLine line : parsedShareLines) {
                                if (line.text != null && !line.text.trim().isEmpty()) {
                                    lines.add(line.text.trim());
                                }
                            }
                        } else {
                            String plain = result.plainLyrics == null || result.plainLyrics.trim().isEmpty()
                                    ? result.syncedLyrics : result.plainLyrics;
                            for (String raw : String.valueOf(plain).replace("\r", "").split("\n")) {
                                if (!raw.trim().isEmpty()) lines.add(raw.trim());
                            }
                        }
                    }
                    if (lines.isEmpty()) {
                        toast("Tidak ada baris lirik untuk dibagikan.");
                        return;
                    }
                    if (BuildConfig.VELORA_LIRAVA_PREVIEW && which >= 3) {
                        showStoryLyricSelection(track, result, lines, which % 3);
                    } else {
                        renderLyricsShareCard(track, result, lines, which % 3, false);
                    }
                })
                .setNegativeButton("Batal", null)
                .show();
    }

    private void showStoryLyricSelection(MusicTrack track, LyricsSource.LyricsResult result,
                                         List<String> lines, int theme) {
        String[] labels = lines.toArray(new String[0]);
        boolean[] selected = new boolean[labels.length];
        selected[0] = true;
        AlertDialog chooser = new AlertDialog.Builder(this)
                .setTitle("Pilih 1–4 baris lirik")
                .setMultiChoiceItems(labels, selected, (dialog, index, checked) -> {
                    if (checked && !VeloraStorySelection.canAdd(selected, index)) {
                        selected[index] = false;
                        ((AlertDialog) dialog).getListView().setItemChecked(index, false);
                        toast("Maksimal empat baris.");
                    } else {
                        selected[index] = checked;
                    }
                })
                .setNegativeButton("Batal", null)
                .setPositiveButton("Pratinjau", null)
                .create();
        chooser.setOnShowListener(dialog -> chooser.getButton(AlertDialog.BUTTON_POSITIVE)
                .setOnClickListener(v -> {
                    List<String> chosen = VeloraStorySelection.collect(lines, selected);
                    if (chosen.isEmpty()) {
                        toast("Pilih minimal satu baris.");
                        return;
                    }
                    chooser.dismiss();
                    renderLyricsShareCard(track, result, chosen, theme, true);
                }));
        chooser.show();
    }

    private void renderLyricsShareCard(MusicTrack track, LyricsSource.LyricsResult result,
                                       List<String> lines, int theme, boolean story) {
        toast("Membuat kartu lirik…");
        final int posterAccent = accentColor;
        io.execute(() -> {
            try {
                String artist = BuildConfig.VELORA_STANDALONE ? veloraSearchArtist(track) : track.artist;
                File card = LyricsShareCardRenderer.render(this, track.title, artist,
                        lines, result.source, posterAccent, theme, story);
                Uri uri = androidx.core.content.FileProvider.getUriForFile(
                        this, getPackageName() + ".fileprovider", card);
                Bitmap preview = null;
                if (story) {
                    BitmapFactory.Options options = new BitmapFactory.Options();
                    options.inSampleSize = 2;
                    preview = BitmapFactory.decodeFile(card.getAbsolutePath(), options);
                    if (preview == null) throw new java.io.IOException("Pratinjau gambar gagal dibaca.");
                }
                final Bitmap image = preview;
                runOnUiThread(() -> {
                    if (activityDestroyed || isFinishing()) return;
                    if (!story) {
                        shareLyricsCard(track, uri);
                        return;
                    }
                    ImageView view = new ImageView(this);
                    view.setImageBitmap(image);
                    view.setAdjustViewBounds(true);
                    view.setScaleType(ImageView.ScaleType.FIT_CENTER);
                    view.setMaxHeight((int) (getResources().getDisplayMetrics().heightPixels * .62f));
                    view.setContentDescription("Pratinjau poster lirik 9:16");
                    new AlertDialog.Builder(this).setTitle("Story Poster · 9:16")
                            .setView(view)
                            .setNegativeButton("Tutup", null)
                            .setPositiveButton("Bagikan", (dialog, which) -> shareLyricsCard(track, uri))
                            .show();
                });
            } catch (Exception error) {
                runOnUiThread(() -> {
                    if (!activityDestroyed) toast("Kartu lirik gagal dibuat: " + error.getMessage());
                });
            }
        });
    }

    private void shareLyricsCard(MusicTrack track, Uri uri) {
        Intent shareIntent = new Intent(Intent.ACTION_SEND);
        shareIntent.setType("image/png");
        shareIntent.putExtra(Intent.EXTRA_STREAM, uri);
        shareIntent.putExtra(Intent.EXTRA_TEXT, track.title + " — " + track.artist);
        shareIntent.setClipData(ClipData.newUri(getContentResolver(), "Kartu lirik " + APP_BRAND, uri));
        shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            startActivity(Intent.createChooser(shareIntent, "Bagikan kartu lirik"));
        } catch (android.content.ActivityNotFoundException error) {
            toast("Tidak ada aplikasi untuk membagikan gambar.");
        }
    }

    private void showLyricsDialog(MusicTrack track, LyricsSource.LyricsResult result) {
        showLyricsDialog(track, result, null);
    }

    private void showLyricsDialog(MusicTrack track, LyricsSource.LyricsResult result,
                                  VeloraLyricTimeline manualTimeline) {
        if (BuildConfig.VELORA_STANDALONE) {
            cancelVeloraLyricsLookup();
            closeVeloraLyricsScreen();
        }
        Dialog dialog = new Dialog(this, android.R.style.Theme_Material_NoActionBar);
        if (BuildConfig.VELORA_STANDALONE) veloraLyricsScreen = dialog;
        renderLyricsDialog(track, result, dialog, manualTimeline);
    }

    private void renderLyricsDialog(MusicTrack track, LyricsSource.LyricsResult result, Dialog dialog) {
        renderLyricsDialog(track, result, dialog, null);
    }

    private void renderLyricsDialog(MusicTrack track, LyricsSource.LyricsResult result, Dialog dialog,
                                    VeloraLyricTimeline manualTimeline) {
        if (veloraLyricsScreen == dialog) veloraLyricsScreenTrack = track;
        List<LyricsSource.TimedLine> parsedLines = result.timedLines.isEmpty()
                ? LyricsSource.parseSyncedLyrics(result.syncedLyrics)
                : new ArrayList<>(result.timedLines);
        final boolean aiSnippet = "ai-snippet".equals(result.syncMode);
        boolean hasTimedProviderLines = false;
        for (LyricsSource.TimedLine line : parsedLines) {
            if (line.timeMs != Long.MAX_VALUE) {
                hasTimedProviderLines = true;
                break;
            }
        }
        final List<LyricsSource.TimedLine> timedLines = aiSnippet
                ? buildAiSnippetLines(result.plainLyrics, parsedLines)
                : hasTimedProviderLines ? parsedLines : Collections.emptyList();
        String sourceLabel = result.source.isEmpty() ? "" : " · " + result.source
                + (result.matchScore > 0 ? " · cocok " + result.matchScore + "%" : "");
        String lyricsArtist = BuildConfig.VELORA_STANDALONE ? veloraSearchArtist(track)
                : result.artist.isEmpty() ? track.artist : result.artist;

        LinearLayout screen = column();
        screen.setBackgroundColor(BG);
        screen.setPadding(dp(20), dp(22), dp(20), dp(18));

        LinearLayout header = row();
        header.setGravity(Gravity.CENTER_VERTICAL);
        TextView back = text("‹", 30, TEXT, false);
        back.setGravity(Gravity.CENTER);
        back.setContentDescription("Tutup lirik");
        header.addView(back, new LinearLayout.LayoutParams(dp(42), dp(46)));
        TextView heading = serifText(BuildConfig.VELORA_STANDALONE ? "Lirik · Velora" : "Lirik", 25, TEXT, false);
        header.addView(heading, new LinearLayout.LayoutParams(0, -2, 1));
        TextView sourceInfo = text("⋯", 24, MUTED, false);
        sourceInfo.setGravity(Gravity.CENTER);
        sourceInfo.setContentDescription("Info lirik");
        header.addView(sourceInfo, new LinearLayout.LayoutParams(dp(42), dp(46)));
        screen.addView(header);
        back.setOnClickListener(v -> dialog.dismiss());
        sourceInfo.setOnClickListener(v -> new AlertDialog.Builder(this)
                .setTitle("Sumber lirik")
                .setMessage((result.source.isEmpty() ? "Sumber tidak tersedia" : result.source)
                        + sourceLabel + (result.note.isEmpty() ? "" : "\n\n" + result.note))
                .setPositiveButton("Tutup", null).show());

        TextView trackTitle = serifText(result.title, 19, TEXT, false);
        trackTitle.setMaxLines(2);
        trackTitle.setGravity(Gravity.CENTER);
        trackTitle.setPadding(0, dp(3), 0, 0);
        screen.addView(trackTitle);
        if (!lyricsArtist.isEmpty()) {
            TextView artist = text(lyricsArtist, 12, MUTED, false);
            artist.setGravity(Gravity.CENTER);
            artist.setPadding(0, 0, 0, dp(8));
            screen.addView(artist);
        }
        if (BuildConfig.VELORA_STANDALONE) {
            String modeLabel = manualTimeline != null
                    ? ("licensed-timed".equals(result.syncMode) ? "Lirik rekaman ini · tersinkron"
                    : "embedded".equals(result.syncMode)
                    ? (hasTimedProviderLines ? "Lirik di file · mengikuti timestamp" : "Lirik di file · tanpa sinkron")
                    : (hasTimedProviderLines ? "LRC manual · mengikuti timestamp" : "Lirik manual · tanpa sinkron"))
                    : aiSnippet ? "Cuplikan bertimestamp"
                    : hasTimedProviderLines ? "Lirik asli · tersinkron"
                    : "Lirik asli · tanpa sinkron";
            TextView timingMode = text(modeLabel, 12, accentColor, true);
            timingMode.setGravity(Gravity.CENTER);
            timingMode.setPadding(0, 0, 0, dp(8));
            screen.addView(timingMode);
        }

        LinearLayout transformActions = row();
        transformActions.setGravity(Gravity.CENTER);
        TextView translateAction = pill("TERJEMAHKAN", PANEL_ALT, TEXT);
        TextView romanizeAction = pill("ROMANISASI", PANEL_ALT, TEXT);
        TextView karaokeAction = pill("KARAOKE", PANEL_ALT, TEXT);
        if (manualTimeline != null && timedLines.isEmpty()) karaokeAction.setEnabled(false);
        for (TextView action : new TextView[]{translateAction, romanizeAction, karaokeAction}) {
            action.setTextSize(10);
            LinearLayout.LayoutParams actionParams = new LinearLayout.LayoutParams(0, dp(38), 1);
            actionParams.setMargins(dp(4), dp(2), dp(4), dp(8));
            transformActions.addView(action, actionParams);
        }
        screen.addView(transformActions);

        LinearLayout lyricColumn = column();
        lyricColumn.setGravity(Gravity.CENTER_HORIZONTAL);
        lyricColumn.setPadding(0, dp(90), 0, dp(90));
        if (!result.note.isEmpty()) {
            String noteText = result.note;
            if (aiSnippet) noteText += " AI akan menambahkan waktu pada baris berikutnya saat lagu berjalan.";
            TextView note = text(noteText, 10, MUTED, false);
            note.setGravity(Gravity.CENTER);
            note.setPadding(dp(10), dp(8), dp(10), dp(18));
            lyricColumn.addView(note);
        }

        List<TextView> lyricViews = new ArrayList<>();
        List<TextView> auxiliaryLyricViews = new ArrayList<>();
        List<String> sourceLyricLines = new ArrayList<>();
        if (timedLines.isEmpty() && !aiSnippet) {
            String plain = result.plainLyrics.isEmpty()
                    ? result.syncedLyrics : result.plainLyrics;
            String[] plainLines = String.valueOf(plain == null ? "" : plain).replace("\r", "").split("\n");
            for (String rawLine : plainLines) {
                String line = rawLine.trim();
                if (line.isEmpty()) continue;
                TextView lyric = serifText(line, lyricsTextSize, MUTED, false);
                lyric.setGravity(Gravity.CENTER);
                lyric.setPadding(dp(8), dp(16), dp(8), dp(16));
                lyricColumn.addView(lyric, new LinearLayout.LayoutParams(-1, -2));
                lyricViews.add(lyric);
                sourceLyricLines.add(line);
                TextView auxiliary = text("", 12, accentColor, false);
                auxiliary.setGravity(Gravity.CENTER);
                auxiliary.setPadding(dp(12), 0, dp(12), dp(12));
                auxiliary.setVisibility(View.GONE);
                lyricColumn.addView(auxiliary, new LinearLayout.LayoutParams(-1, -2));
                auxiliaryLyricViews.add(auxiliary);
            }
            if (lyricViews.isEmpty()) {
                TextView unavailable = serifText("Lirik belum tersedia", lyricsTextSize, MUTED, false);
                unavailable.setGravity(Gravity.CENTER);
                lyricColumn.addView(unavailable);
            }
        } else {
            for (LyricsSource.TimedLine line : timedLines) {
                TextView lyric = serifText(line.text, lyricsTextSize, MUTED, false);
                lyric.setGravity(Gravity.CENTER);
                lyric.setPadding(dp(8), dp(15), dp(8), dp(15));
                lyric.setAlpha(0.32f);
                lyric.setMinHeight(dp(58));
                lyricColumn.addView(lyric, new LinearLayout.LayoutParams(-1, -2));
                lyricViews.add(lyric);
                sourceLyricLines.add(line.text);
                TextView auxiliary = text("", 12, accentColor, false);
                auxiliary.setGravity(Gravity.CENTER);
                auxiliary.setPadding(dp(12), 0, dp(12), dp(12));
                auxiliary.setVisibility(View.GONE);
                lyricColumn.addView(auxiliary, new LinearLayout.LayoutParams(-1, -2));
                auxiliaryLyricViews.add(auxiliary);
                if (lyricsTapToSeek) {
                    lyric.setOnClickListener(v -> {
                        if (BuildConfig.VELORA_STANDALONE && !veloraLyricsPlaybackMatches(track)) return;
                        if (line.timeMs != Long.MAX_VALUE && controller != null) {
                            seekCurrentPlayback(line.timeMs);
                        } else {
                            toast("Baris ini belum memiliki timestamp.");
                        }
                    });
                }
            }
        }

        ScrollView scrollLyrics = new ScrollView(this);
        scrollLyrics.setFillViewport(true);
        scrollLyrics.setVerticalScrollBarEnabled(false);
        scrollLyrics.setClipToPadding(false);
        scrollLyrics.addView(lyricColumn);
        screen.addView(scrollLyrics, new LinearLayout.LayoutParams(-1, 0, 1));

        LinearLayout trackBar = row();
        trackBar.setGravity(Gravity.CENTER_VERTICAL);
        ImageView artwork = coverView(44);
        loadArtwork(artwork, track);
        trackBar.addView(artwork);
        LinearLayout trackMeta = column();
        trackMeta.setPadding(dp(10), 0, dp(5), 0);
        trackMeta.addView(text(BuildConfig.VELORA_STANDALONE ? VeloraDisplayMetadata.title(track.title,track.artist) : track.title, 13, TEXT, true));
        if (!lyricsArtist.isEmpty()) trackMeta.addView(text(lyricsArtist, 10, MUTED, false));
        trackBar.addView(trackMeta, new LinearLayout.LayoutParams(0, -2, 1));
        TextView favorite = text(favorites.contains(track.key()) ? "♥" : "♡", 23, accentColor, false);
        favorite.setGravity(Gravity.CENTER);
        trackBar.addView(favorite, new LinearLayout.LayoutParams(dp(44), dp(44)));
        favorite.setOnClickListener(v -> {
            toggleFavorite(track);
            favorite.setText(favorites.contains(track.key()) ? "♥" : "♡");
        });
        LinearLayout.LayoutParams trackBarParams = new LinearLayout.LayoutParams(-1, -2);
        trackBarParams.setMargins(0, dp(8), 0, dp(2));
        screen.addView(trackBar, trackBarParams);

        SeekBar lyricsSeek = new SeekBar(this);
        lyricsSeek.setMax(1000);
        lyricsSeek.setProgressTintList(android.content.res.ColorStateList.valueOf(accentColor));
        lyricsSeek.setThumbTintList(android.content.res.ColorStateList.valueOf(accentColor));
        screen.addView(lyricsSeek, new LinearLayout.LayoutParams(-1, dp(30)));
        LinearLayout timeRow = row();
        TextView elapsed = text("0:00", 10, MUTED, false);
        TextView durationText = text("--:--", 10, MUTED, false);
        timeRow.addView(elapsed, new LinearLayout.LayoutParams(0, -2, 1));
        durationText.setGravity(Gravity.RIGHT);
        timeRow.addView(durationText);
        screen.addView(timeRow);
        bindPlaybackSeekBar(lyricsSeek, () -> !BuildConfig.VELORA_STANDALONE
                || veloraLyricsPlaybackMatches(track));

        LinearLayout controls = row();
        controls.setGravity(Gravity.CENTER);
        TextView shuffle = text("⤨", 21, MUTED, true);
        TextView previous = text("◀", 24, TEXT, true);
        TextView play = pill(controller != null && controller.isPlaying() ? "Ⅱ" : "▶",
                accentColor, Color.rgb(25, 21, 18));
        play.setTextSize(23);
        TextView next = text("▶", 24, TEXT, true);
        TextView repeat = text("↻", 21, MUTED, true);
        for (TextView control : new TextView[]{shuffle, previous, play, next, repeat}) {
            LinearLayout.LayoutParams controlParams = new LinearLayout.LayoutParams(0, dp(58), 1);
            controls.addView(control, controlParams);
            control.setGravity(Gravity.CENTER);
            control.setMinHeight(dp(46));
        }
        previous.setOnClickListener(v -> { if (controller != null) controller.seekToPreviousMediaItem(); });
        next.setOnClickListener(v -> { if (controller != null) controller.seekToNextMediaItem(); });
        play.setOnClickListener(v -> {
            togglePlayback();
            play.setText(controller != null && controller.isPlaying() ? "Ⅱ" : "▶");
        });
        shuffle.setTextColor(controller != null && controller.getShuffleModeEnabled() ? accentColor : MUTED);
        shuffle.setOnClickListener(v -> {
            if (controller != null) {
                controller.setShuffleModeEnabled(!controller.getShuffleModeEnabled());
                shuffle.setTextColor(controller.getShuffleModeEnabled() ? accentColor : MUTED);
            }
        });
        if (controller != null) {
            int mode = controller.getRepeatMode();
            repeat.setText(mode == Player.REPEAT_MODE_ONE ? "↻1" : "↻");
            repeat.setTextColor(mode == Player.REPEAT_MODE_OFF ? MUTED : accentColor);
        }
        repeat.setOnClickListener(v -> {
            if (controller == null) return;
            int current = controller.getRepeatMode();
            int nextMode = current == Player.REPEAT_MODE_OFF ? Player.REPEAT_MODE_ALL
                    : current == Player.REPEAT_MODE_ALL ? Player.REPEAT_MODE_ONE : Player.REPEAT_MODE_OFF;
            controller.setRepeatMode(nextMode);
            repeat.setText(nextMode == Player.REPEAT_MODE_ONE ? "↻1" : "↻");
            repeat.setTextColor(nextMode == Player.REPEAT_MODE_OFF ? MUTED : accentColor);
        });
        screen.addView(controls, new LinearLayout.LayoutParams(-1, dp(58)));

        LinearLayout actions = row();
        actions.setGravity(Gravity.CENTER);
        TextView lyricsAction = pill("LIRIK", PANEL, accentColor);
        TextView queueAction = pill("ANTREAN", PANEL, TEXT);
        TextView shareAction = pill("KARTU LIRIK", PANEL, TEXT);
        TextView timerAction = pill("TIMER TIDUR", PANEL, TEXT);
        for (TextView action : new TextView[]{lyricsAction, queueAction, shareAction, timerAction}) {
            action.setTextSize(9);
            action.setBackground(outlined(PANEL, LINE, 15));
            LinearLayout.LayoutParams actionParams = new LinearLayout.LayoutParams(0, dp(46), 1);
            actionParams.setMargins(dp(3), 0, dp(3), 0);
            actions.addView(action, actionParams);
        }
        lyricsAction.setText("LIRIK MANUAL");
        if (BuildConfig.VELORA_LIRAVA_PREVIEW && !isVeloraDeviceTrack(track)) {
            lyricsAction.setVisibility(View.GONE);
        } else lyricsAction.setOnClickListener(v -> showManualLyricsDialog(track));
        queueAction.setOnClickListener(v -> showQueueDialog());
        shareAction.setOnClickListener(v -> showLyricsShareStudioDialog(track, result));
        timerAction.setOnClickListener(v -> showSleepTimerDialog());
        LinearLayout.LayoutParams actionsParams = new LinearLayout.LayoutParams(-1, -2);
        actionsParams.setMargins(0, dp(8), 0, 0);
        screen.addView(actions, actionsParams);

        dialog.setContentView(screen);
        dialog.setCancelable(true);
        dialog.setCanceledOnTouchOutside(true);

        Map<String, List<String>> translatedLyricsCache = new HashMap<>();
        List<String> romanizedLyricsCache = new ArrayList<>();
        final int[] activeTransform = {0};
        boolean hasTransformableLyrics = !sourceLyricLines.isEmpty();
        translateAction.setEnabled(hasTransformableLyrics);
        romanizeAction.setEnabled(hasTransformableLyrics);
        translateAction.setOnClickListener(v -> {
            if (activeTransform[0] == 1) {
                applyLyricsAuxiliary(auxiliaryLyricViews, sourceLyricLines,
                        translatedLyricsCache.get(lyricsTranslationLanguage), activeTransform, 0);
                translateAction.setText("TERJEMAHKAN");
            } else {
                showLyricsTranslationLanguageDialog(dialog, sourceLyricLines,
                        auxiliaryLyricViews, translatedLyricsCache, activeTransform, translateAction);
            }
        });
        romanizeAction.setOnClickListener(v ->
                requestLyricsRomanization(dialog, sourceLyricLines, auxiliaryLyricViews,
                        activeTransform, romanizedLyricsCache, romanizeAction));

        final int[] activeLine = {timedLines.isEmpty() && !aiSnippet ? -1 : -2};
        final boolean[] karaokeMode = {false};
        karaokeAction.setEnabled(!timedLines.isEmpty());
        karaokeAction.setTextSize(9);
        final int[] activeWord = {-1};
        final boolean[] aiBusy = {false};
        final long[] nextAiAnalysisAt = {Math.max(result.sampleEndMs,
                controller == null ? 0L : controller.getCurrentPosition()) + AI_LYRICS_RETRY_MS};
        karaokeAction.setOnClickListener(v -> {
            if (timedLines.isEmpty()) {
                toast("Mode karaoke memerlukan lirik bertimestamp.");
                return;
            }
            karaokeMode[0] = !karaokeMode[0];
            karaokeAction.setText(karaokeMode[0] ? "KARAOKE AKTIF" : "KARAOKE");
            translateAction.setEnabled(!karaokeMode[0] && hasTransformableLyrics);
            romanizeAction.setEnabled(!karaokeMode[0] && hasTransformableLyrics);
            karaokeAction.setTextColor(karaokeMode[0] ? accentColor : TEXT);
            applyLyricsKaraokeMode(lyricViews, auxiliaryLyricViews, sourceLyricLines,
                    activeLine[0], karaokeMode[0], activeTransform[0] != 0, lyricsTextSize);
        });

        Runnable syncLyrics = new Runnable() {
            @Override public void run() {
                if (activityDestroyed || !dialog.isShowing()) {
                    if (dialog.isShowing()) dialog.dismiss();
                    return;
                }
                if (BuildConfig.VELORA_STANDALONE ? !veloraLyricsPlaybackMatches(track)
                        : currentTrack == null || !track.key().equals(currentTrack.key())) {
                    dialog.dismiss();
                    return;
                }
                long position = controller == null || controller.getCurrentMediaItem() == null
                        ? 0L : Math.max(0L, controller.getCurrentPosition());
                long duration = controller == null ? 0L : controller.getDuration();
                if (duration > 0L && duration != C.TIME_UNSET) {
                    if (!isPlaybackScrubbing(lyricsSeek)) {
                        lyricsSeek.setProgress((int) Math.max(0L, Math.min(1000L, position * 1000L / duration)));
                    }
                    String durationLabel = formatDuration(duration);
                    if (!BuildConfig.VELORA_STANDALONE
                            || !durationLabel.contentEquals(durationText.getText())) {
                        durationText.setText(durationLabel);
                    }
                }
                String elapsedLabel = formatDuration(position);
                if (!BuildConfig.VELORA_STANDALONE || !elapsedLabel.contentEquals(elapsed.getText())) {
                    elapsed.setText(elapsedLabel);
                }
                VeloraLyricTimeline.Cursor manualCursor = manualTimeline == null ? null
                        : manualTimeline.cursorAt(position);
                int active = manualCursor == null ? -1 : manualCursor.lineIndex;
                if (manualCursor == null) {
                    long latestTime = -1L;
                    for (int i = 0; i < timedLines.size(); i++) {
                        long lineTime = timedLines.get(i).timeMs;
                        if (lineTime != Long.MAX_VALUE && lineTime <= position && lineTime >= latestTime) {
                            active = i;
                            latestTime = lineTime;
                        }
                    }
                }
                int currentWord = active >= 0 && active < timedLines.size() && lyricsWordHighlightEnabled
                        ? (manualCursor != null ? manualCursor.wordIndex
                        : findActiveLyricsWord(timedLines.get(active), position)) : -1;
                boolean animateManual = manualTimeline == null || veloraMotionEnabled();
                boolean lineChanged = active != activeLine[0];
                boolean wordChanged = currentWord != activeWord[0];
                if (lineChanged) {
                    for (int i = 0; i < lyricViews.size(); i++) {
                        boolean selected = i == active;
                        TextView lineView = lyricViews.get(i);
                        if (selected && manualCursor != null && i < manualTimeline.lines.size()) {
                            lineView.setText(veloraManualLyricWord(manualTimeline.lines.get(i), currentWord));
                        } else if (selected && lyricsWordHighlightEnabled && i < timedLines.size()
                                && !timedLines.get(i).words.isEmpty()) {
                            lineView.setText(buildWordHighlightedLine(timedLines.get(i), position));
                        } else if (i < timedLines.size()) {
                            lineView.setText(timedLines.get(i).text);
                        }
                        lineView.setTextColor(selected ? TEXT : MUTED);
                        lineView.setTypeface(Typeface.create(lyricsFont,
                                selected ? Typeface.BOLD : Typeface.NORMAL));
                        lineView.setBackground(null);
                        lineView.animate().cancel();
                        lineView.setAlpha(animateManual ? (selected ? 0.72f : 0.25f) : (selected ? 1f : 0.28f));
                        lineView.setScaleX(animateManual && selected ? 0.985f : 1f);
                        lineView.setScaleY(animateManual && selected ? 0.985f : 1f);
                        if (animateManual) lineView.animate()
                                .alpha(selected ? 1f : 0.28f)
                                .scaleX(1f).scaleY(1f)
                                .setDuration(selected ? 240L : 170L)
                                .setInterpolator(new DecelerateInterpolator())
                                .start();
                    }
                    if (active >= 0 && lyricsAutoScroll) {
                        TextView activeView = lyricViews.get(active);
                        scrollLyrics.post(() -> {
                            int destination = Math.max(0, activeView.getTop()
                                    - scrollLyrics.getHeight() / 2 + activeView.getHeight() / 2);
                            if (animateManual) scrollLyrics.smoothScrollTo(0, destination);
                            else scrollLyrics.scrollTo(0, destination);
                        });
                    }
                    activeLine[0] = active;
                    if (karaokeMode[0]) {
                        applyLyricsKaraokeMode(lyricViews, auxiliaryLyricViews, sourceLyricLines,
                                active, true, activeTransform[0] != 0, lyricsTextSize);
                    }
                } else if (wordChanged && active >= 0 && manualCursor != null
                        && active < manualTimeline.lines.size()) {
                    lyricViews.get(active).setText(veloraManualLyricWord(manualTimeline.lines.get(active), currentWord));
                } else if (wordChanged && active >= 0 && active < timedLines.size()
                        && lyricsWordHighlightEnabled && !timedLines.get(active).words.isEmpty()) {
                    lyricViews.get(active).setText(buildWordHighlightedLine(timedLines.get(active), position));
                }
                activeWord[0] = currentWord;

                if (aiSnippet && !MusicAudioCaptureProcessor.isCaptureSessionActive()) {
                    toast("Sesi AI Lyrics 5 menit selesai. Tekan AI Lyrics lagi untuk melanjutkan.");
                    dialog.dismiss();
                    return;
                }
                if (aiSnippet && controller != null && controller.isPlaying()
                        && !aiBusy[0] && position >= nextAiAnalysisAt[0]) {
                    byte[] nextAudio = MusicAudioCaptureProcessor.snapshotWav(AI_LYRICS_SAMPLE_SECONDS);
                    long nextDuration = MusicAudioCaptureProcessor.snapshotDurationMs(AI_LYRICS_SAMPLE_SECONDS);
                    if (nextAudio != null && nextDuration >= 6000L) {
                        long sampleStart = Math.max(0L, position - nextDuration);
                        aiBusy[0] = true;
                        nextAiAnalysisAt[0] = position + AI_LYRICS_RETRY_MS;
                        final boolean fingerprintMatchedForAlignment = aiSongFingerprintMatched;
                        io.execute(() -> {
                            LyricsSource.LyricsResult update = null;
                            try {
                                update = LyricsSource.findWithAi(
                                        track, nextAudio, sampleStart, fingerprintMatchedForAlignment);
                            } catch (Exception error) {
                                Log.w(TAG, "AI lyrics rolling alignment failed for " + track.title, error);
                            }
                            LyricsSource.LyricsResult finalUpdate = update;
                            main.post(() -> {
                                aiBusy[0] = false;
                                if (!dialog.isShowing() || currentTrack == null
                                        || !track.key().equals(currentTrack.key())
                                        || finalUpdate == null || !finalUpdate.verified
                                        || !"ai-snippet".equals(finalUpdate.syncMode)) return;
                                mergeAiSnippetAlignment(
                                        LyricsSource.parseSyncedLyrics(finalUpdate.syncedLyrics),
                                        timedLines, lyricViews);
                                if (finalUpdate.sampleEndMs > 0L) {
                                    nextAiAnalysisAt[0] = finalUpdate.sampleEndMs + AI_LYRICS_RETRY_MS;
                                }
                            });
                        });
                    } else {
                        nextAiAnalysisAt[0] = position + 1000L;
                    }
                }
                long waitMs = 250L;
                if (manualCursor != null && manualCursor.nextCueMs > position
                        && controller != null && controller.isPlaying()) {
                    float speed = controller.getPlaybackParameters().speed;
                    waitMs = Math.max(20L, Math.min(waitMs,
                            (long) ((manualCursor.nextCueMs - position) / Math.max(0.1f, speed))));
                }
                main.postDelayed(this, waitMs);
            }
        };
        dialog.setOnDismissListener(ignored -> {
            if (veloraLyricsScreen == dialog) clearVeloraLyricsScreenBinding();
            main.removeCallbacks(syncLyrics);
            stopAiLyricsSession(aiLyricsSessionId);
        });
        if (dialog.isShowing()) {
            main.post(syncLyrics);
        } else {
            dialog.setOnShowListener(ignored -> main.post(syncLyrics));
            dialog.show();
        }
        styleLyricsWindow(dialog);
    }

    private void styleLyricsWindow(Dialog dialog) {
        Window window = dialog.getWindow();
        if (window != null) {
            window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            window.setBackgroundDrawable(new ColorDrawable(BG));
            window.setStatusBarColor(BG);
            window.setNavigationBarColor(BG);
            window.setLayout(WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.MATCH_PARENT);
        }
    }

    private void showVeloraSoftwareDsp() {
        if (audioEffects != null) audioEffects.release();
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        VeloraDsp.Settings old = VeloraDsp.Settings.decode(prefs.getString(VeloraDspProcessor.KEY, ""));
        int[] gains=old.copyGains(),width={old.width},vocal={old.vocalFocus};
        Dialog dialog=new Dialog(this);dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
        LinearLayout screen=column();screen.setPadding(dp(16),dp(12),dp(16),dp(10));screen.setBackgroundColor(BG);
        LinearLayout top=row();top.setGravity(Gravity.CENTER_VERTICAL);
        TextView back=pill("‹",PANEL_ALT,TEXT);back.setContentDescription("Kembali dari equalizer");
        top.addView(back,new LinearLayout.LayoutParams(dp(44),dp(44)));back.setOnClickListener(v->dialog.dismiss());
        TextView title=serifText("Equalizer",25,TEXT,true);title.setPadding(dp(12),0,0,0);
        top.addView(title,new LinearLayout.LayoutParams(0,-2,1));screen.addView(top);
        ScrollView scrollDsp=new ScrollView(this);scrollDsp.setFillViewport(false);scrollDsp.setVerticalScrollBarEnabled(false);
        LinearLayout controls=column();controls.setPadding(0,dp(8),0,dp(10));scrollDsp.addView(controls);
        screen.addView(scrollDsp,new LinearLayout.LayoutParams(-1,0,1));

        LinearLayout switches=veloraSurface(controls,Color.rgb(48,42,65),BG,20);
        android.widget.Switch enable=new android.widget.Switch(this);
        enable.setText("Aktifkan equalizer");enable.setTextColor(TEXT);enable.setChecked(old.enabled);
        android.widget.Switch leveler=new android.widget.Switch(this);
        leveler.setText("Normalisasi volume");leveler.setTextColor(TEXT);leveler.setChecked(old.soundCheck);
        switches.addView(enable,new LinearLayout.LayoutParams(-1,dp(45)));
        switches.addView(leveler,new LinearLayout.LayoutParams(-1,dp(45)));
        Runnable persist=()->prefs.edit().putString(VeloraDspProcessor.KEY,
                new VeloraDsp.Settings(enable.isChecked(),gains,width[0],leveler.isChecked(),vocal[0]).encode()).apply();
        enable.setOnCheckedChangeListener((v,checked)->persist.run());leveler.setOnCheckedChangeListener((v,checked)->persist.run());

        addSection(controls,"Preset","",null);
        LinearLayout presets=row();String[] presetNames={"Netral","Bass","Vokal","Treble"};
        int[][] values={{0,0,0,0,0,0,0,0,0,0},{60,50,35,20,0,0,0,0,0,0},
                {-20,-15,-10,0,15,30,40,20,0,-10},{0,0,0,0,0,10,20,35,45,50}};
        SeekBar[] sliders=new SeekBar[10];TextView[] labels=new TextView[10],presetButtons=new TextView[4];
        Runnable clearPreset=()->{for(TextView item:presetButtons)if(item!=null)item.setBackground(outlined(PANEL_ALT,LINE,14));};
        for(int i=0;i<presetNames.length;i++){
            final int which=i;TextView item=pill(presetNames[i],PANEL_ALT,TEXT);item.setTextSize(12);
            presetButtons[i]=item;item.setBackground(outlined(PANEL_ALT,LINE,14));
            LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,dp(44),1);lp.setMargins(dp(3),0,dp(3),0);
            presets.addView(item,lp);item.setOnClickListener(v->{
                for(int k=0;k<10;k++)sliders[k].setProgress(values[which][k]+120);
                clearPreset.run();item.setBackground(outlined(PANEL_ALT,accentColor,14));
                enable.setChecked(true);persist.run();
            });installPressFeedback(item);
        }
        controls.addView(presets);
        addSection(controls,"Frekuensi","",null);
        for(int i=0;i<10;i+=2){
            LinearLayout pair=row();
            for(int j=i;j<i+2;j++){
                final int band=j;int hz=VeloraDsp.FREQUENCIES[j];
                String name=hz<1000?hz+" Hz":String.format(Locale.US,"%.0f kHz",hz/1000f);
                LinearLayout card=column();card.setBackground(outlined(PANEL_ALT,LINE,16));card.setPadding(dp(8),dp(10),dp(8),dp(9));
                LinearLayout line=row();line.setGravity(Gravity.CENTER_VERTICAL);
                TextView bandName=text(name,12,TEXT,true);
                TextView value=text(String.format(Locale.US,"%+.1f dB",gains[j]/10f),11,accentColor,false);
                value.setContentDescription(name+" "+value.getText());labels[j]=value;
                line.addView(bandName,new LinearLayout.LayoutParams(0,-2,1));line.addView(value);card.addView(line);
                SeekBar slider=new SeekBar(this);sliders[j]=slider;slider.setMax(240);slider.setProgress(gains[j]+120);
                slider.setContentDescription("Equalizer "+name);slider.setProgressTintList(android.content.res.ColorStateList.valueOf(accentColor));
                slider.setThumbTintList(android.content.res.ColorStateList.valueOf(accentColor));
                slider.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
                    @Override public void onProgressChanged(SeekBar s,int p,boolean user){
                        gains[band]=p-120;value.setText(String.format(Locale.US,"%+.1f dB",gains[band]/10f));
                        value.setContentDescription(name+" "+value.getText());
                        if(user){clearPreset.run();persist.run();}
                    }
                    @Override public void onStartTrackingTouch(SeekBar s){}
                    @Override public void onStopTrackingTouch(SeekBar s){}
                });
                card.addView(slider,new LinearLayout.LayoutParams(-1,dp(46)));
                LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1);lp.setMargins(dp(3),0,dp(3),dp(8));
                pair.addView(card,lp);
            }
            controls.addView(pair);
        }
        addSection(controls,"Stereo & vokal","",null);
        LinearLayout advanced=veloraSurface(controls,PANEL_ALT,BG,18);
        TextView widthLabel=text("Lebar stereo · "+width[0]+"%",13,TEXT,true);advanced.addView(widthLabel);
        SeekBar stereo=new SeekBar(this);stereo.setMax(200);stereo.setProgress(width[0]);
        stereo.setContentDescription("Lebar stereo");
        stereo.setProgressTintList(android.content.res.ColorStateList.valueOf(accentColor));
        stereo.setThumbTintList(android.content.res.ColorStateList.valueOf(accentColor));
        stereo.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
            @Override public void onProgressChanged(SeekBar s,int p,boolean user){width[0]=p;widthLabel.setText("Lebar stereo · "+p+"%");if(user)persist.run();}
            @Override public void onStartTrackingTouch(SeekBar s){}
            @Override public void onStopTrackingTouch(SeekBar s){}
        });advanced.addView(stereo,new LinearLayout.LayoutParams(-1,dp(44)));
        TextView vocalLabel=text("Fokus vokal · "+vocal[0]+"%",13,TEXT,true);advanced.addView(vocalLabel);
        SeekBar vocalSlider=new SeekBar(this);vocalSlider.setMax(200);vocalSlider.setProgress(vocal[0]+100);
        vocalSlider.setContentDescription("Fokus vokal stereo, kiri reduksi, kanan penekanan");
        vocalSlider.setProgressTintList(android.content.res.ColorStateList.valueOf(accentColor));
        vocalSlider.setThumbTintList(android.content.res.ColorStateList.valueOf(accentColor));
        vocalSlider.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
            @Override public void onProgressChanged(SeekBar s,int p,boolean user){vocal[0]=p-100;vocalLabel.setText("Fokus vokal · "+vocal[0]+"%");if(user)persist.run();}
            @Override public void onStartTrackingTouch(SeekBar s){}
            @Override public void onStopTrackingTouch(SeekBar s){}
        });advanced.addView(vocalSlider,new LinearLayout.LayoutParams(-1,dp(44)));
        TextView help=text("Tentang efek",12,MUTED,true);help.setPadding(0,dp(10),0,dp(10));controls.addView(help);
        help.setOnClickListener(v->new AlertDialog.Builder(this).setTitle("Efek audio")
                .setMessage("Efek berlaku pada pemrosesan audio PCM. Fokus vokal mengatur bagian tengah stereo, bukan memisahkan suara dari musik.")
                .setPositiveButton("Tutup",null).show());
        LinearLayout footer=row();TextView reset=pill("Reset",PANEL_ALT,TEXT),done=pill("Selesai",accentColor,Color.WHITE);
        LinearLayout.LayoutParams rlp=new LinearLayout.LayoutParams(0,dp(48),1);rlp.setMargins(0,0,dp(8),0);footer.addView(reset,rlp);
        footer.addView(done,new LinearLayout.LayoutParams(0,dp(48),2));screen.addView(footer);
        reset.setOnClickListener(v->{for(SeekBar slider:sliders)slider.setProgress(120);
            stereo.setProgress(100);vocalSlider.setProgress(100);leveler.setChecked(false);clearPreset.run();persist.run();});
        done.setOnClickListener(v->{persist.run();dialog.dismiss();});
        installPressFeedback(reset);installPressFeedback(done);
        dialog.setContentView(screen);dialog.show();styleLyricsWindow(dialog);
    }

    private void showEqualizer() {
        if (BuildConfig.VELORA_LIRAVA_PREVIEW) { showVeloraSoftwareDsp(); return; }
        int sessionId = MusicPlaybackService.getAudioSessionId();
        if (sessionId <= 0) {
            toast("Putar lagu terlebih dahulu untuk mengaktifkan equalizer.");
            return;
        }
        try {
            if (audioEffects == null
                    || !audioEffects.attach(sessionId, bassBoostLevel, reverbLevel)) {
                toast("Equalizer tidak didukung oleh perangkat ini.");
                return;
            }

            LinearLayout controls = column();
            controls.setPadding(dp(12), dp(10), dp(12), dp(10));
            TextView presetTitle = text("Preset equalizer", 12, MUTED, true);
            controls.addView(presetTitle);
            HorizontalScrollView presetScroll = new HorizontalScrollView(this);
            presetScroll.setHorizontalScrollBarEnabled(false);
            LinearLayout presetRow = row();
            List<SeekBar> bandSliders = new ArrayList<>();
            List<TextView> bandValues = new ArrayList<>();
            String[] presets = {"Flat", "Bass Boost", "Treble", "Vokal", "Pop",
                    "Rock", "Jazz", "Dangdut", "Akustik", "Elektronik"};
            short[] range = audioEffects.getBandLevelRange();
            if ("Custom".equals(equalizerPreset)) restoreCustomEqualizerLevels();
            else applyEqualizerPreset(equalizerPreset, range);
            for (String preset : presets) {
                TextView chip = pill(preset, preset.equals(equalizerPreset) ? accentColor : PANEL,
                        preset.equals(equalizerPreset) ? Color.rgb(25, 21, 18) : TEXT);
                chip.setTextSize(10);
                chip.setMinHeight(dp(40));
                chip.setBackground(outlined(preset.equals(equalizerPreset) ? accentColor : PANEL, LINE, 14));
                LinearLayout.LayoutParams chipParams = new LinearLayout.LayoutParams(-2, dp(40));
                chipParams.setMargins(0, 0, dp(7), 0);
                presetRow.addView(chip, chipParams);
                chip.setOnClickListener(v -> {
                    applyEqualizerPreset(preset, range);
                    for (int i = 0; i < bandSliders.size(); i++) {
                        short level = audioEffects.getBandLevel((short) i);
                        bandSliders.get(i).setProgress(level - range[0]);
                        bandValues.get(i).setText(String.format(Locale.US, "%+.1f dB", level / 100f));
                    }
                    for (int i = 0; i < presetRow.getChildCount(); i++) {
                        View child = presetRow.getChildAt(i);
                        if (child instanceof TextView) {
                            boolean selected = presets[i].equals(equalizerPreset);
                            ((TextView) child).setBackground(outlined(selected ? accentColor : PANEL, LINE, 14));
                            ((TextView) child).setTextColor(selected ? Color.rgb(25, 21, 18) : TEXT);
                        }
                    }
                });
            }
            presetScroll.addView(presetRow);
            LinearLayout.LayoutParams presetParams = new LinearLayout.LayoutParams(-1, dp(46));
            presetParams.setMargins(0, dp(5), 0, dp(9));
            controls.addView(presetScroll, presetParams);

            short bands = audioEffects.getNumberOfBands();
            for (short band = 0; band < bands; band++) {
                int center = audioEffects.getCenterFrequency(band);
                LinearLayout bandHeading = row();
                bandHeading.setGravity(Gravity.CENTER_VERTICAL);
                TextView name = text(String.format(Locale.US, "%.1f kHz", center / 1000000f), 11, TEXT, true);
                TextView value = text(String.format(Locale.US, "%+.1f dB",
                        audioEffects.getBandLevel(band) / 100f), 10, MUTED, false);
                bandHeading.addView(name, new LinearLayout.LayoutParams(0, -2, 1));
                bandHeading.addView(value);
                controls.addView(bandHeading);
                SeekBar slider = new SeekBar(this);
                slider.setMax(range[1] - range[0]);
                slider.setProgress(audioEffects.getBandLevel(band) - range[0]);
                slider.setProgressTintList(android.content.res.ColorStateList.valueOf(accentColor));
                slider.setThumbTintList(android.content.res.ColorStateList.valueOf(accentColor));
                final short selectedBand = band;
                slider.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
                    @Override public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                        if (fromUser && audioEffects != null) {
                            short level = (short) (range[0] + progress);
                            if (audioEffects.setBandLevel(selectedBand, level)) {
                                value.setText(String.format(Locale.US, "%+.1f dB", level / 100f));
                                equalizerPreset = "Custom";
                                persistCustomEqualizerLevels();
                                persistAppearance();
                            }
                        }
                    }
                    @Override public void onStartTrackingTouch(SeekBar seekBar) {}
                    @Override public void onStopTrackingTouch(SeekBar seekBar) {}
                });
                bandSliders.add(slider);
                bandValues.add(value);
                controls.addView(slider);
            }

            TextView bassHeading = text("Bass boost · " + bassBoostLevel + "%", 12, TEXT, true);
            bassHeading.setPadding(0, dp(13), 0, dp(2));
            controls.addView(bassHeading);
            SeekBar bassSlider = new SeekBar(this);
            bassSlider.setMax(100);
            bassSlider.setProgress(bassBoostLevel);
            bassSlider.setProgressTintList(android.content.res.ColorStateList.valueOf(accentColor));
            bassSlider.setThumbTintList(android.content.res.ColorStateList.valueOf(accentColor));
            bassSlider.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
                @Override public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                    if (!fromUser) return;
                    bassBoostLevel = progress;
                    bassHeading.setText("Bass boost · " + progress + "%");
                    applyBassBoostLevel();
                }
                @Override public void onStartTrackingTouch(SeekBar seekBar) {}
                @Override public void onStopTrackingTouch(SeekBar seekBar) { persistAppearance(); }
            });
            controls.addView(bassSlider);

            TextView reverbHeading = text("Reverb · " + reverbLevel + "%", 12, TEXT, true);
            reverbHeading.setPadding(0, dp(10), 0, dp(2));
            controls.addView(reverbHeading);
            SeekBar reverbSlider = new SeekBar(this);
            reverbSlider.setMax(100);
            reverbSlider.setProgress(reverbLevel);
            reverbSlider.setProgressTintList(android.content.res.ColorStateList.valueOf(accentColor));
            reverbSlider.setThumbTintList(android.content.res.ColorStateList.valueOf(accentColor));
            reverbSlider.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
                @Override public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                    if (!fromUser) return;
                    reverbLevel = progress;
                    reverbHeading.setText("Reverb · " + progress + "%");
                    applyReverbLevel();
                }
                @Override public void onStartTrackingTouch(SeekBar seekBar) {}
                @Override public void onStopTrackingTouch(SeekBar seekBar) { persistAppearance(); }
            });
            controls.addView(reverbSlider);

            TextView note = text("Jumlah band dan dukungan efek mengikuti kemampuan audio perangkat.", 10, MUTED, false);
            note.setPadding(0, dp(9), 0, 0);
            controls.addView(note);

            ScrollView scrollEq = new ScrollView(this);
            scrollEq.addView(controls);
            new AlertDialog.Builder(this).setTitle("Audio Equalizer")
                    .setView(scrollEq).setPositiveButton("Selesai", (dialog, which) -> persistAppearance())
                    .show();
        } catch (Exception e) {
            Log.w(TAG, "Device equalizer could not be initialized.", e);
            toast("Equalizer tidak didukung oleh perangkat ini.");
        }
    }

    private void applyEqualizerPreset(String name, short[] range) {
        if (audioEffects == null || !audioEffects.applyPreset(name)) {
            toast("Preset equalizer tidak dapat diterapkan pada perangkat ini.");
            return;
        }
        equalizerPreset = name;
        persistAppearance();
    }

    private void persistCustomEqualizerLevels() {
        if (audioEffects != null) audioEffects.saveCustomLevels();
    }

    private void restoreCustomEqualizerLevels() {
        if (audioEffects != null) audioEffects.restoreCustomLevels();
    }

    private void applyBassBoostLevel() {
        if (audioEffects != null) audioEffects.setBassBoostLevel(bassBoostLevel);
    }

    private void applyReverbLevel() {
        if (audioEffects != null) audioEffects.setReverbLevel(reverbLevel);
    }

    private void loadStore() {
        MusicLibraryStore.load(
                getSharedPreferences(PREFS, MODE_PRIVATE),
                library,
                favorites,
                history,
                searchHistory,
                manualLyrics,
                playlists,
                trackIndex);
        for (MusicTrack track : PodcastStore.loadTracks(this)) {
            if (isNativePlayableTrack(track)) trackIndex.put(track.key(), track);
        }
    }

    private void persistStore() {
        MusicLibraryStore.save(
                getSharedPreferences(PREFS, MODE_PRIVATE),
                library,
                favorites,
                history,
                searchHistory,
                manualLyrics,
                playlists);
    }

    private void loadArtwork(ImageView target, MusicTrack track) {
        if (target == null || track == null) return;
        final String requestToken = track.key() + "|" + track.artworkUrl;
        if (BuildConfig.VELORA_STANDALONE && !isVeloraDeviceTrack(track)) {
            // Original title-inspired cover for every online recording; no remote cover dependency.
            int width=target.getLayoutParams()==null?0:target.getLayoutParams().width;
            int size=width>0&&width<=dp(144)?160:384;
            String key="velora-original:"+track.key()+":"+size;
            target.setTag(requestToken);
            Bitmap original=artworkCache.get(key);
            if(original==null){original=MusicArtwork.create(track,size);if(original!=null)artworkCache.put(key,original);}
            if(original!=null)setArtworkBitmap(target,original);
            return;
        }
        final String generatedKey = "generated:" + track.key();
        target.setTag(requestToken);
        target.setBackground(gradient(Color.rgb(78, 55, 42), Color.rgb(25, 22, 19), 16));

        Bitmap generated = artworkCache.get(generatedKey);
        if (generated != null) {
            setArtworkBitmap(target, generated);
        } else {
            target.setImageDrawable(null);
            if (!activityDestroyed && !artworkIo.isShutdown()) {
                try {
                    artworkIo.execute(() -> {
                        Bitmap fallback = MusicArtwork.create(track, 384);
                        if (fallback == null || activityDestroyed) return;
                        artworkCache.put(generatedKey, fallback);
                        main.post(() -> {
                            if (!activityDestroyed && !isFinishing()
                                    && requestToken.equals(target.getTag())
                                    && target.getDrawable() == null) {
                                setArtworkBitmap(target, fallback);
                            }
                        });
                    });
                } catch (java.util.concurrent.RejectedExecutionException ignored) {
                    // The Activity may be shutting down while a cover is requested.
                }
            }
        }
        if (isVeloraLocalArtistPage()
                || BuildConfig.VELORA_STANDALONE && veloraRadioLocalKeys.contains(track.key())) {
            Bitmap cachedCover = artworkCache.get(track.artworkUrl);
            if (cachedCover != null) {
                setArtworkBitmap(target, cachedCover);
                return;
            }
            Uri cover = Uri.parse(track.artworkUrl);
            if ("file".equals(cover.getScheme())
                    || "content".equals(cover.getScheme()) && isVeloraDeviceContent(cover)) {
                loadArtwork(target, track.artworkUrl, generated, requestToken, track);
            }
        } else if (!track.artworkUrl.isEmpty()) {
            Uri cover = Uri.parse(track.artworkUrl);
            if (BuildConfig.VELORA_STANDALONE && "search".equals(page)
                    && !isTrackProviderArtwork(track, track.artworkUrl)
                    && !("file".equals(cover.getScheme())
                         || "content".equals(cover.getScheme()) && isVeloraDeviceContent(cover))) return;
            loadArtwork(target, track.artworkUrl, generated, requestToken, track);
        } else {
            resolveMissingArtwork(target, track, generated, requestToken);
        }
    }

    private void resolveMissingArtwork(ImageView target, MusicTrack track,
                                       Bitmap fallback, String requestToken) {
        // Velora never queries Apple for substitute artwork; a neutral generated cover is already queued.
        if (BuildConfig.VELORA_STANDALONE || target == null || track == null
                || activityDestroyed || artworkIo.isShutdown()) return;
        String cached = artworkLookupCache.get(track.key());
        if (cached != null) {
            if (!cached.isEmpty() && !cached.equals(track.artworkUrl)) {
                loadArtwork(target, cached, fallback, requestToken, track);
            }
            return;
        }
        try {
            artworkIo.execute(() -> {
                String resolved = "";
                try { resolved = AppleMusicSource.findArtwork(track); }
                catch (Exception error) {
                    Log.w(TAG, "Artwork catalogue lookup failed for " + track.title, error);
                }
                final String resolvedAddress = resolved == null ? "" : resolved;
                artworkLookupCache.put(track.key(), resolvedAddress);
                if (resolvedAddress.isEmpty() || resolvedAddress.equals(track.artworkUrl)
                        || activityDestroyed) return;
                main.post(() -> {
                    if (!activityDestroyed && !isFinishing()
                            && requestToken.equals(target.getTag())) {
                        loadArtwork(target, resolvedAddress, fallback, requestToken, track);
                    }
                });
            });
        } catch (java.util.concurrent.RejectedExecutionException ignored) {
            // The Activity may be shutting down while a cover lookup is queued.
        }
    }

    private void loadArtwork(ImageView target, String address) {
        loadArtwork(target, address, null, "url:" + address, null);
    }

    private void loadArtwork(ImageView target, String address, Bitmap fallback, String requestToken) {
        loadArtwork(target, address, fallback, requestToken, null);
    }

    private void loadArtwork(ImageView target, String address, Bitmap fallback,
                             String requestToken, MusicTrack sourceTrack) {
        if (target == null) return;
        target.setTag(requestToken);
        target.setBackground(gradient(Color.rgb(78, 55, 42), Color.rgb(25, 22, 19), 16));
        if (fallback != null) setArtworkBitmap(target, fallback);
        else if(BuildConfig.VELORA_STANDALONE) {
            // Distinct local placeholder, never a giant logo mistaken for song artwork.
            if(sourceTrack!=null){
                String key="placeholder:"+sourceTrack.key();
                Bitmap placeholder=artworkCache.get(key);
                if(placeholder==null){placeholder=MusicArtwork.create(sourceTrack,160);if(placeholder!=null)artworkCache.put(key,placeholder);}
                if(placeholder!=null)setArtworkBitmap(target,placeholder);
                else target.setImageDrawable(null);
            }else target.setImageDrawable(null);
        } else target.setImageDrawable(null);
        if (address == null || address.isEmpty() || activityDestroyed || artworkIo.isShutdown()) return;

        Bitmap cached = artworkCache.get(address);
        if (cached != null) {
            setArtworkBitmap(target, cached);
            return;
        }

        try {
            (BuildConfig.VELORA_STANDALONE && address.startsWith("https://") ? veloraCoverNetwork : artworkIo).execute(() -> {
                if (activityDestroyed || isFinishing()) return;
                Bitmap bitmap = null;
                HttpURLConnection connection = null;
                boolean cacheProvider = BuildConfig.VELORA_STANDALONE && isTrackProviderArtwork(sourceTrack,address);
                try {
                    if (cacheProvider) bitmap=VeloraCoverCache.read(getCacheDir(),address);
                    Uri uri = Uri.parse(address);
                    String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
                    if (bitmap != null) {
                        // Previously loaded exact recording art remains useful on slow connections.
                    } else if ("file".equals(scheme)) {
                        bitmap = decodeArtworkFile(uri.getPath());
                    } else if ("content".equals(scheme)) {
                        try (InputStream in = getContentResolver().openInputStream(uri)) {
                            if (in != null) bitmap = decodeArtwork(in);
                        }
                    } else if ("https".equals(scheme) && uri.getHost() != null) {
                        connection = (HttpURLConnection) new URL(address).openConnection();
                        connection.setConnectTimeout(9000);
                        connection.setReadTimeout(12000);
                        connection.setInstanceFollowRedirects(!(sourceTrack != null && "audius".equals(sourceTrack.source) && AudiusSource.isSafeArtwork(address)));
                        connection.setRequestProperty("User-Agent",
                                "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36 Auralys/2.2");
                        connection.setRequestProperty("Accept", "image/webp,image/png,image/jpeg,image/*;q=0.8");
                        int status = connection.getResponseCode();
                        String contentType = connection.getContentType();
                        long contentLength = connection.getContentLengthLong();
                        boolean finalHttps = connection.getURL() != null
                                && "https".equalsIgnoreCase(connection.getURL().getProtocol());
                        boolean imageResponse = contentType != null
                                && contentType.toLowerCase(Locale.ROOT).startsWith("image/");
                        if (status >= 200 && status < 300 && finalHttps && imageResponse
                                && (contentLength < 0L || contentLength <= MAX_ARTWORK_BYTES)) {
                            try (InputStream in = connection.getInputStream()) {
                                bitmap = decodeArtwork(in);
                            }
                        } else {
                            Log.w(TAG, "Artwork response rejected: HTTP " + status
                                    + ", type=" + contentType + ", host=" + safeArtworkHost(address));
                        }
                    }
                } catch (Exception error) {
                    Log.w(TAG, "Artwork load failed for " + safeArtworkHost(address), error);
                } finally {
                    if (connection != null) connection.disconnect();
                }

                Bitmap result = bitmap;
                if (result != null && cacheProvider) VeloraCoverCache.write(getCacheDir(),address,result);
                if (result != null && !activityDestroyed) {
                    artworkCache.put(address, result);
                    main.post(() -> {
                        if (!activityDestroyed && !isFinishing()
                                && requestToken.equals(target.getTag())) {
                            setArtworkBitmap(target, result);
                        }
                    });
                } else if (cacheProvider && sourceTrack != null && "audius".equals(sourceTrack.source)
                        && !address.equals(sourceTrack.artworkUrl)
                        && isTrackProviderArtwork(sourceTrack,sourceTrack.artworkUrl) && !activityDestroyed) {
                    // A small rendition is not guaranteed to exist. Retry the exact
                    // full-size artwork from the same API record, never another song.
                    main.post(() -> {
                        if(!activityDestroyed && !isFinishing() && requestToken.equals(target.getTag()))
                            loadArtwork(target,sourceTrack.artworkUrl,fallback,requestToken,sourceTrack);
                    });
                } else if (sourceTrack != null && !sourceTrack.artworkUrl.isEmpty()
                        && address.equals(sourceTrack.artworkUrl) && !activityDestroyed) {
                    main.post(() -> {
                        if (!activityDestroyed && !isFinishing()
                                && requestToken.equals(target.getTag())) {
                            resolveMissingArtwork(target, sourceTrack, fallback, requestToken);
                        }
                    });
                }
            });
        } catch (java.util.concurrent.RejectedExecutionException ignored) {
            // The Activity may be shutting down while an old render callback arrives.
        }
    }

    private Bitmap decodeArtwork(InputStream input) throws java.io.IOException {
        if (input == null) return null;
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int total = 0;
        int count;
        while ((count = input.read(buffer)) != -1) {
            total += count;
            if (total > MAX_ARTWORK_BYTES) {
                throw new java.io.IOException("Artwork exceeds the 6 MB image limit.");
            }
            output.write(buffer, 0, count);
        }
        byte[] bytes = output.toByteArray();
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0
                || bounds.outWidth > MAX_ARTWORK_DIMENSION
                || bounds.outHeight > MAX_ARTWORK_DIMENSION) return null;
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inSampleSize = artworkSampleSize(bounds.outWidth, bounds.outHeight);
        options.inPreferredConfig = Bitmap.Config.ARGB_8888;
        return BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
    }

    private Bitmap decodeArtworkFile(String path) {
        if (path == null || path.isEmpty()) return null;
        File file = new File(path);
        if (!file.isFile() || file.length() <= 0L || file.length() > MAX_ARTWORK_BYTES) return null;
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(path, bounds);
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0
                || bounds.outWidth > MAX_ARTWORK_DIMENSION
                || bounds.outHeight > MAX_ARTWORK_DIMENSION) return null;
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inSampleSize = artworkSampleSize(bounds.outWidth, bounds.outHeight);
        options.inPreferredConfig = Bitmap.Config.ARGB_8888;
        return BitmapFactory.decodeFile(path, options);
    }

    private int artworkSampleSize(int width, int height) {
        int sample = 1;
        while ((width / sample > TARGET_ARTWORK_DIMENSION
                || height / sample > TARGET_ARTWORK_DIMENSION) && sample < 64) {
            sample *= 2;
        }
        return sample;
    }

    private void setArtworkBitmap(ImageView target, Bitmap bitmap) {
        if (target == null || bitmap == null) return;
        target.animate().cancel();
        if (BuildConfig.VELORA_STANDALONE && !veloraMotionEnabled()) {
            target.setAlpha(1f);
            target.setImageBitmap(bitmap);
            return;
        }
        target.setAlpha(0f);
        target.setImageBitmap(bitmap);
        target.animate().alpha(1f)
                .setDuration(280L)
                .setInterpolator(new DecelerateInterpolator())
                .start();
    }

    private void pulseControl(View target) {
        if (target == null || (BuildConfig.VELORA_STANDALONE && !veloraMotionEnabled())) return;
        target.animate().cancel();
        float start = BuildConfig.VELORA_STANDALONE ? 0.91f : 0.88f;
        target.setScaleX(start);
        target.setScaleY(start);
        target.animate().scaleX(1f).scaleY(1f)
                .setDuration(BuildConfig.VELORA_STANDALONE ? 185L : 220L)
                .setInterpolator(BuildConfig.VELORA_STANDALONE
                        ? new DecelerateInterpolator(1.65f) : new OvershootInterpolator(1.45f))
                .start();
    }

    private String safeArtworkHost(String address) {
        try {
            String host = Uri.parse(address).getHost();
            return host == null || host.isEmpty() ? "local artwork" : host;
        } catch (Exception ignored) {
            return "unknown artwork host";
        }
    }

    private ImageView coverView(int sizeDp) {
        ImageView image = new ImageView(this);
        image.setLayoutParams(new LinearLayout.LayoutParams(dp(sizeDp), dp(sizeDp)));
        image.setBackground(gradient(Color.rgb(78, 55, 42), Color.rgb(25, 22, 19), 14));
        image.setScaleType(ImageView.ScaleType.CENTER_CROP);
        image.setClipToOutline(true);
        return image;
    }

    private EditText field(String hint) {
        EditText input = new EditText(this);
        input.setSingleLine(true);
        input.setTextColor(TEXT);
        input.setHintTextColor(MUTED);
        input.setHint(hint);
        input.setPadding(dp(13), dp(8), dp(13), dp(8));
        input.setBackground(rounded(PANEL, 13));
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, dp(48));
        params.setMargins(0, dp(5), 0, dp(5));
        input.setLayoutParams(params);
        return input;
    }

    private TextView pill(String value, int background, int foreground) {
        TextView v = text(value, 12, foreground, true);
        v.setGravity(Gravity.CENTER);
        v.setPadding(dp(12), dp(8), dp(12), dp(8));
        v.setBackground(rounded(background, 14));
        return v;
    }

    private LinearLayout addStatusBadge(String label) {
        LinearLayout badge = row();
        badge.setGravity(Gravity.CENTER_VERTICAL);
        badge.setPadding(dp(9), dp(5), dp(10), dp(5));
        badge.setBackground(glassCard(
                Color.argb(150, 45, 39, 34), Color.argb(125, 24, 22, 20),
                Color.argb(90, 207, 107, 68), 20));
        View dot = new View(this);
        dot.setBackground(rounded(accentColor, 8));
        badge.addView(dot, new LinearLayout.LayoutParams(dp(6), dp(6)));
        TextView caption = text(label, 9, MUTED, true);
        caption.setLetterSpacing(0.11f);
        LinearLayout.LayoutParams captionParams = new LinearLayout.LayoutParams(-2, -2);
        captionParams.setMargins(dp(7), 0, 0, 0);
        badge.addView(caption, captionParams);
        if (BuildConfig.VELORA_STANDALONE) return badge;
        ObjectAnimator pulse = ObjectAnimator.ofFloat(dot, View.ALPHA, 0.35f, 1f);
        pulse.setDuration(950L);
        pulse.setRepeatCount(ObjectAnimator.INFINITE);
        pulse.setRepeatMode(ObjectAnimator.REVERSE);
        pulse.setInterpolator(new LinearInterpolator());
        ambientAnimations.add(pulse);
        return badge;
    }

    private void startAmbientAnimations() {
        for (ObjectAnimator animation : ambientAnimations) {
            if (!animation.isStarted()) animation.start();
        }
    }

    private void stopAmbientAnimations() {
        for (ObjectAnimator animation : ambientAnimations) animation.cancel();
    }

    private void animatePageTree(View view, int[] order, int depth) {
        if (view == null || view.getVisibility() != View.VISIBLE) return;
        view.animate().cancel();
        view.setAlpha(0f);
        view.setTranslationY(dp(Math.min(14, 5 + (depth * 2))));
        long delay = Math.min(order[0]++ * 12L, 280L);
        view.animate().alpha(1f).translationY(0f)
                .setStartDelay(delay)
                .setDuration(260L)
                .setInterpolator(new DecelerateInterpolator())
                .start();
        if (view.isClickable() || view.isLongClickable()) installPressFeedback(view);
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                animatePageTree(group.getChildAt(i), order, depth + 1);
            }
        }
    }

    private boolean veloraMotionEnabled() {
        android.os.PowerManager power = (android.os.PowerManager) getSystemService(POWER_SERVICE);
        return (!BuildConfig.VELORA_STANDALONE || veloraInterfaceMotion)
                && (power == null || !power.isPowerSaveMode())
                && android.provider.Settings.Global.getFloat(getContentResolver(),
                        android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f
                && android.provider.Settings.Global.getFloat(getContentResolver(),
                        android.provider.Settings.Global.TRANSITION_ANIMATION_SCALE, 1f) > 0f
                && (android.os.Build.VERSION.SDK_INT < 26 || android.animation.ValueAnimator.areAnimatorsEnabled());
    }

    private LinearLayout veloraSurface(LinearLayout parent, int tone, int base, int radius) {
        LinearLayout surface = column();
        surface.setBackground(glassCard(tone, base, LINE, radius));
        surface.setPadding(dp(17), dp(15), dp(17), dp(9));
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.setMargins(0, dp(4), 0, dp(12));
        parent.addView(surface, params);
        return surface;
    }

    private void veloraEyebrow(LinearLayout host, String label) {
        TextView eyebrow = text(label, 10, accentColor, true);
        eyebrow.setLetterSpacing(0.14f);
        eyebrow.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        host.addView(eyebrow);
    }

    private void stopVeloraPageMotion() {
        android.animation.ValueAnimator motion = veloraPageMotion;
        if (motion != null) {
            veloraPageMotion = null;
            motion.cancel();
        }
    }

    private void animateVeloraRoute(View target, String route) {
        final boolean animate = veloraMotionEnabled();
        if (BuildConfig.DEBUG) Log.d("VeloraMotion", "route=" + route + " motion=" + animate);
        if (!animate) return;

        // One finite animator per transition; the full-motion edition uses layered stagger.
        // Do not replay on title results, covers, or playhead refreshes in the same route.
        boolean player = "now".equals(route);
        boolean horizontal = "search".equals(route);
        final boolean full = BuildConfig.VELORA_LIRAVA_PREVIEW;
        final int count = full ? 8 : 4;
        final List<View> entries = new ArrayList<>(count);
        if (target instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) target;
            for (int i = 0; i < group.getChildCount() && entries.size() < count; i++) {
                View child = group.getChildAt(i);
                if (child.getVisibility() != View.VISIBLE) continue;
                // The Search editor remains stationary as the content beneath enters.
                if (horizontal && i == 0) continue;
                entries.add(child);
            }
        }
        int lead = dp(player ? 10 : "library".equals(route) ? 6 : 5);
        int lag = dp(player ? 11 : 8);
        final Runnable settle = () -> {
            target.setAlpha(1f);
            target.setTranslationY(0f);
            for (View item : entries) {
                item.setAlpha(1f);
                item.setTranslationX(0f);
                item.setTranslationY(0f);
                item.setScaleX(1f); item.setScaleY(1f); item.setRotation(0f);
            }
        };
        target.setAlpha(0.94f);
        if (!horizontal) target.setTranslationY(lead);
        for (View item : entries) {
            item.setAlpha(0.80f);
            if (full) { item.setScaleX(0.94f); item.setScaleY(0.94f); if (player) item.setRotation(1.4f); }
            if (horizontal) item.setTranslationX(lag);
            else item.setTranslationY(lag);
        }

        android.animation.ValueAnimator motion = android.animation.ValueAnimator.ofFloat(0f, 1f);
        veloraPageMotion = motion;
        motion.setDuration(full ? (player ? 620L : horizontal ? 420L : 500L) : (player ? 300L : 270L));
        motion.setInterpolator(new LinearInterpolator());
        DecelerateInterpolator easing = new DecelerateInterpolator(1.35f);
        motion.addUpdateListener(value -> {
            float fraction = (Float) value.getAnimatedValue();
            float progress = easing.getInterpolation(Math.min(1f, fraction / 0.72f));
            target.setAlpha(0.94f + 0.06f * progress);
            if (!horizontal) target.setTranslationY(lead * (1f - progress));
            for (int i = 0; i < entries.size(); i++) {
                float phase = Math.max(0f, Math.min(1f, (fraction - i * (full ? 0.045f : 0.10f)) / 0.66f));
                float step = easing.getInterpolation(phase);
                View item = entries.get(i);
                item.setAlpha(0.80f + 0.20f * step);
                if (full) {
                    float scale=0.94f+0.06f*step;
                    item.setScaleX(scale); item.setScaleY(scale);
                    if (player) item.setRotation(1.4f*(1f-step));
                }
                if (horizontal) item.setTranslationX(lag * (1f - step));
                else item.setTranslationY(lag * (1f - step));
            }
        });
        motion.addListener(new android.animation.AnimatorListenerAdapter() {
            @Override public void onAnimationEnd(android.animation.Animator animation) {
                settle.run();
                if (veloraPageMotion == motion) veloraPageMotion = null;
            }
        });
        motion.start();
    }

    /** Decorative cinematic artwork border: no claim to measure or represent audio amplitude. */
    private static final class VeloraAuraView extends View {
        private final android.graphics.Paint paint = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        private final android.graphics.RectF frame = new android.graphics.RectF();
        private final int accent;
        private android.graphics.SweepGradient ring;
        private final android.graphics.Matrix matrix = new android.graphics.Matrix();
        private boolean running;
        VeloraAuraView(Context c, int accent) {
            super(c);
            this.accent=accent;
            setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            setClickable(false);setFocusable(false);
        }
        void setRunning(boolean value) { if(running!=value){running=value;invalidate();} }
        @Override protected void onSizeChanged(int w,int h,int ow,int oh) {
            float inset = getResources().getDisplayMetrics().density*4f;
            frame.set(inset,inset,w-inset,h-inset);
            if(w>0&&h>0)ring=new android.graphics.SweepGradient(w/2f,h/2f,
                new int[]{0xffad46ff,accent,0xfff0ac65,0xff655aff,0xffad46ff},null);
        }
        @Override protected void onDraw(android.graphics.Canvas c) {
            super.onDraw(c);
            if(!running||ring==null||getWidth()==0||getHeight()==0)return;
            float phase=(android.os.SystemClock.uptimeMillis()%9000L)/9000f;
            float d=getResources().getDisplayMetrics().density;
            matrix.setRotate(phase*360f,getWidth()/2f,getHeight()/2f);ring.setLocalMatrix(matrix);
            paint.setShader(ring);paint.setStyle(android.graphics.Paint.Style.STROKE);
            // Nested glows create a luminous edge without obscuring artwork or controls.
            for(int j=3;j>=1;j--){paint.setStrokeWidth(d*j*2f);paint.setAlpha(j==1?230:24*(4-j));c.drawRoundRect(frame,d*25f,d*25f,paint);}
            paint.setShader(null);paint.setStyle(android.graphics.Paint.Style.FILL);
            float w=getWidth(),h=getHeight();
            for(int j=0;j<38;j++){
                float t=(phase+(j*0.6180339f))%1f;
                float x=(j%2==0)?d*(3+10*(float)Math.sin(j+phase*6.283f)):w-d*(3+10*(float)Math.sin(j+phase*6.283f));
                float y=d*5f+t*(h-d*10f);
                paint.setColor(j%3==0?0xffffe6be:accent);paint.setAlpha((int)(45+120*Math.sin(Math.PI*t)));
                c.drawCircle(x,y,d*(1f+(j%4)*0.38f),paint);
            }
            if(running&&isAttachedToWindow()&&getWindowVisibility()==View.VISIBLE)postInvalidateOnAnimation();
        }
        @Override protected void onDetachedFromWindow(){running=false;super.onDetachedFromWindow();}
    }

    private void animateShellEntrance(View target, long delayMs) {
        if (target == null) return;
        if (BuildConfig.VELORA_STANDALONE) {
            target.animate().cancel();
            target.setAlpha(1f);
            target.setTranslationY(0f);
            if (target == miniPlayer && veloraMotionEnabled()) {
                target.setTranslationY(dp(9));
                target.setAlpha(0.84f);
                target.animate().translationY(0f).alpha(1f).setDuration(210L)
                        .setInterpolator(new DecelerateInterpolator()).start();
            }
            return;
        }
        target.animate().cancel();
        target.setAlpha(0f);
        target.setTranslationY(dp(7));
        target.animate().alpha(1f).translationY(0f)
                .setStartDelay(delayMs)
                .setDuration(280L)
                .setInterpolator(new DecelerateInterpolator())
                .start();
    }

    private void installPressFeedback(View target) {
        target.setOnTouchListener((view, event) -> {
            int action = event.getActionMasked();
            if (BuildConfig.VELORA_STANDALONE && !veloraMotionEnabled()) {
                view.animate().cancel();
                view.setScaleX(1f);
                view.setScaleY(1f);
                return false;
            }
            if (action == MotionEvent.ACTION_DOWN) {
                view.animate().cancel();
                view.animate().scaleX(0.975f).scaleY(0.975f)
                        .setDuration(85L)
                        .setInterpolator(new DecelerateInterpolator())
                        .start();
            } else if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
                view.animate().cancel();
                view.animate().scaleX(1f).scaleY(1f)
                        .setDuration(170L)
                        .setInterpolator(new OvershootInterpolator(1.15f))
                        .start();
            }
            return false;
        });
    }

    private void cancelAnimationsRecursively(View view) {
        if (view == null) return;
        view.animate().cancel();
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                cancelAnimationsRecursively(group.getChildAt(i));
            }
        }
    }

    private LinearLayout discoveryTile(String glyph, String title, String subtitle, Runnable action) {
        LinearLayout tile = column();
        tile.setGravity(Gravity.CENTER_VERTICAL);
        tile.setPadding(dp(16), dp(12), dp(14), dp(12));
        tile.setBackground(glassCard(
                Color.argb(218, 53, 47, 41), Color.argb(188, 25, 22, 20),
                Color.argb(82, 207, 107, 68), 18));
        tile.setElevation(dp(3));
        tile.addView(text(glyph, 22, accentColor, true));
        TextView name = serifText(title, 20, TEXT, true);
        name.setPadding(0, dp(3), 0, dp(1));
        tile.addView(name);
        if (subtitle != null && !subtitle.trim().isEmpty()) {
            tile.addView(text(subtitle, 10, MUTED, false));
        }
        tile.setContentDescription(title + (subtitle == null || subtitle.trim().isEmpty()
                ? "" : ". " + subtitle));
        tile.setFocusable(true);
        tile.setOnClickListener(v -> action.run());
        return tile;
    }

    private TextView serifText(String value, int size, int color, boolean bold) {
        TextView v = text(value, size, color, bold);
        v.setTypeface(Typeface.create(uiFont, bold ? Typeface.BOLD : Typeface.NORMAL));
        v.setIncludeFontPadding(false);
        return v;
    }

    private GradientDrawable outlined(int background, int border, int radiusDp) {
        GradientDrawable d = rounded(background, radiusDp);
        d.setStroke(dp(1), border);
        return d;
    }

    private TextView text(String value, int size, int color, boolean bold) {
        TextView v = new TextView(this);
        v.setText(value);
        v.setTextSize(size);
        v.setTextColor(color);
        v.setGravity(Gravity.CENTER_VERTICAL);
        v.setTypeface(Typeface.create("sans-serif", bold ? Typeface.BOLD : Typeface.NORMAL));
        return v;
    }

    private LinearLayout row() {
        LinearLayout v = new LinearLayout(this);
        v.setOrientation(LinearLayout.HORIZONTAL);
        return v;
    }

    private LinearLayout column() {
        LinearLayout v = new LinearLayout(this);
        v.setOrientation(LinearLayout.VERTICAL);
        return v;
    }

    private GradientDrawable rounded(int color, int radiusDp) {
        int red = Color.red(color), green = Color.green(color), blue = Color.blue(color);
        int top = Color.argb(238, Math.min(255, red + 7), Math.min(255, green + 7), Math.min(255, blue + 9));
        int bottom = Color.argb(218, Math.max(0, red - 5), Math.max(0, green - 5), Math.max(0, blue - 3));
        GradientDrawable d = new GradientDrawable(
                GradientDrawable.Orientation.TL_BR, new int[]{top, bottom});
        d.setCornerRadius(dp(radiusDp));
        d.setStroke(dp(1), Color.argb(48, 207, 154, 128));
        return d;
    }

    private GradientDrawable gradient(int first, int second, int radiusDp) {
        GradientDrawable d = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{first, second});
        d.setCornerRadius(dp(radiusDp));
        return d;
    }

    private GradientDrawable glassCard(int first, int second, int stroke, int radiusDp) {
        GradientDrawable drawable = gradient(first, second, radiusDp);
        drawable.setStroke(dp(1), stroke);
        return drawable;
    }

    private int dp(float value) {
        return (int) (value * displayScale * getResources().getDisplayMetrics().density + 0.5f);
    }

    private String sourceLabel(String source) {
        if ("youtube_music".equals(source)) return "YouTube Music";
        if ("audius".equals(source)) return "Audius";
        if (DogmazicSource.SOURCE.equals(source)) return "Dogmazic";
        if (EleMusicSource.SOURCE.equals(source)) return EleMusicSource.PROVIDER;
        if ("openverse".equals(source)) return "Openverse";
        if ("internet_archive".equals(source)) return "Internet Archive";
        if ("wikimedia_commons".equals(source)) return "Wikimedia Commons";
        if (VeloraIncompetech.SOURCE.equals(source)) return VeloraIncompetech.PROVIDER;
        if ("apple_catalog".equals(source)) return "Apple Music";
        if ("shazam_chart".equals(source)) return "Shazam Charts";
        if ("local".equals(source)) return "Perangkat";
        if ("offline".equals(source)) return "Unduhan offline";
        return "URL";
    }

    private String formatListeningTime(long ms) {
        long minutes = Math.max(0L, ms) / 60000L;
        long days = minutes / (24L * 60L);
        long hours = (minutes / 60L) % 24L;
        long remainingMinutes = minutes % 60L;
        if (days > 0L) return days + " hari " + hours + " jam";
        if (minutes >= 60L) return hours + " jam " + remainingMinutes + " menit";
        return minutes + " menit";
    }

    private String formatDuration(long ms) {
        if (ms < 0) ms = 0;
        long seconds = ms / 1000L;
        return String.format(Locale.US, "%d:%02d", seconds / 60L, seconds % 60L);
    }

    private void toast(String message) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
    }

    @Override
    public void onBackPressed() {
        if (BuildConfig.VELORA_STANDALONE && "settings".equals(page)) backFromVeloraSettings();
        else if ("now".equals(page)) closeNowPlaying();
        else if (isVeloraLocalArtistPage() || ("library".equals(page) && (libraryFilter.startsWith("album:") || libraryFilter.startsWith("artist:")))) {
            libraryFilter = libraryGroupParentFilter;
            showPage("library");
        } else if ("playlists".equals(page) && selectedPlaylist != null) {
            selectedPlaylist = null;
            showPage("playlists");
        } else if (!"home".equals(page)) showPage("home");
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        activityDestroyed = true;
        cancelVeloraLyricsLookup();
        closeVeloraLyricsScreen();
        veloraLyricsIo.shutdownNow();
        cancelMicrophoneCapture();
        cancelVeloraTitleVoice();
        stopAiLyricsSession(aiLyricsSessionId);
        MusicAudioCaptureProcessor.stopCaptureSession();
        stopPlaybackAnimations();
        stopAmbientAnimations();
        stopVeloraPageMotion();
        cancelAnimationsRecursively(root);
        nowPlayingArtwork = null;
        nowPlayingAura = null;
        visualizerAnimations.clear();
        miniVisualizerAnimations.clear();
        ambientAnimations.clear();
        searchGeneration++;
        cancelSearchTasks();
        persistPlaybackQueue();
        main.removeCallbacks(progressTick);
        main.removeCallbacks(queuePersistenceTick);
        if (controller != null) controller.removeListener(playerListener);
        if (controllerFuture != null) MediaController.releaseFuture(controllerFuture);
        if (recommendationTask != null) recommendationTask.cancel(true);
        recommendationsLoading = false;
        if (audioEffects != null) audioEffects.release();
        microphoneIo.shutdownNow();
        io.shutdownNow();
        musicUpdateIo.shutdownNow();
        searchIo.shutdownNow();
        liravaResolveIo.shutdownNow();
        artworkIo.shutdownNow();
        veloraCoverNetwork.shutdownNow();
        localAudioIo.shutdownNow();
        super.onDestroy();
    }
}
