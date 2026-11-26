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

@UnstableApi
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
    private TextView fullscreenButton;
    private LinearLayout ratioRow;
    private int previousRequestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
    private String streamUrl = "";
    private String videoTitle = "Anime & Donghua";
    private boolean fullscreen = false;
    private int previousSystemUi;
    private int playerHeight;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(Color.BLACK);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        streamUrl = getIntent().getStringExtra("stream_url");
        String suppliedTitle = getIntent().getStringExtra("video_title");
        if (suppliedTitle != null && !suppliedTitle.trim().isEmpty()) videoTitle = suppliedTitle.trim();

        if (!isValidMediaUrl(streamUrl)) {
            showInvalidSource();
            return;
        }
        buildPlayerUi();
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

        TextView heading = label("ARYANZZ  /  NOW PLAYING", 12, TEXT, true);
        heading.setPadding(dp(10), 0, 0, 0);
        toolbar.addView(heading, new LinearLayout.LayoutParams(0, dp(46), 1));

        TextView fullscreen = toolbarButton("⛶", this::toggleFullscreen);
        toolbar.addView(fullscreen, new LinearLayout.LayoutParams(dp(44), dp(46)));
        root.addView(toolbar, new LinearLayout.LayoutParams(-1, dp(56)));

        playerFrame = new FrameLayout(this);
        playerFrame.setBackgroundColor(Color.BLACK);
        playerView = new PlayerView(this);
        playerView.setUseController(true);
        playerView.setControllerAutoShow(true);
        playerView.setControllerHideOnTouch(true);
        playerView.setControllerShowTimeoutMs(3500);
        playerView.setShowBuffering(PlayerView.SHOW_BUFFERING_ALWAYS);
        playerView.setResizeMode(AspectRatioFrameLayout.RESIZE_MODE_FIT);
        playerView.setKeepContentOnPlayerReset(true);
        playerView.setBackgroundColor(Color.BLACK);
        playerFrame.addView(playerView, new FrameLayout.LayoutParams(-1, -1));
        playerHeight = Math.min(dp(260), Math.round(getResources().getDisplayMetrics().widthPixels * 9f / 16f));
        root.addView(playerFrame, new LinearLayout.LayoutParams(-1, playerHeight));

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

        status = label("Menyiapkan video…", 12, MUTED, false);
        status.setPadding(0, dp(9), 0, dp(12));
        details.addView(status, new LinearLayout.LayoutParams(-1, -2));

        TextView retry = label("Coba putar ulang", 12, Color.WHITE, true);
        retry.setGravity(Gravity.CENTER);
        retry.setPadding(dp(14), dp(11), dp(14), dp(11));
        retry.setBackgroundColor(ACCENT);
        retry.setVisibility(View.GONE);
        retry.setOnClickListener(v -> retryPlayback());
        details.addView(retry, new LinearLayout.LayoutParams(-2, dp(42)));
        details.setTag(retry);
        root.addView(details, new LinearLayout.LayoutParams(-1, 0, 1));
    }

    private void initializePlayer() {
        try {
            DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory()
                    .setUserAgent("ARYANZZ Tube Android")
                    .setConnectTimeoutMs(15000)
                    .setReadTimeoutMs(30000)
                    .setAllowCrossProtocolRedirects(false);

            DefaultMediaSourceFactory mediaSources = new DefaultMediaSourceFactory(http);
            player = new ExoPlayer.Builder(this)
                    .setMediaSourceFactory(mediaSources)
                    .build();
            playerView.setPlayer(player);

            player.addListener(new Player.Listener() {
                @Override
                public void onPlaybackStateChanged(int playbackState) {
                    if (status == null) return;
                    if (playbackState == Player.STATE_BUFFERING) status.setText("Memuat video…");
                    else if (playbackState == Player.STATE_READY) status.setText("Siap diputar");
                    else if (playbackState == Player.STATE_ENDED) status.setText("Episode selesai");
                }

                @Override
                public void onIsPlayingChanged(boolean isPlaying) {
                    if (isPlaying) status.setText("Sedang diputar");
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
                    status.setText("Video tidak dapat diputar (" + error.getErrorCodeName() + "). Coba ulang atau kembali untuk memilih server lain.");
                    View retry = (View) details.getTag();
                    if (retry != null) retry.setVisibility(View.VISIBLE);
                }
            });

            MediaItem.Builder item = new MediaItem.Builder().setUri(Uri.parse(streamUrl));
            String path = Uri.parse(streamUrl).getPath();
            String lowerPath = path == null ? "" : path.toLowerCase(java.util.Locale.ROOT);
            String query = Uri.parse(streamUrl).getQuery();
            String lowerQuery = query == null ? "" : query.toLowerCase(java.util.Locale.ROOT);
            if (lowerPath.endsWith(".m3u8") || lowerQuery.contains("format=m3u8")) {
                item.setMimeType(MimeTypes.APPLICATION_M3U8);
            } else if (lowerPath.endsWith(".mpd")) {
                item.setMimeType(MimeTypes.APPLICATION_MPD);
            } else if (lowerPath.endsWith(".mp4") || lowerPath.endsWith(".m4v") || lowerQuery.contains("format=mp4") || lowerQuery.contains("mime=video/mp4") || lowerQuery.contains("mime=video%2fmp4")) {
                item.setMimeType(MimeTypes.VIDEO_MP4);
            }

            player.setMediaItem(item.build());
            player.prepare();
            player.setPlayWhenReady(true);
        } catch (Exception error) {
            status.setText("Pemutar gagal disiapkan: " + safeMessage(error));
            View retry = (View) details.getTag();
            if (retry != null) retry.setVisibility(View.VISIBLE);
        }
    }

    private void updatePlayerAspectRatio(float aspectRatio) {
        if (playerFrame == null || !Float.isFinite(aspectRatio) || aspectRatio <= 0f) return;
        int width = getResources().getDisplayMetrics().widthPixels;
        int availableHeight = Math.max(dp(180), getResources().getDisplayMetrics().heightPixels - dp(150));
        int height = Math.max(dp(120), Math.round(width / aspectRatio));
        playerHeight = Math.min(height, availableHeight);
        if (!fullscreen) {
            playerFrame.setLayoutParams(new LinearLayout.LayoutParams(-1, playerHeight));
        }
        playerView.setResizeMode(AspectRatioFrameLayout.RESIZE_MODE_FIT);
    }

    private void retryPlayback() {
        if (player == null) {
            initializePlayer();
            return;
        }
        player.seekTo(0);
        player.prepare();
        player.setPlayWhenReady(true);
        View retry = (View) details.getTag();
        if (retry != null) retry.setVisibility(View.GONE);
        status.setText("Mencoba memuat video kembali…");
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

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        if (!fullscreen && playerFrame != null) {
            updatePlayerHeightForCurrentOrientation();
            playerFrame.setLayoutParams(new LinearLayout.LayoutParams(-1, playerHeight));
        }
    }

    @Override
    public void onBackPressed() {
        if (fullscreen) {
            exitFullscreen();
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (player != null) player.pause();
    }

    @Override
    protected void onDestroy() {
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
