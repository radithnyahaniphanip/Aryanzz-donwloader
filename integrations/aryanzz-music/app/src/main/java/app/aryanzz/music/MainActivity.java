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
import android.view.Gravity;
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
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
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

public final class MainActivity extends ComponentActivity {
    private static final int BG = Color.rgb(8, 10, 20);
    private static final int PANEL = Color.rgb(21, 24, 42);
    private static final int PANEL_ALT = Color.rgb(30, 31, 57);
    private static final int TEXT = Color.rgb(246, 243, 255);
    private static final int MUTED = Color.rgb(163, 164, 190);
    private static final int PURPLE = Color.rgb(185, 107, 255);
    private static final int BLUE = Color.rgb(109, 139, 255);
    private static final String PREFS = "aryanzz_music_local_v1";

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newFixedThreadPool(3);
    private final List<MusicTrack> library = new ArrayList<>();
    private final List<MusicTrack> trending = new ArrayList<>();
    private final List<MusicTrack> searchResults = new ArrayList<>();
    private final List<MusicTrack> history = new ArrayList<>();
    private final Map<String, MusicTrack> trackIndex = new HashMap<>();
    private final Set<String> favorites = new HashSet<>();
    private final LinkedHashMap<String, ArrayList<String>> playlists = new LinkedHashMap<>();

