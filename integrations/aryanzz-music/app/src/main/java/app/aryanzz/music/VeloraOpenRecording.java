package app.aryanzz.music;

import android.util.Log;

import java.net.URI;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Stable identities for individually verified open recordings; no media URL is stored. */
final class VeloraOpenRecording {
    static final VeloraOpenRecording GAMELAN = commons(
            "Gamelan angka 1 Kraton Ngayogyakarta", "RTB45", 121870274L,
            "https://creativecommons.org/licenses/by/4.0");
    // Ardzun's self-published Gamelan Banjar recording at WikiNusantara 2023.
    static final VeloraOpenRecording BAKSA_KEMBANG = commons(
            "Musik Pengiring Tari Baksa Kembang", "Ardzun", 132304866L,
            "https://creativecommons.org/licenses/by-sa/4.0");
    static final VeloraOpenRecording SAMBA = new VeloraOpenRecording(
            "Samba par ici", "Rebonnat Mostha", "openverse",
            "87bcf176-a2d4-457e-aba6-a667a113bf29", "https://www.jamendo.com/track/1109748",
            "https://creativecommons.org/licenses/by-sa/3.0", 0L, "", "");
    static final VeloraOpenRecording GENDING_LIR_ILIR = commons(
            "Gending Lir-Ilir", "Dewinta Sanggar Seni Laras Siwi", 133449243L,
            "https://creativecommons.org/licenses/by-sa/4.0", "29ae77a6ebd90c3fa7d8064ab665b9e0b071c27f");
    static final VeloraOpenRecording ACOUSTIC_SHUFFLE = commons(
            "AcousticShuffle", "RiverCO", 7733334L,
            "https://creativecommons.org/licenses/by-sa/3.0", "1fe6a481fbd7835b9bd824352ca7ffe1b612d38f");

    // Commons supplies these exact originals with Javanese ObjectNames and two creator credits.
    // Keep those source identities distinct from the Latin names used to find them in Velora.
    static final VeloraOpenRecording GUNDHUL_PACUL = commons(
            "Gundhul-Gundhul Pacul", "Putri Sari Wahyuningsih Sekar Kinanthi Kidung Wening", 181568036L,
            "https://creativecommons.org/licenses/by-sa/4.0", "d6b1302407a8ae9dbca10a002d942e5b5945e932",
            "ꦒꦸꦤ꧀ꦝꦸꦭ꧀ꦒꦸꦤ꧀ꦝꦸꦭ꧀ꦥꦕꦸꦭ꧀");
    static final VeloraOpenRecording CUBLAK_SUWENG = commons(
            "Cublak-Cublak Suweng", "Kinanthi Nugroho Fandy Aprianto Rohman", 185455337L,
            "https://creativecommons.org/licenses/by-sa/4.0", "8aba5a0b39f909da6e45e2e13f89a30f3720deb6",
            "ꦕꦸꦧ꧀ꦭꦏ꧀ꦕꦸꦧ꧀ꦭꦏ꧀ꦱꦸꦮꦼꦁ");

    static final VeloraOpenRecording AULD_LANG_SYNE_1910 = commons(
            VeloraLicensedLyrics.TITLE, VeloraLicensedLyrics.ARTIST, VeloraLicensedLyrics.PAGE_ID,
            VeloraLicensedLyrics.LICENSE, VeloraLicensedLyrics.SHA1);

    // Exact open recordings with byte-for-byte source and complete audio decoding verified.
    static final VeloraOpenRecording JAPIN_SIGAM = commons(
            "Musik Pengiring Tari Japin Sigam", "Ardzun", 132304865L,
            "https://creativecommons.org/licenses/by-sa/4.0", "3cbacaee421781f940bcd7d92ee4b416270bb83e");
    static final VeloraOpenRecording REBAB_BOROBUDUR = commons(
            "Rebab ing Borobudur", "RTB45", 121870258L,
            "https://creativecommons.org/licenses/by/4.0", "ff6242a829cf3823f82bba63dd0a35bae7701bdd");
    static final VeloraOpenRecording TOKECANG_DUOVIOTHEO = commons(
            "Jawa Barat - Tokecang", "Duoviotheo", 75436128L,
            "https://creativecommons.org/licenses/by-sa/4.0", "d15098e287f3053c7b6895c77e20bcc8a12a64b9");

    // Live Openverse Jamendo entries whose direct MP3 files were fully decoded.
    static final VeloraOpenRecording HUJAN_KURNIA = new VeloraOpenRecording(
            "Hujan", "Kurnia Destrianto", "openverse", "c1e32858-9d3b-4c6c-bf62-c9a70177891d",
            "https://www.jamendo.com/track/1437280", "https://creativecommons.org/licenses/by-sa/3.0", 0L, "", "");
    static final VeloraOpenRecording MY_INDONESIA = new VeloraOpenRecording(
            "BARUMBAPABUM-My indonesia", "PJN", "openverse", "aeaa8329-66a1-4ca0-a976-b8312d9e6c1f",
            "https://www.jamendo.com/track/1093282", "https://creativecommons.org/licenses/by-sa/3.0", 0L, "", "");
    static final VeloraOpenRecording NIGHT_DANCING = new VeloraOpenRecording(
            "Dj Meros-Night Dancing (Remix)", "Dj Meros", "openverse", "f772704f-e53e-4733-8546-90363655e42c",
            "https://www.jamendo.com/track/1463201", "https://creativecommons.org/licenses/by/3.0", 0L, "", "");

