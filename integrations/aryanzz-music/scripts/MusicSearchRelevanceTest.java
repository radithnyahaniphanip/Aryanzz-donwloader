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
        System.out.println("PASS: title, artist, remix, and unrelated music search matches");
    }
}
