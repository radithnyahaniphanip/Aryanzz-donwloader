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
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

public final class MainActivity extends ComponentActivity {
    private static final int BG = Color.rgb(3, 7, 5);
    private static final int PANEL = Color.rgb(11, 20, 15);
    private static final int PANEL_ALT = Color.rgb(18, 31, 23);
    private static final int TEXT = Color.rgb(240, 255, 246);
    private static final int MUTED = Color.rgb(151, 178, 159);
    private static final int ACCENT = Color.rgb(45, 255, 143);
    private static final int LINE = Color.rgb(38, 76, 54);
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
    private final List<MusicTrack> djMixes = new ArrayList<>();
    private final List<MusicTrack> recommendations = new ArrayList<>();
    private final List<MusicTrack> searchResults = new ArrayList<>();
    private final List<MusicTrack> collectionTracks = new ArrayList<>();
    private final List<MusicCollection> collectionResults = new ArrayList<>();
    private final List<MusicTrack> history = new ArrayList<>();
    private final Map<String, MusicTrack> trackIndex = new HashMap<>();
    private final Set<String> favorites = new HashSet<>();
    private final Set<String> playbackFallbackAttempted = new HashSet<>();
    private final LinkedHashMap<String, ArrayList<String>> playlists = new LinkedHashMap<>();

    private LinearLayout root, pageHost, miniPlayer, bottomNav;
    private ScrollView scroll;
    private TextView miniTitle, miniArtist, miniPlay;
    private ImageView miniArtView;
    private String miniArtworkKey = "";
    private String page = "home";
    private String searchQuery = "";
    private String openverseSourceFilter = "";
    private String selectedCollectionTitle = "";
    private String libraryFilter = "all";
    private int searchGeneration = 0;
    private View searchResultsAnchor;
    private boolean searchResultsAutoScrolled = false;
    private boolean trendingLoadComplete = false;
    private boolean djMixesLoadComplete = false;
    private boolean searchLoading = false;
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

