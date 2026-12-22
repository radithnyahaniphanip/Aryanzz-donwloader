package app.aryanzz.music;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.SystemClock;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;
import java.util.function.IntConsumer;

final class VeloraNetworkTest {
    private static final String HOST = "https://speed.cloudflare.com";
    private static final int DOWNLOAD = 2 * 1024 * 1024, UPLOAD = 512 * 1024;
    private static NetworkCapabilities capabilities(Context context) {
        ConnectivityManager manager = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
        Network network = manager == null ? null : manager.getActiveNetwork();
        return network == null ? null : manager.getNetworkCapabilities(network);
    }
    static boolean hasConnection(Context context) {
        NetworkCapabilities c = capabilities(context);
        return c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
    }
    static String connectionLabel(Context context) {
        NetworkCapabilities c = capabilities(context);
        if (c == null) return "Offline";
        if (c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) return "Wi-Fi";
        if (c.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) return "Data seluler";
        return "Jaringan aktif";
    }
    static final class Result {
        final double latency, download, upload;
        Result(double latency, double download, double upload) {
            this.latency = latency; this.download = download; this.upload = upload;
        }
        String summary() {
            String quality = download >= 5 ? "Sangat baik · perkiraan mendukung audio lossless."
                    : download >= 1.5 ? "Baik · perkiraan mendukung MP3 bitrate tinggi."
                    : download >= .4 ? "Cukup · perkiraan mendukung audio standar."
                    : "Rendah · buffering mungkin terjadi.";
            return String.format(Locale.ROOT, "%.0f ms  ·  Latensi HTTPS\n%.2f Mbps  ·  Unduh\n%.2f Mbps  ·  Unggah\n\n%s\n\nHasil satu pengukuran; kualitas dapat berubah.", latency, download, upload, quality);
        }
    }
    private static HttpURLConnection connect(String route) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(HOST + route).openConnection();
        c.setConnectTimeout(10000); c.setReadTimeout(15000);
        c.setInstanceFollowRedirects(false); c.setUseCaches(false);
        return c;
    }
    private static long download(int bytes) throws Exception {
        HttpURLConnection c = connect("/__down?bytes=" + bytes);
        long started = SystemClock.elapsedRealtime();
        try {
            if (c.getResponseCode() != 200) throw new java.io.IOException("HTTP");
            try (InputStream in = c.getInputStream()) {
                byte[] buffer = new byte[8192]; int n, total = 0;
                while ((n = in.read(buffer)) != -1) {
                    total += n;
                    if (total > bytes) throw new java.io.IOException("Size");
                }
                if (total != bytes) throw new java.io.IOException("Incomplete");
            }
            return Math.max(1, SystemClock.elapsedRealtime() - started);
        } finally { c.disconnect(); }
    }
    static Result measure(IntConsumer step) throws Exception {
        long latency = download(0); step.accept(1);
        long down = download(DOWNLOAD); step.accept(2);
        HttpURLConnection c = connect("/__up");
        long started = SystemClock.elapsedRealtime();
        try {
            c.setRequestMethod("POST"); c.setDoOutput(true); c.setFixedLengthStreamingMode(UPLOAD);
            try (OutputStream out = c.getOutputStream()) {
                byte[] buffer = new byte[8192];
                for (int i = 0; i < UPLOAD; i += buffer.length) out.write(buffer);
            }
            if (c.getResponseCode() / 100 != 2) throw new java.io.IOException("HTTP");
            long up = Math.max(1, SystemClock.elapsedRealtime() - started);
            step.accept(3);
            return new Result(latency, DOWNLOAD * 8d / down / 1000d, UPLOAD * 8d / up / 1000d);
        } finally { c.disconnect(); }
    }
}
