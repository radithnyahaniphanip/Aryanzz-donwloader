package app.aryanzz.tube;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.net.Uri;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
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
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class DonghuaEpisodesActivity extends Activity {
    private static final String API_URL = "https://aryanzz-donwloader.aryanz.workers.dev/api/donghua/episodes";
    private static final int BG = Color.rgb(8, 13, 23);
    private static final int CARD = Color.rgb(17, 28, 46);
    private static final int LINE = Color.rgb(40, 59, 85);
    private static final int TEXT = Color.rgb(242, 247, 255);
    private static final int MUTED = Color.rgb(157, 174, 198);
    private static final int ACCENT = Color.rgb(139, 92, 246);

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newFixedThreadPool(3);
    private LinearLayout body;
    private ProgressBar progress;
    private String seriesUrl = "";
    private String requestedTitle = "";
    private boolean loading = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(Color.BLACK);
        seriesUrl = getIntent().getStringExtra("url");
        requestedTitle = getIntent().getStringExtra("title");
        buildShell();
        loadEpisodes();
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

        TextView title = label("DAFTAR EPISODE", 12, TEXT, true);
        toolbar.addView(title, new LinearLayout.LayoutParams(0, dp(44), 1));

        TextView refresh = button("↻", 24);
        refresh.setOnClickListener(v -> loadEpisodes());
        toolbar.addView(refresh, new LinearLayout.LayoutParams(dp(42), dp(44)));
        page.addView(toolbar, new LinearLayout.LayoutParams(-1, dp(56)));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setProgressTintList(android.content.res.ColorStateList.valueOf(ACCENT));
        progress.setVisibility(View.GONE);
        page.addView(progress, new LinearLayout.LayoutParams(-1, dp(2)));

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setPadding(dp(16), dp(16), dp(16), dp(28));
        scroll.addView(body);
        page.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(page);
    }

    private void loadEpisodes() {
        if (loading || seriesUrl == null || seriesUrl.isEmpty()) return;
        loading = true;
        progress.setVisibility(View.VISIBLE);
        body.removeAllViews();
        body.addView(label("Mengambil daftar episode…", 13, MUTED, false), lp(-1, 54));
        io.execute(() -> {
            JSONObject result = null;
            String error = "";
            try {
                String slug = Uri.parse(seriesUrl).getLastPathSegment();
                String endpoint = slug == null || slug.isEmpty()
                        ? API_URL + "?url=" + URLEncoder.encode(seriesUrl, "UTF-8")
                        : API_URL + "?slug=" + URLEncoder.encode(slug, "UTF-8");
                result = requestJson(endpoint);
                if (!result.optBoolean("ok", false)) error = result.optString("error", "Daftar episode belum tersedia.");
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
                    body.addView(action("Coba lagi", ACCENT, Color.WHITE, this::loadEpisodes), retry);
                    return;
                }
                renderEpisodes(finalResult);
            });
        });
    }

    private void renderEpisodes(JSONObject data) {
        body.removeAllViews();
        String actualTitle = data.optString("title", requestedTitle);
        if (actualTitle.isEmpty()) actualTitle = "Daftar episode";
        body.addView(label(actualTitle, 21, TEXT, true), lp(-1, -2));
        String count = data.optInt("count", 0) + " episode tersedia";
        TextView meta = label(count, 11, MUTED, false);
        meta.setPadding(0, dp(4), 0, dp(14));
        body.addView(meta);

        JSONArray episodes = data.optJSONArray("episodes");
        if (episodes == null || episodes.length() == 0) {
            body.addView(label("Belum ada episode yang dapat ditampilkan.", 12, MUTED, false), lp(-1, 48));
            return;
        }
        for (int i = 0; i < episodes.length(); i++) {
            JSONObject episode = episodes.optJSONObject(i);
            if (episode == null) continue;
            addEpisode(episode);
        }
    }

    private void addEpisode(JSONObject episode) {
        String number = episode.optString("number");
        String title = episode.optString("title", "Episode " + number);
        String date = episode.optString("date");
        String language = episode.optString("language");
        String url = episode.optString("url");

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(13), dp(11), dp(13), dp(11));
        card.setBackground(shape(CARD, LINE, 14));

        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        TextView badge = label(number.isEmpty() ? "▶" : number, 13, ACCENT, true);
        badge.setGravity(Gravity.CENTER);
        badge.setBackground(shape(Color.rgb(34, 32, 64), 0, 9));
        top.addView(badge, new LinearLayout.LayoutParams(dp(46), dp(36)));

        TextView episodeTitle = label(title, 13, TEXT, true);
        episodeTitle.setMaxLines(2);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(0, -2, 1);
        titleLp.leftMargin = dp(10);
        top.addView(episodeTitle, titleLp);
        TextView play = label("▶", 15, ACCENT, true);
        play.setGravity(Gravity.CENTER);
        top.addView(play, new LinearLayout.LayoutParams(dp(28), dp(36)));
        card.addView(top);

        String detail = date;
        if (!language.isEmpty()) detail += (detail.isEmpty() ? "" : " · ") + language;
        TextView subtitle = label(detail, 10, MUTED, false);
        LinearLayout.LayoutParams subtitleLp = lp(-1, -2);
        subtitleLp.topMargin = dp(7);
        card.addView(subtitle, subtitleLp);

        card.setClickable(true);
        card.setOnClickListener(v -> {
            if (url.isEmpty()) return;
            Intent intent = new Intent(this, DonghuaActivity.class);
            intent.putExtra("url", url);
            intent.putExtra("title", title);
            startActivity(intent);
        });
        LinearLayout.LayoutParams cardLp = lp(-1, -2);
        cardLp.bottomMargin = dp(8);
        body.addView(card, cardLp);
    }

    private JSONObject requestJson(String urlString) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(urlString).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(12000);
        connection.setReadTimeout(18000);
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
        if (url == null || url.isEmpty()) return;
        target.setTag(url);
        io.execute(() -> {
            try {
                HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
                connection.setConnectTimeout(9000);
                connection.setReadTimeout(9000);
                Bitmap bitmap;
                try (InputStream input = connection.getInputStream()) { bitmap = BitmapFactory.decodeStream(input); }
                connection.disconnect();
                if (bitmap != null) main.post(() -> {
                    if (url.equals(target.getTag())) target.setImageBitmap(bitmap);
                });
            } catch (Exception ignored) {}
        });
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
