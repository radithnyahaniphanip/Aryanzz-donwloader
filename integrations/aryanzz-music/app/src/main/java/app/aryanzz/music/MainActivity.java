package app.aryanzz.music;

import android.animation.ObjectAnimator;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.MediaMetadataRetriever;
import android.media.audiofx.Equalizer;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.util.Log;
import android.util.LruCache;
import android.view.Gravity;
import android.view.View;
import android.view.animation.LinearInterpolator;
import android.view.inputmethod.EditorInfo;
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
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.PlaybackParameters;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;

import com.google.common.util.concurrent.ListenableFuture;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

public final class MainActivity extends ComponentActivity {
    private static final int BG = Color.rgb(7, 10, 18);
    private static final int PANEL = Color.rgb(18, 26, 42);
    private static final int PANEL_ALT = Color.rgb(27, 37, 57);
    private static final int TEXT = Color.rgb(241, 246, 255);
    private static final int MUTED = Color.rgb(155, 171, 194);
    private static final int ACCENT = Color.rgb(96, 222, 216);
    private static final int LINE = Color.rgb(50, 65, 91);
    private static final String PREFS = "aryanzz_music_local_v1";
    private static final String TAG = "ARYANZZMusic";

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newFixedThreadPool(3);
    // Interactive searches must not wait behind the startup/trending catalogue queue.
    private final ExecutorService searchIo = Executors.newFixedThreadPool(6);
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
    private final List<MusicTrack> library = new ArrayList<>();
    private final List<MusicTrack> trending = new ArrayList<>();
    private final List<MusicTrack> recommendations = new ArrayList<>();
    private final List<MusicTrack> searchResults = new ArrayList<>();
    private final List<MusicTrack> collectionTracks = new ArrayList<>();
    private final List<MusicCollection> collectionResults = new ArrayList<>();
    private final List<MusicTrack> history = new ArrayList<>();
    private final Map<String, MusicTrack> trackIndex = new HashMap<>();
    private final Set<String> favorites = new HashSet<>();
    // These sets are read by background catalogue lookups and written by the UI/player callbacks.
    private final Set<String> playbackFallbackAttempted = ConcurrentHashMap.newKeySet();
    private final Set<String> shortPreviewRejected = ConcurrentHashMap.newKeySet();
    // Lyrics are prefetched once per track so the in-player lyrics action opens
    // immediately after the first lookup and does not repeat network requests.
    private final Map<String, LyricsSource.LyricsResult> lyricsCache = new HashMap<>();
    private final Set<String> lyricsLookupsInProgress = new HashSet<>();
    private String pendingLyricsTrackKey = "";
    private final LinkedHashMap<String, ArrayList<String>> playlists = new LinkedHashMap<>();

    private LinearLayout root, pageHost, miniPlayer, bottomNav;
    private ScrollView scroll;
    private TextView miniTitle, miniArtist, miniPlay;
    private ImageView miniArtView;
    private String miniArtworkKey = "";
    private String page = "home";
    private String searchQuery = "";
    private String selectedCollectionTitle = "";
    private String libraryFilter = "all";
    private int searchGeneration = 0;
    private int searchPage = 0;
    private boolean searchInitialLoading = false;
    private boolean searchMoreLoading = false;
    private boolean searchMoreExhausted = false;
    // Invalidates stale catalogue resolutions and fallback searches after a new user selection.
    private int playbackGeneration = 0;
    private View searchResultsAnchor;
    private boolean searchResultsAutoScrolled = false;
    private boolean trendingLoadComplete = false;
    private boolean recommendationsLoading = false;
    private String recommendationArtistSeed = "";
    private Future<?> recommendationTask;
    private String selectedPlaylist = null;
    private MusicTrack currentTrack;
    private MediaController controller;
    private ListenableFuture<MediaController> controllerFuture;
    private MusicTrack pendingTrack;
    private List<MusicTrack> pendingQueue;
    private ActivityResultLauncher<Intent> audioPicker;
    private Equalizer equalizer;
    private SeekBar nowSeek;
    private TextView nowTime, nowDuration, nowPlayButton, nowSpeedButton;
    private ImageView nowPlayingArtwork;
    private ObjectAnimator artworkRotation;
    private final List<ObjectAnimator> visualizerAnimations = new ArrayList<>();
    private boolean updatingSeek = false;
    private volatile boolean activityDestroyed = false;
    private boolean amoledTheme = false;
    private boolean animationsEnabled = true;

    private final Player.Listener playerListener = new Player.Listener() {
        @Override
        public void onMediaItemTransition(MediaItem item, int reason) {
            if (item != null) {
                MusicTrack match = trackIndex.get(item.mediaId);
                if (match != null) {
                    currentTrack = match;
                    if (!pendingLyricsTrackKey.isEmpty()
                            && !pendingLyricsTrackKey.equals(match.key())) {
                        pendingLyricsTrackKey = "";
                    }
                    addHistory(match);
                    prefetchLyrics(match);
                }
            }
            updateMiniPlayer();
            if ("now".equals(page)) showPage("now");
        }

        @Override
        public void onIsPlayingChanged(boolean isPlaying) {
            updateMiniPlayer();
            updateNowPlayButton();
            updatePlaybackAnimations();
        }

        @Override
        public void onPlaybackStateChanged(int playbackState) {
            if (playbackState == Player.STATE_READY) rejectPreviewLengthTrack();
            updateMiniPlayer();
            updateNowPlayingProgress();
        }

        @Override
        public void onPlayerError(PlaybackException error) {
            handleOnlinePlaybackFallback(error);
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
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        loadStore();
        audioPicker = registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(),
                result -> {
                    if (result.getResultCode() == RESULT_OK && result.getData() != null) {
                        handleAudioPickerResult(result.getData());
                    }
                });
        buildShell();
        connectPlaybackService();
        loadTrending();
        loadRecommendations();
        showPage("home");
    }

    private void buildShell() {
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        if (amoledTheme) root.setBackgroundColor(Color.BLACK);
        else root.setBackground(gradient(BG, Color.rgb(11, 18, 32), 0));
        setContentView(root);
        ViewCompat.setOnApplyWindowInsetsListener(root, (view, windowInsets) -> {
            Insets systemBars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars());
            view.setPadding(0, systemBars.top, 0, systemBars.bottom);
            return windowInsets;
        });
        ViewCompat.requestApplyInsets(root);

