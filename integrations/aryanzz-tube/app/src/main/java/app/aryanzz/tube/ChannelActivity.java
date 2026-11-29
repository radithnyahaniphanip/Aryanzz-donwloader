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

public class ChannelActivity extends Activity {
    private static final String API_URL = "https://aryanzz-donwloader.aryanz.workers.dev/api/youtube/channels/detail";
    private static final String THUMBNAIL_API_URL = "https://aryanzz-donwloader.aryanz.workers.dev/api/youtube/hybrid/thumbnail";
    private static final int BG = Color.rgb(8, 13, 23);
    private static final int CARD = Color.rgb(17, 28, 46);
    private static final int CARD_ALT = Color.rgb(22, 37, 59);
    private static final int LINE = Color.rgb(40, 59, 85);
    private static final int TEXT = Color.rgb(242, 247, 255);
    private static final int MUTED = Color.rgb(157, 174, 198);
    private static final int ACCENT = Color.rgb(139, 92, 246);

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newFixedThreadPool(4);
    private String channelUrl = "";
    private String activeTab = "videos";
    private LinearLayout body;
    private LinearLayout tabRow;
    private LinearLayout contentGrid;
    private ScrollView channelScroll;
    private TextView moreButton;
    private ProgressBar progress;
    private JSONObject currentResult;
    private String continuation = "";
    private boolean hasMore = false;
    private boolean loading = false;
    private boolean videoHeadingAdded = false;
    private boolean liveHeadingAdded = false;
    private boolean shortsHeadingAdded = false;
    private boolean playlistHeadingAdded = false;
    private boolean postHeadingAdded = false;
    private int autoFillPages = 0;
    private String autoLoadRequestedToken = "";
    private int loadGeneration = 0;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        channelUrl = getIntent().getStringExtra("channel_url");
        if (channelUrl == null) channelUrl = "";
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(Color.BLACK);
        buildShell();
        loadChannel("videos");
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
        toolbar.addView(label("CHANNEL", 12, TEXT, true), new LinearLayout.LayoutParams(0, dp(44), 1));
        TextView refresh = label("↻", 24, TEXT, true);
        refresh.setGravity(Gravity.CENTER);
        refresh.setOnClickListener(v -> loadChannel(activeTab));
        toolbar.addView(refresh, new LinearLayout.LayoutParams(dp(42), dp(44)));
        page.addView(toolbar, new LinearLayout.LayoutParams(-1, dp(56)));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setProgressTintList(android.content.res.ColorStateList.valueOf(ACCENT));
        progress.setVisibility(View.GONE);
        page.addView(progress, new LinearLayout.LayoutParams(-1, dp(2)));