    private static final VeloraOpenRecording[] RECORDINGS = {
            GAMELAN, BAKSA_KEMBANG, SAMBA, GENDING_LIR_ILIR, ACOUSTIC_SHUFFLE,
            GUNDHUL_PACUL, CUBLAK_SUWENG, AULD_LANG_SYNE_1910, JAPIN_SIGAM, REBAB_BOROBUDUR,
            TOKECANG_DUOVIOTHEO, HUJAN_KURNIA, MY_INDONESIA, NIGHT_DANCING
    };
    private static final Map<String, VeloraOpenRecording> INDEX = buildIndex();

    final String title;
    private final long commonsPageId;
    private final String artist, source, id, sourceUrl, licenseUrl, commonsSha1, sourceTitle;

    private VeloraOpenRecording(String title, String artist, String source, String id,
                               String sourceUrl, String licenseUrl, long commonsPageId,
                               String commonsSha1, String sourceTitle) {
        this.title = title;
        this.commonsPageId = commonsPageId;
        this.commonsSha1 = commonsSha1;
        this.sourceTitle = sourceTitle;
        this.artist = artist;
        this.source = source;
        this.id = id;
        this.sourceUrl = sourceUrl;
        this.licenseUrl = licenseUrl;
    }

    private static VeloraOpenRecording commons(String title, String artist, long pageId, String licenseUrl) {
        return commons(title, artist, pageId, licenseUrl, "");
    }

    private static VeloraOpenRecording commons(String title, String artist, long pageId,
                                               String licenseUrl, String sha1) {
        return commons(title, artist, pageId, licenseUrl, sha1, "");
    }

    private static VeloraOpenRecording commons(String title, String artist, long pageId,
                                               String licenseUrl, String sha1, String sourceTitle) {
        return new VeloraOpenRecording(title, artist, "wikimedia_commons", "commons-" + pageId,
                "https://commons.wikimedia.org/?curid=" + pageId, licenseUrl, pageId, sha1, sourceTitle);
    }

    private static Map<String, VeloraOpenRecording> buildIndex() {
        Map<String, VeloraOpenRecording> entries = new HashMap<>();
        index(entries, GAMELAN, "gamelan yogyakarta", "gamelan kraton yogyakarta");
        index(entries, BAKSA_KEMBANG, "tari baksa kembang", "baksa kembang");
        index(entries, SAMBA);
        index(entries, GENDING_LIR_ILIR);
        index(entries, ACOUSTIC_SHUFFLE, "acoustic shuffle");
        index(entries, GUNDHUL_PACUL, "Gundul-Gundul Pacul", GUNDHUL_PACUL.sourceTitle);
        index(entries, CUBLAK_SUWENG, CUBLAK_SUWENG.sourceTitle);
        index(entries, AULD_LANG_SYNE_1910, "Auld Lang Syne 1910", "Frank C Stanley Auld Lang Syne");
        index(entries, JAPIN_SIGAM, "Tari Japin Sigam");
        index(entries, REBAB_BOROBUDUR);
        index(entries, TOKECANG_DUOVIOTHEO, "Tokecang Duoviotheo");
        // Ambiguous short titles are pinned only when the artist is explicitly supplied.
        putExact(entries, "Hujan Kurnia Destrianto", HUJAN_KURNIA);
        putExact(entries, "Kurnia Destrianto Hujan", HUJAN_KURNIA);
        index(entries, MY_INDONESIA, "BARUMBAPABUM My Indonesia");
        putExact(entries, "My Indonesia PJN", MY_INDONESIA);
        index(entries, NIGHT_DANCING);
        return Collections.unmodifiableMap(entries);
    }

    static void index(Map<String, VeloraOpenRecording> entries,
                      VeloraOpenRecording recording, String... aliases) {
        putExact(entries, recording.title, recording);
        putExact(entries, recording.title + " " + recording.artist, recording);
        for (String alias : aliases) {
            putExact(entries, alias, recording);
            putExact(entries, alias + " " + recording.artist, recording);
        }
    }

    private static void putExact(Map<String, VeloraOpenRecording> entries, String value,
                                 VeloraOpenRecording recording) {
        String key = MusicSearchRelevance.normalize(value);
        if (key.isEmpty()) return;
        // A shared name must not silently select one alternate recording.
        if (!entries.containsKey(key)) entries.put(key, recording);
        else if (entries.get(key) != recording) entries.put(key, null);
    }

