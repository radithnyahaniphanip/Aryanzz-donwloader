package app.aryanzz.tube;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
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
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class DonghuaScheduleActivity extends Activity {
    private static final String API_URL = "https://aryanzz-donwloader.aryanz.workers.dev/api/donghua/schedule";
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
    private final List<JSONObject> days = new ArrayList<>();
    private LinearLayout body;
    private LinearLayout dayChips;
    private ProgressBar progress;
    private String activeDay = "Monday";
    private boolean loading = false;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(Color.BLACK);
        activeDay = todayName();
        buildShell();
        loadSchedule();
    }

    private void buildShell() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setBackgroundColor(BG);

        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(dp(12), dp(6), dp(12), dp(6));
        toolbar.setBackgroundColor(CARD);
        TextView back = label("‹", 30, TEXT, true);
        back.setGravity(Gravity.CENTER);
        back.setOnClickListener(v -> finish());
        toolbar.addView(back, new LinearLayout.LayoutParams(dp(42), dp(44)));
        toolbar.addView(label("JADWAL TAYANG", 12, TEXT, true), new LinearLayout.LayoutParams(0, dp(44), 1));
        TextView refresh = label("↻", 24, TEXT, true);
        refresh.setGravity(Gravity.CENTER);
        refresh.setOnClickListener(v -> loadSchedule());
        toolbar.addView(refresh, new LinearLayout.LayoutParams(dp(42), dp(44)));
        page.addView(toolbar, new LinearLayout.LayoutParams(-1, dp(56)));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setProgressTintList(android.content.res.ColorStateList.valueOf(ACCENT));
        progress.setVisibility(View.GONE);
        page.addView(progress, new LinearLayout.LayoutParams(-1, dp(2)));

        HorizontalScrollView horizontal = new HorizontalScrollView(this);
        horizontal.setHorizontalScrollBarEnabled(false);
        dayChips = new LinearLayout(this);
        dayChips.setPadding(dp(14), dp(10), dp(14), dp(10));
        dayChips.setOrientation(LinearLayout.HORIZONTAL);
        horizontal.addView(dayChips);
        page.addView(horizontal, new LinearLayout.LayoutParams(-1, dp(56)));

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setPadding(dp(15), dp(8), dp(15), dp(26));
        scroll.addView(body);
        page.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(page);
    }

    private void loadSchedule() {
        if (loading) return;
        loading = true;
        progress.setVisibility(View.VISIBLE);
        body.removeAllViews();
        body.addView(label("Memuat jadwal rilis…", 13, MUTED, false), lp(-1, 48));
        io.execute(() -> {
            JSONObject result = null;
            String error = "";
            try {
                result = requestJson(API_URL);
                if (!result.optBoolean("ok", false)) error = result.optString("error", "Jadwal belum tersedia.");
            } catch (Exception e) {
                error = e.getMessage() == null ? "Koneksi jadwal gagal." : e.getMessage();
            }
            JSONObject finalResult = result;
            String finalError = error;
            main.post(() -> {
                loading = false;
                progress.setVisibility(View.GONE);
                if (finalResult == null || !finalResult.optBoolean("ok", false)) {
                    body.removeAllViews();
                    body.addView(label(finalError, 12, MUTED, false), lp(-1, -2));
                    body.addView(action("Coba lagi", ACCENT, Color.WHITE, this::loadSchedule), lp(-1, 42));
                    return;
                }
                days.clear();
                JSONArray array = finalResult.optJSONArray("days");
                if (array != null) {
                    for (int i = 0; i < array.length(); i++) {
                        JSONObject day = array.optJSONObject(i);
                        if (day != null) days.add(day);
                    }
                }
                renderSchedule();
            });
        });
    }

    private void renderSchedule() {
        dayChips.removeAllViews();
        for (JSONObject day : days) {
            String name = day.optString("day");
            boolean selected = name.equalsIgnoreCase(activeDay);
            TextView chip = action(dayChipLabel(name), selected ? ACCENT : CARD_ALT,
                    selected ? Color.WHITE : MUTED, () -> {
                        activeDay = name;
                        renderSchedule();
                    });
            LinearLayout.LayoutParams chipLp = lp(-2, 36);
            chipLp.rightMargin = dp(7);
            dayChips.addView(chip, chipLp);
        }

        body.removeAllViews();
        JSONObject selectedDay = null;
        for (JSONObject day : days) {
            if (day.optString("day").equalsIgnoreCase(activeDay)) {
                selectedDay = day;
                break;
            }
        }
        if (selectedDay == null && !days.isEmpty()) selectedDay = days.get(0);
        if (selectedDay == null) {
            body.addView(label("Belum ada jadwal yang tersedia.", 12, MUTED, false), lp(-1, 48));
            return;
        }

        String dayName = selectedDay.optString("day");
        JSONArray items = selectedDay.optJSONArray("items");
        int count = items == null ? 0 : items.length();
        body.addView(label(dayHeadingLabel(dayName), 19, TEXT, true), lp(-1, 34));
        TextView note = label("Jadwal episode berdasarkan hari rilis serial · waktu dapat berubah.", 11, MUTED, false);
        note.setMaxLines(2);
        LinearLayout.LayoutParams noteLp = lp(-1, -2);
        noteLp.bottomMargin = dp(12);
        body.addView(note, noteLp);

        if (count == 0) {
            body.addView(label("Tidak ada serial terjadwal pada hari ini.", 12, MUTED, false), lp(-1, 48));
            return;
        }
        for (int i = 0; i < count; i++) {
            JSONObject item = items.optJSONObject(i);
            if (item != null) addScheduleCard(item);
        }
    }

    private void addScheduleCard(JSONObject item) {
        LinearLayout card = new LinearLayout(this);
        card.setGravity(Gravity.CENTER_VERTICAL);
        card.setPadding(dp(9), dp(9), dp(11), dp(9));
        card.setBackground(shape(CARD, LINE, 14));

        ImageView image = new ImageView(this);
        image.setScaleType(ImageView.ScaleType.CENTER_CROP);
        image.setBackground(shape(CARD_ALT, 0, 9));
        card.addView(image, new LinearLayout.LayoutParams(dp(86), dp(116)));
        String imageUrl = item.optString("image");
        if (!imageUrl.isEmpty()) loadImage(imageUrl, image);

        LinearLayout details = new LinearLayout(this);
        details.setOrientation(LinearLayout.VERTICAL);
        details.setPadding(dp(11), 0, 0, 0);
        TextView title = label(item.optString("title"), 13, TEXT, true);
        title.setMaxLines(2);
        details.addView(title, lp(-1, -2));

        String episode = item.optString("episode");
        TextView episodeLabel = label(episode.isEmpty() ? "Episode baru" : "Episode " + episode, 11, ACCENT, true);
        LinearLayout.LayoutParams episodeLp = lp(-1, -2);
        episodeLp.topMargin = dp(6);
        details.addView(episodeLabel, episodeLp);

        long releaseAt = item.optLong("releaseAt", 0);
        String release = releaseAt > 0
                ? new SimpleDateFormat("EEEE, d MMMM yyyy · HH:mm", new Locale("id", "ID"))
                    .format(new Date(releaseAt * 1000L))
                : (item.optString("countdown").isEmpty()
                    ? "Waktu rilis belum diumumkan"
                    : "Perkiraan rilis · " + item.optString("countdown"));
        TextView date = label(release, 10, MUTED, false);
        LinearLayout.LayoutParams dateLp = lp(-1, -2);
        dateLp.topMargin = dp(5);
        details.addView(date, dateLp);

        card.addView(details, new LinearLayout.LayoutParams(0, -2, 1));
        card.setClickable(true);
        card.setOnClickListener(v -> {
            Intent intent = new Intent(this, DonghuaEpisodesActivity.class);
            intent.putExtra("media_id", item.optString("id"));
            intent.putExtra("catalog_type", item.optString("type", "donghua"));
            intent.putExtra("title", item.optString("title"));
            startActivity(intent);
        });
        LinearLayout.LayoutParams cardLp = lp(-1, -2);
        cardLp.bottomMargin = dp(9);
        body.addView(card, cardLp);
    }

    private String todayName() {
        String[] names = {"Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"};
        return names[Calendar.getInstance().get(Calendar.DAY_OF_WEEK) - 1];
    }

    private int calendarDay(String englishDay) {
        switch (englishDay.toLowerCase(Locale.ROOT)) {
            case "sunday": return Calendar.SUNDAY;
            case "monday": return Calendar.MONDAY;
            case "tuesday": return Calendar.TUESDAY;
            case "wednesday": return Calendar.WEDNESDAY;
            case "thursday": return Calendar.THURSDAY;
            case "friday": return Calendar.FRIDAY;
            case "saturday": return Calendar.SATURDAY;
            default: return Calendar.getInstance().get(Calendar.DAY_OF_WEEK);
        }
    }

    private Calendar dateForDay(String englishDay) {
        Calendar target = Calendar.getInstance();
        int today = target.get(Calendar.DAY_OF_WEEK);
        int requested = calendarDay(englishDay);
        int offset = (requested - today + 7) % 7;
        target.add(Calendar.DAY_OF_YEAR, offset);
        return target;
    }

    private String dayChipLabel(String englishDay) {
        Calendar target = dateForDay(englishDay);
        int offset = Math.floorMod(calendarDay(englishDay)
                - Calendar.getInstance().get(Calendar.DAY_OF_WEEK), 7);
        if (offset == 0) return "Hari ini";
        if (offset == 1) return "Besok";
        return new SimpleDateFormat("EEE, d MMM", new Locale("id", "ID")).format(target.getTime());
    }

    private String dayHeadingLabel(String englishDay) {
        Calendar target = dateForDay(englishDay);
        String date = new SimpleDateFormat("EEEE, d MMMM yyyy", new Locale("id", "ID")).format(target.getTime());
        int offset = Math.floorMod(calendarDay(englishDay) - Calendar.getInstance().get(Calendar.DAY_OF_WEEK), 7);
        if (offset == 0) return "Hari ini · " + date;
        if (offset == 1) return "Besok · " + date;
        return date;
    }

    private JSONObject requestJson(String urlString) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(urlString).openConnection();
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(25000);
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
            Bitmap finalBitmap = bitmap;
            if (finalBitmap != null) main.post(() -> {
                if (url.equals(target.getTag())) target.setImageBitmap(finalBitmap);
            });
        });
    }

    private Bitmap fetchImageBitmap(String requestUrl) {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(requestUrl).openConnection();
            connection.setConnectTimeout(12000);
            connection.setReadTimeout(12000);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestProperty("Accept", "image/webp,image/jpeg,image/png,image/*");
            connection.setRequestProperty("User-Agent", "ARYANZZ-Tube-Android/1.0");
            String host = android.net.Uri.parse(requestUrl).getHost();
            if (host == null || !(host.equalsIgnoreCase("s1.anilist.co") || host.equalsIgnoreCase("s2.anilist.co")
                    || host.equalsIgnoreCase("s3.anilist.co") || host.equalsIgnoreCase("s4.anilist.co")
                    || host.toLowerCase(Locale.ROOT).endsWith(".hdslb.com")
                    || host.toLowerCase(Locale.ROOT).endsWith(".bstarstatic.com")
                    || host.equalsIgnoreCase("media.kitsu.app") || host.equalsIgnoreCase("media.kitsu.io"))) return null;
            int status = connection.getResponseCode();
            String contentType = connection.getContentType();
            if (status != 200 || contentType == null || !contentType.toLowerCase(Locale.ROOT).startsWith("image/")) return null;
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

    private TextView action(String text, int background, int foreground, Runnable callback) {
        TextView view = label(text, 12, foreground, true);
        view.setGravity(Gravity.CENTER);
        view.setPadding(dp(12), 0, dp(12), 0);
        view.setBackground(shape(background, 0, 18));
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
