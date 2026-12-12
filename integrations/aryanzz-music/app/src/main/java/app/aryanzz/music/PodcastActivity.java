package app.aryanzz.music;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ComponentName;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.core.content.ContextCompat;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;

import com.google.common.util.concurrent.ListenableFuture;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class PodcastActivity extends Activity {
    private static final int BG = BuildConfig.VELORA_LIRAVA_PREVIEW ? Color.rgb(20,20,22) : Color.rgb(25, 24, 22);
    private static final int PANEL = BuildConfig.VELORA_LIRAVA_PREVIEW ? Color.rgb(30,30,34) : Color.rgb(36, 33, 30);
    private static final int PANEL_ALT = BuildConfig.VELORA_LIRAVA_PREVIEW ? Color.rgb(39,39,44) : Color.rgb(49, 44, 39);
    private static final int TEXT = BuildConfig.VELORA_LIRAVA_PREVIEW ? Color.rgb(245,245,247) : Color.rgb(244, 237, 226);
    private static final int MUTED = BuildConfig.VELORA_LIRAVA_PREVIEW ? Color.rgb(171,171,178) : Color.rgb(151, 143, 132);
    private static final int ACCENT = BuildConfig.VELORA_LIRAVA_PREVIEW ? Color.rgb(239,70,91) : Color.rgb(207, 107, 68);

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final ExecutorService downloadIo=Executors.newSingleThreadExecutor();
    private final Map<String, PodcastFeedParser.Feed> cache = new ConcurrentHashMap<>();
    private LinearLayout content;
    private TextView status;
    private MediaController controller;
    private ListenableFuture<MediaController> controllerFuture;
    private int generation = 0;
    private VeloraPinPrompt veloraPinPrompt;

    private static final class FeedResult {
        final String url;
        final PodcastFeedParser.Feed feed;
        final String error;
        FeedResult(String url, PodcastFeedParser.Feed feed, String error) {
            this.url = url;
            this.feed = feed;
            this.error = error;
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (BuildConfig.VELORA_STANDALONE) veloraPinPrompt = new VeloraPinPrompt(this);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BG);
        root.setPadding(dp(18), dp(16), dp(18), dp(12));

        LinearLayout header = new LinearLayout(this);
        header.setGravity(Gravity.CENTER_VERTICAL);
        TextView back = label("‹", 30, TEXT, false);
        back.setGravity(Gravity.CENTER);
        back.setContentDescription("Kembali");
        header.addView(back, new LinearLayout.LayoutParams(dp(42), dp(44)));
        back.setOnClickListener(v -> finish());
        TextView title = label("Podcast", 25, TEXT, true);
        title.setTypeface(Typeface.create("serif", Typeface.BOLD));
        header.addView(title, new LinearLayout.LayoutParams(0, -2, 1f));
        root.addView(header);

        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        TextView add = button("＋ Tambah RSS/Atom", ACCENT, Color.rgb(25, 21, 18));
        TextView refresh = button("Segarkan", PANEL_ALT, TEXT);
        actions.addView(add, new LinearLayout.LayoutParams(0, dp(44), 1f));
        LinearLayout.LayoutParams refreshParams = new LinearLayout.LayoutParams(0, dp(44), 1f);
        refreshParams.setMargins(dp(8), 0, 0, 0);
        actions.addView(refresh, refreshParams);
        LinearLayout.LayoutParams actionsParams = new LinearLayout.LayoutParams(-1, -2);
        actionsParams.setMargins(0, dp(12), 0, dp(8));
        root.addView(actions, actionsParams);
        add.setOnClickListener(v -> showAddFeedDialog());
        refresh.setOnClickListener(v -> {
            cache.clear();
            refreshFeeds();
        });

        status = label("Podcast RSS/Atom · stream HTTPS langsung", 11, MUTED, false);
        status.setPadding(dp(2), dp(4), dp(2), dp(10));
        root.addView(status);
        if (BuildConfig.VELORA_LIRAVA_PREVIEW) {
            addPodcastControls(root);
            TextView downloads=button("Unduhan podcast",PANEL_ALT,TEXT);
            root.addView(downloads,new LinearLayout.LayoutParams(-1,dp(44)));
            downloads.setOnClickListener(v->showPodcastDownloads());
        }

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(content);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1f));
        setContentView(root);

        connectPlayback();
        refreshFeeds();
    }

    @Override protected void onResume() {
        super.onResume();
        if (veloraPinPrompt != null) veloraPinPrompt.showIfRequired();
    }

    private boolean hasActivePodcast() {
        if (controller != null && controller.getCurrentMediaItem()!=null
                && controller.getCurrentMediaItem().mediaId.startsWith("podcast:")) return true;
        Toast.makeText(this,"Putar episode podcast terlebih dahulu.",Toast.LENGTH_SHORT).show();
        return false;
    }
    private void addPodcastControls(LinearLayout root) {
        LinearLayout controls = new LinearLayout(this);
        controls.setGravity(Gravity.CENTER_VERTICAL);
        TextView back = button("−15 dtk",PANEL_ALT,TEXT);
        TextView forward = button("+30 dtk",PANEL_ALT,TEXT);
        TextView speed = button("Kecepatan",PANEL_ALT,TEXT);
        for(TextView action:new TextView[]{back,forward,speed}){
            LinearLayout.LayoutParams params=new LinearLayout.LayoutParams(0,dp(42),1f);
            params.setMargins(dp(3),0,dp(3),dp(8));controls.addView(action,params);
        }
        root.addView(controls);
        back.setOnClickListener(v->{if(hasActivePodcast())controller.seekTo(Math.max(0,controller.getCurrentPosition()-15000L));});
        forward.setOnClickListener(v->{
            if(!hasActivePodcast())return;
            long position=controller.getCurrentPosition()+30000L,duration=controller.getDuration();
            controller.seekTo(duration>0?Math.min(position,duration):position);
        });
        speed.setOnClickListener(v->{
            if(!hasActivePodcast())return;
            String[] labels={"0.75×","1×","1.25×","1.5×","1.75×","2×"};
            float[] values={.75f,1f,1.25f,1.5f,1.75f,2f};
            new AlertDialog.Builder(this).setTitle("Kecepatan podcast").setItems(labels,(d,i)->{
                if(hasActivePodcast()){
                    controller.setPlaybackParameters(new androidx.media3.common.PlaybackParameters(values[i],1f));
                    speed.setText(labels[i]);
                }
            }).setNegativeButton("Batal",null).show();
        });
    }

    private void connectPlayback() {
        SessionToken token = new SessionToken(this,
                new ComponentName(this, MusicPlaybackService.class));
        controllerFuture = new MediaController.Builder(this, token).buildAsync();
        controllerFuture.addListener(() -> {
            try {
                MediaController connected = controllerFuture.get();
                if (isFinishing() || isDestroyed()) connected.release();
                else controller = connected;
            } catch (Exception error) {
                main.post(() -> {
                    if (!isFinishing() && !isDestroyed()) {
                        Toast.makeText(this, "Koneksi pemutar belum siap.", Toast.LENGTH_SHORT).show();
                    }
                });
            }
        }, ContextCompat.getMainExecutor(this));
    }

    private void showAddFeedDialog() {
        EditText input = new EditText(this);
        input.setSingleLine(true);
        input.setHint("https://contoh.com/podcast.xml");
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setTextColor(TEXT);
        input.setHintTextColor(MUTED);
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Tambah podcast")
                .setMessage("Masukkan URL feed RSS 2.0 atau Atom. Feed dan stream episode harus menggunakan HTTPS.")
                .setView(input)
                .setNegativeButton("Batal", null)
                .setPositiveButton("Tambahkan", null)
                .create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE)
                .setOnClickListener(v -> {
                    String url = input.getText() == null ? "" : input.getText().toString().trim();
                    if (!PodcastSource.isValidFeedUrl(url)) {
                        input.setError("Gunakan URL HTTPS yang valid.");
                        return;
                    }
                    dialog.dismiss();
                    addFeed(url);
                }));
        dialog.show();
    }

    private void addFeed(String url) {
        status.setText("Memeriksa feed podcast…");
        io.execute(() -> {
            try {
                PodcastFeedParser.Feed feed = PodcastSource.fetch(url);
                boolean added = PodcastStore.add(getApplicationContext(), feed.url);
                if (added) cache.put(feed.url, feed);
                main.post(() -> {
                    if (isFinishing() || isDestroyed()) return;
                    if (!added) {
                        Toast.makeText(this, "Feed sudah ditambahkan atau batas 100 feed tercapai.", Toast.LENGTH_LONG).show();
                    } else {
                        Toast.makeText(this, "Podcast ditambahkan: " + feed.title, Toast.LENGTH_SHORT).show();
                    }
                    refreshFeeds();
                });
            } catch (Exception error) {
                main.post(() -> {
                    if (isFinishing() || isDestroyed()) return;
                    status.setText("Feed gagal dimuat.");
                    Toast.makeText(this, error.getMessage() == null
                            ? "Feed podcast tidak dapat dibuka." : error.getMessage(), Toast.LENGTH_LONG).show();
                });
            }
        });
    }

    private void refreshFeeds() {
        final int request = ++generation;
        List<String> urls = PodcastStore.load(this);
        content.removeAllViews();
        if (urls.isEmpty()) {
            status.setText("Belum ada langganan podcast.");
            content.addView(emptyCard("Tambahkan URL RSS/Atom HTTPS untuk melihat episode podcast."));
            return;
        }
        status.setText("Memuat " + urls.size() + " feed podcast…");
        io.execute(() -> {
            ArrayList<FeedResult> results = new ArrayList<>();
            for (String url : urls) {
                try {
                    PodcastFeedParser.Feed feed = cache.get(url);
                    if (feed == null) {
                        feed = PodcastSource.fetch(url);
                        cache.put(url, feed);
                    }
                    results.add(new FeedResult(url, feed, ""));
                } catch (Exception error) {
                    results.add(new FeedResult(url, null,
                            error.getMessage() == null ? "Feed tidak dapat dibuka." : error.getMessage()));
                }
            }
            main.post(() -> {
                if (request != generation || isFinishing() || isDestroyed()) return;
                content.removeAllViews();
                int loaded = 0;
                for (FeedResult result : results) {
                    if (result.feed != null) loaded++;
                    renderFeed(result);
                }
                status.setText(loaded + " dari " + results.size() + " feed berhasil dimuat.");
            });
        });
    }

    private void renderFeed(FeedResult result) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(14), dp(13), dp(14), dp(12));
        card.setBackground(surface(PANEL, 18));
        LinearLayout.LayoutParams cardParams = new LinearLayout.LayoutParams(-1, -2);
        cardParams.setMargins(0, 0, 0, dp(12));
        content.addView(card, cardParams);

        LinearLayout heading = new LinearLayout(this);
        heading.setGravity(Gravity.CENTER_VERTICAL);
        String feedTitle = result.feed == null ? result.url : result.feed.title;
        TextView name = label(feedTitle, 16, TEXT, true);
        name.setMaxLines(2);
        heading.addView(name, new LinearLayout.LayoutParams(0, -2, 1f));
        TextView remove = button("Hapus", PANEL_ALT, TEXT);
        heading.addView(remove, new LinearLayout.LayoutParams(-2, dp(34)));
        remove.setOnClickListener(v -> confirmRemove(result.url, feedTitle));
        card.addView(heading);

        if (result.feed == null) {
            TextView error = label(result.error, 11, MUTED, false);
            error.setPadding(0, dp(8), 0, 0);
            card.addView(error);
            return;
        }

        if (!result.feed.description.isEmpty()) {
            TextView description = label(result.feed.description, 11, MUTED, false);
            description.setMaxLines(3);
            description.setPadding(0, dp(5), 0, dp(7));
            card.addView(description);
        }
        if (result.feed.episodes.isEmpty()) {
            card.addView(label("Belum ada episode dengan enclosure audio HTTPS yang didukung.", 11, MUTED, false));
            return;
        }
        for (PodcastFeedParser.Episode episode : result.feed.episodes) {
            card.addView(episodeRow(result.feed, episode));
        }
    }

    private LinearLayout episodeRow(PodcastFeedParser.Feed feed, PodcastFeedParser.Episode episode) {
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(0, dp(9), 0, dp(7));

        LinearLayout metadata = new LinearLayout(this);
        metadata.setOrientation(LinearLayout.VERTICAL);
        TextView title = label(episode.title, 13, TEXT, true);
        title.setMaxLines(2);
        metadata.addView(title);
        String detail = episode.author.isEmpty() ? feed.title : episode.author;
        if (!episode.publishedAt.isEmpty()) detail += " · " + episode.publishedAt;
        if (episode.durationMs > 0L) detail += " · " + formatDuration(episode.durationMs);
        TextView subtitle = label(detail, 10, MUTED, false);
        subtitle.setMaxLines(2);
        metadata.addView(subtitle);
        row.addView(metadata, new LinearLayout.LayoutParams(0, -2, 1f));

        MusicTrack episodeTrack = PodcastSource.toTrack(feed,episode);
        long saved = BuildConfig.VELORA_LIRAVA_PREVIEW ? PodcastStore.resumePosition(this,episodeTrack.key(),episodeTrack.durationMs) : 0L;
        TextView play = button(saved > 0L ? "Lanjut" : "Putar", ACCENT, Color.rgb(25, 21, 18));
        if (saved > 0L) metadata.addView(label("Terakhir · "+formatDuration(saved),10,ACCENT,false));
        play.setContentDescription("Putar episode " + episode.title);
        row.addView(play, new LinearLayout.LayoutParams(-2, dp(36)));
        play.setOnClickListener(v -> playEpisode(feed, episode));
        if(BuildConfig.VELORA_LIRAVA_PREVIEW)play.setOnLongClickListener(v->{
            new AlertDialog.Builder(this).setTitle("Mulai ulang episode?").setPositiveButton("Putar dari awal",(d,w)->playEpisode(feed,episode,false)).setNegativeButton("Batal",null).show();return true;
        });

        TextView queue = button("＋", PANEL_ALT, TEXT);
        queue.setContentDescription("Tambahkan episode ke antrean");
        LinearLayout.LayoutParams queueParams = new LinearLayout.LayoutParams(dp(38), dp(36));
        queueParams.setMargins(dp(6), 0, 0, 0);
        row.addView(queue, queueParams);
        queue.setOnClickListener(v -> queueEpisode(feed, episode));
        if(BuildConfig.VELORA_LIRAVA_PREVIEW){
            boolean stored=VeloraPodcastDownloads.find(this,episodeTrack.key())!=null;
            TextView save=button(stored?"✓":"↓",PANEL_ALT,TEXT);save.setContentDescription(stored?"Episode tersimpan":"Unduh episode");
            LinearLayout.LayoutParams saveParams=new LinearLayout.LayoutParams(dp(38),dp(36));saveParams.leftMargin=dp(6);row.addView(save,saveParams);
            save.setOnClickListener(v->{if(VeloraPodcastDownloads.find(this,episodeTrack.key())!=null)showPodcastDownloads();else confirmPodcastDownload(episodeTrack,save);});
        }
        return row;
    }

    private void playEpisode(PodcastFeedParser.Feed feed, PodcastFeedParser.Episode episode) {
        playEpisode(feed,episode,true);
    }

    private void playEpisode(PodcastFeedParser.Feed feed, PodcastFeedParser.Episode episode, boolean resume) {
        if (controller == null) {
            Toast.makeText(this, "Pemutar sedang disiapkan. Coba lagi sebentar.", Toast.LENGTH_SHORT).show();
            return;
        }
        try {
            MusicTrack track = PodcastSource.toTrack(feed, episode);
            PodcastStore.rememberTrack(getApplicationContext(), track);
            long start = BuildConfig.VELORA_LIRAVA_PREVIEW && resume ? PodcastStore.resumePosition(this,track.key(),track.durationMs) : 0L;
            if (BuildConfig.VELORA_LIRAVA_PREVIEW && !resume) PodcastStore.saveProgress(this,track.key(),0L,track.durationMs);
            MusicTrack local=BuildConfig.VELORA_LIRAVA_PREVIEW?VeloraPodcastDownloads.find(this,track.key()):null;
            controller.setMediaItem((local==null?track:local).toMediaItem(),start);
            controller.prepare();
            controller.play();
            Toast.makeText(this, "Memutar " + episode.title, Toast.LENGTH_SHORT).show();
        } catch (Exception error) {
            Toast.makeText(this, "Episode tidak dapat diputar: " + error.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    private void queueEpisode(PodcastFeedParser.Feed feed, PodcastFeedParser.Episode episode) {
        if (controller == null) {
            Toast.makeText(this, "Pemutar sedang disiapkan. Coba lagi sebentar.", Toast.LENGTH_SHORT).show();
            return;
        }
        try {
            boolean empty = controller.getMediaItemCount() == 0;
            MusicTrack track = PodcastSource.toTrack(feed, episode);
            PodcastStore.rememberTrack(getApplicationContext(), track);
            MusicTrack local=BuildConfig.VELORA_LIRAVA_PREVIEW?VeloraPodcastDownloads.find(this,track.key()):null;
            controller.addMediaItem((local==null?track:local).toMediaItem());
            if (empty) {
                controller.prepare();
                controller.play();
            }
            Toast.makeText(this, "Episode ditambahkan ke antrean.", Toast.LENGTH_SHORT).show();
        } catch (Exception error) {
            Toast.makeText(this, "Episode tidak dapat ditambahkan: " + error.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    private void confirmPodcastDownload(MusicTrack track,TextView button) {
        new AlertDialog.Builder(this).setTitle("Unduh episode?")
            .setMessage("Simpan audio dari enclosure RSS publik jika diizinkan penerbit. Maksimum 150 MB per episode dan 1 GB total. Unduhan menggunakan koneksi internet saat ini.")
            .setNegativeButton("Batal",null).setPositiveButton("Unduh",(d,w)->{
                button.setEnabled(false);button.setText("…");
                downloadIo.submit(()->{
                    try{
                        VeloraPodcastDownloads.save(getApplicationContext(),track);
                        main.post(()->{if(isFinishing()||isDestroyed())return;button.setEnabled(true);button.setText("✓");Toast.makeText(this,"Episode tersimpan.",Toast.LENGTH_SHORT).show();});
                    }catch(Exception failed){
                        main.post(()->{if(isFinishing()||isDestroyed())return;button.setEnabled(true);button.setText("↓");Toast.makeText(this,"Unduhan gagal atau batas penyimpanan tercapai.",Toast.LENGTH_LONG).show();});
                    }
                });
            }).show();
    }

    private void showPodcastDownloads(){
        List<MusicTrack> tracks=VeloraPodcastDownloads.load(this);
        String[] labels=new String[tracks.size()];
        for(int i=0;i<labels.length;i++)labels[i]=tracks.get(i).title+" · "+tracks.get(i).artist;
        if(tracks.isEmpty()){new AlertDialog.Builder(this).setTitle("Unduhan podcast").setMessage("Belum ada episode tersimpan.").setPositiveButton("Tutup",null).show();return;}
        new AlertDialog.Builder(this).setTitle("Unduhan podcast · "+tracks.size()+" episode")
            .setItems(labels,(d,i)->showDownloadedEpisode(tracks.get(i))).setNegativeButton("Tutup",null).show();
    }

    private void showDownloadedEpisode(MusicTrack track){
        new AlertDialog.Builder(this).setTitle(track.title)
            .setItems(new String[]{"Putar offline","Putar dari awal","Hapus unduhan"},(d,i)->{
                if(i==2){
                    if(controller!=null){for(int j=0;j<controller.getMediaItemCount();j++)if(track.key().equals(controller.getMediaItemAt(j).mediaId)){Toast.makeText(this,"Keluarkan episode dari antrean sebelum menghapus.",Toast.LENGTH_LONG).show();return;}}
                    else{Toast.makeText(this,"Tunggu pemutar terhubung.",Toast.LENGTH_SHORT).show();return;}
                    new AlertDialog.Builder(this).setTitle("Hapus unduhan?").setNegativeButton("Batal",null).setPositiveButton("Hapus",(x,w)->{
                        boolean removed=VeloraPodcastDownloads.remove(this,track.key());Toast.makeText(this,removed?"Unduhan dihapus.":"Unduhan gagal dihapus.",Toast.LENGTH_SHORT).show();
                        if(removed)refreshFeeds();
                    }).show();return;
                }
                if(controller==null||!VeloraPodcastDownloads.validLocal(this,track)){Toast.makeText(this,"Episode atau pemutar belum tersedia.",Toast.LENGTH_SHORT).show();return;}
                long position=i==0?PodcastStore.resumePosition(this,track.key(),track.durationMs):0L;
                controller.setMediaItem(track.toMediaItem(),position);controller.prepare();controller.play();
            }).setNegativeButton("Tutup",null).show();
    }

    private void confirmRemove(String url, String title) {
        new AlertDialog.Builder(this)
                .setTitle("Hapus langganan?")
                .setMessage("Hapus " + title + " dari daftar podcast? Unduhan yang tersimpan tidak dihapus.")
                .setNegativeButton("Batal", null)
                .setPositiveButton("Hapus", (dialog, which) -> {
                    PodcastStore.remove(getApplicationContext(), url);
                    cache.remove(url);
                    refreshFeeds();
                })
                .show();
    }

    private LinearLayout emptyCard(String message) {
        LinearLayout card = new LinearLayout(this);
        card.setPadding(dp(16), dp(18), dp(16), dp(18));
        card.setBackground(surface(PANEL, 18));
        card.addView(label(message, 12, MUTED, false));
        return card;
    }

    private TextView label(String value, float size, int color, boolean bold) {
        TextView view = new TextView(this);
        view.setText(value == null ? "" : value);
        view.setTextSize(size);
        view.setTextColor(color);
        if (bold) view.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        return view;
    }

    private TextView button(String value, int color, int textColor) {
        TextView view = label(value, 11, textColor, true);
        view.setGravity(Gravity.CENTER);
        view.setPadding(dp(11), 0, dp(11), 0);
        view.setBackground(surface(color, 13));
        view.setFocusable(true);
        return view;
    }

    private GradientDrawable surface(int color, int radius) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(color);
        drawable.setCornerRadius(dp(radius));
        drawable.setStroke(dp(1), Color.rgb(66, 58, 50));
        return drawable;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private String formatDuration(long durationMs) {
        long seconds = durationMs / 1000L;
        long hours = seconds / 3600L;
        long minutes = (seconds % 3600L) / 60L;
        long remaining = seconds % 60L;
        if (hours > 0L) return hours + "j " + minutes + "m";
        return minutes + "m " + remaining + "d";
    }

    @Override
    protected void onDestroy() {
        generation++;
        io.shutdownNow();
        downloadIo.shutdownNow();
        if (controller != null) {
            controller.release();
            controller = null;
        } else if (controllerFuture != null) {
            controllerFuture.cancel(false);
        }
        super.onDestroy();
    }
}
