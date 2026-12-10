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

    static final Recording STANLEY = new Recording(PAGE_ID, DURATION_MS, TITLE, ARTIST, SHA1, AUDIO,
            "Wikimedia Commons · rekaman 1910", CREDIT, LRC, END_CUES);

    static final Recording DAISY_BELL = new Recording(113488113L, 134510L, "Daisy Bell",
            "Edward M. Favor", "28cf9f8097612997af10ca14c639a83ef7716607",
            "https://upload.wikimedia.org/wikipedia/commons/0/07/Daisy_Bell_sung_by_Edward_M._Favor_denoised.ogg", "Wikimedia Commons · rekaman 1894 (dipulihkan)",
            "Lagu dan kata: Harry Dacre. Rekaman 1894: Edward M. Favor (domain publik). "
                    + "Pengurangan derau: Artoria2e5. Waktu baris: kontributor Wikimedia Commons, "
                    + "CC BY-SA 4.0; diadaptasi dari https://commons.wikimedia.org/w/index.php?oldid=880001419",
            "[00:06.100]There is a flower within my heart, Daisy, Daisy!\n"
                    + "[00:13.500]Planted one day by a glancing dart,\n"
                    + "[00:17.400]Planted by Daisy Bell!\n"
                    + "[00:20.300]Whether she loves me\n"
                    + "[00:22.100]or loves me not,\n"
                    + "[00:24.100]Sometimes it's hard to tell;\n"
                    + "[00:27.200](Muffled) Yet I am longing\n"
                    + "[00:29.400]to share the lot\n"
                    + "[00:31.200]Of beautiful Daisy Bell!\n"
                    + "[00:36.500]Daisy, Daisy,\n"
                    + "[00:40.200]Give me your answer, do!\n"
                    + "[00:44.200]I'm half crazy,\n"
                    + "[00:47.200]All for the love of you!\n"
                    + "[00:50.100]It won't be a stylish marriage,\n"
                    + "[00:54.000]I can't afford a carriage,\n"
                    + "[00:57.600]But you'll look sweet upon the seat\n"
                    + "[01:01.200]Of a bicycle built for two!\n"
                    + "[01:06.500]We will go \"tandem\" as man and wife,\n"
                    + "[01:12.300]Daisy, Daisy!\n"
                    + "[01:16.100]Wheeling away down the road of life,\n"
                    + "[01:19.400]I and my Daisy Bell!\n"
                    + "[01:22.000]When the night's dark we can both despise\n"
                    + "[01:26.300]Policeman and \"lamps\" as well;\n"
                    + "[01:29.600](muffled) There are bright lights in the dazzling eyes.\n"
                    + "[01:33.100]Of beautiful Daisy Bell!\n"
                    + "[01:39.100]Daisy, Daisy\n"
                    + "[01:43.000]Give me your answer, do!\n"
                    + "[01:46.200]I'm half crazy,\n"
                    + "[01:49.700]All for the love of you!\n"
                    + "[01:53.200]It won't be a stylish marriage,\n"
                    + "[01:56.500]I can't afford a carriage,\n"
                    + "[02:00.700]But you'll look sweet upon the seat Of a bicycle built for two!\n",
            new long[]{13500L, 17400L, 20300L, 22100L, 24100L, 27200L, 29400L, 31200L, 36500L, 40200L, 44200L, 47200L, 50100L, 54000L, 57600L, 61200L, 66500L, 72300L, 76100L, 79400L, 82000L, 86300L, 89600L, 93100L, 99100L, 103000L, 106200L, 109700L, 113200L, 116500L, 120700L, 128300L});

    private static final Recording[] KNOWN = {STANLEY, DAISY_BELL};

    private VeloraLicensedLyrics() {}

    static Recording pinned(long pageId, String sha1, String mediaUrl) {
        for (Recording candidate : KNOWN) {
            if (candidate.pageId == pageId && candidate.sha1.equals(sha1)
                    && candidate.audio.equals(mediaUrl)) return candidate;
        }
        return null;
    }

    static Recording matching(MusicTrack track) {
        if (track == null || !"wikimedia_commons".equals(track.source)
                || !LICENSE.equals(track.licenseUrl)) return null;
        for (Recording r : KNOWN) {
            if (r.id.equals(track.id) && r.title.equals(track.title) && r.artist.equals(track.artist)
                    && r.audio.equals(track.streamUrl) && r.source.equals(track.sourceUrl)
                    && track.durationMs == r.durationMs) return r;
        }
        return null;
    }

    static VeloraLyricTimeline forTrack(MusicTrack track) {
        Recording r = matching(track);
        return r == null ? null : r.timeline(track.key());
    }

    static final class Recording {
        final long pageId, durationMs;
        final String title, artist, sha1, audio, id, source, label, credit;
        private final String lrc;
        private final long[] ends;
        private Recording(long pageId, long durationMs, String title, String artist, String sha1,
                          String audio, String label, String credit, String lrc, long[] ends) {
            this.pageId = pageId;
            this.durationMs = durationMs;
            this.title = title;
            this.artist = artist;
            this.sha1 = sha1;
            this.audio = audio;
            this.label = label;
            this.credit = credit;
            this.lrc = lrc;
            this.ends = ends.clone();
            this.id = "commons-" + pageId;
            this.source = "https://commons.wikimedia.org/?curid=" + pageId;
        }

        VeloraLyricTimeline timeline(String key) {
            return VeloraLyricTimeline.select(key, durationMs, false,
                    new VeloraLyricTimeline.Input(key, VeloraLyricTimeline.Origin.AUTHORIZED_PROVIDER,
                            credit, "", lrc)).withCueEnds(ends);
        }
    }
}
