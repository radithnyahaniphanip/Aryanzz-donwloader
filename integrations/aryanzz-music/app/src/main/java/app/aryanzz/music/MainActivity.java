package app.aryanzz.music;

import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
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
    private static final int BG = Color.rgb(20, 19, 18);
    private static final int PANEL = Color.rgb(39, 37, 35);
    private static final int PANEL_ALT = Color.rgb(48, 45, 42);
    private static final int TEXT = Color.rgb(244, 239, 230);
    private static final int MUTED = Color.rgb(170, 161, 151);
    private static final int ACCENT = Color.rgb(195, 107, 73);
    private static final int LINE = Color.rgb(59, 55, 51);
    private static final String PREFS = "aryanzz_music_local_v1";
    private static final String TAG = "ARYANZZMusic";

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newFixedThreadPool(3);
    // Interactive searches must not wait behind the startup/trending catalogue queue.
    private final ExecutorService searchIo = Executors.newFixedThreadPool(6);
    private final List<Future<?>> searchTasks = new ArrayList<>();
    // Keep artwork requests independent from slow catalogue lookups.
    private final ExecutorService artworkIo = Executors.newFixedThreadPool(4);
    private final LruCache<String, Bitmap> artworkCache = new LruCache<String, Bitmap>(12 * 1024 * 1024) {
        @Override protected int sizeOf(String key, Bitmap value) {
            return value.getByteCount();
        }
    };
    private final List<MusicTrack> library = new ArrayList<>();
    private final List<MusicTrack> trending = new ArrayList<>();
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
    private FrameLayout miniProgressTrack;
    private View miniProgressFill;
    private String miniArtworkKey = "";
    private String page = "home";
    private String searchQuery = "";
    private String openverseSourceFilter = "";
    private String selectedCollectionTitle = "";
    private String libraryFilter = "all";
    private int searchGeneration = 0;
    private boolean trendingLoadComplete = false;
    private String selectedPlaylist = null;
    private MusicTrack currentTrack;
    private MediaController controller;
    private ListenableFuture<MediaController> controllerFuture;
    private MusicTrack pendingTrack;
    private List<MusicTrack> pendingQueue;
    private ActivityResultLauncher<Intent> audioPicker;
    private Equalizer equalizer;
    private SeekBar nowSeek;
    private TextView nowTime, nowDuration, nowPlayButton;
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
            main.removeCallbacks(progressTick);
            if (isPlaying || "now".equals(page)) main.post(progressTick);
        }

        @Override
        public void onPlaybackStateChanged(int playbackState) {
            updateMiniPlayer();
            updateNowPlayingProgress();
            updateMiniPlayerProgress();
        }

        @Override
        public void onPlayerError(PlaybackException error) {
            handleYouTubePlaybackFallback(error);
        }
    };

    private final Runnable progressTick = new Runnable() {
        @Override public void run() {
            updateNowPlayingProgress();
            updateMiniPlayerProgress();
            if ("now".equals(page) || (controller != null && controller.isPlaying())) {
                main.postDelayed(this, 500);
            }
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
        showPage("home");
    }

    private void buildShell() {
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BG);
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
        LinearLayout brandStack = column();
        TextView tagline = text("YOUR SOUND, YOUR SPACE", 10, ACCENT, true);
        tagline.setLetterSpacing(0.18f);
        TextView brand = serifText("ARYANZZ", 27, TEXT, true);
        brandStack.addView(tagline);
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

        miniPlayer = column();
        miniPlayer.setPadding(dp(10), dp(9), dp(10), dp(8));
        miniPlayer.setBackground(outlined(PANEL_ALT, Color.rgb(81, 68, 61), 17));
        miniPlayer.setOnClickListener(v -> showPage("now"));
        LinearLayout miniTop = row();
        miniTop.setGravity(Gravity.CENTER_VERTICAL);
        miniArtView = coverView(46);
        miniTop.addView(miniArtView);
        LinearLayout miniMeta = column();
        miniMeta.setPadding(dp(10), 0, dp(4), 0);
        miniTitle = text("Belum ada lagu diputar", 13, TEXT, true);
        miniTitle.setMaxLines(1);
        miniArtist = text("Ketuk untuk membuka pemutar", 10, MUTED, false);
        miniArtist.setMaxLines(1);
        miniMeta.addView(miniTitle);
        miniMeta.addView(miniArtist);
        miniTop.addView(miniMeta, new LinearLayout.LayoutParams(0, -2, 1));
        miniPlay = text("▶", 21, ACCENT, true);
        miniPlay.setGravity(Gravity.CENTER);
        miniPlay.setOnClickListener(v -> togglePlayback());
        miniTop.addView(miniPlay, new LinearLayout.LayoutParams(dp(42), dp(42)));
        miniPlayer.addView(miniTop);
        miniProgressTrack = new FrameLayout(this);
        miniProgressTrack.setBackground(rounded(LINE, 3));
        miniProgressFill = new View(this);
        miniProgressFill.setBackground(rounded(ACCENT, 3));
        miniProgressTrack.addView(miniProgressFill,
                new FrameLayout.LayoutParams(0, dp(3), Gravity.LEFT | Gravity.CENTER_VERTICAL));
        LinearLayout.LayoutParams miniProgressParams = new LinearLayout.LayoutParams(-1, dp(3));
        miniProgressParams.setMargins(dp(56), dp(7), dp(3), 0);
        miniPlayer.addView(miniProgressTrack, miniProgressParams);
        LinearLayout.LayoutParams miniParams = new LinearLayout.LayoutParams(-1, -2);
        miniParams.setMargins(dp(12), dp(4), dp(12), dp(6));
        root.addView(miniPlayer, miniParams);
        miniPlayer.setVisibility(LinearLayout.GONE);

        bottomNav = row();
        bottomNav.setGravity(Gravity.CENTER);
        bottomNav.setPadding(dp(8), dp(7), dp(8), dp(8));
        bottomNav.setBackgroundColor(Color.rgb(29, 27, 26));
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
        pageHost.removeAllViews();
        main.removeCallbacks(progressTick);
        nowSeek = null;
        nowTime = null;
        nowDuration = null;
        nowPlayButton = null;
        View pageContent;
        switch (target) {
            case "search": pageContent = buildSearchPage(); break;
            case "library": pageContent = buildLibraryPage(); break;
            case "playlists": pageContent = buildPlaylistsPage(); break;
            case "settings": pageContent = buildSettingsPage(); break;
            case "now": pageContent = buildNowPlayingPage(); break;
            default: page = "home"; pageContent = buildHomePage(); break;
        }
        pageHost.addView(pageContent);
        animateEntrance(pageContent, 0);
        updateNavigation();
        updateMiniPlayer();
        if ("now".equals(page) || (controller != null && controller.isPlaying())) {
            main.removeCallbacks(progressTick);
            main.post(progressTick);
        }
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

        LinearLayout hero = column();
        hero.setPadding(dp(19), dp(19), dp(19), dp(18));
        GradientDrawable heroBackground = gradient(Color.rgb(73, 52, 45), Color.rgb(32, 29, 27), 24);
        heroBackground.setStroke(dp(1), Color.rgb(91, 68, 58));
        hero.setBackground(heroBackground);
        TextView welcome = text("WELCOME TO ARYANZZ MUSIC", 10, Color.rgb(230, 185, 166), true);
        welcome.setLetterSpacing(0.16f);
        hero.addView(welcome);
        TextView headline = serifText("Dengarkan musik.\nTemukan favoritmu.", 27, TEXT, false);
        headline.setPadding(0, dp(13), 0, dp(8));
        hero.addView(headline);
        hero.addView(text("Koleksi pribadi dan musik baru dalam satu ruang.", 12,
                Color.rgb(205, 183, 170), false));
        LinearLayout.LayoutParams heroParams = new LinearLayout.LayoutParams(-1, -2);
        heroParams.setMargins(0, 0, 0, dp(13));
        pageView.addView(hero, heroParams);

        LinearLayout quickActions = row();
        TextView searchMusic = pill("⌕  Cari musik", ACCENT, Color.rgb(22, 15, 12));
        TextView addMp3 = pill("＋  Impor MP3", PANEL, TEXT);
        addMp3.setBackground(outlined(PANEL, LINE, 16));
        quickActions.addView(searchMusic, new LinearLayout.LayoutParams(0, dp(47), 1));
        LinearLayout.LayoutParams importParams = new LinearLayout.LayoutParams(0, dp(47), 1);
        importParams.setMargins(dp(9), 0, 0, 0);
        quickActions.addView(addMp3, importParams);
        pageView.addView(quickActions);
        searchMusic.setOnClickListener(v -> showPage("search"));
        addMp3.setOnClickListener(v -> openAudioPicker());

        if (!history.isEmpty()) {
            TextView historyEyebrow = text("LISTEN AGAIN", 10, MUTED, true);
            historyEyebrow.setLetterSpacing(0.15f);
            historyEyebrow.setPadding(0, dp(21), 0, dp(4));
            pageView.addView(historyEyebrow);
            pageView.addView(serifText("Terakhir diputar", 23, TEXT, false));
            addTrackRows(pageView, history, Math.min(3, history.size()));
        }

        TextView trendingEyebrow = text("FROM THE CATALOGUE", 10, MUTED, true);
        trendingEyebrow.setLetterSpacing(0.15f);
        trendingEyebrow.setPadding(0, dp(22), 0, dp(4));
        pageView.addView(trendingEyebrow);
        pageView.addView(serifText("Musik populer", 24, TEXT, false));
        if (trending.isEmpty()) {
            pageView.addView(emptyCard(trendingLoadComplete
                    ? "Katalog belum dapat dimuat. Periksa koneksi internet lalu coba lagi."
                    : "Memuat rekomendasi musik…"));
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
            HorizontalScrollView trendingScroll = new HorizontalScrollView(this);
            trendingScroll.setHorizontalScrollBarEnabled(false);
            LinearLayout trendingCards = row();
            List<MusicTrack> queue = new ArrayList<>(trending);
            for (MusicTrack track : queue) {
                trendingCards.addView(horizontalTrackCard(track, queue));
            }
            trendingScroll.addView(trendingCards);
            LinearLayout.LayoutParams trendingParams = new LinearLayout.LayoutParams(-1, -2);
            trendingParams.setMargins(0, dp(11), 0, 0);
            pageView.addView(trendingScroll, trendingParams);
        }

        TextView collectionEyebrow = text("YOUR COLLECTION", 10, MUTED, true);
        collectionEyebrow.setLetterSpacing(0.15f);
        collectionEyebrow.setPadding(0, dp(23), 0, dp(4));
        pageView.addView(collectionEyebrow);
        pageView.addView(serifText("Baru ditambahkan", 24, TEXT, false));
        if (library.isEmpty()) {
            pageView.addView(emptyCard("Pustakamu masih kosong. Impor audio atau simpan lagu yang tersedia."));
        } else {
            addTrackRows(pageView, library, Math.min(3, library.size()));
        }

        TextView discoverEyebrow = text("DISCOVER", 10, MUTED, true);
        discoverEyebrow.setLetterSpacing(0.15f);
        discoverEyebrow.setPadding(0, dp(23), 0, dp(4));
        pageView.addView(discoverEyebrow);
        pageView.addView(serifText("Jelajahi musik", 24, TEXT, false));

        LinearLayout tiles = row();
        LinearLayout songsTile = discoveryTile("♫", "Lagu", "Koleksi pribadi", () -> {
            libraryFilter = "all";
            showPage("library");
        });
        LinearLayout favoritesTile = discoveryTile("♡", "Favorit", "Lagu disukai", () -> {
            libraryFilter = "favorites";
            showPage("library");
        });
        tiles.addView(songsTile, new LinearLayout.LayoutParams(0, dp(104), 1));
        LinearLayout.LayoutParams favParams = new LinearLayout.LayoutParams(0, dp(104), 1);
        favParams.setMargins(dp(10), 0, 0, 0);
        tiles.addView(favoritesTile, favParams);
        LinearLayout.LayoutParams tileParams = new LinearLayout.LayoutParams(-1, -2);
        tileParams.setMargins(0, dp(12), 0, 0);
        pageView.addView(tiles, tileParams);
        addProfileAction(pageView, "◉", "Charts Musik Indonesia",
                "Shazam Top 200 dengan cadangan Apple Music Top 50", () -> loadShazamCharts());
        return pageView;
    }

    private LinearLayout buildSearchPage() {
        LinearLayout view = column();
        TextView eyebrow = text("DISCOVER YOUR SOUND", 10, MUTED, true);
        eyebrow.setLetterSpacing(0.16f);
        view.addView(eyebrow);
        view.addView(serifText("Cari musik", 31, TEXT, false));
        view.addView(text("Cari judul, artis, album, atau playlist. Audio yang tersedia untuk diputar langsung diprioritaskan.",
                12, MUTED, false));

        LinearLayout searchRow = row();
        EditText query = field("Judul lagu atau nama artis…");
        query.setSingleLine(true);
        query.setText(searchQuery);
        query.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        query.setInputType(InputType.TYPE_CLASS_TEXT);
        searchRow.addView(query, new LinearLayout.LayoutParams(0, dp(51), 1));
        TextView search = pill("Cari", ACCENT, Color.rgb(22, 15, 12));
        LinearLayout.LayoutParams searchParams = new LinearLayout.LayoutParams(dp(76), dp(51));
        searchParams.setMargins(dp(8), 0, 0, 0);
        searchRow.addView(search, searchParams);
        LinearLayout.LayoutParams searchRowParams = new LinearLayout.LayoutParams(-1, -2);
        searchRowParams.setMargins(0, dp(15), 0, dp(7));
        view.addView(searchRow, searchRowParams);

        Runnable runSearch = () -> {
            searchQuery = query.getText().toString().trim();
            if (!searchQuery.isEmpty()) searchAllSources(searchQuery);
            else {
                searchResults.clear();
                collectionResults.clear();
                showPage("search");
            }
        };
        search.setOnClickListener(v -> runSearch.run());
        query.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_SEARCH) { runSearch.run(); return true; }
            return false;
        });

        if (!selectedCollectionTitle.isEmpty()) {
            TextView back = pill("←  Kembali ke hasil", PANEL, TEXT);
            back.setBackground(outlined(PANEL, LINE, 15));
            LinearLayout.LayoutParams backParams = new LinearLayout.LayoutParams(-1, dp(42));
            backParams.setMargins(0, dp(9), 0, dp(12));
            view.addView(back, backParams);
            back.setOnClickListener(v -> {
                selectedCollectionTitle = "";
                collectionTracks.clear();
                showPage("search");
            });
            view.addView(serifText(selectedCollectionTitle, 24, TEXT, false));
            if (collectionTracks.isEmpty()) view.addView(emptyCard("Belum ada lagu dalam koleksi ini."));
            else addTrackRows(view, collectionTracks, collectionTracks.size());
            return view;
        }

        addOpenverseSourceFilters(view);
        addExternalProviderSearch(view);

        TextView localHeading = serifText("Di perangkat", 21, TEXT, false);
        localHeading.setPadding(0, dp(12), 0, dp(2));
        view.addView(localHeading);
        List<MusicTrack> localMatches = filterLocal(searchQuery);
        if (localMatches.isEmpty()) view.addView(emptyCard("Tidak ada audio lokal yang cocok."));
        else addTrackRows(view, localMatches, localMatches.size());

        TextView onlineHeading = serifText("Hasil musik", 21, TEXT, false);
        onlineHeading.setPadding(0, dp(18), 0, dp(2));
        view.addView(onlineHeading);
        if (searchResults.isEmpty()) {
            view.addView(emptyCard(searchQuery.isEmpty()
                    ? "Ketik judul lagu atau artis untuk mulai mencari."
                    : "Sedang mencari di katalog musik…"));
        } else {
            addTrackRows(view, searchResults, searchResults.size());
        }

        TextView collectionHeading = serifText("Album, artis, dan playlist", 21, TEXT, false);
        collectionHeading.setPadding(0, dp(18), 0, dp(2));
        view.addView(collectionHeading);
        if (collectionResults.isEmpty()) {
            view.addView(emptyCard("Koleksi yang cocok akan muncul di sini."));
        } else {
            addCollectionRows(view, collectionResults, collectionResults.size());
        }
        return view;
    }

    private void addExternalProviderSearch(LinearLayout target) {
        String query = searchQuery == null ? "" : searchQuery.trim();
        if (query.isEmpty()) return;

        TextView heading = text("CARI DI PLATFORM LAIN", 10, MUTED, true);
        heading.setLetterSpacing(0.12f);
        heading.setPadding(0, dp(17), 0, dp(6));
        target.addView(heading);
        target.addView(text("Buka hasil pencarian resmi. Pemutaran mengikuti layanan masing-masing platform.",
                11, MUTED, false));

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
        for (String[] provider : providers) {
            TextView chip = pill(provider[0], PANEL, TEXT);
            chip.setBackground(outlined(PANEL, LINE, 15));
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-2, dp(38));
            params.setMargins(0, 0, dp(7), 0);
            chips.addView(chip, params);
            chip.setOnClickListener(v -> {
                String address = provider[1] + encoded + provider[2];
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(address)));
                } catch (Exception error) {
                    toast("Browser tidak tersedia untuk membuka pencarian ini.");
                }
            });
        }
        horizontal.addView(chips);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.setMargins(0, dp(8), 0, dp(5));
        target.addView(horizontal, params);
    }

    private void addOpenverseSourceFilters(LinearLayout target) {
        TextView label = text("FILTER KATALOG TERBUKA", 10, MUTED, true);
        label.setLetterSpacing(0.12f);
        label.setPadding(0, dp(15), 0, dp(7));
        target.addView(label);

        HorizontalScrollView horizontal = new HorizontalScrollView(this);
        horizontal.setHorizontalScrollBarEnabled(false);
        LinearLayout chips = row();
        String[][] filters = {
                {"Semua sumber", ""},
                {"Jamendo", "jamendo"},
                {"Freesound", "freesound"},
                {"Wikimedia · Openverse", "wikimedia_audio"}
        };
        for (String[] filter : filters) {
            boolean selected = openverseSourceFilter.equals(filter[1]);
            TextView chip = pill(filter[0], selected ? ACCENT : PANEL,
                    selected ? Color.rgb(22, 15, 12) : TEXT);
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
        TextView eyebrow = text("YOUR COLLECTION", 10, MUTED, true);
        eyebrow.setLetterSpacing(0.16f);
        view.addView(eyebrow);
        view.addView(serifText("Pustaka", 31, TEXT, false));
        view.addView(text(library.size() + " lagu tersimpan di perangkat ini", 12, MUTED, false));

        LinearLayout actions = row();
        TextView addMp3 = pill("＋ Tambah MP3", ACCENT, Color.rgb(22, 15, 12));
        TextView addUrl = pill("＋ Tambah URL", PANEL, TEXT);
        addUrl.setBackground(outlined(PANEL, LINE, 16));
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
                "all".equals(libraryFilter) ? Color.rgb(22, 15, 12) : TEXT);
        TextView liked = pill("♡ Favorit", "favorites".equals(libraryFilter) ? ACCENT : PANEL,
                "favorites".equals(libraryFilter) ? Color.rgb(22, 15, 12) : TEXT);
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
            if ("all".equals(libraryFilter) || favorites.contains(t.key())) list.add(t);
        }
        if (list.isEmpty()) {
            view.addView(emptyCard("Koleksimu masih kosong. Impor MP3 atau simpan lagu online."));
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
                if (t != null) tracks.add(t);
            }
            if (tracks.isEmpty()) view.addView(emptyCard("Playlist ini belum memiliki lagu."));
            else addTrackRows(view, tracks, tracks.size());
            return view;
        }

        TextView create = pill("＋ Buat playlist", ACCENT, Color.rgb(22, 15, 12));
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
        TextView eyebrow = text("PREFERENCES", 10, MUTED, true);
        eyebrow.setLetterSpacing(0.16f);
        view.addView(eyebrow);
        view.addView(serifText("Pengaturan", 31, TEXT, false));
        view.addView(text("Atur pengalaman mendengarkanmu.", 12, MUTED, false));
        addProfileAction(view, "◐", "Tampilan", "Tema gelap premium aktif", () ->
                toast("Tema gelap ARYANZZ Music sedang digunakan."));
        addProfileAction(view, "♫", "Pemutar dan audio", "Equalizer dan kontrol suara", this::showEqualizer);
        addProfileAction(view, "▣", "Penyimpanan", "File asli tetap berada di perangkat", () ->
                toast(library.size() + " lagu tersimpan di pustaka."));
        addProfileAction(view, "♧", "Privasi", "Tidak memerlukan akun untuk memutar musik", () ->
                new AlertDialog.Builder(this).setTitle("Privasi")
                        .setMessage("Audio lokal tetap berada di perangkat. ARYANZZ Music tidak meminta akses kontak, kamera, mikrofon, atau lokasi.")
                        .setPositiveButton("Tutup", null).show());
        addProfileAction(view, "♫", "Lirik lagu", "Cari lirik berdasarkan judul dan artis", this::showLyrics);
        addProfileAction(view, "◈", "Tentang ARYANZZ Music", "Your Sound, Your Space", () ->
                new AlertDialog.Builder(this).setTitle("ARYANZZ Music")
                        .setMessage("ARYANZZ Music menggabungkan penemuan katalog YouTube Music, Audius, Openverse, Internet Archive, Wikimedia Commons, dan audio lokal. Katalog terbuka menampilkan atribusi serta tautan lisensi. Lagu YouTube Music tanpa stream resmi dibuka melalui pemutar YouTube Music; lagu komersial mengikuti akun dan ketentuan penyedia.")
                        .setPositiveButton("Tutup", null).show());
        return view;
    }

    private LinearLayout buildNowPlayingPage() {
        LinearLayout view = column();

        LinearLayout topBar = row();
        topBar.setGravity(Gravity.CENTER_VERTICAL);
        TextView back = pill("⌄", PANEL, TEXT);
        back.setTextSize(22);
        back.setBackground(outlined(PANEL, LINE, 14));
        topBar.addView(back, new LinearLayout.LayoutParams(dp(42), dp(42)));
        back.setOnClickListener(v -> showPage("home"));
        LinearLayout playerHeading = column();
        playerHeading.setGravity(Gravity.CENTER);
        playerHeading.addView(text("NOW PLAYING", 9, MUTED, true));
        playerHeading.addView(text("Sedang diputar", 13, TEXT, true));
        topBar.addView(playerHeading, new LinearLayout.LayoutParams(0, -2, 1));
        TextView queueButton = pill("☷", PANEL, TEXT);
        queueButton.setTextSize(19);
        queueButton.setBackground(outlined(PANEL, LINE, 14));
        topBar.addView(queueButton, new LinearLayout.LayoutParams(dp(42), dp(42)));
        queueButton.setOnClickListener(v -> showQueueDialog());
        view.addView(topBar);

        if (currentTrack == null) {
            view.addView(emptyCard("Pilih lagu dari Beranda, Cari, atau Pustaka."));
            return view;
        }

        int artworkSize = Math.min(dp(300), getResources().getDisplayMetrics().widthPixels - dp(66));
        artworkSize = Math.max(dp(210), artworkSize);
        FrameLayout artFrame = new FrameLayout(this);
        GradientDrawable artBackground = gradient(Color.rgb(119, 77, 59), Color.rgb(27, 24, 22), 25);
        artBackground.setStroke(dp(1), Color.rgb(91, 68, 58));
        artFrame.setBackground(artBackground);
        artFrame.setClipToOutline(true);
        ImageView art = new ImageView(this);
        art.setScaleType(ImageView.ScaleType.CENTER_CROP);
        art.setBackground(rounded(PANEL_ALT, 23));
        art.setClipToOutline(true);
        artFrame.addView(art, new FrameLayout.LayoutParams(artworkSize, artworkSize, Gravity.CENTER));
        TextView sourceBadge = pill(sourceLabel(currentTrack.source).toUpperCase(Locale.ROOT),
                Color.rgb(28, 25, 23), TEXT);
        sourceBadge.setTextSize(9);
        FrameLayout.LayoutParams badgeParams = new FrameLayout.LayoutParams(-2, -2,
                Gravity.BOTTOM | Gravity.LEFT);
        badgeParams.setMargins(dp(12), 0, 0, dp(12));
        artFrame.addView(sourceBadge, badgeParams);
        LinearLayout.LayoutParams artworkParams = new LinearLayout.LayoutParams(-1, artworkSize + dp(16));
        artworkParams.setMargins(0, dp(14), 0, dp(17));
        view.addView(artFrame, artworkParams);
        loadArtwork(art, currentTrack.artworkUrl);

        LinearLayout trackInfo = row();
        trackInfo.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout trackText = column();
        TextView title = serifText(currentTrack.title, 23, TEXT, true);
        title.setMaxLines(2);
        trackText.addView(title);
        TextView artist = text(currentTrack.artist, 13, MUTED, false);
        artist.setMaxLines(1);
        trackText.addView(artist);
        if (!currentTrack.album.isEmpty()) {
            TextView album = text(currentTrack.album, 10, MUTED, false);
            album.setMaxLines(1);
            trackText.addView(album);
        }
        if (!currentTrack.license.isEmpty()) {
            String provider = currentTrack.provider.isEmpty() ? "Openverse" : currentTrack.provider;
            TextView rights = text(provider + " · " + currentTrack.license, 9, MUTED, false);
            rights.setMaxLines(1);
            trackText.addView(rights);
        }
        trackInfo.addView(trackText, new LinearLayout.LayoutParams(0, -2, 1));
        TextView more = pill("⋮", PANEL, TEXT);
        more.setTextSize(21);
        more.setBackground(outlined(PANEL, LINE, 16));
        trackInfo.addView(more, new LinearLayout.LayoutParams(dp(43), dp(43)));
        more.setOnClickListener(v -> showTrackActionsDialog(currentTrack));
        view.addView(trackInfo);

        nowSeek = new SeekBar(this);
        nowSeek.setMax(1000);
        nowSeek.setProgressTintList(android.content.res.ColorStateList.valueOf(ACCENT));
        nowSeek.setThumbTintList(android.content.res.ColorStateList.valueOf(ACCENT));
        nowSeek.setSplitTrack(false);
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
                    if (duration > 0 && duration != C.TIME_UNSET) {
                        controller.seekTo(duration * progress / 1000L);
                    }
                }
            }
            @Override public void onStartTrackingTouch(SeekBar seekBar) {}
            @Override public void onStopTrackingTouch(SeekBar seekBar) {}
        });

        LinearLayout controls = row();
        controls.setGravity(Gravity.CENTER);
        TextView shuffle = text("⤨", 21, controller != null && controller.getShuffleModeEnabled()
                ? ACCENT : MUTED, true);
        TextView previous = text("⏮", 24, TEXT, true);
        nowPlayButton = text("▶", 25, Color.rgb(22, 15, 12), true);
        nowPlayButton.setGravity(Gravity.CENTER);
        nowPlayButton.setBackground(rounded(ACCENT, 40));
        nowPlayButton.setElevation(dp(3));
        TextView next = text("⏭", 24, TEXT, true);
        int repeatMode = controller == null ? Player.REPEAT_MODE_OFF : controller.getRepeatMode();
        TextView repeat = text(repeatMode == Player.REPEAT_MODE_ONE ? "↻¹" : "↻", 21,
                repeatMode == Player.REPEAT_MODE_OFF ? MUTED : ACCENT, true);
        TextView[] controlViews = {shuffle, previous, nowPlayButton, next, repeat};
        for (TextView control : controlViews) {
            LinearLayout.LayoutParams controlParams = new LinearLayout.LayoutParams(0, dp(60), 1);
            controls.addView(control, controlParams);
            control.setGravity(Gravity.CENTER);
        }
        previous.setOnClickListener(v -> { if (controller != null) controller.seekToPreviousMediaItem(); });
        next.setOnClickListener(v -> { if (controller != null) controller.seekToNextMediaItem(); });
        nowPlayButton.setOnClickListener(v -> togglePlayback());
        shuffle.setOnClickListener(v -> {
            if (controller != null) {
                controller.setShuffleModeEnabled(!controller.getShuffleModeEnabled());
                shuffle.setTextColor(controller.getShuffleModeEnabled() ? ACCENT : MUTED);
            }
        });
        repeat.setOnClickListener(v -> {
            if (controller != null) {
                int currentMode = controller.getRepeatMode();
                int nextMode = currentMode == Player.REPEAT_MODE_OFF
                        ? Player.REPEAT_MODE_ALL
                        : (currentMode == Player.REPEAT_MODE_ALL
                        ? Player.REPEAT_MODE_ONE : Player.REPEAT_MODE_OFF);
                controller.setRepeatMode(nextMode);
                repeat.setText(nextMode == Player.REPEAT_MODE_ONE ? "↻¹" : "↻");
                repeat.setTextColor(nextMode == Player.REPEAT_MODE_OFF ? MUTED : ACCENT);
            }
        });
        LinearLayout.LayoutParams controlParams = new LinearLayout.LayoutParams(-1, dp(62));
        controlParams.setMargins(0, dp(8), 0, dp(7));
        view.addView(controls, controlParams);

        LinearLayout actions = row();
        TextView lyrics = pill("♫  Lirik", PANEL, TEXT);
        TextView queue = pill("☷  Antrean", PANEL, TEXT);
        TextView playlist = pill("＋  Playlist", PANEL, TEXT);
        TextView equalizerButton = pill("≋  EQ", PANEL, TEXT);
        for (TextView action : new TextView[]{lyrics, queue, playlist, equalizerButton}) {
            action.setBackground(outlined(PANEL, LINE, 14));
        }
        actions.addView(lyrics, new LinearLayout.LayoutParams(0, dp(43), 1));
        for (TextView action : new TextView[]{queue, playlist, equalizerButton}) {
            LinearLayout.LayoutParams actionParams = new LinearLayout.LayoutParams(0, dp(43), 1);
            actionParams.setMargins(dp(6), 0, 0, 0);
            actions.addView(action, actionParams);
        }
        view.addView(actions);
        lyrics.setOnClickListener(v -> showLyrics());
        queue.setOnClickListener(v -> showQueueDialog());
        playlist.setOnClickListener(v -> showAddToPlaylistDialog(currentTrack));
        equalizerButton.setOnClickListener(v -> showEqualizer());

        updateNowPlayButton();
        updateNowPlayingProgress();
        return view;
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
        if (!track.license.isEmpty()) {
            String provider = track.provider.isEmpty() ? "Openverse" : track.provider;
            TextView rights = text(provider + " · " + track.license, 9, MUTED, false);
            rights.setMaxLines(1);
            card.addView(rights);
        }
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
            item.setPadding(dp(9), dp(9), dp(7), dp(9));
            item.setBackground(outlined(PANEL, LINE, 16));
            ImageView art = coverView(52);
            art.setScaleType(ImageView.ScaleType.CENTER_CROP);
            item.addView(art);
            loadArtwork(art, track.artworkUrl);

            LinearLayout meta = column();
            meta.setPadding(dp(10), 0, dp(4), 0);
            TextView title = text(track.title, 12, TEXT, true);
            title.setMaxLines(1);
            String artistLine = track.artist + "  ·  " + sourceLabel(track.source);
            if (track.durationMs > 0L) artistLine += "  ·  " + formatDuration(track.durationMs);
            TextView artist = text(artistLine, 10, MUTED, false);
            artist.setMaxLines(1);
            meta.addView(title);
            meta.addView(artist);

            boolean playable = !track.playableUrl().isEmpty();
            boolean officialCatalog = "youtube_music".equals(track.source)
                    || "apple_catalog".equals(track.source);
            String playbackLabel;
            if ("audius".equals(track.source) || "openverse".equals(track.source)
                    || "internet_archive".equals(track.source)
                    || "wikimedia_commons".equals(track.source)) {
                playbackLabel = "PUTAR LANGSUNG DI ARYANZZ";
            } else if ("youtube_music".equals(track.source)) {
                playbackLabel = "CARI VERSI PENUH · YOUTUBE MUSIC RESMI";
            } else if ("apple_catalog".equals(track.source)) {
                playbackLabel = "CARI VERSI LAGU PENUH";
            } else if ("local".equals(track.source)) {
                playbackLabel = "FILE DI PERANGKAT";
            } else {
                playbackLabel = playable ? "AUDIO TERSEDIA" : "KATALOG · AUDIO TIDAK TERSEDIA";
            }
            meta.addView(text(playbackLabel, 9,
                    playable || officialCatalog ? ACCENT : MUTED, true));
            if (!track.license.isEmpty()) {
                String provider = track.provider.isEmpty() ? "Openverse" : track.provider;
                TextView license = text(provider + " · " + track.license, 9, MUTED, false);
                license.setMaxLines(1);
                meta.addView(license);
            }
            item.addView(meta, new LinearLayout.LayoutParams(0, -2, 1));

            TextView playAction = text(playable ? "▶" : (officialCatalog ? "⌕" : "›"),
                    16, ACCENT, true);
            playAction.setGravity(Gravity.CENTER);
            item.addView(playAction, new LinearLayout.LayoutParams(dp(32), dp(42)));
            playAction.setOnClickListener(v -> handleTrackTap(track, queue));

            TextView more = text("⋮", 22, MUTED, true);
            more.setGravity(Gravity.CENTER);
            item.addView(more, new LinearLayout.LayoutParams(dp(29), dp(42)));
            more.setOnClickListener(v -> showTrackActionsDialog(track));
            item.setOnClickListener(v -> handleTrackTap(track, queue));

            LinearLayout.LayoutParams itemParams = new LinearLayout.LayoutParams(-1, -2);
            itemParams.setMargins(0, dp(6), 0, 0);
            target.addView(item, itemParams);
            if (i < 8) animateEntrance(item, Math.min(i * 32, 160));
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
            if (q.isEmpty() || (t.title + " " + t.artist).toLowerCase(Locale.ROOT).contains(q)) result.add(t);
        }
        return result;
    }

    private void playFullLengthAlternative(MusicTrack catalogueTrack) {
        if (catalogueTrack == null) return;
        if (catalogueTrack.durationMs <= 0L) {
            showTrackSourceInfo(catalogueTrack);
            toast("Durasi rekaman asli tidak tersedia untuk pencocokan yang akurat.");
            return;
        }
        toast("Mencari versi penuh dengan judul, artis, dan durasi yang cocok…");
        final String query = (catalogueTrack.title + " " + catalogueTrack.artist).trim();
        try {
            searchIo.execute(() -> {
                MusicTrack match = null;
                try {
                    String encoded = URLEncoder.encode(query, StandardCharsets.UTF_8.name());
                    List<MusicTrack> candidates = fetchAudius(
                            "/tracks/search?query=" + encoded + "&limit=30&sort_method=relevant");
                    match = findSameTitleAudiusTrack(catalogueTrack, candidates);
                } catch (Exception error) {
                    Log.w(TAG, "Full-length Audius lookup failed for " + catalogueTrack.title, error);
                }
                if (match == null) {
                    try {
                        match = findSameTitleOpenverseTrack(catalogueTrack,
                                OpenverseSource.search(query, 20));
                    } catch (Exception error) {
                        Log.w(TAG, "Full-length Openverse lookup failed for " + catalogueTrack.title, error);
                    }
                }
                if (match == null) {
                    try {
                        match = findSameTitleArchiveTrack(catalogueTrack,
                                ArchiveSource.search(query, 10));
                    } catch (Exception error) {
                        Log.w(TAG, "Full-length Internet Archive lookup failed for " + catalogueTrack.title, error);
                    }
                }
                if (match == null) {
                    try {
                        match = findSameTitleCommonsTrack(catalogueTrack,
                                WikimediaSource.search(query, 10));
                    } catch (Exception error) {
                        Log.w(TAG, "Full-length Wikimedia lookup failed for " + catalogueTrack.title, error);
                    }
                }

                MusicTrack fullLengthMatch = match;
                main.post(() -> {
                    if (activityDestroyed || isFinishing() || isDestroyed()) return;
                    if (fullLengthMatch == null || fullLengthMatch.playableUrl().isEmpty()) {
                        showTrackSourceInfo(catalogueTrack);
                        toast("Versi penuh dengan durasi yang cocok belum tersedia. Preview singkat tidak diputar.");
                        return;
                    }
                    trackIndex.put(fullLengthMatch.key(), fullLengthMatch);
                    currentTrack = fullLengthMatch;
                    playTrack(fullLengthMatch, Collections.singletonList(fullLengthMatch));
                    toast("Memutar audio penuh dari " + sourceLabel(fullLengthMatch.source) + ".");
                });
            });
        } catch (java.util.concurrent.RejectedExecutionException rejected) {
            Log.w(TAG, "Full-length lookup skipped because the activity is shutting down.", rejected);
            showTrackSourceInfo(catalogueTrack);
        }
    }

    private void handleTrackTap(MusicTrack track, List<MusicTrack> queue) {
        if (track == null) return;
        if ("shazam_chart".equals(track.source)) {
            resolveShazamChartTrack(track);
        } else if ("apple_catalog".equals(track.source) || "youtube_music".equals(track.source)) {
            playFullLengthAlternative(track);
        } else if (track.playableUrl().isEmpty()) {
            showTrackSourceInfo(track);
        } else {
            playTrack(track, queue);
        }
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

    private void resolveShazamChartTrack(MusicTrack chartTrack) {
        if (chartTrack == null) return;
        toast("Mencari versi yang bisa diputar…");
        io.execute(() -> {
            List<MusicTrack> matches = new ArrayList<>();
            MusicTrack selected = null;
            try {
                String query = chartTrack.title + " " + chartTrack.artist;
                matches.addAll(YouTubeMusicSource.searchSongs(query, 12));
                selected = findSameTitleYouTubeTrack(chartTrack, matches);
            } catch (Exception error) {
                Log.w(TAG, "YouTube Music chart match unavailable.", error);
            }
            MusicTrack playable = selected;
            List<MusicTrack> queue = matches;
            main.post(() -> {
                if (playable != null) {
                    trackIndex.put(playable.key(), playable);
                    playTrack(playable, queue);
                    toast("Memutar hasil yang cocok dari YouTube Music.");
                } else {
                    toast("Versi yang cocok belum ditemukan. Coba cari judulnya di tab Cari.");
                }
            });
        });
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
            if (completedSources.incrementAndGet() >= 5) trendingLoadComplete = true;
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
        final int requestId = ++searchGeneration;
        final String sourceFilter = openverseSourceFilter;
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
            } catch (Exception error) {
                Log.w(TAG, "YouTube Music catalogue search failed.", error);
            }
            publishSearchResults(requestId, tracks, collections, completedSources);
        }));

        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try {
                String encoded = URLEncoder.encode(query.trim(), StandardCharsets.UTF_8.name());
                tracks.addAll(fetchAudius("/tracks/search?query=" + encoded + "&limit=30&sort_method=relevant"));
            } catch (Exception error) {
                Log.w(TAG, "Audius search failed.", error);
            }
            publishSearchResults(requestId, tracks, new ArrayList<>(), completedSources);
        }));

        searchTasks.add(searchIo.submit(() -> {
            List<MusicTrack> tracks = new ArrayList<>();
            try {
                tracks.addAll(OpenverseSource.search(query.trim(), 20, sourceFilter));
            } catch (Exception error) {
                Log.w(TAG, "Openverse audio search failed.", error);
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
    }

    private void publishSearchResults(int requestId, List<MusicTrack> tracks,
                                      List<MusicCollection> collections, int[] completedSources) {
        main.post(() -> {
            if (activityDestroyed || isFinishing() || isDestroyed()) return;
            if (requestId != searchGeneration) return;
            if (tracks != null) {
                for (MusicTrack track : tracks) {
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
            if (completedSources[0] >= 6) searchTasks.clear();
            if ("search".equals(page)) refreshCurrentPagePreservingScroll();
            if (completedSources[0] >= 6 && searchResults.isEmpty() && collectionResults.isEmpty()) {
                toast("Tidak ada hasil online. Coba kata kunci lain.");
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
        String body = httpGet("https://api.audius.co/v1" + path + separator + "app_name=ARYANZZMusic", 18000);
        JSONArray data = new JSONObject(body).optJSONArray("data");
        List<MusicTrack> tracks = new ArrayList<>();
        if (data == null) return tracks;
        for (int i = 0; i < data.length(); i++) {
            JSONObject o = data.optJSONObject(i);
            if (o == null) continue;
            boolean streamable = o.has("isStreamable")
                    ? o.optBoolean("isStreamable", true)
                    : o.optBoolean("is_streamable", true);
            String id = o.optString("id", "");
            if (id.isEmpty() || !streamable) continue;
            JSONObject user = o.optJSONObject("user");
            String artist = user == null ? "Audius artist"
                    : user.optString("name", user.optString("handle", "Audius artist"));
            JSONObject art = o.optJSONObject("artwork");
            String artwork = "";
            if (art != null) artwork = art.optString("_480x480", art.optString("480x480", art.optString("_150x150", "")));
            String permalink = o.optString("permalink", "");
            String sourceUrl = permalink.startsWith("http") ? permalink
                    : permalink.startsWith("/") ? "https://audius.co" + permalink : "";
            tracks.add(new MusicTrack(id, o.optString("title", "Untitled"), artist,
                    o.optString("album", ""), artwork, "", "audius", sourceUrl,
                    o.optLong("duration", 0L) * 1000L,
                    o.optBoolean("downloadable", o.optBoolean("is_downloadable", false))));
        }
        return tracks;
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
        playbackFallbackAttempted.remove(track.key());
        if (track.playableUrl().isEmpty()) {
            if (!track.sourceUrl.isEmpty()) showTrackSourceInfo(track);
            else toast("Sumber ini hanya menyediakan data katalog, bukan audio untuk diputar.");
            return;
        }
        if (controller == null) {
            pendingTrack = track;
            pendingQueue = queue == null ? Collections.singletonList(track) : new ArrayList<>(queue);
            toast("Menyiapkan pemutar…");
            return;
        }

        // Mixed catalogue search results can contain Apple/YouTube metadata rows.
        // Keep only playable audio in the automatic queue to avoid dead stops.
        List<MusicTrack> playQueue = new ArrayList<>();
        boolean selectedIncluded = false;
        if (queue != null) {
            for (MusicTrack item : queue) {
                if (item == null || item.playableUrl().isEmpty()) continue;
                boolean duplicate = false;
                for (MusicTrack existing : playQueue) {
                    if (existing.key().equals(item.key())) { duplicate = true; break; }
                }
                if (!duplicate) playQueue.add(item);
                if (item.key().equals(track.key())) selectedIncluded = true;
            }
        }
        if (!selectedIncluded) playQueue.add(0, track);
        if (playQueue.isEmpty()) {
            toast("Tidak ada audio yang bisa diputar dalam antrean ini.");
            return;
        }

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

    private void handleYouTubePlaybackFallback(PlaybackException error) {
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
                    || wantedArtist.contains(candidateArtist))
                    && durationCompatible(original, candidate)) {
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
                    || wantedArtist.contains(candidateArtist))
                    && durationCompatible(original, candidate)) {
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
            if (candidate == null || !"wikimedia_commons".equals(candidate.source)) continue;
            if (!wantedTitle.equals(normalizeTrackTitle(candidate.title))) continue;
            String candidateArtist = normalizeTrackTitle(candidate.artist);
            if (!candidateArtist.isEmpty()
                    && (candidateArtist.equals(wantedArtist)
                    || candidateArtist.contains(wantedArtist)
                    || wantedArtist.contains(candidateArtist))
                    && durationCompatible(original, candidate)) {
                return candidate;
            }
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
            if (candidate == null || !"internet_archive".equals(candidate.source)) continue;
            if (!wantedTitle.equals(normalizeTrackTitle(candidate.title))) continue;
            String candidateArtist = normalizeTrackTitle(candidate.artist);
            if (!candidateArtist.isEmpty()
                    && (candidateArtist.equals(wantedArtist)
                    || candidateArtist.contains(wantedArtist)
                    || wantedArtist.contains(candidateArtist))
                    && durationCompatible(original, candidate)) {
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
        if (show && miniPlayer.getVisibility() != LinearLayout.VISIBLE) {
            miniPlayer.animate().cancel();
            miniPlayer.setAlpha(0f);
            miniPlayer.setTranslationY(dp(12));
            miniPlayer.setVisibility(LinearLayout.VISIBLE);
            miniPlayer.animate().alpha(1f).translationY(0f).setDuration(220)
                    .setInterpolator(new android.view.animation.DecelerateInterpolator()).start();
        } else if (!show && miniPlayer.getVisibility() != LinearLayout.GONE) {
            miniPlayer.animate().cancel();
            miniPlayer.setVisibility(LinearLayout.GONE);
            miniPlayer.setAlpha(1f);
            miniPlayer.setTranslationY(0f);
        }
        if (currentTrack != null) {
            miniTitle.setText(currentTrack.title);
            miniArtist.setText(currentTrack.artist);
            miniPlay.setText(controller != null && controller.isPlaying() ? "Ⅱ" : "▶");
            if (miniArtView != null) loadArtwork(miniArtView, currentTrack.artworkUrl);
        }
        updateMiniPlayerProgress();
    }

    private void animateEntrance(View view, int delayMs) {
        if (view == null) return;
        view.animate().cancel();
        view.setAlpha(0f);
        view.setTranslationY(dp(10));
        view.animate().alpha(1f).translationY(0f)
                .setStartDelay(Math.max(0, Math.min(180, delayMs)))
                .setDuration(230)
                .setInterpolator(new android.view.animation.DecelerateInterpolator())
                .start();
    }

    private boolean durationCompatible(MusicTrack original, MusicTrack candidate) {
        if (original == null || candidate == null
                || original.durationMs <= 0L || candidate.durationMs <= 0L) return false;
        return Math.abs(original.durationMs - candidate.durationMs) <= 8000L;
    }

    private void updateMiniPlayerProgress() {
        if (miniProgressTrack == null || miniProgressFill == null) return;
        long duration = controller == null ? 0L : controller.getDuration();
        if (duration <= 0L || duration == C.TIME_UNSET) {
            duration = currentTrack == null ? 0L : currentTrack.durationMs;
        }
        long position = controller == null ? 0L : Math.max(0L, controller.getCurrentPosition());
        int width = miniProgressTrack.getWidth();
        if (width <= 0) {
            miniProgressTrack.post(this::updateMiniPlayerProgress);
            return;
        }
        float fraction = duration <= 0L ? 0f : Math.max(0f, Math.min(1f,
                (float) position / (float) duration));
        FrameLayout.LayoutParams params = (FrameLayout.LayoutParams) miniProgressFill.getLayoutParams();
        params.width = Math.max(0, Math.min(width, Math.round(width * fraction)));
        miniProgressFill.setLayoutParams(params);
    }

    private void updateNavigation() {
        if (bottomNav == null) return;
        String active = "now".equals(page) ? "home" : ("playlists".equals(page) ? "library" : page);
        String[] pages = {"home", "search", "library"};
        for (int i = 0; i < bottomNav.getChildCount(); i++) {
            LinearLayout cell = (LinearLayout) bottomNav.getChildAt(i);
            boolean selected = pages[i].equals(active);
            cell.setBackground(selected ? rounded(Color.rgb(68, 48, 42), 13) : null);
            for (int j = 0; j < cell.getChildCount(); j++) {
                ((TextView) cell.getChildAt(j)).setTextColor(selected ? Color.rgb(233, 161, 132) : MUTED);
            }
        }
    }

    private void updateNowPlayButton() {
        if (nowPlayButton != null) {
            nowPlayButton.setText(controller != null && controller.isPlaying() ? "Ⅱ" : "▶");
        }
    }

    private void updateNowPlayingProgress() {
        if (nowSeek == null || nowTime == null || nowDuration == null || controller == null
                || !"now".equals(page)) return;
        long actualDuration = controller.getDuration();
        long displayDuration = actualDuration > 0 && actualDuration != C.TIME_UNSET
                ? actualDuration : (currentTrack == null ? 0L : currentTrack.durationMs);
        long position = Math.max(0L, controller.getCurrentPosition());
        if (displayDuration <= 0L) {
            nowSeek.setProgress(0);
            nowDuration.setText("--:--");
        } else {
            updatingSeek = true;
            nowSeek.setProgress((int) Math.max(0, Math.min(1000,
                    position * 1000L / displayDuration)));
            updatingSeek = false;
            nowDuration.setText(formatDuration(displayDuration));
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
        if (uri == null) return;
        try {
            getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (Exception ignored) {}
        MediaMetadataRetriever retriever = new MediaMetadataRetriever();
        String title = uri.getLastPathSegment() == null ? "Audio lokal" : uri.getLastPathSegment();
        String artist = "File dari perangkat";
        String album = "";
        long duration = 0L;
        String artwork = "";
        try {
            retriever.setDataSource(this, uri);
            String extracted = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE);
            if (extracted != null && !extracted.trim().isEmpty()) title = extracted.trim();
            extracted = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST);
            if (extracted != null && !extracted.trim().isEmpty()) artist = extracted.trim();
            extracted = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUM);
            if (extracted != null) album = extracted;
            extracted = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            if (extracted != null) duration = Long.parseLong(extracted);
            byte[] picture = retriever.getEmbeddedPicture();
            if (picture != null && picture.length > 0) {
                File dir = new File(getFilesDir(), "music-artwork");
                if (!dir.exists()) dir.mkdirs();
                File image = new File(dir, Integer.toHexString(uri.toString().hashCode()) + ".jpg");
                try (FileOutputStream output = new FileOutputStream(image)) {
                    output.write(picture);
                }
                artwork = Uri.fromFile(image).toString();
            }
        } catch (Exception ignored) {
        } finally {
            try { retriever.release(); } catch (Exception ignored) {}
        }
        MusicTrack track = new MusicTrack(uri.toString(), title, artist, album,
                artwork, uri.toString(), "local", "", duration, false);
        saveTrack(track);
        toast("Ditambahkan: " + track.title);
        if ("library".equals(page) || "home".equals(page)) showPage(page);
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
            details.append("\nDurasi rekaman katalog: ").append(formatDuration(track.durationMs));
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
        details.append("\n\nStatus audio: ")
                .append(track.playableUrl().isEmpty()
                        ? "Metadata katalog — bukan stream audio penuh."
                        : "Stream audio tersedia; durasi pemutar mengikuti audio yang benar-benar dimuat.");
        if ("apple_catalog".equals(track.source)) {
            details.append("\n\nPreview Apple Music yang singkat tidak digunakan sebagai pemutar utama. ARYANZZ mencoba mencari stream penuh yang cocok berdasarkan judul, artis, dan durasi. Jika tidak ditemukan, gunakan layanan Apple Music resmi. Akses lagu penuh mengikuti akun, langganan, wilayah, dan ketentuan penyedia.");
        } else if ("youtube_music".equals(track.source)) {
            details.append("\n\nARYANZZ tidak mengekstrak audio YouTube. Aplikasi mencoba mencocokkan versi penuh dari penyedia stream lain; jika tidak tersedia, gunakan pemutar YouTube Music resmi. Akses mengikuti akun dan ketentuan YouTube.");
        } else {
            details.append("\n\nPemutaran langsung di ARYANZZ hanya tersedia jika sumber menyediakan stream yang dapat diputar dan penggunaannya diizinkan.");
        }
        if (track.license != null && !track.license.isEmpty()) {
            details.append(" Informasi lisensi dan atribusi tetap mengikuti sumber asli.");
        }
        details.append(" ARYANZZ mempertahankan informasi lisensi dan atribusi sesuai data sumber; metadata katalog tidak berarti kepemilikan rekaman.");

        AlertDialog.Builder dialog = new AlertDialog.Builder(this)
                .setTitle("Info sumber")
                .setMessage(details.toString())
                .setNegativeButton("Tutup", null);
        if (track.sourceUrl != null && track.sourceUrl.startsWith("https://")) {
            dialog.setPositiveButton("Buka layanan resmi", (ignored, which) -> openExternalUrl(track.sourceUrl));
        }
        dialog.show();
    }

    private void toggleFavorite(MusicTrack track) {
        saveTrack(track);
        if (favorites.contains(track.key())) favorites.remove(track.key());
        else favorites.add(track.key());
        persistStore();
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
        int count = controller.getMediaItemCount();
        int currentIndex = controller.getCurrentMediaItemIndex();
        String[] labels = new String[count];
        for (int i = 0; i < count; i++) {
            MediaItem item = controller.getMediaItemAt(i);
            MusicTrack track = item == null ? null : trackIndex.get(item.mediaId);
            String label = track == null ? "Audio " + (i + 1)
                    : track.title + " — " + track.artist;
            labels[i] = (i == currentIndex ? "▶  " : "") + label;
        }
        new AlertDialog.Builder(this)
                .setTitle("Antrean pemutaran")
                .setItems(labels, (dialog, which) -> {
                    if (controller != null) {
                        controller.seekToDefaultPosition(which);
                        controller.play();
                    }
                })
                .setPositiveButton("Tutup", null)
                .show();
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

    private void loadArtwork(ImageView target, String address) {
        target.setBackground(gradient(Color.rgb(133, 81, 60), Color.rgb(41, 35, 33), 16));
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
        image.setBackground(gradient(Color.rgb(133, 81, 60), Color.rgb(41, 35, 33), 14));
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
        tile.setBackground(outlined(PANEL, LINE, 16));
        tile.addView(text(glyph, 22, ACCENT, true));
        TextView name = serifText(title, 20, TEXT, true);
        name.setPadding(0, dp(3), 0, dp(1));
        tile.addView(name);
        tile.addView(text(subtitle, 10, MUTED, false));
        tile.setOnClickListener(v -> action.run());
        return tile;
    }

    private TextView serifText(String value, int size, int color, boolean bold) {
        TextView v = text(value, size, color, bold);
        v.setTypeface(Typeface.create("serif", bold ? Typeface.BOLD : Typeface.NORMAL));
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
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(dp(radiusDp));
        return d;
    }

    private GradientDrawable gradient(int first, int second, int radiusDp) {
        GradientDrawable d = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{first, second});
        d.setCornerRadius(dp(radiusDp));
        return d;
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
        searchGeneration++;
        cancelSearchTasks();
        main.removeCallbacks(progressTick);
        if (controller != null) controller.removeListener(playerListener);
        if (controllerFuture != null) MediaController.releaseFuture(controllerFuture);
        if (equalizer != null) {
            try { equalizer.release(); } catch (Exception ignored) {}
            equalizer = null;
        }
        io.shutdownNow();
        searchIo.shutdownNow();
        artworkIo.shutdownNow();
        super.onDestroy();
    }
}
