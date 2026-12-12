package app.aryanzz.music;

import java.util.Locale;

/** Avoid combining unrelated albums with the same title. */
final class VeloraLibraryGroups {
    private VeloraLibraryGroups() {}
    static String normalize(String s) { return s == null ? "" : s.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT); }
    static String artistKey(MusicTrack track) { return normalize(track.artist); }
    static String albumLabel(MusicTrack track) { return track.album.trim().isEmpty() ? "Single / Tanpa album" : track.album.trim(); }
    static String albumKey(MusicTrack track) { String artist=artistKey(track); return artist.length()+":"+artist+":"+normalize(track.album); }
}
