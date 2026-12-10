package app.aryanzz.music;

import java.net.URI;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Parses a bounded set of service identities; never opens, redirects, or fetches user input. */
final class VeloraServiceLink {
    enum Provider {
        COMMONS("Wikimedia Commons"), JAMENDO("Jamendo"), OPENVERSE("Openverse"),
        APPLE("Apple Music"), YOUTUBE("YouTube");
        final String displayName;
        Provider(String displayName) { this.displayName = displayName; }
    }

    final Provider provider;
    final String id;

    private VeloraServiceLink(Provider provider, String id) {
        this.provider = provider;
        this.id = id;
    }

    boolean referenceOnly() {
        return provider == Provider.APPLE || provider == Provider.YOUTUBE;
    }

    static boolean looksLikeLink(String text) {
        if (text == null) return false;
        String s = text.trim();
        return s.matches("(?is)^(?:(?:https?|ftp|mailto|intent|javascript|data|file|content|android-app):\\S.*"
                + "|//\\S.*|www\\..*|(?:[a-z0-9-]+\\.)+[a-z]{2,}[/?:#].*)$");
    }

    static VeloraServiceLink parse(String text) {
        if (text == null) return null;
        String input = text.trim();
        if (input.length() > 600 || input.indexOf('\\') >= 0) return null;
        URI uri;
        try { uri = URI.create(input); }
        catch (IllegalArgumentException invalid) { return null; }
        if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null
                || uri.getUserInfo() != null || uri.getPort() != -1 || uri.getRawFragment() != null) return null;

        String host = uri.getHost().toLowerCase(Locale.ROOT);
        String path = uri.getRawPath();
        if (path == null || path.contains("//")) return null;
        Map<String, String> args = parseQuery(uri.getRawQuery());
        if (args == null) return null;

        switch (host) {
            case "commons.wikimedia.org":
                if ("/".equals(path) && permitted(args, "curid") && numeric(args.get("curid"))) {
                    return new VeloraServiceLink(Provider.COMMONS, args.get("curid"));
                }
                if (!args.isEmpty()) return null;
                switch (path) {
                    case "/wiki/File:Musik_Pengiring_Tari_Baksa_Kembang.ogg":
                        return new VeloraServiceLink(Provider.COMMONS, "132304866");
                    case "/wiki/File:Gending_Lir-Ilir.ogg":
                        return new VeloraServiceLink(Provider.COMMONS, "133449243");
                    case "/wiki/File:AcousticShuffle.ogg":
                        return new VeloraServiceLink(Provider.COMMONS, "7733334");
                    default: return null;
                }
            case "www.jamendo.com":
            case "jamendo.com":
                if (permitted(args, "utm_source", "utm_medium", "utm_campaign")
                        && path.matches("/track/[1-9][0-9]{0,17}(?:/[A-Za-z0-9_-]{1,120})?/?")) {
                    return new VeloraServiceLink(Provider.JAMENDO, path.split("/")[2]);
                }
                return null;
            case "openverse.org":
            case "www.openverse.org":
                if (args.isEmpty() && path.matches("/audio/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/?")) {
                    return new VeloraServiceLink(Provider.OPENVERSE, path.split("/")[2]);
                }
                return null;
            case "music.apple.com":
            case "itunes.apple.com":
                if (!permitted(args, "i", "l", "at", "itsct", "itscg", "uo", "app")) return null;
                if (!path.matches("/[A-Za-z]{2}/(?:song|album)/(?:[A-Za-z0-9._%~-]{1,120}/)?[1-9][0-9]{0,17}"))
                    return null;
                String lowered = path.toLowerCase(Locale.ROOT);
                if (lowered.contains("%2f") || lowered.contains("%5c") || lowered.contains("%2e")
                        || path.contains("/../") || path.contains("/./")) return null;
                String track = path.contains("/song/") && !args.containsKey("i")
                        ? path.substring(path.lastIndexOf('/') + 1)
                        : path.contains("/album/") ? args.get("i") : null;
                return numeric(track) ? new VeloraServiceLink(Provider.APPLE, track) : null;
            case "youtube.com":
            case "www.youtube.com":
            case "music.youtube.com":
            case "m.youtube.com":
                String video = "/watch".equals(path) && permitted(args, "v", "si", "t")
                        ? args.get("v") : null;
                return videoId(video) ? new VeloraServiceLink(Provider.YOUTUBE, video) : null;
            case "youtu.be":
                if (path.matches("/[A-Za-z0-9_-]{11}") && permitted(args, "si", "t")) {
                    // The supplied short URL is never requested. Only the literal ID is read.
                    return new VeloraServiceLink(Provider.YOUTUBE, path.substring(1));
                }
                return null;
            default: return null;
        }
    }

    private static boolean numeric(String value) {
        return value != null && value.matches("[1-9][0-9]{0,17}");
    }

    private static boolean videoId(String value) {
        return value != null && value.matches("[A-Za-z0-9_-]{11}");
    }

    private static Map<String, String> parseQuery(String query) {
        Map<String, String> result = new HashMap<>();
        if (query == null) return result;
        for (String part : query.split("&", -1)) {
            String[] pair = part.split("=", -1);
            if (pair.length != 2 || !pair[0].matches("[a-z_]{1,18}")
                    || !pair[1].matches("[A-Za-z0-9._~-]{1,120}")
                    || result.put(pair[0], pair[1]) != null) return null;
        }
        return result;
    }

    private static boolean permitted(Map<String, String> args, String... allowed) {
        for (String name : args.keySet()) {
            boolean recognized = false;
            for (String accepted : allowed) if (accepted.equals(name)) { recognized = true; break; }
            if (!recognized) return false;
        }
        return true;
    }
}
