package app.aryanzz.music;

/** Wire contract of the public Openverse audio search endpoint. */
final class OpenverseMusicContract {
    // Request the same conservative set accepted by the client-side code/URL
    // gate. Otherwise the first page can be crowded out by NC/ND recordings.
    static final String LICENSE_FILTER = "by,by-sa,cc0,pdm";

    private OpenverseMusicContract() {}

    /** These adapters already require an explicit reusable/open license. */
    static boolean isOpenCatalogSource(String source) {
        return "openverse".equals(source) || "wikimedia_commons".equals(source)
                || "internet_archive".equals(source) || "ccmixter".equals(source)
                || "funkwhale".equals(source) || "jamendo".equals(source) || "audius".equals(source) || "dogmazic".equals(source);
    }

    /** Only an explicit canonical per-recording license can qualify an online result. */
    static String reusableLicenseUrl(String raw) {
        if (raw == null) return "";
        String url = raw.trim().toLowerCase(java.util.Locale.ROOT)
                .replaceFirst("^http://", "https://").replaceFirst("^https://www[.]", "https://");
        return url.matches("https://creativecommons[.]org/(?:licenses/(?:by|by-sa)/(?:[1-4][.]0|2[.]5)"
                + "|publicdomain/(?:zero|mark)/1[.]0)(?:/.*)?") ? url : "";
    }

    /** Funkwhale API v2 returns license identifiers, not necessarily full URLs. */
    static String funkwhaleTrackLicenseUrl(String raw) {
        String url = reusableLicenseUrl(raw);
        if (!url.isEmpty() || raw == null) return url;
        String id = raw.trim().toLowerCase(java.util.Locale.ROOT);
        if ("cc0-1.0".equals(id)) return "https://creativecommons.org/publicdomain/zero/1.0/";
        java.util.regex.Matcher grant = java.util.regex.Pattern
                .compile("cc-(by|by-sa)-([1-4][.]0|2[.]5)").matcher(id);
        return grant.matches() ? "https://creativecommons.org/licenses/" + grant.group(1)
                + "/" + grant.group(2) + "/" : "";
    }

    /** Openverse audio duration is already milliseconds, unlike Audius. */
    static long durationMs(double providerDuration) {
        if (!Double.isFinite(providerDuration) || providerDuration < 0 || providerDuration >= Long.MAX_VALUE) return 0L;
        return (long) providerDuration;
    }
}
