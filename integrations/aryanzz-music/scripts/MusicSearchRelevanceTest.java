package app.aryanzz.music;

public final class MusicSearchRelevanceTest {
    private static void check(boolean pass, String description) {
        if (!pass) throw new AssertionError(description);
    }
    public static void main(String[] args) {
        check(MusicSearchRelevance.score("dj teh hijau", "Carmen Holguín", "Lujann117") < 0, "unrelated provider hit");
        check(MusicSearchRelevance.score("dj teh hijau", "Teh Hijau Remix", "XYZ") >= 0, "matching remix");
        check(MusicSearchRelevance.score("dj teh hijau", "Teh Hijau", "XYZ") < 0, "original is not a remix");
        check(MusicSearchRelevance.score("teh", "White Panther", "XYZ") < 0, "whole terms");
        check(MusicSearchRelevance.score("carmen holguin", "Carmen Holguín", "Lujann117") == 100, "accent matching");
        check(MusicSearchRelevance.score("Fer Bronckers - Drunken Banana", "Drunken Banana", "Fer Bronckers") >= 0, "artist and title");
        check(MusicSearchRelevance.score("春よ 来い", "春よ、来い", "松任谷由実") >= 0, "non-Latin matching");
        check(MusicSearchRelevance.score("", "Teh Hijau", "XYZ") < 0, "empty query");
        check(MusicSearchRelevance.score("pop Indonesia", "De-Pop-Jeuwre", "De-Pop-Gruppen") < 0, "unrelated genre");
        check(MusicSearchRelevance.score("pop Indonesia", "De-Pop", "Indonesia") < 0, "no inferred genre from split tags");
        check(MusicSearchRelevance.score("pop Indonesia", "Pop Indonesia — demo", "Fixture artist") >= 0, "explicit title evidence");
        check(MusicSearchRelevance.score("pop Indonesia", "Untitled tune", "Pop Indonesia") < 0, "artist name is no genre evidence");
        check(MusicSearchRelevance.score("pop Indonesia", "Indonesian pop — demo", "Fixture artist") >= 0, "corresponding English phrase");
        check(MusicSearchRelevance.score("lagu Indonesia viral", "Lagu Viral Indonesia — demo", "Fixture artist") >= 0, "discovery query order");
        check(MusicSearchRelevance.score("DJ Tabola Bale", "Tabola Bale (Funkot Mix)", "Fixture artist") >= 0, "requested remix and exact identifying phrase");
        check(MusicSearchRelevance.score("DJ Tabola Bale", "Tabola Bale", "DJ Example") < 0, "artist DJ tag is not remix evidence");
        check(MusicSearchRelevance.score("Tabola Bale remix", "Bale Tabola Remix cover", "Fixture artist") < 0, "remix must contain the exact core phrase");
        check(MusicSearchRelevance.score("Tabola Bale koplo", "Tabola Bale (Breakbeat Mix)", "Fixture artist") < 0, "requested style is not interchangeable");
        check(MusicSearchRelevance.score("DJ Shadow - Midnight", "Midnight", "DJ Shadow") >= 0, "explicit artist-title separator");
        check(MusicSearchRelevance.score("がく", "かく", "Artist") < 0, "preserve Japanese dakuten");
        check(MusicSearchRelevance.score("दिल", "दल", "Artist") < 0, "preserve Indic vowel signs");
        check(MusicSearchRelevance.remixCore("Tabola Bale sped up").equals("tabola bale"), "version cue is not part of core");
        check(!MusicSearchRelevance.requestsRemix("pop Indonesia"), "do not fan out remix requests for genre queries");
        check(MusicSearchRelevance.isEvidencePreset("musik korea"), "typed Indonesian language alias");
        check(MusicSearchRelevance.isEvidencePreset("케이팝"), "typed Hangul");
        check(MusicSearchRelevance.isEvidencePreset("बॉलीवुड"), "typed Hindi");
        check(MusicSearchRelevance.isEvidencePreset("بوب عربي"), "typed Arabic");
        check(MusicSearchRelevance.providerQuery("musik korea").equals("k pop"), "same existing provider query for a language alias");
        check(MusicSearchRelevance.score("musik korea", "K-Pop Night", "Fixture") >= 0, "genre evidence in title");
        check(MusicSearchRelevance.score("musik korea", "Night", "K-Pop Artist") < 0, "artist words do not become genre proof");
        check(MusicSearchRelevance.score("K-pop remix", "K-pop Night", "DJ Fixture") < 0, "original and DJ artist not substitutes");
        check(MusicSearchRelevance.score("K-pop remix", "K-pop Night Remix", "Fixture") >= 0, "both locale and remix required");
        check(MusicSearchRelevance.score("DJ set", "Afrobeats mix", "Fixture") < 0, "set demands set evidence");
        check(MusicSearchRelevance.score("DJ mashup", "Afrobeats remix", "Fixture") < 0, "mashup demands mashup evidence");
        check(MusicSearchRelevance.score("DJ", "Afrobeats mix", "Fixture") >= 0, "one-word DJ broad discovery");
        check(MusicSearchRelevance.score("Teh Hijau", "En-us-matcha", "Fixture") < 0, "do not replace with tea pronunciation");
        System.out.println("PASS: title, artist, remix, and unrelated music search matches");
    }
}
