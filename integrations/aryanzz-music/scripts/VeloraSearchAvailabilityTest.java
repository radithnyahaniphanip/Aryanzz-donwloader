package app.aryanzz.music;

public final class VeloraSearchAvailabilityTest {
    private static void expect(boolean value, String detail) {
        if (!value) throw new AssertionError(detail);
    }

    public static void main(String[] args) {
        String idle = VeloraSearchAvailability.noAudio(false, false, false, false);
        String warning = VeloraSearchAvailability.noAudio(false, false, false, true);
        expect(idle.contains("sumber Velora") && !idle.contains("Coba judul"), "Do not blame query");
        expect(warning.contains("tidak merespons") && !warning.equals(idle), "Report incomplete providers");
        expect(VeloraSearchAvailability.noAudio(false, true, false, true).startsWith("Memeriksa"), "Pending takes priority");
        expect(VeloraSearchAvailability.noAudio(true, false, false, true).contains("tersimpan"), "Local independent of network");
        expect(VeloraSearchAvailability.noAudio(false, false, true, false).contains("berlisensi terbuka"), "Open scope separate");

        expect(VeloraSearchAvailability.matchesCatalogTitle("dj tabola bale", "Tabola Bale (feat. DJ Papa)"), "Explicit alternate listed version");
        expect(VeloraSearchAvailability.matchesCatalogTitle("dj tabola bale", "Tabola Bale"), "Original may appear as external metadata only");
        expect(MusicSearchRelevance.score("dj tabola bale", "Tabola Bale", "") < 0, "Do not play or silently substitute original");
        expect(VeloraSearchAvailability.matchesCatalogTitle("teh hijau", "Teh Hijau"), "Exact title even with multiple artists");
        expect(!VeloraSearchAvailability.matchesCatalogTitle("teh hijau", "En-us-matcha"), "Unrelated tea pronunciation not a song match");
        expect(!VeloraSearchAvailability.matchesCatalogTitle("teh hijau", "Teh Hijauku"), "Unrelated prefix rejected");
        expect(!VeloraSearchAvailability.matchesCatalogTitle("dj tabola bale", "DJ Polar Bale Remix"), "Wrong title rejected");

        String id = "6793637824";
        String base = "https://music.apple.com/id/album/tabola-bale-feat-jacson-zeran-juan-reza-diva-aurel-dj-papa/6793637823?i=" + id;
        expect(base.equals(VeloraSearchAvailability.appleStoreUrl(base + "&uo=4", id)), "Public Indonesia storefront link, strips tracking");
        expect(VeloraSearchAvailability.appleStoreUrl(base, "123").isEmpty(), "Different track ID rejected");
        expect(VeloraSearchAvailability.appleStoreUrl(base.replace("music.apple.com", "music.apple.com.bad.test"), id).isEmpty(), "Lookalike origin rejected");
        expect(VeloraSearchAvailability.appleStoreUrl(base.replace("music.apple.com", "evil.test@music.apple.com"), id).isEmpty(), "Unexpected userinfo rejected");
        expect(VeloraSearchAvailability.appleStoreUrl("https://music.apple.com/some/song.mp3?i=" + id, id).isEmpty(), "Not a media URL resolver");
        expect(VeloraSearchAvailability.appleStoreUrl(base.replace("https://", "http://"), id).isEmpty(), "Insecure link rejected");
        System.out.println("PASS Velora search no-match/outage states, ambiguous titles and official metadata URL binding");
    }
}
