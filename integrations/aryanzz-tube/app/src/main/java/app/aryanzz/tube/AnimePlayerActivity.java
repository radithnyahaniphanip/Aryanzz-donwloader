package app.aryanzz.tube;

import android.app.Activity;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.media3.common.MediaItem;
import androidx.media3.common.C;
import androidx.media3.common.Tracks;
import androidx.media3.common.TrackSelectionOverride;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.VideoSize;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.ui.AspectRatioFrameLayout;
import androidx.media3.ui.PlayerView;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

@UnstableApi
/**
 * Full-screen ARYANZZ Media Engine for authorized direct MP4, HLS and DASH streams.
 * YouTube continues to use its official IFrame player and attribution.
 */
public class AnimePlayerActivity extends Activity {
    private static final int BG = Color.rgb(8, 11, 18);
    private static final int PANEL = Color.rgb(17, 28, 46);
    private static final int TEXT = Color.rgb(242, 247, 255);
    private static final int MUTED = Color.rgb(157, 174, 198);
    private static final int ACCENT = Color.rgb(83, 139, 255);

    private ExoPlayer player;
    private PlayerView playerView;
    private LinearLayout root;
    private LinearLayout toolbar;
    private LinearLayout details;
    private FrameLayout playerFrame;
    private TextView status;
    private TextView retryOverlay;
    private TextView fullscreenButton;
    private TextView speedControl;
    private TextView qualityControl;
    private TextView subtitleControl;
    private LinearLayout ratioRow;
    private int previousRequestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
    private String streamUrl = "";
    private String refererUrl = "";
    private String mimeType = "";
    private String videoTitle = "Anime & Donghua";
    private boolean fullscreen = false;
    private int previousSystemUi;
    private int playerHeight;
    private String resumeKey = "";
    private final android.os.Handler progressHandler = new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable progressTask = new Runnable() {
        public void run() { savePosition(); progressHandler.postDelayed(this, 5000); }
    };

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(Color.BLACK);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        streamUrl = getIntent().getStringExtra("stream_url");
        refererUrl = getIntent().getStringExtra("referer_url");
        mimeType = getIntent().getStringExtra("mime_type");
        if (refererUrl == null) refererUrl = "";
        if (mimeType == null) mimeType = "";
        String suppliedTitle = getIntent().getStringExtra("video_title");
        if (suppliedTitle != null && !suppliedTitle.trim().isEmpty()) videoTitle = suppliedTitle.trim();

        if (!isValidMediaUrl(streamUrl)) {
            showInvalidSource();
            return;
        }
        resumeKey = "native_resume_" + java.util.UUID.nameUUIDFromBytes(streamUrl.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        buildPlayerUi();
        applyImmersiveMode();
        initializePlayer();
    }

    private int dp(float value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    private TextView label(String value, float size, int color, boolean bold) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(size);
        view.setTextColor(color);
        view.setGravity(Gravity.CENTER_VERTICAL);
        if (bold) view.setTypeface(android.graphics.Typeface.DEFAULT, android.graphics.Typeface.BOLD);
        return view;
    }

    private TextView toolbarButton(String value, Runnable click) {
        TextView view = label(value, 23, TEXT, true);
        view.setGravity(Gravity.CENTER);
        view.setClickable(true);
        view.setFocusable(true);
        view.setOnClickListener(v -> click.run());
        return view;
    }

    private void buildPlayerUi() {
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BG);
        setContentView(root);

        toolbar = new LinearLayout(this);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(dp(12), dp(5), dp(12), dp(5));
        toolbar.setBackgroundColor(PANEL);

        TextView back = toolbarButton("‹", this::finish);
        toolbar.addView(back, new LinearLayout.LayoutParams(dp(42), dp(46)));

        toolbar.setVisibility(View.GONE);
        root.addView(toolbar, new LinearLayout.LayoutParams(-1, 0));