    private LinearLayout root, pageHost, miniPlayer, bottomNav;
    private ScrollView scroll;
    private TextView miniTitle, miniArtist, miniPlay;
    private ImageView miniArtView;
    private String page = "home";
    private String searchQuery = "";
    private String libraryFilter = "all";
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
        }

        @Override
        public void onPlaybackStateChanged(int playbackState) {
            updateMiniPlayer();
            updateNowPlayingProgress();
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
        root.setPadding(dp(0), dp(0), dp(0), dp(0));
        setContentView(root);

        LinearLayout header = row();
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(20), dp(15), dp(18), dp(12));
        TextView brand = text("ARYANZZ", 20, TEXT, true);
        brand.setLetterSpacing(0.16f);
        TextView sub = text("M U S I C", 9, PURPLE, true);
        LinearLayout brandStack = column();
        brandStack.addView(brand);
        brandStack.addView(sub);
        header.addView(brandStack, new LinearLayout.LayoutParams(0, -2, 1));
        TextView profile = pill("⚙", PANEL_ALT, TEXT);
        profile.setTextSize(20);
        profile.setOnClickListener(v -> showPage("profile"));
        header.addView(profile, new LinearLayout.LayoutParams(dp(46), dp(42)));
        root.addView(header);

        scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setClipToPadding(false);
        pageHost = column();
        pageHost.setPadding(dp(18), dp(5), dp(18), dp(22));
        scroll.addView(pageHost);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));

        miniPlayer = row();
        miniPlayer.setGravity(Gravity.CENTER_VERTICAL);
        miniPlayer.setPadding(dp(11), dp(8), dp(10), dp(8));
        miniPlayer.setBackground(rounded(PANEL_ALT, 18));
        miniPlayer.setOnClickListener(v -> showPage("now"));
        miniArtView = coverView(48);
        miniPlayer.addView(miniArtView);
        LinearLayout miniMeta = column();
        miniTitle = text("Belum ada lagu diputar", 13, TEXT, true);
        miniArtist = text("Temukan musik favoritmu", 10, MUTED, false);
        miniMeta.addView(miniTitle);
        miniMeta.addView(miniArtist);
        miniPlayer.addView(miniMeta, new LinearLayout.LayoutParams(0, -2, 1));
        miniPlay = text("▶", 21, PURPLE, true);
        miniPlay.setGravity(Gravity.CENTER);
        miniPlay.setOnClickListener(v -> togglePlayback());
        miniPlayer.addView(miniPlay, new LinearLayout.LayoutParams(dp(42), dp(42)));
        LinearLayout.LayoutParams miniParams = new LinearLayout.LayoutParams(-1, -2);
        miniParams.setMargins(dp(12), dp(4), dp(12), dp(5));
        root.addView(miniPlayer, miniParams);
        miniPlayer.setVisibility(LinearLayout.GONE);

        bottomNav = row();
        bottomNav.setGravity(Gravity.CENTER);
        bottomNav.setPadding(dp(4), dp(7), dp(4), dp(8));
        bottomNav.setBackgroundColor(Color.rgb(13, 14, 27));
        String[][] nav = {
                {"⌂", "Beranda", "home"},
                {"⌕", "Cari", "search"},
                {"▤", "Koleksi", "library"},
                {"♫", "Playlist", "playlists"},
                {"◉", "Profil", "profile"}
        };
        for (String[] item : nav) {
            LinearLayout cell = column();
            cell.setGravity(Gravity.CENTER);
            TextView icon = text(item[0], 19, MUTED, true);
            TextView name = text(item[1], 9, MUTED, true);
            icon.setGravity(Gravity.CENTER);
            name.setGravity(Gravity.CENTER);
            cell.addView(icon);
            cell.addView(name);
            cell.setPadding(dp(3), dp(4), dp(3), dp(3));
            cell.setOnClickListener(v -> showPage(item[2]));
            bottomNav.addView(cell, new LinearLayout.LayoutParams(0, -2, 1));
        }
        root.addView(bottomNav);
    }

    private void connectPlaybackService() {
        SessionToken token = new SessionToken(this, new ComponentName(this, MusicPlaybackService.class));
        controllerFuture = new MediaController.Builder(this, token).buildAsync();
        controllerFuture.addListener(() -> {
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
                toast("Pemutar belum dapat disiapkan. Coba buka ulang aplikasi.");
            }
        }, ContextCompat.getMainExecutor(this));
    }

    private void showPage(String target) {
        page = target;
        pageHost.removeAllViews();
        main.removeCallbacks(progressTick);
        switch (target) {
            case "search": pageHost.addView(buildSearchPage()); break;
            case "library": pageHost.addView(buildLibraryPage()); break;
            case "playlists": pageHost.addView(buildPlaylistsPage()); break;
            case "profile": pageHost.addView(buildProfilePage()); break;
            case "now": pageHost.addView(buildNowPlayingPage()); main.post(progressTick); break;
            default: page = "home"; pageHost.addView(buildHomePage()); break;
        }
        updateNavigation();
        updateMiniPlayer();
        scroll.scrollTo(0, 0);
    }

    private LinearLayout buildHomePage() {
        LinearLayout pageView = column();
        LinearLayout hero = column();
        hero.setPadding(dp(19), dp(19), dp(18), dp(18));
        hero.setBackground(gradient(PANEL_ALT, Color.rgb(53, 34, 93), 24));
        TextView eyebrow = text("YOUR MUSIC, YOUR WORLD", 10, Color.rgb(220, 190, 255), true);
        eyebrow.setLetterSpacing(0.14f);
        hero.addView(eyebrow);
        TextView headline = text("Temukan Musik Favoritmu", 25, TEXT, true);
        headline.setPadding(0, dp(10), 0, dp(5));
        hero.addView(headline);
        hero.addView(text("Jelajahi musik dari berbagai genre dan dengarkan sesuai suasana hatimu.", 12, Color.rgb(214, 207, 236), false));
        TextView explore = pill("Jelajahi musik  →", PURPLE, BG);
        LinearLayout.LayoutParams exploreParams = new LinearLayout.LayoutParams(-2, dp(42));
        exploreParams.setMargins(0, dp(15), 0, 0);
        hero.addView(explore, exploreParams);
        explore.setOnClickListener(v -> showPage("search"));
        pageView.addView(hero);

        addSection(pageView, "Mood & Genre", "Pilih suasana", null);
        LinearLayout genres = row();
        genres.setOrientation(LinearLayout.HORIZONTAL);
        for (String genre : new String[]{"Pop", "Electronic", "Hip-Hop", "Rock", "Jazz", "Chill"}) {
            TextView chip = pill(genre, PANEL, TEXT);
            LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(-2, dp(37));
            cp.setMargins(0, 0, dp(8), 0);
            genres.addView(chip, cp);
            chip.setOnClickListener(v -> {
                searchQuery = genre;
                searchAudius(genre);
                showPage("search");
            });
        }
        HorizontalScrollView genreScroll = new HorizontalScrollView(this);
        genreScroll.setHorizontalScrollBarEnabled(false);
        genreScroll.addView(genres);
        pageView.addView(genreScroll);

        addSection(pageView, "Untuk Kamu", "Musik online", () -> showPage("search"));
        if (trending.isEmpty()) {
            pageView.addView(text("Sedang memuat katalog musik…", 12, MUTED, false));
        } else {
            HorizontalScrollView cardsScroll = new HorizontalScrollView(this);
            cardsScroll.setHorizontalScrollBarEnabled(false);
            LinearLayout cards = row();
            for (MusicTrack track : trending.subList(0, Math.min(10, trending.size()))) {
                cards.addView(horizontalTrackCard(track, trending));
            }
            cardsScroll.addView(cards);
            pageView.addView(cardsScroll);
        }

        addSection(pageView, "Baru Diputar", "Riwayat", () -> showPage("library"));
        if (history.isEmpty()) pageView.addView(emptyCard("Lagu yang kamu putar akan muncul di sini."));
        else addTrackRows(pageView, history, Math.min(5, history.size()));

        addSection(pageView, "Koleksi Pribadi", "Buka koleksi", () -> showPage("library"));
        if (library.isEmpty()) pageView.addView(emptyCard("Tambahkan MP3 dari perangkat atau simpan lagu dari katalog online."));
        else addTrackRows(pageView, library, Math.min(4, library.size()));
        return pageView;
    }

    private LinearLayout buildSearchPage() {
        LinearLayout view = column();
        view.addView(text("DISCOVER", 10, PURPLE, true));
        view.addView(text("Cari Musik", 27, TEXT, true));
        view.addView(text("Cari lagu dan artis di katalog musik online.", 12, MUTED, false));
        LinearLayout searchRow = row();
        EditText query = new EditText(this);
        query.setSingleLine(true);
        query.setTextColor(TEXT);
        query.setHintTextColor(MUTED);
        query.setHint("Judul lagu atau nama artis…");
        query.setText(searchQuery);
        query.setPadding(dp(14), dp(8), dp(12), dp(8));
        query.setBackground(rounded(PANEL, 15));
        query.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        query.setInputType(InputType.TYPE_CLASS_TEXT);
        searchRow.addView(query, new LinearLayout.LayoutParams(0, dp(50), 1));
        TextView search = pill("Cari", PURPLE, BG);
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(dp(68), dp(50));
        sp.setMargins(dp(8), 0, 0, 0);
        searchRow.addView(search, sp);
        view.addView(searchRow);
        Runnable runSearch = () -> {
            searchQuery = query.getText().toString().trim();
            if (!searchQuery.isEmpty()) searchAudius(searchQuery);
        };
        search.setOnClickListener(v -> runSearch.run());
        query.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_SEARCH) { runSearch.run(); return true; }
            return false;
        });

        view.addView(text("Koleksi di perangkat", 16, TEXT, true));
        List<MusicTrack> localMatches = filterLocal(searchQuery);
        if (localMatches.isEmpty()) view.addView(emptyCard("Belum ada lagu lokal yang cocok."));
        else addTrackRows(view, localMatches, localMatches.size());

        view.addView(text("Hasil Online", 16, TEXT, true));
        if (searchResults.isEmpty()) view.addView(emptyCard("Masukkan judul atau artis, lalu tekan Cari."));
        else addTrackRows(view, searchResults, searchResults.size());
        return view;
    }

    private LinearLayout buildLibraryPage() {
        LinearLayout view = column();
        view.addView(text("YOUR COLLECTION", 10, PURPLE, true));
        view.addView(text("Koleksi Musik", 27, TEXT, true));
        view.addView(text(library.size() + " lagu tersimpan di perangkat ini", 12, MUTED, false));
        LinearLayout actions = row();
        TextView all = pill("Semua", "all".equals(libraryFilter) ? PURPLE : PANEL, "all".equals(libraryFilter) ? BG : TEXT);
        TextView liked = pill("♡ Favorit", "favorites".equals(libraryFilter) ? PURPLE : PANEL, "favorites".equals(libraryFilter) ? BG : TEXT);
        actions.addView(all, new LinearLayout.LayoutParams(0, dp(42), 1));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, dp(42), 1);
        lp.setMargins(dp(8), 0, 0, 0);
        actions.addView(liked, lp);
        view.addView(actions);
        all.setOnClickListener(v -> { libraryFilter = "all"; showPage("library"); });
        liked.setOnClickListener(v -> { libraryFilter = "favorites"; showPage("library"); });

        List<MusicTrack> list = new ArrayList<>();
        for (MusicTrack t : library) if ("all".equals(libraryFilter) || favorites.contains(t.key())) list.add(t);
        if (list.isEmpty()) view.addView(emptyCard("Koleksimu masih kosong. Impor MP3 atau simpan lagu online."));
        else addTrackRows(view, list, list.size());

        TextView importButton = pill("＋ Tambah MP3 dari perangkat", PANEL_ALT, TEXT);
        LinearLayout.LayoutParams ip = new LinearLayout.LayoutParams(-1, dp(48));
        ip.setMargins(0, dp(15), 0, 0);
        view.addView(importButton, ip);
        importButton.setOnClickListener(v -> openAudioPicker());
        return view;
    }

    private LinearLayout buildPlaylistsPage() {
        LinearLayout view = column();
        view.addView(text("YOUR PLAYLISTS", 10, PURPLE, true));
        view.addView(text(selectedPlaylist == null ? "Playlist Saya" : selectedPlaylist, 27, TEXT, true));
        if (selectedPlaylist != null) {
            TextView back = pill("← Semua playlist", PANEL, TEXT);
            view.addView(back);
            back.setOnClickListener(v -> { selectedPlaylist = null; showPage("playlists"); });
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

        TextView create = pill("＋ Buat Playlist", PURPLE, BG);
        view.addView(create);
        create.setOnClickListener(v -> createPlaylist());
        if (playlists.isEmpty()) view.addView(emptyCard("Buat playlist pribadi untuk mengelompokkan lagu favoritmu."));
        for (Map.Entry<String, ArrayList<String>> entry : playlists.entrySet()) {
            LinearLayout card = row();
            card.setGravity(Gravity.CENTER_VERTICAL);
            card.setPadding(dp(14), dp(14), dp(14), dp(14));
            card.setBackground(rounded(PANEL, 16));
            LinearLayout meta = column();
            meta.addView(text("♫  " + entry.getKey(), 15, TEXT, true));
            meta.addView(text(entry.getValue().size() + " lagu", 11, MUTED, false));
            card.addView(meta, new LinearLayout.LayoutParams(0, -2, 1));
            card.addView(text("›", 26, PURPLE, true));
            LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(-1, -2);
            cp.setMargins(0, dp(8), 0, 0);
            view.addView(card, cp);
            card.setOnClickListener(v -> { selectedPlaylist = entry.getKey(); showPage("playlists"); });
        }
        return view;
    }

    private LinearLayout buildProfilePage() {
        LinearLayout view = column();
        LinearLayout hero = column();
        hero.setPadding(dp(18), dp(18), dp(18), dp(18));
        hero.setBackground(gradient(Color.rgb(44, 27, 75), PANEL, 22));
        hero.addView(text("ARYANZZ MUSIC", 11, PURPLE, true));
        hero.addView(text("Your Sound, Your Space", 22, TEXT, true));
        hero.addView(text("Musik lokal dan online dalam satu tempat.", 12, MUTED, false));
        view.addView(hero);
        addProfileAction(view, "＋", "Tambah MP3 dari perangkat", "Pilih audio melalui pemilih file Android", this::openAudioPicker);
        addProfileAction(view, "↗", "Tambahkan Streaming URL", "Putar tautan audio HTTPS yang kamu miliki izinnya", this::showAddStreamDialog);
        addProfileAction(view, "≋", "Audio Equalizer", "Atur karakter suara jika perangkat mendukung", this::showEqualizer);
        addProfileAction(view, "♫", "Lirik Lagu", "Cari lirik berdasarkan judul dan artis", this::showLyrics);
        addProfileAction(view, "◈", "Tentang ARYANZZ Music", "Aplikasi musik original ARYANZZ", () ->
                new AlertDialog.Builder(this).setTitle("ARYANZZ Music")
                        .setMessage("Dibuat sebagai aplikasi musik original. Katalog online pertama menggunakan Audius. Musik lokal tetap berada di perangkat.")
                        .setPositiveButton("Tutup", null).show());
        return view;
    }

    private LinearLayout buildNowPlayingPage() {
        LinearLayout view = column();
        TextView back = pill("← Kembali", PANEL, TEXT);
        view.addView(back);
        back.setOnClickListener(v -> showPage("home"));
        view.addView(text("NOW PLAYING", 10, PURPLE, true));
        if (currentTrack == null) {
            view.addView(emptyCard("Pilih lagu dari Beranda, Cari, atau Koleksi."));
            return view;
        }

        FrameLayout artFrame = new FrameLayout(this);
        artFrame.setBackground(gradient(Color.rgb(65, 35, 111), Color.rgb(21, 30, 67), 26));
        ImageView art = new ImageView(this);
        art.setScaleType(ImageView.ScaleType.CENTER_CROP);
        FrameLayout.LayoutParams artParams = new FrameLayout.LayoutParams(dp(250), dp(250), Gravity.CENTER);
        artFrame.addView(art, artParams);
        LinearLayout.LayoutParams afp = new LinearLayout.LayoutParams(-1, dp(278));
        afp.setMargins(0, dp(10), 0, dp(15));
        view.addView(artFrame, afp);
        loadArtwork(art, currentTrack.artworkUrl);

        TextView title = text(currentTrack.title, 22, TEXT, true);
        title.setGravity(Gravity.CENTER);
        view.addView(title);
        TextView artist = text(currentTrack.artist, 13, MUTED, false);
        artist.setGravity(Gravity.CENTER);
        view.addView(artist);

        nowSeek = new SeekBar(this);
        nowSeek.setMax(1000);
        nowSeek.setProgressTintList(android.content.res.ColorStateList.valueOf(PURPLE));
        nowSeek.setThumbTintList(android.content.res.ColorStateList.valueOf(PURPLE));
        view.addView(nowSeek);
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
        TextView shuffle = text("⤨", 23, MUTED, true);
        TextView previous = text("|◀", 25, TEXT, true);
        nowPlayButton = text("▶", 27, BG, true);
        nowPlayButton.setGravity(Gravity.CENTER);
        nowPlayButton.setBackground(rounded(PURPLE, 40));
        TextView next = text("▶|", 25, TEXT, true);
        TextView repeat = text("↻", 23, MUTED, true);
        for (TextView control : new TextView[]{shuffle, previous, nowPlayButton, next, repeat}) {
            LinearLayout.LayoutParams c = new LinearLayout.LayoutParams(0, dp(58), 1);
            controls.addView(control, c);
            control.setGravity(Gravity.CENTER);
        }
        previous.setOnClickListener(v -> { if (controller != null) controller.seekToPreviousMediaItem(); });
        next.setOnClickListener(v -> { if (controller != null) controller.seekToNextMediaItem(); });
        nowPlayButton.setOnClickListener(v -> togglePlayback());
        shuffle.setOnClickListener(v -> {
            if (controller != null) {
                controller.setShuffleModeEnabled(!controller.getShuffleModeEnabled());
                shuffle.setTextColor(controller.getShuffleModeEnabled() ? PURPLE : MUTED);
            }
        });
        repeat.setOnClickListener(v -> {
            if (controller != null) {
                int mode = controller.getRepeatMode() == Player.REPEAT_MODE_ALL
                        ? Player.REPEAT_MODE_OFF : Player.REPEAT_MODE_ALL;
                controller.setRepeatMode(mode);
                repeat.setTextColor(mode == Player.REPEAT_MODE_ALL ? PURPLE : MUTED);
            }
        });
        LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(-1, dp(65));
        cp.setMargins(0, dp(10), 0, dp(6));
        view.addView(controls, cp);

        LinearLayout more = row();
        TextView lyrics = pill("♫  Lirik", PANEL_ALT, TEXT);
        TextView favorite = pill(favorites.contains(currentTrack.key()) ? "♥ Disukai" : "♡ Favorit", PANEL_ALT, TEXT);
        TextView add = pill("＋ Playlist", PANEL_ALT, TEXT);
        more.addView(lyrics, new LinearLayout.LayoutParams(0, dp(43), 1));
        LinearLayout.LayoutParams mp = new LinearLayout.LayoutParams(0, dp(43), 1);
        mp.setMargins(dp(6), 0, 0, 0);
        more.addView(favorite, mp);
        LinearLayout.LayoutParams ap = new LinearLayout.LayoutParams(0, dp(43), 1);
        ap.setMargins(dp(6), 0, 0, 0);
        more.addView(add, ap);
        view.addView(more);
        lyrics.setOnClickListener(v -> showLyrics());
        favorite.setOnClickListener(v -> { toggleFavorite(currentTrack); showPage("now"); });
        add.setOnClickListener(v -> showAddToPlaylistDialog(currentTrack));
        updateNowPlayButton();
        updateNowPlayingProgress();
        return view;
    }

    private LinearLayout horizontalTrackCard(MusicTrack track, List<MusicTrack> queue) {
        LinearLayout card = column();
        card.setPadding(dp(9), dp(9), dp(9), dp(9));
        card.setBackground(rounded(PANEL, 16));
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
        card.setOnClickListener(v -> playTrack(track, queue));
        card.setLayoutParams(cp);
        return card;
    }

    private void addTrackRows(LinearLayout target, List<MusicTrack> tracks, int limit) {
        List<MusicTrack> queue = new ArrayList<>(tracks);
        for (int i = 0; i < Math.min(limit, tracks.size()); i++) {
            MusicTrack track = tracks.get(i);
            LinearLayout item = row();
            item.setGravity(Gravity.CENTER_VERTICAL);
            item.setPadding(dp(9), dp(8), dp(7), dp(8));
            item.setBackground(rounded(PANEL, 15));
            ImageView art = coverView(50);
            art.setScaleType(ImageView.ScaleType.CENTER_CROP);
            item.addView(art);
            loadArtwork(art, track.artworkUrl);
            LinearLayout meta = column();
            meta.setPadding(dp(10), 0, dp(4), 0);
            TextView title = text(track.title, 12, TEXT, true);
            title.setMaxLines(1);
            TextView artist = text(track.artist + "  ·  " + sourceLabel(track.source), 10, MUTED, false);
            artist.setMaxLines(1);
            meta.addView(title);
            meta.addView(artist);
            item.addView(meta, new LinearLayout.LayoutParams(0, -2, 1));
            TextView more = text("⋮", 22, MUTED, true);
            more.setGravity(Gravity.CENTER);
            item.addView(more, new LinearLayout.LayoutParams(dp(32), dp(42)));
            more.setOnClickListener(v -> showTrackActionsDialog(track));
            item.setOnClickListener(v -> playTrack(track, queue));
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
        TextView more = text(action, 10, PURPLE, true);
        head.addView(more);
        if (click != null) more.setOnClickListener(v -> click.run());
        target.addView(head);
    }

    private void addProfileAction(LinearLayout target, String icon, String title, String description, Runnable action) {
        LinearLayout card = row();
        card.setGravity(Gravity.CENTER_VERTICAL);
        card.setPadding(dp(13), dp(13), dp(12), dp(13));
        card.setBackground(rounded(PANEL, 16));
        TextView glyph = text(icon, 22, PURPLE, true);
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

    private void loadTrending() {
        io.execute(() -> {
            List<MusicTrack> result;
            try { result = fetchAudius("/tracks/trending?limit=18"); }
            catch (Exception e) { result = new ArrayList<>(); }
            List<MusicTrack> finalResult = result;
            main.post(() -> {
                trending.clear();
                trending.addAll(finalResult);
                for (MusicTrack t : trending) trackIndex.put(t.key(), t);
                if ("home".equals(page)) showPage("home");
            });
        });
    }

    private void searchAudius(String query) {
        if (query == null || query.trim().isEmpty()) return;
        toast("Mencari musik online…");
        io.execute(() -> {
            List<MusicTrack> result;
            try {
                String encoded = URLEncoder.encode(query.trim(), StandardCharsets.UTF_8.name());
                result = fetchAudius("/tracks/search?query=" + encoded + "&limit=30&sort_method=relevant");
            } catch (Exception e) {
                result = new ArrayList<>();
            }
            List<MusicTrack> finalResult = result;
            main.post(() -> {
                searchResults.clear();
                searchResults.addAll(finalResult);
                for (MusicTrack t : searchResults) trackIndex.put(t.key(), t);
                if ("search".equals(page)) showPage("search");
                if (searchResults.isEmpty()) toast("Belum ada hasil online. Coba kata kunci lain.");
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
        if (controller == null) {
            pendingTrack = track;
            pendingQueue = queue == null ? Collections.singletonList(track) : new ArrayList<>(queue);
            toast("Menyiapkan pemutar…");
            return;
        }
        List<MusicTrack> playQueue = queue == null || queue.isEmpty()
                ? Collections.singletonList(track) : new ArrayList<>(queue);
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
        String active = "now".equals(page) ? "home" : page;
        String[] pages = {"home", "search", "library", "playlists", "profile"};
        for (int i = 0; i < bottomNav.getChildCount(); i++) {
            LinearLayout cell = (LinearLayout) bottomNav.getChildAt(i);
            boolean selected = pages[i].equals(active);
            cell.setBackground(selected ? rounded(Color.rgb(39, 28, 62), 13) : null);
            for (int j = 0; j < cell.getChildCount(); j++) {
                ((TextView) cell.getChildAt(j)).setTextColor(selected ? PURPLE : MUTED);
            }
        }
    }

    private void updateNowPlayButton() {
        if (nowPlayButton != null) {
            nowPlayButton.setText(controller != null && controller.isPlaying() ? "Ⅱ" : "▶");
        }
    }

    private void updateNowPlayingProgress() {
        if (nowSeek == null || controller == null || !"now".equals(page)) return;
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
        String[] options = {
                "Simpan ke koleksi",
                favorites.contains(track.key()) ? "Hapus dari favorit" : "Tambah ke favorit",
                "Tambah ke playlist"
        };
        new AlertDialog.Builder(this).setTitle(track.title).setItems(options, (dialog, which) -> {
            if (which == 0) {
                saveTrack(track);
                toast("Disimpan ke koleksi.");
                if ("library".equals(page)) showPage("library");
            } else if (which == 1) {
                toggleFavorite(track);
                if ("library".equals(page)) showPage("library");
            } else {
                showAddToPlaylistDialog(track);
            }
        }).show();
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

    private void showLyrics() {
        if (currentTrack == null) { toast("Putar lagu terlebih dahulu."); return; }
        MusicTrack track = currentTrack;
        toast("Mencari lirik…");
        io.execute(() -> {
            String lyrics = "";
            String foundTitle = track.title;
            try {
                String q = URLEncoder.encode(track.title + " " + track.artist, StandardCharsets.UTF_8.name());
                String response = httpGet("https://lrclib.net/api/search?q=" + q, 15000);
                JSONArray matches = new JSONArray(response);
                for (int i = 0; i < matches.length(); i++) {
                    JSONObject item = matches.optJSONObject(i);
                    if (item == null) continue;
                    String candidate = item.optString("syncedLyrics", "");
                    if (candidate.isEmpty()) candidate = item.optString("plainLyrics", "");
                    if (!candidate.isEmpty()) {
                        lyrics = candidate;
                        foundTitle = item.optString("trackName", track.title);
                        break;
                    }
                }
            } catch (Exception ignored) {}
            String finalLyrics = lyrics;
            String finalTitle = foundTitle;
            main.post(() -> {
                TextView body = text(finalLyrics.isEmpty()
                        ? "Lirik belum tersedia di katalog untuk lagu ini."
                        : finalLyrics, 13, TEXT, false);
                body.setPadding(dp(14), dp(12), dp(14), dp(12));
                ScrollView scrollLyrics = new ScrollView(this);
                scrollLyrics.addView(body);
                new AlertDialog.Builder(this).setTitle("Lirik · " + finalTitle)
                        .setView(scrollLyrics).setPositiveButton("Tutup", null).show();
            });
        });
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
                slider.setProgressTintList(android.content.res.ColorStateList.valueOf(PURPLE));
                slider.setThumbTintList(android.content.res.ColorStateList.valueOf(PURPLE));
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
        target.setBackground(gradient(Color.rgb(68, 42, 113), Color.rgb(22, 35, 75), 16));
        target.setImageDrawable(null);
        if (address == null || address.isEmpty()) return;
        io.execute(() -> {
            Bitmap bitmap = null;
            try {
                Uri uri = Uri.parse(address);
                if ("file".equalsIgnoreCase(uri.getScheme())) {
                    bitmap = BitmapFactory.decodeFile(uri.getPath());
                } else if ("content".equalsIgnoreCase(uri.getScheme())) {
                    try (InputStream in = getContentResolver().openInputStream(uri)) {
                        if (in != null) bitmap = BitmapFactory.decodeStream(in);
                    }
                } else {
                    HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
                    connection.setConnectTimeout(8000);
                    connection.setReadTimeout(10000);
                    connection.setInstanceFollowRedirects(true);
                    try (InputStream in = connection.getInputStream()) {
                        bitmap = BitmapFactory.decodeStream(in);
                    } finally { connection.disconnect(); }
                }
            } catch (Exception ignored) {}
            Bitmap result = bitmap;
            if (result != null) main.post(() -> target.setImageBitmap(result));
        });
    }

    private ImageView coverView(int sizeDp) {
        ImageView image = new ImageView(this);
        image.setLayoutParams(new LinearLayout.LayoutParams(dp(sizeDp), dp(sizeDp)));
        image.setBackground(gradient(Color.rgb(78, 47, 126), Color.rgb(25, 39, 84), 14));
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
        if ("audius".equals(source)) return "Audius";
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
        main.removeCallbacks(progressTick);
        if (controller != null) controller.removeListener(playerListener);
        if (controllerFuture != null) MediaController.releaseFuture(controllerFuture);
        if (equalizer != null) {
            try { equalizer.release(); } catch (Exception ignored) {}
            equalizer = null;
        }
        io.shutdownNow();
        super.onDestroy();
    }
}
