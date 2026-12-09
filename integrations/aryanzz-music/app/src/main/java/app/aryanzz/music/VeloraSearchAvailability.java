package app.aryanzz.music;

import java.net.URI;
import java.util.Locale;

/** Rules for reporting discovery without granting in-app playback. */
final class VeloraSearchAvailability {
    private VeloraSearchAvailability() {}

    static String noAudio(boolean local, boolean loading, boolean open, boolean anyProviderFailed) {
        if (local) return "Tidak ada lagu tersimpan yang cocok.";
        if (loading) return "Memeriksa sumber audio yang bisa diputar…";
        if (anyProviderFailed) return "Sebagian sumber audio tidak merespons atau tidak tersedia. Belum ada hasil yang bisa diputar.";
        return open ? "Tidak ada audio berlisensi terbuka yang cocok di sumber yang diperiksa."
                : "Tidak ada rekaman yang cocok dan bisa diputar dari sumber Velora saat ini.";
    }

    static boolean matchesCatalogTitle(String query, String title) {
        String target = MusicSearchRelevance.remixCore(query);
        String normalized = MusicSearchRelevance.normalize(title);
        if (target.isEmpty() || normalized.isEmpty()) return false;
        if (normalized.equals(target) || normalized.equals("dj " + target)) return true;
        // A featured credit or bracketed edition may share the core title, but
        // remains metadata for that exact listed edition; do not select it.
        int delimiter = title.indexOf('(');
        int bracket = title.indexOf('[');
        if (delimiter < 0 || (bracket >= 0 && bracket < delimiter)) delimiter = bracket;
        if (delimiter > 0 && target.equals(MusicSearchRelevance.normalize(title.substring(0, delimiter))))
            return true;
        // e.g. Tabola Bale Remix is a distinct, explicitly named catalog version.
        return target.equals(MusicSearchRelevance.remixCore(normalized))
                && MusicSearchRelevance.requestsRemix(normalized);
    }

    static String appleStoreUrl(String candidate, String trackId) {
        if (candidate == null || trackId == null || !trackId.matches("[0-9]{1,18}")) return "";
        try {
            URI uri = URI.create(candidate);
            String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getUserInfo() != null
                    || uri.getPort() != -1 || !(host.equals("music.apple.com") || host.equals("itunes.apple.com"))) return "";
            String path = uri.getRawPath();
            if (path == null || !path.matches("/[A-Za-z]{2}/(?:song|album)/(?:[^/?#]+/)?[0-9]+")) return "";
            boolean song = path.contains("/song/") && path.endsWith("/" + trackId);
            String query = uri.getRawQuery();
            boolean albumWithSong = path.contains("/album/") && query != null
                    && ("&" + query + "&").contains("&i=" + trackId + "&");
            if (!song && !albumWithSong) return "";
            return "https://" + host + path + (albumWithSong ? "?i=" + trackId : "");
        } catch (IllegalArgumentException invalid) {
            return "";
        }
    }
}
