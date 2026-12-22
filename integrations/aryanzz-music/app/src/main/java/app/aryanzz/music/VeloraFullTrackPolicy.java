package app.aryanzz.music;

import java.util.regex.Pattern;

/** Reject provider-labelled excerpts; a public stream flag alone does not establish full length. */
final class VeloraFullTrackPolicy {
    private static final Pattern CLIP = Pattern.compile(
            "(?iu)(?:^|[^\\p{L}\\p{N}])(?:preview|teaser|snippet|sample clip|audio sample|cuplikan|pratinjau)(?:$|[^\\p{L}\\p{N}])");
    private VeloraFullTrackPolicy() {}
    static boolean isClip(String title) { return title != null && CLIP.matcher(title).find(); }
}
