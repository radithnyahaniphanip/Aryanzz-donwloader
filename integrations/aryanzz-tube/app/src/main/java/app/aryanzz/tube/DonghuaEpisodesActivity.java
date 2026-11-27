package app.aryanzz.tube;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class DonghuaEpisodesActivity extends Activity {
    private static final String API_URL = "https://aryanzz-donwloader.aryanz.workers.dev/api/donghua/episodes";
    private static final int BG = Color.rgb(8, 13, 23);
    private static final int CARD = Color.rgb(17, 28, 46);
    private static final int CARD_ALT = Color.rgb(22, 37, 59);
    private static final int LINE = Color.rgb(40, 59, 85);
    private static final int TEXT = Color.rgb(242, 247, 255);
    private static final int MUTED = Color.rgb(157, 174, 198);
    private static final int ACCENT = Color.rgb(139, 92, 246);

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newFixedThreadPool(4);
    private final ExecutorService imageIo = Executors.newFixedThreadPool(4);
    private final List<JSONObject> episodeItems = new ArrayList<>();
    private LinearLayout body;
    private LinearLayout episodeGrid;
    private LinearLayout episodeRow;
    private ScrollView scroll;
    private ProgressBar progress;
    private View loadMoreButton;
    private String mediaId = "";
    private String catalogType = "donghua";
    private String requestedTitle = "";
    private String seriesImage = "";
    private JSONObject seriesData;
    private boolean loading = false;
    private boolean hasMore = false;
    private int pageNumber = 0;
    private int totalEpisodes = 0;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(Color.BLACK);
        mediaId = getIntent().getStringExtra("media_id");
        catalogType = getIntent().getStringExtra("catalog_type");
        if (!"anime".equals(catalogType)) catalogType = "donghua";
        requestedTitle = getIntent().getStringExtra("title");
        if (requestedTitle == null) requestedTitle = "";
        buildShell();
        loadEpisodes(false);
    }

    private void buildShell() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setBackgroundColor(BG);

        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(dp(12), dp(6), dp(12), dp(6));
        toolbar.setBackgroundColor(CARD);

        TextView back = button("‹", 30);
        back.setOnClickListener(v -> finish());
        toolbar.addView(back, new LinearLayout.LayoutParams(dp(42), dp(44)));

        TextView title = label("anime".equals(catalogType) ? "Anime · Episode" : "Donghua · Episode", 16, TEXT, true);
        toolbar.addView(title, new LinearLayout.LayoutParams(0, dp(44), 1));

        TextView refresh = button("↻", 24);
        refresh.setOnClickListener(v -> loadEpisodes(false));
        toolbar.addView(refresh, new LinearLayout.LayoutParams(dp(42), dp(44)));
        page.addView(toolbar, new LinearLayout.LayoutParams(-1, dp(56)));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setIndeterminate(true);
        progress.setProgressTintList(android.content.res.ColorStateList.valueOf(ACCENT));
        progress.setVisibility(View.GONE);
        page.addView(progress, new LinearLayout.LayoutParams(-1, dp(2)));

        scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setClipToPadding(false);
        body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setPadding(dp(15), dp(15), dp(15), dp(28));
        scroll.addView(body);
        page.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(page);
    }

    private void loadEpisodes(boolean append) {
        if (loading) return;
        if (mediaId == null || mediaId.isEmpty()) {
            body.removeAllViews();
            body.addView(label("Judul tidak ditemukan. Kembali ke katalog dan pilih judul lain.", 14, MUTED, false), lp(-1, -2));
            body.addView(action("Kembali ke katalog", ACCENT, Color.WHITE, this::finish), lp(-1, 46));
            return;
        }
        loading = true;
        progress.setVisibility(View.VISIBLE);
        body.removeAllViews();
        body.addView(label("Memuat metadata dan sumber resmi…", 13, MUTED, false), lp(-1, 54));

        io.execute(() -> {
            JSONObject result = null;
            String error = "";
            try {
                String endpoint = API_URL + "?id=" + URLEncoder.encode(mediaId, "UTF-8")
                        + "&type=" + URLEncoder.encode(catalogType, "UTF-8");
                result = requestJson(endpoint);
                if (!result.optBoolean("ok", false)) error = result.optString("error", "Detail judul belum tersedia.");
            } catch (Exception e) {
                error = e.getMessage() == null ? "Koneksi ke katalog gagal." : e.getMessage();
            }

            JSONObject finalResult = result;
            String finalError = error;
            main.post(() -> {
                loading = false;
                progress.setVisibility(View.GONE);
                if (finalResult == null || !finalResult.optBoolean("ok", false)) {
                    body.removeAllViews();
                    body.addView(label(finalError, 12, MUTED, false), lp(-1, -2));
                    LinearLayout.LayoutParams retry = lp(-1, 42);
                    retry.topMargin = dp(12);
                    body.addView(action("Coba lagi", ACCENT, Color.WHITE, () -> loadEpisodes(false)), retry);
                    return;
                }

                seriesData = finalResult;
                seriesImage = finalResult.optString("image", "");
                episodeItems.clear();
                body.removeAllViews();
                JSONArray episodes = finalResult.optJSONArray("episodes");
                if (episodes != null) {
                    for (int i = 0; i < episodes.length(); i++) {
                        JSONObject episode = episodes.optJSONObject(i);
                        // Keep every catalog episode visible, including premium or
                        // region-limited entries. Availability is shown on the card;
                        // it must not silently remove the episode from the season.
                        if (episode == null) continue;
                        episodeItems.add(episode);
                    }
                }
                episodeItems.sort((a, b) -> Integer.compare(episodeOrder(a), episodeOrder(b)));
                totalEpisodes = episodeItems.size();
                renderSeriesHeader(finalResult);
                if (!episodeItems.isEmpty()) {
                    JSONObject resumeEpisode = episodeItems.get(0);
                    boolean resume = false;
                    long latestResume = -1;
                    for (JSONObject entry : episodeItems) {
                        String key = "yt_resume_" + entry.optString("videoId");
                        android.content.SharedPreferences playback = getSharedPreferences("aryanzz_tube_preferences", MODE_PRIVATE);
                        long timestamp = playback.getLong(key + "_updated", 0);
                        if (playback.getLong(key, 0) > 0 && timestamp >= latestResume) {
                            resumeEpisode = entry; resume = true; latestResume = timestamp;
                        }
                    }
                    final JSONObject selectedEpisode = resumeEpisode;
                    LinearLayout.LayoutParams playLp = lp(-1, 46);
                    playLp.bottomMargin = dp(12);
                    body.addView(action(resume ? "▶  Lanjut menonton · EP " + selectedEpisode.optString("number") : "▶  Mulai menonton", ACCENT, Color.WHITE,
                            () -> launchEpisode(selectedEpisode)), playLp);
                }
                body.addView(label("Daftar episode · " + totalEpisodes, 17, TEXT, true), lp(-1, 32));
                TextView note = label("Pilih episode untuk memutar video di aplikasi.", 10, MUTED, false);
                note.setMaxLines(3);
                LinearLayout.LayoutParams noteLp = lp(-1, -2);
                noteLp.bottomMargin = dp(10);
                body.addView(note, noteLp);

                if (episodeItems.isEmpty()) {
                    TextView empty = label(
                            "Belum ada episode yang dapat diputar di aplikasi untuk judul ini.",
                            12, MUTED, false);
                    empty.setPadding(dp(2), dp(8), dp(2), dp(14));
                    empty.setMaxLines(5);
                    body.addView(empty, lp(-1, -2));
                } else {
                    episodeGrid = new LinearLayout(this);
                    episodeGrid.setOrientation(LinearLayout.VERTICAL);
                    episodeGrid.setClipToPadding(false);
                    body.addView(episodeGrid, lp(-1, -2));
                    episodeRow = null;
                    TextView order = action("Urutan: episode terlama", CARD, TEXT, () -> {
                        java.util.Collections.reverse(episodeItems);
                        episodeGrid.removeAllViews();
                        episodeRow = null;
                        for (JSONObject episode : episodeItems) addEpisode(episode);
                    });
                    order.setText("Balik urutan episode");
                    body.addView(order, body.indexOfChild(episodeGrid), lp(-1, 44));
                    for (JSONObject episode : episodeItems) addEpisode(episode);
                }
                addOfficialProviderButtons(finalResult.optJSONArray("watchProviders"));
                setTitle(finalResult.optString("title", requestedTitle));
            });
        });
    }

    private void renderSeriesHeader(JSONObject data) {
        String actualTitle = data.optString("title", requestedTitle);
        if (actualTitle.isEmpty()) actualTitle = "Detail Anime & Donghua";
        final String trailerTitle = actualTitle;
        LinearLayout hero = new LinearLayout(this);
        hero.setGravity(Gravity.CENTER_VERTICAL);
        hero.setPadding(dp(12), dp(12), dp(12), dp(12));
        hero.setBackground(shape(CARD, LINE, 16));

        ImageView poster = new ImageView(this);
        poster.setScaleType(ImageView.ScaleType.CENTER_CROP);
        poster.setBackground(shape(CARD_ALT, 0, 10));
        hero.addView(poster, new LinearLayout.LayoutParams(dp(100), dp(136)));
        if (!seriesImage.isEmpty()) loadImage(seriesImage, poster);

        LinearLayout details = new LinearLayout(this);
        details.setOrientation(LinearLayout.VERTICAL);
        details.setPadding(dp(12), 0, 0, 0);
        TextView title = label(actualTitle, 18, TEXT, true);
        title.setMaxLines(3);
        details.addView(title, lp(-1, -2));

        StringBuilder metaText = new StringBuilder();
        String status = data.optString("status", "");
        String year = data.optString("year", "");
        String rating = data.optString("rating", "");
        if (!status.isEmpty()) metaText.append(status.replace("_", " "));
        if (!year.isEmpty()) metaText.append(metaText.length() == 0 ? "" : " · ").append(year);
        if (!rating.isEmpty()) metaText.append(metaText.length() == 0 ? "" : " · ").append("★ ").append(rating);
        TextView meta = label(metaText.toString(), 10, MUTED, false);
        LinearLayout.LayoutParams metaLp = lp(-1, -2);
        metaLp.topMargin = dp(6);
        details.addView(meta, metaLp);

        int episodeCount = data.optInt("episodeCount", 0);
        TextView count = label((episodeCount > 0 ? episodeCount + " episode tercatat" : "Jumlah episode belum diketahui")
                + " · " + data.optInt("count", 0) + " video resmi tersedia", 10, ACCENT, true);
        LinearLayout.LayoutParams countLp = lp(-1, -2);
        countLp.topMargin = dp(7);
        details.addView(count, countLp);
        hero.addView(details, new LinearLayout.LayoutParams(0, -2, 1));
        LinearLayout.LayoutParams heroLp = lp(-1, -2);
        heroLp.bottomMargin = dp(10);
        body.addView(hero, heroLp);

        JSONArray genres = data.optJSONArray("genres");
        if (genres != null && genres.length() > 0) {
            HorizontalScrollView genreScroll = new HorizontalScrollView(this);
            genreScroll.setHorizontalScrollBarEnabled(false);
            LinearLayout chips = new LinearLayout(this);
            chips.setOrientation(LinearLayout.HORIZONTAL);
            for (int i = 0; i < genres.length(); i++) {
                String name = genres.optString(i, "").trim();
                if (name.isEmpty()) continue;
                TextView chip = label(name, 10, ACCENT, true);
                chip.setGravity(Gravity.CENTER);
                chip.setPadding(dp(10), dp(7), dp(10), dp(7));
                chip.setBackground(shape(Color.rgb(34, 32, 64), 0, 20));
                LinearLayout.LayoutParams chipLp = lp(-2, 30);
                chipLp.rightMargin = dp(7);
                chips.addView(chip, chipLp);
            }
            genreScroll.addView(chips);
            LinearLayout.LayoutParams genreLp = lp(-1, 36);
            genreLp.bottomMargin = dp(10);
            body.addView(genreScroll, genreLp);
        }

        String synopsis = data.optString("synopsis", "");
        if (!synopsis.isEmpty()) {
            TextView summary = label(synopsis, 11, MUTED, false);
            summary.setMaxLines(5);
            LinearLayout.LayoutParams summaryLp = lp(-1, -2);
            summaryLp.bottomMargin = dp(12);
            body.addView(summary, summaryLp);
        }

        JSONObject trailer = data.optJSONObject("trailer");
        if (trailer != null && "youtube".equalsIgnoreCase(trailer.optString("site"))) {
            String trailerId = trailer.optString("id");
            if (trailerId.matches("[A-Za-z0-9_-]{6,20}")) {
                TextView trailerButton = action("▶  Putar trailer resmi", ACCENT, Color.WHITE, () -> {
                    Intent intent = new Intent(this, PlayerActivity.class);
                    intent.putExtra("video_id", trailerId);
                    intent.putExtra("video_title", trailerTitle + " · Trailer");
                    intent.putExtra("video_channel", "Trailer resmi");
                    intent.putExtra("video_thumbnail", seriesImage);
                    startActivity(intent);
                });
                LinearLayout.LayoutParams trailerLp = lp(-1, 42);
                trailerLp.bottomMargin = dp(12);
                body.addView(trailerButton, trailerLp);
            }
        }

        TextView sourceNote = label("Metadata: " + data.optString("source", "sumber publik terverifikasi") + " · Artwork milik pemegang hak masing-masing · Video: kanal distributor resmi", 9, MUTED, false);
        sourceNote.setMaxLines(2);
        LinearLayout.LayoutParams sourceLp = lp(-1, -2);
        sourceLp.topMargin = dp(8);
        sourceLp.bottomMargin = dp(14);
        body.addView(sourceNote, sourceLp);
    }

    private void addOfficialProviderButtons(JSONArray providers) {
        if (providers == null || providers.length() == 0) return;
        boolean headingAdded = false;
        for (int i = 0; i < providers.length(); i++) {
            JSONObject item = providers.optJSONObject(i);
            if (item == null) continue;
            String target = item.optString("url", "");
            if (!DonghuaActivity.isAllowedPageUrl(target)) continue;
            Uri uri = Uri.parse(target);
            // Discovery links, channel pages and website search are not playable episodes.
            String host = uri.getHost();
            if (host == null || host.equals("youtube.com") || host.endsWith(".youtube.com") || host.equals("youtu.be")) continue;
            if (!headingAdded) {
                body.addView(label("Platform resmi (opsional)", 15, TEXT, true), lp(-1, 30));
                headingAdded = true;
            }
            String name = item.optString("site", "Platform resmi");
            TextView button = action("Putar di ARYANZZ · " + name, CARD_ALT, TEXT, () -> {
                Intent intent = new Intent(this, DonghuaActivity.class);
                intent.putExtra("url", uri.toString());
                intent.putExtra("title", name);
                intent.putExtra("series_title", requestedTitle);
                intent.putExtra("official_provider_page", true);
                startActivity(intent);
            });
            LinearLayout.LayoutParams buttonLp = lp(-1, 40);
            buttonLp.topMargin = dp(6);
            body.addView(button, buttonLp);
        }
    }

    private void addEpisode(JSONObject episode) {
        String number = episode.optString("number");
        String title = episode.optString("title", "Episode " + number);
        String date = episode.optString("date");
        String channel = episode.optString("channel", episode.optString("provider", "Kanal resmi"));
        String duration = episode.optString("duration");
        String videoId = episode.optString("videoId");
        String episodeProvider = episode.optString("provider", "YouTube");
        String episodeUrl = episode.optString("url", "");
        String embedUrl = episode.optString("embedUrl", "");
        String thumbnailValue = episode.optString("thumbnail", "").trim();
        boolean hasOfficialTarget = videoId.matches("[A-Za-z0-9_-]{11}")
                || episodeUrl.startsWith("https://www.bilibili.com/")
                || embedUrl.startsWith("https://player.bilibili.com/");
        if (!hasOfficialTarget) channel = "Sumber resmi belum ditemukan";
        else if (episode.optBoolean("requiresLogin", false)) channel = channel + " · akses akun/wilayah";

        LinearLayout tile = new LinearLayout(this);
        tile.setOrientation(LinearLayout.VERTICAL);
        tile.setBackground(shape(CARD, LINE, 14));
        tile.setClipToOutline(true);
        tile.setClickable(true);
        tile.setFocusable(true);

        FrameLayout media = new FrameLayout(this);
        media.setBackground(shape(CARD_ALT, 0, 10));
        media.setClipToOutline(true);
        ImageView image = new ImageView(this);
        image.setScaleType(ImageView.ScaleType.FIT_CENTER);
        image.setBackgroundColor(Color.BLACK);
        image.setBackground(episodeFallbackBackground(number, title));
        media.addView(image, new FrameLayout.LayoutParams(-1, -1));
        if (!thumbnailValue.isEmpty()) loadImage(thumbnailValue, image);

        TextView episodeBadge = label(!hasOfficialTarget ? "SUMBER BELUM ADA" : (number.isEmpty() ? "VIDEO" : "EP " + number), 10, Color.WHITE, true);
        episodeBadge.setGravity(Gravity.CENTER);
        episodeBadge.setPadding(dp(7), dp(4), dp(7), dp(4));
        episodeBadge.setBackground(shape(Color.argb(205, 7, 12, 22), 0, 7));
        FrameLayout.LayoutParams badgeLp = new FrameLayout.LayoutParams(-2, dp(23), Gravity.TOP | Gravity.LEFT);
        badgeLp.setMargins(dp(7), dp(7), 0, 0);
        media.addView(episodeBadge, badgeLp);
        TextView play = label(hasOfficialTarget ? "▶" : "!", 13, Color.WHITE, true);
        play.setGravity(Gravity.CENTER);
        play.setBackground(shape(Color.argb(190, 7, 12, 22), 0, 24));
        media.addView(play, new FrameLayout.LayoutParams(dp(38), dp(38), Gravity.CENTER));
        tile.addView(media, lp(-1, 96));

        LinearLayout details = new LinearLayout(this);
        details.setOrientation(LinearLayout.VERTICAL);
        details.setPadding(dp(9), dp(8), dp(9), dp(10));
        TextView episodeTitle = label(number.matches("\\d+") ? "Episode " + number : title, 13, TEXT, true);
        episodeTitle.setMaxLines(2);
        details.addView(episodeTitle, lp(-1, 34));

        String meta = channel;
        if (!duration.isEmpty()) meta += " · " + duration;
        if (!date.isEmpty()) meta += " · " + date.substring(0, Math.min(10, date.length()));
        TextView subtitle = label(meta, 9, MUTED, false);
        subtitle.setMaxLines(2);
        LinearLayout.LayoutParams subtitleLp = lp(-1, 30);
        subtitleLp.topMargin = dp(3);
        details.addView(subtitle, subtitleLp);
        tile.addView(details, lp(-1, -2));

        tile.setOnClickListener(v -> launchEpisode(episode));

        if (episodeGrid == null) {
            episodeGrid = new LinearLayout(this);
            episodeGrid.setOrientation(LinearLayout.VERTICAL);
            body.addView(episodeGrid, lp(-1, -2));
            episodeRow = null;
        }
        if (episodeRow == null || episodeRow.getChildCount() >= 2) {
            episodeRow = new LinearLayout(this);
            episodeRow.setOrientation(LinearLayout.HORIZONTAL);
            episodeRow.setGravity(Gravity.TOP);
            LinearLayout.LayoutParams rowLp = lp(-1, -2);
            rowLp.bottomMargin = dp(10);
            episodeGrid.addView(episodeRow, rowLp);
        }
        LinearLayout.LayoutParams tileLp = new LinearLayout.LayoutParams(0, -2, 1);
        if (episodeRow.getChildCount() > 0) tileLp.leftMargin = dp(9);
        episodeRow.addView(tile, tileLp);
    }

    private int episodeOrder(JSONObject item) {
        try { return Integer.parseInt(item.optString("number")); }
        catch (Exception ignored) { return Integer.MAX_VALUE; }
    }

    private void launchEpisode(JSONObject episode) {
        String title = episode.optString("title", requestedTitle);
        String channel = episode.optString("channel", episode.optString("provider", "Kanal resmi"));
        String thumbnailValue = episode.optString("thumbnail", "");
        String videoId = episode.optString("videoId", "");
        if ("Bilibili".equalsIgnoreCase(episode.optString("provider"))) {
            String target = episode.optString("embedUrl", "");
            if (!target.startsWith("https://player.bilibili.com/")) {
                // Restricted/region-limited episodes remain visible and can still
                // be opened on their official Bilibili page without bypassing access.
                String officialPage = episode.optString("url", "");
                if (officialPage.startsWith("https://www.bilibili.com/")) target = officialPage;
                else {
                    android.widget.Toast.makeText(this, "Sumber resmi untuk episode ini belum tersedia.", android.widget.Toast.LENGTH_SHORT).show();
                    return;
                }
            }
            Intent intent = new Intent(this, DonghuaActivity.class);
            intent.putExtra("url", target);
            intent.putExtra("title", title);
            intent.putExtra("series_title", requestedTitle);
            intent.putExtra("episode_thumbnail", thumbnailValue);
            intent.putExtra("official_provider_page", true);
            startActivity(intent);
            return;
        }
        if (!episode.optBoolean("embeddable", false)) {
            android.widget.Toast.makeText(this,
                    "Episode ini tetap terlihat di katalog, tetapi pemutaran langsung tidak diizinkan oleh sumber.",
                    android.widget.Toast.LENGTH_LONG).show();
            return;
        }
        if (!videoId.matches("[A-Za-z0-9_-]{11}")) {
            android.widget.Toast.makeText(this,
                    "Episode ini tetap tercatat di katalog, tetapi sumber video resminya belum ditemukan.",
                    android.widget.Toast.LENGTH_LONG).show();
            return;
        }
        Intent intent = new Intent(this, PlayerActivity.class);
        intent.putExtra("video_id", videoId);
        intent.putExtra("video_title", title);
        intent.putExtra("video_channel", channel);
        intent.putExtra("video_thumbnail", thumbnailValue);
        intent.putExtra("series_title", requestedTitle);
        JSONArray queue = new JSONArray();
        for (JSONObject item : episodeItems) {
            if (queue.length() >= 100) break;
            if (item.optString("videoId").matches("[A-Za-z0-9_-]{11}")) queue.put(item);
        }
        intent.putExtra("episode_queue", queue.toString());
        startActivity(intent);
    }

    private GradientDrawable episodeFallbackBackground(String number, String title) {
        String seed = String.valueOf(number) + "|" + String.valueOf(title);
        int hue = Math.floorMod(seed.hashCode(), 360);
        int first = Color.HSVToColor(new float[]{hue, 0.58f, 0.42f});
        int second = Color.HSVToColor(new float[]{(hue + 42) % 360, 0.68f, 0.20f});
        GradientDrawable drawable = new GradientDrawable(
                GradientDrawable.Orientation.TL_BR, new int[]{first, second});
        drawable.setCornerRadius(dp(10));
        return drawable;
    }

    private void addLoadMore() {
        if (loadMoreButton != null) body.removeView(loadMoreButton);
        if (!hasMore) return;
        TextView more = action("Muat episode berikutnya", ACCENT, Color.WHITE, () -> loadEpisodes(true));
        LinearLayout.LayoutParams p = lp(-1, 42);
        p.topMargin = dp(4);
        body.addView(more, p);
        loadMoreButton = more;
    }

    private JSONObject requestJson(String urlString) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(urlString).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(30000);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", "ARYANZZ-Tube-Android/1.0");
        int status = connection.getResponseCode();
        InputStream stream = status >= 200 && status < 300 ? connection.getInputStream() : connection.getErrorStream();
        StringBuilder text = new StringBuilder();
        if (stream != null) {
            try (InputStream in = stream) {
                byte[] buffer = new byte[8192];
                int read;
                while ((read = in.read(buffer)) != -1) text.append(new String(buffer, 0, read, StandardCharsets.UTF_8));
            }
        }
        connection.disconnect();
        JSONObject result = new JSONObject(text.toString());
        if (status < 200 || status >= 300) throw new Exception(result.optString("error", "HTTP " + status));
        return result;
    }

    private void loadImage(String url, ImageView target) {
        if (url == null || url.trim().isEmpty()) return;
        target.setTag(url);
        imageIo.execute(() -> {
            Bitmap bitmap = fetchImageBitmap(url);
            // Do not substitute the series poster for a failed episode still:
            // the unique episode artwork placeholder remains visible instead.
            Bitmap finalBitmap = bitmap;
            if (finalBitmap != null) main.post(() -> {
                if (url.equals(target.getTag())) target.setImageBitmap(finalBitmap);
            });
        });
    }

    private Bitmap fetchImageBitmap(String sourceUrl) {
        HttpURLConnection connection = null;
        try {
            Uri uri = Uri.parse(sourceUrl);
            if (!"https".equalsIgnoreCase(uri.getScheme())) return null;
            String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(java.util.Locale.ROOT);
            if (!(host.equals("s1.anilist.co") || host.equals("s2.anilist.co")
                    || host.equals("s3.anilist.co") || host.equals("s4.anilist.co")
                    || host.equals("i.ytimg.com") || host.equals("img.youtube.com")
                    || host.endsWith(".ytimg.com") || host.endsWith(".hdslb.com")
                    || host.endsWith(".bstarstatic.com") || host.equals("media.kitsu.app")
                    || host.equals("media.kitsu.io"))) return null;
            connection = (HttpURLConnection) new URL(sourceUrl).openConnection();
            connection.setConnectTimeout(12000);
            connection.setReadTimeout(12000);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestProperty("Accept", "image/avif,image/webp,image/png,image/jpeg,image/*");
            connection.setRequestProperty("User-Agent", "ARYANZZ-Tube-Android/1.0");
            int status = connection.getResponseCode();
            String contentType = connection.getContentType();
            if (status != 200 || contentType == null || !contentType.toLowerCase(java.util.Locale.ROOT).startsWith("image/")) return null;
            try (InputStream input = connection.getInputStream()) {
                return BitmapFactory.decodeStream(input);
            }
        } catch (Exception ignored) {
            return null;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private TextView label(String text, float size, int color, boolean bold) {
        TextView view = new TextView(this);
        view.setText(text);
        view.setTextSize(size);
        view.setTextColor(color);
        view.setGravity(Gravity.CENTER_VERTICAL);
        if (bold) view.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        return view;
    }

    private TextView button(String text, int size) {
        TextView view = label(text, size, TEXT, true);
        view.setGravity(Gravity.CENTER);
        view.setClickable(true);
        return view;
    }

    private TextView action(String text, int background, int foreground, Runnable callback) {
        TextView view = label(text, 13, foreground, true);
        view.setGravity(Gravity.CENTER);
        view.setBackground(shape(background, 0, 12));
        view.setOnClickListener(v -> callback.run());
        return view;
    }

    private GradientDrawable shape(int color, int stroke, int radius) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(color);
        drawable.setCornerRadius(dp(radius));
        if (stroke != 0) drawable.setStroke(dp(1), stroke);
        return drawable;
    }

    private LinearLayout.LayoutParams lp(int width, int height) {
        return new LinearLayout.LayoutParams(width < 0 ? width : dp(width), height < 0 ? height : dp(height));
    }

    private int dp(float value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    @Override
    protected void onDestroy() {
        io.shutdownNow();
        super.onDestroy();
    }
}
