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
        check(MusicSearchRelevance.requestsRemix("DJ"), "single-word DJ search activates broad DJ discovery");
        check(MusicSearchRelevance.requestsRemix("DJ remix"), "generic DJ remix search activates broad discovery");
        check(MusicSearchRelevance.isGenreDiscoveryQuery("K-Pop"), "typed K-pop query activates genre discovery");
        check(MusicSearchRelevance.isGenreDiscoveryQuery("Bollywood / Hindi"), "typed Bollywood label activates genre discovery");
        check(MusicSearchRelevance.isGenreDiscoveryQuery("Afrobeats"), "typed Afrobeats query activates genre discovery");
        check(MusicSearchRelevance.isGenreDiscoveryQuery("Japanese music"), "typed country query activates worldwide discovery");
        check(MusicSearchRelevance.isGenreDiscoveryQuery("Nigerian music"), "typed regional query activates worldwide discovery");
        check(MusicSearchRelevance.isGenreDiscoveryQuery("Global DJ Set"), "typed global DJ preset activates genre discovery");
        check(!MusicSearchRelevance.isGenreDiscoveryQuery("Taylor Swift"), "artist searches retain strict relevance");
        check(MusicSearchRelevance.score("DJ", "Midnight", "DJ Shadow") >= 0, "broad DJ query matches a DJ artist");
        check(MusicSearchRelevance.score("DJ remix", "Teh Hijau Remix", "XYZ") >= 0, "generic DJ remix matches an actual remix");
        check(MusicSearchRelevance.score("DJ remix", "Teh Hijau", "XYZ") < 0, "generic DJ remix does not return an unmodified original");
        check(MusicSearchRelevance.score("DJ set", "Global Festival Set", "XYZ") >= 0, "broad DJ set matches a set title");
        check(MusicSearchRelevance.score("K-pop remix", "K-Pop Song Remix", "Fixture artist") >= 0, "international DJ genre search");
        check(MusicSearchRelevance.score("Afrobeats remix", "Afrobeats Party Remix", "Fixture artist") >= 0, "African remix genre search");
        System.out.println("PASS: title, artist, remix, and unrelated music search matches");
    }
}