    static VeloraOpenRecording optedInMatch(boolean remoteSearch, String query) {
        if (!remoteSearch) return null;
        return INDEX.get(MusicSearchRelevance.normalize(query));
    }

    boolean belongsTo(String provider) { return source.equals(provider); }

    static VeloraOpenRecording forServiceLink(VeloraServiceLink link) {
        if (link == null || link.referenceOnly()) return null;
        if (link.provider == VeloraServiceLink.Provider.COMMONS) {
            for (VeloraOpenRecording recording : RECORDINGS) {
                if (recording.commonsPageId > 0 && String.valueOf(recording.commonsPageId).equals(link.id)) return recording;
            }
        }
        for (VeloraOpenRecording recording : RECORDINGS) {
            if (!"openverse".equals(recording.source)) continue;
            if (link.provider == VeloraServiceLink.Provider.JAMENDO
                    && recording.sourceUrl.equals("https://www.jamendo.com/track/" + link.id)) return recording;
            if (link.provider == VeloraServiceLink.Provider.OPENVERSE && recording.id.equals(link.id)) return recording;
        }
        return null;
    }

    static boolean isCuratedTrack(MusicTrack track) {
        for (VeloraOpenRecording recording : RECORDINGS) {
            if (recording.matches(track)) return true;
        }
        return false;
    }

    List<MusicTrack> load() throws Exception {
        return load(true);
    }

    List<MusicTrack> load(boolean followRedirects) throws Exception {
        if (Thread.currentThread().isInterrupted()) throw new InterruptedException();
        List<MusicTrack> matched = commonsPageId > 0
                ? WikimediaSource.findByPageId(commonsPageId, commonsSha1, followRedirects)
                : OpenverseSource.findById(id, followRedirects);
        if (!sourceTitle.isEmpty()) Log.d("VeloraOpenPin", "Commons page=" + commonsPageId
                + " version and open-license parse count=" + matched.size());
        for (MusicTrack t : matched) {
            MusicTrack verified = verifiedDisplayTrack(t);
            if (verified != null) {
                if (!sourceTitle.isEmpty()) Log.d("VeloraOpenPin", "Commons page=" + commonsPageId
                        + " exact recording identity accepted");
                return Collections.singletonList(verified);
            }
        }
        if (!sourceTitle.isEmpty()) Log.d("VeloraOpenPin", "Commons page=" + commonsPageId
                + " no match before audio probe");
        return Collections.emptyList();
    }

    // Called only after the provider parser verifies the pinned Commons file version.
    // Relabel only the exact native title/artist/source, without changing the audio or license.
    MusicTrack verifiedDisplayTrack(MusicTrack t) {
        if (!matches(t) || (!sourceTitle.isEmpty() && !sourceTitle.equals(t.title))) return null;
        if (sourceTitle.isEmpty()) return t;
        return new MusicTrack(t.id, title, t.artist, t.album, t.artworkUrl, t.streamUrl,
                t.source, t.sourceUrl, t.durationMs, t.downloadable, t.provider, t.license,
                t.licenseUrl, t.artist + ". " + t.attribution);
    }

    boolean matches(MusicTrack t) {
        if (t == null || t.license.isEmpty() || !source.equals(t.source) || !id.equals(t.id)
                || !sourceUrl.equals(t.sourceUrl)) return false;
        if (t.attribution.isEmpty() || t.provider.isEmpty() || !isSecureOriginal(t.streamUrl)) return false;
        if ((this == HUJAN_KURNIA || this == MY_INDONESIA || this == NIGHT_DANCING)
                && !MusicCatalogRepository.isIndexedJamendo(t)) return false;
        String currentLicense = t.licenseUrl.endsWith("/")
                ? t.licenseUrl.substring(0, t.licenseUrl.length() - 1) : t.licenseUrl;
        return licenseUrl.equals(currentLicense)
                && ((!sourceTitle.isEmpty() && sourceTitle.equals(t.title))
                || MusicSearchRelevance.normalize(title).equals(MusicSearchRelevance.normalize(t.title)))
                && MusicSearchRelevance.normalize(artist).equals(MusicSearchRelevance.normalize(t.artist));
    }

    private boolean isSecureOriginal(String value) {
        try {
            URI uri = URI.create(value);
            if (!"https".equals(uri.getScheme()) || uri.getHost() == null
                    || uri.getUserInfo() != null || uri.getFragment() != null
                    || (uri.getPort() >= 0 && uri.getPort() != 443)) return false;
            if (commonsPageId <= 0) return true;
            return "upload.wikimedia.org".equalsIgnoreCase(uri.getHost())
                    && uri.getRawPath().matches("/wikipedia/commons/[0-9a-f]/[0-9a-f]{2}/[^/]+");
        } catch (IllegalArgumentException unusable) {
            return false;
        }
    }
}
