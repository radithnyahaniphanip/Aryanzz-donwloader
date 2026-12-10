package app.aryanzz.music;

/** Exact, credited TimedText for the 1910 Frank C. Stanley recording. */
final class VeloraLicensedLyrics {
    static final long PAGE_ID = 5109838L;
    static final long DURATION_MS = 141546L;
    static final String TITLE = "Auld Lang Syne";
    static final String ARTIST = "Frank C. Stanley";
    static final String ID = "commons-5109838";
    static final String SHA1 = "73829e0e2d0037c74309063739c51e3170740e50";
    static final String AUDIO = "https://upload.wikimedia.org/wikipedia/commons/e/e3/Auld_Lang_Syne.ogg";
    static final String SOURCE = "https://commons.wikimedia.org/?curid=5109838";
    static final String LICENSE = "https://creativecommons.org/publicdomain/mark/1.0";
    static final String CREDIT = "Kata: Robert Burns (domain publik). Rekaman 1910: Frank C. Stanley (domain publik). "
            + "Waktu baris: kontributor Wikimedia Commons, CC BY-SA 4.0; diadaptasi dari "
            + "https://commons.wikimedia.org/w/index.php?oldid=1217335773";
    private static final String LRC =
            "[00:13.000]Should old acquaintance be forgot,\n"
            +             "[00:20.100]and never brought to mind?\n"
            +             "[00:24.600]Should old acquaintance be forgot,\n"
            +             "[00:32.100]and days of auld lang syne?\n"
            +             "[00:38.100]For auld lang syne, my dear,\n"
            +             "[00:45.100]for auld lang syne,\n"
            +             "[00:51.100]we'll take a cup of kindness yet,\n"
            +             "[00:57.100]for auld lang syne.\n"
            +             "[01:16.100]And there’s a hand, my trusty friend!\n"
            +             "[01:23.100]and give me a hand o’ thine!\n"
            +             "[01:29.100]We’ll take a right good-will draught,\n"
            +             "[01:35.100]for auld lang syne.\n"
            +             "[01:41.100]For auld lang syne, my dear,\n"
            +             "[01:48.100]for auld lang syne,\n"
            +             "[01:55.100]We’ll take a right good-will draught,\n"
            +             "[02:01.100]for auld lang syne.\n";
    private static final long[] END_CUES = {20000L, 24400L, 32000L, 38000L, 45000L, 51000L, 57000L, 64000L, 83000L, 89000L, 95000L, 101000L, 108000L, 115000L, 121000L, 128000L};

    private VeloraLicensedLyrics() {}

    static VeloraLyricTimeline forTrack(MusicTrack track) {
        if (track == null || !ID.equals(track.id) || !"wikimedia_commons".equals(track.source)
                || !TITLE.equals(track.title) || !ARTIST.equals(track.artist)
                || !AUDIO.equals(track.streamUrl) || !SOURCE.equals(track.sourceUrl)
                || !LICENSE.equals(track.licenseUrl) || track.durationMs != DURATION_MS) return null;
        return VeloraLyricTimeline.select(track.key(), DURATION_MS, false,
                new VeloraLyricTimeline.Input(track.key(), VeloraLyricTimeline.Origin.AUTHORIZED_PROVIDER,
                        CREDIT, "", LRC)).withCueEnds(END_CUES);
    }
}
