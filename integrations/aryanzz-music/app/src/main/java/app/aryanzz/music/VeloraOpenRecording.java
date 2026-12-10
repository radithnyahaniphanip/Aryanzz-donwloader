package app.aryanzz.music;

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
            "https://creativecommons.org/licenses/by-sa/3.0", 0L, "");
    static final VeloraOpenRecording GENDING_LIR_ILIR = commons(
            "Gending Lir-Ilir", "Dewinta Sanggar Seni Laras Siwi", 133449243L,
            "https://creativecommons.org/licenses/by-sa/4.0", "29ae77a6ebd90c3fa7d8064ab665b9e0b071c27f");
    static final VeloraOpenRecording ACOUSTIC_SHUFFLE = commons(
            "AcousticShuffle", "RiverCO", 7733334L,
            "https://creativecommons.org/licenses/by-sa/3.0", "1fe6a481fbd7835b9bd824352ca7ffe1b612d38f");

    private static final Map<String, VeloraOpenRecording> INDEX = buildIndex();

    final String title;
    private final long commonsPageId;
    private final String artist, source, id, sourceUrl, licenseUrl, commonsSha1;

    private VeloraOpenRecording(String title, String artist, String source, String id,
                               String sourceUrl, String licenseUrl, long commonsPageId,
                               String commonsSha1) {
        this.title = title;
        this.commonsPageId = commonsPageId;
        this.commonsSha1 = commonsSha1;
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
        return new VeloraOpenRecording(title, artist, "wikimedia_commons", "commons-" + pageId,
                "https://commons.wikimedia.org/?curid=" + pageId, licenseUrl, pageId, sha1);
    }

    private static Map<String, VeloraOpenRecording> buildIndex() {
        Map<String, VeloraOpenRecording> entries = new HashMap<>();
        index(entries, GAMELAN, "gamelan yogyakarta", "gamelan kraton yogyakarta");
        index(entries, BAKSA_KEMBANG, "tari baksa kembang", "baksa kembang");
        index(entries, SAMBA);
        index(entries, GENDING_LIR_ILIR);
        index(entries, ACOUSTIC_SHUFFLE, "acoustic shuffle");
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
            for (VeloraOpenRecording recording : new VeloraOpenRecording[]{
                    GAMELAN, BAKSA_KEMBANG, GENDING_LIR_ILIR, ACOUSTIC_SHUFFLE}) {
                if (String.valueOf(recording.commonsPageId).equals(link.id)) return recording;
            }
        }
        if (link.provider == VeloraServiceLink.Provider.JAMENDO
                && SAMBA.sourceUrl.equals("https://www.jamendo.com/track/" + link.id)) return SAMBA;
        if (link.provider == VeloraServiceLink.Provider.OPENVERSE && SAMBA.id.equals(link.id)) return SAMBA;
        return null;
    }

    static boolean isCuratedTrack(MusicTrack track) {
        for (VeloraOpenRecording recording : new VeloraOpenRecording[]{
                GAMELAN, BAKSA_KEMBANG, SAMBA, GENDING_LIR_ILIR, ACOUSTIC_SHUFFLE}) {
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
        for (MusicTrack t : matched) {
            if (matches(t)) return Collections.singletonList(t);
        }
        return Collections.emptyList();
    }

    boolean matches(MusicTrack t) {
        if (t == null || t.license.isEmpty() || !source.equals(t.source) || !id.equals(t.id)
                || !sourceUrl.equals(t.sourceUrl)) return false;
        if (t.attribution.isEmpty() || t.provider.isEmpty() || !isSecureOriginal(t.streamUrl)) return false;
        String currentLicense = t.licenseUrl.endsWith("/")
                ? t.licenseUrl.substring(0, t.licenseUrl.length() - 1) : t.licenseUrl;
        return licenseUrl.equals(currentLicense)
                && MusicSearchRelevance.normalize(title).equals(MusicSearchRelevance.normalize(t.title))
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