        playerFrame = new FrameLayout(this);
        playerFrame.setBackgroundColor(Color.BLACK);
        playerView = new PlayerView(this);
        playerView.setUseController(true);
        // Keep the media itself unobstructed. Controls appear only after a tap
        // and disappear automatically; no provider or ARYANZZ chrome is added.
        playerView.setControllerAutoShow(false);
        playerView.setControllerHideOnTouch(true);
        playerView.setControllerShowTimeoutMs(1800);
        playerView.setUseArtwork(false);
        playerView.setShowBuffering(PlayerView.SHOW_BUFFERING_WHEN_PLAYING);
        playerView.setShowSubtitleButton(false);
        playerView.setResizeMode(AspectRatioFrameLayout.RESIZE_MODE_FIT);
        playerView.setKeepContentOnPlayerReset(true);
        playerView.setBackgroundColor(Color.BLACK);
        playerFrame.addView(playerView, new FrameLayout.LayoutParams(-1, -1));
        hideOptionalControllerButtons();
        retryOverlay = label("Coba lagi", 13, Color.WHITE, true);
        retryOverlay.setGravity(Gravity.CENTER);
        retryOverlay.setPadding(dp(18), dp(11), dp(18), dp(11));
        retryOverlay.setBackground(ratioBackground(ACCENT));
        retryOverlay.setVisibility(View.GONE);
        retryOverlay.setOnClickListener(v -> retryPlayback());
        FrameLayout.LayoutParams retryOverlayParams =
                new FrameLayout.LayoutParams(-2, dp(46), Gravity.CENTER);
        playerFrame.addView(retryOverlay, retryOverlayParams);
        playerHeight = Math.min(dp(260), Math.round(getResources().getDisplayMetrics().widthPixels * 9f / 16f));
        root.addView(playerFrame, new LinearLayout.LayoutParams(-1, 0, 1));

        details = new LinearLayout(this);
        details.setOrientation(LinearLayout.VERTICAL);
        details.setPadding(dp(17), dp(16), dp(17), dp(24));
        details.addView(label(videoTitle, 18, TEXT, true), new LinearLayout.LayoutParams(-1, -2));

        ratioRow = new LinearLayout(this);
        ratioRow.setGravity(Gravity.CENTER_VERTICAL);
        ratioRow.setPadding(0, dp(10), 0, dp(3));
        TextView wideRatio = ratioButton("16:9  ⛶", true);
        wideRatio.setOnClickListener(v -> enterRatioFullscreen(true));
        ratioRow.addView(wideRatio, new LinearLayout.LayoutParams(-2, dp(36)));
        TextView tallRatio = ratioButton("9:16  ⛶", false);
        tallRatio.setOnClickListener(v -> enterRatioFullscreen(false));
        LinearLayout.LayoutParams tallRatioLp = new LinearLayout.LayoutParams(-2, dp(36));
        tallRatioLp.leftMargin = dp(8);
        ratioRow.addView(tallRatio, tallRatioLp);
        details.addView(ratioRow, new LinearLayout.LayoutParams(-1, -2));
        LinearLayout mediaControls = new LinearLayout(this);
        speedControl = ratioButton("Kecepatan", false);
        speedControl.setOnClickListener(v -> {
            if (player == null) return;
            final float[] speeds = {0.5f, 0.75f, 1f, 1.25f, 1.5f, 2f};
            new android.app.AlertDialog.Builder(this).setTitle("Kecepatan pemutaran")
                    .setItems(new String[]{"0,5×", "0,75×", "Normal", "1,25×", "1,5×", "2×"},
                            (dialog, which) -> {
                                if (player != null) player.setPlaybackSpeed(speeds[which]);
                                speedControl.setText(speeds[which] + "×");
                            }).show();
        });
        mediaControls.addView(speedControl, new LinearLayout.LayoutParams(0, dp(40), 1));
        qualityControl = ratioButton("Kualitas · Auto", false);
        qualityControl.setOnClickListener(v -> showVideoQuality(qualityControl));
        LinearLayout.LayoutParams qualityLp = new LinearLayout.LayoutParams(0, dp(40), 1);
        qualityLp.leftMargin = dp(8);
        mediaControls.addView(qualityControl, qualityLp);
        details.addView(mediaControls, new LinearLayout.LayoutParams(-1, -2));
        subtitleControl = ratioButton("Subtitle", false);
        subtitleControl.setOnClickListener(v -> showSubtitles(subtitleControl));
        details.addView(subtitleControl, new LinearLayout.LayoutParams(-1, dp(40)));

        status = label("Menyiapkan video…", 12, MUTED, false);
        status.setPadding(0, dp(9), 0, dp(12));
        details.addView(status, new LinearLayout.LayoutParams(-1, -2));

