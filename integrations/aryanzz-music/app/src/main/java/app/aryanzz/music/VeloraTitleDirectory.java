package app.aryanzz.music;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/** Exact, verified recording reference metadata. No playback sources or network lookup. */
public final class VeloraTitleDirectory {
    private VeloraTitleDirectory() {}

    public static final class Reference {
        public final String title;
        public final String artist;
        public final String version;
        public final String referenceUrl;

        private Reference(String title, String artist, String version, String referenceUrl) {
            this.title = title;
            this.artist = artist;
            this.version = version;
            this.referenceUrl = referenceUrl;
        }
    }

    static Reference musicBrainzReference(String title, String artist, String recordingId) {
        return new Reference(title, artist, null, "https://musicbrainz.org/recording/" + recordingId);
    }

    private static String video(String id) {
        return "https://www.youtube.com/watch?v=" + id;
    }

    private static final String TABOLA_ARTISTS =
            "Silet Open Up feat. Jacson Zeran, Juan Reza & Diva Aurel";
    private static final Reference TABOLA_ORIGINAL = new Reference(
            "Tabola Bale", TABOLA_ARTISTS, "Versi asli", video("F0d8JJUNkqo"));
    private static final Reference TABOLA_DJ_PAPA = new Reference(
            "Tabola Bale", TABOLA_ARTISTS + " & DJ Papa", "DJ Papa", video("UN1xdpk7gH4"));
    private static final Reference TABOLA_DJ_DESA = new Reference(
            "Tabola Bale", TABOLA_ARTISTS + " & DJ Desa", "DJ Desa Mix", video("eHBuwc6IzDg"));
    private static final List<Reference> TABOLA_DJ = Collections.unmodifiableList(Arrays.asList(
            TABOLA_DJ_PAPA, TABOLA_DJ_DESA));
    private static final Reference TEH_HIJAU = new Reference(
            "Teh Hijau", "Tulus", null, video("zyLmavBAY7k"));

    // Official recording credit and video from Alan Walker's own artist channel.
    private static final Reference ON_MY_WAY = new Reference(
            "On My Way", "Alan Walker, Sabrina Carpenter & Farruko", "Versi asli", video("dhYOPzcsbGM"));

    // A known artist or official original title is not interchangeable with a different recording.
    static boolean matchesKnownIntent(String query,String title,String artist) {
        String q=MusicSearchRelevance.normalize(query);
        for(Reference ref:Arrays.asList(TABOLA_ORIGINAL,TEH_HIJAU,ON_MY_WAY)){
            for(String credit:VeloraCatalogueMatch.artistCredits(ref.artist)){
                if(q.equals(credit)) return VeloraCatalogueMatch.artistCredits(artist).contains(credit)
                        || q.equals(MusicSearchRelevance.normalize(artist));
            }
        }
        List<Reference> refs=search(query);
        if(refs.size()==1 && !MusicSearchRelevance.requestsRemix(query)){
            Reference ref=refs.get(0);
            if(ref.version==null || "Versi asli".equals(ref.version))
                return MusicSearchRelevance.normalize(ref.title).equals(MusicSearchRelevance.normalize(title))
                        && VeloraCatalogueMatch.sameArtistCredits(ref.artist,artist);
        }
        return true;
    }

    /** A bare title can match a separately credited, licensed recording. Explicit
     * original/artist searches still require the named performer. */
    static boolean licensedAlternate(String query,String title,String artist,String licenseUrl){
        if(OpenverseMusicContract.reusableLicenseUrl(licenseUrl).isEmpty()
                ||artist==null||artist.trim().isEmpty()||VeloraFullTrackPolicy.isClip(title))return false;
        String q=MusicSearchRelevance.normalize(query);
        String t=MusicSearchRelevance.normalize(title);
        for(Reference ref:Arrays.asList(TABOLA_ORIGINAL,TEH_HIJAU,ON_MY_WAY)){
            String original=MusicSearchRelevance.normalize(ref.title);
            if(!q.equals(original))continue;
            if(t.equals(original))return true;
            // Recognize an actual cover/acoustic/instrumental rendition, not
            // 'song title - original artist' uploaded under another name.
            return t.matches(java.util.regex.Pattern.quote(original)
                    +" (?:cover|acoustic(?: cover| version)?|akustik(?: cover| versi)?|piano(?: cover| version)?|instrumental(?: version)?|live version)(?: (?:by|oleh) .+)?");
        }
        return false;
    }

    static boolean matchesKnownTrack(String query,MusicTrack track){
        return track!=null&&(matchesKnownIntent(query,track.title,track.artist)
                || licensedAlternate(query,track.title,track.artist,track.licenseUrl));
    }

    static boolean explicitCoverLabel(String title){
        String t=MusicSearchRelevance.normalize(title);
        return t.matches(".* (?:cover|acoustic cover|piano cover|versi akustik|instrumental version)(?: (?:by|oleh) .+)?");
    }

    /** Returns a reference only for a verified title/version or exact performer alias. */
    public static List<Reference> search(String query) {
        if (query == null || query.length() > 128) return Collections.emptyList();
        String key = Normalizer.normalize(query, Normalizer.Form.NFKC)
                .toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]+", " ").trim();
        switch (key) {
            case "tabola bale":
            case "tabola bale silet open up":
            case "tabola bale asli":
            case "tabola bale versi asli":
            case "versi asli tabola bale":
                return Collections.singletonList(TABOLA_ORIGINAL);
            case "dj tabola bale":
            case "tabola bale dj":
            case "dj tabola bale remix":
            case "tabola bale remix":
                return TABOLA_DJ;
            case "dj papa tabola bale":
            case "tabola bale dj papa":
            case "tabola bale dj papa remix":
                return Collections.singletonList(TABOLA_DJ_PAPA);
            case "dj desa tabola bale":
            case "tabola bale dj desa":
            case "tabola bale dj desa mix":
                return Collections.singletonList(TABOLA_DJ_DESA);
            case "teh hijau":
            case "teh hijau asli":
            case "teh hijau versi asli":
            case "versi asli teh hijau":
            case "teh hijau tulus":
            case "tulus teh hijau":
                return Collections.singletonList(TEH_HIJAU);
            case "on my way":
            case "on my way alan walker":
            case "alan walker on my way":
            case "on my way sabrina carpenter":
            case "sabrina carpenter on my way":
            case "on my way farruko":
            case "farruko on my way":
                return Collections.singletonList(ON_MY_WAY);
            default:
                return Collections.emptyList();
        }
    }
}