        LinearLayout header = row();
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(17), dp(12), dp(17), dp(10));
        header.setBackground(glassCard(Color.argb(190, 18, 31, 51), Color.argb(150, 8, 15, 28), Color.argb(55, 190, 220, 255), 18));
        LinearLayout brandStack = column();
        TextView brand = text("ARYANZZ MUSIC", 18, TEXT, true);
        brand.setLetterSpacing(0.06f);
        brandStack.addView(brand);
        header.addView(brandStack, new LinearLayout.LayoutParams(0, -2, 1));
        TextView settings = pill("⚙", PANEL, TEXT);
        settings.setTextSize(20);
        settings.setBackground(outlined(PANEL, LINE, 14));
        settings.setOnClickListener(v -> showPage("settings"));
        header.addView(settings, new LinearLayout.LayoutParams(dp(44), dp(44)));
        root.addView(header);

        scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setClipToPadding(false);
        pageHost = column();
        pageHost.setPadding(dp(17), dp(5), dp(17), dp(24));
        scroll.addView(pageHost);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));

        miniPlayer = row();
        miniPlayer.setGravity(Gravity.CENTER_VERTICAL);
        miniPlayer.setPadding(dp(10), dp(9), dp(10), dp(9));
        miniPlayer.setBackground(glassCard(
                Color.argb(222, 28, 43, 65), Color.argb(218, 12, 20, 35),
                Color.argb(100, 174, 218, 255), 17));
        miniPlayer.setOnClickListener(v -> showPage("now"));
        miniArtView = coverView(48);
        miniPlayer.addView(miniArtView);
        LinearLayout miniMeta = column();
        miniTitle = text("Belum ada lagu diputar", 13, TEXT, true);
        miniArtist = text("Ketuk untuk membuka pemutar", 10, MUTED, false);
        miniMeta.addView(miniTitle);
        miniMeta.addView(miniArtist);
        miniPlayer.addView(miniMeta, new LinearLayout.LayoutParams(0, -2, 1));
        miniPlay = text("▶", 21, ACCENT, true);
        miniPlay.setGravity(Gravity.CENTER);
        miniPlay.setOnClickListener(v -> togglePlayback());
        miniPlayer.addView(miniPlay, new LinearLayout.LayoutParams(dp(42), dp(42)));
        LinearLayout.LayoutParams miniParams = new LinearLayout.LayoutParams(-1, -2);
        miniParams.setMargins(dp(12), dp(4), dp(12), dp(6));
        root.addView(miniPlayer, miniParams);
        miniPlayer.setVisibility(LinearLayout.GONE);

        bottomNav = row();
        bottomNav.setGravity(Gravity.CENTER);
        bottomNav.setPadding(dp(8), dp(7), dp(8), dp(8));
        bottomNav.setBackground(glassCard(
                Color.argb(238, 20, 31, 50), Color.argb(232, 12, 21, 38),
                Color.argb(90, 173, 204, 240), 19));
        String[][] nav = {
                {"⌂", "Beranda", "home"},
                {"⌕", "Cari", "search"},
                {"▤", "Pustaka", "library"}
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
            cell.setPadding(dp(3), dp(5), dp(3), dp(4));
            cell.setContentDescription(item[1]);
            cell.setFocusable(true);
            cell.setOnClickListener(v -> showPage(item[2]));
            bottomNav.addView(cell, new LinearLayout.LayoutParams(0, -2, 1));
        }
        root.addView(bottomNav);
    }

    private void connectPlaybackService() {
        SessionToken token = new SessionToken(this, new ComponentName(this, MusicPlaybackService.class));
        controllerFuture = new MediaController.Builder(this, token).buildAsync();
        controllerFuture.addListener(() -> {
            if (activityDestroyed || isFinishing() || isDestroyed()) return;
            try {
                controller = controllerFuture.get();
                controller.addListener(playerListener);
                updateMiniPlayer();
                if (pendingTrack != null) {
                    MusicTrack track = pendingTrack;
                    List<MusicTrack> queue = pendingQueue;
                    pendingTrack = null;
                    pendingQueue = null;
                    playTrack(track, queue);
                }
            } catch (Exception e) {
                if (!activityDestroyed && !isFinishing() && !isDestroyed()) {
                    toast("Pemutar belum dapat disiapkan. Coba buka ulang aplikasi.");
                }
            }
        }, ContextCompat.getMainExecutor(this));
    }

    private void showPage(String target) {
        if (activityDestroyed || isFinishing() || isDestroyed() || pageHost == null) return;
        page = target;
        if (bottomNav != null) {
            bottomNav.setVisibility("now".equals(target) ? View.GONE : View.VISIBLE);
        }
        stopPlaybackAnimations();
        nowPlayingArtwork = null;
        visualizerAnimations.clear();
        pageHost.removeAllViews();
        main.removeCallbacks(progressTick);
        nowSeek = null;
        nowTime = null;
        nowDuration = null;
        nowPlayButton = null;
        nowSpeedButton = null;
        switch (target) {
            case "search": pageHost.addView(buildSearchPage()); break;
            case "library": pageHost.addView(buildLibraryPage()); break;
            case "playlists": pageHost.addView(buildPlaylistsPage()); break;
            case "settings": pageHost.addView(buildSettingsPage()); break;
            case "now": pageHost.addView(buildNowPlayingPage()); main.post(progressTick); break;
            default: page = "home"; pageHost.addView(buildHomePage()); break;
        }
        updateNavigation();
        updateMiniPlayer();
        scroll.scrollTo(0, 0);
    }

    private void refreshCurrentPagePreservingScroll() {
        if (activityDestroyed || scroll == null || pageHost == null) return;
        final String target = page;
        final int previousY = scroll.getScrollY();
        showPage(target);
        scroll.post(() -> {
            if (!activityDestroyed && target.equals(page) && scroll != null) {
                scroll.scrollTo(0, previousY);
            }
        });
    }

    private void cancelSearchTasks() {
        for (Future<?> task : searchTasks) {
            if (task != null) task.cancel(true);
        }
        searchTasks.clear();
    }

    private LinearLayout buildHomePage() {
        LinearLayout pageView = column();
        TextView headline = text("Musik untuk harimu", 25, TEXT, true);
        headline.setPadding(0, dp(8), 0, dp(3));
        pageView.addView(headline);
        pageView.addView(text("Temukan lagu, putar, dan simpan favoritmu.", 12, MUTED, false));

        LinearLayout hero = column();
        hero.setPadding(dp(18), dp(18), dp(18), dp(18));
        hero.setBackground(glassCard(Color.argb(238, 27, 54, 79),
                Color.argb(226, 12, 21, 38), Color.argb(115, 96, 222, 216), 22));
        hero.addView(text("Semua musikmu, satu tempat.", 19, TEXT, true));
        TextView heroSubtitle = text("Cari lagu atau lanjutkan mendengarkan.", 12, MUTED, false);
        LinearLayout.LayoutParams heroSubtitleParams = new LinearLayout.LayoutParams(-1, -2);
        heroSubtitleParams.setMargins(0, dp(5), 0, dp(13));
        hero.addView(heroSubtitle, heroSubtitleParams);
        TextView findMusic = pill("⌕   Cari musik", ACCENT, Color.rgb(7, 10, 18));
        hero.addView(findMusic, new LinearLayout.LayoutParams(-1, dp(46)));
        findMusic.setOnClickListener(v -> showPage("search"));
        LinearLayout.LayoutParams heroParams = new LinearLayout.LayoutParams(-1, -2);
        heroParams.setMargins(0, dp(17), 0, dp(4));
        pageView.addView(hero, heroParams);

        if (!history.isEmpty()) {
            addSection(pageView, "Baru diputar", "Lihat semua", () -> {
                libraryFilter = "recent";
                showPage("library");
            });
            HorizontalScrollView recentScroll = new HorizontalScrollView(this);
            recentScroll.setHorizontalScrollBarEnabled(false);
            LinearLayout recentCards = row();
            List<MusicTrack> recentQueue = new ArrayList<>(history);
            for (MusicTrack track : recentQueue.subList(0, Math.min(10, recentQueue.size()))) {
                recentCards.addView(horizontalTrackCard(track, recentQueue));
            }
            recentScroll.addView(recentCards);
            pageView.addView(recentScroll);
        }

        addPersonalRecommendations(pageView);
        addSection(pageView, "Sedang populer", "Muat ulang", () -> {
            loadTrending();
            showPage("home");
        });
        if (trending.isEmpty()) {
            pageView.addView(emptyCard(trendingLoadComplete
                    ? "Musik populer belum tersedia. Coba lagi nanti."
                    : "Memuat rekomendasi musik…"));
        } else {
            HorizontalScrollView trendingScroll = new HorizontalScrollView(this);
            trendingScroll.setHorizontalScrollBarEnabled(false);
            LinearLayout trendingCards = row();
            List<MusicTrack> queue = new ArrayList<>(trending);
            for (MusicTrack track : queue) trendingCards.addView(horizontalTrackCard(track, queue));
            trendingScroll.addView(trendingCards);
            pageView.addView(trendingScroll);
        }

        addSection(pageView, "Koleksi kamu", "Buka pustaka", () -> showPage("library"));
        LinearLayout shortcuts = row();
        LinearLayout favoritesTile = discoveryTile("♡", "Favorit", favorites.size() + " lagu", () -> {
            libraryFilter = "favorites";
            showPage("library");
        });
        LinearLayout playlistsTile = discoveryTile("♫", "Playlist", playlists.size() + " playlist",
                () -> showPage("playlists"));
        shortcuts.addView(favoritesTile, new LinearLayout.LayoutParams(0, dp(112), 1));
        LinearLayout.LayoutParams playlistTileParams = new LinearLayout.LayoutParams(0, dp(112), 1);
        playlistTileParams.setMargins(dp(10), 0, 0, 0);
        shortcuts.addView(playlistsTile, playlistTileParams);
        pageView.addView(shortcuts);
        return pageView;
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

    private void loadRecommendations() {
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
                    if (track == null || track.playableUrl().isEmpty()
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
                    if ("home".equals(page)) refreshCurrentPagePreservingScroll();
                });
            });
        } catch (java.util.concurrent.RejectedExecutionException rejected) {
            recommendationsLoading = false;
            Log.w(TAG, "Recommendation request skipped because the activity is shutting down.", rejected);
        }
    }

    private LinearLayout buildSearchPage() {
        LinearLayout view = column();
        TextView heading = text("Cari musik", 25, TEXT, true);
        heading.setPadding(0, dp(7), 0, dp(2));
        view.addView(heading);
        view.addView(text("Lagu, artis, album, dan playlist.", 12, MUTED, false));

        LinearLayout searchRow = row();
        EditText query = field("Cari judul lagu atau nama artis");
        query.setSingleLine(true);
        query.setText(searchQuery);
        query.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        query.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        searchRow.addView(query, new LinearLayout.LayoutParams(0, dp(54), 1));
        TextView search = pill("⌕", ACCENT, Color.rgb(7, 10, 18));
        search.setTextSize(22);
        search.setContentDescription("Jalankan pencarian musik");
        LinearLayout.LayoutParams searchButtonParams = new LinearLayout.LayoutParams(dp(54), dp(54));
        searchButtonParams.setMargins(dp(9), 0, 0, 0);
        searchRow.addView(search, searchButtonParams);
        LinearLayout.LayoutParams searchRowParams = new LinearLayout.LayoutParams(-1, -2);
        searchRowParams.setMargins(0, dp(15), 0, dp(16));
        view.addView(searchRow, searchRowParams);

        Runnable runSearch = () -> {
            searchQuery = query.getText().toString().trim();
            if (!searchQuery.isEmpty()) searchAllSources(searchQuery);
            else {
                cancelSearchTasks();
                searchResults.clear();
                collectionResults.clear();
                searchInitialLoading = false;
                searchMoreLoading = false;
                searchMoreExhausted = false;
                searchPage = 0;
                searchGeneration++;
                showPage("search");
            }
        };
        search.setOnClickListener(v -> runSearch.run());
        query.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_SEARCH) { runSearch.run(); return true; }
            return false;
        });

        if (!selectedCollectionTitle.isEmpty()) {
            TextView back = pill("‹   Kembali ke hasil", PANEL, TEXT);
            back.setBackground(outlined(PANEL, LINE, 15));
            LinearLayout.LayoutParams backParams = new LinearLayout.LayoutParams(-1, dp(44));
            backParams.setMargins(0, 0, 0, dp(12));
            view.addView(back, backParams);
            back.setOnClickListener(v -> {
                selectedCollectionTitle = "";
                collectionTracks.clear();
                showPage("search");
            });
            view.addView(text(selectedCollectionTitle, 19, TEXT, true));
            if (collectionTracks.isEmpty()) view.addView(emptyCard("Belum ada lagu dalam koleksi ini."));
            else addTrackRows(view, collectionTracks, collectionTracks.size());
            return view;
        }

        if (searchQuery.isEmpty()) {
            view.addView(emptyCard("Mulai dengan mengetik judul lagu atau nama artis."));
            if (!trending.isEmpty()) {
                addSection(view, "Lagu populer", "", null);
                HorizontalScrollView popularScroll = new HorizontalScrollView(this);
                popularScroll.setHorizontalScrollBarEnabled(false);
                LinearLayout popularCards = row();
                List<MusicTrack> queue = new ArrayList<>(trending);
                for (MusicTrack track : queue) popularCards.addView(horizontalTrackCard(track, queue));
                popularScroll.addView(popularCards);
                view.addView(popularScroll);
            }
            return view;
        }

        List<MusicTrack> merged = new ArrayList<>();
        for (MusicTrack track : filterLocal(searchQuery)) addOrMergeCatalogTrack(merged, track);
        for (MusicTrack track : searchResults) addOrMergeCatalogTrack(merged, track);

        TextView resultsHeading = text("Hasil pencarian", 17, TEXT, true);
        searchResultsAnchor = resultsHeading;
        resultsHeading.setPadding(0, dp(4), 0, dp(8));
        view.addView(resultsHeading);
        if (merged.isEmpty()) {
            view.addView(emptyCard(searchInitialLoading
                    ? "Sedang mencari lagu dari beberapa katalog musik…"
                    : "Belum ada hasil yang cocok. Coba judul atau nama artis lain."));
        } else {
            addTrackRows(view, merged, merged.size());
        }
        if (!collectionResults.isEmpty()) {
            addSection(view, "Album & playlist", "", null);
            addCollectionRows(view, collectionResults, collectionResults.size());
        }
        if (searchInitialLoading) {
            view.addView(text("Memeriksa katalog musik…", 10, MUTED, false));
        } else if (searchMoreLoading) {
            view.addView(text("Memuat halaman katalog berikutnya…", 10, MUTED, false));
        } else if (!merged.isEmpty() && !searchMoreExhausted) {
            TextView loadMore = pill("Muat lebih banyak lagu", PANEL, ACCENT);
            loadMore.setBackground(outlined(PANEL, LINE, 15));
            LinearLayout.LayoutParams moreParams = new LinearLayout.LayoutParams(-1, dp(46));
            moreParams.setMargins(0, dp(13), 0, dp(5));
            view.addView(loadMore, moreParams);
            loadMore.setOnClickListener(v -> loadMoreSearchResults());
            view.addView(text("Halaman " + (searchPage + 1)
                    + " · katalog digabung tanpa mengulang lagu yang sama", 10, MUTED, false));
        } else if (searchMoreExhausted) {
            view.addView(text("Batas halaman pencarian tercapai.", 10, MUTED, false));
        }
        return view;
    }

            private LinearLayout buildLibraryPage() {
        LinearLayout view = column();
        TextView heading = text("Pustaka", 25, TEXT, true);
        heading.setPadding(0, dp(7), 0, dp(2));
        view.addView(heading);
        view.addView(text("Musik yang kamu simpan dan putar.", 12, MUTED, false));

        LinearLayout actions = row();
        TextView addMp3 = pill("＋  Import", ACCENT, Color.rgb(7, 10, 18));
        TextView addUrl = pill("↗  URL audio", PANEL, TEXT);
        TextView playlistButton = pill("♫  Playlist", PANEL, TEXT);
        addUrl.setContentDescription("Tambah streaming URL");
        addUrl.setBackground(outlined(PANEL, LINE, 16));
        playlistButton.setBackground(outlined(PANEL, LINE, 16));
        TextView[] actionButtons = {addMp3, addUrl, playlistButton};
        for (int i = 0; i < actionButtons.length; i++) {
            LinearLayout.LayoutParams buttonParams = new LinearLayout.LayoutParams(0, dp(47), 1);
            if (i > 0) buttonParams.setMargins(dp(6), 0, 0, 0);
            actions.addView(actionButtons[i], buttonParams);
        }
        LinearLayout.LayoutParams actionParams = new LinearLayout.LayoutParams(-1, -2);
        actionParams.setMargins(0, dp(17), 0, dp(16));
        view.addView(actions, actionParams);
        addMp3.setOnClickListener(v -> openAudioPicker());
        addUrl.setOnClickListener(v -> showAddStreamDialog());
        playlistButton.setOnClickListener(v -> showPage("playlists"));

        LinearLayout filters = row();
        String[][] tabs = {{"Semua", "all"}, {"Favorit", "favorites"}, {"Baru diputar", "recent"}};
        for (int i = 0; i < tabs.length; i++) {
            String filter = tabs[i][1];
            boolean selected = filter.equals(libraryFilter);
            TextView chip = pill(tabs[i][0], selected ? ACCENT : PANEL,
                    selected ? Color.rgb(7, 10, 18) : TEXT);
            chip.setBackground(rounded(selected ? ACCENT : PANEL, 15));
            LinearLayout.LayoutParams tabParams = new LinearLayout.LayoutParams(0, dp(42), 1);
            if (i > 0) tabParams.setMargins(dp(6), 0, 0, 0);
            filters.addView(chip, tabParams);
            chip.setOnClickListener(v -> { libraryFilter = filter; showPage("library"); });
        }
        LinearLayout.LayoutParams filterParams = new LinearLayout.LayoutParams(-1, -2);
        filterParams.setMargins(0, 0, 0, dp(13));
        view.addView(filters, filterParams);

        List<MusicTrack> list = new ArrayList<>();
        if ("recent".equals(libraryFilter)) list.addAll(history);
        else if ("favorites".equals(libraryFilter)) {
            for (String key : favorites) {
                MusicTrack track = trackIndex.get(key);
                if (track != null) list.add(track);
            }
        } else list.addAll(library);

        if (list.isEmpty()) {
            String message = "favorites".equals(libraryFilter)
                    ? "Belum ada lagu favorit. Ketuk ikon hati pada lagu."
                    : "Pustaka masih kosong. Import musik atau simpan lagu dari hasil pencarian.";
            view.addView(emptyCard(message));
        } else addTrackRows(view, list, list.size());
        return view;
    }

    private LinearLayout buildPlaylistsPage() {
        LinearLayout view = column();
        TextView back = text("‹  Kembali ke pustaka", 12, ACCENT, true);
        view.addView(back);
        back.setOnClickListener(v -> showPage("library"));
        TextView eyebrow = text("YOUR PLAYLISTS", 10, MUTED, true);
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
            ArrayList<String> ids = playlists.get(selectedPlaylist);
            List<MusicTrack> tracks = new ArrayList<>();
            if (ids != null) for (String id : ids) {
                MusicTrack t = trackIndex.get(id);
                if (t != null) tracks.add(t);
            }
            if (tracks.isEmpty()) view.addView(emptyCard("Playlist ini belum memiliki lagu."));
            else addTrackRows(view, tracks, tracks.size());
            return view;
        }

        TextView create = pill("＋ Buat playlist", ACCENT, Color.rgb(7, 10, 18));
        LinearLayout.LayoutParams createParams = new LinearLayout.LayoutParams(-1, dp(47));
        createParams.setMargins(0, dp(14), 0, dp(12));
        view.addView(create, createParams);
        create.setOnClickListener(v -> createPlaylist());
        if (playlists.isEmpty()) view.addView(emptyCard("Buat playlist pribadi untuk mengelompokkan lagu favoritmu."));
        for (Map.Entry<String, ArrayList<String>> entry : playlists.entrySet()) {
            LinearLayout card = row();
            card.setGravity(Gravity.CENTER_VERTICAL);
            card.setPadding(dp(14), dp(14), dp(12), dp(14));
            card.setBackground(outlined(PANEL, LINE, 16));
            LinearLayout meta = column();
            meta.addView(text("♫  " + entry.getKey(), 15, TEXT, true));
            meta.addView(text(entry.getValue().size() + " lagu", 11, MUTED, false));
            card.addView(meta, new LinearLayout.LayoutParams(0, -2, 1));
            card.addView(text("›", 25, ACCENT, true));
            LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(-1, -2);
            cp.setMargins(0, dp(8), 0, 0);
            view.addView(card, cp);
            card.setOnClickListener(v -> { selectedPlaylist = entry.getKey(); showPage("playlists"); });
        }
        return view;
    }

    private LinearLayout buildSettingsPage() {
        LinearLayout view = column();
        TextView heading = text("Pengaturan", 25, TEXT, true);
        heading.setPadding(0, dp(7), 0, dp(3));
        view.addView(heading);
        view.addView(text("Atur pengalaman mendengarkanmu.", 12, MUTED, false));

        addSection(view, "Tampilan", "", null);
        addProfileAction(view, "◐", "Tema & animasi",
                amoledTheme ? "AMOLED Black" : "Midnight Glass", this::showAppearanceSettings);

        addSection(view, "Pemutaran", "", null);
        addProfileAction(view, "♫", "Audio", "Equalizer dan kontrol suara", this::showEqualizer);
        addProfileAction(view, "♪", "Lirik", currentTrack == null
                ? "Lirik tersinkron saat lagu diputar" : "Lirik: " + currentTrack.title, this::showLyrics);

        addSection(view, "Pustaka & data", "", null);
        addProfileAction(view, "▣", "Penyimpanan",
                library.size() + " lagu · " + playlists.size() + " playlist", this::showStorageSettings);
        addProfileAction(view, "♧", "Privasi", "Riwayat dan data lokal", this::showPrivacySettings);

        addSection(view, "Tentang", "", null);
        addProfileAction(view, "◈", "Tentang ARYANZZ Music", "Versi aplikasi dan informasi", this::showAbout);
        return view;
    }


    private void showAppearanceSettings() {
        String[] choices = {
                amoledTheme ? "Midnight Glass" : "Midnight Glass ✓",
                amoledTheme ? "AMOLED Black ✓" : "AMOLED Black",
                animationsEnabled ? "Matikan animasi antarmuka" : "Aktifkan animasi antarmuka"
        };
        new AlertDialog.Builder(this).setTitle("Tampilan")
                .setItems(choices, (dialog, which) -> {
                    if (which == 0 || which == 1) {
                        amoledTheme = which == 1;
                        getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                                .putBoolean("amoled_theme", amoledTheme).apply();
                        if (root != null) {
                            if (amoledTheme) root.setBackgroundColor(Color.BLACK);
                            else root.setBackground(gradient(BG, Color.rgb(11, 18, 32), 0));
                        }
                    } else {
                        animationsEnabled = !animationsEnabled;
                        getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                                .putBoolean("animations_enabled", animationsEnabled).apply();
                    }
                    showPage("settings");
                }).show();
    }

    private void showStorageSettings() {
        String message = "Lagu tersimpan: " + library.size()
                + "\nFavorit: " + favorites.size()
                + "\nRiwayat pemutaran: " + history.size()
                + "\nPlaylist: " + playlists.size();
        String[] actions = {"Hapus riwayat pemutaran", "Bersihkan cache sampul"};
        new AlertDialog.Builder(this).setTitle("Penyimpanan").setMessage(message)
                .setItems(actions, (dialog, which) -> {
                    if (which == 0) {
                        new AlertDialog.Builder(this).setTitle("Hapus riwayat?")
                                .setMessage("Riwayat pemutaran akan dihapus. Lagu tersimpan dan playlist tidak berubah.")
                                .setNegativeButton("Batal", null)
                                .setPositiveButton("Hapus", (confirm, selected) -> {
                                    history.clear();
                                    persistStore();
                                    loadRecommendations();
                                    showPage("settings");
                                }).show();
                    } else {
                        artworkCache.evictAll();
                        toast("Cache sampul dibersihkan.");
                    }
                }).setPositiveButton("Tutup", null).show();
    }

    private void showPrivacySettings() {
        new AlertDialog.Builder(this).setTitle("Privasi")
                .setMessage("Riwayat, favorit, playlist, dan daftar lagu tersimpan disimpan secara lokal di perangkat. Audio yang kamu import tidak diunggah ke ARYANZZ.")
                .setNegativeButton("Tutup", null)
                .setPositiveButton("Hapus riwayat", (dialog, which) -> {
                    new AlertDialog.Builder(this).setTitle("Konfirmasi")
                            .setMessage("Hapus seluruh riwayat pemutaran?")
                            .setNegativeButton("Batal", null)
                            .setPositiveButton("Hapus", (confirm, selected) -> {
                                history.clear();
                                persistStore();
                                loadRecommendations();
                                showPage("settings");
                            }).show();
                }).show();
    }

    private void showAbout() {
        String version = "Tidak diketahui";
        try {
            android.content.pm.PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (info.versionName != null) version = info.versionName;
        } catch (Exception ignored) {}
        new AlertDialog.Builder(this).setTitle("ARYANZZ Music")
                .setMessage("Versi " + version
                        + "\n\nPemutar musik dengan pustaka lokal, playlist, favorit, lirik, dan audio yang tersedia secara resmi.")
                .setPositiveButton("Tutup", null).show();
    }

    private boolean isDeclaredPreviewLength(MusicTrack track) {
        // Short user-imported audio is valid local content, not a provider preview.
        return track != null && !"local".equals(track.source)
                && track.durationMs > 0L && track.durationMs <= 30000L;
    }

    private void rejectPreviewLengthTrack() {
        if (controller == null || controller.getCurrentMediaItem() == null) return;
        long duration = controller.getDuration();
        if (duration <= 0L || duration == C.TIME_UNSET || duration > 30000L) return;
        String mediaId = controller.getCurrentMediaItem().mediaId;
        if (mediaId == null) return;
        MusicTrack track = trackIndex.get(mediaId);
        if (track != null && "local".equals(track.source)) return;
        boolean firstRejection = shortPreviewRejected.add(mediaId);
        if (firstRejection) {
            Log.w(TAG, "Rejected preview-length audio instead of presenting it as a full track: "
                    + (track == null ? mediaId : track.title) + " (" + duration + " ms)");
            toast("Audio ini hanya preview 30 detik. Mencari versi penuh yang cocok…");
        }
        // A provider can misreport duration in its catalogue. Check the decoded
        // stream too, then resolve the same title/artist through other native sources.
        controller.pause();
        if (track != null) {
            resolveOnlinePlaybackFallback("preview-length", null);
        } else if (controller.hasNextMediaItem()) {
            controller.seekToNextMediaItem();
        }
    }

    private MusicTrack findPlayableMatch(MusicTrack requested, List<MusicTrack> queue) {
        if (requested == null || isDeclaredPreviewLength(requested)) return null;
        if (!requested.playableUrl().isEmpty() && !shortPreviewRejected.contains(requested.key())) return requested;
        String wantedTitle = normalizeTrackTitle(requested.title);
        String wantedArtist = normalizeTrackTitle(requested.artist);
        if (wantedTitle.isEmpty() || wantedArtist.isEmpty()
                || "unknown artist".equals(wantedArtist)) return null;
        List<MusicTrack> candidates = new ArrayList<>();
        if (queue != null) candidates.addAll(queue);
        candidates.addAll(searchResults);
        candidates.addAll(trending);
        candidates.addAll(recommendations);
        candidates.addAll(library);
        for (MusicTrack candidate : candidates) {
            if (candidate == null || isDeclaredPreviewLength(candidate)
                    || shortPreviewRejected.contains(candidate.key()) || candidate.playableUrl().isEmpty()) continue;
            if (!wantedTitle.equals(normalizeTrackTitle(candidate.title))) continue;
            String candidateArtist = normalizeTrackTitle(candidate.artist);
            if (!candidateArtist.isEmpty()
                    && (candidateArtist.equals(wantedArtist)
                    || candidateArtist.contains(wantedArtist)
                    || wantedArtist.contains(candidateArtist))) return candidate;
        }
        return null;
    }

    private MusicTrack findPlayableAlternativeInCatalogues(MusicTrack requested) {
        if (requested == null) return null;
        String query = requested.title + " " + requested.artist;
        // Audius exposes the same track through more than one discovery host.
        // Try the other native stream endpoint before searching a different recording.
        MusicTrack alternateAudiusHost = (isDeclaredPreviewLength(requested)
                || shortPreviewRejected.contains(requested.key()))
                ? null : findAudiusHostAlternative(requested);
        if (alternateAudiusHost != null) return alternateAudiusHost;

        MusicTrack match = findPlayableAlternativeForQuery(requested, query);
        if (match != null) return match;

        // Some catalogues index a recording by title but omit the artist from
        // their search index. Search title-only as a second pass, while still
        // requiring the returned track's actual artist credit to match exactly.
        String titleOnly = requested.title == null ? "" : requested.title.trim();
        if (!titleOnly.isEmpty() && !titleOnly.equalsIgnoreCase(query.trim())) {
            return findPlayableAlternativeForQuery(requested, titleOnly);
        }
        return null;
    }

    private MusicTrack findPlayableAlternativeForQuery(MusicTrack requested, String query) {
        if (requested == null || query == null || query.trim().isEmpty()) return null;
        try {
            String encoded = URLEncoder.encode(query.trim(), StandardCharsets.UTF_8.name());
            MusicTrack match = findSameTitleAudiusTrack(requested,
                    fetchAudius("/tracks/search?query=" + encoded + "&limit=50&sort_method=relevant"));
            if (match != null && !match.playableUrl().isEmpty()) return match;
        } catch (Exception error) {
            Log.w(TAG, "Audius exact-match lookup failed.", error);
        }
        try {
            MusicTrack match = findSameTitleOpenverseTrack(requested, OpenverseSource.search(query, 20));
            if (match != null && !match.playableUrl().isEmpty()) return match;
        } catch (Exception error) {
            Log.w(TAG, "Openverse exact-match lookup failed.", error);
        }
        // Openverse federates Jamendo and Freesound. Search them explicitly after
        // the combined catalogue query to improve coverage of independent releases.
        for (String openSource : new String[]{"jamendo", "freesound"}) {
            try {
                MusicTrack match = findSameTitleOpenverseTrack(
                        requested, OpenverseSource.search(query, 10, openSource));
                if (match != null && !match.playableUrl().isEmpty()) return match;
            } catch (Exception error) {
                Log.w(TAG, "Openverse " + openSource + " exact-match lookup failed.", error);
            }
        }
        try {
            MusicTrack match = findSameTitleArchiveTrack(requested, ArchiveSource.search(query, 10));
            if (match != null && !match.playableUrl().isEmpty()) return match;
        } catch (Exception error) {
            Log.w(TAG, "Internet Archive exact-match lookup failed.", error);
        }
        try {
            MusicTrack match = findSameTitleCommonsTrack(requested, WikimediaSource.search(query, 10));
            if (match != null && !match.playableUrl().isEmpty()) return match;
        } catch (Exception error) {
            Log.w(TAG, "Wikimedia Commons exact-match lookup failed.", error);
        }
        return null;
    }

    private void resolvePlayableAlternative(MusicTrack requested) {
        if (requested == null) return;
        final int requestGeneration = ++playbackGeneration;
        MusicTrack cached = findPlayableMatch(requested, null);
        if (cached != null) {
            playTrack(cached, Collections.singletonList(cached));
            return;
        }
        toast("Mencari versi audio yang bisa diputar…");
        try {
            searchIo.execute(() -> {
                MusicTrack resolved = findPlayableAlternativeInCatalogues(requested);
                main.post(() -> {
                    if (activityDestroyed || isFinishing() || isDestroyed()
                            || requestGeneration != playbackGeneration) return;
                    if (resolved == null) {
                        showUnavailablePlaybackDialog(requested);
                    } else {
                        trackIndex.put(resolved.key(), resolved);
                        playTrack(resolved, Collections.singletonList(resolved));
                    }
                });
            });
        } catch (java.util.concurrent.RejectedExecutionException rejected) {
            Log.w(TAG, "Playable catalogue lookup skipped because the app is closing.", rejected);
            if (requestGeneration == playbackGeneration) showUnavailablePlaybackDialog(requested);
        }
    }

    private void showUnavailablePlaybackDialog(MusicTrack track) {
        if (track == null) return;
        String title = track.title == null || track.title.isEmpty() ? "Lagu ini" : track.title;
        String artist = track.artist == null ? "" : track.artist;
        String message = "\"" + title + "\""
                + (artist.isEmpty() ? "" : " — " + artist)
                + " ditemukan, tetapi belum tersedia audio yang dapat diputar langsung di ARYANZZ. "
                + "Lagu berhak cipta memerlukan akses pemutaran resmi dari pemilik atau layanan musik. "
                + "ARYANZZ tidak akan membuka situs lain atau mengambil audio secara tidak resmi.";
        new AlertDialog.Builder(this).setTitle("Audio belum tersedia")
                .setMessage(message)
                .setPositiveButton("Cari lagi", (dialog, which) -> {
                    searchQuery = title + " " + artist;
                    showPage("search");
                    searchAllSources(searchQuery);
                })
                .setNegativeButton("Tutup", null)
                .show();
    }

    private LinearLayout buildNowPlayingPage() {
        LinearLayout view = column();
        TextView back = text("‹", 24, ACCENT, true);
        back.setContentDescription("Kembali ke beranda");
        back.setFocusable(true);
        view.addView(back);
        back.setOnClickListener(v -> showPage("home"));
        if (currentTrack == null) {
            view.addView(emptyCard("Pilih lagu dari Beranda, Cari, atau Pustaka."));
            return view;
        }

        float screenHeightDp = getResources().getDisplayMetrics().heightPixels
                / getResources().getDisplayMetrics().density;
        int artworkSize = screenHeightDp < 720f ? 190 : 250;
        FrameLayout artFrame = new FrameLayout(this);
        GradientDrawable artBackground = glassCard(
                Color.argb(225, 53, 83, 117), Color.argb(224, 12, 21, 38),
                Color.argb(130, 120, 178, 255), 28);
        artFrame.setBackground(artBackground);
        ImageView art = new ImageView(this);
        art.setScaleType(ImageView.ScaleType.CENTER_CROP);
        art.setBackground(rounded(PANEL, 22));
        art.setClipToOutline(true);
        nowPlayingArtwork = art;
        FrameLayout.LayoutParams artParams = new FrameLayout.LayoutParams(
                dp(artworkSize), dp(artworkSize), Gravity.CENTER);
        artFrame.addView(art, artParams);
        LinearLayout.LayoutParams afp = new LinearLayout.LayoutParams(-1, dp(artworkSize + 28));
        afp.setMargins(0, dp(12), 0, dp(15));
        view.addView(artFrame, afp);
        loadArtwork(art, currentTrack.artworkUrl);

        TextView title = serifText(currentTrack.title, 24, TEXT, false);
        title.setGravity(Gravity.CENTER);
        view.addView(title);
        TextView artist = text(currentTrack.artist, 13, MUTED, false);
        artist.setGravity(Gravity.CENTER);
        view.addView(artist);

        LinearLayout visualizer = row();
        visualizer.setGravity(Gravity.CENTER);
        visualizer.setPadding(0, dp(9), 0, dp(7));
        for (int i = 0; i < 7; i++) {
            View bar = new View(this);
            bar.setBackground(rounded(ACCENT, 3));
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
        // Source and license details remain available from the Info action, not in the player chrome.

        nowSeek = new SeekBar(this);
        nowSeek.setMax(1000);
        nowSeek.setProgressTintList(android.content.res.ColorStateList.valueOf(ACCENT));
        nowSeek.setThumbTintList(android.content.res.ColorStateList.valueOf(ACCENT));
        LinearLayout.LayoutParams seekParams = new LinearLayout.LayoutParams(-1, dp(38));
        seekParams.setMargins(0, dp(13), 0, 0);
        view.addView(nowSeek, seekParams);
        LinearLayout timeRow = row();
        nowTime = text("0:00", 10, MUTED, false);
        nowDuration = text("--:--", 10, MUTED, false);
        timeRow.addView(nowTime, new LinearLayout.LayoutParams(0, -2, 1));
        nowDuration.setGravity(Gravity.RIGHT);
        timeRow.addView(nowDuration);
        view.addView(timeRow);
        nowSeek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                if (fromUser && controller != null) {
                    long duration = controller.getDuration();
                    if (duration > 0 && duration != C.TIME_UNSET) controller.seekTo(duration * progress / 1000L);
                }
            }
            @Override public void onStartTrackingTouch(SeekBar seekBar) {}
            @Override public void onStopTrackingTouch(SeekBar seekBar) {}
        });

        LinearLayout controls = row();
        controls.setGravity(Gravity.CENTER);
        TextView shuffle = text("⤨", 22, MUTED, true);
        TextView previous = text("⏮", 24, TEXT, true);
        nowPlayButton = text("▶", 27, Color.rgb(7, 10, 18), true);
        nowPlayButton.setGravity(Gravity.CENTER);
        nowPlayButton.setBackground(rounded(ACCENT, 40));
        TextView next = text("⏭", 24, TEXT, true);
        TextView repeat = text("↻", 22, MUTED, true);
        for (TextView control : new TextView[]{shuffle, previous, nowPlayButton, next, repeat}) {
            LinearLayout.LayoutParams c = new LinearLayout.LayoutParams(0, dp(58), 1);
            controls.addView(control, c);
            control.setGravity(Gravity.CENTER);
        }
        previous.setOnClickListener(v -> { if (controller != null) controller.seekToPreviousMediaItem(); });
        next.setOnClickListener(v -> { if (controller != null) controller.seekToNextMediaItem(); });
        nowPlayButton.setOnClickListener(v -> togglePlayback());
        shuffle.setTextColor(controller != null && controller.getShuffleModeEnabled() ? ACCENT : MUTED);
        shuffle.setContentDescription(controller != null && controller.getShuffleModeEnabled()
                ? "Acak aktif" : "Acak nonaktif");
        shuffle.setOnClickListener(v -> {
            if (controller != null) {
                controller.setShuffleModeEnabled(!controller.getShuffleModeEnabled());
                shuffle.setTextColor(controller.getShuffleModeEnabled() ? ACCENT : MUTED);
                shuffle.setContentDescription(controller.getShuffleModeEnabled() ? "Acak aktif" : "Acak nonaktif");
            }
        });
        if (controller != null) {
            int activeRepeat = controller.getRepeatMode();
            repeat.setText(activeRepeat == Player.REPEAT_MODE_ONE ? "↻1" : "↻");
            repeat.setTextColor(activeRepeat == Player.REPEAT_MODE_OFF ? MUTED : ACCENT);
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
                repeat.setTextColor(mode == Player.REPEAT_MODE_OFF ? MUTED : ACCENT);
                repeat.setContentDescription(mode == Player.REPEAT_MODE_ONE
                        ? "Ulangi satu lagu" : mode == Player.REPEAT_MODE_ALL
                        ? "Ulangi antrean" : "Ulangi nonaktif");
            }
        });
        LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(-1, dp(62));
        cp.setMargins(0, dp(8), 0, dp(7));
        view.addView(controls, cp);

        LinearLayout more = row();
        more.setGravity(Gravity.CENTER);
        TextView lyrics = pill("♫", PANEL, TEXT);
        TextView favorite = pill(favorites.contains(currentTrack.key()) ? "♥" : "♡", PANEL, TEXT);
        TextView add = pill("+", PANEL, TEXT);
        TextView moreOptions = pill("⋯", PANEL, TEXT);
        for (TextView action : new TextView[]{lyrics, favorite, add, moreOptions}) {
            action.setTextSize(17);
            action.setBackground(outlined(PANEL, LINE, 15));
            action.setContentDescription(action == lyrics ? "Lirik"
                    : action == favorite ? "Favorit"
                    : action == add ? "Tambah ke playlist" : "Kontrol lainnya");
            LinearLayout.LayoutParams actionParams = new LinearLayout.LayoutParams(0, dp(46), 1);
            actionParams.setMargins(dp(4), 0, dp(4), 0);
            more.addView(action, actionParams);
        }
        LinearLayout.LayoutParams moreParams = new LinearLayout.LayoutParams(-1, -2);
        moreParams.setMargins(0, dp(10), 0, 0);
        view.addView(more, moreParams);
        lyrics.setOnClickListener(v -> showLyrics());
        favorite.setOnClickListener(v -> { toggleFavorite(currentTrack); showPage("now"); });
        add.setOnClickListener(v -> showAddToPlaylistDialog(currentTrack));
        moreOptions.setOnClickListener(v -> showPlayerMoreDialog());
        updateNowPlayButton();
        updateNowPlayingProgress();
        updatePlaybackAnimations();
        return view;
    }

    private void showPlayerMoreDialog() {
        String[] actions = {"Antrean", "Kecepatan", "Timer tidur", "Volume", "Equalizer"};
        new AlertDialog.Builder(this)
                .setTitle("Kontrol pemutar")
                .setItems(actions, (dialog, which) -> {
                    switch (which) {
                        case 0: showQueueDialog(); break;
                        case 1: showPlaybackSpeedDialog(); break;
                        case 2: showSleepTimerDialog(); break;
                        case 3: showVolumeDialog(); break;
                        case 4: showEqualizer(); break;
                        default: break;
                    }
                })
                .show();
    }

    private LinearLayout horizontalTrackCard(MusicTrack track, List<MusicTrack> queue) {
        LinearLayout card = column();
        card.setPadding(dp(9), dp(9), dp(9), dp(9));
        card.setBackground(outlined(PANEL, LINE, 16));
        ImageView art = coverView(126);
        art.setScaleType(ImageView.ScaleType.CENTER_CROP);
        card.addView(art);
        loadArtwork(art, track.artworkUrl);
        TextView title = text(track.title, 12, TEXT, true);
        title.setMaxLines(2);
        title.setPadding(0, dp(7), 0, 0);
        card.addView(title);
        TextView artist = text(track.artist, 10, MUTED, false);
        artist.setMaxLines(1);
        card.addView(artist);
        LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(dp(145), -2);
        cp.setMargins(0, 0, dp(9), 0);
        card.setOnClickListener(v -> handleTrackTap(track, queue));
        card.setLayoutParams(cp);
        return card;
    }

    private void addCollectionRows(LinearLayout target, List<MusicCollection> collections, int limit) {
        for (int i = 0; i < Math.min(limit, collections.size()); i++) {
            MusicCollection collection = collections.get(i);
            LinearLayout item = row();
            item.setGravity(Gravity.CENTER_VERTICAL);
            item.setPadding(dp(9), dp(8), dp(10), dp(8));
            item.setBackground(outlined(PANEL, LINE, 15));
            ImageView art = coverView(54);
            art.setScaleType(ImageView.ScaleType.CENTER_CROP);
            item.addView(art);
            loadArtwork(art, collection.artworkUrl);
            LinearLayout meta = column();
            meta.setPadding(dp(11), 0, dp(5), 0);
            TextView title = text(collection.title, 13, TEXT, true);
            title.setMaxLines(1);
            String typeLabel = "album".equals(collection.type) ? "Album"
                    : "artist".equals(collection.type) ? "Artis" : "Playlist";
            TextView subtitle = text(typeLabel + (collection.subtitle.isEmpty()
                    ? "" : " · " + collection.subtitle), 10, MUTED, false);
            subtitle.setMaxLines(2);
            meta.addView(title);
            meta.addView(subtitle);
            item.addView(meta, new LinearLayout.LayoutParams(0, -2, 1));
            item.addView(text("›", 23, ACCENT, true));
            item.setOnClickListener(v -> openCollection(collection));
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
            params.setMargins(0, dp(5), 0, 0);
            target.addView(item, params);
        }
    }

    private void addTrackRows(LinearLayout target, List<MusicTrack> tracks, int limit) {
        List<MusicTrack> queue = new ArrayList<>(tracks);
        for (int i = 0; i < Math.min(limit, tracks.size()); i++) {
            MusicTrack track = tracks.get(i);
            LinearLayout item = row();
            item.setGravity(Gravity.CENTER_VERTICAL);
            item.setPadding(dp(10), dp(9), dp(8), dp(9));
            item.setBackground(glassCard(Color.argb(224, 23, 34, 54),
                    Color.argb(214, 13, 21, 37), Color.argb(65, 153, 190, 220), 17));

            ImageView art = coverView(56);
            art.setScaleType(ImageView.ScaleType.CENTER_CROP);
            item.addView(art);
            loadArtwork(art, track.artworkUrl);

            LinearLayout meta = column();
            meta.setGravity(Gravity.CENTER_VERTICAL);
            meta.setPadding(dp(12), 0, dp(5), 0);
            TextView title = text(track.title, 14, TEXT, true);
            title.setMaxLines(1);
            TextView artist = text(track.artist, 12, MUTED, false);
            artist.setMaxLines(1);
            meta.addView(title);
            LinearLayout.LayoutParams artistParams = new LinearLayout.LayoutParams(-1, -2);
            artistParams.setMargins(0, dp(3), 0, 0);
            meta.addView(artist, artistParams);
            String rowInfo = track.releaseYear.isEmpty() ? "" : track.releaseYear + " · ";
            rowInfo += "local".equals(track.source) ? "Audio lokal"
                    : track.playableUrl().isEmpty()
                    ? "Katalog saja · audio belum tersedia" : "Tersedia untuk diputar";
            TextView availability = text(rowInfo, 9, MUTED, false);
            availability.setMaxLines(1);
            LinearLayout.LayoutParams availabilityParams = new LinearLayout.LayoutParams(-1, -2);
            availabilityParams.setMargins(0, dp(3), 0, 0);
            meta.addView(availability, availabilityParams);
            item.addView(meta, new LinearLayout.LayoutParams(0, -2, 1));

            TextView play = pill("▶", PANEL_ALT, ACCENT);
            play.setTextSize(15);
            play.setContentDescription("Putar " + track.title);
            LinearLayout.LayoutParams playParams = new LinearLayout.LayoutParams(dp(40), dp(42));
            playParams.setMargins(dp(2), 0, dp(2), 0);
            item.addView(play, playParams);
            play.setOnClickListener(v -> handleTrackTap(track, queue));

            TextView more = text("⋮", 22, MUTED, true);
            more.setGravity(Gravity.CENTER);
            more.setContentDescription("Pilihan untuk " + track.title);
            item.addView(more, new LinearLayout.LayoutParams(dp(28), dp(42)));
            more.setOnClickListener(v -> showTrackActionsDialog(track));
            item.setOnClickListener(v -> handleTrackTap(track, queue));
            item.setContentDescription("Putar " + track.title + " oleh " + track.artist);

            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
            params.setMargins(0, dp(8), 0, 0);
            target.addView(item, params);
        }
    }

    private void addSection(LinearLayout target, String title, String action, Runnable click) {
        LinearLayout head = row();
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.setPadding(0, dp(18), 0, dp(8));
        head.addView(text(title, 17, TEXT, true), new LinearLayout.LayoutParams(0, -2, 1));
        TextView more = text(action, 10, ACCENT, true);
        head.addView(more);
        if (click != null) more.setOnClickListener(v -> click.run());
        target.addView(head);
    }

    private void addProfileAction(LinearLayout target, String icon, String title, String description, Runnable action) {
        LinearLayout card = row();
        card.setGravity(Gravity.CENTER_VERTICAL);
        card.setPadding(dp(14), dp(14), dp(13), dp(14));
        card.setBackground(glassCard(Color.argb(225, 23, 35, 55),
                Color.argb(214, 13, 21, 37), Color.argb(62, 153, 190, 220), 17));

        TextView glyph = text(icon, 22, ACCENT, true);
        glyph.setGravity(Gravity.CENTER);
        card.addView(glyph, new LinearLayout.LayoutParams(dp(42), dp(44)));

        LinearLayout meta = column();
        meta.setGravity(Gravity.CENTER_VERTICAL);
        meta.setPadding(dp(10), 0, dp(5), 0);
        meta.addView(text(title, 14, TEXT, true));
        TextView subtitle = text(description, 11, MUTED, false);
        subtitle.setMaxLines(2);
        LinearLayout.LayoutParams subtitleParams = new LinearLayout.LayoutParams(-1, -2);
        subtitleParams.setMargins(0, dp(3), 0, 0);
        meta.addView(subtitle, subtitleParams);
        card.addView(meta, new LinearLayout.LayoutParams(0, -2, 1));
        card.addView(text("›", 23, MUTED, true));

        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.setMargins(0, dp(8), 0, 0);
        target.addView(card, params);
        card.setFocusable(true);
        card.setOnClickListener(v -> {
            if (!animationsEnabled) { action.run(); return; }
            v.animate().scaleX(0.99f).scaleY(0.99f).setDuration(70L).withEndAction(() -> {
                v.animate().scaleX(1f).scaleY(1f).setDuration(110L).start();
                action.run();
            }).start();
        });
    }

    private LinearLayout emptyCard(String message) {
        LinearLayout card = column();
        card.setPadding(dp(15), dp(16), dp(15), dp(16));
        card.setBackground(rounded(PANEL, 15));
        card.addView(text(message, 12, MUTED, false));
        return card;
    }

    private List<MusicTrack> filterLocal(String query) {
        List<MusicTrack> result = new ArrayList<>();
        String q = query == null ? "" : query.toLowerCase(Locale.ROOT);
        for (MusicTrack t : library) {
            if (q.isEmpty() || (t.title + " " + t.artist).toLowerCase(Locale.ROOT).contains(q)) result.add(t);
        }
        return result;
    }

    private void handleTrackTap(MusicTrack track, List<MusicTrack> queue) {
        if (track == null) return;
        if ("shazam_chart".equals(track.source)) {
            resolveShazamChartTrack(track);
            return;
        }
        if (!track.playableUrl().isEmpty()) {
            playTrack(track, queue);
            return;
        }
        // Catalogue metadata is not an audio stream. Resolve an exact playable
        // recording from an openly streamable catalogue; never hand the tap to a browser.
        resolvePlayableAlternative(track);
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
                selectedCollectionTitle = "Lagu teratas Indonesia";
                showPage("search");
                if (result.isEmpty()) toast("Lagu teratas belum dapat dimuat. Coba lagi nanti.");
            });
        });
    }

    private void resolveShazamChartTrack(MusicTrack chartTrack) {
        if (chartTrack != null) resolvePlayableAlternative(chartTrack);
    }

            private void loadTrending() {
        trending.clear();
        trendingLoadComplete = false;
        AtomicInteger completedSources = new AtomicInteger(0);

        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            try {
                result.addAll(YouTubeMusicSource.trending());
            } catch (Exception error) {
                Log.w(TAG, "YouTube Music charts unavailable; trying popular-song search.", error);
            }
            if (result.isEmpty()) {
                try {
                    result.addAll(YouTubeMusicSource.searchSongs("lagu populer Indonesia", 18));
                } catch (Exception error) {
                    Log.w(TAG, "YouTube Music popular-song fallback unavailable.", error);
                }
            }
            publishTrending(result, completedSources);
        });

        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            try {
                result.addAll(fetchAudius("/tracks/trending?limit=18"));
            } catch (Exception error) {
                Log.w(TAG, "Audius trending catalogue unavailable.", error);
            }
            publishTrending(result, completedSources);
        });

        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            try {
                result.addAll(OpenverseSource.search("instrumental music", 12));
            } catch (Exception error) {
                Log.w(TAG, "Openverse music discovery unavailable.", error);
            }
            publishTrending(result, completedSources);
        });

        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            try {
                result.addAll(ArchiveSource.search("instrumental music", 8));
            } catch (Exception error) {
                Log.w(TAG, "Internet Archive licensed music discovery unavailable.", error);
            }
            publishTrending(result, completedSources);
        });

        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            try {
                result.addAll(WikimediaSource.search("instrumental music", 8));
            } catch (Exception error) {
                Log.w(TAG, "Wikimedia Commons audio discovery unavailable.", error);
            }
            publishTrending(result, completedSources);
        });

        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            try {
                result.addAll(ShazamSource.discoverCharts(20));
            } catch (Exception error) {
                Log.w(TAG, "Popular chart discovery unavailable.", error);
            }
            publishTrending(result, completedSources);
        });

        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            try {
                result.addAll(DeezerSource.topCharts(30));
            } catch (Exception error) {
                Log.w(TAG, "Deezer charts unavailable.", error);
            }
            publishTrending(result, completedSources);
        });
    }

    private void publishTrending(List<MusicTrack> incoming, AtomicInteger completedSources) {
        main.post(() -> {
            if (activityDestroyed || isFinishing() || isDestroyed()) return;
            if (incoming != null) {
                for (MusicTrack track : incoming) {
                    boolean exists = false;
                    for (MusicTrack current : trending) {
                        if (current.key().equals(track.key())) { exists = true; break; }
                    }
                    if (!exists) trending.add(track);
                    trackIndex.put(track.key(), track);
                }
            }
            if (completedSources.incrementAndGet() >= 7) trendingLoadComplete = true;
            if ("home".equals(page)) refreshCurrentPagePreservingScroll();
        });
    }

    private void searchAllSources(String query) {
        if (query == null || query.trim().isEmpty()) return;
        cancelSearchTasks();
        selectedCollectionTitle = "";
        collectionTracks.clear();
        searchResults.clear();
        collectionResults.clear();
        searchResultsAutoScrolled = false;
        searchPage = 0;
        searchInitialLoading = true;
        searchMoreLoading = false;
        searchMoreExhausted = false;
        final int requestId = ++searchGeneration;
        final int[] completedSources = {0};
        if ("search".equals(page)) showPage("search");
        toast("Mencari di beberapa katalog musik…");

        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            List<MusicCollection> collections = new ArrayList<>();
            try {
                YouTubeMusicSource.CatalogResults catalogue =
                        YouTubeMusicSource.searchCatalog(query.trim(), 40);
                tracks.addAll(catalogue.tracks);
                collections.addAll(catalogue.collections);
                // Run the song-filtered catalogue search as well as the mixed
                // search so exact song results are not lost among albums,
                // playlists and artist shelves.
                try {
                    tracks.addAll(YouTubeMusicSource.searchSongs(query.trim(), 50));
                    String normalizedQuery = query.trim().toLowerCase(Locale.ROOT);
                    if (!normalizedQuery.contains("remix") && !normalizedQuery.contains("dj")) {
                        tracks.addAll(YouTubeMusicSource.searchSongs(query.trim() + " DJ remix", 25));
                    }
                } catch (Exception songSearchError) {
                    Log.w(TAG, "YouTube Music song-only catalogue search failed.", songSearchError);
                }
            } catch (Exception error) {
                Log.w(TAG, "YouTube Music catalogue search failed.", error);
            }
            publishSearchResults(requestId, tracks, collections, completedSources);
        }));

        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try {
                String cleanQuery = query.trim();
                List<String> audioQueries = new ArrayList<>();
                audioQueries.add(cleanQuery);
                String normalizedQuery = cleanQuery.toLowerCase(Locale.ROOT);
                if (!normalizedQuery.contains("dj") && !normalizedQuery.contains("remix")) {
                    audioQueries.add(cleanQuery + " DJ remix");
                }
                if (!normalizedQuery.contains("remix")) {
                    audioQueries.add(cleanQuery + " remix");
                }
                for (int i = 0; i < audioQueries.size(); i++) {
                    String encoded = URLEncoder.encode(audioQueries.get(i), StandardCharsets.UTF_8.name());
                    int limit = i == 0 ? 50 : 20;
                    tracks.addAll(fetchAudius("/tracks/search?query=" + encoded
                            + "&limit=" + limit + "&sort_method=relevant"));
                }
            } catch (Exception error) {
                Log.w(TAG, "Audius search failed.", error);
            }
            publishSearchResults(requestId, tracks, new ArrayList<>(), completedSources);
        }));

        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try {
                tracks.addAll(OpenverseSource.search(query.trim(), 20));
            } catch (Exception error) {
                Log.w(TAG, "Openverse audio search failed.", error);
            }
            // Openverse is a federated index. Query its Jamendo and Freesound
            // collections explicitly as well so licensed full-length matches
            // have a better chance of surfacing near the top of unified search.
            for (String openSource : new String[]{"jamendo", "freesound"}) {
                try {
                    tracks.addAll(OpenverseSource.search(query.trim(), 10, openSource));
                } catch (Exception sourceError) {
                    Log.w(TAG, "Openverse " + openSource + " search failed.", sourceError);
                }
            }
            publishSearchResults(requestId, tracks, new ArrayList<>(), completedSources);
        }));

        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try {
                tracks.addAll(AppleMusicSource.search(query.trim(), 25));
            } catch (Exception error) {
                Log.w(TAG, "Apple Music catalogue search failed.", error);
            }
            publishSearchResults(requestId, tracks, new ArrayList<>(), completedSources);
        }));

        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try {
                tracks.addAll(ArchiveSource.search(query.trim(), 10));
            } catch (Exception error) {
                Log.w(TAG, "Internet Archive licensed audio search failed.", error);
            }
            publishSearchResults(requestId, tracks, new ArrayList<>(), completedSources);
        }));

        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try {
                tracks.addAll(WikimediaSource.search(query.trim(), 15));
            } catch (Exception error) {
                Log.w(TAG, "Wikimedia Commons audio search failed.", error);
            }
            publishSearchResults(requestId, tracks, new ArrayList<>(), completedSources);
        }));

        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try {
                String cleanQuery = query.trim();
                tracks.addAll(DeezerSource.search(cleanQuery, 50));
                String normalized = cleanQuery.toLowerCase(Locale.ROOT);
                if (!normalized.contains("dj") && !normalized.contains("remix")) {
                    tracks.addAll(DeezerSource.search(cleanQuery + " DJ remix", 25));
                }
            } catch (Exception error) {
                Log.w(TAG, "Deezer catalogue search failed.", error);
            }
            publishSearchResults(requestId, tracks, new ArrayList<>(), completedSources);
        }));

        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try {
                String cleanQuery = query.trim();
                tracks.addAll(MusicBrainzSource.search(cleanQuery, 35));
                String normalized = cleanQuery.toLowerCase(Locale.ROOT);
                if (!normalized.contains("dj") && !normalized.contains("remix")) {
                    tracks.addAll(MusicBrainzSource.search(cleanQuery + " remix", 15));
                }
            } catch (Exception error) {
                Log.w(TAG, "MusicBrainz recording catalogue search failed.", error);
            }
            publishSearchResults(requestId, tracks, new ArrayList<>(), completedSources);
        }));
    }

    private void loadMoreSearchResults() {
        if (searchInitialLoading || searchMoreLoading || searchMoreExhausted
                || searchQuery.trim().isEmpty() || searchPage >= 10) return;
        cancelSearchTasks();
        searchMoreLoading = true;
        final int pageNumber = ++searchPage;
        final int requestId = searchGeneration;
        final int appleOffset = pageNumber * 25;
        final int deezerOffset = pageNumber * 50;
        final int musicBrainzOffset = pageNumber * 35;
        final int audiusOffset = pageNumber * 50;
        final int[] completedSources = {0};
        refreshCurrentPagePreservingScroll();

        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try { tracks.addAll(AppleMusicSource.search(searchQuery, 25, appleOffset)); }
            catch (Exception error) { Log.w(TAG, "Apple Music next page failed.", error); }
            publishSearchResults(requestId, tracks, new ArrayList<>(), completedSources, 6, true);
        }));
        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try { tracks.addAll(DeezerSource.search(searchQuery, 50, deezerOffset)); }
            catch (Exception error) { Log.w(TAG, "Deezer next page failed.", error); }
            publishSearchResults(requestId, tracks, new ArrayList<>(), completedSources, 6, true);
        }));
        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try { tracks.addAll(MusicBrainzSource.search(searchQuery, 35, musicBrainzOffset)); }
            catch (Exception error) { Log.w(TAG, "MusicBrainz next page failed.", error); }
            publishSearchResults(requestId, tracks, new ArrayList<>(), completedSources, 6, true);
        }));
        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try {
                tracks.addAll(OpenverseSource.search(searchQuery, 20, "", pageNumber + 1));
                for (String openSource : new String[]{"jamendo", "freesound"}) {
                    try {
                        tracks.addAll(OpenverseSource.search(searchQuery, 10, openSource, pageNumber + 1));
                    } catch (Exception sourceError) {
                        Log.w(TAG, "Openverse source page failed.", sourceError);
                    }
                }
            } catch (Exception error) { Log.w(TAG, "Openverse next page failed.", error); }
            publishSearchResults(requestId, tracks, new ArrayList<>(), completedSources, 6, true);
        }));
        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try { tracks.addAll(ArchiveSource.search(searchQuery, 10, pageNumber + 1)); }
            catch (Exception error) { Log.w(TAG, "Internet Archive next page failed.", error); }
            publishSearchResults(requestId, tracks, new ArrayList<>(), completedSources, 6, true);
        }));
        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try {
                String encoded = URLEncoder.encode(searchQuery, StandardCharsets.UTF_8.name());
                tracks.addAll(fetchAudius("/tracks/search?query=" + encoded
                        + "&limit=50&offset=" + audiusOffset + "&sort_method=relevant"));
            } catch (Exception error) { Log.w(TAG, "Audius next page failed.", error); }
            publishSearchResults(requestId, tracks, new ArrayList<>(), completedSources, 6, true);
        }));
    }

    private void publishSearchResults(int requestId, List<MusicTrack> tracks,
                                      List<MusicCollection> collections, int[] completedSources) {
        publishSearchResults(requestId, tracks, collections, completedSources, 8, false);
    }

    private void publishSearchResults(int requestId, List<MusicTrack> tracks,
                                      List<MusicCollection> collections, int[] completedSources,
                                      int expectedSources, boolean morePage) {
        main.post(() -> {
            if (activityDestroyed || isFinishing() || isDestroyed()) return;
            if (requestId != searchGeneration) return;
            int previousScrollY = scroll == null ? 0 : scroll.getScrollY();
            boolean hasIncomingResults = (tracks != null && !tracks.isEmpty())
                    || (collections != null && !collections.isEmpty());
            boolean autoScrollToResults = "search".equals(page)
                    && hasIncomingResults && !searchResultsAutoScrolled;
            if (autoScrollToResults) searchResultsAutoScrolled = true;
            if (tracks != null) {
                for (MusicTrack track : tracks) {
                    trackIndex.put(track.key(), track);
                    addOrMergeCatalogTrack(searchResults, track);
                }
            }
            if (collections != null) {
                for (MusicCollection collection : collections) {
                    boolean exists = false;
                    for (MusicCollection current : collectionResults) {
                        if (current.key().equals(collection.key())) { exists = true; break; }
                    }
                    if (!exists) collectionResults.add(collection);
                }
            }
            // Put direct in-app audio providers ahead of metadata-only catalogues.
            Collections.sort(searchResults, (left, right) ->
                    Integer.compare(playbackPriority(left), playbackPriority(right)));
            completedSources[0]++;
            if (completedSources[0] >= expectedSources) {
                searchTasks.clear();
                if (morePage) {
                    searchMoreLoading = false;
                    if (searchPage >= 10) searchMoreExhausted = true;
                } else {
                    searchInitialLoading = false;
                }
            }
            if ("search".equals(page)) {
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
            if (completedSources[0] >= expectedSources
                    && searchResults.isEmpty() && collectionResults.isEmpty()) {
                toast("Tidak ada hasil online. Coba kata kunci lain.");
            }
        });
    }

    private void addOrMergeCatalogTrack(List<MusicTrack> target, MusicTrack candidate) {
        if (target == null || candidate == null) return;
        for (int i = 0; i < target.size(); i++) {
            MusicTrack current = target.get(i);
            if (!sameCatalogRecording(current, candidate)) continue;
            boolean candidatePlayable = !candidate.playableUrl().isEmpty();
            boolean currentPlayable = !current.playableUrl().isEmpty();
            boolean preferCandidate = candidatePlayable && !currentPlayable;
            if (candidatePlayable == currentPlayable && !"local".equals(current.source)) {
                preferCandidate = (current.artworkUrl.isEmpty() && !candidate.artworkUrl.isEmpty())
                        || (current.releaseYear.isEmpty() && !candidate.releaseYear.isEmpty())
                        || (current.durationMs <= 0L && candidate.durationMs > 0L);
            }
            if (preferCandidate) target.set(i, candidate);
            return;
        }
        target.add(candidate);
    }

    private boolean sameCatalogRecording(MusicTrack left, MusicTrack right) {
        if (left == null || right == null) return false;
        if (left.key().equals(right.key())) return true;
        String leftTitle = normalizeCatalogText(left.title);
        String rightTitle = normalizeCatalogText(right.title);
        String leftArtist = normalizeCatalogText(left.artist);
        String rightArtist = normalizeCatalogText(right.artist);
        if (leftTitle.isEmpty() || !leftTitle.equals(rightTitle)
                || leftArtist.isEmpty() || !leftArtist.equals(rightArtist)
                || leftArtist.equals("unknown artist")
                || leftArtist.equals("unknown creator")) return false;
        if (left.durationMs > 0L && right.durationMs > 0L
                && Math.abs(left.durationMs - right.durationMs) > 8000L) return false;
        if ((left.durationMs <= 0L || right.durationMs <= 0L)
                && !left.album.isEmpty() && !right.album.isEmpty()
                && !normalizeCatalogText(left.album).equals(normalizeCatalogText(right.album))) {
            return false;
        }
        return true;
    }

    private String normalizeCatalogText(String value) {
        if (value == null) return "";
        return value.toLowerCase(Locale.ROOT)
                .replaceAll("[^\\p{L}\\p{N}]+", " ")
                .trim().replaceAll("\\s+", " ");
    }

    private int playbackPriority(MusicTrack track) {
        if (track == null) return 9;
        if ("local".equals(track.source)) return 0;
        if ("audius".equals(track.source)) return 1;
        if ("openverse".equals(track.source)) return 2;
        if ("internet_archive".equals(track.source)) return 3;
        if ("wikimedia_commons".equals(track.source)) return 4;
        if ("youtube_music".equals(track.source)) return 7;
        return track.playableUrl().isEmpty() ? 9 : 5;
    }

    private void openCollection(MusicCollection collection) {
        if (collection == null) return;
        toast("Memuat " + collection.title + "…");
        io.execute(() -> {
            List<MusicTrack> tracks;
            try {
                tracks = YouTubeMusicSource.getCollectionTracks(collection, 80);
            } catch (Exception ignored) {
                tracks = new ArrayList<>();
            }
            List<MusicTrack> finalTracks = tracks;
            main.post(() -> {
                if (activityDestroyed || isFinishing() || isDestroyed()) return;
                if (finalTracks.isEmpty()) {
                    toast("Lagu dalam koleksi ini belum dapat dimuat.");
                    return;
                }
                collectionTracks.clear();
                collectionTracks.addAll(finalTracks);
                for (MusicTrack track : collectionTracks) trackIndex.put(track.key(), track);
                selectedCollectionTitle = collection.title;
                showPage("search");
            });
        });
    }

    private List<MusicTrack> fetchAudius(String path) throws Exception {
        String separator = path.contains("?") ? "&" : "?";
        String suffix = separator + "app_name=ARYANZZMusic";
        String[] discoveryHosts = {
                "https://api.audius.co/v1",
                "https://discoveryprovider.audius.co/v1"
        };
        Exception lastError = null;
        for (String host : discoveryHosts) {
            try {
                String body = httpGet(host + path + suffix, 18000);
                JSONArray data = new JSONObject(body).optJSONArray("data");
                List<MusicTrack> tracks = new ArrayList<>();
                int returned = data == null ? 0 : data.length();
                if (data != null) {
                    for (int i = 0; i < data.length(); i++) {
                        JSONObject o = data.optJSONObject(i);
                        if (o == null) continue;
                        boolean streamable = o.optBoolean("is_streamable",
                                o.optBoolean("isStreamable", true));
                        String id = o.optString("id", o.optString("track_id", ""));
                         long durationSeconds = o.optLong("duration", 0L);
                         // Reject preview-length entries at catalogue ingestion.
                         if (id.isEmpty() || !streamable || durationSeconds <= 30L) continue;
                        JSONObject user = o.optJSONObject("user");
                        String artist = user == null
                                ? o.optString("artist", "Artis tidak diketahui")
                                : user.optString("name", user.optString("handle", "Artis tidak diketahui"));
                        JSONObject art = o.optJSONObject("artwork");
                        String artwork = "";
                        if (art != null) artwork = art.optString("_480x480",
                                art.optString("480x480", art.optString("_150x150", "")));
                        String permalink = o.optString("permalink", "");
                        String sourceUrl = permalink.startsWith("http") ? permalink
                                : permalink.startsWith("/") ? "https://audius.co" + permalink : "";
                        // Use the same healthy host that served catalogue metadata.
                        // This preserves Audius discovery-provider failover through playback.
                        String streamUrl = host + "/tracks/" + Uri.encode(id)
                                + "/stream?app_name=ARYANZZMusic";
                        tracks.add(new MusicTrack(id, o.optString("title", "Untitled"), artist,
                                o.optString("album", ""), artwork, streamUrl, "audius", sourceUrl,
                                o.optLong("duration", 0L) * 1000L,
                                o.optBoolean("downloadable", o.optBoolean("is_downloadable", false))));
                    }
                }
                Log.i(TAG, "Audius catalogue " + host + " returned " + returned
                        + " records; " + tracks.size() + " streamable tracks.");
                if (!tracks.isEmpty()) return tracks;
            } catch (Exception error) {
                lastError = error;
                Log.w(TAG, "Audius catalogue request failed for " + host, error);
            }
        }
        if (lastError != null) {
            Log.w(TAG, "Audius discovery hosts returned no playable catalogue results.", lastError);
        } else {
            Log.i(TAG, "Audius discovery hosts returned no playable catalogue results.");
        }
        return new ArrayList<>();
    }

    private String httpGet(String address, int timeoutMs) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(12000);
        connection.setReadTimeout(timeoutMs);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Accept", "application/json,text/plain,*/*");
        connection.setRequestProperty("User-Agent", "ARYANZZMusic/1.0");
        try (InputStream input = connection.getInputStream();
             BufferedReader reader = new BufferedReader(new InputStreamReader(input, StandardCharsets.UTF_8))) {
            StringBuilder body = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                body.append(line);
                if (body.length() > 2_000_000) throw new IllegalStateException("Response too large");
            }
            return body.toString();
        } finally {
            connection.disconnect();
        }
    }

    private void playTrack(MusicTrack track, List<MusicTrack> queue) {
        if (track == null) return;
        playbackGeneration++;
        clearPlaybackFallbackAttempts(track);
        if (isDeclaredPreviewLength(track) || shortPreviewRejected.contains(track.key())) {
            toast("Audio ini hanya preview 30 detik. Mencari versi penuh…");
            resolvePlayableAlternative(track);
            return;
        }
        if (track.playableUrl().isEmpty()) {
            showUnavailablePlaybackDialog(track);
            return;
        }
        List<MusicTrack> playableQueue = new ArrayList<>();
        if (queue != null) {
            for (MusicTrack item : queue) {
                if (item != null && !item.playableUrl().isEmpty()) playableQueue.add(item);
            }
        }
        boolean includesSelected = false;
        for (MusicTrack item : playableQueue) {
            if (item.key().equals(track.key())) { includesSelected = true; break; }
        }
        if (!includesSelected) playableQueue.add(0, track);
        if (controller == null) {
            pendingTrack = track;
            pendingQueue = playableQueue;
            toast("Menyiapkan pemutar…");
            return;
        }
        List<MediaItem> mediaItems = new ArrayList<>();
        int selected = 0;
        for (int i = 0; i < playableQueue.size(); i++) {
            MusicTrack item = playableQueue.get(i);
            trackIndex.put(item.key(), item);
            mediaItems.add(item.toMediaItem());
            if (item.key().equals(track.key())) selected = i;
        }
        currentTrack = track;
        controller.setMediaItems(mediaItems, selected, 0L);
        controller.prepare();
        controller.play();
        addHistory(track);
        showPage("now");
    }

    private String playbackAttemptKey(MusicTrack track) {
        return track == null ? "" : track.key() + "|" + track.playableUrl();
    }

    private void clearPlaybackFallbackAttempts(MusicTrack track) {
        if (track == null) return;
        String prefix = track.key() + "|";
        playbackFallbackAttempted.removeIf(value -> value.startsWith(prefix));
    }

    private MusicTrack findAudiusHostAlternative(MusicTrack original) {
        if (original == null || !"audius".equals(original.source)) return null;
        String[] hosts = {
                "https://api.audius.co/v1",
                "https://discoveryprovider.audius.co/v1"
        };
        for (String host : hosts) {
            String streamUrl = host + "/tracks/" + Uri.encode(original.id)
                    + "/stream?app_name=ARYANZZMusic";
            if (streamUrl.equals(original.playableUrl())) continue;
            MusicTrack candidate = new MusicTrack(
                    original.id, original.title, original.artist, original.album,
                    original.artworkUrl, streamUrl, original.source, original.sourceUrl,
                    original.durationMs, original.downloadable, original.provider,
                    original.license, original.licenseUrl, original.attribution);
            if (!playbackFallbackAttempted.contains(playbackAttemptKey(candidate))) return candidate;
        }
        return null;
    }

    private void handleOnlinePlaybackFallback(PlaybackException error) {
        String reason = error == null ? "playback-error" : error.getErrorCodeName();
        resolveOnlinePlaybackFallback(reason, error);
    }

    private void resolveOnlinePlaybackFallback(String reason, PlaybackException error) {
        if (activityDestroyed || isFinishing() || isDestroyed()
                || controller == null || controller.getCurrentMediaItem() == null) return;
        String failedMediaId = controller.getCurrentMediaItem().mediaId;
        MusicTrack failedTrack = trackIndex.get(failedMediaId);
        if (failedTrack == null || "local".equals(failedTrack.source)) return;
        if (!playbackFallbackAttempted.add(playbackAttemptKey(failedTrack))) return;
        final int failedGeneration = playbackGeneration;

        if (error != null) {
            Log.w(TAG, "Online playback failed (" + reason
                    + "); searching another exact playable recording.", error);
        } else {
            Log.w(TAG, "Rejected a preview-length stream; searching another exact playable recording: "
                    + failedTrack.title + " — " + failedTrack.artist);
        }
        controller.pause();
        toast("Audio bermasalah. Mencari jalur streaming lain…");
        try {
            searchIo.execute(() -> {
                MusicTrack match = findPlayableAlternativeInCatalogues(failedTrack);
                MusicTrack fallback = match;
                main.post(() -> {
                    if (activityDestroyed || isFinishing() || isDestroyed()
                            || playbackGeneration != failedGeneration
                            || controller == null || controller.getCurrentMediaItem() == null
                            || !failedMediaId.equals(controller.getCurrentMediaItem().mediaId)) return;
                    if (fallback == null) {
                        if ("preview-length".equals(reason)) {
                            toast("Tidak ditemukan versi penuh yang cocok; preview tidak akan diputar.");
                        }
                        showUnavailablePlaybackDialog(failedTrack);
                        return;
                    }
                    trackIndex.put(fallback.key(), fallback);
                    currentTrack = fallback;
                    controller.setMediaItem(fallback.toMediaItem());
                    controller.prepare();
                    controller.play();
                    addHistory(fallback);
                    toast("Jalur streaming alternatif ditemukan. Memutar…");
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
            if (candidate == null || !"audius".equals(candidate.source)
                    || candidate.key().equals(original.key())
                    || candidate.playableUrl().equals(original.playableUrl())
                    || shortPreviewRejected.contains(candidate.key())
                    || playbackFallbackAttempted.contains(playbackAttemptKey(candidate))) continue;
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
            if (candidate == null || !"openverse".equals(candidate.source)
                    || candidate.key().equals(original.key())
                    || candidate.playableUrl().equals(original.playableUrl())
                    || shortPreviewRejected.contains(candidate.key())
                    || playbackFallbackAttempted.contains(playbackAttemptKey(candidate))) continue;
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
        if (wantedTitle.isEmpty() || wantedArtist.isEmpty()
                || "unknown artist".equals(wantedArtist)) return null;

        for (MusicTrack candidate : candidates) {
            if (candidate == null || !"wikimedia_commons".equals(candidate.source)
                    || candidate.key().equals(original.key())
                    || candidate.playableUrl().equals(original.playableUrl())
                    || shortPreviewRejected.contains(candidate.key())
                    || playbackFallbackAttempted.contains(playbackAttemptKey(candidate))) continue;
            if (!wantedTitle.equals(normalizeTrackTitle(candidate.title))) continue;
            String candidateArtist = normalizeTrackTitle(candidate.artist);
            if (!candidateArtist.isEmpty()
                    && (candidateArtist.equals(wantedArtist)
                    || candidateArtist.contains(wantedArtist)
                    || wantedArtist.contains(candidateArtist))) return candidate;
        }
        return null;
    }

    private MusicTrack findSameTitleArchiveTrack(MusicTrack original, List<MusicTrack> candidates) {
        if (original == null || candidates == null) return null;
        String wantedTitle = normalizeTrackTitle(original.title);
        String wantedArtist = normalizeTrackTitle(original.artist);
        if (wantedTitle.isEmpty() || wantedArtist.isEmpty()
                || "unknown artist".equals(wantedArtist)) return null;

        for (MusicTrack candidate : candidates) {
            if (candidate == null || !"internet_archive".equals(candidate.source)
                    || candidate.key().equals(original.key())
                    || candidate.playableUrl().equals(original.playableUrl())
                    || shortPreviewRejected.contains(candidate.key())
                    || playbackFallbackAttempted.contains(playbackAttemptKey(candidate))) continue;
            if (!wantedTitle.equals(normalizeTrackTitle(candidate.title))) continue;
            String candidateArtist = normalizeTrackTitle(candidate.artist);
            if (!candidateArtist.isEmpty()
                    && (candidateArtist.equals(wantedArtist)
                    || candidateArtist.contains(wantedArtist)
                    || wantedArtist.contains(candidateArtist))) return candidate;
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

    private void togglePlayback() {
        if (controller == null) return;
        if (controller.getMediaItemCount() == 0) {
            if (currentTrack != null) playTrack(currentTrack, Collections.singletonList(currentTrack));
            else toast("Pilih lagu terlebih dahulu.");
            return;
        }
        if (controller.isPlaying()) controller.pause();
        else controller.play();
        updateMiniPlayer();
        updateNowPlayButton();
    }

    private void updateMiniPlayer() {
        if (controller != null && controller.getCurrentMediaItem() != null) {
            String key = controller.getCurrentMediaItem().mediaId;
            MusicTrack track = trackIndex.get(key);
            if (track != null) currentTrack = track;
        }
        if (miniPlayer == null) return;
        boolean show = currentTrack != null && !"now".equals(page);
        miniPlayer.setVisibility(show ? LinearLayout.VISIBLE : LinearLayout.GONE);
        if (currentTrack != null) {
            miniTitle.setText(currentTrack.title);
            miniArtist.setText(currentTrack.artist);
            miniPlay.setText(controller != null && controller.isPlaying() ? "Ⅱ" : "▶");
            if (miniArtView != null) loadArtwork(miniArtView, currentTrack.artworkUrl);
        }
    }

    private void updateNavigation() {
        if (bottomNav == null) return;
        String active = "now".equals(page) ? "home" : ("playlists".equals(page) ? "library" : page);
        String[] pages = {"home", "search", "library"};
        for (int i = 0; i < bottomNav.getChildCount(); i++) {
            LinearLayout cell = (LinearLayout) bottomNav.getChildAt(i);
            boolean selected = pages[i].equals(active);
            cell.setBackground(selected ? rounded(Color.rgb(26, 52, 70), 13) : null);
            for (int j = 0; j < cell.getChildCount(); j++) {
                ((TextView) cell.getChildAt(j)).setTextColor(selected ? Color.rgb(124, 228, 225) : MUTED);
            }
        }
    }

    private void updatePlaybackAnimations() {
        boolean playing = controller != null && controller.isPlaying() && "now".equals(page);
        if (!playing) {
            stopPlaybackAnimations();
            return;
        }
        if (nowPlayingArtwork != null) {
            if (artworkRotation == null || artworkRotation.getTarget() != nowPlayingArtwork) {
                if (artworkRotation != null) artworkRotation.cancel();
                artworkRotation = ObjectAnimator.ofFloat(nowPlayingArtwork, View.ROTATION, 0f, 360f);
                artworkRotation.setDuration(24000L);
                artworkRotation.setRepeatCount(ObjectAnimator.INFINITE);
                artworkRotation.setInterpolator(new LinearInterpolator());
                artworkRotation.start();
            } else if (!artworkRotation.isStarted()) {
                artworkRotation.start();
            }
        }
        for (ObjectAnimator animation : visualizerAnimations) {
            if (!animation.isStarted()) animation.start();
        }
    }

    private void stopPlaybackAnimations() {
        if (artworkRotation != null) {
            artworkRotation.cancel();
            artworkRotation = null;
        }
        for (ObjectAnimator animation : visualizerAnimations) {
            animation.cancel();
        }
    }

    private void updateNowPlayButton() {
        if (nowPlayButton != null) {
            nowPlayButton.setText(controller != null && controller.isPlaying() ? "Ⅱ" : "▶");
        }
    }

    private void updateNowPlayingProgress() {
        if (nowSeek == null || nowTime == null || nowDuration == null || controller == null || !"now".equals(page)) return;
        long duration = controller.getDuration();
        long position = controller.getCurrentPosition();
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
        List<String> options = new ArrayList<>();
        options.add("Simpan ke koleksi");
        options.add(favorites.contains(track.key()) ? "Hapus dari favorit" : "Tambah ke favorit");
        options.add("Tambah ke playlist");
        boolean hasLicense = track.license != null && !track.license.isEmpty();
        if (hasLicense) options.add("Info lisensi & atribusi");

        new AlertDialog.Builder(this).setTitle(track.title)
                .setItems(options.toArray(new String[0]), (dialog, which) -> {
                    if (which == 0) {
                        saveTrack(track);
                        toast("Disimpan ke pustaka.");
                        if ("library".equals(page)) showPage("library");
                    } else if (which == 1) {
                        toggleFavorite(track);
                        if ("library".equals(page)) showPage("library");
                    } else if (which == 2) {
                        showAddToPlaylistDialog(track);
                    } else if (hasLicense && which == 3) {
                        showLicenseInfo(track);
                    }
                }).show();
    }

    private void showLicenseInfo(MusicTrack track) {
        StringBuilder details = new StringBuilder();
        details.append("Artis / pencipta: ").append(track.artist);
        details.append("\nLisensi: ").append(track.license);
        if (track.attribution != null && !track.attribution.isEmpty()) {
            details.append("\n\nAtribusi:\n").append(track.attribution);
        }
        if (track.licenseUrl != null && !track.licenseUrl.isEmpty()) {
            details.append("\n\nLisensi: ").append(track.licenseUrl);
        }
        new AlertDialog.Builder(this)
                .setTitle("Lisensi & atribusi")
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
        while (history.size() > 30) history.remove(history.size() - 1);
        persistStore();
        if (!recommendationSeedArtist().equals(recommendationArtistSeed)) loadRecommendations();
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
                .setNeutralButton("Kosongkan", (d, which) -> {
                    if (controller != null) {
                        controller.clearMediaItems();
                        currentTrack = null;
                        updateMiniPlayer();
                        showPage("home");
                        toast("Antrean pemutaran dikosongkan.");
                    }
                })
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
            queueRow.setBackground(glassCard(
                    Color.argb(218, 28, 43, 65), Color.argb(210, 12, 20, 35),
                    Color.argb(75, 176, 214, 255), 14));
            LinearLayout meta = column();
            TextView title = text((index + 1) + ". " + track.title, 12, TEXT, true);
            title.setMaxLines(1);
            TextView artist = text(track.artist, 10, MUTED, false);
            artist.setMaxLines(1);
            meta.addView(title);
            meta.addView(artist);
            queueRow.addView(meta, new LinearLayout.LayoutParams(0, -2, 1));
            TextView remove = text("×", 21, MUTED, true);
            remove.setGravity(Gravity.CENTER);
            remove.setContentDescription("Hapus " + track.title + " dari antrean");
            queueRow.addView(remove, new LinearLayout.LayoutParams(dp(38), dp(38)));
            queueRow.setOnClickListener(v -> {
                if (controller == null) return;
                controller.seekTo(index, 0L);
                controller.play();
                dialog.dismiss();
            });
            remove.setOnClickListener(v -> {
                if (controller == null) return;
                controller.removeMediaItem(index);
                dialog.dismiss();
                showQueueDialog();
            });
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
            params.setMargins(0, 0, 0, dp(7));
            list.addView(queueRow, params);
        }
        dialog.show();
    }

    private String playbackSpeedLabel(float speed) {
        if (Math.abs(speed - Math.round(speed)) < 0.001f) {
            return String.format(Locale.US, "%.1f×", speed);
        }
        return String.format(Locale.US, "%.2f", speed).replaceAll("0+$", "") + "×";
    }

    private void showPlaybackSpeedDialog() {
        if (controller == null) { toast("Pemutar belum siap."); return; }
        final float[] speeds = {0.5f, 0.75f, 1.0f, 1.25f, 1.5f, 1.75f, 2.0f};
        final String[] labels = {"0.5×", "0.75×", "Normal · 1.0×", "1.25×", "1.5×", "1.75×", "2.0×"};
        float current = controller.getPlaybackParameters().speed;
        int selected = 2;
        for (int i = 0; i < speeds.length; i++) {
            if (Math.abs(speeds[i] - current) < 0.03f) selected = i;
        }
        new AlertDialog.Builder(this)
                .setTitle("Kecepatan pemutaran")
                .setSingleChoiceItems(labels, selected, (dialog, which) -> {
                    if (controller != null) {
                        controller.setPlaybackParameters(new PlaybackParameters(speeds[which]));
                        if (nowSpeedButton != null) {
                            nowSpeedButton.setText(playbackSpeedLabel(speeds[which]));
                            nowSpeedButton.setContentDescription("Kecepatan pemutaran " + nowSpeedButton.getText());
                        }
                        toast("Kecepatan " + labels[which] + ".");
                    }
                    dialog.dismiss();
                })
                .setNegativeButton("Tutup", null)
                .show();
    }

    private void showSleepTimerDialog() {
        final String[] labels = {"15 menit", "30 menit", "45 menit", "60 menit", "90 menit", "Matikan timer"};
        final long[] delays = {900000L, 1800000L, 2700000L, 3600000L, 5400000L, 0L};
        new AlertDialog.Builder(this)
                .setTitle("Timer tidur")
                .setItems(labels, (dialog, which) -> {
                    if (which == labels.length - 1) {
                        cancelSleepTimer();
                        toast("Timer tidur dimatikan.");
                    } else {
                        startSleepTimer(delays[which]);
                        toast("Musik akan dijeda dalam " + labels[which] + ".");
                    }
                })
                .setNegativeButton("Batal", null)
                .show();
    }

    private void startSleepTimer(long delayMs) {
        Intent command = new Intent(this, MusicPlaybackService.class)
                .setAction(MusicPlaybackService.ACTION_SET_SLEEP_TIMER)
                .putExtra(MusicPlaybackService.EXTRA_SLEEP_TIMER_DELAY_MS, Math.max(0L, delayMs));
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
        volume.setProgressTintList(android.content.res.ColorStateList.valueOf(ACCENT));
        volume.setThumbTintList(android.content.res.ColorStateList.valueOf(ACCENT));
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

    private void prefetchLyrics(MusicTrack track) {
        requestLyrics(track, false);
    }

    private void showLyrics() {
        if (currentTrack == null) { toast("Putar lagu terlebih dahulu."); return; }
        MusicTrack track = currentTrack;
        LyricsSource.LyricsResult cached = lyricsCache.get(track.key());
        if (cached != null && cached.hasLyrics()) {
            showLyricsDialog(track, cached);
            return;
        }
        toast("Mencari lirik yang cocok…");
        requestLyrics(track, true);
    }

    private void requestLyrics(MusicTrack track, boolean showWhenReady) {
        if (track == null || track.title.isEmpty()) return;
        final String key = track.key();
        if (showWhenReady) pendingLyricsTrackKey = key;
        LyricsSource.LyricsResult cached = lyricsCache.get(key);
        if (cached != null && cached.hasLyrics()) {
            if (showWhenReady && currentTrack != null && key.equals(currentTrack.key())) {
                pendingLyricsTrackKey = "";
                showLyricsDialog(track, cached);
            }
            return;
        }
        if (!lyricsLookupsInProgress.add(key)) return;
        try {
            io.execute(() -> {
                LyricsSource.LyricsResult result = null;
                try {
                    result = LyricsSource.find(track);
                } catch (Exception error) {
                    Log.w(TAG, "LRCLIB exact lyrics lookup failed for " + track.title, error);
                }
                LyricsSource.LyricsResult finalResult = result;
                main.post(() -> {
                    lyricsLookupsInProgress.remove(key);
                    if (activityDestroyed || isFinishing() || isDestroyed()) return;
                    if (finalResult != null && finalResult.hasLyrics()) {
                        lyricsCache.put(key, finalResult);
                    }
                    boolean shouldShow = key.equals(pendingLyricsTrackKey)
                            && currentTrack != null && key.equals(currentTrack.key());
                    if (!shouldShow) return;
                    pendingLyricsTrackKey = "";
                    if (finalResult == null || !finalResult.hasLyrics()) {
                        new AlertDialog.Builder(this).setTitle("Lirik · " + track.title)
                                .setMessage("Lirik yang cocok belum tersedia di katalog lirik saat ini. Musik tetap dapat diputar. Coba lagi nanti atau gunakan file LRC milikmu.")
                                .setPositiveButton("Tutup", null).show();
                        return;
                    }
                    showLyricsDialog(track, finalResult);
                });
            });
        } catch (java.util.concurrent.RejectedExecutionException rejected) {
            lyricsLookupsInProgress.remove(key);
            Log.w(TAG, "Lyrics lookup skipped because the Activity is shutting down.", rejected);
            if (showWhenReady && key.equals(pendingLyricsTrackKey)) {
                pendingLyricsTrackKey = "";
                toast("Pencarian lirik belum dapat dimulai. Coba lagi.");
            }
        }
    }

    private void showLyricsDialog(MusicTrack track, LyricsSource.LyricsResult result) {
        List<LyricsSource.TimedLine> timedLines =
                LyricsSource.parseSyncedLyrics(result.syncedLyrics);
        if (timedLines.isEmpty()) {
            String plain = result.plainLyrics.isEmpty()
                    ? result.syncedLyrics : result.plainLyrics;
            TextView body = text(plain, 14, TEXT, false);
            body.setPadding(dp(14), dp(12), dp(14), dp(12));
            ScrollView scrollLyrics = new ScrollView(this);
            scrollLyrics.addView(body);
            new AlertDialog.Builder(this).setTitle("Lirik · " + result.title)
                    .setView(scrollLyrics).setPositiveButton("Tutup", null).show();
            return;
        }

        LinearLayout lyricColumn = column();
        List<TextView> lyricViews = new ArrayList<>();
        for (LyricsSource.TimedLine line : timedLines) {
            TextView lyric = text(line.text, 14, MUTED, false);
            lyric.setPadding(dp(12), dp(11), dp(12), dp(11));
            lyricColumn.addView(lyric, new LinearLayout.LayoutParams(-1, -2));
            lyricViews.add(lyric);
        }
        ScrollView scrollLyrics = new ScrollView(this);
        scrollLyrics.setFillViewport(true);
        scrollLyrics.addView(lyricColumn);

        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Lirik tersinkronisasi · " + result.title)
                .setView(scrollLyrics)
                .setPositiveButton("Tutup", null)
                .create();
        final int[] activeLine = {-1};
        Runnable syncLyrics = new Runnable() {
            @Override public void run() {
                if (!dialog.isShowing()) return;
                if (currentTrack == null || !track.key().equals(currentTrack.key())) {
                    dialog.dismiss();
                    return;
                }
                long position = controller == null || controller.getCurrentMediaItem() == null
                        ? 0L : Math.max(0L, controller.getCurrentPosition());
                int active = 0;
                for (int i = 0; i < timedLines.size(); i++) {
                    if (timedLines.get(i).timeMs <= position) active = i;
                    else break;
                }
                if (active != activeLine[0]) {
                    for (int i = 0; i < lyricViews.size(); i++) {
                        boolean selected = i == active;
                        lyricViews.get(i).setTextColor(selected ? ACCENT : MUTED);
                        lyricViews.get(i).setTypeface(null, selected ? Typeface.BOLD : Typeface.NORMAL);
                        lyricViews.get(i).setBackground(selected ? rounded(PANEL_ALT, 12) : null);
                    }
                    TextView activeView = lyricViews.get(active);
                    scrollLyrics.post(() -> scrollLyrics.smoothScrollTo(
                            0, Math.max(0, activeView.getTop() - dp(110))));
                    activeLine[0] = active;
                }
                main.postDelayed(this, 250);
            }
        };
        dialog.setOnDismissListener(ignored -> main.removeCallbacks(syncLyrics));
        dialog.setOnShowListener(ignored -> main.post(syncLyrics));
        dialog.show();
    }

    private void showEqualizer() {
        int sessionId = MusicPlaybackService.getAudioSessionId();
        if (sessionId <= 0) {
            toast("Putar lagu terlebih dahulu untuk mengaktifkan equalizer.");
            return;
        }
        try {
            if (equalizer != null) equalizer.release();
            equalizer = new Equalizer(0, sessionId);
            equalizer.setEnabled(true);
            LinearLayout controls = column();
            controls.setPadding(dp(12), dp(10), dp(12), dp(10));
            short[] range = equalizer.getBandLevelRange();
            short bands = equalizer.getNumberOfBands();
            for (short band = 0; band < bands; band++) {
                int center = equalizer.getCenterFreq(band);
                TextView name = text(String.format(Locale.US, "%.1f kHz", center / 1000000f), 11, TEXT, true);
                controls.addView(name);
                SeekBar slider = new SeekBar(this);
                slider.setMax(range[1] - range[0]);
                slider.setProgress(equalizer.getBandLevel(band) - range[0]);
                slider.setProgressTintList(android.content.res.ColorStateList.valueOf(ACCENT));
                slider.setThumbTintList(android.content.res.ColorStateList.valueOf(ACCENT));
                final short selectedBand = band;
                slider.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
                    @Override public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                        if (fromUser && equalizer != null) {
                            try { equalizer.setBandLevel(selectedBand, (short) (range[0] + progress)); }
                            catch (Exception ignored) {}
                        }
                    }
                    @Override public void onStartTrackingTouch(SeekBar seekBar) {}
                    @Override public void onStopTrackingTouch(SeekBar seekBar) {}
                });
                controls.addView(slider);
            }
            ScrollView scrollEq = new ScrollView(this);
            scrollEq.addView(controls);
            new AlertDialog.Builder(this).setTitle("Audio Equalizer")
                    .setView(scrollEq).setPositiveButton("Selesai", null).show();
        } catch (Exception e) {
            toast("Equalizer tidak didukung oleh perangkat ini.");
        }
    }

    private void loadStore() {
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        amoledTheme = prefs.getBoolean("amoled_theme", false);
        animationsEnabled = prefs.getBoolean("animations_enabled", true);
        try {
            JSONObject root = new JSONObject(prefs.getString("store", "{}"));
            JSONArray tracks = root.optJSONArray("library");
            if (tracks != null) for (int i = 0; i < tracks.length(); i++) {
                MusicTrack t = MusicTrack.fromJson(tracks.optJSONObject(i));
                if (t != null) { library.add(t); trackIndex.put(t.key(), t); }
            }
            JSONArray liked = root.optJSONArray("favorites");
            if (liked != null) for (int i = 0; i < liked.length(); i++) favorites.add(liked.optString(i));
            JSONArray recent = root.optJSONArray("history");
            if (recent != null) for (int i = 0; i < recent.length(); i++) {
                MusicTrack t = MusicTrack.fromJson(recent.optJSONObject(i));
                if (t != null) { history.add(t); trackIndex.put(t.key(), t); }
            }
            JSONObject lists = root.optJSONObject("playlists");
            if (lists != null) {
                JSONArray names = lists.names();
                if (names != null) for (int i = 0; i < names.length(); i++) {
                    String name = names.optString(i);
                    JSONArray ids = lists.optJSONArray(name);
                    ArrayList<String> values = new ArrayList<>();
                    if (ids != null) for (int j = 0; j < ids.length(); j++) values.add(ids.optString(j));
                    playlists.put(name, values);
                }
            }
        } catch (Exception ignored) {}
    }

    private void persistStore() {
        try {
            JSONObject root = new JSONObject();
            JSONArray tracks = new JSONArray();
            for (MusicTrack t : library) tracks.put(t.toJson());
            JSONArray liked = new JSONArray();
            for (String id : favorites) liked.put(id);
            JSONArray recent = new JSONArray();
            for (MusicTrack t : history) recent.put(t.toJson());
            JSONObject lists = new JSONObject();
            for (Map.Entry<String, ArrayList<String>> entry : playlists.entrySet()) {
                JSONArray ids = new JSONArray();
                for (String id : entry.getValue()) ids.put(id);
                lists.put(entry.getKey(), ids);
            }
            root.put("library", tracks);
            root.put("favorites", liked);
            root.put("history", recent);
            root.put("playlists", lists);
            getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("store", root.toString()).apply();
        } catch (Exception ignored) {}
    }

    private void loadArtwork(ImageView target, String address) {
        target.setBackground(gradient(Color.rgb(60, 85, 139), Color.rgb(20, 29, 48), 16));
        target.setImageDrawable(null);
        if (address == null || address.isEmpty() || activityDestroyed || artworkIo.isShutdown()) return;

        Bitmap cached = artworkCache.get(address);
        if (cached != null) {
            target.setImageBitmap(cached);
            return;
        }

        try {
            artworkIo.execute(() -> {
                if (activityDestroyed || isFinishing()) return;
                Bitmap bitmap = null;
                HttpURLConnection connection = null;
                try {
                    Uri uri = Uri.parse(address);
                    if ("file".equalsIgnoreCase(uri.getScheme())) {
                        bitmap = BitmapFactory.decodeFile(uri.getPath());
                    } else if ("content".equalsIgnoreCase(uri.getScheme())) {
                        try (InputStream in = getContentResolver().openInputStream(uri)) {
                            if (in != null) bitmap = BitmapFactory.decodeStream(in);
                        }
                    } else {
                        connection = (HttpURLConnection) new URL(address).openConnection();
                        connection.setConnectTimeout(8000);
                        connection.setReadTimeout(10000);
                        connection.setInstanceFollowRedirects(true);
                        connection.setRequestProperty("User-Agent",
                                "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36 ARYANZZMusic/2.0");
                        connection.setRequestProperty("Accept",
                                "image/webp,image/png,image/jpeg,image/*,*/*;q=0.8");
                        int status = connection.getResponseCode();
                        if (status >= 200 && status < 300) {
                            try (InputStream in = connection.getInputStream()) {
                                bitmap = BitmapFactory.decodeStream(in);
                            }
                        } else {
                            Log.w(TAG, "Artwork request returned HTTP " + status + " for " + safeArtworkHost(address));
                        }
                    }
                } catch (Exception error) {
                    Log.w(TAG, "Artwork load failed for " + safeArtworkHost(address), error);
                } finally {
                    if (connection != null) connection.disconnect();
                }

                Bitmap result = bitmap;
                if (result != null && !activityDestroyed) {
                    artworkCache.put(address, result);
                    main.post(() -> {
                        if (!activityDestroyed && !isFinishing()) target.setImageBitmap(result);
                    });
                }
            });
        } catch (java.util.concurrent.RejectedExecutionException ignored) {
            // The activity may be shutting down while an old render callback arrives.
        }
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
        image.setBackground(gradient(Color.rgb(60, 85, 139), Color.rgb(20, 29, 48), 14));
        image.setScaleType(ImageView.ScaleType.CENTER_CROP);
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

    private LinearLayout discoveryTile(String glyph, String title, String subtitle, Runnable action) {
        LinearLayout tile = column();
        tile.setGravity(Gravity.CENTER_VERTICAL);
        tile.setPadding(dp(15), dp(13), dp(13), dp(13));
        tile.setBackground(glassCard(Color.argb(224, 25, 44, 68),
                Color.argb(210, 10, 18, 32), Color.argb(82, 96, 222, 216), 18));
        tile.setElevation(dp(2));
        tile.addView(text(glyph, 21, ACCENT, true));
        TextView name = text(title, 15, TEXT, true);
        name.setPadding(0, dp(4), 0, dp(1));
        tile.addView(name);
        if (subtitle != null && !subtitle.trim().isEmpty()) {
            tile.addView(text(subtitle, 10, MUTED, false));
        }
        tile.setContentDescription(title + (subtitle == null || subtitle.trim().isEmpty()
                ? "" : ". " + subtitle));
        tile.setFocusable(true);
        tile.setOnClickListener(v -> {
            if (!animationsEnabled) { action.run(); return; }
            v.animate().scaleX(0.985f).scaleY(0.985f).setDuration(75L).withEndAction(() -> {
                v.animate().scaleX(1f).scaleY(1f).setDuration(120L).start();
                action.run();
            }).start();
        });
        if (animationsEnabled) {
            tile.setAlpha(0f);
            tile.setTranslationY(dp(8));
            tile.animate().alpha(1f).translationY(0f).setStartDelay(35L).setDuration(220L).start();
        }
        return tile;
    }

    private TextView serifText(String value, int size, int color, boolean bold) {
        TextView v = text(value, size, color, bold);
        v.setTypeface(Typeface.create("sans-serif", bold ? Typeface.BOLD : Typeface.NORMAL));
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
        d.setStroke(dp(1), Color.argb(48, 210, 230, 255));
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
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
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
        if ("now".equals(page)) showPage("home");
        else if ("search".equals(page) && !selectedCollectionTitle.isEmpty()) {
            selectedCollectionTitle = "";
            collectionTracks.clear();
            showPage("search");
        } else if ("playlists".equals(page) && selectedPlaylist != null) {
            selectedPlaylist = null;
            showPage("playlists");
        } else if (!"home".equals(page)) showPage("home");
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        activityDestroyed = true;
        stopPlaybackAnimations();
        nowPlayingArtwork = null;
        visualizerAnimations.clear();
        searchGeneration++;
        cancelSearchTasks();
        main.removeCallbacks(progressTick);
        if (controller != null) controller.removeListener(playerListener);
        if (controllerFuture != null) MediaController.releaseFuture(controllerFuture);
        if (recommendationTask != null) recommendationTask.cancel(true);
        recommendationsLoading = false;
        if (equalizer != null) {
            try { equalizer.release(); } catch (Exception ignored) {}
            equalizer = null;
        }
        io.shutdownNow();
        searchIo.shutdownNow();
        artworkIo.shutdownNow();
        localAudioIo.shutdownNow();
        super.onDestroy();
    }
}