        details.setVisibility(View.GONE);
        root.addView(details, new LinearLayout.LayoutParams(-1, 0));
    }

    private void hideOptionalControllerButtons() {
        if (playerView == null) return;
        // Keep only the play/pause control and seek timeline. Source branding,
        // provider watermarks and the actual media pixels are never altered.
        String[] hiddenControls = {
                "exo_settings", "exo_subtitle", "exo_prev", "exo_next",
                "exo_rew", "exo_ffwd", "exo_repeat_toggle", "exo_shuffle",
                "exo_vr", "exo_fullscreen"
        };
        for (String name : hiddenControls) {
            int id = getResources().getIdentifier(name, "id", getPackageName());
            if (id == 0) continue;
            View control = playerView.findViewById(id);
            if (control != null) control.setVisibility(View.GONE);
        }
    }

    private void showVideoQuality(TextView button) {
        if (player == null) return;
        java.util.ArrayList<String> labels = new java.util.ArrayList<>();
        java.util.ArrayList<TrackSelectionOverride> choices = new java.util.ArrayList<>();
        labels.add("Auto"); choices.add(null);
        java.util.TreeMap<Integer,TrackSelectionOverride> tracks = new java.util.TreeMap<>();
        for (Tracks.Group group : player.getCurrentTracks().getGroups()) {
            if (group.getType() != C.TRACK_TYPE_VIDEO) continue;
            for (int i = 0; i < group.length; i++) {
                int height = group.getTrackFormat(i).height;
                if (height > 0 && group.isTrackSupported(i))
                    tracks.putIfAbsent(height, new TrackSelectionOverride(group.getMediaTrackGroup(), i));
            }
        }
        for (java.util.Map.Entry<Integer,TrackSelectionOverride> entry : tracks.entrySet()) {
            labels.add(entry.getKey() + "p"); choices.add(entry.getValue());
        }
        if (choices.size() == 1) {
            Toast.makeText(this, "Kualitas sumber belum terdeteksi.", Toast.LENGTH_SHORT).show(); return;
        }
        new android.app.AlertDialog.Builder(this).setTitle("Kualitas tersedia")
            .setItems(labels.toArray(new String[0]), (dialog, which) -> {
                if (player == null) return;
                androidx.media3.common.TrackSelectionParameters.Builder builder = player.getTrackSelectionParameters().buildUpon()
                    .clearOverridesOfType(C.TRACK_TYPE_VIDEO);
                if (choices.get(which) != null) builder.setOverrideForType(choices.get(which));
                player.setTrackSelectionParameters(builder.build());
                button.setText(labels.get(which));
            }).show();
    }

    private void showSubtitles(TextView button) {
        if (player == null) return;
        java.util.ArrayList<String> labels = new java.util.ArrayList<>();
        java.util.ArrayList<TrackSelectionOverride> choices = new java.util.ArrayList<>();
        labels.add("Nonaktif"); choices.add(null);
        for (Tracks.Group group : player.getCurrentTracks().getGroups()) {
            if (group.getType() != C.TRACK_TYPE_TEXT) continue;
            for (int i = 0; i < group.length; i++) {
                if (!group.isTrackSupported(i)) continue;
                androidx.media3.common.Format format = group.getTrackFormat(i);
                String lang = format.language == null ? "Subtitle " + (choices.size()) : new java.util.Locale(format.language).getDisplayLanguage();
                labels.add(format.label == null ? lang : format.label);
                choices.add(new TrackSelectionOverride(group.getMediaTrackGroup(), i));
            }
        }
        if (choices.size() == 1) {
            Toast.makeText(this, "Sumber tidak menyediakan subtitle yang dapat dipilih.", Toast.LENGTH_SHORT).show(); return;
        }
        new android.app.AlertDialog.Builder(this).setTitle("Subtitle tersedia")
            .setItems(labels.toArray(new String[0]), (dialog, which) -> {
                if (player == null) return;
                androidx.media3.common.TrackSelectionParameters.Builder builder = player.getTrackSelectionParameters().buildUpon()
                    .clearOverridesOfType(C.TRACK_TYPE_TEXT).setTrackTypeDisabled(C.TRACK_TYPE_TEXT, which == 0);
                if (choices.get(which) != null) builder.setOverrideForType(choices.get(which));
                player.setTrackSelectionParameters(builder.build());
                button.setText("Subtitle · " + labels.get(which));
            }).show();
    }

    private void savePosition() {
        if (player == null || resumeKey.isEmpty() || player.getDuration() <= 0 || !player.isCurrentMediaItemSeekable()) return;
        long position = player.getCurrentPosition();
        if (player.getPlaybackState() == Player.STATE_ENDED || player.getDuration() - position < 10000) position = 0;
        if (position > 0 && position < 1000) return;
        getSharedPreferences("aryanzz_tube_preferences", MODE_PRIVATE).edit().putLong(resumeKey, position).apply();
    }

    private void initializePlayer() {
        try {
            Map<String, String> requestHeaders = new HashMap<>();
            requestHeaders.put("Accept", "video/mp4,video/webm,application/vnd.apple.mpegurl,application/dash+xml,*/*;q=0.8");
            String safeReferer = validatedReferer();
            if (!safeReferer.isEmpty()) {
                requestHeaders.put("Referer", safeReferer);
                Uri page = Uri.parse(safeReferer);
                requestHeaders.put("Origin", page.getScheme() + "://" + page.getAuthority());
            }
            DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory()
                    .setUserAgent("Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")
                    .setDefaultRequestProperties(requestHeaders)
                    .setConnectTimeoutMs(20000)
                    .setReadTimeoutMs(45000)
                    .setAllowCrossProtocolRedirects(false);

            DefaultMediaSourceFactory mediaSources = new DefaultMediaSourceFactory(http);
            player = new ExoPlayer.Builder(this)
                    .setMediaSourceFactory(mediaSources)
                    .build();
            playerView.setPlayer(player);
            playerView.hideController();
            hideOptionalControllerButtons();

            player.addListener(new Player.Listener() {
                @Override
                public void onPlaybackStateChanged(int playbackState) {
                    if (status == null) return;
                    if (playbackState == Player.STATE_BUFFERING) status.setText("Memuat video…");
                    else if (playbackState == Player.STATE_READY) {
                        status.setText("Siap diputar");
                        if (retryOverlay != null) retryOverlay.setVisibility(View.GONE);
                        if (playerView != null && player != null && player.isPlaying()) playerView.hideController();
                    } else if (playbackState == Player.STATE_ENDED) status.setText("Episode selesai");
                }

                @Override
                public void onIsPlayingChanged(boolean isPlaying) {
                    if (isPlaying) {
                        status.setText("Sedang diputar");
                        if (playerView != null) playerView.hideController();
                    }
                    getWindow().getDecorView().setKeepScreenOn(isPlaying);
                }

                @Override
                public void onVideoSizeChanged(VideoSize videoSize) {
                    if (videoSize.width > 0 && videoSize.height > 0) {
                        float aspect = (videoSize.width * videoSize.pixelWidthHeightRatio) / videoSize.height;
                        updatePlayerAspectRatio(aspect);
                    }
                }

                @Override
                public void onPlayerError(PlaybackException error) {
                    String detail = safeMessage(error);
                    Throwable cause = error.getCause();
                    while (cause != null && !(cause instanceof androidx.media3.datasource.HttpDataSource.InvalidResponseCodeException)) cause = cause.getCause();
                    if (cause instanceof androidx.media3.datasource.HttpDataSource.InvalidResponseCodeException) {
                        int code = ((androidx.media3.datasource.HttpDataSource.InvalidResponseCodeException) cause).responseCode;
                        if (code == 401 || code == 403) detail = "Akses ditolak oleh sumber (HTTP " + code + "). Gunakan sumber resmi yang mengizinkan pemutaran.";
                        else if (code == 404 || code == 410) detail = "Video tidak tersedia pada sumber (HTTP " + code + ").";
                        else if (code == 429) detail = "Sumber membatasi permintaan. Coba lagi nanti.";
                    }
                    status.setText("Gagal memutar: " + detail);
                    if (retryOverlay != null) retryOverlay.setVisibility(View.VISIBLE);
                    Toast.makeText(AnimePlayerActivity.this,
                            "Sumber video tidak dapat diputar. Coba sumber resmi lain.",
                            Toast.LENGTH_LONG).show();
                }
            });

            MediaItem.Builder item = new MediaItem.Builder().setUri(Uri.parse(streamUrl));
            String path = Uri.parse(streamUrl).getPath();
            String lowerPath = path == null ? "" : path.toLowerCase(java.util.Locale.ROOT);
            String query = Uri.parse(streamUrl).getQuery();
            String lowerQuery = query == null ? "" : query.toLowerCase(java.util.Locale.ROOT);
            String declaredMime = mimeType == null ? "" : mimeType.toLowerCase(Locale.ROOT);
            if (declaredMime.contains("mpegurl") || lowerPath.endsWith(".m3u8") || lowerQuery.contains("format=m3u8")) {
                item.setMimeType(MimeTypes.APPLICATION_M3U8);
            } else if (declaredMime.contains("dash+xml") || lowerPath.endsWith(".mpd")) {
                item.setMimeType(MimeTypes.APPLICATION_MPD);
            } else if (declaredMime.startsWith("video/mp4") || lowerPath.endsWith(".mp4") || lowerPath.endsWith(".m4v")) {
                item.setMimeType(MimeTypes.VIDEO_MP4);
            } else if (declaredMime.startsWith("video/webm") || lowerPath.endsWith(".webm")) {
                item.setMimeType(MimeTypes.VIDEO_WEBM);
            }

            player.setMediaItem(item.build());
            long savedPosition = getSharedPreferences("aryanzz_tube_preferences", MODE_PRIVATE).getLong(resumeKey, 0);
            if (savedPosition > 0) player.seekTo(savedPosition);
            player.prepare();
            boolean batterySaver = getSharedPreferences("aryanzz_tube_preferences", MODE_PRIVATE)
                    .getBoolean("tube_battery_saver", false);
            player.setPlayWhenReady(!batterySaver);
            if (batterySaver && status != null) status.setText("Hemat baterai aktif · tekan Play untuk memulai.");
        } catch (Exception error) {
            status.setText("Pemutar gagal disiapkan: " + safeMessage(error));
            if (retryOverlay != null) retryOverlay.setVisibility(View.VISIBLE);
        }
    }

    private String validatedReferer() {
        try {
            Uri uri = Uri.parse(refererUrl);
            if ("https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null
                    && !uri.getHost().isEmpty() && uri.getUserInfo() == null) {
                return uri.toString();
            }
        } catch (Exception ignored) {}
        return "";
    }

    private void updatePlayerAspectRatio(float aspectRatio) {
        if (playerFrame == null || !Float.isFinite(aspectRatio) || aspectRatio <= 0f) return;
        // Keep the video surface edge-to-edge. The source ratio is respected
        // by FIT inside the available screen; never shrink the full-screen
        // player container after metadata arrives.
        if (!fullscreen) {
            playerFrame.setLayoutParams(new LinearLayout.LayoutParams(-1, 0, 1));
        }
        playerView.setResizeMode(AspectRatioFrameLayout.RESIZE_MODE_FIT);
    }

    private void retryPlayback() {
        if (player == null) {
            initializePlayer();
            return;
        }
        player.prepare();
        boolean batterySaver = getSharedPreferences("aryanzz_tube_preferences", MODE_PRIVATE)
                .getBoolean("tube_battery_saver", false);
        player.setPlayWhenReady(!batterySaver);
        if (retryOverlay != null) retryOverlay.setVisibility(View.GONE);
        status.setText(batterySaver ? "Hemat baterai aktif · tekan Play untuk memulai." : "Mencoba memuat video kembali…");
    }

    private boolean isValidMediaUrl(String raw) {
        if (raw == null || raw.trim().isEmpty()) return false;
        try {
            Uri uri = Uri.parse(raw.trim());
            String host = uri.getHost();
            String path = uri.getPath();
            if (!"https".equalsIgnoreCase(uri.getScheme()) || host == null || host.isEmpty()
                    || uri.getUserInfo() != null || path == null) return false;
            String p = path.toLowerCase(java.util.Locale.ROOT);
            return p.endsWith(".m3u8") || p.endsWith(".mp4") || p.endsWith(".m4v")
                    || p.endsWith(".mpd") || p.endsWith(".webm");
        } catch (Exception ignored) {
            return false;
        }
    }

    private void showInvalidSource() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setGravity(Gravity.CENTER);
        page.setPadding(dp(24), dp(24), dp(24), dp(24));
        page.setBackgroundColor(BG);
        TextView title = label("Sumber video belum tersedia", 19, TEXT, true);
        title.setGravity(Gravity.CENTER);
        page.addView(title);
        TextView message = label("Pemutar native memerlukan alamat stream HTTPS MP4, HLS (.m3u8), atau DASH (.mpd) yang memang disediakan untuk pemutaran.", 13, MUTED, false);
        message.setGravity(Gravity.CENTER);
        message.setPadding(0, dp(12), 0, dp(18));
        page.addView(message);
        TextView back = label("Kembali", 13, Color.WHITE, true);
        back.setGravity(Gravity.CENTER);
        back.setPadding(dp(20), dp(12), dp(20), dp(12));
        back.setBackgroundColor(ACCENT);
        back.setOnClickListener(v -> finish());
        page.addView(back);
        setContentView(page);
    }

    private GradientDrawable ratioBackground(int color) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(color);
        drawable.setCornerRadius(dp(18));
        return drawable;
    }

    private TextView ratioButton(String title, boolean selected) {
        TextView button = label(title, 12, selected ? Color.WHITE : MUTED, true);
        button.setGravity(Gravity.CENTER);
        button.setPadding(dp(14), 0, dp(14), 0);
        button.setBackground(ratioBackground(selected ? ACCENT : PANEL));
        button.setClickable(true);
        button.setFocusable(true);
        return button;
    }

    private void toggleFullscreen() {
        if (fullscreen) exitFullscreen();
        else enterRatioFullscreen(true);
    }

    private void enterRatioFullscreen(boolean landscape) {
        if (playerFrame == null || fullscreen) return;
        previousSystemUi = getWindow().getDecorView().getSystemUiVisibility();
        previousRequestedOrientation = getRequestedOrientation();
        fullscreen = true;
        setRequestedOrientation(landscape
                ? ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
                : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        toolbar.setVisibility(View.GONE);
        details.setVisibility(View.GONE);
        playerFrame.setLayoutParams(new LinearLayout.LayoutParams(-1, 0, 1));
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    private void exitFullscreen() {
        if (!fullscreen) return;
        fullscreen = false;
        getWindow().getDecorView().setSystemUiVisibility(previousSystemUi);
        toolbar.setVisibility(View.VISIBLE);
        details.setVisibility(View.VISIBLE);
        updatePlayerHeightForCurrentOrientation();
        playerFrame.setLayoutParams(new LinearLayout.LayoutParams(-1, playerHeight));
        setRequestedOrientation(previousRequestedOrientation);
    }

    private void updatePlayerHeightForCurrentOrientation() {
        int width = getResources().getDisplayMetrics().widthPixels;
        playerHeight = Math.min(dp(300), Math.round(width * 9f / 16f));
        if (playerHeight < dp(120)) playerHeight = dp(120);
    }

    private void applyImmersiveMode() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyImmersiveMode();
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        if (!fullscreen && playerFrame != null) {
            playerFrame.setLayoutParams(new LinearLayout.LayoutParams(-1, 0, 1));
        }
        applyImmersiveMode();
    }

    @Override
    public void onBackPressed() {
        if (fullscreen) {
            exitFullscreen();
            return;
        }
        super.onBackPressed();
    }

    private boolean resumePlaybackOnStart;

    @Override protected void onStart() {
        super.onStart();
        if (resumePlaybackOnStart && player != null) {
            resumePlaybackOnStart = false;
            player.play();
        }
        progressHandler.removeCallbacks(progressTask);
        progressHandler.postDelayed(progressTask, 5000);
    }

    @Override
    protected void onStop() {
        progressHandler.removeCallbacks(progressTask);
        savePosition();
        if (player != null) {
            resumePlaybackOnStart = player.getPlayWhenReady();
            player.pause();
        }
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        progressHandler.removeCallbacks(progressTask);
        if (playerView != null) playerView.setPlayer(null);
        if (player != null) {
            player.release();
            player = null;
        }
        super.onDestroy();
    }

    private String safeMessage(Exception error) {
        String message = error == null ? "" : error.getMessage();
        return message == null || message.trim().isEmpty() ? "kesalahan tidak diketahui" : message;
    }
}
