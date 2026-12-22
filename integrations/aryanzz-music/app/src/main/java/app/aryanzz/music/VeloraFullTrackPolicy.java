package app.aryanzz.music;

import java.util.regex.Pattern;

/** Reject provider-labelled excerpts; a public stream flag alone does not establish full length. */
final class VeloraFullTrackPolicy {
    private static final Pattern CLIP = Pattern.compile(
            "(?iu)(?:^|[^\\p{L}\\p{N}])(?:preview|teaser|snippet|sample clip|audio sample|cuplikan|pratinjau)(?:$|[^\\p{L}\\p{N}])");
    private VeloraFullTrackPolicy() {}
    static boolean isClip(String title) { return title != null && CLIP.matcher(title).find(); }
    private static final Pattern FILE_ARTIFACT = Pattern.compile("(?iu)(?:\\(\\s*mp3[_ -]*[0-9]+k\\s*\\)|(?:^| )copy(?: *-? *copy)+|\\.(?:mp3|m4a|wav)$)");
    static boolean isUnreliableUpload(String title,String artist) {
        return title != null && (FILE_ARTIFACT.matcher(title).find() || title.matches("(?is).*\\([0-9]+\\s*kbps\\).*")) || artist != null && artist.matches("(?is).*[^ ]+@[^ ]+\\.[a-z]{2,}.*");
    }
}