    private final Player.Listener playerListener = new Player.Listener() {
        @Override
        public void onMediaItemTransition(MediaItem item, int reason) {
            if (item != null) {
                MusicTrack match = trackIndex.get(item.mediaId);
                if (match != null) {
                    currentTrack = match;
                    addHistory(match);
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
            updateMiniPlayer();
            updateNowPlayingProgress();
        }

        @Override
        public void onPlayerError(PlaybackException error) {
            handlePlaybackFallback(error);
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
        root.setBackground(gradient(BG, Color.rgb(6, 14, 9), 0));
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
        header.setBackground(glassCard(Color.argb(190, 13, 27, 19), Color.argb(150, 5, 12, 8), Color.argb(65, 75, 255, 155), 18));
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
                Color.argb(222, 16, 33, 23), Color.argb(218, 6, 13, 9),
                Color.argb(100, 55, 245, 145), 17));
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
                Color.argb(238, 10, 23, 15), Color.argb(232, 5, 11, 8),
                Color.argb(90, 50, 170, 100), 19));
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
        pageHost.animate().cancel();
        pageHost.setAlpha(0.94f);
        pageHost.setTranslationY(dp(8));
        pageHost.animate().alpha(1f).translationY(0f)
                .setDuration(220L).setInterpolator(new LinearInterpolator()).start();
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
        searchGeneration++;
        for (Future<?> task : searchTasks) {
            if (task != null) task.cancel(true);
        }
        searchTasks.clear();
    }

    private LinearLayout buildHomePage() {
        LinearLayout pageView = column();

        LinearLayout hero = column();
        hero.setPadding(dp(19), dp(18), dp(19), dp(18));
        GradientDrawable heroBackground = glassCard(
                Color.argb(232, 16, 39, 24), Color.argb(218, 6, 12, 8),
                Color.argb(115, 50, 255, 145), 23);
        hero.setBackground(heroBackground);
        TextView headline = serifText("Dengarkan musik.", 27, TEXT, true);
        headline.setPadding(0, dp(2), 0, dp(2));
        hero.addView(headline);
        TextView heroSubtitle = text("Audio langsung · DJ & remix · pemutar native ARYANZZ", 12, MUTED, false);
        heroSubtitle.setPadding(0, dp(4), 0, 0);
        hero.addView(heroSubtitle);
        pageView.addView(hero);

        LinearLayout actions = row();
        TextView addMp3 = pill("＋ Tambah musik", ACCENT, Color.rgb(3, 7, 5));
        TextView addUrl = pill("URL", PANEL, TEXT);
        addUrl.setBackground(outlined(PANEL, LINE, 16));
        addUrl.setContentDescription("Tambah streaming URL");
        addUrl.setFocusable(true);
        actions.addView(addMp3, new LinearLayout.LayoutParams(0, dp(49), 1));
        LinearLayout.LayoutParams urlParams = new LinearLayout.LayoutParams(0, dp(49), 1);
        urlParams.setMargins(dp(9), 0, 0, 0);
        actions.addView(addUrl, urlParams);
        LinearLayout.LayoutParams actionParams = new LinearLayout.LayoutParams(-1, -2);
        actionParams.setMargins(0, dp(17), 0, dp(3));
        pageView.addView(actions, actionParams);
        addMp3.setOnClickListener(v -> openAudioPicker());
        addUrl.setOnClickListener(v -> showAddStreamDialog());

        TextView genreHeading = serifText("Genre cepat", 21, TEXT, true);
        genreHeading.setPadding(0, dp(20), 0, dp(6));
        pageView.addView(genreHeading);
        HorizontalScrollView genreScroll = new HorizontalScrollView(this);
        genreScroll.setHorizontalScrollBarEnabled(false);
        LinearLayout genreChips = row();
        String[][] genres = {
                {"DJ Remix", "DJ remix"},
                {"DJ Set", "DJ set"},
                {"Dangdut Remix", "dangdut remix"},
                {"Koplo", "dangdut koplo"},
                {"EDM", "electronic dance music"},
                {"House", "house DJ mix"},
                {"Techno", "techno DJ mix"},
                {"Trance", "trance DJ mix"},
                {"Breakbeat", "breakbeat DJ mix"},
                {"Funkot", "funkot remix"},
                {"Bass Boosted", "bass boosted DJ remix"},
                {"Nightcore", "nightcore remix"},
                {"Slowed + Reverb", "slowed reverb remix"},
                {"Mashup", "DJ mashup"}
        };
        for (String[] genre : genres) {
            TextView chip = pill(genre[0], PANEL, TEXT);
            chip.setBackground(outlined(PANEL, LINE, 15));
            chip.setContentDescription("Cari genre " + genre[0]);
            LinearLayout.LayoutParams chipParams = new LinearLayout.LayoutParams(-2, dp(40));
            chipParams.setMargins(0, 0, dp(8), 0);
            genreChips.addView(chip, chipParams);
            chip.setOnClickListener(v -> searchPreset(genre[1]));
        }
        genreScroll.addView(genreChips);
        LinearLayout.LayoutParams genreParams = new LinearLayout.LayoutParams(-1, -2);
        genreParams.setMargins(0, dp(7), 0, 0);
        pageView.addView(genreScroll, genreParams);

        List<MusicTrack> recentPlayable = new ArrayList<>();
        for (MusicTrack track : library) {
            if (isNativePlayableTrack(track)) recentPlayable.add(track);
        }
        if (!recentPlayable.isEmpty()) {
            TextView libraryHeading = serifText("Baru ditambahkan", 22, TEXT, true);
            libraryHeading.setPadding(0, dp(20), 0, dp(6));
            pageView.addView(libraryHeading);
            addTrackRows(pageView, recentPlayable, Math.min(4, recentPlayable.size()));
        }

        addPersonalRecommendations(pageView);

        TextView trendingHeading = serifText("Populer · Bisa diputar langsung", 21, TEXT, true);
        trendingHeading.setPadding(0, dp(20), 0, dp(6));
        pageView.addView(trendingHeading);
        if (trending.isEmpty()) {
            pageView.addView(emptyCard(trendingLoadComplete ? "Musik populer belum tersedia." : "Memuat musik…"));
            if (trendingLoadComplete) {
                TextView retry = pill("↻  Coba lagi", PANEL, TEXT);
                retry.setBackground(outlined(PANEL, LINE, 15));
                LinearLayout.LayoutParams retryParams = new LinearLayout.LayoutParams(-1, dp(43));
                retryParams.setMargins(0, dp(8), 0, 0);
                pageView.addView(retry, retryParams);
                retry.setOnClickListener(v -> {
                    loadTrending();
                    showPage("home");
                });
            }
        } else {
            addTrackShelf(pageView, new ArrayList<>(trending));
        }

        TextView djHeading = serifText("DJ & Remix", 22, TEXT, true);
        djHeading.setPadding(0, dp(20), 0, dp(6));
        pageView.addView(djHeading);
        if (djMixes.isEmpty()) {
            pageView.addView(emptyCard(djMixesLoadComplete
                    ? "Belum ada DJ mix dengan audio langsung yang tersedia."
                    : "Memuat DJ mix dan remix…"));
        } else {
            addTrackShelf(pageView, new ArrayList<>(djMixes));
        }

        TextView discoverHeading = serifText("Jelajahi", 22, TEXT, true);
        discoverHeading.setPadding(0, dp(20), 0, dp(6));
        pageView.addView(discoverHeading);

        LinearLayout bento = row();
        LinearLayout searchTile = discoveryTile("⌕", "Cari musik", "",
                () -> showPage("search"));
        LinearLayout sideTiles = column();
        LinearLayout favoriteTile = discoveryTile("♡", "Favorit", "", () -> {
            libraryFilter = "favorites";
            showPage("library");
        });
        LinearLayout playlistTile = discoveryTile("♫", "Playlist", "",
                () -> showPage("playlists"));
        sideTiles.addView(favoriteTile, new LinearLayout.LayoutParams(-1, 0, 1f));
        LinearLayout.LayoutParams playlistParams = new LinearLayout.LayoutParams(-1, 0, 1f);
        playlistParams.setMargins(0, dp(10), 0, 0);
        sideTiles.addView(playlistTile, playlistParams);

        bento.addView(searchTile, new LinearLayout.LayoutParams(0, dp(210), 1.15f));
        LinearLayout.LayoutParams sideParams = new LinearLayout.LayoutParams(0, dp(210), 1f);
        sideParams.setMargins(dp(10), 0, 0, 0);
        bento.addView(sideTiles, sideParams);
        LinearLayout.LayoutParams bentoParams = new LinearLayout.LayoutParams(-1, -2);
        bentoParams.setMargins(0, dp(12), 0, 0);
        pageView.addView(bento, bentoParams);

        LinearLayout chartsTile = discoveryTile("◉", "Charts Indonesia", "Shazam Top 200", () -> loadShazamCharts());
        LinearLayout.LayoutParams chartsParams = new LinearLayout.LayoutParams(-1, dp(88));
        chartsParams.setMargins(0, dp(10), 0, 0);
        pageView.addView(chartsTile, chartsParams);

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
                    if ("home".equals(page)) refreshCurrentPagePreservingScroll();
                });
            });
        } catch (java.util.concurrent.RejectedExecutionException rejected) {
            recommendationsLoading = false;
            Log.w(TAG, "Recommendation request skipped because the activity is shutting down.", rejected);
        }
    }

    private void addExternalProviderSearch(LinearLayout target) {
        String query = searchQuery == null ? "" : searchQuery.trim();
        if (query.isEmpty()) return;

        TextView heading = text("Platform", 11, MUTED, true);
        heading.setPadding(0, dp(14), 0, dp(6));
        target.addView(heading);

        String[][] providers = {
                {"YouTube", "https://www.youtube.com/results?search_query=", ""},
                {"YouTube Music", "https://music.youtube.com/search?q=", ""},
                {"TikTok", "https://www.tiktok.com/search?q=", ""},
                {"Spotify", "https://open.spotify.com/search/", ""},
                {"Apple Music", "https://music.apple.com/us/search?term=", ""},
                {"SoundCloud", "https://soundcloud.com/search/sounds?q=", ""},
                {"Deezer", "https://www.deezer.com/search/", ""},
                {"Bandcamp", "https://bandcamp.com/search?q=", ""},
                {"Audiomack", "https://audiomack.com/search?q=", ""},
                {"Mixcloud", "https://www.mixcloud.com/search/?q=", ""},
                {"Audius", "https://audius.co/search?q=", ""},
                {"JOOX", "https://www.joox.com/id/search?query=", ""},
                {"Genius", "https://genius.com/search?q=", ""},
                {"Last.fm", "https://www.last.fm/search?q=", ""},
                {"Amazon Music", "https://music.amazon.com/search/", ""},
                {"TIDAL", "https://tidal.com/search?q=", ""},
                {"Shazam", "https://www.shazam.com/search/", ""},
                {"Internet Archive", "https://archive.org/search?query=", "%20AND%20mediatype%3Aaudio"},
                {"Jamendo", "https://www.jamendo.com/search?q=", ""},
                {"Pixabay Music", "https://pixabay.com/music/search/", "/"},
                {"Free Music Archive", "https://freemusicarchive.org/search/?quicksearch=", ""},
                {"Wikimedia Commons", "https://commons.wikimedia.org/w/index.php?search=", ""},
                {"Openverse", "https://openverse.org/search/?q=", ""}
        };

        HorizontalScrollView horizontal = new HorizontalScrollView(this);
        horizontal.setHorizontalScrollBarEnabled(false);
        LinearLayout chips = row();
        String encoded = Uri.encode(query);
        int visibleProviderCount = Math.min(6, providers.length);
        for (int i = 0; i < visibleProviderCount; i++) {
            String[] provider = providers[i];
            TextView chip = pill(provider[0], PANEL, TEXT);
            chip.setBackground(outlined(PANEL, LINE, 15));
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-2, dp(38));
            params.setMargins(0, 0, dp(7), 0);
            chips.addView(chip, params);
            chip.setOnClickListener(v -> openProviderInApp(
                    provider[1] + encoded + provider[2], provider[0]));
        }
        if (providers.length > visibleProviderCount) {
            TextView more = pill("Lainnya", PANEL, TEXT);
            more.setBackground(outlined(PANEL, LINE, 15));
            LinearLayout.LayoutParams moreParams = new LinearLayout.LayoutParams(-2, dp(38));
            moreParams.setMargins(0, 0, dp(7), 0);
            chips.addView(more, moreParams);
            String[] providerNames = new String[providers.length];
            for (int i = 0; i < providers.length; i++) providerNames[i] = providers[i][0];
            more.setOnClickListener(v -> new AlertDialog.Builder(this)
                    .setTitle("Cari di platform")
                    .setItems(providerNames, (dialog, which) -> {
                        String[] provider = providers[which];
                        openProviderInApp(provider[1] + encoded + provider[2], provider[0]);
                    }).show());
        }
        horizontal.addView(chips);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.setMargins(0, dp(8), 0, dp(5));
        target.addView(horizontal, params);
    }

    private LinearLayout buildSearchPage() {
        LinearLayout view = column();
        view.addView(serifText("Cari", 28, TEXT, true));

        LinearLayout searchRow = row();
        EditText query = field("Cari lagu atau artis…");
        query.setSingleLine(true);
        query.setText(searchQuery);
        query.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        query.setInputType(InputType.TYPE_CLASS_TEXT);
        searchRow.addView(query, new LinearLayout.LayoutParams(0, dp(51), 1));
        TextView search = pill("⌕", ACCENT, Color.rgb(3, 7, 5));
        search.setContentDescription("Jalankan pencarian musik");
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(dp(54), dp(51));
        sp.setMargins(dp(8), 0, 0, 0);
        searchRow.addView(search, sp);
        LinearLayout.LayoutParams srp = new LinearLayout.LayoutParams(-1, -2);
        srp.setMargins(0, dp(10), 0, dp(14));
        view.addView(searchRow, srp);

        Runnable runSearch = () -> {
            searchQuery = query.getText().toString().trim();
            if (!searchQuery.isEmpty()) searchAllSources(searchQuery);
            else {
                cancelSearchTasks();
                searchLoading = false;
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
            if (collectionTracks.isEmpty()) view.addView(emptyCard("Belum ada lagu yang dapat ditampilkan dari koleksi ini."));
            else addTrackRows(view, collectionTracks, collectionTracks.size());
            return view;
        }

        addSearchGenreChips(view);
        if (searchQuery.isEmpty()) {
            view.addView(emptyCard("Pilih genre di atas atau cari judul lagu, artis, DJ, atau remix."));
            return view;
        }
        addOpenverseSourceFilters(view);
        addExternalProviderSearch(view);

        view.addView(serifText("Di perangkat", 20, TEXT, true));
        List<MusicTrack> localMatches = filterLocal(searchQuery);
        if (localMatches.isEmpty()) view.addView(emptyCard("Belum ada lagu lokal yang cocok."));
        else addTrackRows(view, localMatches, localMatches.size());

        TextView onlineHeading = serifText("Hasil dari katalog musik", 19, TEXT, true);
        searchResultsAnchor = onlineHeading;
        onlineHeading.setPadding(0, dp(20), 0, dp(2));
        view.addView(onlineHeading);
        if (searchResults.isEmpty()) {
            view.addView(emptyCard(searchLoading
                    ? "Mencari audio langsung dari beberapa katalog…"
                    : "Cari judul lagu, DJ mix, remix, artis, atau genre."));
        } else {
            addTrackRows(view, searchResults, searchResults.size());
        }

        TextView collectionHeading = serifText("Album & playlist", 20, TEXT, true);
        collectionHeading.setPadding(0, dp(20), 0, dp(2));
        view.addView(collectionHeading);
        if (collectionResults.isEmpty()) {
            view.addView(emptyCard("Album, artis, dan playlist YouTube Music akan muncul di sini."));
        } else {
            addCollectionRows(view, collectionResults, collectionResults.size());
        }

        return view;
    }

    private void addSearchGenreChips(LinearLayout target) {
        TextView label = text("Genre & DJ", 12, MUTED, true);
        label.setPadding(0, dp(13), 0, dp(7));
        target.addView(label);
        HorizontalScrollView horizontal = new HorizontalScrollView(this);
        horizontal.setHorizontalScrollBarEnabled(false);
        LinearLayout chips = row();
        String[][] genres = {
                {"DJ Remix", "DJ remix"},
                {"DJ Set", "DJ set"},
                {"Dangdut Remix", "dangdut remix"},
                {"Koplo", "dangdut koplo"},
                {"EDM", "electronic dance music"},
                {"House", "house DJ mix"},
                {"Techno", "techno DJ mix"},
                {"Trance", "trance DJ mix"},
                {"Breakbeat", "breakbeat DJ mix"},
                {"Funkot", "funkot remix"},
                {"Bass Boosted", "bass boosted DJ remix"},
                {"Nightcore", "nightcore remix"},
                {"Slowed + Reverb", "slowed reverb remix"},
                {"Mashup", "DJ mashup"}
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
    }

    private void searchPreset(String query) {
        if (query == null || query.trim().isEmpty()) return;
        searchQuery = query.trim();
        openverseSourceFilter = "";
        showPage("search");
        searchAllSources(searchQuery);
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
            TextView chip = pill(filter[0], selected ? ACCENT : PANEL,
                    selected ? Color.rgb(3, 7, 5) : TEXT);
            chip.setBackground(rounded(selected ? ACCENT : PANEL, 16));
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
        view.addView(serifText("Pustaka", 28, TEXT, true));

        LinearLayout actions = row();
        TextView addMp3 = pill("＋ Tambah musik", ACCENT, Color.rgb(3, 7, 5));
        TextView addUrl = pill("URL", PANEL, TEXT);
        addUrl.setBackground(outlined(PANEL, LINE, 16));
        addUrl.setContentDescription("Tambah streaming URL");
        addUrl.setFocusable(true);
        actions.addView(addMp3, new LinearLayout.LayoutParams(0, dp(48), 1));
        LinearLayout.LayoutParams urlParams = new LinearLayout.LayoutParams(0, dp(48), 1);
        urlParams.setMargins(dp(9), 0, 0, 0);
        actions.addView(addUrl, urlParams);
        LinearLayout.LayoutParams actionParams = new LinearLayout.LayoutParams(-1, -2);
        actionParams.setMargins(0, dp(17), 0, dp(15));
        view.addView(actions, actionParams);
        addMp3.setOnClickListener(v -> openAudioPicker());
        addUrl.setOnClickListener(v -> showAddStreamDialog());

        LinearLayout filters = row();
        TextView all = pill("Semua", "all".equals(libraryFilter) ? ACCENT : PANEL,
                "all".equals(libraryFilter) ? Color.rgb(3, 7, 5) : TEXT);
        TextView liked = pill("♡ Favorit", "favorites".equals(libraryFilter) ? ACCENT : PANEL,
                "favorites".equals(libraryFilter) ? Color.rgb(3, 7, 5) : TEXT);
        filters.addView(all, new LinearLayout.LayoutParams(0, dp(41), 1));
        LinearLayout.LayoutParams likedParams = new LinearLayout.LayoutParams(0, dp(41), 1);
        likedParams.setMargins(dp(8), 0, 0, 0);
        filters.addView(liked, likedParams);
        LinearLayout.LayoutParams filterParams = new LinearLayout.LayoutParams(-1, -2);
        filterParams.setMargins(0, 0, 0, dp(14));
        view.addView(filters, filterParams);
        all.setOnClickListener(v -> { libraryFilter = "all"; showPage("library"); });
        liked.setOnClickListener(v -> { libraryFilter = "favorites"; showPage("library"); });

        TextView playlistButton = text("♫  Playlist saya   ›", 13, ACCENT, true);
        playlistButton.setPadding(dp(2), dp(8), dp(2), dp(12));
        view.addView(playlistButton);
        playlistButton.setOnClickListener(v -> showPage("playlists"));

        List<MusicTrack> list = new ArrayList<>();
        for (MusicTrack t : library) {
            if (isNativePlayableTrack(t)
                    && ("all".equals(libraryFilter) || favorites.contains(t.key()))) list.add(t);
        }
        if (list.isEmpty()) {
            view.addView(emptyCard("Pustaka masih kosong."));
        } else {
            addTrackRows(view, list, list.size());
        }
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
                if (isNativePlayableTrack(t)) tracks.add(t);
            }
            if (tracks.isEmpty()) view.addView(emptyCard("Playlist ini belum memiliki lagu."));
            else addTrackRows(view, tracks, tracks.size());
            return view;
        }

        TextView create = pill("＋ Buat playlist", ACCENT, Color.rgb(3, 7, 5));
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
            int playableCount = 0;
            for (String id : entry.getValue()) {
                if (isNativePlayableTrack(trackIndex.get(id))) playableCount++;
            }
            meta.addView(text(playableCount + " lagu", 11, MUTED, false));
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
        view.addView(serifText("Pengaturan", 28, TEXT, true));
        addProfileAction(view, "◐", "Tampilan", "OLED Black · Emerald Neon", () ->
                toast("Tema OLED Emerald aktif."));
        addProfileAction(view, "♫", "Audio", "Equalizer dan suara", this::showEqualizer);
        addProfileAction(view, "▣", "Penyimpanan", library.size() + " lagu", () ->
                toast(library.size() + " lagu di pustaka."));
        addProfileAction(view, "♧", "Privasi", "Pengaturan data", () ->
                new AlertDialog.Builder(this).setTitle("Privasi")
                        .setMessage("Audio lokal tetap berada di perangkat. ARYANZZ Music tidak meminta akses kontak, kamera, mikrofon, atau lokasi.")
                        .setPositiveButton("Tutup", null).show());
        addProfileAction(view, "♫", "Lirik", "Cari lirik", this::showLyrics);
        addProfileAction(view, "◈", "Tentang", "ARYANZZ Music", () ->
                new AlertDialog.Builder(this).setTitle("ARYANZZ Music")
                        .setMessage("ARYANZZ Music menggabungkan katalog musik, audio berlisensi terbuka, dan file musik pribadi. Pemutaran musik komersial mengikuti ketentuan layanan sumbernya.")
                        .setPositiveButton("Tutup", null).show());
        return view;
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
                Color.argb(225, 22, 58, 35), Color.argb(224, 5, 11, 8),
                Color.argb(130, 70, 255, 155), 28);
        artFrame.setBackground(artBackground);
        ImageView art = new ImageView(this);
        art.setScaleType(ImageView.ScaleType.CENTER_CROP);
        GradientDrawable vinylMask = new GradientDrawable();
        vinylMask.setShape(GradientDrawable.OVAL);
        vinylMask.setColor(PANEL);
        art.setBackground(vinylMask);
        art.setClipToOutline(true);
        nowPlayingArtwork = art;
        FrameLayout.LayoutParams artParams = new FrameLayout.LayoutParams(
                dp(artworkSize), dp(artworkSize), Gravity.CENTER);
        artFrame.addView(art, artParams);
        LinearLayout.LayoutParams afp = new LinearLayout.LayoutParams(-1, dp(artworkSize + 28));
        afp.setMargins(0, dp(12), 0, dp(15));
        view.addView(artFrame, afp);
        loadArtwork(art, currentTrack);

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
        nowPlayButton = text("▶", 27, Color.rgb(3, 7, 5), true);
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
        TextView source = pill("ⓘ", PANEL, TEXT);
        TextView moreOptions = pill("⋯", PANEL, TEXT);
        for (TextView action : new TextView[]{lyrics, favorite, add, source, moreOptions}) {
            action.setTextSize(17);
            action.setBackground(outlined(PANEL, LINE, 15));
            action.setContentDescription(action == lyrics ? "Lirik"
                    : action == favorite ? "Favorit"
                    : action == add ? "Tambah ke playlist"
                    : action == source ? "Info sumber" : "Kontrol lainnya");
            LinearLayout.LayoutParams actionParams = new LinearLayout.LayoutParams(0, dp(44), 1);
            actionParams.setMargins(dp(4), 0, dp(4), 0);
            more.addView(action, actionParams);
        }
        LinearLayout.LayoutParams moreParams = new LinearLayout.LayoutParams(-1, -2);
        moreParams.setMargins(0, dp(9), 0, 0);
        view.addView(more, moreParams);
        lyrics.setOnClickListener(v -> showLyrics());
        favorite.setOnClickListener(v -> { toggleFavorite(currentTrack); showPage("now"); });
        add.setOnClickListener(v -> showAddToPlaylistDialog(currentTrack));
        source.setOnClickListener(v -> showTrackSourceInfo(currentTrack));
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

    private void addTrackShelf(LinearLayout target, List<MusicTrack> tracks) {
        HorizontalScrollView shelf = new HorizontalScrollView(this);
        shelf.setHorizontalScrollBarEnabled(false);
        LinearLayout cards = row();
        List<MusicTrack> queue = new ArrayList<>(tracks);
        for (MusicTrack track : queue) {
            if (isDisplayableTrack(track)) cards.addView(horizontalTrackCard(track, queue));
        }
        shelf.addView(cards);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.setMargins(0, dp(11), 0, 0);
        target.addView(shelf, params);
    }

    private LinearLayout horizontalTrackCard(MusicTrack track, List<MusicTrack> queue) {
        LinearLayout card = column();
        card.setPadding(dp(9), dp(9), dp(9), dp(9));
        card.setBackground(outlined(PANEL, LINE, 16));
        ImageView art = coverView(126);
        art.setScaleType(ImageView.ScaleType.CENTER_CROP);
        card.addView(art);
        loadArtwork(art, track);
        TextView title = text(track.title, 12, TEXT, true);
        title.setMaxLines(2);
        title.setPadding(0, dp(7), 0, 0);
        card.addView(title);
        String details = track.artist;
        if (track.durationMs > 0) details += " · " + formatDuration(track.durationMs);
        details += " · " + sourceLabel(track.source);
        TextView artist = text(details, 10, MUTED, false);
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
        List<MusicTrack> queue = new ArrayList<>();
        for (MusicTrack track : tracks) {
            if (isDisplayableTrack(track)) queue.add(track);
        }
        for (int i = 0; i < Math.min(limit, queue.size()); i++) {
            MusicTrack track = queue.get(i);
            LinearLayout item = row();
            item.setGravity(Gravity.CENTER_VERTICAL);
            item.setPadding(dp(9), dp(8), dp(7), dp(8));
            item.setBackground(outlined(PANEL, LINE, 15));
            ImageView art = coverView(50);
            art.setScaleType(ImageView.ScaleType.CENTER_CROP);
            item.addView(art);
            loadArtwork(art, track);
            LinearLayout meta = column();
            meta.setPadding(dp(10), 0, dp(4), 0);
            TextView title = text(track.title, 12, TEXT, true);
            title.setMaxLines(1);
            String details = track.artist;
            if (track.durationMs > 0) details += " · " + formatDuration(track.durationMs);
            details += " · " + sourceLabel(track.source);
            TextView artist = text(details, 10, MUTED, false);
            artist.setMaxLines(1);
            meta.addView(title);
            meta.addView(artist);
            // Track rows stay minimal: artwork, title and artist. Source details live in the Info action.
            item.addView(meta, new LinearLayout.LayoutParams(0, -2, 1));
            TextView more = text("⋮", 22, MUTED, true);
            more.setGravity(Gravity.CENTER);
            item.addView(more, new LinearLayout.LayoutParams(dp(32), dp(42)));
            more.setOnClickListener(v -> showTrackActionsDialog(track));
            item.setOnClickListener(v -> handleTrackTap(track, queue));
            item.setContentDescription("Lagu: " + track.title + " · Artis: "
                    + track.artist + " · Sumber: " + sourceLabel(track.source));
            LinearLayout.LayoutParams ip = new LinearLayout.LayoutParams(-1, -2);
            ip.setMargins(0, dp(5), 0, 0);
            target.addView(item, ip);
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
        card.setPadding(dp(13), dp(13), dp(12), dp(13));
        card.setBackground(rounded(PANEL, 16));
        TextView glyph = text(icon, 22, ACCENT, true);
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

    private List<MusicTrack> filterLocal(String query) {
        List<MusicTrack> result = new ArrayList<>();
        String q = query == null ? "" : query.toLowerCase(Locale.ROOT);
        for (MusicTrack t : library) {
            if (!isNativePlayableTrack(t)) continue;
            if (q.isEmpty() || (t.title + " " + t.artist).toLowerCase(Locale.ROOT).contains(q)) result.add(t);
        }
        return result;
    }

    private boolean isNativePlayableTrack(MusicTrack track) {
        if (track == null) return false;
        String source = track.source == null ? "" : track.source;
        boolean supportedSource = "local".equals(source) || "url".equals(source)
                || "audius".equals(source) || "openverse".equals(source)
                || "internet_archive".equals(source) || "wikimedia_commons".equals(source);
        if (!supportedSource) return false;
        String address = track.playableUrl();
        if (address == null || address.trim().isEmpty()) return false;
        try {
            Uri uri = Uri.parse(address.trim());
            String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
            if ("local".equals(source)) return "content".equals(scheme) || "file".equals(scheme);
            return "https".equals(scheme) && uri.getHost() != null;
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean isDisplayableTrack(MusicTrack track) {
        if (isNativePlayableTrack(track)) return true;
        if (track == null) return false;
        if ("shazam_chart".equals(track.source)) return true;
        return InAppOfficialPlayerActivity.supportsTrack(track.source, track.sourceUrl, track.id);
    }

    private void handleTrackTap(MusicTrack track, List<MusicTrack> queue) {
        if (track == null) return;
        boolean enrichedChart = "apple_catalog".equals(track.source)
                && track.provider.startsWith("Shazam Charts Indonesia");
        if ("shazam_chart".equals(track.source) || enrichedChart) {
            resolveShazamChartTrack(track);
        } else if ("apple_catalog".equals(track.source)) {
            playAppleCatalogTrack(track);
        } else if (track.playableUrl().isEmpty()
                && InAppOfficialPlayerActivity.supportsTrack(track.source, track.sourceUrl, track.id)) {
            openOfficialPlayer(track);
        } else if (track.playableUrl().isEmpty()) {
            showTrackSourceInfo(track);
        } else {
            playTrack(track, queue);
        }
    }

    private void playAppleCatalogTrack(MusicTrack track) {
        if (track == null) return;
        if (InAppOfficialPlayerActivity.supportsTrack(track.source, track.sourceUrl, track.id)) {
            openOfficialPlayer(track);
        } else {
            showTrackSourceInfo(track);
        }
    }

    private void resolveShazamChartTrack(MusicTrack chartTrack) {
        if (chartTrack == null) return;
        toast("Mencari lagu dan sampul resmi…");
        io.execute(() -> {
            List<MusicTrack> matches = new ArrayList<>();
            MusicTrack selected = null;
            String query = chartTrack.title + " " + chartTrack.artist;
            try {
                List<MusicTrack> appleMatches = AppleMusicSource.search(query, 10);
                selected = findSameTitleAppleTrack(chartTrack, appleMatches);
            } catch (Exception error) {
                Log.w(TAG, "Apple Music artwork and catalogue lookup failed.", error);
            }
            if (selected == null && "apple_catalog".equals(chartTrack.source)
                    && !chartTrack.playableUrl().isEmpty()) {
                // Keep the exact chart entry for official-player resolution if detail lookup is unavailable.
                selected = chartTrack;
            }
            if (selected == null) {
                try {
                    matches.addAll(YouTubeMusicSource.searchSongs(query, 12));
                    selected = findSameTitleYouTubeTrack(chartTrack, matches);
                } catch (Exception error) {
                    Log.w(TAG, "YouTube Music chart match unavailable.", error);
                }
            }
            MusicTrack playable = selected;
            List<MusicTrack> queue = matches;
            main.post(() -> {
                if (playable != null) {
                    trackIndex.put(playable.key(), playable);
                    if (!playable.playableUrl().isEmpty()) {
                        handleTrackTap(playable, queue.isEmpty()
                                ? Collections.singletonList(playable) : queue);
                    } else if (InAppOfficialPlayerActivity.supportsTrack(
                            playable.source, playable.sourceUrl, playable.id)) {
                        openOfficialPlayer(playable);
                    } else {
                        showTrackSourceInfo(playable);
                    }
                } else {
                    toast("Lagu belum ditemukan. Coba cari judulnya di tab Cari.");
                }
            });
        });
    }

    private MusicTrack findSameTitleAppleTrack(MusicTrack original, List<MusicTrack> candidates) {
        if (original == null || candidates == null) return null;
        String wantedTitle = normalizeTrackTitle(original.title);
        String wantedArtist = normalizeTrackTitle(original.artist);
        if (wantedTitle.isEmpty() || wantedArtist.isEmpty()) return null;
        for (MusicTrack candidate : candidates) {
            if (candidate == null || !"apple_catalog".equals(candidate.source)) continue;
            if (!wantedTitle.equals(normalizeTrackTitle(candidate.title))) continue;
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

    private MusicTrack findSameTitleYouTubeTrack(MusicTrack original, List<MusicTrack> candidates) {
        if (original == null || candidates == null) return null;
        String wantedTitle = normalizeTrackTitle(original.title);
        String wantedArtist = normalizeTrackTitle(original.artist);
        for (MusicTrack candidate : candidates) {
            if (candidate == null || !"youtube_music".equals(candidate.source)) continue;
            if (!wantedTitle.equals(normalizeTrackTitle(candidate.title))) continue;
            String candidateArtist = normalizeTrackTitle(candidate.artist);
            if (!wantedArtist.isEmpty() && !candidateArtist.isEmpty()
                    && (candidateArtist.contains(wantedArtist) || wantedArtist.contains(candidateArtist))) {
                return candidate;
            }
        }
        return null;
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
                        ? "Shazam Charts"
                        : result.get(0).provider;
                showPage("search");
                if (result.isEmpty()) toast("Shazam Charts belum dapat dimuat. Coba lagi nanti.");
            });
        });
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

    private void openProviderInApp(String address, String provider) {
        if (!InAppOfficialPlayerActivity.isAllowedUrl(address)) {
            toast("Sumber tidak termasuk daftar layanan yang didukung.");
            return;
        }
        Intent intent = new Intent(this, InAppOfficialPlayerActivity.class);
        intent.putExtra(InAppOfficialPlayerActivity.EXTRA_URL, address);
        intent.putExtra(InAppOfficialPlayerActivity.EXTRA_TITLE, provider);
        intent.putExtra(InAppOfficialPlayerActivity.EXTRA_SUBTITLE, "");
        startActivity(intent);
    }

    private void openOfficialPlayer(MusicTrack track) {
        if (track == null) return;
        String address = InAppOfficialPlayerActivity.resolveTrackUrl(
                track.source, track.sourceUrl, track.id);
        if (address.isEmpty()) {
            toast("Pemutar resmi untuk lagu ini belum tersedia.");
            return;
        }
        Intent intent = new Intent(this, InAppOfficialPlayerActivity.class);
        intent.putExtra(InAppOfficialPlayerActivity.EXTRA_URL, address);
        intent.putExtra(InAppOfficialPlayerActivity.EXTRA_TITLE, track.title);
        intent.putExtra(InAppOfficialPlayerActivity.EXTRA_SUBTITLE, track.artist);
        startActivity(intent);
    }



    private void loadTrending() {
        trending.clear();
        djMixes.clear();
        trendingLoadComplete = false;
        djMixesLoadComplete = false;
        AtomicInteger completedTrendingSources = new AtomicInteger(0);
        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            try { result.addAll(YouTubeMusicSource.trending()); }
            catch (Exception error) {
                Log.w(TAG, "YouTube Music trending catalogue unavailable; trying popular search.", error);
            }
            if (result.isEmpty()) {
                try { result.addAll(YouTubeMusicSource.searchSongs("lagu populer Indonesia", 18)); }
                catch (Exception error) { Log.w(TAG, "YouTube Music popular-song fallback unavailable.", error); }
            }
            publishTrending(result, completedTrendingSources);
        });
        AtomicInteger completedDjSources = new AtomicInteger(0);

        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            try { result.addAll(fetchAudius("/tracks/trending?limit=30")); }
            catch (Exception error) { Log.w(TAG, "Audius trending audio unavailable.", error); }
            publishTrending(result, completedTrendingSources);
        });
        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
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
            publishTrending(result, completedTrendingSources);
        });
        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            try { result.addAll(fetchAudius("/tracks/search?query=DJ%20remix&limit=24&sort_method=relevant")); }
            catch (Exception error) { Log.w(TAG, "Audius DJ remix search unavailable.", error); }
            try { result.addAll(fetchAudius("/tracks/search?query=DJ%20mix&limit=24&sort_method=relevant")); }
            catch (Exception error) { Log.w(TAG, "Audius DJ mix search unavailable.", error); }
            publishDjMixes(result, completedDjSources);
        });
        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            try { result.addAll(OpenverseSource.search("DJ mix electronic dance remix", 18)); }
            catch (Exception error) { Log.w(TAG, "Openverse DJ/remix catalogue unavailable.", error); }
            publishDjMixes(result, completedDjSources);
        });
        io.execute(() -> {
            List<MusicTrack> result = new ArrayList<>();
            try { result.addAll(ArchiveSource.search("DJ mix", 10)); }
            catch (Exception error) { Log.w(TAG, "Internet Archive DJ mix search unavailable.", error); }
            try { result.addAll(WikimediaSource.search("electronic dance music", 8)); }
            catch (Exception error) { Log.w(TAG, "Wikimedia DJ mix search unavailable.", error); }
            publishDjMixes(result, completedDjSources);
        });
    }

    private void publishTrending(List<MusicTrack> incoming, AtomicInteger completedSources) {
        main.post(() -> {
            if (activityDestroyed || isFinishing() || isDestroyed()) return;
            if (incoming != null) for (MusicTrack track : incoming) {
                if (!isDisplayableTrack(track)) continue;
                boolean exists = false;
                for (MusicTrack current : trending) if (current.key().equals(track.key())) { exists = true; break; }
                if (!exists) trending.add(track);
                trackIndex.put(track.key(), track);
            }
            if (completedSources.incrementAndGet() >= 4) trendingLoadComplete = true;
            if ("home".equals(page)) refreshCurrentPagePreservingScroll();
        });
    }

    private void publishDjMixes(List<MusicTrack> incoming, AtomicInteger completedSources) {
        main.post(() -> {
            if (activityDestroyed || isFinishing() || isDestroyed()) return;
            if (incoming != null) for (MusicTrack track : incoming) {
                if (!isNativePlayableTrack(track)) continue;
                boolean exists = false;
                for (MusicTrack current : djMixes) if (current.key().equals(track.key())) { exists = true; break; }
                if (!exists) djMixes.add(track);
                trackIndex.put(track.key(), track);
            }
            Collections.sort(djMixes, (left, right) ->
                    Integer.compare(playbackPriority(left), playbackPriority(right)));
            if (completedSources.incrementAndGet() >= 3) djMixesLoadComplete = true;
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
        searchLoading = true;
        final int requestId = ++searchGeneration;
        final String sourceFilter = openverseSourceFilter;
        final int[] completedSources = {0};
        if ("search".equals(page)) showPage("search");
        toast("Mencari di katalog musik dan sumber audio langsung…");

        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            List<MusicCollection> collections = new ArrayList<>();
            try {
                YouTubeMusicSource.CatalogResults catalogue =
                        YouTubeMusicSource.searchCatalog(query.trim(), 40);
                tracks.addAll(catalogue.tracks);
                collections.addAll(catalogue.collections);
            } catch (Exception error) {
                Log.w(TAG, "YouTube Music catalogue search failed.", error);
            }
            publishSearchResults(requestId, tracks, collections, completedSources);
        }));
        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try { tracks.addAll(AppleMusicSource.search(query.trim(), 25)); }
            catch (Exception error) { Log.w(TAG, "Apple Music catalogue search failed.", error); }
            publishSearchResults(requestId, tracks, Collections.emptyList(), completedSources);
        }));
        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try {
                String encoded = URLEncoder.encode(query.trim(), StandardCharsets.UTF_8.name());
                tracks.addAll(fetchAudius("/tracks/search?query=" + encoded + "&limit=40&sort_method=relevant"));
            } catch (Exception error) { Log.w(TAG, "Audius search failed.", error); }
            publishSearchResults(requestId, tracks, completedSources);
        }));
        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try { tracks.addAll(OpenverseSource.search(query.trim(), 25, sourceFilter)); }
            catch (Exception error) { Log.w(TAG, "Openverse audio search failed.", error); }
            publishSearchResults(requestId, tracks, completedSources);
        }));
        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try { tracks.addAll(ArchiveSource.search(query.trim(), 12)); }
            catch (Exception error) { Log.w(TAG, "Internet Archive licensed audio search failed.", error); }
            publishSearchResults(requestId, tracks, completedSources);
        }));
        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try { tracks.addAll(WikimediaSource.search(query.trim(), 18)); }
            catch (Exception error) { Log.w(TAG, "Wikimedia Commons audio search failed.", error); }
            publishSearchResults(requestId, tracks, completedSources);
        }));
    }

    private void publishSearchResults(int requestId, List<MusicTrack> tracks,
                                       int[] completedSources) {
        publishSearchResults(requestId, tracks, Collections.emptyList(), completedSources);
    }

    private void publishSearchResults(int requestId, List<MusicTrack> tracks,
                                       List<MusicCollection> collections, int[] completedSources) {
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
                    if (!isDisplayableTrack(track)) continue;
                    boolean exists = false;
                    for (MusicTrack current : searchResults) {
                        if (current.key().equals(track.key())) { exists = true; break; }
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
            Collections.sort(searchResults, (left, right) ->
                    Integer.compare(playbackPriority(left), playbackPriority(right)));
            completedSources[0]++;
            if (completedSources[0] >= 6) {
                searchLoading = false;
                searchTasks.clear();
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
            if (completedSources[0] >= 6 && searchResults.isEmpty() && collectionResults.isEmpty()) {
                toast("Belum ada hasil katalog yang cocok. Coba judul, artis, atau genre lain.");
            }
        });
    }

    private int playbackPriority(MusicTrack track) {
        if (track == null) return 9;
        if ("local".equals(track.source)) return 0;
        if ("audius".equals(track.source)) return 1;
        if ("openverse".equals(track.source)) return 2;
        if ("internet_archive".equals(track.source)) return 3;
        if ("wikimedia_commons".equals(track.source)) return 4;
        if ("youtube_music".equals(track.source)) return 7;
        if ("apple_catalog".equals(track.source)) return 8;
        return track.playableUrl().isEmpty() ? 9 : 5;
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
                        if (id.isEmpty() || !streamable) continue;
                        JSONObject user = o.optJSONObject("user");
                        String artist = user == null
                                ? o.optString("artist", "Audius artist")
                                : user.optString("name", user.optString("handle", "Audius artist"));
                        JSONObject art = o.optJSONObject("artwork");
                        String artwork = "";
                        if (art != null) artwork = art.optString("_480x480",
                                art.optString("480x480", art.optString("_150x150", "")));
                        String permalink = o.optString("permalink", "");
                        String sourceUrl = permalink.startsWith("http") ? permalink
                                : permalink.startsWith("/") ? "https://audius.co" + permalink : "";
                        tracks.add(new MusicTrack(id, o.optString("title", "Untitled"), artist,
                                o.optString("album", ""), artwork, "", "audius", sourceUrl,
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
        // A deliberate user retry is a new playback attempt, not a continuation of the old failure.
        playbackFallbackAttempted.remove(track.key());
        if (!isNativePlayableTrack(track)) {
            toast("Lagu ini tidak memiliki stream audio langsung yang didukung ARYANZZ.");
            return;
        }
        if (controller == null) {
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

        List<MediaItem> mediaItems = new ArrayList<>();
        int selected = 0;
        for (int i = 0; i < playQueue.size(); i++) {
            MusicTrack item = playQueue.get(i);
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

    private void handlePlaybackFallback(PlaybackException error) {
        if (activityDestroyed || isFinishing() || isDestroyed()
                || controller == null || controller.getCurrentMediaItem() == null) return;
        String failedMediaId = controller.getCurrentMediaItem().mediaId;
        MusicTrack failedTrack = trackIndex.get(failedMediaId);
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
                        || !failedMediaId.equals(controller.getCurrentMediaItem().mediaId)) return;
                if (fallback == null) {
                    toast("Versi yang bisa diputar belum tersedia. ARYANZZ tetap di dalam aplikasi dan tidak membuka layanan musik lain.");
                    showTrackSourceInfo(failedTrack);
                    return;
                }
                trackIndex.put(fallback.key(), fallback);
                currentTrack = fallback;
                controller.setMediaItem(fallback.toMediaItem());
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
            if (miniArtView != null && !currentTrack.key().equals(miniArtworkKey)) {
                miniArtworkKey = currentTrack.key();
                loadArtwork(miniArtView, currentTrack);
            }
        }
    }

    private void updateNavigation() {
        if (bottomNav == null) return;
        String active = "now".equals(page) ? "home" : ("playlists".equals(page) ? "library" : page);
        String[] pages = {"home", "search", "library"};
        for (int i = 0; i < bottomNav.getChildCount(); i++) {
            LinearLayout cell = (LinearLayout) bottomNav.getChildAt(i);
            boolean selected = pages[i].equals(active);
            cell.setBackground(selected ? rounded(Color.rgb(14, 42, 25), 13) : null);
            for (int j = 0; j < cell.getChildCount(); j++) {
                ((TextView) cell.getChildAt(j)).setTextColor(selected ? Color.rgb(58, 255, 154) : MUTED);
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
        boolean hasSource = track.sourceUrl != null && track.sourceUrl.startsWith("https://");
        boolean hasLicense = track.license != null && !track.license.isEmpty();
        if (hasSource) options.add("Info sumber katalog");
        if (hasLicense) options.add("Info lisensi & atribusi");

        new AlertDialog.Builder(this).setTitle(track.title)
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
                    } else if (hasSource && which == 3) {
                        showTrackSourceInfo(track);
                    } else if (hasLicense && which == (hasSource ? 4 : 3)) {
                        showLicenseInfo(track);
                    }
                }).show();
    }

    private void showLicenseInfo(MusicTrack track) {
        StringBuilder details = new StringBuilder();
        details.append("Pencipta: ").append(track.artist);
        if (!track.provider.isEmpty()) details.append("\nSumber katalog: ").append(track.provider);
        details.append("\nLisensi: ").append(track.license);
        if (!track.attribution.isEmpty()) {
            details.append("\n\nAtribusi:\n").append(track.attribution);
        }
        new AlertDialog.Builder(this)
                .setTitle("Lisensi & atribusi")
                .setMessage(details.toString())
                .setPositiveButton("Buka lisensi", (dialog, which) -> {
                    if (track.licenseUrl != null && track.licenseUrl.startsWith("https://")) {
                        openExternalUrl(track.licenseUrl);
                    } else {
                        toast("Tautan lisensi tidak tersedia.");
                    }
                })
                .setNegativeButton("Info sumber", (dialog, which) -> showTrackSourceInfo(track))
                .setNeutralButton("Tutup", null)
                .show();
    }

    private void openExternalUrl(String address) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(address)));
        } catch (Exception error) {
            toast("Tautan tidak dapat dibuka di perangkat ini.");
        }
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
        if (track.attribution != null && !track.attribution.isEmpty()) {
            details.append("\nAtribusi: ").append(track.attribution);
        }
        if (track.licenseUrl != null && !track.licenseUrl.isEmpty()) {
            details.append("\nTautan lisensi: ").append(track.licenseUrl);
        }
        if (track.sourceUrl != null && !track.sourceUrl.isEmpty()) {
            details.append("\n\nTautan sumber: ").append(track.sourceUrl);
        }
        boolean officialPlayerAvailable = InAppOfficialPlayerActivity.supportsTrack(
                track.source, track.sourceUrl, track.id);
        details.append("\n\nStatus audio: ")
                .append(!track.playableUrl().isEmpty()
                        ? "Stream langsung tersedia."
                        : officialPlayerAvailable
                        ? "Pemutar resmi tersedia di dalam ARYANZZ."
                        : "Katalog saja — audio tidak tersedia untuk diputar.");
        if ("youtube_music".equals(track.source)) {
            details.append(" Video musik dimuat memakai pemutar resmi YouTube yang disematkan di halaman ARYANZZ. ARYANZZ tidak mengekstrak audio atau mengunduh stream YouTube; dukungan background mengikuti batasan pemutar resmi.");
        } else if ("apple_catalog".equals(track.source)) {
            details.append(" Halaman lagu Apple Music dibuka di dalam ARYANZZ. Pemutaran penuh mengikuti akses akun, wilayah, dan ketentuan Apple Music.");
        }
        details.append(" ARYANZZ mempertahankan informasi lisensi dan atribusi dari sumber. Metadata katalog tidak berarti ARYANZZ memiliki hak cipta atas rekaman tersebut.");
        AlertDialog.Builder dialog = new AlertDialog.Builder(this)
                .setTitle("Info sumber")
                .setMessage(details.toString())
                .setNegativeButton("Tutup", null);
        if (InAppOfficialPlayerActivity.supportsTrack(track.source, track.sourceUrl, track.id)) {
            dialog.setPositiveButton("Putar resmi di ARYANZZ", (ignored, which) -> openOfficialPlayer(track));
        }
        dialog.show();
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
                    Color.argb(218, 16, 33, 23), Color.argb(210, 6, 13, 9),
                    Color.argb(75, 45, 180, 100), 14));
            LinearLayout meta = column();
            TextView title = text((index + 1) + ". " + track.title, 12, TEXT, true);
            title.setMaxLines(1);
            String details = track.artist;
            if (track.durationMs > 0) details += " · " + formatDuration(track.durationMs);
            details += " · " + sourceLabel(track.source);
            TextView artist = text(details, 10, MUTED, false);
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

    private void showLyrics() {
        if (currentTrack == null) { toast("Putar lagu terlebih dahulu."); return; }
        MusicTrack track = currentTrack;
        toast("Mencari lirik yang cocok…");
        io.execute(() -> {
            LyricsSource.LyricsResult result = null;
            try {
                result = LyricsSource.find(track);
            } catch (Exception error) {
                Log.w(TAG, "LRCLIB exact lyrics lookup failed for " + track.title, error);
            }
            LyricsSource.LyricsResult finalResult = result;
            main.post(() -> {
                if (activityDestroyed || isFinishing() || isDestroyed()) return;
                if (currentTrack == null || !track.key().equals(currentTrack.key())) return;
                if (finalResult == null || !finalResult.hasLyrics()) {
                    new AlertDialog.Builder(this).setTitle("Lirik · " + track.title)
                            .setMessage("Lirik yang cocok dan terverifikasi belum tersedia untuk rekaman ini. Musik tetap dapat diputar; lirik tidak wajib tersedia. Coba lagi nanti atau gunakan file LRC milikmu.")
                            .setPositiveButton("Tutup", null).show();
                    return;
                }
                showLyricsDialog(track, finalResult);
            });
        });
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

    private void loadArtwork(ImageView target, MusicTrack track) {
        if (target == null || track == null) return;
        final String requestToken = track.key();
        final String generatedKey = "generated:" + requestToken;
        target.setTag(requestToken);
        target.setBackground(gradient(Color.rgb(25, 76, 42), Color.rgb(6, 15, 9), 16));

        Bitmap generated = artworkCache.get(generatedKey);
        if (generated != null) {
            target.setImageBitmap(generated);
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
                                target.setImageBitmap(fallback);
                            }
                        });
                    });
                } catch (java.util.concurrent.RejectedExecutionException ignored) {
                    // The Activity may be shutting down while a cover is requested.
                }
            }
        }
        if (!track.artworkUrl.isEmpty()) {
            loadArtwork(target, track.artworkUrl, generated, requestToken);
        }
    }

    private void loadArtwork(ImageView target, String address) {
        loadArtwork(target, address, null, "url:" + address);
    }

    private void loadArtwork(ImageView target, String address, Bitmap fallback, String requestToken) {
        if (target == null) return;
        target.setTag(requestToken);
        target.setBackground(gradient(Color.rgb(25, 76, 42), Color.rgb(6, 15, 9), 16));
        if (fallback != null) target.setImageBitmap(fallback);
        else target.setImageDrawable(null);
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
                        if (!activityDestroyed && !isFinishing()
                                && requestToken.equals(target.getTag())) {
                            target.setImageBitmap(result);
                        }
                    });
                }
            });
        } catch (java.util.concurrent.RejectedExecutionException ignored) {
            // The Activity may be shutting down while an old render callback arrives.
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
        image.setBackground(gradient(Color.rgb(25, 76, 42), Color.rgb(6, 15, 9), 14));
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
        tile.setPadding(dp(16), dp(12), dp(14), dp(12));
        tile.setBackground(glassCard(
                Color.argb(218, 30, 52, 77), Color.argb(188, 4, 10, 6),
                Color.argb(82, 45, 255, 143), 18));
        tile.setElevation(dp(3));
        tile.addView(text(glyph, 22, ACCENT, true));
        TextView name = serifText(title, 20, TEXT, true);
        name.setPadding(0, dp(3), 0, dp(1));
        tile.addView(name);
        if (subtitle != null && !subtitle.trim().isEmpty()) {
            tile.addView(text(subtitle, 10, MUTED, false));
        }
        tile.setContentDescription(title + (subtitle == null || subtitle.trim().isEmpty()
                ? "" : ". " + subtitle));
        tile.setFocusable(true);
        tile.setOnClickListener(v -> v.animate().scaleX(0.985f).scaleY(0.985f)
                .setDuration(75L).withEndAction(() -> {
                    v.animate().scaleX(1f).scaleY(1f).setDuration(120L).start();
                    action.run();
                }).start());
        tile.setAlpha(0f);
        tile.setTranslationY(dp(8));
        tile.animate().alpha(1f).translationY(0f).setStartDelay(45L).setDuration(260L).start();
        return tile;
    }

    private TextView serifText(String value, int size, int color, boolean bold) {
        // Keep every screen heading aligned with ARYANZZ's clean midnight-glass
        // typography; Android's default serif face looked inconsistent on phones.
        TextView v = text(value, size, color, bold);
        v.setTypeface(Typeface.create("sans-serif", bold ? Typeface.BOLD : Typeface.NORMAL));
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
        d.setStroke(dp(1), Color.argb(48, 75, 255, 155));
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

    private String sourceLabel(String source) {
        if ("youtube_music".equals(source)) return "YouTube Music";
        if ("audius".equals(source)) return "Audius";
        if ("openverse".equals(source)) return "Openverse";
        if ("internet_archive".equals(source)) return "Internet Archive";
        if ("wikimedia_commons".equals(source)) return "Wikimedia Commons";
        if ("apple_catalog".equals(source)) return "Apple Music";
        if ("shazam_chart".equals(source)) return "Shazam Charts";
        if ("local".equals(source)) return "Perangkat";
        return "URL";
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
        else if ("playlists".equals(page) && selectedPlaylist != null) {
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