        ScrollView scroll = new ScrollView(this);
        channelScroll = scroll;
        scroll.setFillViewport(true);
        body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setPadding(dp(15), dp(12), dp(15), dp(28));
        scroll.addView(body);
        scroll.setOnScrollChangeListener((View view, int scrollX, int scrollY, int oldScrollX, int oldScrollY) -> {
            if (scrollY + view.getHeight() >= body.getHeight() - dp(420)
                    && hasMore && !loading && !continuation.isEmpty()
                    && !continuation.equals(autoLoadRequestedToken)) {
                autoLoadRequestedToken = continuation;
                loadChannel(activeTab, true);
            }
        });
        page.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(page);
    }

    private void loadChannel(String tab) {
        loadChannel(tab, false);
    }

    private void loadChannel(String tab, boolean append) {
        if (channelUrl.isEmpty() || (append && (loading || continuation.isEmpty()))) return;
        loading = true;
        final int requestId = ++loadGeneration;
        if (!append) {
            activeTab = tab;
            autoFillPages = 0;
            autoLoadRequestedToken = "";
            continuation = "";
            hasMore = false;
            contentGrid = null;
            moreButton = null;
            videoHeadingAdded = false;
            liveHeadingAdded = false;
            shortsHeadingAdded = false;
            playlistHeadingAdded = false;
            postHeadingAdded = false;
            progress.setVisibility(View.VISIBLE);
            body.removeAllViews();
            body.addView(label("Memuat channel…", 13, MUTED, false), lp(-1, 48));
        } else {
            progress.setVisibility(View.VISIBLE);
            if (moreButton != null && contentGrid != null) {
                contentGrid.removeView(moreButton);
                moreButton = null;
            }
        }
        final String pageToken = append ? continuation : "";
        io.execute(() -> {
            JSONObject result = null;
            String error = "";
            try {
                String endpoint = API_URL + "?url=" + URLEncoder.encode(channelUrl, "UTF-8")
                        + "&tab=" + URLEncoder.encode(tab, "UTF-8");
                if (!pageToken.isEmpty()) endpoint += "&continuation=" + URLEncoder.encode(pageToken, "UTF-8");
                result = requestJson(endpoint);
                if (!result.optBoolean("ok", false)) error = result.optString("error", "Channel belum tersedia.");
            } catch (Exception e) {
                error = e.getMessage() == null ? "Koneksi channel gagal." : e.getMessage();
            }
            JSONObject finalResult = result;
            String finalError = error;
            main.post(() -> {
                if (requestId != loadGeneration || isFinishing()) return;
                loading = false;
                progress.setVisibility(View.GONE);
                if (finalResult == null || !finalResult.optBoolean("ok", false)) {
                    if (!append) body.removeAllViews();
                    body.addView(label(finalError, 12, MUTED, false), lp(-1, -2));
                    if (append && contentGrid != null && !continuation.isEmpty()) {
                        moreButton = action("Coba muat lagi", ACCENT, Color.WHITE, () -> loadChannel(activeTab, true));
                        contentGrid.addView(moreButton, lp(-1, 42));
                    } else {
                        body.addView(action("Coba lagi", ACCENT, Color.WHITE, () -> loadChannel(tab)), lp(-1, 42));
                    }
                    return;
                }
                if (append) {
                    appendChannelContent(finalResult);
                } else {
                    currentResult = finalResult;
                    renderChannel(finalResult);
                }
            });
        });
    }

    private void renderChannel(JSONObject result) {
        body.removeAllViews();
        JSONObject channelData = result.optJSONObject("channel");
        final JSONObject channel = channelData == null ? new JSONObject() : channelData;
        String title = channel.optString("title", "YouTube Channel");
        String avatarUrl = channel.optString("avatar", "");
        String bannerUrl = channel.optString("banner", "");

        ImageView banner = new ImageView(this);
        banner.setScaleType(ImageView.ScaleType.CENTER_CROP);
        banner.setBackground(shape(CARD_ALT, 0, 14));
        if (!bannerUrl.isEmpty() && !"null".equals(bannerUrl)) {
            body.addView(banner, lp(-1, 108));
            loadImage(bannerUrl, banner);
        }

        LinearLayout identity = new LinearLayout(this);
        identity.setGravity(Gravity.CENTER_VERTICAL);
        identity.setPadding(dp(3), dp(12), dp(3), dp(4));
        ImageView avatar = new ImageView(this);
        avatar.setScaleType(ImageView.ScaleType.CENTER_CROP);
        avatar.setBackground(shape(CARD_ALT, LINE, 50));
        avatar.setClipToOutline(true);
        identity.addView(avatar, new LinearLayout.LayoutParams(dp(82), dp(82)));
        if (!avatarUrl.isEmpty()) loadImage(avatarUrl, avatar);

        LinearLayout names = new LinearLayout(this);
        names.setOrientation(LinearLayout.VERTICAL);
        names.setPadding(dp(13), 0, 0, 0);
        LinearLayout channelNameRow = new LinearLayout(this);
        channelNameRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView channelTitle = label(title, 21, TEXT, true);
        channelTitle.setMaxLines(2);
        channelNameRow.addView(channelTitle, new LinearLayout.LayoutParams(0, -2, 1));
        if (channel.optBoolean("verified")) {
            TextView verified = label("✓", 11, Color.WHITE, true);
            verified.setGravity(Gravity.CENTER);
            verified.setBackground(shape(Color.rgb(45, 139, 255), 0, 20));
            channelNameRow.addView(verified, lp(20, 20));
        }
        names.addView(channelNameRow, lp(-1, -2));
        String handle = channel.optString("handle", "");
        String meta = handle.isEmpty() ? "" : "@" + handle;
        String subscribers = channel.optString("subscriberCount", "");
        String videoCount = channel.optString("videoCount", "");
        if (!subscribers.isEmpty()) meta += (meta.isEmpty() ? "" : " · ") + subscribers;
        if (!videoCount.isEmpty()) meta += (meta.isEmpty() ? "" : " · ") + videoCount + " video";
        TextView info = label(meta, 11, MUTED, false);
        LinearLayout.LayoutParams infoLp = lp(-1, -2);
        infoLp.topMargin = dp(5);
        names.addView(info, infoLp);
        identity.addView(names, new LinearLayout.LayoutParams(0, -2, 1));
        LinearLayout.LayoutParams identityLp = lp(-1, -2);
        identityLp.bottomMargin = dp(8);
        body.addView(identity, identityLp);

        String description = channel.optString("description", "");
        if (!description.isEmpty()) {
            TextView about = label(description, 11, MUTED, false);
            about.setMaxLines(4);
            LinearLayout.LayoutParams aboutLp = lp(-1, -2);
            aboutLp.bottomMargin = dp(12);
            body.addView(about, aboutLp);
        }

        LinearLayout actions = new LinearLayout(this);
        actions.setGravity(Gravity.CENTER_VERTICAL);
        TextView subscribe = action("Subscribe", Color.WHITE, Color.BLACK, () -> openOfficialChannel(channel.optString("url", channelUrl)));
        actions.addView(subscribe, new LinearLayout.LayoutParams(0, dp(42), 1));
        TextView community = action("Komunitas", CARD_ALT, TEXT, () -> loadChannel("community"));
        LinearLayout.LayoutParams communityLp = new LinearLayout.LayoutParams(0, dp(42), 1);
        communityLp.leftMargin = dp(8);
        actions.addView(community, communityLp);
        LinearLayout.LayoutParams actionLp = lp(-1, 44);
        actionLp.bottomMargin = dp(12);
        body.addView(actions, actionLp);

        tabRow = new LinearLayout(this);
        tabRow.setOrientation(LinearLayout.HORIZONTAL);
        HorizontalScrollView tabScroll = new HorizontalScrollView(this);
        tabScroll.setHorizontalScrollBarEnabled(false);
        JSONArray tabs = result.optJSONArray("tabs");
        List<String[]> tabOptions = new ArrayList<>();
        if (tabs != null) {
            for (int i = 0; i < tabs.length(); i++) {
                JSONObject item = tabs.optJSONObject(i);
                if (item == null) continue;
                String key = tabKey(item.optString("title"));
                if (!key.isEmpty()) tabOptions.add(new String[]{item.optString("title"), key});
            }
        }
        if (tabOptions.isEmpty()) {
            tabOptions.add(new String[]{"Beranda", "home"});
            tabOptions.add(new String[]{"Video", "videos"});
            tabOptions.add(new String[]{"Shorts", "shorts"});
            tabOptions.add(new String[]{"Live", "live"});
            tabOptions.add(new String[]{"Playlist", "playlists"});
            tabOptions.add(new String[]{"Postingan", "community"});
        } else {
            boolean hasVideos = tabOptions.stream().anyMatch(option -> "videos".equals(option[1]));
            boolean hasLive = tabOptions.stream().anyMatch(option -> "live".equals(option[1]));
            if (!hasVideos) tabOptions.add(new String[]{"Video", "videos"});
            if (!hasLive) tabOptions.add(new String[]{"Live", "live"});
        }
        for (String[] option : tabOptions) {
            boolean selected = activeTab.equals(option[1]);
            TextView chip = action(option[0], selected ? ACCENT : BG, selected ? Color.WHITE : MUTED,
                    () -> loadChannel(option[1]));
            LinearLayout.LayoutParams chipLp = lp(-2, 38);
            chipLp.rightMargin = dp(8);
            tabRow.addView(chip, chipLp);
        }
        tabScroll.addView(tabRow);
        LinearLayout.LayoutParams tabLp = lp(-1, 44);
        tabLp.bottomMargin = dp(10);
        body.addView(tabScroll, tabLp);

        contentGrid = new LinearLayout(this);
        contentGrid.setOrientation(LinearLayout.VERTICAL);
        body.addView(contentGrid, lp(-1, -2));
        appendChannelContent(result);
    }

    private void appendChannelContent(JSONObject result) {
        if (contentGrid == null) {
            contentGrid = new LinearLayout(this);
            contentGrid.setOrientation(LinearLayout.VERTICAL);
            body.addView(contentGrid, lp(-1, -2));
        }
        if (moreButton != null) {
            contentGrid.removeView(moreButton);
            moreButton = null;
        }

        JSONArray videos = result.optJSONArray("videos");
        JSONArray playlists = result.optJSONArray("playlists");
        JSONArray posts = result.optJSONArray("posts");
        int added = 0;

        if (videos != null && videos.length() > 0) {
            List<JSONObject> longVideos = new ArrayList<>();
            List<JSONObject> liveVideos = new ArrayList<>();
            List<JSONObject> shortVideos = new ArrayList<>();
            for (int i = 0; i < videos.length(); i++) {
                JSONObject item = videos.optJSONObject(i);
                if (item == null) continue;
                boolean shortItem = "shorts".equalsIgnoreCase(item.optString("kind"));
                boolean liveItem = "live".equalsIgnoreCase(item.optString("kind")) || "live".equals(activeTab);
                if (liveItem) {
                    liveVideos.add(item);
                } else if (shortItem) {
                    if ("home".equals(activeTab) || "shorts".equals(activeTab)) shortVideos.add(item);
                } else if (!"shorts".equals(activeTab) && !"live".equals(activeTab)) {
                    longVideos.add(item);
                }
            }
            added += appendVideoTiles(longVideos, "Video", false);
            added += appendVideoTiles(liveVideos, "Live & Siaran", false);
            added += appendVideoTiles(shortVideos, "Shorts", true);
        }

        if (playlists != null && playlists.length() > 0) {
            if (!playlistHeadingAdded) {
                contentGrid.addView(label("Playlist", 15, TEXT, true), lp(-1, 32));
                playlistHeadingAdded = true;
            }
            for (int i = 0; i < playlists.length(); i++) {
                JSONObject playlist = playlists.optJSONObject(i);
                if (playlist == null) continue;
                LinearLayout card = new LinearLayout(this);
                card.setOrientation(LinearLayout.HORIZONTAL);
                card.setGravity(Gravity.CENTER_VERTICAL);
                card.setPadding(dp(9), dp(8), dp(9), dp(8));
                card.setBackground(shape(CARD, LINE, 12));
                ImageView image = new ImageView(this);
                image.setScaleType(ImageView.ScaleType.CENTER_CROP);
                image.setBackground(shape(CARD_ALT, 0, 8));
                card.addView(image, new LinearLayout.LayoutParams(dp(112), dp(72)));
                String thumbnail = playlist.optString("thumbnail", "");
                if (!thumbnail.isEmpty()) loadImage(thumbnail, image);
                LinearLayout info = new LinearLayout(this);
                info.setOrientation(LinearLayout.VERTICAL);
                info.setPadding(dp(10), 0, 0, 0);
                TextView title = label(playlist.optString("title", "Playlist"), 12, TEXT, true);
                title.setMaxLines(2);
                info.addView(title, lp(-1, -2));
                String meta = playlist.optString("videoCount", "");
                if (meta.isEmpty()) meta = "Playlist YouTube";
                info.addView(label(meta, 10, MUTED, false), lp(-1, 22));
                card.addView(info, new LinearLayout.LayoutParams(0, -2, 1));
                String url = playlist.optString("url", "");
                card.setOnClickListener(v -> {
                    if (!url.isEmpty()) openOfficialChannel(url);
                });
                LinearLayout.LayoutParams cardLp = lp(-1, -2);
                cardLp.bottomMargin = dp(9);
                contentGrid.addView(card, cardLp);
                added++;
            }
        }

        if (posts != null && posts.length() > 0) {
            if (!postHeadingAdded) {
                contentGrid.addView(label("Postingan komunitas", 15, TEXT, true), lp(-1, 32));
                postHeadingAdded = true;
            }
            for (int i = 0; i < posts.length(); i++) {
                JSONObject post = posts.optJSONObject(i);
                if (post == null) continue;
                LinearLayout card = new LinearLayout(this);
                card.setOrientation(LinearLayout.VERTICAL);
                card.setPadding(dp(12), dp(10), dp(12), dp(10));
                card.setBackground(shape(CARD, LINE, 12));
                String author = post.optString("author", "");
                if (!author.isEmpty()) card.addView(label(author, 10, MUTED, true), lp(-1, 20));
                TextView text = label(post.optString("text", post.optString("title", "")), 12, TEXT, false);
                text.setMaxLines(7);
                card.addView(text, lp(-1, -2));
                String thumbnail = post.optString("thumbnail", "");
                if (!thumbnail.isEmpty()) {
                    ImageView image = new ImageView(this);
                    image.setScaleType(ImageView.ScaleType.CENTER_CROP);
                    image.setBackground(shape(CARD_ALT, 0, 8));
                    LinearLayout.LayoutParams imageLp = lp(-1, 150);
                    imageLp.topMargin = dp(8);
                    card.addView(image, imageLp);
                    loadImage(thumbnail, image);
                }
                String url = post.optString("url", "");
                if (!url.isEmpty()) {
                    TextView open = action("Lihat postingan", CARD_ALT, TEXT, () -> openOfficialChannel(url));
                    LinearLayout.LayoutParams openLp = lp(-1, 36);
                    openLp.topMargin = dp(8);
                    card.addView(open, openLp);
                }
                LinearLayout.LayoutParams cardLp = lp(-1, -2);
                cardLp.bottomMargin = dp(10);
                contentGrid.addView(card, cardLp);
                added++;
            }
        }

        continuation = result.optString("continuation", "");
        if ("null".equalsIgnoreCase(continuation)) continuation = "";
        hasMore = result.optBoolean("hasMore", false) && !continuation.isEmpty();
        if (added == 0 && !hasMore && contentGrid.getChildCount() == 0) {
            String empty = "live".equals(activeTab) ? "Belum ada siaran publik di channel ini." : "Belum ada konten yang dapat ditampilkan pada tab ini.";
            contentGrid.addView(label(empty, 12, MUTED, false), lp(-1, 48));
        }
        if (hasMore) {
            moreButton = action("Muat lebih banyak", ACCENT, Color.WHITE, () -> loadChannel(activeTab, true));
            LinearLayout.LayoutParams moreLp = lp(-1, 42);
            moreLp.topMargin = dp(8);
            contentGrid.addView(moreButton, moreLp);
            if (added > 0 && autoFillPages < 2 && channelScroll != null
                    && body.getHeight() < channelScroll.getHeight() + dp(120)
                    && !continuation.isEmpty() && !continuation.equals(autoLoadRequestedToken)) {
                autoLoadRequestedToken = continuation;
                autoFillPages++;
                channelScroll.post(() -> {
                    if (!loading && hasMore && !isFinishing()) loadChannel(activeTab, true);
                });
            }
        }
    }

    private int appendVideoTiles(List<JSONObject> items, String heading, boolean shorts) {
        if (items == null || items.isEmpty()) return 0;
        if (shorts) {
            if (!shortsHeadingAdded) {
                contentGrid.addView(label(heading, 15, TEXT, true), lp(-1, 30));
                shortsHeadingAdded = true;
            }
        } else if ("Live & Siaran".equals(heading)) {
            if (!liveHeadingAdded) {
                contentGrid.addView(label(heading, 15, TEXT, true), lp(-1, 30));
                liveHeadingAdded = true;
            }
        } else if (!videoHeadingAdded) {
            contentGrid.addView(label(heading, 15, TEXT, true), lp(-1, 30));
            videoHeadingAdded = true;
        }
        int added = 0;
        if (shorts) {
            // Channel Shorts use the same single-column vertical poster layout as
            // the dedicated Shorts tab; never squeeze them into two half-width cards.
            for (JSONObject item : items) {
                if (item == null) continue;
                contentGrid.addView(videoTile(item), lp(-1, -2));
                View spacer = new View(this);
                contentGrid.addView(spacer, lp(1, dp(13)));
                added++;
            }
            return added;
        }
        for (int i = 0; i < items.size(); i += 2) {
            LinearLayout line = new LinearLayout(this);
            line.setGravity(Gravity.TOP);
            JSONObject first = items.get(i);
            if (first != null) {
                line.addView(videoTile(first), new LinearLayout.LayoutParams(0, -2, 1));
                added++;
            }
            if (i + 1 < items.size()) {
                JSONObject second = items.get(i + 1);
                line.addView(new View(this), lp(10, 1));
                if (second != null) {
                    line.addView(videoTile(second), new LinearLayout.LayoutParams(0, -2, 1));
                    added++;
                }
            } else {
                line.addView(new View(this), new LinearLayout.LayoutParams(0, 1, 1));
            }
            LinearLayout.LayoutParams lineLp = lp(-1, -2);
            lineLp.bottomMargin = dp(13);
            contentGrid.addView(line, lineLp);
        }
        return added;
    }

    private LinearLayout videoTile(JSONObject video) {
        LinearLayout tile = new LinearLayout(this);
        tile.setOrientation(LinearLayout.VERTICAL);
        ImageView image = new ImageView(this);
        image.setScaleType(ImageView.ScaleType.FIT_CENTER);
        image.setBackground(shape(Color.BLACK, LINE, 12));
        boolean shortTile = "shorts".equals(activeTab) || "shorts".equalsIgnoreCase(video.optString("kind"));
        int availableWidth = getResources().getDisplayMetrics().widthPixels - dp(shortTile ? 30 : 40);
        int tileWidth = Math.max(dp(120), shortTile ? availableWidth : availableWidth / 2);
        int mediaHeight = shortTile
                ? Math.round(tileWidth * 16f / 9f) : Math.round(tileWidth * 9f / 16f);
        tile.addView(image, lp(-1, mediaHeight));
        String videoKey = video.optString("id", "");
        final String thumbnail = video.optString("thumbnail", "").isEmpty() || "null".equals(video.optString("thumbnail"))
                ? "https://i.ytimg.com/vi/" + videoKey + "/hqdefault.jpg" : video.optString("thumbnail");
        if (!thumbnail.isEmpty()) loadImage(thumbnail, image);
        TextView title = label(video.optString("title"), 12, TEXT, true);
        title.setMaxLines(2);
        LinearLayout.LayoutParams titleLp = lp(-1, 40);
        titleLp.topMargin = dp(5);
        tile.addView(title, titleLp);
        String liveStatus = video.optString("liveStatus", "");
        if ("null".equalsIgnoreCase(liveStatus)) liveStatus = "";
        if ("live".equals(activeTab) && liveStatus.isEmpty()) liveStatus = "Siaran";
        if (!liveStatus.isEmpty()) {
            TextView live = label(liveStatus, 9, ACCENT, true);
            tile.addView(live, lp(-1, 18));
        }
        String description = video.optString("description", "");
        if (!description.isEmpty() && !"null".equalsIgnoreCase(description)) {
            TextView summary = label(description, 10, MUTED, false);
            summary.setMaxLines(3);
            summary.setEllipsize(android.text.TextUtils.TruncateAt.END);
            LinearLayout.LayoutParams summaryLp = lp(-1, -2);
            summaryLp.topMargin = dp(2);
            tile.addView(summary, summaryLp);
        }
        String duration = video.optString("duration", "");
        if (duration.matches("[0-9]+")) {
            try {
                long seconds = Long.parseLong(duration);
                duration = seconds <= 0 ? "" : seconds >= 3600
                    ? String.format(java.util.Locale.US,"%d:%02d:%02d",seconds/3600,(seconds%3600)/60,seconds%60)
                    : String.format(java.util.Locale.US,"%d:%02d",seconds/60,seconds%60);
            } catch (NumberFormatException ignored) { duration = ""; }
        }
        if ("null".equals(duration)) duration = "";
        TextView meta = label(duration, 10, MUTED, false);
        tile.addView(meta, lp(-1, 18));
        tile.setOnClickListener(v -> {
            String url = video.optString("url", "");
            String id = video.optString("id", "");
            if (id.isEmpty()) id = videoId(url);
            if (!id.matches("[A-Za-z0-9_-]{11}")) return;
            Intent intent = new Intent(this, PlayerActivity.class);
            intent.putExtra("video_id", id);
            intent.putExtra("video_title", video.optString("title"));
            intent.putExtra("video_channel", video.optString("channel", title()));
            intent.putExtra("video_thumbnail", thumbnail);
            intent.putExtra("is_shorts", "shorts".equals(activeTab) || "shorts".equals(video.optString("kind")));
            startActivity(intent);
        });
        return tile;
    }

    private String title() {
        JSONObject channel = currentResult == null ? null : currentResult.optJSONObject("channel");
        return channel == null ? "" : channel.optString("title", "");
    }

    private String videoId(String raw) {
        try {
            Uri uri = Uri.parse(raw);
            String id = uri.getQueryParameter("v");
            if (id == null || id.isEmpty()) {
                List<String> parts = uri.getPathSegments();
                if (!parts.isEmpty()) id = parts.get(parts.size() - 1);
            }
            return id == null ? "" : id;
        } catch (Exception ignored) { return ""; }
    }

    private String tabKey(String title) {
        String value = title == null ? "" : title.toLowerCase(java.util.Locale.ROOT);
        if (value.contains("short")) return "shorts";
        if (value.contains("live") || value.contains("stream")) return "live";
        if (value.contains("playlist")) return "playlists";
        if (value.contains("community") || value.contains("post")) return "community";
        if (value.contains("video")) return "videos";
        if (value.contains("home") || value.contains("beranda")) return "home";
        return "";
    }

    private void openOfficialChannel(String url) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
        catch (Exception ignored) {}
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

    private List<String> youtubeThumbnailCandidates(String raw) {
        List<String> candidates = new ArrayList<>();
        try {
            Uri uri = Uri.parse(raw);
            String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(java.util.Locale.ROOT);
            List<String> segments = uri.getPathSegments();
            if ((host.equals("i.ytimg.com") || host.equals("img.youtube.com")) && segments.size() >= 3
                    && ("vi".equals(segments.get(0)) || "vi_webp".equals(segments.get(0)))) {
                String videoId = segments.get(1);
                if (videoId.matches("[A-Za-z0-9_-]{11}")) {
                    for (String variant : new String[]{"maxresdefault", "hq720", "sddefault", "hqdefault", "mqdefault", "default"}) {
                        String candidate = "https://" + host + "/vi/" + videoId + "/" + variant + ".jpg";
                        if (!candidates.contains(candidate)) candidates.add(candidate);
                    }
                }
            }
        } catch (Exception ignored) {}
        if (raw != null && !raw.isEmpty() && !candidates.contains(raw)) candidates.add(raw);
        return candidates;
    }

    private void loadImage(String url, ImageView target) {
        if (url == null || url.trim().isEmpty()) return;
        target.setTag(url);
        io.execute(() -> {
            Bitmap bitmap = null;
            for (String candidate : youtubeThumbnailCandidates(url)) {
                if (bitmap != null || !url.equals(target.getTag())) break;
                bitmap = fetchImageBitmap(candidate, false);
                if (bitmap == null) bitmap = fetchImageBitmap(candidate, true);
            }
            Bitmap finalBitmap = bitmap;
            if (finalBitmap != null) main.post(() -> {
                if (url.equals(target.getTag())) target.setImageBitmap(finalBitmap);
            });
        });
    }

    private Bitmap fetchImageBitmap(String sourceUrl, boolean proxy) {
        HttpURLConnection connection = null;
        try {
            String requestUrl = sourceUrl;
            if (proxy) requestUrl = THUMBNAIL_API_URL + "?url=" + URLEncoder.encode(sourceUrl, "UTF-8");
            connection = (HttpURLConnection) new URL(requestUrl).openConnection();
            connection.setConnectTimeout(5000);
            connection.setReadTimeout(7000);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestProperty("Accept", "image/webp,image/jpeg,image/png,image/*");
            connection.setRequestProperty("User-Agent", "ARYANZZ-Tube-Android/1.0");
            connection.setRequestProperty("Referer", "https://www.youtube.com/");
            int status = connection.getResponseCode();
            String contentType = connection.getContentType();
            if (status != 200 || contentType == null || !contentType.toLowerCase(java.util.Locale.ROOT).startsWith("image/")) {
                return null;
            }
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
        view.setBackground(shape(background, 0, 20));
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
