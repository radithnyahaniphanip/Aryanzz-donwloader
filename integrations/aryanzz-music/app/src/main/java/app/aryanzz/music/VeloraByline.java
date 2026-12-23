package app.aryanzz.music;

/** Display policy for Search and the mini-player; source and license credits are separate. */
final class VeloraByline {
    private VeloraByline() {}

    static String trustedArtist(String value, String source, String provider, String title, String license) {
        String artist = value == null ? "" : value.trim();
        if (EleMusicSource.SOURCE.equals(source) && EleMusicSource.LICENSE.equals(license)) {
            return artist.isEmpty() || artist.contains("@") || artist.contains("://") ? "" : artist+" · AI original";
        }
        boolean licensedOpen = ("openverse".equals(source) || "wikimedia_commons".equals(source)
                || "internet_archive".equals(source) || "dogmazic".equals(source) || VeloraIncompetech.SOURCE.equals(source))
                && license != null && !license.isEmpty();
        boolean credited = "local".equals(source) || "offline".equals(source)
                || "apple_catalog".equals(source) || "shazam_chart".equals(source) || licensedOpen;
        if (!credited || artist.isEmpty() || artist.contains("@") || artist.contains("://")
                || artist.equalsIgnoreCase(provider) || artist.equalsIgnoreCase(source)
                || artist.equalsIgnoreCase(title) || artist.equalsIgnoreCase("Unknown Artist")
                || artist.equalsIgnoreCase("Unknown") || artist.equalsIgnoreCase("Artis tidak diketahui")
                || artist.equals("—")) return "";
        return artist;
    }
}
